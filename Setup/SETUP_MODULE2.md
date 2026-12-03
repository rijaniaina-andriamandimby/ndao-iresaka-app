# Module 2 : Messagerie temps réel, groupes, édition, archivage

## 1. Base de données
1. **SQL Editor** : exécuter `supabase/migrations/20261203020000_module2_messaging.sql`
   (prérequis : migrations module 1 et 1.1 déjà appliquées).
2. Vérifier : tables `conversations`, `conversation_members`, `messages` (RLS activé).
3. **Realtime** : *Database → Replication / Publications* → `supabase_realtime` doit contenir
   `messages`, `conversation_members`, `conversations` (la migration les ajoute).
4. (Optionnel) scénarios de test RLS : `supabase/tests_rls_module2.sql`.

## 2. Front
Aucune nouvelle dépendance : `npm install` puis `npm run dev`.

## 3. Tester (2 comptes minimum, ex. 2 navigateurs / 1 fenêtre privée)
- [ ] Compte A : **Nouveau message** (icône crayon) → rechercher B → la discussion s'ouvre
- [ ] A envoie un message → B le reçoit **sans recharger** ; badge « non lu » chez B puis remis à 0 à l'ouverture
- [ ] Rouvrir une discussion avec la même personne ne crée **pas** de doublon
- [ ] **Modifier** (crayon au survol d'une bulle) → « · modifié » visible chez les deux ; **Supprimer** → « Message supprimé »
- [ ] **Archiver** (icône au survol de la liste, ou panneau infos) → onglet « Archivées » ; nouveau message reçu → ressort des archives ; bouton **Annuler** du toast
- [ ] **Nouveau groupe** (icône groupe) avec 2+ comptes : messages système, noms des expéditeurs affichés
- [ ] Panneau (i) : renommer, ajouter / retirer un membre, nommer / retirer admin, quitter le groupe
- [ ] Un membre simple ne voit pas les boutons admin ; tenter l'action via la console renvoie une erreur
- [ ] Mobile (< 760 px) : liste puis conversation en plein écran, bouton retour

## Comportements à connaître
- Entrée = envoyer, Maj+Entrée = retour à la ligne, Échap = annuler l'édition. Limite : 4000 caractères.
- Suppression définitive du contenu (le texte est effacé en base) ; pas de limite de temps pour modifier.
- Si vous êtes retiré d'un groupe, la liste se met à jour au prochain événement ou au retour sur l'onglet.
- Si la liste affiche une erreur « function list_my_conversations does not exist », la migration n'a pas été exécutée.
