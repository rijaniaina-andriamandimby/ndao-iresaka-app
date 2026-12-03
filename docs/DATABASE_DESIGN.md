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
