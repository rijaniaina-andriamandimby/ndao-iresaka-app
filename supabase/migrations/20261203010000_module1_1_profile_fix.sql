-- =====================================================================
-- MODULE 1.1 : Correctif profil introuvable
-- Cause : un utilisateur sans ligne dans public.profiles (compte créé avant
-- le trigger, ou trigger absent) laissait la page Profil bloquée.
-- A exécuter APRES la migration du module 1 (idempotent).
-- =====================================================================

-- 1) Génération d'un username unique (utilisable uniquement côté serveur)
create or replace function public.unique_username(raw text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  base text;
  final text;
begin
  base := lower(regexp_replace(coalesce(raw, ''), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 24);
  final := base;
  while exists (select 1 from public.profiles where username = final) loop
    final := base || '_' || substr(md5(random()::text), 1, 4);
  end loop;
  return final;
end;
$$;
revoke all on function public.unique_username(text) from public, anon, authenticated;

-- 2) ensure_profile() : crée le profil de l'utilisateur connecté s'il manque
--    Appelée par le front (supabase.rpc('ensure_profile')).
create or replace function public.ensure_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  u auth.users%rowtype;
  meta jsonb;
begin
  if uid is null then
    raise exception 'Non authentifié' using errcode = '28000';
  end if;

  select * into p from public.profiles where id = uid;
  if found then return p; end if;

  select * into u from auth.users where id = uid;
  if not found then raise exception 'Utilisateur introuvable'; end if;

  meta := coalesce(u.raw_user_meta_data, '{}'::jsonb);
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    uid,
    public.unique_username(coalesce(meta->>'username', split_part(u.email, '@', 1))),
    left(coalesce(meta->>'display_name', meta->>'full_name', meta->>'name', split_part(u.email, '@', 1)), 60),
    coalesce(meta->>'avatar_url', meta->>'picture')
  )
  returning * into p;
  return p;
end;
$$;
revoke all on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

-- 3) Rattrapage : profils manquants pour les comptes existants
do $$
declare r record;
begin
  for r in
    select u.* from auth.users u
    where not exists (select 1 from public.profiles p where p.id = u.id)
  loop
    insert into public.profiles (id, username, display_name, avatar_url)
    values (
      r.id,
      public.unique_username(coalesce(r.raw_user_meta_data->>'username', split_part(r.email, '@', 1))),
      left(coalesce(r.raw_user_meta_data->>'display_name', r.raw_user_meta_data->>'full_name',
                    r.raw_user_meta_data->>'name', split_part(r.email, '@', 1)), 60),
      coalesce(r.raw_user_meta_data->>'avatar_url', r.raw_user_meta_data->>'picture')
    );
  end loop;
end $$;

-- 4) Diagnostic : doit retourner 0
-- select count(*) from auth.users u left join public.profiles p on p.id = u.id where p.id is null;
