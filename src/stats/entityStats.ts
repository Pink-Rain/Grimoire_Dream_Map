/**
 * Calculs des statistiques « Lieux » et « Personnes » (sans interface). Les deux onglets marchent pareil :
 * une liste de tous les lieux (ou personnes), une vue « Tout » et une fiche par lieu / personne.
 * C'est ici (et seulement ici) qu'on croise les lieux et les personnes avec le reste des rêves.
 */
import type { Person, Place } from '../data/types';
import { colorName, dimCategories, MOOD_LEVEL_IMAGES, type Cat, type SDream } from './dreamStats';
import { addDays, daysBetween, eachMonth, inRange, monthEnd, monthStart, MONTHS_SHORT, type DateRange } from './periods';

export type EntityKind = 'places' | 'people';
export type EntityType = 'real' | 'imaginary' | 'vehicle';

/** Un lieu ou une personne, réduit à ce qui sert aux statistiques. */
export interface Entity {
  id: string;
  name: string;
  type: EntityType;
  /** Dessin du lieu (game-icons) ; absent pour une personne. */
  icon?: string;
}

export function placeEntities(places: Place[]): Entity[] {
  return places.filter((p) => !p.deleted).map((p) => ({ id: p.id, name: p.name || 'Sans nom', type: p.kind === 'vehicle' ? 'vehicle' : p.real ? 'real' : 'imaginary', icon: p.icon }));
}

export function personEntities(people: Person[]): Entity[] {
  return people.filter((p) => !p.deleted).map((p) => ({ id: p.id, name: p.name || 'Sans nom', type: p.real ? 'real' : 'imaginary' }));
}

const avg = (vals: (number | null)[]): number | null => {
  const v = vals.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Les ids (lieux ou personnes) d'un rêve, sans doublon. */
export function idsOf(d: SDream, kind: EntityKind): string[] {
  return [...new Set(kind === 'places' ? d.placeIds : d.peopleIds)];
}

// ---------------------------------------------------------------------------------------------
// La liste
// ---------------------------------------------------------------------------------------------

export interface EntityRow extends Entity {
  /** Rêves de la période où il apparaît. */
  n: number;
  ids: string[];
  /** Dernière fois rêvé (toutes périodes), AAAA-MM-JJ ; null = jamais. */
  last: string | null;
  /** Première fois rêvé (toutes périodes). */
  first: string | null;
  /** Nombre de rêves, toutes périodes. */
  total: number;
}

/** Usage de chaque lieu / personne : rêves de la période (`cur`) et dates sur tous les rêves (`all`). */
export function entityRows(entities: Entity[], kind: EntityKind, all: SDream[], cur: SDream[]): EntityRow[] {
  const rows = new Map<string, EntityRow>(entities.map((e) => [e.id, { ...e, n: 0, ids: [], last: null, first: null, total: 0 }]));
  for (const d of all)
    for (const id of idsOf(d, kind)) {
      const r = rows.get(id);
      if (!r) continue;
      r.total++;
      if (!r.first || d.date < r.first) r.first = d.date;
      if (!r.last || d.date > r.last) r.last = d.date;
    }
  for (const d of cur)
    for (const id of idsOf(d, kind)) {
      const r = rows.get(id);
      if (!r) continue;
      r.n++;
      r.ids.push(d.id);
    }
  return [...rows.values()];
}

export type EntitySort = 'count' | 'recent' | 'alpha';
export type EntityFilter = 'all' | EntityType;

const byName = (a: EntityRow, b: EntityRow) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
const byLast = (a: EntityRow, b: EntityRow) => (b.last ?? '').localeCompare(a.last ?? '');

/**
 * Du plus rêvé au moins rêvé ; à égalité, le dernier rêvé au-dessus (demande de la personne).
 * « Récents » : le dernier rêvé d'abord. « A → Z » : ordre alphabétique.
 */
export function sortRows(rows: EntityRow[], sort: EntitySort): EntityRow[] {
  const out = [...rows];
  if (sort === 'alpha') return out.sort(byName);
  if (sort === 'recent') return out.sort((a, b) => byLast(a, b) || b.n - a.n || byName(a, b));
  return out.sort((a, b) => b.n - a.n || byLast(a, b) || b.total - a.total || byName(a, b));
}

/** Sans accents ni majuscules. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

export function filterRows(rows: EntityRow[], query: string, filter: EntityFilter): EntityRow[] {
  const q = fold(query);
  return rows.filter((r) => (filter === 'all' || r.type === filter) && (!q || fold(r.name).includes(q)));
}

// ---------------------------------------------------------------------------------------------
// Vue « Tout »
// ---------------------------------------------------------------------------------------------

export interface Overview {
  /** Lieux / personnes rêvés sur la période. */
  used: number;
  byType: Record<EntityType, number>;
  /** Apparus pour la première fois sur la période. */
  discovered: number;
  /** Rêvés au moins deux fois sur la période. */
  recurring: number;
  /** Rêves de la période avec au moins un lieu / une personne. */
  withAny: number;
  dreams: number;
  /** Moyenne par rêve (parmi les rêves qui en ont au moins un). */
  perDream: number;
}

export function overview(rows: EntityRow[], kind: EntityKind, cur: SDream[], range: DateRange): Overview {
  const used = rows.filter((r) => r.n > 0);
  const byType: Record<EntityType, number> = { real: 0, imaginary: 0, vehicle: 0 };
  for (const r of used) byType[r.type]++;
  const known = new Set(rows.map((r) => r.id));
  const counts = cur.map((d) => idsOf(d, kind).filter((id) => known.has(id)).length);
  const withAny = counts.filter((c) => c > 0);
  return {
    used: used.length,
    byType,
    discovered: used.filter((r) => r.first && inRange(r.first, range)).length,
    recurring: used.filter((r) => r.n >= 2).length,
    withAny: withAny.length,
    dreams: cur.length,
    perDream: withAny.length ? withAny.reduce((a, b) => a + b, 0) / withAny.length : 0,
  };
}

export interface TimeBucket {
  label: string;
  /** Lieux / personnes rêvés pour la première fois dans ce mois. */
  fresh: number;
  /** Déjà rêvés avant, revenus dans ce mois. */
  back: number;
  freshIds: string[];
  dreamIds: string[];
  future: boolean;
}

/** Découpage de la période : par semaine (un mois), par mois (jusqu'à 12), sinon par année. */
export function buckets(range: DateRange): { label: string; start: string; end: string }[] {
  const months = eachMonth(range);
  if (months.length === 1) {
    const out: { label: string; start: string; end: string }[] = [];
    for (let d = range.start; d <= range.end; d = addDays(d, 7)) {
      const end = addDays(d, 6) < range.end ? addDays(d, 6) : range.end;
      out.push({ label: `${Number(d.slice(8))}-${Number(end.slice(8))}`, start: d, end });
    }
    return out;
  }
  if (months.length <= 12) return months.map(({ y, m }) => ({ label: MONTHS_SHORT[m], start: monthStart(y, m), end: monthEnd(y, m) }));
  const years: { label: string; start: string; end: string }[] = [];
  for (let y = Number(range.start.slice(0, 4)); y <= Number(range.end.slice(0, 4)); y++) years.push({ label: String(y), start: `${y}-01-01`, end: `${y}-12-31` });
  return years;
}

/** Par semaine / mois / année : nouveaux venus (rêvés pour la première fois) et retours. */
export function discoveries(rows: EntityRow[], kind: EntityKind, cur: SDream[], range: DateRange, today: string): TimeBucket[] {
  const firstOf = new Map(rows.map((r) => [r.id, r.first]));
  return buckets(range).map((r) => {
    const ds = cur.filter((d) => inRange(d.date, r));
    const fresh = new Set<string>();
    const back = new Set<string>();
    for (const d of ds)
      for (const id of idsOf(d, kind)) {
        const f = firstOf.get(id);
        if (!f) continue;
        if (inRange(f, r)) fresh.add(id);
        else back.add(id);
      }
    return { label: r.label, fresh: fresh.size, back: back.size, freshIds: [...fresh], dreamIds: ds.filter((d) => idsOf(d, kind).some((id) => firstOf.has(id))).map((d) => d.id), future: r.start > today };
  });
}

/** Ses rêves par semaine / mois / année de la période (pour la fiche). */
export function timeline(dreams: SDream[], range: DateRange, today: string): { label: string; n: number; mood: number | null; ids: string[]; future: boolean }[] {
  return buckets(range).map((r) => {
    const ds = dreams.filter((d) => inRange(d.date, r));
    return { label: r.label, n: ds.length, mood: avg(ds.map((d) => d.mood)), ids: ds.map((d) => d.id), future: r.start > today };
  });
}

/** Rêves de la période selon le nombre de lieux / personnes : 0, 1, 2, 3, 4 et +, avec l'humeur moyenne. */
export function crowd(kind: EntityKind, cur: SDream[], known: Set<string>): { label: string; n: number; mood: number | null; ids: string[] }[] {
  const labels = ['aucun', '1', '2', '3', '4 et +'];
  const b = labels.map((label) => ({ label, n: 0, moods: [] as number[], ids: [] as string[] }));
  for (const d of cur) {
    const c = Math.min(4, idsOf(d, kind).filter((id) => known.has(id)).length);
    b[c].n++;
    b[c].ids.push(d.id);
    if (d.mood !== null) b[c].moods.push(d.mood);
  }
  return b.map((x) => ({ label: x.label, n: x.n, ids: x.ids, mood: x.moods.length ? x.moods.reduce((p, q) => p + q, 0) / x.moods.length : null }));
}

export type EntityScale = 'humeur' | 'lucidite' | 'clarte';
export const ENTITY_SCALE_RANGE: Record<EntityScale, [number, number]> = { humeur: [0, 5], lucidite: [0, 5], clarte: [1, 5] };

export function entityScale(d: SDream, s: EntityScale): number | null {
  return s === 'humeur' ? d.mood : s === 'lucidite' ? d.lucidity : d.clarity;
}

export interface EntityMean {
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

/** Humeur / lucidité / clarté moyenne des rêves de chacun des lieux / personnes les plus rêvés (au moins 2 rêves notés). */
export function meanByEntity(rows: EntityRow[], kind: EntityKind, cur: SDream[], scale: EntityScale, max = 8): EntityMean[] {
  const out: EntityMean[] = [];
  for (const r of sortRows(rows, 'count')) {
    if (out.length >= max) break;
    const ds = cur.filter((d) => idsOf(d, kind).includes(r.id) && entityScale(d, scale) !== null);
    if (ds.length < 2) continue;
    const vals = ds.map((d) => entityScale(d, scale)!).sort((a, b) => a - b);
    out.push({ cat: { key: r.id, label: r.name }, n: vals.length, avg: vals.reduce((a, b) => a + b, 0) / vals.length, q1: quantile(vals, 0.25), q3: quantile(vals, 0.75), ids: ds.map((d) => d.id) });
  }
  return out;
}

/** Les duos qui reviennent ensemble dans les mêmes rêves (au moins 2 fois). */
export function pairs(rows: EntityRow[], kind: EntityKind, cur: SDream[], max = 6): { a: EntityRow; b: EntityRow; n: number; ids: string[] }[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const acc = new Map<string, string[]>();
  for (const d of cur) {
    const ids = idsOf(d, kind)
      .filter((id) => byId.has(id))
      .sort();
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const k = ids[i] + '|' + ids[j];
        acc.set(k, [...(acc.get(k) ?? []), d.id]);
      }
  }
  return [...acc.entries()]
    .filter(([, ids]) => ids.length >= 2)
    .map(([k, ids]) => {
      const [a, b] = k.split('|');
      return { a: byId.get(a)!, b: byId.get(b)!, n: ids.length, ids };
    })
    .sort((x, y) => y.n - x.n || x.a.name.localeCompare(y.a.name))
    .slice(0, max);
}

// ---------------------------------------------------------------------------------------------
// Fiche d'un lieu / d'une personne
// ---------------------------------------------------------------------------------------------

export interface Compare {
  scale: EntityScale;
  /** Moyenne dans ses rêves. */
  here: number | null;
  /** Moyenne dans les autres rêves de la période. */
  others: number | null;
  n: number;
}

export interface Companion {
  id: string;
  name: string;
  type: EntityType;
  icon?: string;
  n: number;
  ids: string[];
}

export interface EntityDetail {
  dreams: SDream[];
  /** Tous ses rêves (toutes périodes). */
  total: number;
  first: string | null;
  last: string | null;
  /** Rang parmi les plus rêvés de la période (1 = le plus rêvé), null s'il n'est pas rêvé sur la période. */
  rank: number | null;
  /** Écart moyen entre deux rêves, en jours (toutes périodes), null avec moins de 2 rêves. */
  gap: number | null;
  /** Part des rêves de la période où il apparaît. */
  share: number;
  compare: Compare[];
  moods: { level: number; n: number; ids: string[] }[];
  /** Émotions de ses rêves, avec l'écart à l'habitude (lift : 1 = comme d'habitude). */
  emotions: { label: string; n: number; lift: number; ids: string[] }[];
  colors: { hex: string; name: string; n: number; ids: string[] }[];
  tags: { label: string; n: number; ids: string[] }[];
  /** Autres lieux / personnes du même onglet vus dans les mêmes rêves. */
  sameKind: Companion[];
  /** L'autre onglet : les personnes de ce lieu, ou les lieux de cette personne. */
  otherKind: Companion[];
}

function companions(dreams: SDream[], kind: EntityKind, entities: Map<string, Entity>, skip: string | null, max: number): Companion[] {
  const acc = new Map<string, string[]>();
  for (const d of dreams)
    for (const id of idsOf(d, kind)) {
      if (id === skip || !entities.has(id)) continue;
      acc.set(id, [...(acc.get(id) ?? []), d.id]);
    }
  return [...acc.entries()]
    .map(([id, ids]) => ({ ...entities.get(id)!, n: ids.length, ids }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, max);
}

export function entityDetail(
  id: string,
  kind: EntityKind,
  all: SDream[],
  cur: SDream[],
  rows: EntityRow[],
  places: Entity[],
  people: Entity[],
): EntityDetail {
  const has = (d: SDream) => idsOf(d, kind).includes(id);
  const mine = cur.filter(has);
  const others = cur.filter((d) => !has(d));
  const ever = all.filter(has);
  const row = rows.find((r) => r.id === id);
  const ranked = sortRows(
    rows.filter((r) => r.n > 0),
    'count',
  );
  const pos = ranked.findIndex((r) => r.id === id);
  const dates = [...new Set(ever.map((d) => d.date))].sort();
  const gap = dates.length >= 2 ? daysBetween(dates[0], dates[dates.length - 1]) / (dates.length - 1) : null;

  const compare: Compare[] = (['humeur', 'lucidite', 'clarte'] as EntityScale[]).map((scale) => ({
    scale,
    here: avg(mine.map((d) => entityScale(d, scale))),
    others: avg(others.map((d) => entityScale(d, scale))),
    n: mine.filter((d) => entityScale(d, scale) !== null).length,
  }));

  const moods = MOOD_LEVEL_IMAGES.map((_, level) => {
    const ds = mine.filter((d) => d.mood === level);
    return { level, n: ds.length, ids: ds.map((d) => d.id) };
  });

  // Émotions : part dans ses rêves / part dans tous les rêves de la période.
  const emoCats = dimCategories(mine, 'emotions', 8);
  const emotions = emoCats
    .map((c) => {
      const ds = mine.filter((d) => d.emotions.includes(c.label));
      const shareHere = ds.length / (mine.length || 1);
      const shareAll = cur.filter((d) => d.emotions.includes(c.label)).length / (cur.length || 1);
      return { label: c.label, n: ds.length, lift: shareAll ? shareHere / shareAll : 1, ids: ds.map((d) => d.id) };
    })
    .sort((a, b) => b.n - a.n || b.lift - a.lift);

  const colorMap = new Map<string, string[]>();
  for (const d of mine) for (const c of d.colors) colorMap.set(c, [...(colorMap.get(c) ?? []), d.id]);
  const colors = [...colorMap.entries()].map(([hex, ids]) => ({ hex, name: colorName(hex), n: ids.length, ids })).sort((a, b) => b.n - a.n);

  const tagMap = new Map<string, string[]>();
  for (const d of mine) for (const t of [...d.tags, ...d.genres, ...d.ambiances]) tagMap.set(t, [...(tagMap.get(t) ?? []), d.id]);
  const tags = [...tagMap.entries()]
    .map(([label, ids]) => ({ label, n: ids.length, ids }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
    .slice(0, 12);

  const same = kind === 'places' ? places : people;
  const other = kind === 'places' ? people : places;
  return {
    dreams: mine,
    total: row?.total ?? ever.length,
    first: row?.first ?? dates[0] ?? null,
    last: row?.last ?? dates[dates.length - 1] ?? null,
    rank: pos >= 0 ? pos + 1 : null,
    gap,
    share: cur.length ? mine.length / cur.length : 0,
    compare,
    moods,
    emotions,
    colors,
    tags,
    sameKind: companions(mine, kind, new Map(same.map((e) => [e.id, e])), id, 6),
    otherKind: companions(mine, kind === 'places' ? 'people' : 'places', new Map(other.map((e) => [e.id, e])), null, 6),
  };
}
