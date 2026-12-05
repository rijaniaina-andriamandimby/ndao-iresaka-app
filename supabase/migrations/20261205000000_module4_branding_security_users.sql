-- =====================================================================
-- MODULE 4 : Ndao'Iresaka - nom, durcissement des droits (RLS) et annuaire
-- Prérequis : modules 1, 1.1, 2, 2.1 et 3 appliqués. Idempotent (rejouable).
-- =====================================================================

-- 1) Renommage : texte « À propos » par défaut ------------------------------
alter table public.profiles
  alter column about set default 'Salut ! J''utilise Ndao''Iresaka.';

-- les profils qui n'ont jamais modifié leur texte suivent le nouveau nom
update public.profiles
   set about = 'Salut ! J''utilise Ndao''Iresaka.'
 where about = 'Salut ! J''utilise ChatApp.';

-- 2) Profils : moindre privilège ---------------------------------------------
-- Avant : la policy « update own » laissait un utilisateur modifier TOUTES les colonnes de sa ligne
-- (created_at, last_seen_at...). Désormais seules les colonnes éditables depuis l'écran Profil sont autorisées.
-- INSERT : fait par le trigger handle_new_user() / ensure_profile() (security definer).
-- DELETE : uniquement par cascade depuis auth.users.
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, about) on public.profiles to authenticated;

-- 3) Annuaire d'utilisateurs : apparition en temps réel des nouveaux inscrits ---
-- (la lecture reste limitée aux utilisateurs connectés par la policy profiles_select_authenticated)
do $$
begin
  begin
    alter publication supabase_realtime add table public.profiles;
  exception when duplicate_object then null;
  end;
end $$;

-- 4) Index pour la recherche par nom dans l'annuaire (tri par display_name) ---
create index if not exists profiles_display_name_idx on public.profiles (display_name);

-- 5) Contrôles (à lancer à la main) --------------------------------------------
-- a) RLS actif partout (doit renvoyer 5 lignes, toutes à true) :
--    select relname, relrowsecurity from pg_class
--     where relnamespace = 'public'::regnamespace and relname in ('profiles','conversations','conversation_members','messages','attachments');
-- b) Colonnes modifiables de profiles par `authenticated` (doit renvoyer 4 colonnes) :
--    select column_name from information_schema.column_privileges
--     where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated' and privilege_type = 'UPDATE';
-- c) Aucun droit pour `anon` (doit renvoyer 0 ligne) :
--    select * from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon';
