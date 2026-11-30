/**
 * Calculs des statistiques « Lieux », vue « Tout » (sans interface), d'après la maquette validée par la personne
 * (canevas « Statistiques », page « Lieux · page validée (« Tout ») — DA de Sommeil », composant Lieux.dc.html).
 * L'affichage est dans src/ui/stats/PlaceModules.tsx. Les cases non remplies (humeur, énergie…) sont ignorées.
 */
import type { Place } from '../data/types';
import { optionFor, TIMES_OF_DAY, WEATHERS } from '../ui/theme';
import type { XNight } from './crossStats';
import type { Cat, CrossMatrix, SDream } from './dreamStats';
import { addDays, dayMs, eachMonth, monthEnd, monthStart, MONTHS_SHORT, type DateRange, type PeriodKind } from './periods';

export type PlaceKind = 'real' | 'imag' | 'veh';

/** Un rêve prêt pour les calculs des lieux (avec ce qu'on sait de sa nuit). */
export interface PDream {
  id: string;
  title: string;
  date: string;
  /** Jour du rêve en millisecondes (minuit UTC). */
  t: number;
  mood: number | null;
  lucid: number | null;
  clarity: number | null;
  emos: string[];
  genres: string[];
  types: string[];
  weather: string[];
  moments: string[];
  tags: string[];
  colors: string[];
  places: string[];
  people: string[];
  /** Nuit liée (sinon : rien de ce qui suit). */
  night: boolean;
  /** Nuit liée : humeur et énergie au réveil, qualité, facteurs de la veille, où tu as dormi. */
  wakeMood: number | null;
  energy: number | null;
  quality: number | null;
  /** Minutes de sommeil de la nuit liée. */
  sleepMin: number | null;
  /** Réveils dans la nuit liée (absent = pas de nuit liée). */
  wakes?: number | null;
  factors: string[];
  sleepPlaces: string[];
}

export interface PPlace {
  id: string;
  name: string;
  kind: PlaceKind;
  lat?: number;
  lon?: number;
  /** Jours de ses rêves (toutes périodes), triés. */
  dates: number[];
  first: number | null;
  last: number | null;
  /** Distance (km) et direction (degrés, 0 = nord) depuis « chez toi » (vrais lieux seulement). */
  km?: number;
  bearing?: number;
}

/** Une entrée par lieu rêvé sur la période. */
export interface PStat {
  e: PPlace;
  ds: PDream[];
  n: number;
}

export const kindOfPlace = (p: Pick<Place, 'kind' | 'real'>): PlaceKind => (p.kind === 'vehicle' ? 'veh' : p.real ? 'real' : 'imag');

export function prepPlaceDreams(dreams: SDream[], nights: XNight[]): PDream[] {
  const night = new Map<string, XNight>();
  for (const x of nights) for (const d of x.dreams) night.set(d.id, x);
  return dreams.map((d) => {
    const x = night.get(d.id);
    return {
      id: d.id,
      title: d.title,
      date: d.date,
      t: dayMs(d.date),
      mood: d.mood,
      lucid: d.lucidity,
      clarity: d.clarity,
      emos: d.emotions,
      genres: d.genres,
      types: d.types,
      weather: d.weather.map((w) => optionFor(WEATHERS, w).label),
      moments: d.moments.map((m) => optionFor(TIMES_OF_DAY, m).label),
      tags: d.tags,
      colors: d.colors,
      places: [...new Set(d.placeIds)],
      people: [...new Set(d.peopleIds)],
      night: !!x,
      wakeMood: x?.s.mood ?? null,
      energy: x?.s.energy ?? null,
      quality: x?.s.quality ?? null,
      sleepMin: x?.s.sleep ?? null,
      wakes: x ? x.s.wakes : null,
      factors: x?.s.factors ?? [],
      sleepPlaces: x?.s.places ?? [],
    };
  });
}

const rad = (x: number) => (x * Math.PI) / 180;
export function distBearing(from: { lat: number; lon: number }, to: { lat: number; lon: number }): { km: number; bearing: number } {
  const dLat = rad(to.lat - from.lat);
  const dLon = rad(to.lon - from.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLon / 2) ** 2;
  const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dLon) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(dLon);
  return { km, bearing: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

/**
 * « Chez toi » : le vrai lieu marqué « Chez moi » dans sa fiche (v13, `role`), sinon `chosen` (choisi dans la cible de
 * « Tout »), sinon le plus rêvé. Les « chez toi » proposés : chez moi + anciens chez moi s'il y en a, sinon tous les
 * vrais lieux.
 */
export function homeOf(raw: Place[], places: Map<string, PPlace>, chosen?: string | null): { home: PPlace | null; options: PPlace[] } {
  const cands = homeCandidates(places);
  const role = new Map(raw.filter((p) => !p.deleted).map((p) => [p.id, p.role]));
  const marked = cands.filter((e) => role.get(e.id) === 'home' || role.get(e.id) === 'old').sort((a, b) => Number(role.get(b.id) === 'home') - Number(role.get(a.id) === 'home'));
  const options = marked.length ? marked : cands;
  const home = options.find((e) => e.id === chosen) ?? options[0] ?? null;
  return { home, options };
}

/** Lieux prêts pour les calculs ; distances des vrais lieux depuis `homeId` (un vrai lieu choisi comme « chez toi »). */
export function prepPlaces(places: Place[], all: PDream[], homeId?: string | null): Map<string, PPlace> {
  const out = new Map<string, PPlace>();
  for (const p of places) {
    if (p.deleted) continue;
    out.set(p.id, { id: p.id, name: p.name || 'Sans nom', kind: kindOfPlace(p), lat: p.lat, lon: p.lon, dates: [], first: null, last: null });
  }
  for (const d of all) for (const id of d.places) out.get(id)?.dates.push(d.t);
  for (const e of out.values()) {
    e.dates.sort((a, b) => a - b);
    e.first = e.dates[0] ?? null;
    e.last = e.dates[e.dates.length - 1] ?? null;
  }
  const home = homeId ? out.get(homeId) : undefined;
  if (home && home.lat !== undefined && home.lon !== undefined)
    for (const e of out.values()) {
      if (e.kind !== 'real' || e.lat === undefined || e.lon === undefined) continue;
      const db = distBearing({ lat: home.lat, lon: home.lon }, { lat: e.lat, lon: e.lon });
      e.km = db.km;
      e.bearing = db.bearing;
    }
  return out;
}

/** Les « chez toi » possibles : les vrais lieux avec une position, du plus rêvé au moins rêvé. */
export const homeCandidates = (places: Map<string, PPlace>) =>
  [...places.values()].filter((e) => e.kind === 'real' && e.lat !== undefined && e.lon !== undefined).sort((a, b) => b.dates.length - a.dates.length || a.name.localeCompare(b.name));

/** Du plus rêvé au moins rêvé sur la période ; à égalité, le dernier rêvé d'abord (comme la liste). */
export function placeStats(cur: PDream[], places: Map<string, PPlace>): PStat[] {
  const g = new Map<string, PDream[]>();
  for (const d of cur) for (const id of d.places) if (places.has(id)) g.set(id, [...(g.get(id) ?? []), d]);
  return [...g.entries()].map(([id, ds]) => ({ e: places.get(id)!, ds, n: ds.length })).sort((a, b) => b.n - a.n || (b.e.last ?? 0) - (a.e.last ?? 0) || a.e.name.localeCompare(b.e.name));
}

/** Moins de 3 rêves : grisé, et pas dans les phrases. */
export const few = (n: number) => n < 3;

export const avgOf = (vals: (number | null | undefined)[]): number | null => {
  const v = vals.filter((x): x is number => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export const isNewIn = (e: PPlace, r: DateRange) => e.first !== null && e.first >= dayMs(r.start) && e.first <= dayMs(r.end);

/** Découpage de la période : semaines (30 jours), trimestres (Tout), sinon mois ; jamais dans le futur. */
export function bucketsOf(kind: PeriodKind, r: DateRange, today: string): { lab: string; start: string; end: string }[] {
  const end = r.end < today ? r.end : today;
  if (kind === '30') {
    const out: { lab: string; start: string; end: string }[] = [];
    for (let d = r.start; d <= end; d = addDays(d, 7)) out.push({ lab: `${Number(d.slice(8))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`, start: d, end: addDays(d, 6) < r.end ? addDays(d, 6) : r.end });
    return out;
  }
  if (kind === 'all') {
    const out: { lab: string; start: string; end: string }[] = [];
    for (let y = Number(r.start.slice(0, 4)); y <= Number(end.slice(0, 4)); y++)
      for (let q = 0; q < 4; q++) {
        const a = monthStart(y, q * 3);
        const b = monthEnd(y, q * 3 + 2);
        if (b < r.start || a > end) continue;
        out.push({ lab: `T${q + 1} ${String(y).slice(2)}`, start: a < r.start ? r.start : a, end: b });
      }
    return out;
  }
  return eachMonth({ start: r.start, end }).map(({ y, m }) => ({ lab: MONTHS_SHORT[m], start: monthStart(y, m), end: monthEnd(y, m) }));
}

// ---------------------------------------------------------------------------------------------
// Les modules
// ---------------------------------------------------------------------------------------------

export interface PlaceKpis {
  visited: number;
  prevVisited: number | null;
  news: number;
  prevNews: number | null;
  withAny: number;
  prevWithAny: number | null;
  imagShare: number;
  prevImagShare: number | null;
  top: PStat | null;
  far: PPlace | null;
}

export function placeKpis(cur: PDream[], prev: PDream[] | null, places: Map<string, PPlace>, r: DateRange, pr: DateRange | null): PlaceKpis {
  const ids = (ds: PDream[]) => [...new Set(ds.flatMap((d) => d.places.filter((id) => places.has(id))))];
  const withAny = (ds: PDream[]) => (ds.length ? ds.filter((d) => d.places.some((id) => places.has(id))).length / ds.length : 0);
  const imag = (ds: PDream[]) => {
    const l = ids(ds);
    return l.length ? l.filter((id) => places.get(id)!.kind !== 'real').length / l.length : 0;
  };
  const st = placeStats(cur, places);
  const far = st.map((x) => x.e).filter((e) => e.km !== undefined).sort((a, b) => b.km! - a.km!)[0];
  return {
    visited: ids(cur).length,
    prevVisited: prev ? ids(prev).length : null,
    news: [...places.values()].filter((e) => isNewIn(e, r)).length,
    prevNews: pr ? [...places.values()].filter((e) => isNewIn(e, pr)).length : null,
    withAny: withAny(cur),
    prevWithAny: prev ? withAny(prev) : null,
    imagShare: imag(cur),
    prevImagShare: prev ? imag(prev) : null,
    top: st[0] ?? null,
    far: far ?? null,
  };
}

/** Nouveaux lieux de la période dans l'ordre de leur premier rêve ; au-delà de 12, une étape par semaine / mois / trimestre. */
export function questStops(places: Map<string, PPlace>, kind: PeriodKind, r: DateRange, today: string) {
  const news = [...places.values()].filter((e) => isNewIn(e, r)).sort((a, b) => a.first! - b.first!);
  if (news.length <= 12) return { news, grouped: false, stops: news.map((e) => ({ es: [e], lab: '' })) };
  const stops = bucketsOf(kind, r, today)
    .map((b) => ({ es: news.filter((e) => e.first! >= dayMs(b.start) && e.first! <= dayMs(b.end)), lab: b.lab }))
    .filter((x) => x.es.length);
  return { news, grouped: true, stops };
}

/** Paires de lieux (ou de personnes : `idsOf`) notés dans les mêmes rêves (parmi les 12 plus rêvés). */
export function placeLinks(st: PStat[], cur: PDream[], max = 12, idsOf: (d: PDream) => string[] = (d) => d.places) {
  const L = st.slice(0, max);
  const links: { i: number; j: number; n: number; ids: string[] }[] = [];
  for (let i = 0; i < L.length; i++)
    for (let j = i + 1; j < L.length; j++) {
      const ds = cur.filter((d) => idsOf(d).includes(L[i].e.id) && idsOf(d).includes(L[j].e.id));
      if (ds.length) links.push({ i, j, n: ds.length, ids: ds.map((d) => d.id) });
    }
  return { L, links };
}

/** Humeur moyenne des lieux d'au moins 3 rêves avec une humeur, de la plus douce à la plus dure. */
export function moodPodium(st: PStat[]): { x: PStat; mu: number }[] {
  return st
    .map((x) => ({ x, mu: avgOf(x.ds.map((d) => d.mood)), k: x.ds.filter((d) => d.mood !== null).length }))
    .filter((y) => y.mu !== null && !few(y.k))
    .map((y) => ({ x: y.x, mu: y.mu! }))
    .sort((a, b) => b.mu - a.mu);
}

/** Lucidité et clarté moyennes des 14 lieux les plus rêvés, et l'habitude (toute la période). */
export function lucClarity(st: PStat[], cur: PDream[], max = 14) {
  const L = st
    .slice(0, max)
    .map((x) => ({ x, lu: avgOf(x.ds.map((d) => d.lucid)), cl: avgOf(x.ds.map((d) => d.clarity)) }))
    .filter((y): y is { x: PStat; lu: number; cl: number } => y.lu !== null && y.cl !== null);
  return { L, gl: avgOf(cur.map((d) => d.lucid)) ?? 0, gc: avgOf(cur.map((d) => d.clarity)) ?? 3 };
}

/** Humeur et énergie au réveil après les rêves des 9 lieux les plus rêvés (nuits liées seulement). */
export function wakeRows(st: PStat[], cur: PDream[], max = 9) {
  const rows = st
    .slice(0, max)
    .map((x) => ({ x, wm: avgOf(x.ds.map((d) => d.wakeMood)), en: avgOf(x.ds.map((d) => d.energy)) }))
    .filter((y) => y.wm !== null || y.en !== null);
  return { rows, gw: avgOf(cur.map((d) => d.wakeMood)), ge: avgOf(cur.map((d) => d.energy)) };
}

/** Les 6 émotions les plus notées de la période, et leur part dans les rêves des 6 lieux les plus rêvés. */
export function flowers(st: PStat[], cur: PDream[]) {
  const c = new Map<string, number>();
  cur.forEach((d) => d.emos.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1)));
  const emos = [...c.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map((x) => x[0]);
  const L = st.slice(0, 6).map((x) => ({ x, shares: emos.map((k) => x.ds.filter((d) => d.emos.includes(k)).length / x.n) }));
  return { emos, L };
}

/** Les couleurs des rêves des 9 lieux les plus rêvés (6 au plus, de la plus fréquente). */
export function swatches(st: PStat[], max = 9) {
  return st
    .slice(0, max)
    .map((x) => {
      const c = new Map<string, number>();
      x.ds.forEach((d) => d.colors.forEach((h) => c.set(h, (c.get(h) ?? 0) + 1)));
      return { x, cols: [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6) };
    })
    .filter((y) => y.cols.length);
}

export type CatKey = 'genre' | 'type' | 'meteo' | 'moment' | 'tags';
export const CAT_GET: Record<CatKey, (d: PDream) => string[]> = {
  genre: (d) => d.genres,
  type: (d) => d.types,
  meteo: (d) => d.weather,
  moment: (d) => d.moments,
  tags: (d) => d.tags,
};

/**
 * Lieux × genre / type / météo / moment / étiquettes, au format des croisements de l'onglet Rêves (BubbleMatrix) :
 * les 8 lieux les plus rêvés × les 6 valeurs les plus notées.
 */
export function placeCross(st: PStat[], cur: PDream[], get: (d: PDream) => string[], hexOf: (e: PPlace) => string): { m: CrossMatrix; best: { place: string; cat: string; r: number } | null } {
  const L = st.slice(0, 8);
  const cnt = new Map<string, number>();
  cur.forEach((d) => get(d).forEach((x) => cnt.set(x, (cnt.get(x) ?? 0) + 1)));
  const cols: Cat[] = [...cnt.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([k]) => ({ key: k, label: k }));
  const rows: Cat[] = L.map((x) => ({ key: x.e.id, label: x.e.name, hex: hexOf(x.e) }));
  const total = cur.length;
  const ids = L.map((x) => cols.map((c) => x.ds.filter((d) => get(d).includes(c.key)).map((d) => d.id)));
  const byId = new Map(cur.map((d) => [d.id, d]));
  const counts = ids.map((r) => r.map((c) => c.length));
  const lift = L.map((x, i) => cols.map((c, j) => {
    const exp = ((cnt.get(c.key) ?? 0) / (total || 1)) * x.n;
    return exp ? counts[i][j] / exp : 0;
  }));
  const meanOf = (list: string[], f: (d: PDream) => number | null) => avgOf(list.map((id) => f(byId.get(id)!)));
  let best: { place: string; cat: string; r: number } | null = null;
  L.forEach((x, i) => {
    if (few(x.n)) return;
    cols.forEach((c, j) => {
      if (counts[i][j] >= 2 && (!best || lift[i][j] > best.r)) best = { place: x.e.name, cat: c.label, r: lift[i][j] };
    });
  });
  return {
    m: {
      rows,
      cols,
      counts,
      lift,
      mood: ids.map((r) => r.map((c) => meanOf(c, (d) => d.mood))),
      luc: ids.map((r) => r.map((c) => meanOf(c, (d) => d.lucid))),
      ids,
      rowTotals: L.map((x) => x.n),
      colTotals: cols.map((c) => cnt.get(c.key) ?? 0),
      total,
    },
    best,
  };
}


// ---------------------------------------------------------------------------------------------
// La fiche d'un lieu (maquette « Fiche d'un lieu » validée par la personne)
// ---------------------------------------------------------------------------------------------

export const DAY = 86400000;

/** Rêves de ce lieu. */
export const dreamsAt = (ds: PDream[], id: string) => ds.filter((d) => d.places.includes(id));

/** Écarts (en jours) entre deux rêves de suite dans ce lieu, toutes périodes. */
export function gapsOf(dates: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < dates.length; i++) out.push(Math.round((dates[i] - dates[i - 1]) / DAY));
  return out;
}

export interface SheetKpis {
  n: number;
  prevN: number | null;
  share: number | null;
  total: number;
  /** Rang parmi les lieux rêvés de la période (1 = le plus rêvé), null s'il n'y est pas. */
  rank: number | null;
  ranked: number;
  first: number | null;
  last: number | null;
  /** Écart moyen et plus long silence (jours) ; null si rêvé une seule fois. */
  meanGap: number | null;
  maxGap: number | null;
}

/** `st` = le classement de la période (lieux : `placeStats`, personnes : `personStats`) ; `idsOf` = lieux ou personnes. */
export function sheetKpis(e: PPlace, cur: PDream[], prev: PDream[] | null, st: PStat[], idsOf: (d: PDream) => string[] = (d) => d.places): SheetKpis {
  const at = (ds: PDream[]) => ds.filter((d) => idsOf(d).includes(e.id)).length;
  const n = at(cur);
  const i = st.findIndex((x) => x.e.id === e.id);
  const g = gapsOf(e.dates);
  return {
    n,
    prevN: prev ? at(prev) : null,
    share: cur.length ? n / cur.length : null,
    total: cur.length,
    rank: i >= 0 ? i + 1 : null,
    ranked: st.length,
    first: e.first,
    last: e.last,
    meanGap: g.length ? Math.max(1, Math.round(avgOf(g)!)) : null,
    maxGap: g.length ? Math.max(...g) : null,
  };
}

/** Les mesures de l'empreinte (« Son climat ») : de 0 (bas) à 1 (haut). */
export type MeasKey = 'mood' | 'lucid' | 'clarity' | 'wakeMood' | 'energy' | 'quality';
export const MEAS_KEYS: MeasKey[] = ['mood', 'lucid', 'clarity', 'wakeMood', 'energy', 'quality'];
export const MEAS: Record<MeasKey, { get: (d: PDream) => number | null; lo: number; hi: number }> = {
  mood: { get: (d) => d.mood, lo: 0, hi: 5 },
  // La lucidité est rare : 2,5 en moyenne remplit déjà l'axe.
  lucid: { get: (d) => d.lucid, lo: 0, hi: 2.5 },
  clarity: { get: (d) => d.clarity, lo: 1, hi: 5 },
  wakeMood: { get: (d) => d.wakeMood, lo: 0, hi: 5 },
  energy: { get: (d) => d.energy, lo: 1, hi: 5 },
  quality: { get: (d) => d.quality, lo: 1, hi: 5 },
};

/** Moyenne d'une mesure (null si rien de noté) et sa place de 0 à 1. */
export function measure(k: MeasKey, ds: PDream[]): { avg: number; norm: number } | null {
  const a = avgOf(ds.map(MEAS[k].get));
  if (a === null) return null;
  const M = MEAS[k];
  return { avg: a, norm: Math.max(0, Math.min(1, (a - M.lo) / (M.hi - M.lo))) };
}

/** Ce qui revient ici, comparé à l'ensemble : n = rêves d'ici, r = part ici / part partout (1 = comme ailleurs). */
export function ratioList(here: PDream[], cur: PDream[], get: (d: PDream) => string[]): { k: string; n: number; r: number }[] {
  const h = new Map<string, number>();
  const g = new Map<string, number>();
  here.forEach((d) => new Set(get(d)).forEach((x) => h.set(x, (h.get(x) ?? 0) + 1)));
  cur.forEach((d) => new Set(get(d)).forEach((x) => g.set(x, (g.get(x) ?? 0) + 1)));
  return [...h.entries()]
    .map(([k, n]) => ({ k, n, r: here.length && cur.length && g.get(k) ? n / here.length / (g.get(k)! / cur.length) : 0 }))
    .sort((a, b) => b.n - a.n || b.r - a.r || a.k.localeCompare(b.k));
}

export type WordKind = 'emo' | 'tags' | 'genre';
/** Le nuage de mots : émotions, étiquettes, genres et types des rêves d'ici. */
export function sheetWords(here: PDream[], cur: PDream[], show: 'all' | WordKind): { w: string; kind: WordKind; n: number; r: number }[] {
  const out: { w: string; kind: WordKind; n: number; r: number }[] = [];
  const add = (kind: WordKind, get: (d: PDream) => string[]) => ratioList(here, cur, get).forEach((x) => out.push({ w: x.k, kind, n: x.n, r: x.r }));
  if (show === 'all' || show === 'emo') add('emo', (d) => d.emos);
  if (show === 'all' || show === 'tags') add('tags', (d) => d.tags);
  if (show === 'all' || show === 'genre') add('genre', (d) => [...d.genres, ...d.types]);
  return out;
}

/** Les personnes croisées ici (les plus souvent d'abord). */
export const peopleAt = (here: PDream[], cur: PDream[]) => ratioList(here, cur, (d) => d.people);

/** Les lieux des mêmes rêves (sauf lui-même). */
export const neighboursOf = (id: string, here: PDream[], cur: PDream[]) => ratioList(here, cur, (d) => d.places.filter((x) => x !== id));

/**
 * « Pour rêver de ce lieu » : les facteurs de la veille qui reviennent plus souvent avant ses rêves (au moins 2 nuits,
 * ×1,2), le lieu où tu dormais le plus souvent, la qualité moyenne de ces nuits. Seulement les rêves liés à une nuit.
 */
export function recipeOf(here: PDream[], cur: PDream[]) {
  const hn = here.filter((d) => d.night);
  const cn = cur.filter((d) => d.night);
  return {
    nights: hn.length,
    facts: ratioList(hn, cn, (d) => d.factors)
      .filter((x) => x.n >= 2 && x.r >= 1.2)
      .sort((a, b) => b.r - a.r || b.n - a.n)
      .slice(0, 3),
    sleepPlace: ratioList(hn, cn, (d) => d.sleepPlaces)[0] ?? null,
    quality: avgOf(hn.map((d) => d.quality)),
    oneIn: here.length ? Math.max(1, Math.round(cur.length / here.length)) : null,
  };
}
