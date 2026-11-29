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
