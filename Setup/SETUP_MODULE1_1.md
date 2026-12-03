# Module 1.1 : Correctifs & améliorations UI

## À faire pour mettre à jour (dans cet ordre)
1. **SQL Editor** : exécuter `supabase/migrations/20261203010000_module1_1_profile_fix.sql`
   - crée `ensure_profile()` (création du profil manquant) ;
   - rattrape tous les comptes existants sans profil ;
   - vérification : `select count(*) from auth.users u left join public.profiles p on p.id = u.id where p.id is null;` → **0**.
2. **Front** : `npm install` (nouvelle dépendance `lucide-react`) puis `npm run dev`.

## Correctifs
| Problème | Cause | Correction |
|---|---|---|
| Profil = « Chargement… » à l'infini | Aucune ligne dans `profiles` pour ton compte (créé avant le SQL / trigger absent) → `profile` restait `null` | `ensure_profile()` côté SQL + appel automatique côté front ; erreur claire + bouton **Réessayer** au lieu d'un chargement infini |
| Mot de passe non masquable | - | `PasswordInput` (icônes Eye / EyeOff) sur connexion, inscription, reset |
| Couleur principale | - | Orange `#DB4F0A` (variables CSS `--accent*` dans `src/index.css`) |
| Icônes manquantes | - | lucide-react sur tous les boutons et champs ; logos Google / GitHub en SVG |
| Déconnexion sans retour visuel | - | Overlay plein écran « Déconnexion en cours… » (fondu entrée/sortie) |
| Animations | - | Entrée des cartes, spinner sur chaque bouton, focus des champs, shake des erreurs, fondu des avatars ; `prefers-reduced-motion` respecté |

## Nouveaux composants
`Button` / `LinkButton`, `Field`, `PasswordInput`, `Message`, `Splash`, `SignOutOverlay`, `BrandIcons`.
Pour changer la couleur plus tard : modifier `--accent`, `--accent-strong`, `--accent-soft` et `--accent-ring`.
