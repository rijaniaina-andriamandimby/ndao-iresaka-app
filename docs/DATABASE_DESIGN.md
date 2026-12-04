# Conception de la base de données (vue globale)

Les modules sont livrés un par un. Seul le **Module 1** est implémenté ; les autres tables sont planifiées ici pour garantir la cohérence du schéma.

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1-1"
  PROFILES ||--o{ CONVERSATION_MEMBERS : "participe"
  CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : "a"
  CONVERSATIONS ||--o{ MESSAGES : "contient"
  PROFILES ||--o{ MESSAGES : "envoie"
  MESSAGES ||--o{ ATTACHMENTS : "joint"
  MESSAGES ||--o| MESSAGES : "reply_to"
  CONVERSATIONS ||--o{ CALLS : "appels (module 6)"
```

| Table | Module | Colonnes clés |
|---|---|---|
| `profiles` | **1 (fait)** | id (= auth.users.id), username unique, display_name, avatar_url, about, last_seen_at |
| `conversations` | 2 | id, type (`direct` \| `group`), title, avatar_url, created_by, created_at |
| `conversation_members` | 2 / 4 | conversation_id, user_id, role (`admin` \| `member`), is_archived, muted, last_read_at, joined_at |
| `messages` | 2 / 3 | id, conversation_id, sender_id, type (`text`,`image`,`file`,`audio`,`system`), content, reply_to, edited_at, deleted_at, created_at |
| `attachments` | 3 | id, message_id, storage_path, mime_type, size_bytes, duration_sec (vocal) |
| `calls` | 6 | id, conversation_id, caller_id, type (`audio`,`video`), status, started_at, ended_at |

## Décisions de conception
- **Archivage par utilisateur** : `is_archived` est dans `conversation_members` (archiver chez soi ne l'archive pas chez les autres).
- **Modification d'un message** : colonne `edited_at` (le contenu est remplacé, l'UI affiche « modifié »).
- **Suppression** : soft delete (`deleted_at`) pour afficher « message supprimé ».
- **Conversation directe** : unicité de la paire d'utilisateurs garantie par une fonction/contrainte (module 2).
- **Temps réel** : Supabase Realtime (`postgres_changes`) sur `messages`, Presence pour « en ligne » / « en train d'écrire ».
- **RLS partout** : on n'accède à une conversation que si l'on est dans `conversation_members`.
- **Fichiers** : buckets Storage `avatars` (public), `chat-files` (privé, URLs signées) au module 3.

## Plan des modules
1. Auth + profil + schéma/RLS  ← *ce livrable*
2. Conversations 1-1 + messages texte temps réel
3. Fichiers, images, messages vocaux
4. Groupes, archivage, modification de messages
5. Présence, accusés de lecture, notifications
6. Appels audio/vidéo (WebRTC + signalisation Supabase Realtime)

---
## Module 2 : implémenté (messagerie, groupes, édition, archivage)
Migration : `supabase/migrations/20261203020000_module2_messaging.sql`

**Tables** : `conversations`, `conversation_members`, `messages` (+ `profiles` du module 1).

**Décisions**
- **1-1 unique** : `conversations.direct_key = "uidMin:uidMax"` (contrainte `unique`) → impossible de créer deux discussions entre la même paire ; `start_direct_conversation` est idempotent.
- **Écritures via RPC** : aucun INSERT/UPDATE/DELETE direct sur `conversations` et `conversation_members` (privilèges révoqués). Sur `messages`, le client ne peut qu'insérer `(conversation_id, content)` et modifier `(content, deleted_at)` ; `sender_id` vaut `auth.uid()` par défaut (impossible d'usurper), pas de DELETE.
- **Pas de récursion RLS** : `is_member()` / `is_admin()` sont `security definer`.
- **Édition** : un trigger renseigne `edited_at` ; seul l'auteur peut modifier un message texte non supprimé.
- **Suppression douce** : `deleted_at` + contenu vidé par trigger (le texte n'est plus récupérable).
- **Archivage par utilisateur** : `conversation_members.is_archived`. Un nouveau message désarchive la discussion pour tous (comportement Messenger).
- **Messages système** (`type = 'system'`) : création du groupe, ajout / retrait de membres, renommage, promotion admin, départ.
- **Admins** : le groupe garde toujours ≥ 1 admin (promotion automatique du plus ancien membre si le dernier admin part). Si le dernier membre part, le groupe est supprimé.
- **Non lus** : `conversation_members.last_read_at` + `list_my_conversations()` calcule `unread_count`.
- **Temps réel** : `messages`, `conversation_members`, `conversations` ajoutées à la publication `supabase_realtime`.

| Fonction RPC | Rôle |
|---|---|
| `start_direct_conversation(user)` | ouvre / crée la discussion 1-1 |
| `create_group(titre, membres[])` | crée un groupe (créateur = admin) |
| `add_group_members` / `remove_group_member` | admin : gérer les membres |
| `set_member_role` / `rename_group` | admin : rôle, nom |
| `leave_group` | quitter un groupe |
| `set_conversation_archived` / `mark_conversation_read` | archivage / lu |
| `list_my_conversations()` | liste + aperçu + non lus |

---
## Module 3 : implémenté (pièces jointes, présence, recherche)
Migrations : `20261203030000_module2_1_grants_fix.sql`, `20261203040000_module3_attachments_presence_search.sql`

```mermaid
erDiagram
  MESSAGES ||--o{ ATTACHMENTS : "1 message = 1 à 10 fichiers"
  CONVERSATIONS ||--o{ ATTACHMENTS : "chemin Storage = conversation_id/…"
```

| Élément | Détail |
|---|---|
| `attachments` | message_id, conversation_id, position, kind (`image`/`file`/`audio`), storage_path (unique), file_name, mime_type, size_bytes, width, height, duration_ms, meta (`waveform`) |
| Bucket `chat-files` | privé, 25 Mo, liste blanche de types MIME ; chemin `<conversation_id>/<uuid>-<nom>` |
| Policies Storage | lecture / dépôt : membres de la conversation (`storage_conv_id(name)` + `is_member`) ; suppression : déposant ou expéditeur du message |
| `send_attachment_message()` | vérifie l'appartenance, l'existence des fichiers, relit taille / MIME dans `storage.objects`, déduit le type du message (`image` / `audio` / `file`) |
| `search_messages(q)` | recherche dans le texte et les noms de fichiers, limitée aux conversations de l'utilisateur |
| `touch_last_seen()` | met à jour `profiles.last_seen_at` |
| `list_my_conversations()` | + `other_last_seen_at` |

**Règles de sécurité** : aucun INSERT direct sur `attachments` (RPC uniquement) ; SVG / HTML refusés ; suppression d'un message ⇒ fichiers supprimés de Storage (client) puis lignes `attachments` supprimées (trigger).
**Principe retenu** : chaque table reçoit ses `GRANT` explicitement (voir correctif 2.1).
