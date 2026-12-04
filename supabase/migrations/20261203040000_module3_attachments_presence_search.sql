-- =====================================================================
-- MODULE 3 : pièces jointes (images, fichiers, vocaux) + présence + recherche
-- Prérequis : modules 1, 1.1, 2 et 2.1 appliqués. Idempotent.
-- =====================================================================

-- 1) Table attachments -------------------------------------------------
create table if not exists public.attachments (
  id              uuid primary key default gen_random_uuid(),
  message_id      uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  uploader_id     uuid default auth.uid() references public.profiles (id) on delete set null,
  position        int  not null default 0,                -- ordre dans le message
  kind            text not null check (kind in ('image', 'file', 'audio')),
  storage_path    text not null unique,                   -- <conversation_id>/<uuid>-<nom>
  file_name       text not null check (char_length(file_name) between 1 and 200),
  mime_type       text not null,
  size_bytes      bigint not null check (size_bytes >= 0),
  width           int,
  height          int,
  duration_ms     int,
  meta            jsonb not null default '{}'::jsonb,     -- ex. {"waveform":[0.1,0.8,...]}
  created_at      timestamptz not null default now()
);
create index if not exists attachments_message_idx on public.attachments (message_id);
create index if not exists attachments_conv_kind_idx on public.attachments (conversation_id, kind, created_at desc);

alter table public.attachments enable row level security;
revoke all on public.attachments from anon, authenticated;
grant select on public.attachments to authenticated;     -- écriture uniquement via send_attachment_message()

drop policy if exists attachments_select on public.attachments;
create policy attachments_select on public.attachments for select to authenticated
  using (public.is_member(conversation_id));

-- 2) Messages : on peut modifier / supprimer ses messages texte ET médias -----
drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages for update to authenticated
  using (sender_id = auth.uid() and type <> 'system' and deleted_at is null and public.is_member(conversation_id))
  with check (sender_id = auth.uid());

-- Suppression d'un message : ses lignes attachments disparaissent
-- (les fichiers Storage sont supprimés par le client AVANT, via l'API Storage)
create or replace function public.messages_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.attachments where message_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists messages_after_update on public.messages;
create trigger messages_after_update after update on public.messages
  for each row execute function public.messages_after_update();

-- 3) Storage : bucket privé "chat-files" -------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 26214400,
  array['image/jpeg','image/png','image/webp','image/gif',
        'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/aac','audio/x-m4a',
        'application/pdf','application/zip','application/x-zip-compressed','text/plain','text/csv','application/json',
        'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Convention de chemin : <conversation_id>/<fichier> ; renvoie NULL si invalide
create or replace function public.storage_conv_id(p_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;
revoke all on function public.storage_conv_id(text) from public, anon;
grant execute on function public.storage_conv_id(text) to authenticated;

drop policy if exists chat_files_select on storage.objects;
create policy chat_files_select on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and public.is_member(public.storage_conv_id(name)));

drop policy if exists chat_files_insert on storage.objects;
create policy chat_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-files' and public.is_member(public.storage_conv_id(name)));

-- Suppression : le déposant (fichier orphelin) ou l'expéditeur du message qui le contient
drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and (
    owner_id = auth.uid()::text
    or exists (select 1 from public.attachments a join public.messages m on m.id = a.message_id
                where a.storage_path = name and m.sender_id = auth.uid())));

-- 4) Envoi d'un message avec pièces jointes ---------------------------------
-- Le client téléverse d'abord les fichiers dans Storage, puis appelle cette fonction.
-- Taille et type MIME sont relus côté serveur dans storage.objects (non falsifiables).
create or replace function public.send_attachment_message(p_conversation_id uuid, p_caption text, p_attachments jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  cap text := btrim(coalesce(p_caption, ''));
  e record; o record; msg uuid; msg_type text;
  n int; images int := 0; audios int := 0;
begin
  if me is null then raise exception 'Non authentifié' using errcode = '28000'; end if;
  if not public.is_member(p_conversation_id) then raise exception 'Vous ne faites pas partie de cette discussion'; end if;
  if char_length(cap) > 1000 then raise exception 'La légende est limitée à 1000 caractères'; end if;
  if p_attachments is null or jsonb_typeof(p_attachments) <> 'array' then raise exception 'Pièces jointes invalides'; end if;
  n := jsonb_array_length(p_attachments);
  if n not between 1 and 10 then raise exception 'Vous pouvez envoyer de 1 à 10 fichiers à la fois'; end if;

  -- 1re passe : validation + comptage des types
  for e in select value as a from jsonb_array_elements(p_attachments) loop
    select o2.name, o2.metadata into o from storage.objects o2
     where o2.bucket_id = 'chat-files' and o2.name = e.a->>'path';
    if not found or split_part(e.a->>'path', '/', 1) <> p_conversation_id::text then
      raise exception 'Fichier introuvable ou chemin invalide';
    end if;
    case split_part(coalesce(o.metadata->>'mimetype', ''), '/', 1)
      when 'image' then images := images + 1;
      when 'audio' then audios := audios + 1;
      else null;
    end case;
  end loop;

  msg_type := case when images = n then 'image' when audios = 1 and n = 1 then 'audio' else 'file' end;
  insert into public.messages (conversation_id, sender_id, type, content)
  values (p_conversation_id, me, msg_type, cap) returning id into msg;

  -- 2e passe : insertion
  for e in select value as a, ordinality as idx from jsonb_array_elements(p_attachments) with ordinality loop
    select o2.name, o2.metadata into o from storage.objects o2
     where o2.bucket_id = 'chat-files' and o2.name = e.a->>'path';
    insert into public.attachments (message_id, conversation_id, uploader_id, position, kind, storage_path,
                                    file_name, mime_type, size_bytes, width, height, duration_ms, meta)
    values (msg, p_conversation_id, me, (e.idx - 1)::int,
      case split_part(coalesce(o.metadata->>'mimetype', ''), '/', 1) when 'image' then 'image' when 'audio' then 'audio' else 'file' end,
      o.name,
      left(coalesce(nullif(btrim(e.a->>'file_name'), ''), 'fichier'), 200),
      coalesce(o.metadata->>'mimetype', 'application/octet-stream'),
      coalesce((o.metadata->>'size')::bigint, 0),
      case when (e.a->>'width')::int between 1 and 20000 then (e.a->>'width')::int end,
      case when (e.a->>'height')::int between 1 and 20000 then (e.a->>'height')::int end,
      case when (e.a->>'duration_ms')::int between 0 and 600000 then (e.a->>'duration_ms')::int end,
      case when jsonb_typeof(e.a->'waveform') = 'array' and jsonb_array_length(e.a->'waveform') <= 64
           then jsonb_build_object('waveform', e.a->'waveform') else '{}'::jsonb end);
  end loop;
  return msg;
end $$;

-- 5) Présence : dernière connexion --------------------------------------------
create or replace function public.touch_last_seen()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

-- 6) Recherche de messages (texte de message + nom de fichier) ---------------------
create or replace function public.search_messages(p_query text, p_limit int default 30)
returns table (
  message_id uuid, conversation_id uuid, message_type text, content text, created_at timestamptz,
  sender_id uuid, sender_name text, attachment_name text,
  type text, title text, avatar_url text, other_display_name text, other_username text, other_avatar_url text)
language sql stable security definer set search_path = '' as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
           char_length(btrim(coalesce(p_query, ''))) as len)
  select m.id, m.conversation_id, m.type, m.content, m.created_at, m.sender_id, sp.display_name,
         (select a.file_name from public.attachments a where a.message_id = m.id and a.file_name ilike q.pat order by a.position limit 1),
         c.type, c.title, c.avatar_url, o.display_name, o.username, o.avatar_url
    from q, public.messages m
    join public.conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = auth.uid()
    join public.conversations c on c.id = m.conversation_id
    left join public.profiles sp on sp.id = m.sender_id
    left join lateral (
      select p.display_name, p.username, p.avatar_url
        from public.conversation_members m2 join public.profiles p on p.id = m2.user_id
       where c.type = 'direct' and m2.conversation_id = c.id and m2.user_id <> auth.uid() limit 1) o on true
   where auth.uid() is not null and q.len >= 2 and m.deleted_at is null and m.type <> 'system'
     and (m.content ilike q.pat
          or exists (select 1 from public.attachments a where a.message_id = m.id and a.file_name ilike q.pat))
   order by m.created_at desc
   limit least(coalesce(p_limit, 30), 50);
$$;

-- 7) list_my_conversations : ajoute other_last_seen_at (le type de retour change) ----
drop function if exists public.list_my_conversations();
create function public.list_my_conversations()
returns table (
  id uuid, type text, title text, avatar_url text, last_message_at timestamptz,
  is_archived boolean, unread_count bigint,
  other_user_id uuid, other_username text, other_display_name text, other_avatar_url text, other_last_seen_at timestamptz,
  last_message_id uuid, last_message_content text, last_message_type text, last_message_sender_id uuid,
  last_message_sender_name text, last_message_deleted boolean, last_message_created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.title, c.avatar_url, c.last_message_at, cm.is_archived,
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.created_at > cm.last_read_at
             and m.deleted_at is null and m.sender_id is distinct from auth.uid()),
         o.id, o.username, o.display_name, o.avatar_url, o.last_seen_at,
         lm.id, lm.content, lm.type, lm.sender_id, sp.display_name, (lm.deleted_at is not null), lm.created_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    left join lateral (
      select p.id, p.username, p.display_name, p.avatar_url, p.last_seen_at
        from public.conversation_members m2 join public.profiles p on p.id = m2.user_id
       where c.type = 'direct' and m2.conversation_id = c.id and m2.user_id <> auth.uid() limit 1) o on true
    left join lateral (
      select * from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
    left join public.profiles sp on sp.id = lm.sender_id
   where auth.uid() is not null and cm.user_id = auth.uid()
   order by c.last_message_at desc;
$$;

-- 8) Droits d'exécution --------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['send_attachment_message(uuid,text,jsonb)', 'touch_last_seen()',
                           'search_messages(text,int)', 'list_my_conversations()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
