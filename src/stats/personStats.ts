/**
 * Calculs des statistiques « Personnes », vue « Tout » (sans interface), d'après la page validée par la personne
 * (canevas « Statistiques », « Personnes · page validée (« Tout ») — DA de Sommeil », composant Personnes.dc.html).
 * Les personnes se calculent comme les lieux (src/stats/placeStats.ts) : une entrée `PStat` par personne rêvée sur la
 * période, nature « real » (vraie personne) ou « imag » (personnage imaginaire). Les modules communs avec les lieux
 * (constellation, podium, nuage, papillon, fleurs, nuancier, bulles) réutilisent les calculs de placeStats.ts.
 * L'affichage est dans src/ui/stats/PersonModules.tsx.
 */
import type { Person } from '../data/types';
import { avgOf, DAY, type PDream, type PPlace, type PStat } from './placeStats';
import { dayMs, type DateRange } from './periods';

/** Les personnes prêtes pour les calculs (même forme que les lieux). */
export function prepPeople(people: Person[], all: PDream[]): Map<string, PPlace> {
  const out = new Map<string, PPlace>();
  for (const p of people) {
    if (p.deleted) continue;
    out.set(p.id, { id: p.id, name: p.name || 'Sans nom', kind: p.real ? 'real' : 'imag', dates: [], first: null, last: null });
  }
  for (const d of all) for (const id of d.people) out.get(id)?.dates.push(d.t);
  for (const e of out.values()) {
    e.dates.sort((a, b) => a - b);
    e.first = e.dates[0] ?? null;
    e.last = e.dates[e.dates.length - 1] ?? null;
  }
  return out;
}

/** Du plus rêvé au moins rêvé ; à égalité, le dernier rêvé d'abord (comme la liste). */
export function personStats(cur: PDream[], people: Map<string, PPlace>): PStat[] {
  const g = new Map<string, PDream[]>();
  for (const d of cur) for (const id of d.people) if (people.has(id)) g.set(id, [...(g.get(id) ?? []), d]);
  return [...g.entries()].map(([id, ds]) => ({ e: people.get(id)!, ds, n: ds.length })).sort((a, b) => b.n - a.n || (b.e.last ?? 0) - (a.e.last ?? 0) || a.e.name.localeCompare(b.e.name));
}

const isNewIn = (e: PPlace, r: DateRange) => e.first !== null && e.first >= dayMs(r.start) && e.first <= dayMs(r.end);

export interface PersonKpis {
  met: number;
  prevMet: number | null;
  news: number;
  prevNews: number | null;
  withAny: number;
  prevWithAny: number | null;
  imagShare: number;
  prevImagShare: number | null;
  top: PStat | null;
  perDream: number;
  prevPerDream: number | null;
}

export function personKpis(cur: PDream[], prev: PDream[] | null, people: Map<string, PPlace>, r: DateRange, pr: DateRange | null): PersonKpis {
  const ids = (ds: PDream[]) => [...new Set(ds.flatMap((d) => d.people.filter((id) => people.has(id))))];
  const withAny = (ds: PDream[]) => (ds.length ? ds.filter((d) => d.people.some((id) => people.has(id))).length / ds.length : 0);
  const imag = (ds: PDream[]) => {
    const l = ids(ds);
    return l.length ? l.filter((id) => people.get(id)!.kind !== 'real').length / l.length : 0;
  };
  const per = (ds: PDream[]) => avgOf(ds.map((d) => d.people.filter((id) => people.has(id)).length)) ?? 0;
  return {
    met: ids(cur).length,
    prevMet: prev ? ids(prev).length : null,
    news: [...people.values()].filter((e) => isNewIn(e, r)).length,
    prevNews: pr ? [...people.values()].filter((e) => isNewIn(e, pr)).length : null,
    withAny: withAny(cur),
    prevWithAny: prev ? withAny(prev) : null,
    imagShare: imag(cur),
    prevImagShare: prev ? imag(prev) : null,
    top: personStats(cur, people)[0] ?? null,
    perDream: per(cur),
    prevPerDream: prev ? per(prev) : null,
  };
}

export type DreamKind = 'real' | 'mix' | 'imag';
/** Un rêve avec seulement des vraies personnes, les deux, ou seulement des imaginaires (null : personne). */
export function kindOfDream(d: PDream, people: Map<string, PPlace>): DreamKind | null {
  const ks = d.people.map((id) => people.get(id)?.kind).filter((k): k is PPlace['kind'] => !!k);
  if (!ks.length) return null;
  const r = ks.includes('real');
  const i = ks.some((k) => k !== 'real');
  return r && i ? 'mix' : r ? 'real' : 'imag';
}

/** Parts real / mix / imag des rêves avec quelqu'un, pour chaque tranche de temps. */
export function kindShares(cur: PDream[], people: Map<string, PPlace>, buckets: { start: string; end: string }[]): { n: number; real: number; mix: number; imag: number }[] {
  return buckets.map((b) => {
    const ds = cur.filter((d) => d.date >= b.start && d.date <= b.end).map((d) => kindOfDream(d, people)).filter((k): k is DreamKind => !!k);
    const n = ds.length;
    const sh = (k: DreamKind) => (n ? ds.filter((x) => x === k).length / n : 0);
    return { n, real: sh('real'), mix: sh('mix'), imag: sh('imag') };
  });
}

/** Moyennes des rêves avec seulement des vraies personnes et avec seulement des imaginaires (haltères). */
export function kindDiff(cur: PDream[], people: Map<string, PPlace>) {
  const A = cur.filter((d) => kindOfDream(d, people) === 'real');
  const B = cur.filter((d) => kindOfDream(d, people) === 'imag');
  const row = (g: (d: PDream) => number | null) => ({ real: avgOf(A.map(g)), imag: avgOf(B.map(g)) });
  return {
    nReal: A.length,
    nImag: B.length,
    mood: row((d) => d.mood),
    lucid: row((d) => d.lucid),
    clarity: row((d) => d.clarity),
    energy: row((d) => d.energy),
  };
}

/** Un retour = au moins 2 mois sans rêver de la personne. */
export const RETURN_DAYS = 60;

/** Premières fois (nouvelles personnes) et retours de la période. */
export function faceEvents(people: Map<string, PPlace>, r: DateRange) {
  const a = dayMs(r.start);
  const b = dayMs(r.end);
  const news: { e: PPlace; t: number }[] = [];
  const rets: { e: PPlace; t: number; gap: number }[] = [];
  for (const e of people.values())
    e.dates.forEach((t, i) => {
      if (t < a || t > b) return;
      if (i === 0) news.push({ e, t });
      else {
        const gap = Math.round((t - e.dates[i - 1]) / DAY);
        if (gap >= RETURN_DAYS) rets.push({ e, t, gap });
      }
    });
  return { news: news.sort((x, y) => x.t - y.t), rets: rets.sort((x, y) => x.t - y.t) };
}

/**
 * Les nuits où ils viennent : chaque rêve lié à une nuit (durée et qualité notées), coloré par la première des 4
 * personnes les plus rêvées qui y apparaît (sinon -1). Le centre = tes habitudes.
 */
export function nightQuad(st: PStat[], cur: PDream[]) {
  const L = st.slice(0, 4);
  const pts = cur
    .filter((d) => d.sleepMin !== null && d.quality !== null)
    .map((d) => ({ d, h: d.sleepMin! / 60, q: d.quality!, k: L.findIndex((x) => d.people.includes(x.e.id)) }));
  return { L, pts, gh: avgOf(pts.map((p) => p.h)) ?? 0, gq: avgOf(pts.map((p) => p.q)) ?? 0 };
}

// ---------------------------------------------------------------------------------------------
// La fiche d'une personne (page validée « Fiche d'une personne », composants Perso.dc.html et FichePerso.dc.html)
// ---------------------------------------------------------------------------------------------

/** Rêves avec cette personne, et rêves de la période sans elle. */
export const withPerson = (ds: PDream[], id: string) => ds.filter((d) => d.people.includes(id));
export const withoutPerson = (ds: PDream[], id: string) => ds.filter((d) => !d.people.includes(id));

/** Semaine par semaine (depuis le début de la période, jamais dans le futur) : combien de rêves, et la plus longue chaîne. */
export function weekChain(here: PDream[], r: DateRange, today: string) {
  const t0 = dayMs(r.start);
  const t1 = Math.min(dayMs(r.end), dayMs(today)) + DAY;
  const nW = Math.max(1, Math.ceil((t1 - t0) / (7 * DAY)));
  const on = Array.from({ length: nW }, () => 0);
  here.forEach((d) => {
    const w = Math.floor((d.t - t0) / (7 * DAY));
    if (w >= 0 && w < nW) on[w]++;
  });
  let best = 0;
  let run = 0;
  let bEnd = -1;
  on.forEach((v, w) => {
    run = v ? run + 1 : 0;
    if (run > best) {
      best = run;
      bEnd = w;
    }
  });
  return { on, best, bEnd, t0 };
}

/** Jour de la semaine (lundi = 0) × mois : combien de rêves. */
export function dayMonthGrid(here: PDream[]): number[][] {
  const g = Array.from({ length: 7 }, () => Array.from({ length: 12 }, () => 0));
  here.forEach((d) => {
    const dt = new Date(d.t);
    g[(dt.getUTCDay() + 6) % 7][dt.getUTCMonth()]++;
  });
  return g;
}

/** Les jalons : 1er, 10e, 25e, 50e, 100e, 200e rêve ensemble (date, ou null s'il n'est pas encore atteint). */
export const MILESTONES = [1, 10, 25, 50, 100, 200];
export function milestones(allHere: PDream[]): { n: number; t: number | null }[] {
  const ts = allHere.map((d) => d.t).sort((a, b) => a - b);
  return MILESTONES.map((n) => ({ n, t: ts[n - 1] ?? null }));
}

/** Part des rêves (avec une humeur) à chaque niveau d'humeur 0-5. */
export function moodShares(ds: PDream[]): number[] {
  const m = ds.filter((d) => d.mood !== null);
  return [0, 1, 2, 3, 4, 5].map((i) => (m.length ? m.filter((d) => Math.round(d.mood!) === i).length / m.length : 0));
}

/** Les lieux des rêves avec cette personne, du plus fréquent au moins fréquent. */
export function placesWith(here: PDream[], places: Map<string, PPlace>): { e: PPlace; n: number }[] {
  const c = new Map<string, number>();
  here.forEach((d) => d.places.forEach((id) => places.has(id) && c.set(id, (c.get(id) ?? 0) + 1)));
  return [...c.entries()].map(([id, n]) => ({ e: places.get(id)!, n })).sort((a, b) => b.n - a.n || a.e.name.localeCompare(b.e.name));
}

/** Part des rêves où apparaît `get` avec / sans la personne. */
export const shareOf = (ds: PDream[], f: (d: PDream) => boolean) => (ds.length ? ds.filter(f).length / ds.length : 0);

/** Les nuits avec elle·lui : qualité, énergie, humeur au réveil (de 0 à 1), avec elle·lui et sans. */
export function nightRings(here: PDream[], others: PDream[]) {
  const M: [string, (d: PDream) => number | null][] = [
    ['qualité', (d) => (d.quality === null ? null : (d.quality - 1) / 4)],
    ['énergie', (d) => (d.energy === null ? null : (d.energy - 1) / 4)],
    ['humeur au réveil', (d) => (d.wakeMood === null ? null : d.wakeMood / 5)],
  ];
  return M.map(([lab, g]) => ({ lab, v: avgOf(here.map(g)), hv: avgOf(others.map(g)) }));
}

/** Combien de rêves pour chaque valeur (genres, types), du plus fréquent au moins fréquent. */
export function countValues(ds: PDream[], get: (d: PDream) => string[]): [string, number][] {
  const c = new Map<string, number>();
  ds.forEach((d) => new Set(get(d)).forEach((x) => c.set(x, (c.get(x) ?? 0) + 1)));
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
