# AGENTS.md — Grimoire - Dream Map (journal de rêves)

Fichier de reprise pour l'agent qui code l'app. **À lire en premier, à tenir à jour à chaque étape.**

## Nom

- **Grimoire** = la suite d'applications. **Dream Map** = cette app. Nom complet : **Grimoire - Dream Map**.
- Nom sous l'icône Android : « Dream Map » (un nom long serait coupé). Fenêtre PC, installateur, Play Store :
  « Grimoire - Dream Map ».
- Identifiants techniques : paquet Android / app PC `com.pinkrain.grimoire.dreammap` (modifiable seulement AVANT
  la 1re publication Play Store) ; identifiant des fichiers de données `grimoire-dream-map` ; base IndexedDB
  `grimoire-dream-map` ; dossier Android `dreammap-data` ; adresse interne de l'app PC `app://dreammap/`.
- Chaque app de la suite doit avoir ses propres identifiants et son **propre projet Google Cloud**
  (sinon elles partageraient le même dossier caché Drive).

## La personne et la façon de travailler

- La personne qui porte le projet ne code pas et ne veut pas apprendre la technique. L'agent code tout.
- Toujours choisir ce qui marche le mieux pour l'utilisateur ET ce que l'agent sait coder de façon fiable.
- Avancer **par petites étapes** : une fonctionnalité à la fois, testée, puis la suivante.
- L'agent teste lui-même la version web (navigateur Playwright) et l'app PC (Electron sous xvfb).
  La personne teste le téléphone et dit ce qui ne va pas.
- Expliquer simplement, sans jargon, en français. **Ne rien supposer** : si un point n'est pas clair, demander.
- Interface de l'app en **français**.
- **La personne ne veut pas toucher à GitHub** : l'agent gère tout, y compris les pull requests. Il travaille sur
  sa branche `claude/...`, ouvre une PR vers `main`, et la fusionne lui-même une fois testée (accord explicite).
  Seuls les réglages impossibles à faire par l'agent (secrets, activation de Pages…) sont demandés, pas à pas.
- Dépôt : `Pink-Rain/Grimoire_Dream_Map` (renommé depuis `Grimoire_Dream_Journal`).

## Décisions fixées (ne pas changer sans accord)

- Plateformes : Android (Play Store) + PC. Sur PC : app Windows `.exe` (Electron qui affiche la version web)
  et, plus tard, la version web installable (PWA).
- Technique : Expo (React Native) + TypeScript.
- Budget 0 € : aucun service payant. Seul coût accepté : 25 $ du compte développeur Google Play.
- Pas de serveur à nous. Données **en local** sur l'appareil ; l'app marche sans internet.
- Synchro PC/téléphone **optionnelle** via Google Drive `appDataFolder` (scope `drive.appdata`) du compte
  de la personne. Conflits : pour chaque élément, la version la plus récente (`updatedAt`) gagne.
- Changement de téléphone sans synchro : sauvegarde automatique Android (`allowBackup: true`, < 25 Mo)
  + boutons « Exporter mes données » / « Importer des données ».
- Limites acceptées : sur navigateur, la connexion Google devra parfois être revalidée d'un clic ;
  un même élément modifié sur deux appareils sans synchro entre les deux → une des modifications est perdue.

## Règles du format de données (IMPORTANT, pour la synchro)

Code : `src/data/types.ts`, `src/data/records.ts`, `src/data/store.ts`.

- Chaque élément : `id` (UUID v4), `createdAt`, `updatedAt` (ISO 8601), `deleted` (booléen).
- On ne supprime jamais un élément : `deleted: true` (il reste stocké pour que la suppression se synchronise).
- `SCHEMA_VERSION` (actuellement **14**). On n'**ajoute** que des champs/collections ; **jamais** renommer ni
  supprimer. Augmenter `SCHEMA_VERSION` quand on ajoute quelque chose, et noter l'ajout dans l'historique ci-dessous.
- Les champs inconnus (venant d'une version plus récente de l'app) sont **conservés** : toujours modifier un
  élément par `{...existant, ...changements}` (c'est ce que fait `DataStore.save`).
- Découpage en fichiers (« morceaux ») : un fichier par collection et par **mois de création**
  (`dreams.2026-11`). `createdAt` ne change jamais, donc un élément reste toujours dans le même fichier.
  Le même découpage servira pour les fichiers Drive.
- Contenu d'un fichier : `{ app: "grimoire-dream-map", schemaVersion, collection, shard, records: [...] }`.
- Export : `{ app, kind: "export", schemaVersion, exportedAt, shards: [...] }`. L'import **fusionne**
  (règle « le plus récent gagne »), il ne remplace pas.
- Toute modification passe par `appStore` (`src/data/appStore.ts`) : `save`, `remove`, `importBundle`.

### Historique du format
- v1 : collection `dreams` — `dreamDate` (AAAA-MM-JJ), `title`, `text`.
- v2 : `dreams` + `kind` (quick/full), `lucidity` (0-5|null), `mood` (1-5|null), `ambiances`, `tags`, `colors`
  (#rrggbb, taches d'aquarelle), `peopleIds`, `placeIds`, `media` (MediaItem[]). Nouvelles collections `people`
  (`name`, `real`) et `places` (`name`, `kind` place|vehicle, `real`, `icon`, `size` 1-7, `lat`/`lon`, `address`,
  `relation` {dir, placeId}, `layer`, `route` {fromId, toId}). Les anciens rêves passent par `normalizeDream`.
- v3 : `dreams` + `weather` (ids WEATHERS), `clarity` (1-5|null), `atmosphere` (1-5|null), `timeOfDay` (ids),
  `dreamTypes` (ids), `emotions` (ids) — listes dans src/ui/theme.ts ; les mots libres sont stockés tels quels.
  Nouvelle collection `sleeps` (sommeil, **indépendante des rêves**) : `date` (jour du coucher, au sens du calendrier :
  un coucher à 1 h 54 le dimanche = dimanche ; voir « Nuits » plus bas), `bedTime`,
  `asleepTime`, `wakeTime`, `upTime` (« HH:MM »), `interruptions` [{id, from, to}]. Calculs dans
  src/data/sleep.ts (passage de minuit, siestes 11 h-19 h, rangement au jour du réveil).
  **Ne jamais changer les `id` des listes** (WEATHERS, EMOTIONS…) : ce sont eux qui sont enregistrés.
- v4 : `dreams` + `moodEmoji` (emoji choisi ; `mood` va désormais de 0 à 5, grille MOOD_GRID), `genres`
  (étiquettes), `sleepId` (lien vers le sommeil ; le lien inverse se calcule). `sleeps` + `quality`, `energy`
  (1-5). Liaison auto : un nouveau rêve se lie à la seule nuit (hors sieste) qui finit à sa date.
- v5 : `sleeps` + `factors`, `sleepPlaces` (étiquettes), `wakeMood` (0-5), `wakeMoodEmoji`, `wakeEmotions`
  (étiquettes). `places` + `admin` {district, city, county, state, country} pour les vrais lieux (rempli par
  la recherche ; pour les anciens lieux, deviné depuis `address` par `adminFromAddress`).
- v6 : `places.route.points` ([lat, lon][]) = trajet d'un véhicule dessiné à la main (bouton « Dessiner le trajet »
  de la fiche) ; sans points, la ligne droite entre `fromId` et `toId`. Position : `pointOnPath` (n'importe où sur
  la longueur du trajet, tirée au hasard à chaque ouverture de la carte).
- v7 : `dreams.completedAt` (ISO) = moment où une note rapide a été complétée (« Compléter ce rêve », page de
  lecture et formulaire). Sert aux statistiques « notes rapides complétées » et au délai moyen. (v0.10.0)
- v8 : `places.parentId` (id | null) = lieu dont celui-ci fait partie (« Fait partie de » dans le formulaire des
  lieux imaginaires). Absent = deviné (`effectiveParentId`, src/map/cluster.ts) : « dans X » → X, « au nord de X »
  → le parent de X. `null` = « aucun » choisi. Sert aux regroupements de la carte.
- v9 : `places.terrain` ('land' par défaut si absent | 'island' | 'water') pour les continents. Nouvelle collection
  `areas` (`MapArea`) = nom donné à la main à une terre (`kind: 'land'`, `placeId` = un lieu de cette terre : le nom
  la suit) ou à une eau / un archipel (`kind: 'water'`, `autoName` = le nom automatique qu'il remplace), + `name`.
  Supprimer l'élément = revenir au nom automatique. (v0.11.0)
- v10 : `places.terrain` + 'shore' (rivage) et `places.shoreDir` (degrés, 0 = nord ; absent/null = côté le plus
  proche de l'eau). `places.river` (lieu Eau = rivière) : `fromId` (source, sinon ce lieu), `toId` (embouchure,
  sinon l'eau la plus proche), `points` ([lat, lon][], cours dessiné à la main). (v0.12.0)
- v11 : nouvelle collection `strokes` (`MapStroke`) = coups de pinceau sur la carte : `mode` ('land' | 'water' |
  'erase'), `points` ([lat, lon][]), `radius` (mètres). `places.size` peut avoir des demi-pas (1,5 ; 2,5…) :
  `placeSizeMeters` / `placeSizeLabel` (src/data/types.ts) interpolent (moyenne géométrique ; « Moyen à grand »).
  (v0.13.0)
- v12 : `people.icon` (nom d'un dessin du catalogue des personnes `PERSON_ICONS`, absent / null = initiale dans un
  rond). Se choisit dans la fiche d'une personne (statistiques, « ✎ Modifier » › Icône). Affiché par `EntityMark`
  (liste des stats) et l'avatar de la fiche.
- v13 : `places.role` ('home' | 'old' | 'regular' | 'passage', absent = passage) = « Dans ta vie » d'un vrai lieu
  (fiche du lieu, statistiques). Un seul 'home' : en choisir un autre fait passer l'ancien en 'old'. « Chez toi » des
  statistiques (centre des distances) = le 'home', sinon le choix de la cible de « Tout », sinon le plus rêvé
  (`homeOf`, placeStats.ts). `places.stainColor` (#rrggbb | null) = couleur fixée de la tache de la carte (sinon les
  couleurs des rêves ; `useMapPlaces`). (v0.14.0)
- v14 : `people.link` ('famille' | 'ami' | 'amour' | 'travail' | 'animal' | 'inconnu' | 'personnage' ; absent = 'inconnu'
  pour une vraie personne, 'personnage' pour une imaginaire, `personLink`, liste `PERSON_LINKS`) = « Dans ta vie » de la
  fiche d'une personne. `people.icon` (v12) se choisit désormais dans cette fiche (catalogue `PERSON_ICONS`). (v0.14.0)

## Architecture

```
index.ts                  point d'entrée Expo → src/App.tsx
src/App.tsx               navigation (liste / rêve / réglages), mise en page téléphone ou ordinateur
src/data/                 format, règles de fusion, magasin de données (DataStore) + tests (vitest)
src/data/storage/         stockage local : index.ts (Android, fichiers expo-file-system dans
                          Paths.document/dreammap-data/*.json) ; index.web.ts (IndexedDB via idb-keyval)
src/platform/             backup.ts / backup.web.ts (export/import de fichier), dialogs.ts (confirmations),
                          desktop.ts (pont vers l'app PC, window.grimoireDesktop)
src/ui/                   écrans et composants
public/index.html         modèle HTML de la version web (langue fr, fond sombre)
desktop/                  app PC Electron : main.js (fenêtre, schéma app://grimoire, format téléphone),
                          preload.js (pont sécurisé). Sert le dossier dist/ (export web).
.github/workflows/build.yml  fabrique le .exe (Windows) et un APK de test, publiés dans Releases
docs/GOOGLE.md            guide pas à pas des comptes Google / Play (pour la personne)
src/map/                  carte : géométrie (testée), recherche de lieux, dessins, composant DreamMap
scripts/map/              page de la carte (runtime.js, style.css) ; scripts/build-generated.mjs l'assemble
src/sync/                 synchro Drive : drive.ts (API Drive appDataFolder), engine.ts (algorithme, testé
                          avec un faux Drive dans engine.test.ts), syncManager.ts (connexion, quand synchroniser,
                          état affiché dans Réglages)
desktop/google.js         connexion Google de l'app PC (navigateur système + serveur local 127.0.0.1 + PKCE),
                          jeton chiffré (safeStorage) dans userData/google-auth.json, requêtes Drive faites par
                          le processus principal (pas de souci CORS)
src/widgets/              widgets de l'écran d'accueil Android (voir « Widgets ») ; register.ts = rien hors Android
modules/dynamic-colors/   petit module natif Expo (Kotlin) : couleurs Material You du téléphone pour les widgets
site/                     page de présentation (GitHub Pages) + politique de confidentialité ; __VERSION__ et
                          __REPO__ sont remplacés au déploiement
```

- Pas d'Expo Router : navigation simple par état dans `App.tsx` (fiable sur web, Android et Electron).
- Mise en page : « téléphone » (un écran à la fois) si largeur < 720 px ou format téléphone forcé ;
  sinon « ordinateur » (liste à gauche, détail à droite).
- Bouton téléphone/ordinateur (barre du haut) : uniquement sur PC.
  - App PC : redimensionne la fenêtre (412×860) et revient à la taille précédente ; mémorisé dans
    `userData/window-state.json`. Le schéma `app://dreammap/` donne une origine stable (IndexedDB permanent).
  - Navigateur : affiche l'app dans un cadre de téléphone ; mémorisé dans localStorage.
- Enregistrement : en mémoire immédiatement, sur disque 400 ms après (par morceau modifié), et forcé quand
  l'app passe en arrière-plan / se cache / avant fermeture de l'app PC (`onBeforeClose`).
- Éditeur : enregistrement automatique ; un nouveau rêve n'est créé qu'à la première saisie.

## La carte des rêves (cœur de l'app)

- **Pas de fond géographique** (demande explicite de la personne : ne jamais en proposer). Un parchemin vierge bleu
  nuit qui se remplit avec les lieux rêvés. On utilise Leaflet **sans tuiles** (juste pour le zoom / déplacement /
  glisser-déposer) ; les vrais lieux gardent leurs coordonnées réelles (recherche OpenStreetMap : Photon puis
  Nominatim, `src/map/geocode.ts`), les lieux imaginaires ont des coordonnées choisies (« au nord de… » ou glissés).
- Page de la carte = `scripts/map/runtime.js` + `scripts/map/style.css` + Leaflet + police IM Fell English, assemblés
  par `scripts/build-generated.mjs` (lancé par `postinstall`) dans `src/map/mapHtml.generated.ts` (non versionné).
  Affichée dans une iframe (web/PC, `DreamMap.web.tsx`) ou une WebView (Android, `DreamMap.tsx`).
  Messages : app → carte `{type:'state', places, selectedId, view}`, `{type:'focus', id}`, `{type:'fit'}` ;
  carte → app `ready`, `select`, `move`, `view`.
- Taille des dessins : échelle « d'illustrateur » `iconPixels` (même formule dans runtime.js) — la taille 1-7 fixe
  les proportions, le zoom agrandit doucement. Labels visibles à partir de 28 px.
- Taches d'aquarelle sous chaque lieu = couleurs des rêves où il apparaît (`useMapPlaces`), filtre SVG `#wc`.
- Superposition : `layer` (boutons Devant / Derrière de la fiche lieu) puis les petits au-dessus des grands.
- Véhicules : trajet invisible, sauf quand le véhicule est choisi (pointillés cuivre) ou qu'on le dessine (la carte
  envoie `tap` à chaque touche ; `drawing` / `route` dans le message `state`).
- **Véhicules qui voyagent** (demande de la personne : « lent et contemplatif ») : `useMapPlaces` envoie `path`
  (trajet dessiné, sinon la ligne départ → arrivée) ; runtime.js (`makeTrip`, `tripAt`, `tick`) les fait avancer
  **d'après l'heure réelle** (le monde vit quand la carte est fermée ; décalage par véhicule `hash(id)`). Aller,
  pause 25 s, retour (dessin retourné, classe `back`), pause ; boucle si le trajet revient à son départ. Durée d'un
  aller = 2 + 3·log10(1 + km) minutes (un long voyage dure plus longtemps, pas en proportion). Ralentit quand la
  souris s'approche, s'arrête quand il est choisi ; léger balancement CSS ; traînée d'encre pâle (40 dernières
  secondes). « Réduire les animations » du système : immobile. ~10 images/s, rien quand la page est cachée.
  Entre / sort des regroupements en passant (`assignVehicles`, toutes les 0,6 s).
- Fiche d'un lieu : boutons icône seule (`Tool` dans MapScreen, nom en info-bulle). Lieux imaginaires : **déplaçables
  seulement après avoir touché « glisser »** (`dragId`, demande de la personne).
- Recherche de lieux : sur téléphone, en-tête `User-Agent` « GrimoireDreamMap » (sinon Photon/Nominatim répondent
  403) ; le message d'erreur donne la raison.
- Regroupement au dézoom (refait après v0.10.0, demande de la personne) : chaque lieu a une **ascendance**
  (`placeAncestry`, src/map/cluster.ts, testée) : vrai lieu = pays → région → département → ville → quartier
  (`admin`) ; lieu imaginaire = ascendance de son parent (`effectiveParentId`) puis lui-même ; imaginaire sans
  parent = « Terres rêvées ». Un vrai lieu qui EST une zone (le lieu « Montpellier ») se confond avec elle.
  Les zones se comparent sans accents ni majuscules, par niveau + pays (un niveau manquant ne gêne pas).
  `useMapPlaces` envoie `groups` à la carte ; `declutter` (runtime.js) : tant que deux éléments se chevauchent à
  l'écran, on fusionne la paire dont la zone commune est **la plus précise** (seulement ces deux-là : on ne
  cache que ce qui gêne) ; le regroupement porte le nom de la zone (petites capitales), ou du lieu parent
  (« Cité de verre ×3 »). Sans zone commune : « France · Terres rêvées ». Représentant : lieu choisi, sinon le
  lieu qui est la zone, sinon le plus gros. Les **véhicules rejoignent le regroupement qu'ils touchent** (sauf
  le véhicule choisi). Clic = zoom pour séparer.
- Anciens vrais lieux sans `admin` : redemandés une fois en ligne (`src/map/adminRepair.ts`, Nominatim
  `reverse`, 1 par seconde, précision selon la taille du lieu), à l'ouverture de la carte.
- **Continents / îles / océans** (v0.11.0, maquette validée : docs/maquettes/continents.html, style « E »,
  https://claude.ai/artifact/7tzkrdn7rfUfekrQh5DY4i). Code : `scripts/map/continents.js` (assemblé avant runtime.js),
  une toile dans le volet Leaflet `continents` (z 350, sous les dessins), redessinée à chaque `moveend` (et pendant
  qu'on glisse un lieu) sur l'écran + 20 % de marge ; pendant un zoom, la toile est étirée (`zoomanim`).
  Champ de terre sur une grille de 5 px (6 au téléphone) : rayon d'un lieu = 0,8 × 0,7 × taille réelle
  `SIZE_METERS` : **échelle réaliste** (v0.12.2, demande de la personne : comme Google Maps, terres et lacs rétrécissent
  et disparaissent au dézoom ; plus de taille minimale à l'écran, sauf sur la mini-carte) ; bruit des côtes atténué
  pour les petites terres (`calm`) ;
  terre plafonnée à 1,3 (côtes régulières même avec beaucoup de lieux) ; île = fossé (part retranchée de la terre),
  chenal entre îles ; quand on dézoome et qu'une île est presque sur un lieu voisin (distance < rayon de l'île),
  le fossé s'efface (`room`) ; un lieu Eau creuse toujours (un lac dans une ville). Bruit des côtes en coordonnées de pixels absolues (stable quand on déplace la carte).
  Taches d'aquarelle des lieux dessinées dans la toile (filtre `#wc` appliqué une fois par tache et par taille,
  `stainCache`) et **toujours** coupées à la côte (v0.14.0 : plus d'exception au dézoom) ; **v0.15.2 : la tache couvre
  toute la terre du lieu** (taille = max(dessin, rayon de terre `it.r`), crans de 12 %, peinte en 120 px au plus puis
  agrandie) **et reste dessinée quand le lieu est rangé dans un regroupement** (demande de la personne : « tant qu'on
  voit de la terre, on voit les taches ») ; **pas de tache quand aucun
  rêve du lieu n'a de couleur** (demande de la personne : les couleurs ne servent que si on les choisit) ; celles des véhicules restent dans leur marqueur. Taches de la terre =
  dégradés doux dessinés en 1/4 puis agrandis (un flou coûtait 2 s). ~0,1 s par dessin en navigateur sans carte
  graphique. Noms : `names()` (terres visibles → terres de toute la carte par soudure de proche en proche,
  `components`), lacs (eau fermée sur l'écran), archipels, mer (place du nom vs centre des lieux), placés là où ils
  couvrent le moins de dessins (`place`). Un regroupement de lieux imaginaires sans parent prend le nom de sa
  terre (`landNames`, utilisé par `declutter`). Toucher un nom → message `area` → fiche « Nom de cette terre / eau »
  (MapScreen, DetailSheet). Fiche d'un lieu (réel ou imaginaire) : « TERRE OU EAU » (Terre · Île · Eau).
  Un lac fait de plusieurs eaux (îlots) : un seul nom, sur la plus grande, pas répété s'il est déjà sous le dessin
  du lieu Eau. Un lieu imaginaire sans parent qui touche un regroupement le rejoint sans changer son nom
  (`absorbingNode`).
- **Vraies côtes** (v0.12.0) : Natural Earth 1:10m (domaine public, paquet `world-atlas`, devDependency) allégé à
  ~600 m par `scripts/map/build-coast.mjs` (~570 Ko en base64, injecté en `window.COAST_B64` dans la page de la carte).
  Seulement pour les vrais lieux (pas Eau) dont la position est sur la vraie terre (`realLandAt`) : leur flaque de
  terre est multipliée par la vraie terre (`realGrid`, raster flouté 1,2 case) → la vraie mer reste de l'eau près
  d'eux ; les lieux rêvés ne sont pas coupés, donc **un lieu posé dans la mer la comble** (demande de la personne :
  la côte de Marseille peut devenir lac ou rivière). Jamais affiché comme fond de carte. Deux vrais lieux ne se
  soudent pas (`components`) par-dessus la vraie mer.
- **Rivage** (v0.12.0) : terre comme un lieu Terre + une flaque d'eau à 1,05 rayon du côté `shoreDir`, sinon du côté
  où il y a le moins de terre (16 directions).
- **Rivières** (v0.12.0, `rivers()` / `autoCourse` dans continents.js) : en mètres Mercator, avec les rayons de la
  terre telle qu'elle est dessinée au zoom entier courant (cache par zoom + empreinte des lieux) ; source → lieu
  Rivière → embouchure ; eau la plus proche = lac, ou 1er point sans terre sur 24 directions (vraie terre via une
  petite image `realRaster`), prolongée de 2 rayons dans l'eau ; contourne les lieux Terre / Île (pas les rivages,
  ni source / embouchure) ; Chaikin + méandres (`hash(id)`). Dessinée creusée dans la terre (destination-out) avec
  deux berges d'or, largeur 0,06 × taille réelle (2,2 à 22 px), plus fine à la source. Cours à la main : fiche →
  pinceau (comme le trajet d'un véhicule), « Revenir au cours automatique ». Partie en pleine mer : invisible.
- **Zoom fluide** (demande de la personne : « comme Google Maps, rien ne surgit ni ne disparaît d'un coup ») :
  zoom continu (`zoomSnap: 0`, molette par petits pas), animation 0,3 s plus douce ; pendant un zoom les dessins
  grandissent / rétrécissent avec la carte (`iconScale` : `zoomanim` animé, `zoom` direct) ; les noms apparaissent
  en fondu entre 20 et 30 px ; un lieu qui entre / sort d'un regroupement s'efface / apparaît en fondu
  (`hideMarker` / `showMarker`, classes `leaving` / `entering`) ; continents : deux toiles en fondu enchaîné
  (`sheets`, `reveal`), redessinées 70 ms après le dernier mouvement.
- **Pinceau** (v0.13.0, icône dessinée `pinceau` de la personne, au-dessus de + / − dans `#controls`) : ouvre
  `#paintbar` vers la gauche, sur deux rangées (v0.16.0) : Terre, Eau, Gomme / taille 6-70 px, Annuler, Terminé (outil et taille retenus dans
  localStorage). En mode pinceau la carte ne glisse plus (zoom molette / deux doigts possible), les lieux ne
  réagissent plus ; trait en aperçu puis message `stroke` → l'app enregistre (collection `strokes`) ; « Annuler »
  = message `strokeUndo` → suppression du dernier coup. Moteur : `applyStrokes` (continents.js), **ce qu'on peint
  gagne toujours**, coups appliqués dans l'ordre (terre = 0,95 + bruit, eau = -0,35, gomme = carte automatique),
  coups consécutifs du même outil dessinés ensemble dans une petite image floutée (bord doux). Vaut aussi pour la
  mini-carte. Les rivières automatiques ne tiennent pas compte du pinceau.
- **Taille d'un lieu** (v0.13.0) : curseur à 13 crans (`SizePicker`, PlaceEditor) de Minuscule à Gigantesque.
- **Icônes à dessiner** : liste tenue dans docs/ICONES-A-DESSINER.md (envoyée à la personne).
- **Barre de zoom** (v0.12.0, sous + / − / tout voir, `#zslide`) : haut = plus près ; pendant qu'on la glisse,
  ni regroupements ni continents (la toile s'étire, événement `zoom`), tout est refait au lâcher.
- **Mini-carte** (PC seulement, largeur ≥ 700 px, `#mini` en bas à droite) : 2e carte Leaflet avec le même moteur
  des continents en mode `mini` (terre + côte), points des lieux, cadre de la vue ; appuyer / glisser dedans
  déplace la carte (comme le navigateur de Krita).
  Décisions de la personne :
  - **La terre n'existe que là où elle a rêvé** : chaque lieu dégage une flaque de terre (rayon selon sa taille,
    réglage « terre » = **0,80**, « plutôt serré mais pas trop »), deux flaques proches se soudent ; deux lieux
    lointains restent séparés par la mer, même dans un même pays. Le monde grandit au fil des rêves.
  - **Aucune devinette** : ni les véhicules (« les bateaux peuvent voler »), ni les dessins (un phare peut être en
    ville) ne décident terre / eau. Chaque lieu : **Terre** par défaut, **Île** ou **Eau** au choix sur sa fiche.
    Île = fossé de mer autour (deux îles voisines ne se soudent pas) ; Eau = creuse la terre (lac, mer intérieure).
  - **Style E** : **mer étoilée** (celle du C : nuit + étoiles, pas d'étoiles sur la terre) avec les **lignes d'eau
    du A** (lignes cuivrées qui suivent la côte + lignes de vent d'une rose) ; **terre = aquarelle du D/B en plus
    léger** (lavis violet transparent + taches roses/pêche floues, sans bord foncé) ; **côte = trait d'or fin et
    élégant** (pas de pointillés).
  - **Taches d'aquarelle coupées à la côte** : tache d'un lieu Terre/Île seulement sur la terre, d'un lieu Eau
    seulement sur l'eau.
  - **Noms automatiques géographiques** (surtout pas de noms poétiques tirés des émotions) : terre avec vrais lieux =
    leur région (« Terres d'Occitanie ») ; plusieurs régions = le pays (« Terres de France »), ou, si le pays a
    plusieurs terres, leur place l'une par rapport à l'autre (Terres du Midi / du Nord / du Levant / du Ponant) ;
    terre imaginaire = son lieu le plus rêvé (« Terres de la Cité de verre », de/du/de la/de l' deviné) ; lac =
    le lieu Eau dedans s'il s'appelle « Lac… / Mer… », sinon « Lac de » + lieu le plus rêvé sur la rive ; archipel
    = sa plus grande île (« Île aux lanternes » → « Îles aux lanternes ») ; mer = sa place (Mer du Milieu, du
    Nord…). Type reconnu par la forme : océan (touche le bord), lac / mer (fermés), archipel (îles proches).
    Plus tard possibles : golfe, détroit ; rivière = lieu Eau dont on dessine le cours (pas devinable).
  - **Le nom automatique suit la carte** (change seulement quand la géographie change) ; **renommé à la main = fixé
    pour toujours** (avec « revenir au nom automatique »). Toucher un nom → fiche : nom, type, nom automatique.
- Dessins : 900 icônes game-icons.net (CC BY 3.0, crédit dans Réglages › À propos), triées dans
  `scripts/icon-catalog.json` (label, catégorie, mots-clés FR). Mots-clés en plus : `EXTRA_KEYWORDS` du générateur.
  Pas de dessin « place de ville / village » chez game-icons : « place » trouve fontaine, obélisque, tour de
  l'horloge, banc, réverbère. La personne pourra dessiner sa propre place (silhouette SVG/PNG d'une couleur) :
  il faudra alors permettre des dessins perso sur la carte.

## Icônes dessinées par la personne (assets/ui, assets/logo-*)

- Série « or rose, émail crépuscule » + logo (globe de constellations). Composant `src/ui/AppIcon.tsx`.
- **Règle : chaque icône dessinée ne sert QU'À son usage prévu** (voir LISEZMOI de la personne). S'il manque une
  icône, utiliser une icône standard Ionicons (la personne dessinera la vraie) — ne jamais réutiliser une icône
  dessinée pour un autre sens. Les « -encre » vont sur les boutons abricot.
- Icône de l'app PC (desktop/icon.png) : logo **transparent** (dream-map-logo-512). Les versions à fond indigo
  (app-icon-*) sont réservées à Android / écrans d'accueil.
- Usages (LISEZMOI de la personne, zip n° 3) :
  - En-tête : logo (titre), carte/journal (+ -encre actifs), sommeil, micro (note rapide) / micro-encre (bouton
    abricot), nouveau-reve-b / nouveau-reve-b-encre (nouveau rêve), telephone (passer en vue mobile) / vue-pc
    (revenir en vue PC), reglages-sans-fond, retour.
  - lune-crepuscule = rêve complet (badge de l'éditeur, lune à gauche dans le journal ; et bouton « nouveau rêve » des widgets, choix de la personne) ; lune-contour = note
    rapide pas encore complétée (lune à gauche dans le journal).
  - Carte : zoom-plus-fin, zoom-moins-fin, recentrer-fin (voir tous les lieux, « Centrer » de la fiche lieu),
    boussole-sans-fond (rose des vents décorative, coin bas gauche).
  - Sommeil : sommeil (lit), coucher, endormissement, reveil, lever.
  - Fiche du rêve : chevrons (date), fermer, supprimer, eclair / eclair-encre (note rapide), micro-bouton
    (enregistreur), personne, imaginaire, lieu-reel, vehicule.
  - Médias : image, musique, video, fichier, lien-b. Lucidité : lucidite-b-0 … -5.
  - Zip n° 4 : clarte-1 … -5 (clarté), humeur-* (une par emoji de MOOD_GRID, `moodImageFor`), meteo-* (une par
    météo de WEATHERS : soleil, soleil-voile, eclaircie, nuage, averse, pluie, neige, orage, orage-pluie, tornade,
    arc-en-ciel), moment-* (aube, journée, crépuscule, nuit : TIME_CHOICES = 4 moments). Les anciennes
    meteo-1 … -5 ne servent plus.
  - Barres à curseur (barre-reglette / barre-curseur) : **retirées à la demande de la personne** (v0.6.3).
    Humeur, clarté, atmosphère = rangées d'emojis à toucher (`EmojiScale`).
- Zip n° 5 (v0.8.1, LISEZMOI de la personne) : ajouter (gros bouton + du téléphone), ajouter-petit (boutons
  « Ajouter… »), retirer (croix des étiquettes / lieux / réveils / médias), coche, completer, modifier, fermer,
  supprimer, voir-plus (chevron des lignes), statistiques (onglet), epingle (résultats de recherche de lieu),
  devant, derriere, glisser, lecture, pause, stop, ouvrir-lien, partager (téléphone), telecharger (PC),
  video-lien (YouTube), image-vide, qualite-1…5, energie-1…5 (dans SLEEP_QUALITY / WAKE_ENERGY), exporter,
  importer, deconnexion, synchroniser, maj-rechercher, maj-telecharger, redemarrer, rapport, nouvelle-version
  (bandeau). « Se connecter avec Google » = logo G officiel (`GoogleG` dans SettingsScreen), pas « connexion »
  (dessinée mais pas encore utilisée).
- Icônes au trait cuivré (`LINE_ICONS` dans AppIcon.tsx) : teintées à l'encre sombre sur les boutons abricot.
- Commande n° 3 (LISEZMOI de la personne) : zoom-poignee (poignée de la barre de zoom, `#zthumb`), annuler (dernier
  coup de pinceau, `#pundo`) — ces deux-là en 64 px dans la page de la carte (build-generated.mjs) ; dessiner-trajet,
  dessiner-riviere, retirer-point (fiche d'un lieu sur la carte) ; taille-petite / taille-grande (bouts du curseur de
  taille, PlaceEditor + fiche du lieu des stats) ; voir-lieu-carte (« voir sur la carte » d'un lieu du formulaire) ;
  proposition (propositions pendant la frappe d'une étiquette, WordPicker). **`proposition` ne sert jamais pour une
  étiquette** : une vraie icône « étiquette » arrive (demande de la personne).
- Emprunts acceptés par la personne (statistiques) : `compte-lieux` (Lieux visités), `compte-personnes` (Personnes
  croisées), `imaginaire` (tuiles Imaginaires), `modifier` (bouton des fiches), `lieu-reel` / `imaginaire` / `vehicule`
  / `personne` (choix « Nature »), `lucidite-b-N` (cartes des rêves), `qualite-4` / `energie-4` / `humeur-amour` (nuits
  d'une personne). Les icônes encore à dessiner pour les stats : docs/ICONES-A-DESSINER.md, partie 3.
- cours-auto (« Revenir au cours automatique » d'une rivière, fiche d'un lieu sur la carte), reçue seule après la
  commande n° 3.
- Commande n° 4 (LISEZMOI de la personne, 42 icônes, v0.14.1) : stat-reves-notes, stat-chaine (en bref Rêves) ;
  type-* (DREAM_TYPES : cauchemar, mauvais, recurrent, faux-reveil, paralysie, premonitoire, reve-dans-reve,
  demi-sommeil) ; sieste (tuile Siestes, Rêves de sieste des Croisées, siestes dans les listes — remplace le soleil de
  la météo) ; croise-nuit-reve, croise-delai, croise-lucide-reveil, croise-humeur-gardee, croise-energie (en bref
  Croisées) ; nouveau-lieu, reve-avec-lieu, le-plus (aussi « La plus présente »), le-plus-loin (en bref Lieux) ;
  chez-moi (centre de la cible + rôle), ancien-chez-moi, lieu-regulier, de-passage (« Dans ta vie » d'un lieu,
  `ROLE_IMG`) ; stat-reves-avec, stat-part, stat-rang, stat-premiere-fois, stat-derniere-fois, stat-rythme (en bref
  des deux fiches) ; nouvelle-personne, reve-avec-quelquun, par-reve (en bref Personnes) ; lien-* (« Dans ta vie »
  d'une personne, `LINK_IMG`) ; filtres (bouton des listes Lieux / Personnes). **etiquette-basique : reçue mais pas
  encore placée** (à demander à la personne : où la mettre).
- Encore standard : dessin de carte « place » (game-icons n'en a pas).
- **Dessins des personnes** (game-icons, préparés en v0.14.0) : catalogue à part `scripts/person-icon-catalog.json`
  (~107 dessins, catégories Personnes · Métiers et rôles · Fantastique · Animaux, libellés et mots-clés FR), généré
  dans `PERSON_ICONS` (icons.generated.ts) ; `getPersonIcon`, `personIconXml`, `searchPersonIcons` dans
  src/map/icons.ts. Peu de gens « ordinaires » chez game-icons (surtout des rôles / personnages typés).

## Widgets de l'écran d'accueil (v0.15.0 → v0.15.3, Android seulement)

- Maquettes validées par la personne : canevas « Widgets Dream Map », https://claude.ai/artifact/ANRFPzNF8XwxAvRKEVn485.
- Bibliothèque `react-native-android-widget` (le widget est dessiné en image par la bibliothèque ; boutons = zones
  cliquables). Doc et exemple : le site saleksovski.github.io est bloqué depuis l'environnement de l'agent ; cloner
  https://github.com/sAleksovski/react-native-android-widget (dossiers `docs/docs`, `example`, `example-expo`).
- **Décision de la personne (v0.15.3) : 4 widgets × 4 coloris, sans aucun réglage dans l'app.** Bases (`WIDGET_BASES`,
  src/widgets/themes.ts) : 1 `Micro` (note rapide, **rond**) · 2 `Lune` (nouveau rêve, icône lune-crepuscule — choix de
  la personne, **rond**) · 3 `MicroLune` (**pilule** aux bouts ronds ; empilés en 1 case de large) · 4 `Sommeil`
  (Coucher, Endormi, micro, Réveil, Lever, **aucun texte sous les icônes**). Coloris (`WIDGET_VARIANTS`) : Nuit indigo
  (nom de base, bordure), Or rose (`…OrRose`, bordure), Couleurs du fond d'écran (`…Fond`, module natif `DynamicColors`,
  Android 12+), Transparent (`…Transparent`). Nom du widget = base + suffixe : **ne jamais changer ces noms** (Android
  les retient pour les widgets posés). 16 entrées dans app.json, aperçus `assets/widgets/preview-<nom>.png` (faits avec
  Playwright d'après la maquette). Le widget 5 « Sommeil, icônes simples » et la couleur des icônes ont été retirés.
- `index.ts` enregistre les widgets **en premier** et ne charge l'app (`require('./src/App')`) que quand un écran
  s'ouvre : la tâche de fond des widgets ne charge que src/widgets (+ données). Pas d'écran de réglage du widget
  (v0.15.0 `reconfigurable` : le Samsung de la personne ne l'affichait pas, widget « en main » ; v0.15.1
  `configuration_optional` : écran ouvert quand même et plantage) — aussi vrai pour d'autres apps sur ce téléphone
  (le widget Google Drive y reste bloqué de la même façon).
- **Problème des v0.15.0 → v0.15.4 (résolu en v0.15.5)** : la tâche de fond des widgets n'était jamais lancée (widget
  invisible à la pose, pas redessiné au redimensionnement, boutons sans effet). Trouvé grâce au journal technique
  d'Android (`No task registered for key RNWidgetBackgroundTask`) : `src/widgets/register.ts` (version vide) et
  `register.android.tsx` n'avaient pas la même extension ; pour `import './register'`, Metro essaie
  `register.android.ts`, `register.ts`, puis seulement `register.android.tsx`, donc Android chargeait la version VIDE.
  Renommé `register.android.ts`. **Règle : une version `.android` / `.web` doit avoir la même extension (.ts / .tsx)
  que la version commune** (test `src/platformFiles.test.ts`). Tous les widgets sont redessinés à chaque retour dans
  l'app (`installWidgetRefresh`). La section de diagnostic des Réglages (journal des widgets, « Tester les widgets »,
  outils natifs `readLogs` / `pokeWidgets`) a été **retirée en v0.15.6** (demande de la personne : « ça fait pas pro ») ;
  si un nouveau souci arrive, la remettre depuis l'historique git (commits des v0.15.3 / v0.15.4).
- Micro → lien `dreammap://note` (app.json `scheme`) : l'app ouvre une note rapide et **l'enregistrement démarre
  tout seul** (`autoRecord`). Lune → `dreammap://reve` (rêve complet). Pas d'appui long possible sur un widget.
- Boutons du sommeil (src/widgets/sleepSteps.ts, testé) : l'heure est notée **sans ouvrir l'app** (tâche de fond,
  même `appStore`, `ensureLoaded` + `flush`). 2e appui = efface l'heure (moins de 3 h après) ; sommeil vidé = supprimé ;
  « Coucher » alors que la nuit a un réveil / lever = nouvelle nuit ; étape sans les précédentes = nuit créée quand
  même ; widget remis à zéro 1 h après « Lever » ; coucher 11 h-19 h = sieste (règle de l'app). Étape notée = halo
  doux derrière l'icône. Barre fine (60 dp, plus haute si on donne beaucoup de hauteur).
- Icônes dessinées teintées (coloris Couleurs du fond d'écran) : silhouettes (src/widgets/iconMasks.ts, généré par
  scripts/widget-masks.py) colorées en PNG par src/widgets/tint.ts (testé). Transparent / fond d'écran suivent le mode
  clair / sombre du téléphone. Le verre ne peut pas flouter le fond d'écran (impossible sur Android).

## Journal et pages de lecture (v0.9.0, maquette validée par la personne)

- Journal (`src/ui/Journal.tsx`) : recherche, calendrier (`Calendar.tsx` : **semaine dépliable en mois sur PC et
  téléphone** (v0.16.0 : le mois prenait trop de hauteur sur PC) ; toucher le nom du mois = choix rapide année ‹ › +
  12 mois (`MonthPicker`) ; marques `marque-reve` / `marque-sommeil`, bouton `aujourdhui`), filtres (téléphone : 5
  colonnes, dessin au-dessus du nom), filtres Tout · Rêves · Notes rapides ·
  Sommeils · Lucides, liste groupée par jour (une nuit est rangée au jour du réveil). Le journal montre TOUT
  (rêves, notes rapides, nuits). Filtre et recherche partagés : `journalState.ts` (sert aussi aux flèches).
- PC : 2 zones (gauche 380 px : recherche + calendrier + filtres + liste ; droite : la page, qui remplit la place
  — **pas de trou**). Téléphone : liste plein écran, la page s'ouvre en plein écran.
- Une entrée s'ouvre en **page de lecture** (`DreamPage.tsx`, `SleepPage.tsx`, éléments communs `reading.tsx`) :
  overlay `mode: 'read'`. « Modifier » → formulaire (`mode: 'edit'`) ; « Enregistrer » (SaveBar) → retour à la page.
  Nouvel ajout → formulaire directement.
- Page d'un rêve, **dans l'ordre du formulaire** : date, lune, nuit liée, titre en grand, récit avec une petite
  lettrine cuivrée (pas trop grande), notes vocales et médias (MediaSection `readOnly`), lieux (+ voir-carte),
  personnes, humeur / lucidité / clarté (cases), émotions, météo et moment, étiquettes, genre/type/ambiance,
  couleurs (ColorStain). Sur PC dans le journal : **double page de grimoire** (`Book wide`).
- Toucher un détail ouvre seulement son sélecteur (`DetailSheet` : volet du bas sur téléphone, carte au centre sur
  PC) ; les sélecteurs sont partagés avec le formulaire (`dreamFields.tsx`, `sleepFields.tsx`). Titre et récit :
  modifiables sur place (`InlineText`). Détails vides : invisibles, « + Ajouter un détail ».
- Page d'un sommeil : ruban en grand (`SleepRibbonRow` avec `range`), 4 heures à toucher (horloge ; v0.16.0 : sur une
  seule ligne, dessin + heure, demande de la personne), durées, ressenti,
  humeur au réveil, veille et lieu, rêves de cette nuit.
- Pages précédente / suivante : dans l'ordre du temps (`neighbour`), en suivant le filtre du journal.

## Nuits et liens rêve ↔ sommeil (v0.16.0, demandes de la personne)

- **On raisonne en NUITS dans l'interface** (validé par la personne) : la nuit d'un sommeil = sa ligne du tracker =
  `nightOf` (jour du coucher, ou la veille si le coucher est avant midi). Le format ne change pas (`date` = vrai jour
  du coucher). Formulaire du sommeil : « Nuit du sam. 28 au dim. 29 nov. » (`nightLabel`), flèches = nuit ± 1 ;
  quelles que soient les heures, le sommeil reste dans la nuit affichée (`dateForNight`, aussi dans la petite
  horloge de la page de lecture). `initialDate` d'un nouveau sommeil = une NUIT (ligne du tracker touchée, veille du
  rêve). Sans nuit choisie : `guessNight` = la plus récente déjà passée à cette heure-là, en sautant les nuits déjà
  notées (rattraper un oubli) ; sieste = son jour. Titres : toujours « Nuit du 28 au 29 nov. » (`sleepTitle`).
  Nuit commencée le soir sans réveil noté (widget) : finit le lendemain (`sleepEndDate`).
  Bug corrigé : toucher la ligne du samedi puis taper 1 h 54 rangeait la nuit sur le vendredi (cachée sous l'autre).
- Liens (src/ui/links.tsx) : `SleepDreams` (page + formulaire d'un sommeil) = rêves liés, rêves de cette nuit pas
  encore liés proposés d'office (`candidateDreamsFor`), « Lier un rêve » → recherche + « Nouveau rêve » / « Note
  rapide ». `DreamSleep` (formulaire d'un rêve complet, page d'un rêve complet sans nuit) = nuits possibles
  (`candidateSleepsFor`) + « Lier à une nuit » → recherche + « Nouveau sommeil » (`linkDreamId` : le rêve est lié dès
  que le sommeil est enregistré). Note rapide : seulement la nuit déjà liée, pas de propositions (demande).

## Navigation (v0.7.0)

- 4 endroits : Carte, Journal (voir ci-dessus), Sommeil (tracker façon bullet journal, src/ui/SleepTracker.tsx :
  une ligne par jour de midi à midi, barres calculées par `trackerSegments` dans src/data/sleep.ts),
  Statistiques (src/ui/stats/StatsScreen.tsx, voir « Statistiques » ci-dessous).
- Téléphone : barre du bas Carte · Journal · [+] · Sommeil · Statistiques ; le + ouvre `AddMenu`
  (note rapide, rêve, sommeil). PC : onglets en haut + boutons Sommeil / Note rapide / Nouveau rêve.
- Formulaire du rêve : **pas de phrases d'aide** (demande de la personne), sections compactes, ordre : récit,
  médias, lieux, personnes, humeur et émotions, lucidité et clarté, météo et moment (petits emojis, météos
  WEATHER_CHOICES), étiquettes, genre/type/ambiance (étiquettes), couleurs (à la fin).
- Tout ce qui est « étiquette » : WordPicker (Entrée, propositions pendant la frappe, plusieurs choix).
- **Lieux et personnes du formulaire** : v0.16.0, rien n'est listé tant qu'on ne tape pas (demande de la personne :
  « ça prend trop de place ») ; les boutons de création apparaissent aussi en tapant. (v0.14.0, demande de la personne : « je ne retrouve pas mes lieux, j'ai recréé
  une maison qui existait déjà ») : `DreamSections.tsx`, une barre de recherche EN PREMIER (sans accents ni
  majuscules, plusieurs mots, adresse des lieux ; `src/data/lookup.ts`, testé), les existants d'abord (« Déjà dans
  tes lieux », sinon « Derniers lieux rêvés »), Entrée = ajoute le premier ; création seulement ensuite (le texte tapé
  devient le nom, ou la recherche d'un vrai lieu : `initialName` de PlaceEditor). Garde-fou dans PlaceEditor : nouveau
  lieu avec le même nom, ou vrai lieu à moins de 60 m d'un vrai lieu existant → encadré « Tu as déjà ce lieu »
  + « Reprendre » (on peut quand même créer). Pas encore d'outil pour fusionner deux lieux en double.

## Formulaires

- Entrée rapide (`kind: 'quick'`) : titre, note(s) vocale(s), quelques détails → bouton « Compléter ce rêve ».
- Rêve complet : récit, médias, lieux (réel / imaginaire / véhicule, réutilisables), personnes (réelles /
  imaginaires, réutilisables, nom seulement), lucidité (phases de lune 0-5), humeur (météo 1-5), ambiance (liste +
  libre), couleurs du rêve (aquarelle), étiquettes. Enregistrement automatique.
- Médias (`src/platform/media*.ts`) : Android → fichiers dans `Paths.document/dreammap-media` (exclu de la
  sauvegarde auto Android par `plugins/withBackupRules.js`, sinon les 25 Mo seraient dépassés) ; web/PC → IndexedDB
  `grimoire-dream-map-media`. **Les fichiers médias ne sont pas encore synchronisés** (seules les infos le sont).
- Transcription voix → texte : plus tard (décision de la personne).

## Statistiques (v0.10.0)

- Calculs sans interface dans src/stats/ : `periods.ts` (30 jours = un mois du calendrier, 6 mois, 1 an = année
  civile, Tout ; ‹ › ; période d'avant ; libellés) et `dreamStats.ts` (préparation des rêves `prepareDreams`,
  chiffres clés, par jour / mois / trimestre, croisements) et `sleepStats.ts` (sommeil : `prepareSleeps`, nuits /
  siestes, horloge, croisements, effet des facteurs). Tests : `dreamStats.test.ts`, `sleepStats.test.ts`.
- Écran : src/ui/stats/StatsScreen.tsx (onglets Rêves · Sommeil · Croisées · Lieux · Personnes ; période ; phrases résumé on/off ; chiffres clés ; liste des
  rêves / sommeils concernés quand on touche une barre / case / ligne / anneau → ouvre la page du rêve ou du
  sommeil). Modules : src/ui/stats/DreamModules.tsx et SleepModules.tsx, dessins réutilisables :
  src/ui/stats/charts.tsx, briques : src/ui/stats/kit.tsx, mosaïque : src/ui/stats/Mosaic.tsx.
- Décisions de la personne (maquette « Statistiques » v3, version A, puis son tri module par module) :
  - **Jamais de croisement avec lieux ni personnes** (ce sera dans leurs onglets). Une paire n'est proposée qu'une
    fois (dans le module le plus haut).
  - Rêves notés : colonnes par jour (30 j), calendrier thermique + barres par mois (6 mois, 1 an), frise des
    années (Tout) ; colorer par complet/note, humeur, lucidité.
  - Humeur : barres + visages (30 j), calendrier d'humeur (6 mois), année en pixels (1 an), mandala des années +
    courbe (Tout). Croisements (vue « moyenne » : rond = moyenne, trait = moitié des rêves) : émotions, météo,
    moment, lucidité, clarté, atmosphère, couleurs, genre, ambiance, type, étiquettes, jour, longueur.
  - Lucidité : matrice lucidité × clarté (30 j, colorer par nombre/humeur), escalier = niveau max par mois (6 mois,
    1 an) ou par trimestre (Tout). Croiser : clarté → matrice, jour → matrice jours × niveaux, émotions, météo,
    moment, atmosphère, genre, type, longueur → moyenne.
  - Émotions : radar superposé des **10 émotions les plus notées**, sur toutes les périodes (plein = période,
    pointillé = période d'avant ; Tout = première année). Croiser : météo, moment, couleurs, jour → bulles en
    matrice (taille = nombre, couleur = écart à l'habitude, rond vide = moins souvent ; colorer par écart / humeur
    / lucidité) ; genre, ambiance, type, étiquettes → catégories parallèles (rubans).
  - Couleurs : taches d'aquarelle (ranger par fréquence / humeur), pas de croisement.
  - Étiquettes : nuage sur toutes les périodes ; seul croisement × lucidité = constellation (taille de l'étoile =
    lucidité moyenne, traits = étiquettes notées dans les mêmes rêves).
  - Météo et moment : barres + cartes des moments ; croiser moment → tableau croisé coloré, jour → bulles.
  - Récits : longueur des récits + notes rapides complétées (`completedAt`, format v7) ; croiser jour → moyenne.
  - Types de rêve, Genre/ambiance/atmosphère, Lieux et personnes, Médias, Quand tu notes : sans croisement.
- Barre du haut sur téléphone (v0.16.0) : les 5 onglets sur une ligne, puis période, nom de la période et phrases
  résumé, centrés les uns sous les autres.
- Ordre Rêves : chiffres clés, Rêves notés, Humeur, Quand tu notes tes rêves (pleine largeur), puis la mosaïque.
- **Barre du haut des stats au pixel près au même endroit sur tous les onglets et toutes les périodes** (demande de la
  personne, v0.15.0) : sur PC elle est hors du défilement (la barre de défilement ne la décale pas), place vide à la
  place des flèches ‹ › sur « Tout », nom de la période en largeur fixe (240 px), boutons choisis en gras sans changer
  de largeur (`SteadyText`). Vérifié par mesure Playwright (5 onglets × 4 périodes).
- **Livre (v0.16.0, maquettes validées : canevas « Statistiques apaisées », https://claude.ai/artifact/89qxZwmRETRD37dcFbCHot,
  planches 8 à 11)** — Rêves, Sommeil et Croisées ne sont plus une mosaïque qui défile mais un livre (`src/ui/stats/StatsBook.tsx`,
  pages définies dans `src/stats/book.ts`, testé) : couverture = « en bref » (2-2-1 pour Rêves), doubles pages en format portrait,
  dos (Rêves : étiquettes ; Sommeil : tes nuits ; Croisées : jour par jour). Flèches ‹ › à l'extérieur du livre, rien dessous.
  **Jamais de défilement** : chaque page est réduite (transform scale, mini 0,46) pour tenir. Téléphone : un module par page
  (Rêves : Lucidité + Types, Récits + Médias ensemble), « page X sur N ». Modules en style doux (sans bordure), choix
  (croiser, colorer, période d'un module) en menus déroulants sur la ligne du titre (`ChromeCtx`, `Dropdown`, kit.tsx).
  Changer d'onglet ou de type de période = retour à la couverture ; ‹ › de la période gardent la page.
  Barre du haut sur téléphone (les 5 onglets) : période en menu, ‹ nom ›, bouton ✦ des phrases.
- **Mise en page PC = mosaïque** (avant v0.16.0 ; reste pour Lieux / Personnes) : deux colonnes indépendantes, chaque module garde sa hauteur
  (pas étiré à la hauteur du voisin) ; chaque module va dans la colonne la plus courte. La répartition n'est
  recalculée qu'au changement d'onglet / période / largeur (ouvrir un croisement ne fait pas sauter les modules
  d'une colonne à l'autre) ; les modules sont en position absolue dans un même parent, donc jamais démontés.
  Téléphone : une colonne (la mise en page téléphone détaillée viendra plus tard).

### Onglet Sommeil

- Données : vrais sommeils (supprimés exclus, `summarizeSleep`), période selon la date du coucher. **Sieste =
  coucher entre 11 h et 19 h** (`isNap`, src/data/sleep.ts) ; les stats de nuits excluent les siestes, le module
  Siestes n'utilise qu'elles. Semaine = nuits du dimanche au jeudi soir ; week-end = vendredi et samedi soir.
- Ordre : chiffres clés, Facteurs de la veille (pleine largeur), puis la mosaïque : **Tes nuits (demi-largeur, en
  premier — demande de la personne, v0.14.0 : en pleine largeur il était trop imposant)**, Durée, Qualité et énergie,
  Humeur au réveil, Émotions au réveil, Endormissement et réveils, Régularité, Où tu dors, Siestes.
- Chiffres clés : durée moyenne, qualité, énergie au réveil, coucher moyen (+ régularité ± min), réveils par nuit,
  siestes ; ▲▼ vs la période d'avant.
- Tes nuits : horloge de 24 h (minuit en haut), un anneau par nuit (30 j) / semaine (6 m, 1 an) / mois (Tout),
  centre = le plus ancien. Sombre = au lit éveillé·e, clair = endormi·e. Colorer par sommeil / qualité / énergie /
  humeur (moyenne de l'anneau sur les longues périodes). Surligner les nuits avec un facteur ou « Hôtel / voyage » :
  30 j = les autres grisées ; longues périodes = seules ces nuits, une par anneau. Phrase dorée sous les boutons.
- Durée : barres + moyenne + bande 7-9 h (30 j), points + tendance (6 m, 1 an), collines par année (Tout).
  Croiser jour (cycle par jour de la semaine), énergie, émotions (moyenne).
- Qualité et énergie : barres à icônes (30 j), calendrier thermique (6 m), année en pixels (1 an) avec bascule
  qualité / énergie, deux courbes (Tout). Croiser énergie (matrice 5×5, colorer par nombre / humeur), durée
  (quadrants 7 h × qualité 3), jour, émotions (moyenne).
- Humeur au réveil : comme l'Humeur des rêves. Croiser qualité, énergie, durée, lieu, jour, émotions (moyenne).
- Émotions au réveil (radar top 10, barres si < 3), Endormissement et réveils (histogramme à 3 boutons),
  Régularité (haltères semaine / week-end) : sans croisement.
- Où tu dors : une courbe par lieu (≥ 3 nuits), par semaine / mois / trimestre, énergie / qualité / durée.
- Siestes : nombre, durée, heure habituelle, horloge de 24 h, barres par mois (trimestre pour Tout) ; croiser
  « la nuit suivante » → haltères sans / après une sieste.
- Facteurs de la veille : grille d'habitudes (30 j), classement + petite courbe par mois ; seul croisement « tous
  les facteurs × toutes les mesures » = tableau de pastilles de Harvey (vert ▲ mieux, rose ▼ moins bien).
- Dans chaque module, les croisements rangés ailleurs sont affichés grisés avec le nom du module où les trouver.
  Jamais de croisement avec les lieux ou personnes des rêves, ni rêves ↔ sommeil ici (onglet Croisées).

### Onglets Lieux et Personnes (v0.14.0)

- **La personne choisit elle-même le contenu de « Tout » et des fiches** et l'enverra : ne RIEN inventer. Une
  première version avec un contenu inventé par l'agent a été retirée à sa demande (elle reste dans l'historique git,
  commit e5c1c38, si jamais elle veut y piocher — seulement si elle le demande).
- **Lieux — « Tout » : fait (v0.14.0)** d'après la page validée « Lieux · page validée (« Tout ») — DA de Sommeil »
  (canevas « Statistiques », https://claude.ai/artifact/BHqjGRtpzzAXr8dNMSqbqG, composant `project/Lieux.dc.html`).
  Une 1re version (première maquette, style « fil de fer ») a été retirée à la demande de la personne (commit 6e2d6b7
  annulé). **Règle : tout module se code comme Rêves / Sommeil / Croisées et se dessine dans leur langage** (formes
  pleines et arrondies, couleurs d'humeur / de la DA, pas de contours fins, textes lisibles, noms pas coupés).
  - Calculs : `src/stats/placeStats.ts` (+ tests) ; modules : `src/ui/stats/PlaceModules.tsx` (`PlacesAllPage`) ;
    pièces partagées ajoutées dans charts.tsx : `Stage` (dessin W × H px réduit si la place manque, traits en SVG,
    textes / points posés par-dessus avec leur taille), `StageText`, `StageDot`, `KindDot`, `KindMark`, `KIND_COLORS`
    (réel orangé #e8a96c plein, imaginaire mauve #ab9ae8 en anneau, véhicule vert #7fc7a8 en losange) ; Legend + trait /
    losange (kit.tsx). Les bulles = `BubbleMatrix` de l'onglet Rêves (même composant que la maquette).
  - Ordre (mosaïque comme les autres onglets) : 6 chiffres clés (**sur une seule ligne**, demande de la personne), puis les lieux qui reviennent
    (classement, barre rayée = imaginaire), le monde réel (cible des distances, « chez toi » au choix parmi les vrais
    lieux, par défaut le plus rêvé ; retenu le temps de la session — à enregistrer quand la fiche aura « Dans ta vie »),
    explorer (carte de quête, 4 par rangée, regroupé par semaine / mois / trimestre au-delà de 12), les lieux qui vont
    ensemble (constellation en ellipse), l'humeur (podium, ≥ 3 rêves avec humeur), lucidité et clarté (nuage),
    le réveil (papillon : humeur / énergie au réveil de la nuit liée), les émotions (fleurs, 6 émotions), les couleurs
    (nuancier), genre / type / météo / moment / étiquettes (bulles). Sur « Tout », pas de « ✦ nouveau » dans le classement.
  - L'onglet Lieux / Personnes va jusqu'à 1600 px de large (comme la maquette), **mais la barre du haut (onglets,
    période) reste à 1280 px, à la même place que dans les autres onglets** (demande de la personne). Liste : dessin du lieu teinté avec
    `KIND_COLORS`.
- **Page d'un lieu façon carte (v0.16.0, planche 16 du canevas « Statistiques apaisées »)** : `src/ui/place/PlacePanel.tsx`
  (calculs `src/stats/placePanel.ts`, testé) remplace la fiche d'un lieu de la carte ET la fiche des statistiques
  (`PlaceSheetPage` n'est plus utilisée). Carte : panneau de 420 px à gauche sur PC, volet du bas à 3 hauteurs sur téléphone
  (`BottomSheet.tsx`) ; outils de la carte (glisser, devant / derrière, trajet, rivière, terre / île / eau…) derrière
  « Sur la carte… ». Statistiques : la même page sans la carte (colonne centrée), « Sur la carte » ouvre la carte sur ce lieu.
  Image du haut = tache des couleurs de ses rêves (toujours sur « Tout ») ; note = humeur moyenne ; onglets Aperçu (infos
  « en bref », « Quand tu y rêves », humeur, 2 rêves, « Pour y retourner en rêve » = recette) · Rêves · Ressenti (climat,
  mots, visites) · Autour (personnes, place dans ton monde, voisins). Boutons : Rêver ici (nouveau rêve avec ce lieu,
  `initialPlaceIds`), Chez toi (vrais lieux), Modifier (`PlaceSettings.tsx`, partagé). Pièces communes : `src/ui/place/panelKit.tsx`.
- **Lieux « Tout » / Personnes « Tout » (v0.16.0, planches 20-21)** : `src/ui/stats/EntityOverview.tsx` (`who`), calculs
  `src/stats/entityOverview.ts` (testé). Même famille que la page d'un lieu : image (dessins / médaillons), titre, ligne
  de résumé, onglets Aperçu · Classement · Ressenti · Explorer (lieux) / Ensemble (personnes), sans boutons de croisement.
  Les anciens modules deviennent des listes et des cartes « les plus… » (seuils : 3 rêves / nuits). « Chez toi » des
  distances = le lieu marqué « Chez moi », sinon le plus rêvé (plus de choix dans la cible). ABSENCE = ≥ 3 rêves et
  60 jours sans rêve. `PlacesAllPage` / `PeopleAllPage` ne sont plus utilisées.
- **Page d'une personne (v0.16.0, planches 17 / 22 « le fil »)** : `src/ui/stats/PersonPage.tsx`, calculs
  `src/stats/personPage.ts` (testé), réglages `src/ui/place/PersonSettings.tsx`. Camée + 3 boutons (Rêver avec
  (`dreamWith`, `initialPeopleIds`), Dans ta vie, Modifier) ; onglets Votre histoire (3 rangées « en bref », chaîne
  jours / semaines / mois selon la période, fil des rêves avec jalons 1er, 10e, 25e… et retours après `RETURN_DAYS` = 60
  jours) · Ressenti (pyramide avec / sans, mots, genres, types) · Autour (lieux, qui vient avec) · Ses nuits. Toujours
  le PRÉNOM dans les titres. `PersonSheetPage` n'est plus utilisée.
- **Lieux — fiche d'un lieu (v0.14.0, remplacée en v0.16.0)** d'après la page validée « Fiche d'un lieu » (même canevas, composants
  `project/Fiche.dc.html` + `project/Valide-Fiche-Lieu.dc.html`). Écran : `src/ui/stats/PlaceSheetModules.tsx`
  (`PlaceSheetPage`) ; calculs : fin de `src/stats/placeStats.ts` (`sheetKpis`, `measure`, `ratioList`, `sheetWords`,
  `peopleAt`, `neighboursOf`, `recipeOf`, tests). Ordre choisi par la personne : « En bref » (6 tuiles sur une ligne),
  la carte postale (sans cadre ni titre ; « ✎ Modifier » ouvre les réglages : nature, terre ou eau, taille 13 crans,
  dans ta vie, adresse / trajet / où « Changer », tache Automatique + couleurs ; le nom se change sur place), puis la
  mosaïque : visites (spirale : un tour = semaine / mois / année du 1er janvier), climat (empreinte, ce lieu vs tous
  les rêves), ce que tu y ressens (nuage de mots), qui tu y croises (orbite), lieux voisins (constellation), sa place
  dans ton monde (vrai lieu : poupées russes = `placeAncestry` ; imaginaire : fil d'Ariane + boussole depuis chez toi ;
  véhicule : ses ports), les nuits qui y mènent (recette), ses rêves (6 cartes + « Tout voir »).
  **Changer la nature** (réel / imaginaire / véhicule) rouvre `PlaceEditor` avec `changeMode` : les choix
  d'emplacement de la nouvelle nature repartent de zéro, comme pour un nouveau lieu (demande de la personne).
- **Personnes — « Tout » : fait (v0.14.0)** d'après « Personnes · page validée (« Tout ») — DA de Sommeil » (même
  canevas, composant `project/Personnes.dc.html`, modules choisis : liste `FIN`). Écran : `src/ui/stats/PersonModules.tsx`
  (`PeopleAllPage`) ; calculs : `src/stats/personStats.ts` (+ tests). Ordre : 6 chiffres clés (sur une ligne), puis la
  mosaïque : qui revient le plus (hémicycle + 6 premiers), vraies et imaginaires (dans le temps ; quelle différence =
  haltères), nouveaux visages et retours (frise : retour = 2 mois ou plus de silence), qui apparaît avec qui
  (constellation), humeur (podium), lucidité et clarté (nuage, médaillons), réveil (papillon), émotions (fleurs),
  couleurs (nuancier), bulles, les nuits où ils viennent (quadrants durée × qualité, 4 personnes les plus rêvées).
  **Les modules communs aux lieux et aux personnes sont les mêmes composants** (PlaceModules.tsx, contexte
  `who: 'places' | 'people'` + `idsOf`) : une seule façon de les coder. Personne = médaillon `PersonMed` (initiale ;
  orangé = vraie, mauve = imaginaire, comme la maquette).
- **Personnes — fiche d'une personne : faite (v0.14.0)** d'après « Fiche d'une personne · page validée (mosaïque) »
  (composants `project/Valide-Fiche-Perso.dc.html`, `Perso.dc.html`, `FichePerso.dc.html`). Écran :
  `src/ui/stats/PersonSheetModules.tsx` (`PersonSheetPage`) ; calculs : fin de `src/stats/personStats.ts` (+ tests).
  Ordre : « En bref » (6 tuiles), le camée (avatar en anneau = couleurs de vos rêves ensemble, dessin ou initiale au
  centre ; « ✎ Modifier » : nature, dans ta vie, icône avec recherche), puis la mosaïque : apparitions dans le temps
  (**une forme par période** : 30 j calendrier à pastilles · 6 mois chaîne des semaines · 1 an jour × mois · Tout
  jalons 1/10/25/50/100/200), humeur (pyramide avec / sans), nuage de mots, lieux (**une forme par période** : bulles ·
  sucettes divergentes · lieu × humeur · arbre par nature), qui vient avec elle·lui (constellation), nuits (horloge
  polaire qualité / énergie / humeur au réveil vs les autres nuits), genres (bibliothèque), types (cent cases ;
  « Sans type » pour les rêves sans type), vos rêves (cartes). « En bref », le nuage de mots et les cartes sont ceux de
  la fiche d'un lieu (`SheetCtx` avec `who: 'people'`).
- Calculs de la liste : `src/stats/entityStats.ts` (+ tests). Écran : `src/ui/stats/EntityStats.tsx` (`EntityTab`, les
  deux onglets marchent pareil). Ils ont **leur propre période** (« Tout » au départ), séparée de celle des autres
  onglets ; le lieu / la personne choisi(e) est retenu(e) par onglet (`picked` dans StatsScreen).
- Liste (PC : colonne de 330 px à gauche, qui défile seule ; téléphone : plein écran, la fiche s'ouvre en plein écran
  avec « ‹ Tous les lieux ») : **du plus rêvé au moins rêvé sur la période ; à égalité, le dernier rêvé au-dessus**
  (`sortRows`). Recherche sans accents + bouton filtres (icône dessinée `filtres`) : Montrer
  Tous / Réels / Imaginaires (/ Véhicules pour les lieux), Ranger Plus rêvés / Récents / A → Z. Les jamais rêvés
  sur la période restent dans la liste, grisés. Lieu = son dessin, personne = son initiale dans un rond (bleu = réel,
  lilas = imaginaire, or = véhicule). « Tout » en haut de la liste.
- À droite : Lieux « Tout », fiche d'un lieu, Personnes « Tout », fiche d'une personne (sinon `Soon`, « Bientôt »). Branchement : prop `renderPage`
  d'`EntityTab` (StatsScreen).

### Onglet Croisées (rêves × sommeil)

- Calculs : `src/stats/crossStats.ts` (+ tests). **Lien rêve ↔ sommeil** : le `sleepId` du rêve ; à défaut (anciens
  rêves), la seule nuit (hors sieste) qui finit le jour du rêve. Rêve lié à un sommeil supprimé : ignoré.
  Rêves de sieste = rêves liés à une sieste. Écran : `src/ui/stats/CrossModules.tsx`.
- **Délai réveil → note** = heure de création du rêve (note rapide ou rêve complet) − heure de réveil du sommeil
  (date du coucher + `wakeTime`, heure locale) ; notes prises plus de 30 min avant le réveil noté : ignorées.
  « Rêve complet » = `completedAt` (v7), sinon l'heure de création d'un rêve complet ; une note rapide jamais
  complétée n'a pas d'heure « complet » (le module le dit tant qu'aucun `completedAt` n'existe).
- Ordre : **récap « Rêves et sommeil, en bref »** (6 chiffres sur **une seule ligne** sur PC, 2 par ligne au
  téléphone ; ▲▼ vs la période d'avant) puis la mosaïque : jour par jour, nuits avec ou sans rêve, du réveil à
  la note, lucides et réveils, lucidité selon le sommeil, humeur rêve × réveil, énergie selon le rêve, humeur du
  rêve selon la nuit, siestes.
- Choix de la personne (maquette « Croisées ») :
  - Jour par jour = **calendrier en cercle** (un rayon par jour en 30 j et 1 an, par semaine en 6 mois, par mois
    en Tout ; anneau extérieur = qualité de la nuit, pétale intérieur = humeur du rêve, longueur = clarté).
  - Nuits avec ou sans rêve = **phases de lune** (une lune par cas, pleine = toutes les nuits avec un rêve),
    selon réveils / durée / qualité / heure du lever / facteurs (8 plus fréquents).
  - Du réveil à la note = **courbe de répartition** sur toutes les périodes (première note et rêve complet).
  - Lucides et réveils = **arbre de fréquences** sur 100 nuits.
  - Lucidité selon le sommeil = **barres divergentes** (facteurs, durée, heure du lever, sieste ou nuit).
  - Humeur du rêve × humeur au réveil = **flux** (Sankey). Énergie selon le rêve = **tableau** (humeur,
    lucidité, clarté). Humeur du rêve selon la nuit = **crêtes** (qualité, durée, réveils, facteurs) ; remplace
    « cauchemars et mauvais rêves ». Siestes = **radar** (longueur, lucidité, humeur, clarté : sieste · nuit).
  - Supprimé : atmosphère / genre / rêves récurrents selon la veille.
- Petits groupes (« peu de nuits » / « peu de rêves ») grisés et exclus des phrases ; phrases de repli quand
  l'écart est trop faible. Toucher → liste des nuits ou des rêves → page de lecture.

## Synchro Google Drive

- Un fichier Drive par morceau local (`dreams.2026-11.json`) dans `appDataFolder`.
- État retenu localement sous le nom `local.sync` : pour chaque morceau, id Drive, md5 Drive et empreinte du contenu.
  On ne télécharge que si le md5 Drive a changé ; on n'envoie que si le contenu fusionné diffère du Drive.
- Doublons de fichiers (deux appareils qui créent en même temps) : fusionnés, on garde le plus ancien.
- Empreinte = `recordsHash` (JSON à clés triées, éléments triés par id) : indépendante de l'ordre et de `schemaVersion`.
- Fichiers Drive inconnus (autres collections, futures versions) : jamais touchés.
- Déclencheurs : démarrage, 5 s après une modification, retour sur l'app, toutes les 5 min, bouton.
- Google Cloud : projet « Grimoire Dream Map ». Client « Dream Map PC » (Application de bureau) :
  ID en clair dans `desktop/google.js` ; **code secret dans le secret GitHub `GOOGLE_DESKTOP_CLIENT_SECRET`**,
  écrit dans `desktop/google-oauth.json` (ignoré par git) au moment de fabriquer le .exe.
  En local : créer `desktop/google-oauth.json` = `{"clientSecret": "..."}` (demander la valeur à la personne).
- Écran de consentement en mode **Test** tant que la page d'accueil + confidentialité ne sont pas renseignées dans
  Branding ; en mode Test, il faut se reconnecter tous les 7 jours (géré : message « connexion expirée »).
- Android et navigateur : pas encore (« arrive bientôt » dans les réglages).

## Commandes

Le réseau de l'environnement de l'agent bloque `api.expo.dev` et `docs.expo.dev` :
- installer un module Expo : `EXPO_OFFLINE=1 npx expo install <paquet>` (versions compatibles du SDK) ;
- doc Expo : lire les types dans `node_modules/<paquet>/build/*.d.ts` (fiable, version exacte).

```bash
npm test                    # tests des données (vitest)
npx tsc --noEmit            # vérification des types
EXPO_OFFLINE=1 npx expo export -p web --output-dir dist   # version web dans dist/
cd desktop && npm install && npx electron .                # app PC (après l'export web)
```

Avant de fusionner dans `main` : refaire les vérifications dans une copie propre (`git ls-files | tar` vers un
dossier du scratchpad, puis `npm ci`, `npx tsc --noEmit`, `npm test`) — le `node_modules` local peut contenir des
paquets en trop (ex. `@types/node`) qui cachent des erreurs. Ne pas utiliser de modules `node:` dans `src/`.

Avant d'envoyer une modification de `.github/workflows/*.yml` : `npx -y @action-validator/cli <fichier>`
(une erreur de syntaxe fait échouer toute la fabrication sans rien lancer).

Tests navigateur / Electron : scripts Playwright à écrire dans le dossier scratchpad (pas dans le dépôt).
Electron sous Linux : `xvfb-run`, `executablePath: desktop/node_modules/electron/dist/electron`.
Si l'Electron n'est pas téléchargé : `ELECTRON_GET_USE_PROXY=1 node desktop/node_modules/electron/install.js`.

## Publier une version (.exe + APK)

- **Page de présentation** (`site/`, GitHub Pages) : même direction artistique que l'app (polices de l'app en woff2
  allégées dans `site/fonts/`, captures en webp dans `site/img/` faites avec le journal de démonstration de `scripts/site-demo.mjs`, refaites
  en v0.15.6 : carte avec continents, statistiques, widgets — image composée à partir de `assets/widgets/preview-*.png`). Un
  changement de la page seule est mis en ligne par `.github/workflows/site.yml` (build.yml l'ignore) ; chaque
  version de l'app la remet aussi en ligne (job `pages` de build.yml).

- **Mises à jour sans réinstaller (v0.9.0)** :
  - PC : chaque version publie aussi `web-<version>.gz` + `web-update.json` (`scripts/pack-web.mjs`). L'app PC
    (desktop/main.js, `checkAll`) cherche d'abord cette mise à jour légère, la télécharge dans
    `userData/web-live/<version>`, vérifie l'empreinte, puis « Mettre à jour » recharge simplement la fenêtre
    (même origine app://dreammap → données intactes). L'installateur complet (electron-updater) ne sert que si
    la version demande une coque plus récente : **augmenter `dreamMapShell` dans desktop/package.json à chaque
    changement de main.js / preload.js / google.js dont l'app a besoin.** Test local : variable
    `DREAMMAP_TEST_UPDATES=<adresse>`.
  - Android : « Mettre à jour » télécharge l'APK dans le cache de l'app (`src/platform/apk.android.ts`,
    expo-file-system/legacy) puis ouvre l'installation Android (expo-intent-launcher, permission
    REQUEST_INSTALL_PACKAGES) ; les APK sont effacés au lancement suivant. Plus tard : mises à jour « éclair »
    via EAS Update (demande de la personne, à faire un jour).

- `make_latest` : seule la version de `main` est marquée « dernière » (l'app Android lit `releases/latest`).
  Une fabrication de test sur une branche (commit avec `[build]` ou lancement manuel) crée une pré-version.

1. Augmenter `version` dans `package.json`, `desktop/package.json` ET `app.json` (`expo.version`),
   et `android.versionCode` (+1). **Ajouter l'entrée de la version en haut de `src/data/changelog.json`**
   (phrases simples, sans jargon ; un test le vérifie). L'app n'affiche QUE les 3 dernières (demande de la
   personne) ; l'historique complet est sur la page GitHub `nouveautes.html` (scripts/build-site.mjs).
2. Fusionner dans `main` (PR) → GitHub Actions fabrique `Grimoire-Dream-Map-Setup-<version>.exe` et
   `Grimoire-Dream-Map-<version>-test.apk`, les publie dans Releases (tag `v<version>`), puis met à jour la page
   https://pink-rain.github.io/Grimoire_Dream_Map/ (liens de téléchargement vers cette version).
   Sur une branche `claude/...`, mettre `[build]` dans le message du commit pour fabriquer une préversion
   (pas de mise à jour de la page).
- **Mises à jour automatiques** :
  - App PC : `electron-updater` (desktop/main.js) lit les Releases GitHub (dernière release non « préversion »,
    donc celles de `main`), télécharge en arrière-plan, bandeau « Redémarrer » (src/ui/UpdateBanner.tsx), sinon
    installation à la fermeture. Il faut publier `latest.yml` et le `.blockmap` avec l'exe (fait par build.yml).
    Le numéro de version doit augmenter à chaque publication. Fiable à partir de la 0.6.0 (la 0.4.0/0.5.0 avait un
    conflit : la fenêtre retenait sa fermeture pendant que l'installateur démarrait). Ordre correct : enregistrer
    (flushRenderer) → allowClose = true → quitAndInstall(true, true). Journal : userData/update.log (bouton dans
    Réglages › Mises à jour, avec « Rechercher les mises à jour » ; logique partagée dans src/platform/updates.ts).
  - Android hors Play Store : impossible de se mettre à jour en silence ; l'app consulte l'API GitHub
    (`releases/latest`) et propose de télécharger le nouvel APK (Android demande une confirmation).
    Sur le Play Store, les mises à jour seront automatiques.
- L'exe n'est pas signé (signature payante) : Windows affiche « Windows a protégé votre ordinateur »
  → « Informations complémentaires » → « Exécuter quand même ».
- L'APK de test est signé avec une clé de test : il faudra le désinstaller (après export des données)
  avant d'installer la version Play Store.

## Expo SDK 58 — ne pas se fier à sa mémoire

Expo change à chaque version. Avant d'utiliser une API Expo/React Native, vérifier les types installés.
- `expo-file-system` : nouvelle API `File`, `Directory`, `Paths` (pas de `documentDirectory`) ;
  ne fonctionne pas sur web.
- Ne jamais créer/modifier `android/` à la main (généré par `expo prebuild`) : passer par `app.json`.

## État d'avancement

- [x] Étape 1 : base de l'app — journal de rêves minimal (date, titre, texte), stockage local, export/import,
  format téléphone/ordinateur, app PC .exe, APK de test.
- [x] Étape 2 : synchro Google Drive sur l'app PC (v0.2.0) + page de présentation et politique de confidentialité.
- [x] Étape 3 (v0.3.0) : carte parchemin, formulaires rapide/complet, médias, lieux/personnes/véhicules.
- [x] v0.4.0 : mises à jour automatiques (PC) et détection de nouvelle version (Android).
- [x] v0.5.0 : sélecteurs à emojis (humeur, clarté, atmosphère sur la réglette ; météo, jour/nuit, type, émotions),
  sommeil (3e type d'entrée), journal groupé par jour, logo et icônes de la personne.
- [x] v0.6.0 : correctif du redémarrage pour mise à jour, journal des mises à jour, bouton « Rechercher ».
- [x] v0.6.1 : icône PC transparente. v0.6.2 : 22 nouvelles icônes de la personne (zip n° 3).
- [x] v0.6.3 : barres retirées ; émotions et type de rêve = étiquettes réutilisables (WordPicker : Entrée crée
  l'étiquette, propositions seulement pendant la frappe, tirées des étiquettes déjà utilisées + liste de départ ;
  les anciens identifiants comme « peur » s'affichent avec leur libellé) ; clarté sous la lucidité.
- [x] v0.6.4 : journal des mises à jour dans les Réglages (3 dernières versions, les autres à la demande).
- [x] v0.6.5 : app = 3 dernières versions seulement ; historique complet sur la page « Toutes les nouveautés ».
- [x] v0.7.0 : tracker de sommeil, lien rêves ↔ sommeil, qualité/énergie, formulaire compact, 4 onglets + menu +.
- [x] v0.9.1 : recherche de lieux sur téléphone (User-Agent), trajets dessinés (format v6), boutons icône seule,
  bouton « glisser ». Première mise à jour légère PC (coque inchangée : dreamMapShell 1).
- [x] v0.10.0 : Statistiques Rêves, Sommeil et Croisées (mosaïque sur PC), format v7 (`dreams.completedAt`),
  sieste = coucher entre 11 h et 19 h, suppression d'un lieu seulement s'il ne sert à rien (`src/data/placeUsage.ts`).
  Coque PC inchangée (dreamMapShell 1) : mise à jour légère.
- [x] v0.16.0 : statistiques en livre (Rêves, Sommeil, Croisées), page d'un lieu façon carte (carte + stats), Lieux / Personnes « Tout » et page d'une personne refaites, liens rêve ↔ nuit proposés partout (recherche, création), formulaire du sommeil en nuits (bug des
  nuits après minuit rangées la veille), affichage téléphone revu (heures, réveils, filtres, barre des stats, pinceau,
  lieux / personnes du formulaire), calendrier du journal en bande sur PC + choix rapide du mois. Coque PC inchangée.
- [x] v0.15.6 : section de test des widgets retirée des Réglages.
- [x] v0.15.5 : widgets réparés (la tâche de fond n'était pas enregistrée : extensions .ts / .tsx).
- [x] v0.15.4 : diagnostic des widgets (test + journal technique d'Android).
- [x] v0.15.3 : widgets 4 × 4 coloris (plus de réglages, plus de widget 5), ronds, journal des widgets.
- [x] v0.15.2 : plus d'écran de réglage des widgets (plantage) ; taches de couleur sur toute la terre des lieux.
- [x] v0.15.1 : widgets posés tout de suite, visuel choisi dans Réglages › Widgets.
- [x] v0.15.0 : 5 widgets Android (voir « Widgets »), barre des stats au pixel près.
- [x] v0.14.0 : liste des onglets Lieux et Personnes,
  Lieux « Tout » et fiche d'un lieu (format v13 : `places.role`, `places.stainColor`), Personnes « Tout » et fiche
  d'une personne (format v14 : `people.link`), taches de couleur toujours coupées à la côte, pas de tache sans couleur,
  recherche des lieux / personnes dans le formulaire + garde-fou contre les doublons, format v12 (`people.icon`,
  préparé).
- [x] v0.13.0 : pinceau de la carte (format v11), taille des lieux en curseur avec demi-tailles.
- [x] v0.12.2 : échelle réaliste des terres et des lacs.
- [x] v0.12.1 : zoom fluide.
- [x] v0.12.0 : vraies côtes, rivage, rivières (format v10), barre de zoom, mini-carte PC, lacs corrigés.
- [x] v0.11.0 : continents / îles / mers (format v9), noms automatiques et renommage, regroupements refaits
  (format v8), véhicules qui voyagent. Coque PC inchangée (dreamMapShell 1) : mise à jour légère.
- [x] v0.9.0 : nouveau journal (calendrier, filtres, tout), pages de lecture (double page PC, sélecteurs sur
  place), barre Enregistrer, mises à jour sans réinstaller (PC léger, Android dans l'app), icônes série 2.
- [ ] Mises à jour « éclair » Android (EAS Update) — la personne le veut à terme.
- [x] v0.8.3 : synchro Android. Connexion Google native (`@react-native-google-signin/google-signin`, API
  « originale », sans Firebase : **pas de plugin dans app.json**, l'autolinking suffit), fichiers
  `src/sync/nativeAuth.android.ts` (connexion, jeton, 401 → nouveau jeton) / `nativeAuth.ts` (web, PC : rien).
  Google reconnaît l'app par un client OAuth **Android** dans Google Cloud : paquet
  `com.pinkrain.grimoire.dreammap` + SHA-1 de la clé qui signe l'APK. L'APK de test est signé par la clé de
  debug du modèle Expo (SHA-1 5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25) : **ne pas la
  changer** (les téléphones ne pourraient plus mettre à jour sans désinstaller). Pour le Play Store, ajouter un
  2e client Android avec le SHA-1 de la clé « Play App Signing ». Erreur 10 / DEVELOPER_ERROR = client Android
  absent ou mauvaise empreinte.
- [x] v0.8.2 : zip n° 6 (humeurs désaturées, sommeil-encre, statistiques-encre = onglet actif), taches de la
  carte plus grandes, résumé du journal = ColorStain + humeur + lucidité + clarté (dans cet ordre, demande de
  la personne), libellés MOOD_GRID : Horrible, Mauvaise, Mitigé, Okay, Bien, Excellente.
- [x] v0.8.1 : icônes zip n° 5 partout, tracker redessiné (src/ui/SleepRibbon.tsx : ruban dégradé nuit → aube
  pour le sommeil ; **un seul ruban continu du coucher au lever, vide quand on est éveillé** (avant, pendant, après) — demande de la
  personne), date du coucher auto après minuit (`autoSleepDate`).
- [x] v0.8.0 : icônes zip n° 4, 4 moments, horloge (src/ui/TimePicker.tsx), réveils ±5 min auto
  (`completeInterruption`), facteurs / lieu / humeur au réveil, regroupement des lieux au dézoom.
- [ ] Synchro des fichiers médias (notes vocales, images…) dans le Drive.
- [ ] Transcription voix → texte (facultative).
- [ ] Synchro Google Drive (appDataFolder) : PC (.exe → client OAuth « Application de bureau », redirection
  locale 127.0.0.1 + PKCE, ouverture du navigateur système) ; web (Google Identity Services, client « Web ») ;
  Android (client « Android » + empreinte SHA-1 de la clé de signature).
- [ ] Google Cloud : projet « Grimoire Dream Map » créé, Drive API activée, écran de consentement en mode **Test**
  (la personne s'est ajoutée comme testeur). « Publier l'application » exige dans Branding une page d'accueil +
  une politique de confidentialité → à publier sur GitHub Pages, puis passer en production.
- [ ] Version web hébergée (GitHub Pages, gratuit car dépôt public) + installable (PWA).
- [ ] Publication Play Store (AAB signé, politique de confidentialité).
