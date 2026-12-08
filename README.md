# Ndao'Iresaka

Messagerie en temps réel (discussions 1-1 et groupes, pièces jointes, messages vocaux, statuts en ligne / vu, recherche, **appels vocaux et vidéo 1-1**).
**React + Vite + Supabase** (Auth, Postgres + RLS, Storage, Realtime). Version **V2.0** (appels vocaux et vidéo 1-1).

```bash
cp .env.example .env     # VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (clé anon uniquement)
npm install
npm run dev              # http://localhost:5173
npm test                 # tests unitaires (Node, sans dépendance)
npm run build
```

## Organisation
| Dossier | Contenu |
|---|---|
| `src/` | application React (`pages/`, `components/`, `context/`, `hooks/`, `lib/`) |
| `public/` | logo, icônes, manifest |
| `supabase/migrations/` | schéma SQL, RLS, fonctions RPC : à exécuter dans l'ordre des noms de fichiers |
| `supabase/tests/rls_tests.sql` | tests automatisés des droits (transaction annulée à la fin) |
| `supabase/email-templates/` | modèles d'emails de confirmation / réinitialisation |
| `tests/` | tests unitaires JavaScript |
| `Setup/` | guide d'installation et checklist de test par module (commencer par `Setup/README.md`) |
| `docs/DATABASE_DESIGN.md` | conception de la base et matrice des droits |
| `logs/dev.log` | journal de développement |

© 2026 Rijaniaina Andriamandimby
