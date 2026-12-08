# Conception de la base de données : Ndao'Iresaka (vue globale)

Les modules sont livrés un par un. Les **modules 1 à 4** et la **V2 (appels)** sont implémentés.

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
| `profiles` | **1 (fait), 4 (droits)** | id (= auth.users.id), username unique, display_name, avatar_url, about, last_seen_at |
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
1. Auth + profil + schéma/RLS (fait)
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

---
## Module 4 : implémenté (identité, durcissement RLS, annuaire)
Migration : `supabase/migrations/20261205000000_module4_branding_security_users.sql` · Tests : `supabase/tests/rls_tests.sql`

**Matrice des droits (rôle `authenticated`)**

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | tous les profils | non (trigger / `ensure_profile`) | **son profil**, colonnes `username, display_name, avatar_url, about` | non (cascade depuis `auth.users`) |
| `conversations` | si membre | non (RPC) | non (RPC) | non (RPC) |
| `conversation_members` | si membre de la conversation | non (RPC) | non (RPC) | non (RPC) |
| `messages` | si membre | `(conversation_id, content)` si membre, `type = 'text'` | ses messages : `content`, `deleted_at` | non (suppression douce) |
| `attachments` | si membre | non (`send_attachment_message`) | non | non (trigger à la suppression douce) |

`anon` : aucun droit sur ces tables, aucun `EXECUTE` sur les RPC.

**Décisions**
- **Moindre privilège sur `profiles`** : `GRANT UPDATE` par colonne plutôt que « toutes les colonnes de sa ligne » (la policy RLS filtre les lignes, les `GRANT` filtrent les colonnes : les deux sont nécessaires).
- **Annuaire** : lecture de `profiles` par tout utilisateur connecté (déjà le cas) ; `profiles` ajouté à la publication Realtime pour voir arriver les nouveaux inscrits (événement INSERT uniquement). L'email reste dans `auth.users`, jamais exposé.
- **Marque** : valeur par défaut de `about` mise à jour (« Salut ! J'utilise Ndao'Iresaka. »), profils non personnalisés migrés.
- **Points ouverts** (détail dans `Setup/SETUP_MODULE4.md` §5) : canaux Realtime Presence / Broadcast publics, visibilité de `last_seen_at`, absence de limitation de débit.

---
## V2 : appels vocaux et vidéo (implémenté)
Migration : `supabase/migrations/20261208000000_v2_calls.sql` · Tests : section T6 de `supabase/tests/rls_tests.sql` · Guide : `Setup/SETUP_V2_CALLS.md`

| Table | Rôle | SELECT | Écriture |
|---|---|---|---|
| `calls` | un appel : `conversation_id, caller_id, callee_id, kind (audio/video), status, created_at, answered_at, ended_at` | appelant et appelé | RPC uniquement |
| `call_signals` | messages de signalisation WebRTC (`offer / answer / candidate`) | appelant et appelé (`is_call_party`) | RPC `send_call_signal` ; supprimés à la fin de l'appel |

Statuts : `ringing → accepted → ended`, ou `declined / missed / cancelled / failed`.

RPC (exécutables par `authenticated` uniquement) : `start_call(conversation, kind)` (discussion 1-1 seulement, refuse si l'un des deux est déjà en appel), `answer_call(id)` (appelé, dans les 90 s), `end_call(id, reason)` (refus / annulation / raccrochage selon l'état et la personne), `send_call_signal(id, kind, payload)` (≤ 20 ko, ≤ 300 par personne et par appel, appel actif seulement).
Fonctions internes, non appelables depuis le navigateur : `finish_call` (un seul passage ; écrit le journal « Appel vocal · 2:05 » comme message système et supprime les signaux), `cleanup_stale_calls` (sonnerie > 60 s → manqué ; appel accepté > 4 h → terminé).
Realtime : `calls` et `call_signals` ajoutés à la publication (les événements respectent la RLS).
