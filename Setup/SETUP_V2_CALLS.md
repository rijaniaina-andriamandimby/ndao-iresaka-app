# V2 : appels vocaux et vidéo (1 à 1)

Version de l'application : **V2.0** (`package.json` → `2.0.0`).

## 1. Ce qui est livré

- Boutons **Appel vocal** (téléphone) et **Appel vidéo** (caméra) dans l'en-tête de chaque discussion à deux.
- Écran d'appel plein écran : sonnerie, refuser / répondre, micro coupé, caméra coupée, durée, raccrocher, aperçu de sa propre caméra, « Reconnexion… » en cas de coupure réseau.
- **Appel entrant** : sonnerie + vibration, titre de l'onglet « Appel entrant · Nom », notification du navigateur si l'onglet est en arrière-plan (autorisation demandée au premier appel).
- **Journal d'appel** dans la discussion : « Appel vocal · 2:05 », « Appel vidéo manqué », « Appel vocal refusé »… (avec icône).
- Gestion de l'occupation (« Votre contact est déjà en appel »), abandon automatique de la sonnerie après 45 s, récupération d'un appel entrant après rechargement de la page.

**Non inclus (volontairement)** : appels de groupe, partage d'écran, appels reçus application fermée (pas de notifications push), changement de caméra avant/arrière, passage vocal → vidéo en cours d'appel. Voir §7.

## 2. Comment ça marche

L'audio et la vidéo circulent **directement entre les deux navigateurs** (WebRTC, chiffrés, jamais enregistrés). Supabase ne joue que le rôle de standard téléphonique :

```
Alice                          Supabase                          Bob
  | start_call (RPC) ------------> calls (ringing) --realtime--> | sonnerie
  | offre SDP (send_call_signal) -> call_signals ---realtime---> |
  |                                 <-- answer_call (RPC) -------| décroche
  | <---realtime--- réponse SDP + candidats ICE <---------------|
  |<============== audio / vidéo en direct (WebRTC) ============>|
  | end_call (RPC) --------------> journal + signaux supprimés
```

- Tables `calls` (qui, à qui, type, statut, durée) et `call_signals` (messages techniques). **RLS** : seuls l'appelant et l'appelé les lisent ; **aucune écriture directe**, tout passe par des fonctions RPC qui vérifient les droits.
- Choix d'architecture : la signalisation passe par des **tables protégées par RLS** (et non par des canaux Realtime publics), pour qu'un tiers ne puisse ni écouter ni injecter de signaux. Contrepartie : quelques centaines de millisecondes de plus à l'établissement de l'appel.
- Les messages de signalisation contiennent des adresses IP : ils sont **supprimés dès la fin de l'appel**.

## 3. Mise en route

1. **SQL Editor** : exécuter `supabase/migrations/20261208000000_v2_calls.sql` (idempotent).
2. `npm install` puis `npm run dev` (aucune nouvelle dépendance).
3. **Tester avec deux comptes** dans deux navigateurs (ou un navigateur normal + une fenêtre privée), **sur `localhost` ou en HTTPS**.

> **HTTPS obligatoire** : les navigateurs ne donnent accès au micro / à la caméra que sur `https://` ou `localhost`. Tester depuis un téléphone via `http://192.168.x.x:5173` **ne fonctionnera pas** : déployez (Vercel, Netlify, Cloudflare Pages… tous en HTTPS) ou utilisez un tunnel HTTPS.

## 4. Serveur TURN : à configurer avant d'ouvrir au public

WebRTC a besoin d'aider deux appareils à se trouver :
- **STUN** (gratuit, des serveurs publics Google sont utilisés par défaut) : suffit quand les deux personnes sont sur des réseaux « simples » (Wi-Fi domestique, 4G courante).
- **TURN** (relais) : indispensable quand un des réseaux bloque les connexions directes, ce qui est **fréquent sur les réseaux mobiles (CGNAT)** et les pare-feux d'entreprise. **Sans TURN, certains appels n'aboutiront jamais** (« La connexion a échoué »).

Configuration : variable `VITE_ICE_SERVERS` dans `.env` (JSON sur une seule ligne) :

```
VITE_ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":["turn:turn.exemple.com:3478","turns:turn.exemple.com:5349"],"username":"UTILISATEUR","credential":"MOT_DE_PASSE"}]
```

Où obtenir un TURN : un fournisseur de TURN géré (plusieurs proposent une offre gratuite limitée : comparez les quotas actuels) ou votre propre serveur **coturn** sur un VPS. Les messages et l'audio/vidéo ne sont pas stockés par le relais, mais il voit les adresses IP.

> **Limite de sécurité** : une variable `VITE_*` est visible dans le code envoyé au navigateur. Les identifiants TURN peuvent donc être copiés par un visiteur curieux et consommer votre quota. Pour la production à grande échelle, prévoir des **identifiants temporaires** générés par une Edge Function Supabase (évolution V2.1). En attendant : choisir un plafond de consommation chez le fournisseur et renouveler les identifiants si besoin.

## 5. Tests réalisés

| Test | Résultat |
|---|---|
| `npm test` : 31 tests unitaires (dont `calls.test.js` : config ICE, détection TURN, journal d'appel) | OK |
| **Connexion WebRTC réelle** entre deux pairs (Chromium, caméra / micro simulés, signaux délivrés dans le désordre) : connexion établie, audio + vidéo reçus dans les deux sens, coupure micro / caméra | OK |
| **Scénarios complets de l'interface** avec deux utilisateurs simulés dans deux pages et un faux serveur Supabase : appel vidéo de bout en bout (sonnerie → réponse → actif → micro / caméra → raccrocher → message de fin → libération du micro), refus, annulation par l'appelant, second appel pendant une sonnerie, récupération d'un appel entrant après rechargement, détection de la coupure du pair (16 vérifications) | OK |
| `supabase/tests/rls_tests.sql` : section **T6** (30 vérifications sur les appels : droits des tiers, écritures directes interdites, occupé, journal écrit une seule fois, signaux supprimés, anonyme) | **écrit, non exécuté** |

Ce qui n'a **pas** pu être testé ici : le vrai serveur Supabase (le faux serveur reproduit la logique des fonctions SQL, il ne la valide pas : lancez `rls_tests.sql` et le test manuel ci-dessous), le réseau réel (NAT, TURN), les navigateurs mobiles (Safari iOS notamment), la qualité audio / vidéo.

## 6. Checklist de test manuel (2 comptes, 2 appareils si possible)

- [ ] Migration V2 exécutée ; `rls_tests.sql` → « TOUS LES TESTS RLS SONT PASSES »
- [ ] Appel vocal Alice → Bob : sonnerie chez Bob, réponse, on s'entend, durée affichée, raccrocher des deux côtés
- [ ] Appel vidéo : image distante plein écran + sa propre image en vignette ; couper caméra / micro
- [ ] Refuser, ne pas répondre 45 s (→ « Appel manqué » dans la discussion), annuler avant réponse
- [ ] Autorisation micro refusée dans le navigateur → message clair, aucun appel lancé
- [ ] Deux appareils sur **réseaux différents** (Wi-Fi vs 4G) : sans TURN peut échouer, avec TURN doit passer
- [ ] Onglet de Bob en arrière-plan : titre « Appel entrant », notification, sonnerie
- [ ] Couper le Wi-Fi d'un côté pendant l'appel : « Reconnexion… » puis fin au bout de ~12 s
- [ ] Fermer l'onglet pendant un appel : l'autre côté finit par raccrocher automatiquement
- [ ] iPhone (Safari) et Android (Chrome) : micro / caméra, haut-parleur, rotation

## 7. Limites connues et pistes V2.1

| Sujet | Détail |
|---|---|
| Application fermée | Aucun appel reçu : il faut que l'application soit ouverte (onglet, même en arrière-plan). Les vraies notifications push demandent un service worker + Web Push (ou une application native). |
| Appels de groupe | Non inclus. Le maillage direct (mesh) devient mauvais au-delà de 3-4 participants ; au-delà, prévoir un serveur média (SFU, ex. LiveKit). |
| Caméra distante coupée | L'autre personne voit une image noire (pas d'avatar) : signal de caméra coupée à ajouter. |
| Identifiants TURN | Visibles dans le code (voir §4) : identifiants temporaires à prévoir. |
| Qualité / débit adaptatif | Gérés par défaut par le navigateur, sans réglage. |
| Sortie audio (haut-parleur / casque) | Choix de l'appareil de sortie non exposé. |
| Pare-feux stricts | Même avec TURN en UDP, certains réseaux n'autorisent que le port 443 : exposer aussi TURN en `turns:…:443`. |

## Dépannage
| Symptôme | Cause probable |
|---|---|
| « Les appels nécessitent une connexion sécurisée (HTTPS) » | page ouverte en `http://` hors `localhost` |
| « Autorisez l'accès au micro… » | permission refusée : cadenas de la barre d'adresse → autoriser micro / caméra |
| Sonnerie chez l'appelant mais rien chez l'appelé | migration V2 non exécutée, ou `calls` absent de la publication Realtime (ré-exécuter la migration) |
| « La connexion a échoué » après réponse | réseau bloquant le pair-à-pair : configurer un serveur TURN (§4) |
| Appelé sans son | navigateur qui bloque la lecture automatique : un clic dans la page (répondre à l'appel) suffit normalement |
| « Votre contact est déjà en appel » alors que non | appel resté ouvert : se résout seul au rechargement de sa page, ou après 60 s (sonnerie) / 4 h (appel accepté) |
