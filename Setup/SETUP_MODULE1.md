# Module 1 : Auth + Profil : Guide d'installation

## 1. Créer le projet Supabase
1. https://supabase.com → **New project** (garde le mot de passe de la base).
2. **Project Settings → API** : copie `Project URL` et la clé `anon / publishable`.

## 2. Exécuter le schéma SQL
1. **SQL Editor → New query**.
2. Colle le contenu de `supabase/migrations/20261203000000_module1_auth_profiles.sql` → **Run**.
3. Vérifie : **Table Editor → profiles** existe (RLS activé), **Storage → avatars** existe.
4. Teste les règles RLS avec `supabase/tests/rls_tests.sql` (voir `SETUP_MODULE4.md`).

## 3. Configurer l'authentification (Authentication)
**URL Configuration**
- Site URL : `http://localhost:5173`
- Redirect URLs : `http://localhost:5173/**` (ajoute ton domaine de production plus tard)

**Providers → Email** : activé. Garde « Confirm email » activé (recommandé).
Pour tester vite en dev, tu peux le désactiver temporairement.

**Emails** : le SMTP par défaut de Supabase est limité (réservé aux tests). Pour la production, configure un SMTP perso (Resend, Brevo...) dans *Authentication → Emails → SMTP Settings* : voir `SETUP_MODULE4.md` §7.

**OAuth Google**
1. https://console.cloud.google.com → *APIs & Services → Credentials → Create OAuth client ID* (type *Web application*).
2. *Authorized redirect URI* : `https://<ref-projet>.supabase.co/auth/v1/callback`
3. Copie Client ID + Secret dans *Supabase → Authentication → Providers → Google* → Enable.

> GitHub a été retiré au module 4 (Google est le seul fournisseur OAuth) : voir `SETUP_MODULE4.md`.

## 4. Lancer le front
```bash
cp .env.example .env      # puis renseigne VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # http://localhost:5173
```

## 5. Checklist de test
- [ ] Inscription email → mail de confirmation → clic → connecté, ligne créée dans `profiles`
- [ ] Connexion / déconnexion, accès à `/` refusé quand déconnecté
- [ ] Mot de passe oublié → mail → `/reset-password` → nouveau mot de passe
- [ ] Connexion Google → profil créé avec nom + photo Google
- [ ] Modifier nom / username / à propos ; username déjà pris → message d'erreur
- [ ] Upload photo (JPG/PNG/WebP ≤ 2 Mo) ; fichier invalide refusé ; ancienne photo supprimée
- [ ] Un utilisateur A ne peut pas modifier le profil de B (voir tests RLS)

## Notes importantes
- N'utilise **jamais** la clé `service_role` dans le front.
- Avec le flux PKCE, les liens email (confirmation, reset) doivent être ouverts **dans le même navigateur** que celui où la demande a été faite.
- Si « Confirm email » est actif et que l'email existe déjà, Supabase ne renvoie pas d'erreur (protection contre l'énumération de comptes) : c'est voulu.
- Les profils sont lisibles par tous les utilisateurs connectés (nécessaire pour rechercher des contacts). N'y mets aucune donnée sensible.
