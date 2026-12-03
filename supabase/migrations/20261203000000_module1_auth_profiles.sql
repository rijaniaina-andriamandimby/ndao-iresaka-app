-- =====================================================================
-- MODULE 1 : Auth + Profils + Avatars (Storage)
-- A exécuter dans Supabase > SQL Editor (ou via `supabase db push`)
-- =====================================================================

-- 1) Utilitaire : mise à jour automatique de updated_at --------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2) Table profiles (1-1 avec auth.users) ----------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique,
  display_name text not null default '',
  avatar_url   text,
  about        text not null default 'Salut ! J''utilise ChatApp.',
  last_seen_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint username_format check (username ~ '^[a-z0-9_]{3,30}$'),
  constraint display_name_len check (char_length(display_name) <= 60),
  constraint about_len check (char_length(about) <= 140)
);

comment on table public.profiles is 'Profil public de chaque utilisateur (miroir de auth.users).';

-- username insensible à la casse (déjà forcé en minuscules par la contrainte)
create index if not exists profiles_username_idx on public.profiles (username);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3) Création automatique du profil à l'inscription -------------------
--    Fonctionne pour email/mot de passe ET OAuth (Google, GitHub...)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_username text;
  final_username text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- username fourni à l'inscription, sinon dérivé de l'email / nom OAuth
  base_username := lower(regexp_replace(
    coalesce(meta->>'username', split_part(new.email, '@', 1), 'user'),
    '[^a-zA-Z0-9_]', '', 'g'));

  if char_length(base_username) < 3 then
    base_username := 'user' || base_username;
  end if;
  base_username := left(base_username, 24);

  final_username := base_username;
  -- garantit l'unicité en ajoutant un suffixe aléatoire si besoin
  while exists (select 1 from public.profiles where username = final_username) loop
    final_username := base_username || '_' || substr(md5(random()::text), 1, 4);
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_username,
    left(coalesce(meta->>'display_name', meta->>'full_name', meta->>'name', final_username), 60),
    coalesce(meta->>'avatar_url', meta->>'picture')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Row Level Security ----------------------------------------------
alter table public.profiles enable row level security;

-- Lecture : tout utilisateur connecté peut voir les profils (recherche de contacts)
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

-- Modification : uniquement son propre profil
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Pas de policy INSERT / DELETE : l'insertion est faite par le trigger
-- (security definer) et la suppression par cascade depuis auth.users.

-- 5) Storage : bucket "avatars" --------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Convention de chemin : avatars/<user_id>/<fichier>
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars'
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_update_own_folder" on storage.objects;
create policy "avatars_update_own_folder"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars'
         and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_delete_own_folder" on storage.objects;
create policy "avatars_delete_own_folder"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars'
         and (storage.foldername(name))[1] = auth.uid()::text);

-- 6) Backfill : profils pour d'éventuels utilisateurs déjà existants --
insert into public.profiles (id, username, display_name, avatar_url)
select u.id,
       'user_' || substr(md5(u.id::text), 1, 8),
       coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
       u.raw_user_meta_data->>'avatar_url'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
