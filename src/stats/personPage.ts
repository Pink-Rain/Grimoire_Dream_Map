/**
 * Calculs de la page d'une personne façon carte (src/ui/stats/PersonPage.tsx), sans interface.
 * Maquette validée par la personne : « Personne, le fil » (PersoFil.dc.html, planche P22).
 * - la chaîne (« Ses semaines ») : un maillon par jour (30 jours), par semaine (6 mois, 1 an) ou par mois (Tout),
 *   la plus longue chaîne en or ;
 * - le fil de vos rêves (du plus récent au tout premier) : mois, rêves, et les jalons dorés (1er rêve, 10e, 25e, 50e,
 *   100e, 200e : `MILESTONES` ; retour après un silence d'au moins `RETURN_DAYS` jours) ;
 * - ses nuits (haltères avec / sans), les lieux où elle / il apparaît (▲ ▼), les types de rêves en cases.
 */
import { DAY, avgOf, type PDream, type PPlace } from './placeStats';
import { MILESTONES, RETURN_DAYS, countValues, placesWith, shareOf } from './personStats';
import { addDays, eachDay, eachMonth, monthEnd, monthStart, type DateRange, type PeriodKind } from './periods';

// ---------------------------------------------------------------------------------------------
// La chaîne
// ---------------------------------------------------------------------------------------------

export type ChainUnit = 'day' | 'week' | 'month';
export const chainUnit = (kind: PeriodKind): ChainUnit => (kind === '30' ? 'day' : kind === 'all' ? 'month' : 'week');

export interface ChainCell {
  start: string;
  end: string;
  n: number;
  ids: string[];
}

/**
 * Les maillons de la période (jamais dans le futur) et la plus longue chaîne de maillons pleins à la suite (à égalité :
 * la plus récente). `best` = longueur, `bestEnd` = indice de son dernier maillon (-1 : aucun rêve).
 */
export function chainOf(kind: PeriodKind, r: DateRange, today: string, here: Pick<PDream, 'id' | 'date'>[]): { unit: ChainUnit; cells: ChainCell[]; best: number; bestEnd: number } {
  const unit = chainUnit(kind);
  const end = r.end < today ? r.end : today;
  let spans: [string, string][] = [];
  if (end >= r.start) {
    if (unit === 'day') spans = eachDay({ start: r.start, end }).map((d) => [d, d]);
    else if (unit === 'month') spans = eachMonth({ start: r.start, end }).map(({ y, m }) => [monthStart(y, m), monthEnd(y, m)]);
    else for (let d = r.start; d <= end; d = addDays(d, 7)) spans.push([d, addDays(d, 6)]);
  }
  const cells = spans.map(([start, e]) => {
    const ds = here.filter((d) => d.date >= start && d.date <= e);
    return { start, end: e, n: ds.length, ids: ds.map((d) => d.id) };
  });
  let best = 0;
  let bestEnd = -1;
  let run = 0;
  cells.forEach((c, i) => {
    run = c.n ? run + 1 : 0;
    if (run && run >= best) {
      best = run;
      bestEnd = i;
    }
  });
  return { unit, cells, best, bestEnd };
}

// ---------------------------------------------------------------------------------------------
// Le fil
// ---------------------------------------------------------------------------------------------

export type Step = { type: 'first' } | { type: 'nth'; n: number } | { type: 'return'; gap: number };
export type ThreadItem = { kind: 'month'; y: number; m: number; key: string } | { kind: 'dream'; d: PDream; key: string } | { kind: 'step'; step: Step; key: string };

/**
 * Le fil, du plus récent au plus ancien : un titre par mois, les rêves de `here` (les `limit` plus récents), et sous
 * chaque rêve ses jalons, comptés sur tous vos rêves ensemble (`allHere`) : la première rencontre, le n-ième rêve
 * (`MILESTONES`), un retour après au moins `RETURN_DAYS` jours de silence.
 */
export function threadOf(here: PDream[], allHere: PDream[], limit = 30): { items: ThreadItem[]; more: number } {
  const asc = [...allHere].sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  const rank = new Map(asc.map((d, i) => [d.id, i]));
  const list = [...here].sort((a, b) => b.t - a.t || b.id.localeCompare(a.id));
  const shown = list.slice(0, limit);
  const items: ThreadItem[] = [];
  let month = '';
  for (const d of shown) {
    const mk = d.date.slice(0, 7);
    if (mk !== month) {
      month = mk;
      items.push({ kind: 'month', y: Number(mk.slice(0, 4)), m: Number(mk.slice(5, 7)) - 1, key: `m${mk}` });
    }
    items.push({ kind: 'dream', d, key: d.id });
    const i = rank.get(d.id);
    if (i === undefined) continue;
    if (i === 0) items.push({ kind: 'step', step: { type: 'first' }, key: `${d.id}-first` });
    else if (MILESTONES.includes(i + 1)) items.push({ kind: 'step', step: { type: 'nth', n: i + 1 }, key: `${d.id}-nth` });
    if (i > 0) {
      const gap = Math.round((d.t - asc[i - 1].t) / DAY);
      if (gap >= RETURN_DAYS) items.push({ kind: 'step', step: { type: 'return', gap }, key: `${d.id}-ret` });
    }
  }
  return { items, more: Math.max(0, list.length - shown.length) };
}

// ---------------------------------------------------------------------------------------------
// Ses nuits : avec elle / lui ou sans
// ---------------------------------------------------------------------------------------------

export type NightKey = 'dur' | 'quality' | 'energy' | 'wakeMood' | 'wakes';
export const NIGHT_KEYS: { k: NightKey; get: (d: PDream) => number | null | undefined; lo: number; hi: number }[] = [
  { k: 'dur', get: (d) => (d.sleepMin === null ? null : d.sleepMin / 60), lo: 4, hi: 10 },
  { k: 'quality', get: (d) => d.quality, lo: 1, hi: 5 },
  { k: 'energy', get: (d) => d.energy, lo: 1, hi: 5 },
  { k: 'wakeMood', get: (d) => d.wakeMood, lo: 0, hi: 5 },
  { k: 'wakes', get: (d) => (d.night ? d.wakes : null), lo: 0, hi: 4 },
];

/**
 * Pour chaque mesure de la nuit liée (durée en heures, qualité, énergie, humeur au réveil, réveils) : la moyenne des
 * nuits avant vos rêves ensemble (`a`, `n` nuits) et celle des autres rêves (`b`), placées de 0 à 1 (`na`, `nb`).
 * Les mesures sans valeur d'un côté ou de l'autre sont omises.
 */
export function nightCompare(here: PDream[], others: PDream[]) {
  const vals = (ds: PDream[], f: (d: PDream) => number | null | undefined) => ds.map(f).filter((x): x is number => typeof x === 'number');
  return NIGHT_KEYS.map(({ k, get, lo, hi }) => {
    const A = vals(here, get);
    const a = avgOf(A);
    const b = avgOf(vals(others, get));
    const norm = (v: number) => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return a === null || b === null ? null : { k, a, b, n: A.length, na: norm(a), nb: norm(b) };
  }).filter((x): x is { k: NightKey; a: number; b: number; n: number; na: number; nb: number } => !!x);
}

// ---------------------------------------------------------------------------------------------
// Autour : les lieux, avec ▲ / ▼
// ---------------------------------------------------------------------------------------------

/** Les lieux de vos rêves ensemble ; ▲ = 5 points de plus (ou davantage) que dans tes autres rêves, ▼ = 5 de moins. */
export function placesTrend(here: PDream[], others: PDream[], places: Map<string, PPlace>): { e: PPlace; n: number; d: number; trend: '▲' | '▼' | '' }[] {
  return placesWith(here, places).map((x) => {
    const d = shareOf(here, (z) => z.places.includes(x.e.id)) - shareOf(others, (z) => z.places.includes(x.e.id));
    return { ...x, d, trend: d >= 0.05 ? '▲' : d <= -0.05 ? '▼' : '' };
  });
}

// ---------------------------------------------------------------------------------------------
// Les types de rêves, en cases
// ---------------------------------------------------------------------------------------------

export const NO_TYPE = 'Sans type';

/**
 * Les `n` cases = vos rêves ensemble (un rêve est partagé entre ses types), les 6 types les plus fréquents (« Sans
 * type » pour les rêves sans type), et combien de rêves pour chacun.
 */
export function typeCells(here: PDream[], n = 40): { legend: [string, number][]; cells: string[] } {
  const typesOf = (d: PDream) => (d.types.length ? d.types : [NO_TYPE]);
  const legend = countValues(here, typesOf).slice(0, 6);
  const weight = new Map<string, number>();
  here.forEach((d) => {
    const ts = typesOf(d);
    ts.forEach((t) => weight.set(t, (weight.get(t) ?? 0) + 1 / ts.length));
  });
  const cells: string[] = [];
  legend.forEach(([k]) => {
    const c = Math.round(((weight.get(k) ?? 0) / (here.length || 1)) * n);
    for (let j = 0; j < c; j++) cells.push(k);
  });
  return { legend, cells: cells.slice(0, n) };
}
