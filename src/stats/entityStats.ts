/**
 * Liste des onglets « Lieux » et « Personnes » des statistiques (sans interface) : usage de chaque lieu / personne,
 * tri, filtres. Le contenu de « Tout » et des fiches sera choisi par la personne (pas encore fait).
 */
import type { Person, Place } from '../data/types';
import type { SDream } from './dreamStats';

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
