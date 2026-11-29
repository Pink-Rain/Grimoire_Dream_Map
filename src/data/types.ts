/**
 * Format des données de Grimoire - Dream Map.
 *
 * RÈGLES (voir AGENTS.md) :
 * - On n'ajoute que des champs. On ne renomme ni ne supprime jamais un champ.
 * - Chaque élément a un `id` (UUID), `createdAt`, `updatedAt` et `deleted`.
 * - On ne supprime jamais un élément : on met `deleted: true` (marque « supprimé »).
 * - Les champs inconnus (ajoutés par une version plus récente de l'app) sont conservés tels quels.
 */

/** Version du format de données. À augmenter quand on ajoute des champs ou des collections. */
export const SCHEMA_VERSION = 14;

/** Identifiant écrit dans chaque fichier pour reconnaître nos fichiers. */
export const APP_ID = 'grimoire-dream-map';

/** Champs communs à tous les éléments synchronisables. */
export interface BaseRecord {
  /** Identifiant unique (UUID v4). Ne change jamais. */
  id: string;
  /** Date de création, ISO 8601 (ex. 2026-11-27T15:04:05.123Z). Ne change jamais. */
  createdAt: string;
  /** Date de dernière modification, ISO 8601. Sert à décider quelle version gagne. */
  updatedAt: string;
  /** Marque « supprimé ». L'élément reste stocké pour que la suppression se synchronise. */
  deleted: boolean;
  /** Champs ajoutés par des versions futures : conservés sans y toucher. */
  [extra: string]: unknown;
}

/** Un rêve noté dans le journal. */
export interface Dream extends BaseRecord {
  // --- v1 ---
  /** Date du rêve, format AAAA-MM-JJ (date locale). */
  dreamDate: string;
  title: string;
  /** Description du rêve (pour une entrée rapide : les quelques détails notés). */
  text: string;
  // --- v2 (peuvent manquer sur les anciens rêves : utiliser normalizeDream) ---
  /** « quick » = entrée rapide au réveil, « full » = rêve complet. */
  kind?: DreamKind;
  /** Lucidité de 0 (pas du tout) à 5 (contrôle total). null = non renseigné. */
  lucidity?: number | null;
  /** Humeur de 1 (très mauvaise) à 5 (excellente). null = non renseigné. */
  mood?: number | null;
  /** Ambiances (mots choisis dans une liste ou ajoutés). */
  ambiances?: string[];
  /** Étiquettes et mots-clés libres. */
  tags?: string[];
  /** Couleurs du rêve (#rrggbb) : taches d'aquarelle sous ses lieux sur la carte. */
  colors?: string[];
  /** Personnes présentes (ids de la collection people). */
  peopleIds?: string[];
  /** Lieux et véhicules du rêve (ids de la collection places). */
  placeIds?: string[];
  /** Notes vocales, images, musiques, vidéos, fichiers, liens. */
  media?: MediaItem[];
  // --- v3 ---
  /** Météo(s) du rêve (identifiants de WEATHERS, ou mots libres). */
  weather?: string[];
  /** Clarté du souvenir, de 1 (très flou) à 5 (très net). */
  clarity?: number | null;
  /** Atmosphère du monde rêvé, de 1 (cauchemardesque) à 5 (féerique). */
  atmosphere?: number | null;
  /** Moment(s) du jour dans le rêve (identifiants de TIMES_OF_DAY). */
  timeOfDay?: string[];
  /** Types de rêve : cauchemar, récurrent, faux réveil… (identifiants de DREAM_TYPES, ou mots libres). */
  dreamTypes?: string[];
  /** Émotions ressenties (identifiants de EMOTIONS, ou mots libres). */
  emotions?: string[];
  // --- v4 ---
  /** Emoji choisi pour l'humeur (la note `mood` va maintenant de 0 à 5). */
  moodEmoji?: string | null;
  /** Genre du rêve (aventure, horreur…), en étiquettes. */
  genres?: string[];
  /** Sommeil (nuit ou sieste) pendant lequel ce rêve a eu lieu. */
  sleepId?: string | null;
  // --- v7 ---
  /** Moment où une note rapide a été complétée (« Compléter ce rêve »), ISO 8601. Sert aux statistiques. */
  completedAt?: string | null;
}

export type DreamKind = 'quick' | 'full';

export type MediaType = 'audio' | 'image' | 'video' | 'music' | 'file' | 'link' | 'youtube';

/** Un média attaché à un rêve. Les fichiers sont gardés à part (voir src/platform/media). */
export interface MediaItem {
  id: string;
  type: MediaType;
  /** Nom affiché. */
  name: string;
  /** Adresse web (liens, YouTube). */
  url?: string;
  /** Nom du fichier enregistré sur l'appareil (notes vocales, images, fichiers…). */
  localId?: string;
  mime?: string;
  /** Durée des sons, en millisecondes. */
  durationMs?: number;
  createdAt: string;
}

/** Une personne qui apparaît dans des rêves (réutilisable). */
export interface Person extends BaseRecord {
  name: string;
  /** true = existe pour de vrai, false = personnage imaginaire. */
  real: boolean;
  /** (v12) Dessin de la personne (catalogue PERSON_ICONS, src/map/icons.ts). Absent = son initiale dans un rond. */
  icon?: string | null;
  /**
   * (v14) Sa place dans ta vie (« Dans ta vie » de la fiche de la personne, statistiques). Absent = « inconnu » pour une
   * vraie personne, « personnage » pour une imaginaire (`personLink`).
   */
  link?: PersonLink;
}

export type PersonLink = 'famille' | 'ami' | 'amour' | 'travail' | 'animal' | 'inconnu' | 'personnage';
export const PERSON_LINKS: [PersonLink, string][] = [
  ['famille', 'Famille'],
  ['ami', 'Ami·e'],
  ['amour', 'Amour'],
  ['travail', 'Travail, école'],
  ['animal', 'Animal'],
  ['inconnu', 'Inconnu·e'],
  ['personnage', 'Personnage'],
];
export const personLink = (p: Pick<Person, 'link' | 'real'>): PersonLink => p.link ?? (p.real ? 'inconnu' : 'personnage');

/** Position d'un lieu imaginaire décrite par rapport à un autre lieu. */
export type PlaceRelationDir = 'north' | 'south' | 'east' | 'west' | 'in' | 'near';

/** Un lieu (réel ou imaginaire) ou un véhicule, dessiné sur la carte. Réutilisable entre rêves. */
export interface Place extends BaseRecord {
  name: string;
  /** « place » = lieu, « vehicle » = véhicule qui circule entre deux lieux. */
  kind: 'place' | 'vehicle';
  /** true = lieu qui existe pour de vrai (coordonnées fixes), false = imaginaire. */
  real: boolean;
  /** Dessin (nom d'icône game-icons, ex. « wood-cabin »). */
  icon: string;
  /** Taille de 1 (minuscule) à 7 (immense) : voir PLACE_SIZES. (v11) Aussi des demi-pas : 1,5 ; 2,5… */
  size: number;
  /** Position. Réel : vraies coordonnées. Imaginaire : position choisie sur la carte. */
  lat?: number;
  lon?: number;
  /** Adresse complète trouvée par la recherche (lieux réels). */
  address?: string;
  /** Lieu imaginaire décrit par rapport à un autre : « au nord de … ». */
  relation?: { dir: PlaceRelationDir; placeId: string };
  /** Ordre de superposition : plus grand = dessiné par-dessus. */
  layer?: number;
  /** Véhicule : trajet entre deux lieux ; (v6) `points` = trajet dessiné à la main [lat, lon][]. */
  route?: { fromId: string; toId: string; points?: [number, number][] };
  /** (v5) Lieux réels : quartier, ville, département, région, pays (pour regrouper sur la carte au dézoom). */
  admin?: PlaceAdmin;
  /**
   * (v8) Lieu dont celui-ci fait partie (« la gare Saint-Roch est dans Montpellier ») : sert à ranger les lieux
   * dans des regroupements au dézoom. Absent = deviné (« dans X » → X ; « au nord de X » → le parent de X) ;
   * null = choisi « aucun ».
   */
  parentId?: string | null;
  /**
   * (v9) Sur la carte des continents : « land » = terre (par défaut, si absent), « island » = île (entourée d'eau,
   * ne se soude pas aux terres voisines), « water » = dans l'eau (creuse la terre : lac, mer intérieure).
   */
  terrain?: PlaceTerrain;
  /** (v10) Rivage : côté de l'eau en degrés (0 = nord, 90 = est…) ; absent ou null = le côté le plus proche de l'eau. */
  shoreDir?: number | null;
  /**
   * (v10) Un lieu « Eau » peut être une rivière. Sans tracé à la main, elle se dessine seule : de `fromId` (sinon de
   * ce lieu) jusqu'à `toId` (sinon jusqu'à l'eau la plus proche), en contournant les lieux qui ne sont pas des rivages.
   * `points` = cours dessiné à la main ([lat, lon]…).
   */
  river?: { fromId?: string | null; toId?: string | null; points?: [number, number][] };
  /**
   * (v13) Vrai lieu : sa place dans ta vie (« Dans ta vie » de la fiche du lieu, statistiques). « home » = chez toi
   * (un seul : le centre des distances), « old » = ancien chez toi, « regular » = lieu régulier, « passage » = de
   * passage (par défaut si absent).
   */
  role?: PlaceRole;
  /** (v13) Couleur fixée pour la tache d'aquarelle de la carte ; absent / null = les couleurs de ses rêves. */
  stainColor?: string | null;
}

export type PlaceRole = 'home' | 'old' | 'regular' | 'passage';

/** (v9) Terre, île, eau ; (v10) rivage = au bord de l'eau (terre d'un côté, eau de l'autre). */
export type PlaceTerrain = 'land' | 'island' | 'water' | 'shore';

/**
 * (v9) Nom donné à la main à une terre ou une étendue d'eau de la carte (sinon : nom automatique).
 * Terre : le nom suit la terre où se trouve le lieu `placeId`. Eau : il remplace le nom automatique `autoName`.
 */
export interface MapArea extends BaseRecord {
  kind: 'land' | 'water';
  placeId?: string;
  autoName?: string;
  name: string;
}

export interface PlaceAdmin {
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
}

/**
 * Un sommeil (nuit ou sieste) : troisième type d'entrée, indépendant des rêves. (v3)
 * Les heures sont « HH:MM » ; chacune est comprise comme venant après la précédente
 * (coucher → endormissement → réveils → réveil → lever), en passant minuit si besoin.
 */
export interface Sleep extends BaseRecord {
  /** Jour du coucher, AAAA-MM-JJ. */
  date: string;
  bedTime?: string | null;
  asleepTime?: string | null;
  wakeTime?: string | null;
  upTime?: string | null;
  /** Réveils pendant le sommeil. */
  interruptions?: { id: string; from: string; to: string }[];
  // --- v4 ---
  /** Qualité du sommeil, de 1 à 5. */
  quality?: number | null;
  /** Énergie au réveil, de 1 à 5. */
  energy?: number | null;
  // --- v5 ---
  /** Facteurs de la veille (café, écrans, stress…), en étiquettes. */
  factors?: string[];
  /** Lieu du sommeil (chez moi, en voyage…), en étiquettes. */
  sleepPlaces?: string[];
  /** Humeur au réveil : niveau 0 à 5 et emoji choisi (même grille que les rêves). */
  wakeMood?: number | null;
  wakeMoodEmoji?: string | null;
  /** Émotions au réveil, en étiquettes. */
  wakeEmotions?: string[];
}

/**
 * (v11) Coup de pinceau sur la carte : peindre de la terre, creuser de l'eau, ou gommer les coups de pinceau d'avant.
 * Ce qu'on peint gagne toujours sur la carte automatique ; les coups s'appliquent dans l'ordre où ils ont été faits.
 */
export interface MapStroke extends BaseRecord {
  mode: 'land' | 'water' | 'erase';
  /** Le trait : [lat, lon]… */
  points: [number, number][];
  /** Rayon du pinceau, en mètres. */
  radius: number;
}

/** Noms des collections. On peut en ajouter, jamais en renommer. */
export type CollectionName = 'dreams' | 'people' | 'places' | 'sleeps' | 'areas' | 'strokes';
export const COLLECTIONS: CollectionName[] = ['dreams', 'people', 'places', 'sleeps', 'areas', 'strokes'];

/**
 * Un « morceau » (shard) d'une collection = un fichier.
 * Les éléments sont rangés par mois de création (`createdAt`), qui ne change jamais :
 * un élément reste donc toujours dans le même fichier.
 */
export interface ShardDoc<T extends BaseRecord = BaseRecord> {
  app: typeof APP_ID;
  schemaVersion: number;
  collection: CollectionName;
  /** Clé du morceau, ex. "2026-11". */
  shard: string;
  records: T[];
}

/** Fichier produit par « Exporter mes données ». */
export interface ExportBundle {
  app: typeof APP_ID;
  kind: 'export';
  schemaVersion: number;
  exportedAt: string;
  shards: ShardDoc[];
}

/**
 * Nom d'une taille, y compris entre deux (« Moyen à grand » pour 3,5).
 */
export function placeSizeLabel(level: number): string {
  const lo = PLACE_SIZES.find((p) => p.level === Math.floor(level));
  const hi = PLACE_SIZES.find((p) => p.level === Math.ceil(level));
  if (!lo || !hi) return '';
  return lo === hi ? lo.label : `${lo.label} à ${hi.label.toLowerCase()}`;
}

/** Taille réelle (mètres) d'une taille, y compris entre deux (moyenne géométrique). */
export function placeSizeMeters(level: number): number {
  const l = Math.max(1, Math.min(7, level));
  const lo = PLACE_SIZES[Math.floor(l) - 1], hi = PLACE_SIZES[Math.ceil(l) - 1];
  const t = l - Math.floor(l);
  if (t === 0) return lo.meters;
  return Math.exp(Math.log(lo.meters) * (1 - t) + Math.log(hi.meters) * t);
}

/** Tailles des lieux : taille réelle approximative (mètres) qui fixe la taille du dessin selon le zoom. */
export const PLACE_SIZES: { level: number; label: string; meters: number }[] = [
  { level: 1, label: 'Minuscule', meters: 40 },
  { level: 2, label: 'Petit', meters: 200 },
  { level: 3, label: 'Moyen', meters: 1_000 },
  { level: 4, label: 'Grand', meters: 5_000 },
  { level: 5, label: 'Très grand', meters: 25_000 },
  { level: 6, label: 'Immense', meters: 120_000 },
  { level: 7, label: 'Gigantesque', meters: 600_000 },
];

/** Complète un rêve ancien avec les valeurs par défaut des champs v2. */
export function normalizeDream(
  d: Dream,
): Required<Pick<Dream, 'kind' | 'ambiances' | 'tags' | 'colors' | 'peopleIds' | 'placeIds' | 'media' | 'weather' | 'timeOfDay' | 'dreamTypes' | 'emotions' | 'genres'>> &
  Dream & {
    lucidity: number | null;
    mood: number | null;
    clarity: number | null;
    atmosphere: number | null;
    moodEmoji: string | null;
    sleepId: string | null;
  } {
  return {
    ...d,
    kind: d.kind ?? 'full',
    lucidity: d.lucidity ?? null,
    mood: d.mood ?? null,
    ambiances: d.ambiances ?? [],
    tags: d.tags ?? [],
    colors: d.colors ?? [],
    peopleIds: d.peopleIds ?? [],
    placeIds: d.placeIds ?? [],
    media: d.media ?? [],
    weather: d.weather ?? [],
    clarity: d.clarity ?? null,
    atmosphere: d.atmosphere ?? null,
    timeOfDay: d.timeOfDay ?? [],
    dreamTypes: d.dreamTypes ?? [],
    emotions: d.emotions ?? [],
    moodEmoji: d.moodEmoji ?? null,
    genres: d.genres ?? [],
    sleepId: d.sleepId ?? null,
  };
}
