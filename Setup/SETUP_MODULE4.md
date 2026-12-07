# Module 4 : Ndao'Iresaka (identité), sécurité RLS, tests, OAuth Google, emails, annuaire

Version de l'application : **V1.0** (`package.json` → `1.0.0`).

## 1. Ce qui change

| Sujet | Détail |
|---|---|
| Nouveau nom | **Ndao'Iresaka** partout : titre de l'onglet (`(3) Ndao'Iresaka` avec les non lus), pages de connexion, barre latérale, `index.html`, manifest, texte « À propos » par défaut. Le nom est centralisé dans `src/lib/app.js`. |
| Logo | Votre image a été détourée (fond transparent) : `public/logo.png` (774 px) et `public/logo-sm.png`. Icône de l'app (favicon, iOS, Android) = la bulle du logo en blanc sur carré orange : `favicon-32.png`, `apple-touch-icon.png`, `icon-192/512.png`, `icon-512-maskable.png`. |
| GitHub retiré | Bouton, icône et code supprimés. Il reste uniquement « Continuer avec Google » (voir §6 pour désactiver aussi le fournisseur côté Supabase). |
| Pied de page | En bas à droite des pages de connexion / inscription / mot de passe : `V1.0 · © 2026 Rijaniaina Andriamandimby`. La version vient de `package.json`. |
| Icônes | Les 5 emojis restants (👋 📎 📷 🎤) sont remplacés par des icônes **Lucide** (`Hand`, `Paperclip`, `Camera`, `Mic`). Un test vérifie qu'aucun emoji ne revient dans `src/`. |
| Annuaire | Onglet **Utilisateurs** dans la barre latérale + liste affichée dès l'ouverture de « Nouveau message » / « Nouveau groupe » (plus besoin de taper 2 lettres). |

## 2. Installation / mise à jour

1. **SQL Editor** : exécuter `supabase/migrations/20261205000000_module4_branding_security_users.sql` (idempotent).
2. **Front** : `npm install` puis `npm run dev` (aucune nouvelle dépendance).
3. **Lancer les tests** (§4) : `npm test` puis le script SQL `supabase/tests/rls_tests.sql`.

## 3. Annuaire des utilisateurs

- **Onglet « Utilisateurs »** : tous les inscrits (sauf vous), les personnes **en ligne en premier**, puis ordre alphabétique. Un clic ouvre (ou crée) la discussion 1-1. La barre de recherche filtre par nom ou `@pseudo`.
- Les **50 premiers** sont chargés ; au-delà, un message invite à utiliser la recherche (le total est affiché : « 128 utilisateurs inscrits · 5 en ligne »).
- Un **nouvel inscrit apparaît en temps réel** (la migration ajoute `profiles` à la publication Realtime, événement INSERT uniquement). Filet de sécurité : rechargement au retour sur l'onglet.
- Confidentialité : l'annuaire n'expose que `username`, `display_name`, `avatar_url`, `about`, `last_seen_at`. **L'email n'est jamais exposé** (il reste dans `auth.users`, inaccessible au front).
- Pour une communauté privée, on pourra plus tard limiter l'annuaire (groupes / invitations) : à discuter avant d'ouvrir l'inscription au public.

## 4. Tests

### 4.1 Tests unitaires JavaScript : `npm test`
Aucune dépendance (lanceur intégré de Node ≥ 18). Dossier `tests/` : 26 tests.

| Fichier | Couvre |
|---|---|
| `files.test.js` | types MIME, extensions Office, limite 25 Mo, fichier vide, SVG/HTML refusés, `formatSize`, `safeName` |
| `format.test.js` | dates (Aujourd'hui / Hier), « Vu(e) il y a… », durée, normalisation des accents |
| `chat.test.js` | aperçus de discussion (préfixe « Vous : », médias → icône Lucide, aucun emoji) |
| `authErrors.test.js` | lecture / traduction des erreurs OAuth renvoyées dans l'URL |
| `app.test.js` | nom, auteur, version `V1.0` ; plus de « ChatApp », de GitHub ni d'emoji dans `src/` |

### 4.2 Tests RLS automatisés : `supabase/tests/rls_tests.sql`
Remplace les deux anciens fichiers de tests « manuels » (`tests_rls_module1/2.sql`, qui n'étaient que des commentaires).
Coller le fichier **en entier** dans le SQL Editor → *Run*. Tout est exécuté dans une transaction **annulée à la fin** (aucune donnée conservée). Dernière ligne attendue : `TOUS LES TESTS RLS SONT PASSES`. En cas d'échec, un message `ECHEC [Tn.m] …` indique la règle violée ; lancer alors `rollback;`.

Couverture (≈ 50 vérifications) : profils (lecture, écriture limitée à soi, colonnes protégées, INSERT/DELETE interdits, anonyme bloqué), conversations 1-1 (idempotence, non-membre sans accès, usurpation de `sender_id`, écritures directes interdites), messages (édition, suppression douce irréversible, pas de DELETE), groupes (actions réservées aux admins, dernier admin protégé), pièces jointes et Storage (membres uniquement, pas d'INSERT direct), anonyme (aucune table ni fonction).

> Limite à connaître : ces tests ont été **écrits et relus mais pas exécutés** dans l'environnement où ce module a été préparé (pas de base Supabase accessible). Lancez-les une première fois chez vous ; si une assertion échoue à cause d'une différence de version Supabase, corrigez le test **ou** la règle selon le cas.

## 5. Audit sécurité RLS

**Corrigé dans la migration du module 4**
- `profiles` : la policy « modifier son profil » autorisait la modification de **toutes** les colonnes de sa propre ligne (`created_at`, `last_seen_at`…). Désormais `UPDATE` n'est accordé que sur `username, display_name, avatar_url, about`. `INSERT`/`DELETE` révoqués (le trigger / `ensure_profile()` créent le profil), `anon` n'a plus aucun droit sur la table.

**Vérifié, conforme** : RLS actif sur les 5 tables ; `sender_id` impossible à usurper ; pas de `DELETE` sur `messages` ; écritures de conversations / membres uniquement par RPC ; fonctions `security definer` avec `search_path = ''` ; `anon` sans `EXECUTE` sur les RPC ; bucket `chat-files` privé, lecture / dépôt réservés aux membres, type et taille relus côté serveur ; recherche limitée aux conversations de l'utilisateur.

**Points d'attention restants (non bloquants, à traiter avant une ouverture au grand public)**

| # | Sujet | Risque | Piste |
|---|---|---|---|
| 1 | Canaux Realtime `presence:app` et `typing:<id>` publics (Realtime Authorization non activée) | Quelqu'un possédant la clé anon peut s'y abonner : voir qui est en ligne, simuler « écrit… » | Canaux privés (`config: { private: true }`) + policies sur `realtime.messages` |
| 2 | Mot de passe minimum : 8 imposé par l'interface, mais **6 par défaut côté Supabase** | Un appel direct à l'API accepte 6 caractères | *Authentication → Providers → Email* : « Minimum password length » = 8 (et activer la protection contre les mots de passe compromis si votre offre le permet) |
| 3 | `last_seen_at`, `last_read_at`, `is_archived` visibles par les autres utilisateurs / membres | Fuite d'habitudes d'usage | Option de confidentialité (module futur) |
| 4 | Bucket `avatars` public avec listing autorisé | Les identifiants utilisateurs sont déductibles | Acceptable pour des avatars ; sinon retirer le listing |
| 5 | Aucune limite de débit (messages, créations de groupes) | Spam | Quotas via `pg_net`/Edge Function ou trigger de limitation |
| 6 | Redirect URLs `http://localhost:5173/**` | OK en dev | En production : uniquement le domaine exact |

## 6. OAuth Google (Gmail)

**Revue du code** : `signInWithOAuth({ provider: 'google', redirectTo, queryParams: { prompt: 'select_account' } })`. Améliorations apportées : choix du compte Gmail à chaque connexion (évite de rester collé au dernier compte du navigateur), messages d'erreur lisibles si l'utilisateur refuse l'accès (avant : aucun message), boutons réactivés au retour arrière. Le profil est créé par le trigger avec le nom et la photo Google (`full_name`, `picture`), le pseudo est dérivé de l'adresse Gmail avec suffixe aléatoire si déjà pris.

**Checklist de configuration** (à vérifier dans vos consoles) :
1. **Google Cloud Console → Google Auth Platform** : nom de l'application *Ndao'Iresaka*, logo (utilisez `public/icon-192.png`), email d'assistance.
2. **Statut de publication** : en mode *Testing*, seuls les « utilisateurs test » listés (100 max) peuvent se connecter. Pour que n'importe quel Gmail puisse entrer : **Publier l'application**. Avec les seules portées de base (`openid`, `email`, `profile`), aucune vérification approfondie n'est normalement requise.
3. **Identifiants → ID client OAuth → Application Web** : *URI de redirection autorisé* = `https://<ref-projet>.supabase.co/auth/v1/callback` (c'est le seul indispensable ; ce n'est pas l'adresse de votre site).
4. **Supabase → Authentication → Providers → Google** : activer, coller Client ID et Secret.
5. **Supabase → Authentication → URL Configuration** : *Site URL* et *Redirect URLs* = votre adresse (`http://localhost:5173/**` en dev, votre domaine en production). Sans cela : retour sur une mauvaise page ou erreur « redirect_uri_mismatch ».

**Scénarios à tester** (non exécutés ici : je n'ai pas accès à vos projets Google / Supabase)
- [ ] Nouveau Gmail → arrivée dans l'application, profil avec nom + photo Google
- [ ] Même Gmail une 2ᵉ fois → pas de doublon de profil
- [ ] Bouton Google puis retour arrière du navigateur → boutons à nouveau cliquables
- [ ] Refuser l'accès sur l'écran Google → retour sur la connexion avec « Connexion annulée ou refusée par Google. »
- [ ] Compte créé par email + mot de passe avec la même adresse Gmail → Supabase relie automatiquement les identités si l'adresse est vérifiée (un seul compte, deux méthodes de connexion)

**Désactiver GitHub** : retirer le bouton ne suffit pas, l'API Supabase accepterait encore `provider=github` si le fournisseur reste actif. → *Authentication → Providers → GitHub* : **désactiver**, puis supprimer l'OAuth App côté GitHub si elle n'est plus utilisée. Les comptes déjà créés via GitHub restent dans la base : ils ne pourront plus se connecter sauf s'ils définissent un mot de passe (« Mot de passe oublié ») avec la même adresse email.

## 7. Changer l'adresse d'envoi des emails de confirmation

**Oui, c'est possible**, via un **SMTP personnalisé**.

L'envoi par défaut de Supabase est réservé aux tests : il n'écrit qu'aux adresses de l'équipe du projet et avec un quota minuscule. C'est pourquoi des inscrits « normaux » peuvent ne jamais recevoir leur mail de confirmation.

**Où** : *Supabase → Authentication → Emails → SMTP Settings → Enable custom SMTP*.
Champs : **Sender email** (l'adresse d'expédition, ex. `no-reply@votredomaine.com`), **Sender name** (ex. `Ndao'Iresaka`), Host, Port, Username, Password. Dès que le SMTP personnalisé est actif, le quota n'est plus celui du test et l'onglet **Templates** devient modifiable.

| Option | Adresse d'envoi | Remarques |
|---|---|---|
| **Brevo** (recommandé pour démarrer) | un expéditeur vérifié par Brevo, éventuellement une adresse Gmail dont vous confirmez la propriété ; mieux : une adresse sur votre domaine | gratuit dans la limite d'un quota quotidien ; l'adresse d'expédition doit correspondre à un expéditeur validé chez eux |
| **Resend / Mailgun / Postmark / Amazon SES** | adresse sur **un domaine que vous possédez** (enregistrements SPF + DKIM) | meilleure délivrabilité ; il faut un nom de domaine |
| **Gmail** (`smtp.gmail.com`, port 465, mot de passe d'application) | l'adresse Gmail elle-même (Sender email = Username) | possible pour de petits tests, mais plafond d'envoi bas et risque de classement en spam : à éviter en production |

**Modèles aux couleurs de Ndao'Iresaka** : copiez `supabase/email-templates/confirm-signup.html` (*Confirm sign up*) et `reset-password.html` (*Reset password*) dans *Authentication → Emails → Templates*, avec les objets « Confirmez votre compte Ndao'Iresaka » et « Réinitialisez votre mot de passe Ndao'Iresaka ». Le logo s'affiche une fois le site en ligne (il est servi par `{{ .SiteURL }}/logo-sm.png`).

À savoir :
- Aucun changement de code : l'adresse d'expédition et le nom se règlent uniquement côté Supabase.
- Avec le flux PKCE, ouvrir le lien de confirmation dans **un autre navigateur** (ex. navigateur intégré à l'appli Gmail) ne crée pas de session, **mais l'adresse est bien confirmée** : il suffit de se connecter ensuite.
- Réglage *Minimum interval per user* (60 s par défaut) : limite la fréquence des emails vers un même utilisateur.

## 8. Checklist globale du module 4
- [ ] `npm install && npm test` : 26 tests verts
- [ ] Migration 4 exécutée ; `rls_tests.sql` → « TOUS LES TESTS RLS SONT PASSES »
- [ ] Onglet du navigateur : icône bulle orange + « Ndao'Iresaka »
- [ ] Page de connexion : logo, **un seul** bouton (Google), `V1.0 · © 2026 Rijaniaina Andriamandimby` en bas à droite
- [ ] Onglet **Utilisateurs** : liste immédiate, en ligne en premier ; clic → discussion
- [ ] Nouveau message / Nouveau groupe : liste visible sans saisie
- [ ] Aperçus de discussion : icônes appareil photo / micro / trombone (plus d'emoji)
- [ ] Google : scénarios du §6 ; GitHub désactivé côté Supabase
- [ ] SMTP personnalisé actif ; inscription d'un compte externe → mail reçu depuis la nouvelle adresse

## Dépannage
| Symptôme | Cause probable |
|---|---|
| `permission denied for table profiles` à l'enregistrement du profil | une colonne hors `username / display_name / avatar_url / about` est mise à jour par le front |
| L'annuaire ne montre pas un nouvel inscrit tout de suite | `profiles` absent de la publication Realtime : rechargement au retour sur l'onglet, ou ré-exécuter la migration |
| « redirect_uri_mismatch » (Google) | l'URI `…supabase.co/auth/v1/callback` n'est pas déclarée chez Google |
| Seuls certains Gmail peuvent se connecter | application Google en mode *Testing* |
| Mail de confirmation jamais reçu | SMTP personnalisé non activé (envoi réservé à l'équipe du projet), ou expéditeur non vérifié chez le fournisseur |
| Icône / logo inchangés | cache du navigateur : rechargement forcé (Ctrl+F5) |

## 9. Nom affiché sur l'écran Google « Sélectionnez un compte »
Cet écran appartient à Google, pas à l'application : il n'est pas modifiable dans le code. Il affiche le nom de l'app configuré chez Google, ou à défaut le domaine de redirection (`xxxx.supabase.co`).
1. **Google Cloud Console → Google Auth Platform → Branding** : *App name* = `Ndao'Iresaka`, logo (`public/icon-192.png`), email d'assistance, domaine de l'application. Enregistrer (une vérification de la marque par Google peut être demandée pour afficher le logo).
2. Pour ne plus voir `…supabase.co` du tout : activer un **domaine personnalisé Supabase** (option payante, ex. `auth.votredomaine.com`) et l'utiliser comme URI de redirection chez Google.

## 10. Pages légales (anglais)
- `/terms` (Terms of Use) et `/privacy` (Privacy Policy) : pages publiques (accessibles connecté ou non), code dans `src/pages/Legal.jsx`.
- Liens : pied de page des pages de connexion / inscription / profil, et phrase d'acceptation sur l'inscription.
- **À faire avant la mise en production** : remplacer `APP_CONTACT_EMAIL` dans `src/lib/app.js` (valeur actuelle `contact@example.com`), mettre à jour `LEGAL_UPDATED`, vérifier la loi applicable (Madagascar par défaut) et l'âge minimum (13 ans). Textes de modèle : à faire relire par un juriste.
- Google Auth Platform → Branding demande des liens : *Privacy policy* = `https://votre-domaine/privacy`, *Terms of service* = `https://votre-domaine/terms`.
