/**
 * Calculs des statistiques « Lieux » (sans interface), d'après la maquette validée par la personne (canevas
 * « Statistiques », pages « Lieux — Tout » et « Fiche d'un lieu »). L'affichage est dans src/ui/stats/PlaceModules.tsx.
 * Les cases non remplies (humeur, énergie au réveil…) sont ignorées dans les moyennes.
 */
import type { Place, PlaceRole, PlaceTerrain } from '../data/types';
import { optionFor, TIMES_OF_DAY, WEATHERS } from '../ui/theme';
import type { XNight } from './crossStats';
import type { SDream } from './dreamStats';
import { addDays, dayMs, DAY_MS, eachMonth, monthEnd, monthStart, MONTHS_SHORT, type DateRange, type PeriodKind } from './periods';

export type PlaceKind = 'real' | 'imag' | 'veh';

/** Un rêve prêt pour les calculs des lieux (avec ce qu'on sait de sa nuit). */
export interface PDream {
  id: string;
  title: string;
  date: string;
  /** Jour du rêve en millisecondes (minuit UTC). */
  t: number;
  createdAt: string;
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
  /** Nuit liée (sommeil) : humeur et énergie au réveil, qualité, où tu dormais, facteurs de la veille. */
  wakeMood: number | null;
  energy: number | null;
  quality: number | null;
  sleepPlaces: string[];
  factors: string[];
}

export interface PPlace {
  id: string;
  name: string;
  kind: PlaceKind;
  icon: string;
  size: number;
  terrain: PlaceTerrain;
  role: PlaceRole;
  stainColor: string | null;
  lat?: number;
  lon?: number;
  address?: string;
  admin?: Place['admin'];
  /** Lieu dont il fait partie, ou auquel il est relié (« au nord de… »). */
  rel: { dir: string; id: string } | null;
  route?: { fromId: string; toId: string };
  /** Jours de ses rêves (toutes périodes), triés. */
  dates: number[];
  first: number | null;
  last: number | null;
  /** Distance (km) et direction (degrés, 0 = nord) depuis « chez toi » ; absent sans chez toi ou sans position. */
  km?: number;
  bearing?: number;
}

export interface PPerson {
  id: string;
  name: string;
  real: boolean;
}

/** Une entrée par lieu rêvé sur la période. */
export interface PStat {
  e: PPlace;
  ds: PDream[];
  n: number;
}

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
      createdAt: d.createdAt,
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
      wakeMood: x?.s.mood ?? null,
      energy: x?.s.energy ?? null,
      quality: x?.s.quality ?? null,
      sleepPlaces: x?.s.places ?? [],
      factors: x?.s.factors ?? [],
    };
  });
}

export const kindOfPlace = (p: Pick<Place, 'kind' | 'real'>): PlaceKind => (p.kind === 'vehicle' ? 'veh' : p.real ? 'real' : 'imag');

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
 * Lieux prêts pour les calculs. `homeId` = le « chez toi » choisi (sinon le lieu marqué « chez moi ») : les distances
 * partent de là (vrais lieux et lieux imaginaires, qui ont aussi une place sur la carte).
 */
export function prepPlaces(places: Place[], all: PDream[], homeId?: string | null): Map<string, PPlace> {
  const out = new Map<string, PPlace>();
  for (const p of places) {
    if (p.deleted) continue;
    const rel = p.parentId ? { dir: 'in', id: p.parentId } : p.parentId === null ? null : p.relation ? { dir: p.relation.dir, id: p.relation.placeId } : null;
    out.set(p.id, {
      id: p.id,
      name: p.name || 'Sans nom',
      kind: kindOfPlace(p),
      icon: p.icon,
      size: p.size,
      terrain: p.terrain ?? 'land',
      role: p.role ?? 'passage',
      stainColor: p.stainColor ?? null,
      lat: p.lat,
      lon: p.lon,
      address: p.address,
      admin: p.admin,
      rel,
      route: p.route ? { fromId: p.route.fromId, toId: p.route.toId } : undefined,
      dates: [],
      first: null,
      last: null,
    });
  }
  for (const d of all) for (const id of d.places) out.get(id)?.dates.push(d.t);
  for (const e of out.values()) {
    e.dates.sort((a, b) => a - b);
    e.first = e.dates[0] ?? null;
    e.last = e.dates[e.dates.length - 1] ?? null;
  }
  const home = homeOf(out, homeId);
  if (home && home.lat !== undefined && home.lon !== undefined) {
    for (const e of out.values()) {
      if (e.kind === 'veh' || e.lat === undefined || e.lon === undefined) continue;
      const db = distBearing({ lat: home.lat, lon: home.lon }, { lat: e.lat, lon: e.lon });
      e.km = db.km;
      e.bearing = db.bearing;
    }
  }
  return out;
}

/** Les « chez toi » possibles : le lieu marqué « chez moi », puis les anciens. */
export function homesOf(places: Map<string, PPlace>): PPlace[] {
  const list = [...places.values()].filter((e) => e.kind === 'real' && e.lat !== undefined && (e.role === 'home' || e.role === 'old'));
  return list.sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'home' ? -1 : 1));
}
export function homeOf(places: Map<string, PPlace>, homeId?: string | null): PPlace | null {
  const homes = homesOf(places);
  return homes.find((h) => h.id === homeId) ?? homes[0] ?? null;
}

export function placeStats(cur: PDream[], places: Map<string, PPlace>): PStat[] {
  const g = new Map<string, PDream[]>();
  for (const d of cur) for (const id of d.places) if (places.has(id)) g.set(id, [...(g.get(id) ?? []), d]);
  return [...g.entries()].map(([id, ds]) => ({ e: places.get(id)!, ds, n: ds.length })).sort((a, b) => b.n - a.n || a.e.name.localeCompare(b.e.name));
}

/** Moins de 3 rêves : grisé, et pas dans les phrases. */
export const few = (n: number) => n < 3;

export const avgOf = (vals: (number | null | undefined)[]): number | null => {
  const v = vals.filter((x): x is number => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export const inRangeT = (r: DateRange) => (t: number) => t >= dayMs(r.start) && t <= dayMs(r.end);

/** Découpage de la période : semaines (30 jours), trimestres (Tout), sinon mois ; jamais dans le futur. */
export function bucketsOf(kind: PeriodKind, r: DateRange, today: string): { lab: string; start: string; end: string }[] {
  const end = r.end < today ? r.end : today;
  if (kind === '30') {
    const out: { lab: string; start: string; end: string }[] = [];
    for (let d = r.start; d <= end; d = addDays(d, 7)) {
      const e = addDays(d, 6) < r.end ? addDays(d, 6) : r.end;
      out.push({ lab: `${Number(d.slice(8))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`, start: d, end: e });
    }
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
  return eachMonth({ start: r.start, end })
    .map(({ y, m }) => ({ lab: MONTHS_SHORT[m], start: monthStart(y, m), end: monthEnd(y, m) }));
}

export const isNewIn = (e: PPlace, r: DateRange) => e.first !== null && e.first >= dayMs(r.start) && e.first <= dayMs(r.end);

// ---------------------------------------------------------------------------------------------
// « Tout »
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
  dreams: number;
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
  const far = st
    .map((x) => x.e)
    .filter((e) => e.kind === 'real' && e.km !== undefined)
    .sort((a, b) => b.km! - a.km!)[0];
  return {
    visited: ids(cur).length,
    prevVisited: prev ? ids(prev).length : null,
    news: [...places.values()].filter((e) => isNewIn(e, r)).length,
    prevNews: pr ? [...places.values()].filter((e) => isNewIn(e, pr)).length : null,
    withAny: withAny(cur),
    prevWithAny: prev ? withAny(prev) : null,
    imagShare: imag(cur),
    prevImagShare: prev ? imag(prev) : null,
    dreams: cur.length,
    top: st[0] ?? null,
    far: far ?? null,
  };
}

/** Nouveaux lieux de la période, dans l'ordre de leur premier rêve ; regroupés par semaine / mois / trimestre au-delà de 14. */
export function questStops(places: Map<string, PPlace>, kind: PeriodKind, r: DateRange, today: string): { news: PPlace[]; grouped: boolean; stops: { es: PPlace[]; lab?: string }[] } {
  const news = [...places.values()].filter((e) => isNewIn(e, r)).sort((a, b) => a.first! - b.first!);
  if (news.length <= 14) return { news, grouped: false, stops: news.map((e) => ({ es: [e] })) };
  const stops = bucketsOf(kind, r, today)
    .map((b) => ({ es: news.filter((e) => e.first! >= dayMs(b.start) && e.first! <= dayMs(b.end)), lab: b.lab }))
    .filter((x) => x.es.length);
  return { news, grouped: true, stops };
}

/** Humeur moyenne des lieux d'au moins 3 rêves notés, de la plus douce à la plus dure. */
export function moodPodium(st: PStat[]): { x: PStat; mu: number }[] {
  return st
    .map((x) => ({ x, mu: avgOf(x.ds.map((d) => d.mood)), k: x.ds.filter((d) => d.mood !== null).length }))
    .filter((y) => y.mu !== null && !few(y.k))
    .slice(0, 40)
    .map((y) => ({ x: y.x, mu: y.mu! }))
    .sort((a, b) => b.mu - a.mu);
}

/** Humeur et énergie au réveil après les rêves de chaque lieu (nuits liées seulement). */
export function wakeRows(st: PStat[], cur: PDream[], max = 9) {
  const rows = st
    .map((x) => ({ x, wm: avgOf(x.ds.map((d) => d.wakeMood)), en: avgOf(x.ds.map((d) => d.energy)), k: x.ds.filter((d) => d.wakeMood !== null || d.energy !== null).length }))
    .filter((y) => y.k > 0)
    .slice(0, max);
  return { rows, gw: avgOf(cur.map((d) => d.wakeMood)), ge: avgOf(cur.map((d) => d.energy)) };
}

/** Couleurs des rêves de chaque lieu (6 au plus, de la plus fréquente). */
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

/** Paires de lieux notés dans les mêmes rêves (parmi les `max` plus rêvés). */
export function placeLinks(st: PStat[], cur: PDream[], max = 12) {
  const L = st.slice(0, max);
  const links: { i: number; j: number; n: number; ids: string[] }[] = [];
  for (let i = 0; i < L.length; i++)
    for (let j = i + 1; j < L.length; j++) {
      const ds = cur.filter((d) => d.places.includes(L[i].e.id) && d.places.includes(L[j].e.id));
      if (ds.length) links.push({ i, j, n: ds.length, ids: ds.map((d) => d.id) });
    }
  return { L, links };
}

/** Lucidité et clarté moyennes de chaque lieu, comparées à l'habitude. */
export function lucClarity(st: PStat[], cur: PDream[], max = 14) {
  const L = st
    .slice(0, max)
    .map((x) => ({ x, lu: avgOf(x.ds.map((d) => d.lucid)), cl: avgOf(x.ds.map((d) => d.clarity)) }))
    .filter((y): y is { x: PStat; lu: number; cl: number } => y.lu !== null && y.cl !== null);
  return { L, gl: avgOf(cur.map((d) => d.lucid)) ?? 0, gc: avgOf(cur.map((d) => d.clarity)) ?? 3 };
}

export type CatKey = 'emo' | 'genre' | 'type' | 'meteo' | 'moment' | 'tags';
export const CAT_GET: Record<CatKey, (d: PDream) => string[]> = {
  emo: (d) => d.emos,
  genre: (d) => d.genres,
  type: (d) => d.types,
  meteo: (d) => d.weather,
  moment: (d) => d.moments,
  tags: (d) => d.tags,
};
/** Les `n` valeurs les plus notées sur la période (émotions, genres…). */
export function catTop(cur: PDream[], get: (d: PDream) => string[], n: number): { k: string; cnt: number }[] {
  const c = new Map<string, number>();
  cur.forEach((d) => get(d).forEach((x) => c.set(x, (c.get(x) ?? 0) + 1)));
  return [...c.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k, cnt]) => ({ k, cnt }));
}

/** Tableau en bulles lieux × catégorie : nombre de rêves et écart à l'habitude (r = 1 : comme d'habitude). */
export function placeBubbles(st: PStat[], cur: PDream[], get: (d: PDream) => string[], maxRows = 8, maxCols = 6) {
  const L = st.slice(0, maxRows);
  const cats = catTop(cur, get, maxCols);
  const tot = cur.length || 1;
  const cells = L.map((x) =>
    cats.map((c) => {
      const ds = x.ds.filter((d) => get(d).includes(c.k));
      const exp = (c.cnt / tot) * x.n;
      return { n: ds.length, r: exp ? ds.length / exp : 0, ids: ds.map((d) => d.id) };
    }),
  );
  const mx = Math.max(1, ...cells.flat().map((c) => c.n));
  let best: { x: PStat; c: string; r: number } | null = null;
  L.forEach((x, i) => {
    if (few(x.n)) return;
    cats.forEach((c, j) => {
      const cell = cells[i][j];
      if (cell.n >= 2 && (!best || cell.r > best.r)) best = { x, c: c.k, r: cell.r };
    });
  });
  return { L, cats, cells, mx, best: best as { x: PStat; c: string; r: number } | null };
}

// ---------------------------------------------------------------------------------------------
// Fiche d'un lieu
// ---------------------------------------------------------------------------------------------

export interface PlaceFiche {
  e: PPlace;
  here: PDream[];
  herePrev: PDream[] | null;
  allHere: PDream[];
  /** Rang parmi les lieux rêvés de la période (1 = le plus rêvé), 0 si pas rêvé. */
  rank: number;
  ranked: number;
  /** Ses couleurs (de ses rêves, toutes périodes), la plus fréquente d'abord. */
  palette: string[];
}

export function placeFiche(id: string, places: Map<string, PPlace>, all: PDream[], cur: PDream[], prev: PDream[] | null): PlaceFiche | null {
  const e = places.get(id);
  if (!e) return null;
  const isHere = (d: PDream) => d.places.includes(id);
  const st = placeStats(cur, places);
  const pos = st.findIndex((x) => x.e.id === id);
  const allHere = all.filter(isHere);
  const col = new Map<string, number>();
  allHere.forEach((d) => d.colors.forEach((h) => col.set(h, (col.get(h) ?? 0) + 1)));
  return {
    e,
    here: cur.filter(isHere),
    herePrev: prev ? prev.filter(isHere) : null,
    allHere,
    rank: pos + 1,
    ranked: st.length,
    palette: [...col.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h),
  };
}

/** Écarts (en jours) entre deux rêves dans ce lieu, toutes périodes. */
export function gapsDays(f: PlaceFiche): number[] {
  const ts = [...new Set(f.allHere.map((d) => d.t))].sort((a, b) => a - b);
  const g: number[] = [];
  for (let i = 1; i < ts.length; i++) g.push((ts[i] - ts[i - 1]) / DAY_MS);
  return g;
}

export type MeasKey = 'humeur' | 'lucidite' | 'clarte' | 'reveil' | 'energie' | 'qualite';
export const MEAS: Record<MeasKey, { lab: string; get: (d: PDream) => number | null; lo: number; hi: number; words: string[] }> = {
  humeur: { lab: 'Humeur du rêve', get: (d) => d.mood, lo: 0, hi: 5, words: ['Horrible', 'Mauvaise', 'Mitigé', 'Okay', 'Bien', 'Excellente'] },
  lucidite: { lab: 'Lucidité', get: (d) => d.lucid, lo: 0, hi: 5, words: ['Pas lucide', 'Un doute', 'Je savais', 'Un peu de contrôle', 'Beaucoup', 'Contrôle total'] },
  clarte: { lab: 'Clarté', get: (d) => d.clarity, lo: 1, hi: 5, words: ['Très flou', 'Flou', 'Moyen', 'Net', 'Très net'] },
  reveil: { lab: 'Humeur au réveil', get: (d) => d.wakeMood, lo: 0, hi: 5, words: ['Horrible', 'Mauvaise', 'Mitigé', 'Okay', 'Bien', 'Excellente'] },
  energie: { lab: 'Énergie au réveil', get: (d) => d.energy, lo: 1, hi: 5, words: ['À plat', 'Fatigue', 'Moyenne', 'En forme', 'Pleine forme'] },
  qualite: { lab: 'Qualité de la nuit', get: (d) => d.quality, lo: 1, hi: 5, words: ['Très mauvaise', 'Mauvaise', 'Moyenne', 'Bonne', 'Excellente'] },
};
export const measWord = (k: MeasKey, v: number) => {
  const M = MEAS[k];
  return M.words[Math.max(0, Math.min(M.words.length - 1, Math.round(v - M.lo)))];
};
/** Valeur entre 0 et 1 d'une mesure (la lucidité est étirée : 2,5 de moyenne = tout en haut). null sans valeur. */
export function measNorm(k: MeasKey, ds: PDream[]): number | null {
  const M = MEAS[k];
  const a = avgOf(ds.map(M.get));
  if (a === null) return null;
  return k === 'lucidite' ? Math.min(1, a / 2.5) : (a - M.lo) / (M.hi - M.lo);
}

/** Les personnes croisées dans ce lieu (sur la période), la plus fréquente d'abord. */
export function peopleHere(f: PlaceFiche, people: Map<string, PPerson>) {
  const m = new Map<string, string[]>();
  f.here.forEach((d) => d.people.forEach((id) => people.has(id) && m.set(id, [...(m.get(id) ?? []), d.id])));
  return [...m.entries()].map(([id, ids]) => ({ p: people.get(id)!, k: ids.length, ids })).sort((a, b) => b.k - a.k || a.p.name.localeCompare(b.p.name));
}

/** Les autres lieux des mêmes rêves. */
export function neighbours(f: PlaceFiche, places: Map<string, PPlace>) {
  const m = new Map<string, string[]>();
  f.here.forEach((d) => d.places.forEach((id) => id !== f.e.id && places.has(id) && m.set(id, [...(m.get(id) ?? []), d.id])));
  return [...m.entries()].map(([id, ids]) => ({ e: places.get(id)!, k: ids.length, ids })).sort((a, b) => b.k - a.k || a.e.name.localeCompare(b.e.name));
}

export const REL_L: Record<string, string> = { in: 'Dans', north: 'Au nord de', south: 'Au sud de', east: 'À l’est de', west: 'À l’ouest de', near: 'Près de' };

/** Le fil d'Ariane : du plus large au lieu lui-même (Monde › pays › région › ville › quartier, ou Terres rêvées › …). */
export function placeChain(e: PPlace, places: Map<string, PPlace>): string[] | null {
  if (e.kind === 'veh') return null;
  if (e.kind === 'real') {
    const a = e.admin ?? {};
    const parts = [a.country, a.state, a.city, a.district].filter((x): x is string => !!x && x !== e.name);
    return ['Monde', ...parts.filter((x, i) => parts.indexOf(x) === i), e.name];
  }
  const out = [e.name];
  let cur = e;
  for (let guard = 0; cur.rel && guard < 6; guard++) {
    const p = places.get(cur.rel.id);
    if (!p) break;
    out.unshift(cur.rel.dir === 'in' ? p.name : `${REL_L[cur.rel.dir].toLowerCase()} ${p.name}`);
    if (p.kind === 'real') {
      // un lieu imaginaire posé près d'un vrai lieu : on remonte son ascendance réelle
      const ch = placeChain(p, places);
      if (ch) return [...ch.slice(0, -1), ...out];
      break;
    }
    cur = p;
  }
  return ['Terres rêvées', ...out];
}

/** Ce qu'il contient (lieux « dans » lui). */
export const kidsOf = (e: PPlace, places: Map<string, PPlace>) => [...places.values()].filter((x) => x.rel?.dir === 'in' && x.rel.id === e.id);

/** Rapport de chaque valeur (facteur, lieu du sommeil…) entre ses nuits et toutes les nuits de la période. */
export function ratioList(f: PlaceFiche, cur: PDream[], get: (d: PDream) => string[]) {
  const m = new Map<string, number>();
  const g = new Map<string, number>();
  f.here.forEach((d) => get(d).forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)));
  cur.forEach((d) => get(d).forEach((x) => g.set(x, (g.get(x) ?? 0) + 1)));
  return [...g.keys()]
    .map((k) => {
      const n = m.get(k) ?? 0;
      const sh = n / (f.here.length || 1);
      const shg = (g.get(k) ?? 0) / (cur.length || 1);
      return { k, n, r: shg ? sh / shg : 0 };
    })
    .sort((a, b) => b.r - a.r);
}

/** Les mots de ses rêves (émotions, étiquettes, genres et types) et combien ils sont typiques de ce lieu. */
export function placeWords(f: PlaceFiche, cur: PDream[], by: 'tout' | 'emo' | 'tags' | 'genre') {
  const items: { w: string; k: number; r: number; kind: 'emo' | 'tags' | 'genre' }[] = [];
  const add = (get: (d: PDream) => string[], kind: 'emo' | 'tags' | 'genre') => {
    const m = new Map<string, number>();
    const g = new Map<string, number>();
    f.here.forEach((d) => get(d).forEach((x) => m.set(x, (m.get(x) ?? 0) + 1)));
    cur.forEach((d) => get(d).forEach((x) => g.set(x, (g.get(x) ?? 0) + 1)));
    m.forEach((k, w) => items.push({ w, k, r: k / (f.here.length || 1) / ((g.get(w) ?? 1) / (cur.length || 1)), kind }));
  };
  if (by === 'tout' || by === 'emo') add((d) => d.emos, 'emo');
  if (by === 'tout' || by === 'tags') add((d) => d.tags, 'tags');
  if (by === 'tout' || by === 'genre') add((d) => [...d.genres, ...d.types], 'genre');
  return items;
}

