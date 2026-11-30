/**
 * Calculs des pages Lieux « Tout » et Personnes « Tout » façon carte (src/ui/stats/EntityOverview.tsx), sans interface.
 * Maquette validée par la personne : « Page d'ensemble » (ToutPanel.dc.html, planches P20 et P21).
 * Ce sont les mêmes données que les anciens modules (src/stats/placeStats.ts, personStats.ts) traduites en formes
 * calmes : « les plus… » (podium, nuage lucidité / clarté, papillon du réveil), ce qui revient le plus avec chacun
 * (fleurs, nuancier, bulles), paires (constellation), nouveaux et retours (frise), monde réel (cible), découvertes
 * (carte de quête), nuits (quadrants). Les seuils d'avant sont gardés (`few` : moins de 3 rêves = pas retenu).
 */
import { avgOf, bucketsOf, CAT_GET, DAY, few, isNewIn, moodPodium, placeLinks, type CatKey, type PDream, type PPlace, type PStat } from './placeStats';
import { countValues, faceEvents, RETURN_DAYS } from './personStats';
import { dayMs, MONTHS_LONG, MONTHS_SHORT, ymd, type DateRange, type PeriodKind } from './periods';

/** « en novembre 2026 », « de juin à novembre 2026 », « en 2026 », « depuis août 2026 » (premier rêve `first`). */
export function periodPhrase(kind: PeriodKind, r: DateRange, first?: number | null): string {
  const a = ymd(r.start);
  const b = ymd(r.end);
  if (kind === '30') return `en ${MONTHS_LONG[a.m]} ${a.y}`;
  if (kind === '6m') return a.y === b.y ? `de ${MONTHS_LONG[a.m]} à ${MONTHS_LONG[b.m]} ${b.y}` : `de ${MONTHS_LONG[a.m]} ${a.y} à ${MONTHS_LONG[b.m]} ${b.y}`;
  if (kind === '1a') return `en ${a.y}`;
  if (first === null || first === undefined) return '';
  const f = new Date(first);
  return `depuis ${MONTHS_LONG[f.getUTCMonth()]} ${f.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------------------------
// « Où tes rêves sont… » / « Avec qui tes rêves sont… »
// ---------------------------------------------------------------------------------------------

export interface Best {
  x: PStat;
  /** Moyenne retenue (humeur 0-5, lucidité 0-5, clarté 1-5). */
  v: number;
  /** Lucides : rêves lucides (lucidité ≥ 1) sur ce lieu / avec cette personne. */
  lucid?: number;
}

/**
 * Les plus heureux et les plus sombres : le podium d'humeur (au moins 3 rêves avec une humeur) ; les plus sombres
 * seulement s'ils diffèrent des plus heureux. Les plus lucides et les plus nets : au moins 3 rêves (comme le nuage
 * lucidité × clarté), lucidité moyenne > 0 pour « lucides ».
 */
export function bestOf(st: PStat[]): { happy: Best | null; lucid: Best | null; clear: Best | null; dark: Best | null } {
  const pod = moodPodium(st);
  const happy = pod[0] ? { x: pod[0].x, v: pod[0].mu } : null;
  const lastP = pod[pod.length - 1];
  const dark = pod.length >= 2 && lastP.mu < pod[0].mu ? { x: lastP.x, v: lastP.mu } : null;
  const ok = st.filter((x) => !few(x.n));
  let lucid: Best | null = null;
  let clear: Best | null = null;
  for (const x of ok) {
    const lu = avgOf(x.ds.map((d) => d.lucid));
    const cl = avgOf(x.ds.map((d) => d.clarity));
    if (lu !== null && lu > 0 && (!lucid || lu > lucid.v)) lucid = { x, v: lu, lucid: x.ds.filter((d) => d.lucid !== null && d.lucid >= 1).length };
    if (cl !== null && (!clear || cl > clear.v)) clear = { x, v: cl };
  }
  return { happy, lucid, clear, dark };
}

/** Le réveil d'après : meilleure humeur au réveil, plus d'énergie (nuits liées ; au moins 3 rêves). */
export function wakeBest(st: PStat[]): { mood: Best | null; energy: Best | null } {
  let mood: Best | null = null;
  let energy: Best | null = null;
  for (const x of st) {
    if (few(x.n)) continue;
    const wm = avgOf(x.ds.map((d) => d.wakeMood));
    const en = avgOf(x.ds.map((d) => d.energy));
    if (wm !== null && (!mood || wm > mood.v)) mood = { x, v: wm };
    if (en !== null && (!energy || en > energy.v)) energy = { x, v: en };
  }
  return { mood, energy };
}

// ---------------------------------------------------------------------------------------------
// Ce qui revient le plus avec chacun
// ---------------------------------------------------------------------------------------------

/** Pour chaque lieu / personne (dans l'ordre du classement) : ses `k` valeurs les plus fréquentes (sans les vides). */
export function topPer(st: PStat[], get: (d: PDream) => string[], k: number): { x: PStat; vals: [string, number][] }[] {
  return st.map((x) => ({ x, vals: countValues(x.ds, get).slice(0, k) })).filter((r) => r.vals.length);
}

const CAT_ORDER: CatKey[] = ['genre', 'type', 'meteo', 'moment', 'tags'];
/** Genre, type, météo, moment, étiquette : la plus fréquente de chaque (dans cet ordre), pour chaque lieu / personne. */
export function topCats(st: PStat[]): { x: PStat; vals: { cat: CatKey; v: string }[] }[] {
  return st
    .map((x) => ({
      x,
      vals: CAT_ORDER.map((cat) => ({ cat, v: countValues(x.ds, CAT_GET[cat])[0]?.[0] })).filter((c): c is { cat: CatKey; v: string } => !!c.v),
    }))
    .filter((r) => r.vals.length);
}

// ---------------------------------------------------------------------------------------------
// Paires (les lieux qui vont ensemble, qui apparaît avec qui)
// ---------------------------------------------------------------------------------------------

/** Les paires les plus fréquentes parmi les 12 plus rêvés (même calcul que la constellation). */
export function topPairs(st: PStat[], cur: PDream[], idsOf: (d: PDream) => string[], max = 5): { a: PStat; b: PStat; n: number; ids: string[] }[] {
  const { L, links } = placeLinks(st, cur, 12, idsOf);
  return [...links]
    .sort((p, q) => q.n - p.n || p.i + p.j - (q.i + q.j) || p.i - q.i)
    .slice(0, max)
    .map((l) => ({ a: L[l.i], b: L[l.j], n: l.n, ids: l.ids }));
}

// ---------------------------------------------------------------------------------------------
// Nouveaux, retours, absences
// ---------------------------------------------------------------------------------------------

export interface FaceCard {
  type: 'new' | 'return' | 'absence';
  e: PPlace;
  /** Jour du rêve (nouveau, retour) ; absence : dernier rêve avant la fin de la période. */
  t: number;
  /** Retour : jours de silence avant. */
  gap?: number;
}

/**
 * Les cartes « NOUVEAU / RETOUR / ABSENCE », les plus récentes d'abord. Nouveau = premier rêve sur la période ; retour =
 * après au moins `RETURN_DAYS` jours de silence (la frise d'avant). Absence (nouveau ici) : un lieu / une personne
 * d'au moins 3 rêves qui ne revient plus depuis `RETURN_DAYS` jours ou plus à la fin de la période (2 au plus, les
 * plus rêvés).
 */
export function faceCards(map: Map<string, PPlace>, r: DateRange, today: string, max = 8): FaceCard[] {
  const { news, rets } = faceEvents(map, r);
  const ev: FaceCard[] = [...news.map((x) => ({ type: 'new' as const, e: x.e, t: x.t })), ...rets.map((x) => ({ type: 'return' as const, e: x.e, t: x.t, gap: x.gap }))].sort((a, b) => b.t - a.t).slice(0, max);
  const endT = Math.min(dayMs(r.end), dayMs(today));
  const abs = [...map.values()]
    .map((e) => {
      const before = e.dates.filter((t) => t <= endT);
      return { e, n: before.length, last: before[before.length - 1] };
    })
    .filter((x) => x.n >= 3 && endT - x.last >= RETURN_DAYS * DAY)
    .sort((a, b) => b.n - a.n || b.last - a.last)
    .slice(0, 2)
    .map((x) => ({ type: 'absence' as const, e: x.e, t: x.last }));
  return [...ev, ...abs];
}

// ---------------------------------------------------------------------------------------------
// Lieux : le monde réel, les découvertes
// ---------------------------------------------------------------------------------------------

/** Les anneaux de la cible des distances (1, 10, 100, 1 000 km). */
export const BANDS: { lab: string; lo: number; hi: number }[] = [
  { lab: 'À moins de 10 km', lo: 0, hi: 10 },
  { lab: 'De 10 à 100 km', lo: 10, hi: 100 },
  { lab: 'De 100 à 1 000 km', lo: 100, hi: 1000 },
  { lab: 'À plus de 1 000 km', lo: 1000, hi: Infinity },
];

/** Tes rêves dans le monde réel, depuis chez toi : chez toi, les distances (bandes non vides), le plus lointain. */
export function realBands(st: PStat[], homeId: string | null) {
  const home = st.find((x) => x.e.id === homeId) ?? null;
  const real = st.filter((x) => x.e.km !== undefined && x.e.id !== homeId);
  const bands = BANDS.map((b) => {
    const xs = real.filter((x) => x.e.km! >= b.lo && x.e.km! < b.hi);
    return { ...b, xs, n: xs.reduce((a, x) => a + x.n, 0) };
  }).filter((b) => b.xs.length);
  const far = [...real].sort((a, b) => b.e.km! - a.e.km!)[0] ?? null;
  const tot = real.reduce((a, x) => a + x.n, 0);
  const near = real.filter((x) => x.e.km! < 10).reduce((a, x) => a + x.n, 0);
  return { home, bands, far, nearShare: tot ? near / tot : null };
}

/** Les nouveaux lieux de la période, regroupés par semaine (30 jours), mois (6 mois, 1 an) ou trimestre (Tout). */
export function discoveries(places: Map<string, PPlace>, kind: PeriodKind, r: DateRange, today: string): { lab: string; es: PPlace[] }[] {
  const news = [...places.values()].filter((e) => isNewIn(e, r)).sort((a, b) => a.first! - b.first! || a.name.localeCompare(b.name));
  return bucketsOf(kind, r, today)
    .map((b) => {
      const { y, m, d } = ymd(b.start);
      const lab = kind === '30' ? `semaine du ${d} ${MONTHS_SHORT[m]}` : kind === 'all' ? `${Math.floor(m / 3) + 1}${m < 3 ? 'er' : 'e'} trimestre ${y}` : MONTHS_LONG[m];
      return { lab, es: news.filter((e) => e.first! >= dayMs(b.start) && e.first! <= dayMs(b.end)) };
    })
    .filter((x) => x.es.length);
}

// ---------------------------------------------------------------------------------------------
// Personnes : les nuits où ils viennent
// ---------------------------------------------------------------------------------------------

export interface NightCard {
  key: 'longer' | 'quality' | 'shorter' | 'wakes';
  x: PStat;
  /** Écart avec tes autres nuits (heures, points de qualité, réveils) ; `v` = la moyenne avec elle / lui. */
  diff: number;
  v: number;
}

/**
 * Les nuits liées aux rêves des `max` personnes les plus rêvées (au moins 3 nuits notées), comparées à toutes les
 * nuits de la période (comme les quadrants durée × qualité) : nuits plus longues, meilleure qualité, plus courtes,
 * plus de réveils. Écarts trop petits (10 min, 0,2 point, 0,3 réveil) : pas de carte.
 */
export function nightCards(st: PStat[], cur: PDream[], max = 6): NightCard[] {
  const g = (ds: PDream[], f: (d: PDream) => number | null | undefined) => {
    const v = ds.map(f).filter((x): x is number => typeof x === 'number');
    return { avg: avgOf(v), n: v.length };
  };
  const H = (d: PDream) => (d.sleepMin === null ? null : d.sleepMin / 60);
  const Q = (d: PDream) => d.quality;
  const Wk = (d: PDream) => (d.night ? (d.wakes ?? null) : null);
  const gh = g(cur, H).avg;
  const gq = g(cur, Q).avg;
  const gw = g(cur, Wk).avg;
  const rows = st.slice(0, max).map((x) => ({ x, h: g(x.ds, H), q: g(x.ds, Q), w: g(x.ds, Wk) }));
  const pick = (key: NightCard['key'], val: (r: (typeof rows)[number]) => { avg: number | null; n: number }, base: number | null, sign: 1 | -1, min: number): NightCard | null => {
    if (base === null) return null;
    let best: NightCard | null = null;
    for (const r of rows) {
      const m = val(r);
      if (m.avg === null || few(m.n)) continue;
      const diff = m.avg - base;
      if (diff * sign >= min && (!best || diff * sign > best.diff * sign)) best = { key, x: r.x, diff, v: m.avg };
    }
    return best;
  };
  return [pick('longer', (r) => r.h, gh, 1, 1 / 6), pick('quality', (r) => r.q, gq, 1, 0.2), pick('shorter', (r) => r.h, gh, -1, 1 / 6), pick('wakes', (r) => r.w, gw, 1, 0.3)].filter((c): c is NightCard => !!c);
}
