-- =====================================================================
-- MODULE 2 : Messagerie 1-1 + groupes + édition + archivage (temps réel)
-- A exécuter APRES les migrations des modules 1 et 1.1.
-- Principe : les clients LISENT via RLS, mais toute écriture sensible passe
-- par des fonctions RPC (security definer) qui valident les droits.
-- =====================================================================

-- 2) Tables -----------------------------------------------------------
create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  type            text not null check (type in ('direct', 'group')),
  title           text,
  avatar_url      text,
  direct_key      text unique,                      -- "uidMin:uidMax" : une seule conversation 1-1 par paire
  created_by      uuid references public.profiles (id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint group_has_title check (type <> 'group' or coalesce(char_length(btrim(title)), 0) between 1 and 60),
  constraint direct_has_key  check ((type = 'direct') = (direct_key is not null))
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            text not null default 'member' check (role in ('admin', 'member')),
  is_archived     boolean not null default false,   -- archivage PAR utilisateur
  last_read_at    timestamptz not null default now(),
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid default auth.uid() references public.profiles (id) on delete set null,
  type            text not null default 'text' check (type in ('text', 'image', 'file', 'audio', 'system')),
  content         text not null default '',
  edited_at       timestamptz,
  deleted_at      timestamptz,                      -- suppression "douce"
  created_at      timestamptz not null default now(),
  constraint content_len       check (char_length(content) <= 4000),
  constraint content_not_empty check (deleted_at is not null or type <> 'text' or char_length(btrim(content)) > 0)
);
create index if not exists messages_conv_created_idx on public.messages (conversation_id, created_at desc);

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

-- 2b) Helpers RLS (créés APRES les tables : les fonctions SQL sont validées à la création) (security definer => évitent la récursion infinie des policies)
create or replace function public.is_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members
                  where conversation_id = p_conversation_id and user_id = auth.uid());
$$;

create or replace function public.is_admin(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members
                  where conversation_id = p_conversation_id and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.display_of(p_user_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(display_name), ''), username) from public.profiles where id = p_user_id;
$$;

-- 3) Triggers messages ------------------------------------------------
-- Edition / suppression : horodatage et blocage des champs immuables
create or replace function public.messages_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.deleted_at is not null then
    raise exception 'Ce message a été supprimé';
  end if;
  new.id := old.id; new.conversation_id := old.conversation_id; new.sender_id := old.sender_id;
  new.type := old.type; new.created_at := old.created_at;
  if new.deleted_at is not null then          -- suppression : on efface le contenu
    new.deleted_at := now();
    new.content := '';
    new.edited_at := old.edited_at;
  elsif new.content is distinct from old.content then
    new.edited_at := now();
  end if;
  return new;
end $$;
drop trigger if exists messages_before_update on public.messages;
create trigger messages_before_update before update on public.messages
  for each row execute function public.messages_before_update();

-- Nouveau message : remonte la conversation + la sort des archives de tous les membres
create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members set is_archived = false
   where conversation_id = new.conversation_id and is_archived;
  return new;
end $$;
drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- 4) RLS + privilèges ---------------------------------------------------
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;

revoke all on public.conversations, public.conversation_members, public.messages from anon;
-- Aucune écriture directe sur conversations / membres : uniquement via RPC
revoke insert, update, delete on public.conversations, public.conversation_members from authenticated;
-- Messages : le client peut insérer (conversation_id, content), modifier (content, deleted_at), jamais DELETE
revoke insert, update, delete on public.messages from authenticated;
grant insert (conversation_id, content) on public.messages to authenticated;
grant update (content, deleted_at)      on public.messages to authenticated;

drop policy if exists conversations_select on public.conversations;
create policy conversations_select on public.conversations for select to authenticated
  using (public.is_member(id));

drop policy if exists members_select on public.conversation_members;
create policy members_select on public.conversation_members for select to authenticated
  using (public.is_member(conversation_id));

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.is_member(conversation_id));

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and type = 'text' and public.is_member(conversation_id));

drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages for update to authenticated
  using (sender_id = auth.uid() and type = 'text' and deleted_at is null and public.is_member(conversation_id))
  with check (sender_id = auth.uid());

-- 5) Fonctions RPC -------------------------------------------------------
create or replace function public.start_direct_conversation(p_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); conv uuid; k text;
begin
  if me is null then raise exception 'Non authentifié' using errcode = '28000'; end if;
  if p_user_id is null or p_user_id = me then raise exception 'Destinataire invalide'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'Utilisateur introuvable'; end if;
  k := least(me::text, p_user_id::text) || ':' || greatest(me::text, p_user_id::text);
  insert into public.conversations (type, direct_key, created_by) values ('direct', k, me)
  on conflict (direct_key) do update set updated_at = now() returning id into conv;
  insert into public.conversation_members (conversation_id, user_id) values (conv, me), (conv, p_user_id)
  on conflict do nothing;
  update public.conversation_members set is_archived = false where conversation_id = conv and user_id = me;
  return conv;
end $$;

create or replace function public.create_group(p_title text, p_member_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); conv uuid; t text := btrim(coalesce(p_title, '')); ids uuid[];
begin
  if me is null then raise exception 'Non authentifié' using errcode = '28000'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'Le nom du groupe doit contenir 1 à 60 caractères'; end if;
  select coalesce(array_agg(distinct u), '{}'::uuid[]) into ids
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as u
   where u <> me and exists (select 1 from public.profiles p where p.id = u);
  if coalesce(array_length(ids, 1), 0) < 1 then raise exception 'Ajoutez au moins un autre membre'; end if;
  if array_length(ids, 1) > 255 then raise exception 'Un groupe est limité à 256 membres'; end if;
  insert into public.conversations (type, title, created_by) values ('group', t, me) returning id into conv;
  insert into public.conversation_members (conversation_id, user_id, role) values (conv, me, 'admin');
  insert into public.conversation_members (conversation_id, user_id) select conv, unnest(ids);
  insert into public.messages (conversation_id, sender_id, type, content)
  values (conv, me, 'system', public.display_of(me) || ' a créé le groupe « ' || t || ' »');
  return conv;
end $$;

create or replace function public.add_group_members(p_conversation_id uuid, p_user_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); names text; total int;
begin
  if not public.is_admin(p_conversation_id) then raise exception 'Action réservée aux administrateurs du groupe'; end if;
  if not exists (select 1 from public.conversations where id = p_conversation_id and type = 'group') then
    raise exception 'Ce n''est pas un groupe'; end if;
  select count(*) into total from public.conversation_members where conversation_id = p_conversation_id;
  if total + coalesce(array_length(p_user_ids, 1), 0) > 256 then raise exception 'Un groupe est limité à 256 membres'; end if;
  with ins as (
    insert into public.conversation_members (conversation_id, user_id)
    select p_conversation_id, s.u from (select distinct unnest(p_user_ids) as u) s
     where exists (select 1 from public.profiles p where p.id = s.u)
    on conflict do nothing returning user_id)
  select string_agg(public.display_of(user_id), ', ') into names from ins;
  if names is not null then
    insert into public.messages (conversation_id, sender_id, type, content)
    values (p_conversation_id, me, 'system', public.display_of(me) || ' a ajouté ' || names);
  end if;
end $$;

create or replace function public.remove_group_member(p_conversation_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.is_admin(p_conversation_id) then raise exception 'Action réservée aux administrateurs du groupe'; end if;
  if p_user_id = me then raise exception 'Utilisez « Quitter le groupe »'; end if;
  delete from public.conversation_members where conversation_id = p_conversation_id and user_id = p_user_id;
  if found then
    insert into public.messages (conversation_id, sender_id, type, content)
    values (p_conversation_id, me, 'system', public.display_of(me) || ' a retiré ' || public.display_of(p_user_id));
  end if;
end $$;

create or replace function public.leave_group(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.conversations c join public.conversation_members m on m.conversation_id = c.id
                  where c.id = p_conversation_id and c.type = 'group' and m.user_id = me) then
    raise exception 'Vous ne faites pas partie de ce groupe'; end if;
  insert into public.messages (conversation_id, sender_id, type, content)
  values (p_conversation_id, me, 'system', public.display_of(me) || ' a quitté le groupe');
  delete from public.conversation_members where conversation_id = p_conversation_id and user_id = me;
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation_id) then
    delete from public.conversations where id = p_conversation_id;            -- plus personne : suppression
  elsif not exists (select 1 from public.conversation_members where conversation_id = p_conversation_id and role = 'admin') then
    update public.conversation_members set role = 'admin'                      -- promeut le plus ancien membre
     where (conversation_id, user_id) = (select conversation_id, user_id from public.conversation_members
              where conversation_id = p_conversation_id order by joined_at limit 1);
  end if;
end $$;

create or replace function public.set_member_role(p_conversation_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.is_admin(p_conversation_id) then raise exception 'Action réservée aux administrateurs du groupe'; end if;
  if p_role not in ('admin', 'member') then raise exception 'Rôle invalide'; end if;
  if p_role = 'member' and not exists (select 1 from public.conversation_members
        where conversation_id = p_conversation_id and role = 'admin' and user_id <> p_user_id) then
    raise exception 'Le groupe doit conserver au moins un administrateur'; end if;
  update public.conversation_members set role = p_role
   where conversation_id = p_conversation_id and user_id = p_user_id;
  if not found then raise exception 'Membre introuvable'; end if;
  if p_role = 'admin' then
    insert into public.messages (conversation_id, sender_id, type, content)
    values (p_conversation_id, me, 'system', public.display_of(p_user_id) || ' est maintenant administrateur');
  end if;
end $$;

create or replace function public.rename_group(p_conversation_id uuid, p_title text)
returns void language plpgsql security definer set search_path = '' as $$
declare t text := btrim(coalesce(p_title, ''));
begin
  if not public.is_admin(p_conversation_id) then raise exception 'Action réservée aux administrateurs du groupe'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'Le nom du groupe doit contenir 1 à 60 caractères'; end if;
  update public.conversations set title = t where id = p_conversation_id and type = 'group';
  insert into public.messages (conversation_id, sender_id, type, content)
  values (p_conversation_id, auth.uid(), 'system', public.display_of(auth.uid()) || ' a renommé le groupe « ' || t || ' »');
end $$;

create or replace function public.set_conversation_archived(p_conversation_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members set is_archived = p_archived
   where conversation_id = p_conversation_id and user_id = auth.uid();
  if not found then raise exception 'Discussion introuvable'; end if;
end $$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members set last_read_at = now()
   where conversation_id = p_conversation_id and user_id = auth.uid();
end $$;

-- Liste des discussions (security INVOKER : la RLS s'applique)
create or replace function public.list_my_conversations()
returns table (
  id uuid, type text, title text, avatar_url text, last_message_at timestamptz,
  is_archived boolean, unread_count bigint,
  other_user_id uuid, other_username text, other_display_name text, other_avatar_url text,
  last_message_id uuid, last_message_content text, last_message_type text, last_message_sender_id uuid,
  last_message_sender_name text, last_message_deleted boolean, last_message_created_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.type, c.title, c.avatar_url, c.last_message_at, cm.is_archived,
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.created_at > cm.last_read_at
             and m.deleted_at is null and m.sender_id is distinct from auth.uid()),
         o.id, o.username, o.display_name, o.avatar_url,
         lm.id, lm.content, lm.type, lm.sender_id, sp.display_name, (lm.deleted_at is not null), lm.created_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    left join lateral (
      select p.id, p.username, p.display_name, p.avatar_url
        from public.conversation_members m2 join public.profiles p on p.id = m2.user_id
       where c.type = 'direct' and m2.conversation_id = c.id and m2.user_id <> auth.uid() limit 1) o on true
    left join lateral (
      select * from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
    left join public.profiles sp on sp.id = lm.sender_id
   where cm.user_id = auth.uid()
   order by c.last_message_at desc;
$$;

-- Droits d'exécution : utilisateurs connectés uniquement
do $$
declare f text;
begin
  foreach f in array array[
    'is_member(uuid)', 'is_admin(uuid)', 'start_direct_conversation(uuid)', 'create_group(text,uuid[])',
    'add_group_members(uuid,uuid[])', 'remove_group_member(uuid,uuid)', 'leave_group(uuid)',
    'set_member_role(uuid,uuid,text)', 'rename_group(uuid,text)', 'set_conversation_archived(uuid,boolean)',
    'mark_conversation_read(uuid)', 'list_my_conversations()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.display_of(uuid) from public, anon, authenticated;

-- 6) Temps réel (Supabase Realtime) -------------------------------------
do $$
declare t text;
begin
  foreach t in array array['messages', 'conversation_members', 'conversations'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
