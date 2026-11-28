/**
 * Calculs des statistiques « Rêves » (sans interface) : tout part de la liste des rêves de la période.
 * Les composants de src/ui/stats/ ne font qu'afficher ce qui est calculé ici.
 */
import { normalizeDream, type Dream, type MediaItem, type Person, type Place } from '../data/types';
import {
  AMBIANCES,
  ATMOSPHERE_LEVELS,
  CLARITY_LEVELS,
  DREAM_COLORS,
  DREAM_TYPES,
  EMOTIONS,
  GENRES,
  LUCIDITY_LABELS,
  MOOD_GRID,
  moodImageFor,
  optionFor,
  TIMES_OF_DAY,
  WEATHERS,
} from '../ui/theme';
import { addDays, dayMs, DAY_MS, eachDay, eachMonth, inRange, monthEnd, monthStart, msDay, weekday, WEEKDAYS_LONG, ymd, type DateRange } from './periods';

/** Un rêve prêt pour les calculs. */
export interface SDream {
  id: string;
  title: string;
  date: string;
  kind: 'quick' | 'full';
  mood: number | null;
  moodEmoji: string | null;
  lucidity: number | null;
  clarity: number | null;
  atmosphere: number | null;
  emotions: string[];
  weather: string[];
  moments: string[];
  colors: string[];
  tags: string[];
  genres: string[];
  ambiances: string[];
  types: string[];
  placeIds: string[];
  peopleIds: string[];
  media: MediaItem[];
  words: number;
  createdAt: string;
  completedAt: string | null;
  /** Sommeil (nuit ou sieste) lié au rêve. */
  sleepId: string | null;
}

const uniq = (a: string[]) => [...new Set(a.filter((x) => typeof x === 'string' && x.trim() !== ''))];
const clampLevel = (v: number | null | undefined, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : null);

export function countWords(text: string): number {
  const t = (text ?? '').trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Rêves non supprimés, champs complétés, triés par date. */
export function prepareDreams(list: Dream[]): SDream[] {
  return list
    .filter((d) => !d.deleted && typeof d.dreamDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dreamDate))
    .map((raw) => {
      const d = normalizeDream(raw);
      return {
        id: d.id,
        title: d.title,
        date: d.dreamDate,
        kind: d.kind,
        mood: clampLevel(d.mood, 0, 5),
        moodEmoji: d.moodEmoji,
        lucidity: clampLevel(d.lucidity, 0, 5),
        clarity: clampLevel(d.clarity, 1, 5),
        atmosphere: clampLevel(d.atmosphere, 1, 5),
        emotions: uniq(d.emotions.map((e) => optionFor(EMOTIONS, e).label)),
        weather: uniq(d.weather),
        moments: uniq(d.timeOfDay),
        colors: uniq(d.colors.map((c) => c.toLowerCase())),
        tags: uniq(d.tags),
        genres: uniq(d.genres),
        ambiances: uniq(d.ambiances),
        types: uniq(d.dreamTypes.map((t) => optionFor(DREAM_TYPES, t).label)),
        placeIds: d.placeIds,
        peopleIds: d.peopleIds,
        media: d.media,
        words: countWords(d.text),
        createdAt: d.createdAt,
        completedAt: typeof d.completedAt === 'string' ? d.completedAt : null,
        sleepId: typeof d.sleepId === 'string' && d.sleepId ? d.sleepId : null,
      };
    })
    .sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
}

export function inPeriod(dreams: SDream[], r: DateRange): SDream[] {
  return dreams.filter((d) => inRange(d.date, r));
}

export const isLucid = (d: SDream) => d.lucidity !== null && d.lucidity >= 1;

// ---------------------------------------------------------------------------------------------
// Catégories et dimensions (pour les croisements)
// ---------------------------------------------------------------------------------------------

/** Une valeur d'une dimension : une émotion, une météo, un jour… */
export interface Cat {
  key: string;
  label: string;
  /** Nom d'icône dessinée (AppIcon), si elle existe. */
  image?: string;
  /** Couleur (couleurs des rêves, atmosphère). */
  hex?: string;
}

export type DimKey = 'emotions' | 'meteo' | 'moment' | 'lucidite' | 'clarte' | 'atmo' | 'couleurs' | 'genre' | 'ambiance' | 'type' | 'tags' | 'jour' | 'longueur' | 'humeur';

export const DIM_LABELS: Record<DimKey, string> = {
  emotions: 'émotions',
  meteo: 'météo',
  moment: 'moment',
  lucidite: 'lucidité',
  clarte: 'clarté',
  atmo: 'atmosphère',
  couleurs: 'couleurs',
  genre: 'genre',
  ambiance: 'ambiance',
  type: 'type de rêve',
  tags: 'étiquettes',
  jour: 'jour de la semaine',
  longueur: 'longueur du récit',
  humeur: 'humeur',
};

export const LENGTH_BUCKETS = ['< 50 mots', '50-150 mots', '150-300 mots', '300-600 mots', '600 mots et +'];
export function lengthBucket(words: number): number {
  return words < 50 ? 0 : words < 150 ? 1 : words < 300 ? 2 : words < 600 ? 3 : 4;
}

/** Icône « niveau » d'humeur (un visage par niveau). */
export const MOOD_LEVEL_IMAGES = ['humeur-pleurs', 'humeur-tristesse', 'humeur-ennui', 'humeur-sourire', 'humeur-amour', 'humeur-joie'];
export const MOOD_COLORS = ['#a34d6d', '#b8707d', '#8f7fae', '#6f86c9', '#4fa3b5', '#d9a85a'];
export const LUCIDITY_COLORS = ['#6f6890', '#5b4a9e', '#7461bd', '#8f7cd6', '#ab9ae8', '#cbbdfa'];
export const ATMOSPHERE_COLORS = ['#5b2a4a', '#7a4a6e', '#8f7fae', '#b59a7a', '#d9a85a'];
export const LUCIDITY_SHORT = ['Pas lucide', 'Un doute', 'Je savais', 'Un peu de contrôle', 'Beaucoup de contrôle', 'Contrôle total'];

export function colorName(hex: string): string {
  return DREAM_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;
}

export function dimValues(d: SDream, key: DimKey): string[] {
  switch (key) {
    case 'emotions':
      return d.emotions;
    case 'meteo':
      return d.weather;
    case 'moment':
      return d.moments;
    case 'lucidite':
      return d.lucidity === null ? [] : [String(d.lucidity)];
    case 'clarte':
      return d.clarity === null ? [] : [String(d.clarity)];
    case 'atmo':
      return d.atmosphere === null ? [] : [String(d.atmosphere)];
    case 'couleurs':
      return d.colors;
    case 'genre':
      return d.genres;
    case 'ambiance':
      return d.ambiances;
    case 'type':
      return d.types;
    case 'tags':
      return d.tags;
    case 'jour':
      return [String(weekday(d.date))];
    case 'longueur':
      return d.words > 0 ? [String(lengthBucket(d.words))] : [];
    case 'humeur':
      return d.mood === null ? [] : [String(d.mood)];
  }
}

function catFor(key: DimKey, value: string): Cat {
  switch (key) {
    case 'meteo': {
      const o = optionFor(WEATHERS, value);
      return { key: value, label: o.label, image: o.image };
    }
    case 'moment': {
      const o = optionFor(TIMES_OF_DAY, value);
      return { key: value, label: o.label, image: o.image };
    }
    case 'lucidite':
      return { key: value, label: LUCIDITY_SHORT[+value] ?? value, image: `lucidite-b-${value}` };
    case 'clarte': {
      const c = CLARITY_LEVELS.find((x) => String(x.value) === value);
      return { key: value, label: c?.label ?? value, image: c?.image };
    }
    case 'atmo': {
      const a = ATMOSPHERE_LEVELS.find((x) => String(x.value) === value);
      return { key: value, label: a?.label ?? value, hex: ATMOSPHERE_COLORS[+value - 1] };
    }
    case 'couleurs':
      return { key: value, label: colorName(value), hex: value };
    case 'jour':
      return { key: value, label: WEEKDAYS_LONG[+value] ?? value };
    case 'longueur':
      return { key: value, label: LENGTH_BUCKETS[+value] ?? value };
    case 'humeur':
      return { key: value, label: MOOD_GRID[+value]?.label ?? value, image: MOOD_LEVEL_IMAGES[+value], hex: MOOD_COLORS[+value] };
    default:
      return { key: value, label: value };
  }
}

/** Ordre « naturel » des listes connues (sinon : par fréquence). */
function knownOrder(key: DimKey): string[] | null {
  switch (key) {
    case 'emotions':
      return EMOTIONS.map((e) => e.label);
    case 'meteo':
      return WEATHERS.map((w) => w.id);
    case 'moment':
      return TIMES_OF_DAY.map((t) => t.id);
    case 'lucidite':
    case 'humeur':
      return ['0', '1', '2', '3', '4', '5'];
    case 'clarte':
    case 'atmo':
      return ['1', '2', '3', '4', '5'];
    case 'jour':
      return ['0', '1', '2', '3', '4', '5', '6'];
    case 'longueur':
      return ['0', '1', '2', '3', '4'];
    case 'type':
      return DREAM_TYPES.map((t) => t.label);
    case 'genre':
      return GENRES;
    case 'ambiance':
      return AMBIANCES;
    default:
      return null;
  }
}

/** Les valeurs présentes dans la période (au plus `max`, les plus fréquentes), dans un ordre lisible. */
export function dimCategories(dreams: SDream[], key: DimKey, max = 8): Cat[] {
  const count = new Map<string, number>();
  for (const d of dreams) for (const v of dimValues(d, key)) count.set(v, (count.get(v) ?? 0) + 1);
  let keys = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b));
  if (keys.length > max) keys = keys.slice(0, max);
  const order = knownOrder(key);
  const fixedScale = key === 'lucidite' || key === 'clarte' || key === 'atmo' || key === 'jour' || key === 'longueur' || key === 'humeur';
  if (order && fixedScale) keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return keys.map((k) => catFor(key, k));
}

// ---------------------------------------------------------------------------------------------
// Croisement « moyenne » : une échelle (humeur, lucidité, mots, heure) par valeur d'une dimension
// ---------------------------------------------------------------------------------------------

export type ScaleKey = 'humeur' | 'lucidite' | 'mots';
export const SCALE_MAX: Record<ScaleKey, number> = { humeur: 5, lucidite: 5, mots: 4 };

export function scaleValue(d: SDream, s: ScaleKey): number | null {
  if (s === 'humeur') return d.mood;
  if (s === 'lucidite') return d.lucidity;
  return d.words > 0 ? Math.min(d.words, 600) / 150 : null;
}

export interface MeanRow {
  cat: Cat;
  n: number;
  avg: number;
  q1: number;
  q3: number;
  ids: string[];
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function crossMean(dreams: SDream[], dim: DimKey, scale: ScaleKey, max = 8): MeanRow[] {
  const withValue = dreams.filter((d) => scaleValue(d, scale) !== null);
  const cats = dimCategories(withValue, dim, max);
  return cats
    .map((cat) => {
      const ds = withValue.filter((d) => dimValues(d, dim).includes(cat.key));
      const vals = ds.map((d) => scaleValue(d, scale)!).sort((a, b) => a - b);
      const avg = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
      return { cat, n: vals.length, avg, q1: quantile(vals, 0.25), q3: quantile(vals, 0.75), ids: ds.map((d) => d.id) };
    })
    .filter((r) => r.n > 0);
}

// ---------------------------------------------------------------------------------------------
// Croisement catégorie × catégorie (bulles, rubans, tableau)
// ---------------------------------------------------------------------------------------------

export interface CrossMatrix {
  rows: Cat[];
  cols: Cat[];
  counts: number[][];
  /** Rapport à ce qu'on attendrait si les deux choses étaient indépendantes (1 = comme d'habitude). */
  lift: number[][];
  mood: (number | null)[][];
  luc: (number | null)[][];
  ids: string[][][];
  rowTotals: number[];
  colTotals: number[];
  total: number;
}

export function crossMatrix(dreams: SDream[], rowDim: DimKey, rows: Cat[], colDim: DimKey, maxCols = 8): CrossMatrix {
  const cols = dimCategories(dreams, colDim, maxCols);
  const counts = rows.map(() => cols.map(() => 0));
  const moodSum = rows.map(() => cols.map(() => [0, 0]));
  const lucSum = rows.map(() => cols.map(() => [0, 0]));
  const ids: string[][][] = rows.map(() => cols.map(() => []));
  for (const d of dreams) {
    const rv = dimValues(d, rowDim);
    const cv = dimValues(d, colDim);
    rows.forEach((r, i) => {
      if (!rv.includes(r.key)) return;
      cols.forEach((c, j) => {
        if (!cv.includes(c.key)) return;
        counts[i][j]++;
        ids[i][j].push(d.id);
        if (d.mood !== null) {
          moodSum[i][j][0] += d.mood;
          moodSum[i][j][1]++;
        }
        if (d.lucidity !== null) {
          lucSum[i][j][0] += d.lucidity;
          lucSum[i][j][1]++;
        }
      });
    });
  }
  const rowTotals = counts.map((r) => r.reduce((a, b) => a + b, 0));
  const colTotals = cols.map((_, j) => counts.reduce((a, r) => a + r[j], 0));
  const total = rowTotals.reduce((a, b) => a + b, 0);
  const lift = counts.map((r, i) => r.map((c, j) => (rowTotals[i] && colTotals[j] ? (c * total) / (rowTotals[i] * colTotals[j]) : 1)));
  const avg = (s: number[][][]) => s.map((r) => r.map(([sum, n]) => (n ? sum / n : null)));
  return { rows, cols, counts, lift, mood: avg(moodSum), luc: avg(lucSum), ids, rowTotals, colTotals, total };
}

/** La case la plus « surprenante » (au moins 2 rêves), pour la phrase résumé. */
export function strongestLink(m: CrossMatrix): { row: Cat; col: Cat; lift: number } | null {
  let best: { row: Cat; col: Cat; lift: number } | null = null;
  m.counts.forEach((r, i) =>
    r.forEach((c, j) => {
      if (c >= 2 && m.lift[i][j] > 1.2 && (!best || m.lift[i][j] > best.lift)) best = { row: m.rows[i], col: m.cols[j], lift: m.lift[i][j] };
    }),
  );
  return best;
}

// ---------------------------------------------------------------------------------------------
// Chiffres clés
// ---------------------------------------------------------------------------------------------

export interface Totals {
  n: number;
  full: number;
  quick: number;
  lucid: number;
  avgMood: number | null;
}

export function totals(dreams: SDream[]): Totals {
  const moods = dreams.filter((d) => d.mood !== null).map((d) => d.mood!);
  return {
    n: dreams.length,
    full: dreams.filter((d) => d.kind === 'full').length,
    quick: dreams.filter((d) => d.kind === 'quick').length,
    lucid: dreams.filter(isLucid).length,
    avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
  };
}

/** Jours d'affilée avec au moins un rêve, en remontant depuis aujourd'hui (ou hier si rien aujourd'hui). */
export function currentStreak(dreams: SDream[], today: string): number {
  const days = new Set(dreams.map((d) => d.date));
  let t = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(t)) {
    n++;
    t = addDays(t, -1);
  }
  return n;
}

export function bestStreak(dreams: SDream[], r: DateRange): number {
  const days = new Set(dreams.map((d) => d.date));
  let best = 0;
  let run = 0;
  for (const day of eachDay(r)) {
    if (days.has(day)) best = Math.max(best, ++run);
    else run = 0;
  }
  return best;
}

/** Courbe des chiffres clés : par jour (30 j), par semaine (6 mois) ou par mois. */
export function sparkSeries(dreams: SDream[], r: DateRange, kind: '30' | '6m' | '1a' | 'all', today: string): number[] {
  const end = r.end < today ? r.end : today;
  if (end < r.start) return [];
  if (kind === '30') return eachDay({ start: r.start, end }).map((day) => dreams.filter((d) => d.date === day).length);
  if (kind === '6m') {
    const out: number[] = [];
    for (const d of dreams) {
      if (d.date > end) continue;
      const w = Math.floor((dayMs(d.date) - dayMs(r.start)) / (7 * DAY_MS));
      out[w] = (out[w] ?? 0) + 1;
    }
    const weeks = Math.floor((dayMs(end) - dayMs(r.start)) / (7 * DAY_MS)) + 1;
    return Array.from({ length: weeks }, (_, i) => out[i] ?? 0);
  }
  return eachMonth({ start: r.start, end }).map(({ y, m }) => dreams.filter((d) => inRange(d.date, { start: monthStart(y, m), end: monthEnd(y, m) })).length);
}

// ---------------------------------------------------------------------------------------------
// Par jour, par mois
// ---------------------------------------------------------------------------------------------

export interface DayInfo {
  date: string;
  n: number;
  full: number;
  quick: number;
  /** Humeur moyenne arrondie (0-5) ou null. */
  mood: number | null;
  /** Lucidité la plus haute (0-5) ou null. */
  lucidity: number | null;
  ids: string[];
}

export function byDay(dreams: SDream[]): Map<string, DayInfo> {
  const map = new Map<string, DayInfo>();
  const moodAcc = new Map<string, number[]>();
  for (const d of dreams) {
    let info = map.get(d.date);
    if (!info) {
      info = { date: d.date, n: 0, full: 0, quick: 0, mood: null, lucidity: null, ids: [] };
      map.set(d.date, info);
      moodAcc.set(d.date, []);
    }
    info.n++;
    if (d.kind === 'quick') info.quick++;
    else info.full++;
    info.ids.push(d.id);
    if (d.mood !== null) moodAcc.get(d.date)!.push(d.mood);
    if (d.lucidity !== null) info.lucidity = Math.max(info.lucidity ?? 0, d.lucidity);
  }
  for (const [day, info] of map) {
    const m = moodAcc.get(day)!;
    if (m.length) info.mood = Math.round(m.reduce((a, b) => a + b, 0) / m.length);
  }
  return map;
}

export interface MonthInfo extends Totals {
  y: number;
  m: number;
  /** Lucidité la plus haute du mois (0-5), null sans valeur. */
  maxLucidity: number | null;
  future: boolean;
  ids: string[];
}

export function byMonth(dreams: SDream[], r: DateRange, today: string): MonthInfo[] {
  return eachMonth(r).map(({ y, m }) => {
    const ds = dreams.filter((d) => inRange(d.date, { start: monthStart(y, m), end: monthEnd(y, m) }));
    const lucs = ds.filter((d) => d.lucidity !== null).map((d) => d.lucidity!);
    return { y, m, ...totals(ds), maxLucidity: lucs.length ? Math.max(...lucs) : null, future: monthStart(y, m) > today, ids: ds.map((d) => d.id) };
  });
}

/** Trimestres de la période (pour l'escalier de « Tout »). */
export function byQuarter(dreams: SDream[], r: DateRange, today: string): { label: string; maxLucidity: number | null; ids: string[]; future: boolean }[] {
  const out: { label: string; maxLucidity: number | null; ids: string[]; future: boolean }[] = [];
  const a = ymd(r.start);
  const b = ymd(r.end);
  for (let y = a.y; y <= b.y; y++) {
    for (let q = 0; q < 4; q++) {
      const start = monthStart(y, q * 3);
      const end = monthEnd(y, q * 3 + 2);
      if (end < r.start || start > r.end) continue;
      const ds = dreams.filter((d) => inRange(d.date, { start, end }));
      const lucs = ds.filter((d) => d.lucidity !== null).map((d) => d.lucidity!);
      out.push({ label: `T${q + 1} ${String(y).slice(2)}`, maxLucidity: lucs.length ? Math.max(...lucs) : null, ids: ds.map((d) => d.id), future: start > today });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Humeur
// ---------------------------------------------------------------------------------------------

export function moodLevels(dreams: SDream[]): { level: number; n: number; ids: string[] }[] {
  return [0, 1, 2, 3, 4, 5].map((level) => {
    const ds = dreams.filter((d) => d.mood === level);
    return { level, n: ds.length, ids: ds.map((d) => d.id) };
  });
}

/** Les visages (emoji d'humeur) les plus choisis. */
export function topFaces(dreams: SDream[], max = 5): { image: string; label: string; n: number; ids: string[] }[] {
  const map = new Map<string, { image: string; label: string; n: number; ids: string[] }>();
  for (const d of dreams) {
    if (d.mood === null && !d.moodEmoji) continue;
    const image = moodImageFor(d.moodEmoji, d.mood);
    if (!image) continue;
    const label = faceLabel(image);
    const e = map.get(image) ?? { image, label, n: 0, ids: [] };
    e.n++;
    e.ids.push(d.id);
    map.set(image, e);
  }
  return [...map.values()].sort((a, b) => b.n - a.n).slice(0, max);
}

const FACE_LABELS: Record<string, string> = {
  'humeur-colere': 'Colère',
  'humeur-degout': 'Dégoût',
  'humeur-pleurs': 'Pleurs',
  'humeur-peur': 'Peur',
  'humeur-soupir': 'Soupir',
  'humeur-tristesse': 'Tristesse',
  'humeur-ennui': 'Ennui',
  'humeur-agacement': 'Agacement',
  'humeur-gene': 'Gêne',
  'humeur-ironie': 'Ironie',
  'humeur-gloussement': 'Gloussement',
  'humeur-sourire': 'Sourire',
  'humeur-tendresse': 'Tendresse',
  'humeur-amour': 'Amour',
  'humeur-cool': 'Cool',
  'humeur-emerveille': 'Émerveillé',
  'humeur-joie': 'Joie',
  'humeur-fou-rire': 'Fou rire',
};
export function faceLabel(image: string): string {
  return FACE_LABELS[image] ?? image;
}

/** Humeur moyenne par semaine de chaque année (mandala des années). */
export function weeklyMood(dreams: SDream[], years: number[], first: string, today: string): { year: number; weeks: (number | null | 'none')[] }[] {
  return years.map((year) => {
    const weeks: (number | null | 'none')[] = [];
    for (let w = 0; w < 52; w++) {
      const start = msDay(Date.UTC(year, 0, 1) + w * 7 * DAY_MS);
      const end = addDays(start, 6);
      if (end < first || start > today) {
        weeks.push('none');
        continue;
      }
      const ms = dreams.filter((d) => d.mood !== null && d.date >= start && d.date <= end).map((d) => d.mood!);
      weeks.push(ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null);
    }
    return { year, weeks };
  });
}

// ---------------------------------------------------------------------------------------------
// Lucidité
// ---------------------------------------------------------------------------------------------

export interface LevelMatrix {
  rows: Cat[];
  /** counts[ligne][niveau de lucidité 0-5] */
  counts: number[][];
  mood: (number | null)[][];
  ids: string[][][];
}

/** Lucidité (colonnes 0-5) × clarté (lignes « très net » → « très flou ») ou × jour de la semaine. */
export function lucidityMatrix(dreams: SDream[], rowDim: 'clarte' | 'jour'): LevelMatrix {
  const rows: Cat[] = rowDim === 'clarte' ? [5, 4, 3, 2, 1].map((v) => catFor('clarte', String(v))) : [0, 1, 2, 3, 4, 5, 6].map((v) => catFor('jour', String(v)));
  const counts = rows.map(() => [0, 0, 0, 0, 0, 0]);
  const moodAcc = rows.map(() => [0, 1, 2, 3, 4, 5].map(() => [0, 0]));
  const ids: string[][][] = rows.map(() => [0, 1, 2, 3, 4, 5].map(() => []));
  for (const d of dreams) {
    if (d.lucidity === null) continue;
    const rv = dimValues(d, rowDim)[0];
    const i = rows.findIndex((r) => r.key === rv);
    if (i < 0) continue;
    counts[i][d.lucidity]++;
    ids[i][d.lucidity].push(d.id);
    if (d.mood !== null) {
      moodAcc[i][d.lucidity][0] += d.mood;
      moodAcc[i][d.lucidity][1]++;
    }
  }
  return { rows, counts, mood: moodAcc.map((r) => r.map(([s, n]) => (n ? s / n : null))), ids };
}

// ---------------------------------------------------------------------------------------------
// Émotions
// ---------------------------------------------------------------------------------------------

export function emotionCounts(dreams: SDream[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of dreams) for (const e of d.emotions) map.set(e, (map.get(e) ?? 0) + 1);
  return map;
}

export interface EmotionAxis {
  label: string;
  n: number;
  share: number;
  prevShare: number;
  ids: string[];
}

/** Les 10 émotions les plus notées de la période, avec leur part (%) maintenant et sur la période de comparaison. */
export function emotionRadar(cur: SDream[], prev: SDream[], max = 10): EmotionAxis[] {
  const c = emotionCounts(cur);
  const p = emotionCounts(prev);
  const ct = [...c.values()].reduce((a, b) => a + b, 0) || 1;
  const pt = [...p.values()].reduce((a, b) => a + b, 0) || 1;
  const top = [...c.keys()].sort((a, b) => c.get(b)! - c.get(a)! || a.localeCompare(b)).slice(0, max);
  const order = EMOTIONS.map((e) => e.label);
  top.sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)));
  return top.map((label) => ({
    label,
    n: c.get(label)!,
    share: c.get(label)! / ct,
    prevShare: (p.get(label) ?? 0) / pt,
    ids: cur.filter((d) => d.emotions.includes(label)).map((d) => d.id),
  }));
}

/** Les 10 émotions de la période, comme lignes d'un croisement. */
export function topEmotionCats(dreams: SDream[], max = 10): Cat[] {
  return dimCategories(dreams, 'emotions', max);
}

// ---------------------------------------------------------------------------------------------
// Couleurs, étiquettes, types, genres
// ---------------------------------------------------------------------------------------------

export function colorStats(dreams: SDream[]): { hex: string; name: string; n: number; avgMood: number | null; ids: string[] }[] {
  const map = new Map<string, { n: number; moods: number[]; ids: string[] }>();
  for (const d of dreams)
    for (const c of d.colors) {
      const e = map.get(c) ?? { n: 0, moods: [], ids: [] };
      e.n++;
      e.ids.push(d.id);
      if (d.mood !== null) e.moods.push(d.mood);
      map.set(c, e);
    }
  return [...map.entries()]
    .map(([hex, e]) => ({ hex, name: colorName(hex), n: e.n, avgMood: e.moods.length ? e.moods.reduce((a, b) => a + b, 0) / e.moods.length : null, ids: e.ids }))
    .sort((a, b) => b.n - a.n);
}

export function countList(dreams: SDream[], pick: (d: SDream) => string[], max = 99): { label: string; n: number; ids: string[] }[] {
  const map = new Map<string, string[]>();
  for (const d of dreams) for (const v of pick(d)) map.set(v, [...(map.get(v) ?? []), d.id]);
  return [...map.entries()]
    .map(([label, ids]) => ({ label, n: ids.length, ids }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
    .slice(0, max);
}

export interface Constellation {
  stars: { label: string; n: number; avgLucidity: number | null; x: number; y: number; ids: string[] }[];
  links: { a: number; b: number; n: number }[];
}

/** Étiquettes × lucidité : chaque étiquette est une étoile (taille = lucidité moyenne), reliée à celles des mêmes rêves. */
export function tagConstellation(dreams: SDream[], max = 12): Constellation {
  const top = countList(dreams, (d) => d.tags, max);
  const n = top.length;
  const stars = top.map((t, i) => {
    const ds = dreams.filter((d) => d.tags.includes(t.label));
    const lucs = ds.filter((d) => d.lucidity !== null).map((d) => d.lucidity!);
    // La plus fréquente au centre, puis un anneau de 5, puis le reste sur un anneau extérieur.
    const ring = i === 0 ? 0 : i <= 5 ? 1 : 2;
    const inRing = ring === 1 ? Math.min(5, n - 1) : Math.max(1, n - 6);
    const k = ring === 1 ? i - 1 : i - 6;
    const a = ring === 0 ? 0 : (k / inRing) * 2 * Math.PI + (ring === 2 ? Math.PI / inRing : 0) - Math.PI / 2;
    const r = ring === 0 ? 0 : ring === 1 ? 22 : 40;
    return { label: t.label, n: t.n, avgLucidity: lucs.length ? lucs.reduce((p, q) => p + q, 0) / lucs.length : null, x: 50 + r * Math.cos(a), y: 48 + r * Math.sin(a) * 0.95, ids: t.ids };
  });
  const links: { a: number; b: number; n: number }[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const c = dreams.filter((d) => d.tags.includes(stars[i].label) && d.tags.includes(stars[j].label)).length;
      if (c > 0) links.push({ a: i, b: j, n: c });
    }
  return { stars, links };
}

export function monthlySeries(dreams: SDream[], r: DateRange, pick: (d: SDream) => boolean): number[] {
  const months = eachMonth(r).slice(-12);
  return months.map(({ y, m }) => dreams.filter((d) => pick(d) && inRange(d.date, { start: monthStart(y, m), end: monthEnd(y, m) })).length);
}

// ---------------------------------------------------------------------------------------------
// Lieux et personnes, récits, médias, rythme
// ---------------------------------------------------------------------------------------------

export function placesPeople(dreams: SDream[], places: Place[], people: Person[], r: DateRange) {
  const placeCount = new Map<string, number>();
  const personCount = new Map<string, number>();
  for (const d of dreams) {
    for (const id of new Set(d.placeIds)) placeCount.set(id, (placeCount.get(id) ?? 0) + 1);
    for (const id of new Set(d.peopleIds)) personCount.set(id, (personCount.get(id) ?? 0) + 1);
  }
  const usedPlaces = places.filter((p) => !p.deleted && placeCount.has(p.id));
  const usedPeople = people.filter((p) => !p.deleted && personCount.has(p.id));
  return {
    places: usedPlaces.length,
    real: usedPlaces.filter((p) => p.kind !== 'vehicle' && p.real).length,
    imaginary: usedPlaces.filter((p) => p.kind !== 'vehicle' && !p.real).length,
    vehicles: usedPlaces.filter((p) => p.kind === 'vehicle').length,
    topPlaces: usedPlaces.map((p) => ({ id: p.id, label: p.name, n: placeCount.get(p.id)! })).sort((a, b) => b.n - a.n).slice(0, 3),
    newPlaces: places.filter((p) => !p.deleted && inRange(p.createdAt.slice(0, 10), r)).length,
    people: usedPeople.length,
    peopleReal: usedPeople.filter((p) => p.real).length,
    peopleImaginary: usedPeople.filter((p) => !p.real).length,
    topPeople: usedPeople.map((p) => ({ id: p.id, label: p.name, n: personCount.get(p.id)! })).sort((a, b) => b.n - a.n).slice(0, 3),
    noPerson: dreams.filter((d) => d.peopleIds.length === 0).length,
    noPlace: dreams.filter((d) => d.placeIds.length === 0).length,
  };
}

export function storyStats(dreams: SDream[]) {
  const written = dreams.filter((d) => d.words > 0);
  const buckets = LENGTH_BUCKETS.map((label, i) => {
    const ds = written.filter((d) => lengthBucket(d.words) === i);
    return { label, n: ds.length, ids: ds.map((d) => d.id) };
  });
  const sorted = written.map((d) => d.words).sort((a, b) => a - b);
  const longest = written.reduce<SDream | null>((a, d) => (!a || d.words > a.words ? d : a), null);
  const completed = dreams.filter((d) => d.completedAt);
  const delays = completed.map((d) => (Date.parse(d.completedAt!) - Date.parse(d.createdAt)) / DAY_MS).filter((x) => Number.isFinite(x) && x >= 0);
  return {
    buckets,
    median: sorted.length ? Math.round(quantile(sorted, 0.5)) : 0,
    longest: longest ? { id: longest.id, title: longest.title, words: longest.words } : null,
    /** Notes rapides de la période (encore rapides + déjà complétées). */
    quickTotal: dreams.filter((d) => d.kind === 'quick' || d.completedAt).length,
    completed: completed.length,
    completedIds: completed.map((d) => d.id),
    avgDelayDays: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null,
  };
}

export function mediaStats(dreams: SDream[]) {
  let voice = 0;
  let voiceMs = 0;
  let images = 0;
  let other = 0;
  for (const d of dreams)
    for (const m of d.media) {
      if (m.type === 'audio') {
        voice++;
        voiceMs += m.durationMs ?? 0;
      } else if (m.type === 'image') images++;
      else other++;
    }
  const withMedia = dreams.filter((d) => d.media.length > 0);
  return { voice, voiceMs, images, other, withMediaPct: dreams.length ? Math.round((withMedia.length / dreams.length) * 100) : 0, withMediaIds: withMedia.map((d) => d.id) };
}

/** Date locale (AAAA-MM-JJ), heure décimale et jour de la semaine de l'écriture d'un rêve. */
export function writtenAt(iso: string): { date: string; hour: number; weekday: number } | null {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  return { date, hour: t.getHours() + t.getMinutes() / 60, weekday: (t.getDay() + 6) % 7 };
}

export function rhythmStats(dreams: SDream[]) {
  const hours: { hour: number; quick: boolean; id: string }[] = [];
  const grid = [0, 1, 2, 3, 4, 5, 6].map(() => Array.from({ length: 24 }, () => 0));
  let same = 0;
  let next = 0;
  let later = 0;
  for (const d of dreams) {
    const w = writtenAt(d.createdAt);
    if (!w) continue;
    hours.push({ hour: w.hour, quick: d.kind === 'quick', id: d.id });
    grid[w.weekday][Math.floor(w.hour)]++;
    const gap = Math.round((dayMs(w.date) - dayMs(d.date)) / DAY_MS);
    if (gap <= 0) same++;
    else if (gap === 1) next++;
    else later++;
  }
  const total = same + next + later || 1;
  const weekdays = [0, 1, 2, 3, 4, 5, 6].map((i) => dreams.filter((d) => weekday(d.date) === i).length);
  return { hours, grid, weekdays, same: Math.round((same / total) * 100), next: Math.round((next / total) * 100), later: Math.round((later / total) * 100), counted: same + next + later };
}

export { LUCIDITY_LABELS };
