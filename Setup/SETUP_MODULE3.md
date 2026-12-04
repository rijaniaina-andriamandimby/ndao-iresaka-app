# Module 3 : Images, fichiers, notes vocales, statuts, recherche, responsive

## 1. Base de données (dans l'ordre, SQL Editor)
1. `20261203030000_module2_1_grants_fix.sql` : **correctif droits du module 2** (`GRANT SELECT` + `list_my_conversations`).
   Si vous aviez déjà appliqué votre script manuel, cette migration fait la même chose : on peut la rejouer sans risque.
2. `20261203040000_module3_attachments_presence_search.sql` : pièces jointes, bucket Storage, présence, recherche.
3. Vérifier :
   - **Storage** → bucket `chat-files` présent, **privé**, limite 25 Mo ;
   - table `attachments` (RLS activé) ;
   - requête de contrôle : `select * from public.search_messages('test');` (doit s'exécuter sans erreur).

> Leçon du module 2 : toutes les nouvelles tables reçoivent maintenant leurs `GRANT` explicitement. On ne s'appuie plus sur des droits par défaut.

## 2. Front
Aucune nouvelle dépendance : `npm install` puis `npm run dev`.
Le micro (`getUserMedia`) exige **HTTPS ou `localhost`** : en test sur téléphone via IP locale, l'enregistrement sera refusé.

## 3. Checklist de test (2 comptes, 2 navigateurs)
**Pièces jointes**
- [ ] Trombone : envoyer un PDF → carte fichier (nom, taille), clic = téléchargement avec le bon nom
- [ ] Icône image : 1 image (grande vignette), 2, 3, 5+ images (grille avec « +N ») ; clic → visionneuse (flèches, Échap, télécharger)
- [ ] Coller une capture d'écran (Ctrl+V) dans le champ → elle apparaît dans le plateau, avec légende possible
- [ ] Glisser-déposer des fichiers sur la conversation
- [ ] Fichier refusé : `.exe`, `.svg`, `.html`, > 25 Mo → message d'erreur, rien n'est envoyé
- [ ] Supprimer un message avec fichiers → disparaît chez l'autre ; le fichier est supprimé du bucket
**Vocal**
- [ ] Micro (champ vide) → enregistrement avec timer et barres en direct ; poubelle = annuler ; envoyer
- [ ] Lecture chez l'autre : play/pause, clic sur la forme d'onde, vitesse 1x / 1,5x / 2x, un seul vocal joué à la fois
**Statuts**
- [ ] Point vert + « En ligne » ; à la déconnexion : « Vu(e) il y a … »
- [ ] « écrit… » pendant la frappe de l'autre
- [ ] Sous mon dernier message : « Envoyé » → « Vu » (1-1) / « Vu par Alice, Bob » (groupe)
**Recherche**
- [ ] Barre de gauche : taper ≥ 2 caractères → discussions + messages trouvés (aussi les noms de fichiers) ; clic → saut vers le message surligné ; bouton ⬇ pour revenir aux derniers messages
**Responsive**
- [ ] < 760 px : liste ↔ conversation, fenêtres en « bottom sheet », zones tactiles agrandies, appui sur sa bulle = actions modifier / supprimer

## Décisions de conception
- **Bucket privé + URL signées** (1 h, mises en cache) : un lien copié expire ; seuls les membres de la conversation peuvent lire.
- **Taille et type relus côté serveur** dans `storage.objects` : le client ne peut pas falsifier ces valeurs.
- **Types autorisés** : images (JPG, PNG, WebP, GIF), audio, PDF, Office, ZIP, texte / CSV / JSON. SVG et HTML sont **volontairement refusés** (risque de script exécutable).
- **Compression des images** côté navigateur (1920 px max, qualité 85 %) : moins de stockage, métadonnées EXIF (ex. position GPS) retirées.
- **Présence** : Realtime Presence (canal global, adapté à une petite / moyenne base d'utilisateurs ; pour une grande échelle, passer en présence par conversation). `last_seen_at` mis à jour chaque minute par `touch_last_seen()`.
- **« Écrit… »** : Realtime Broadcast, rien n'est stocké.
- **« Vu »** : basé sur `last_read_at` de chaque membre (mis à jour à l'ouverture de la conversation / retour sur l'onglet).
- **Recherche** : `ILIKE` sensible aux accents. Pour de gros volumes, ajouter un index `pg_trgm` sur `messages.content`.

## Dépannage
| Message | Cause probable |
|---|---|
| `new row violates row-level security policy` à l'envoi d'un fichier | migration du module 3 non exécutée (policies Storage) |
| `Bucket not found` | idem : le bucket `chat-files` n'existe pas |
| `mime type ... is not supported` | type non autorisé par le bucket |
| `permission denied for table …` | migration 2.1 non exécutée |
| Vocal : « Accès au micro refusé » | autorisation du navigateur, ou page non HTTPS |
| Pas de point « en ligne » | Realtime désactivé sur le projet (Settings → API / Realtime) |
