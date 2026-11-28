/**
 * Regroupement des lieux au dézoom.
 *
 * Chaque lieu a une « ascendance » : la liste des zones dont il fait partie, du plus large au plus précis,
 * en finissant par lui-même. Vrai lieu : pays → région → département → ville → quartier (trouvés par la
 * recherche). Lieu imaginaire : l'ascendance du lieu dont il fait partie (`parentId`, ou deviné depuis
 * « dans X » / « au nord de X »), puis lui-même. Lieu imaginaire sans parent : « Terres rêvées ».
 *
 * La carte (scripts/map/runtime.js) regroupe deux lieux qui se chevauchent sous leur zone commune la plus
 * précise, en commençant par les zones les plus précises : on passe ainsi proprement de la ville au
 * département, à la région, au pays.
 */
import type { Place, PlaceAdmin } from '../data/types';

export const ADMIN_LEVELS = ['district', 'city', 'county', 'state', 'country'] as const;
type AdminLevel = (typeof ADMIN_LEVELS)[number];
const RANK: Record<AdminLevel, number> = { country: 0, state: 1, county: 2, city: 3, district: 4 };

/** Une zone de l'ascendance d'un lieu. */
export interface AreaNode {
  /** Identifiant de la zone : deux lieux de la même ville ont le même. */
  key: string;
  /** Nom affiché sur le regroupement. */
  label: string;
  /** Précision : plus grand = plus précis (pays 0 … quartier 4, puis les lieux). */
  rank: number;
  /** Zone « géographique » (ville, région…) : nom écrit en petites capitales. */
  area: boolean;
  /** Si la zone est un lieu de la carte (Montpellier, la Cité de verre…) : son id. */
  placeId?: string;
}

export const DREAMLANDS: AreaNode = { key: 'dreamlands', label: 'Terres rêvées', rank: 0, area: true };

/** Comparaison des noms : sans accents, sans majuscules (« Hérault » = « herault »). */
export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Zones d'un vrai lieu, du pays au quartier. */
export function adminPath(admin: PlaceAdmin | undefined): AreaNode[] {
  if (!admin) return [];
  const country = normName(admin.country ?? '');
  const out: AreaNode[] = [];
  for (const level of [...ADMIN_LEVELS].reverse()) {
    const v = admin[level]?.trim();
    if (!v) continue;
    out.push({ key: `${level}:${country}:${normName(v)}`, label: v, rank: RANK[level], area: true });
  }
  return out;
}

type PlaceLike = Pick<Place, 'id' | 'name' | 'kind' | 'real' | 'relation' | 'parentId' | 'admin' | 'address' | 'deleted'>;

/**
 * Lieu dont celui-ci fait partie : choisi (`parentId`), ou deviné depuis sa position :
 * « dans X » → X ; « au nord de X » (ou sud, est, ouest, près de) → le parent de X.
 */
export function effectiveParentId(p: PlaceLike, byId: (id: string) => PlaceLike | undefined, depth = 0): string | null {
  if (p.parentId !== undefined) return p.parentId && usable(byId(p.parentId)) ? p.parentId : null;
  const ref = p.relation ? byId(p.relation.placeId) : undefined;
  if (!usable(ref) || depth > 30) return null;
  return p.relation!.dir === 'in' ? ref.id : effectiveParentId(ref, byId, depth + 1);
}

function usable(p: PlaceLike | undefined): p is PlaceLike {
  return !!p && !p.deleted && p.kind === 'place';
}

/**
 * Ascendance d'un lieu, du plus large au plus précis, terminée par le lieu lui-même.
 * Un vrai lieu qui EST une zone (le lieu « Montpellier ») se confond avec cette zone.
 */
export function placeAncestry(p: PlaceLike, byId: (id: string) => PlaceLike | undefined, seen: Set<string> = new Set()): AreaNode[] {
  if (seen.has(p.id) || seen.size > 30) return [selfNode(p, [])];
  seen.add(p.id);
  let above: AreaNode[];
  if (p.real) {
    const path = adminPath(p.admin ?? adminFromAddress(p.name, p.address));
    // Le lieu « Montpellier » est la zone « ville de Montpellier » elle-même.
    const name = normName(p.name);
    for (let i = path.length - 1; i >= 0; i--) {
      if (normName(path[i].label) === name) return [...path.slice(0, i), { ...path[i], placeId: p.id }];
    }
    above = path;
  } else {
    const parentId = effectiveParentId(p, byId);
    const parent = parentId ? byId(parentId) : undefined;
    const ref = p.parentId === undefined && !parent && p.relation ? byId(p.relation.placeId) : undefined;
    if (parent) above = placeAncestry(parent, byId, seen);
    else if (usable(ref)) above = placeAncestry(ref, byId, seen).slice(0, -1); // « au nord de X » : à côté de X, dans la même zone
    else above = [];
    if (!above.length) above = [DREAMLANDS];
  }
  return [...above, selfNode(p, above)];
}

function selfNode(p: PlaceLike, above: AreaNode[]): AreaNode {
  const last = above[above.length - 1];
  return { key: `place:${p.id}`, label: p.name, rank: Math.max(5, (last?.rank ?? 0) + 1), area: false, placeId: p.id };
}

/** Zone commune la plus précise de deux ascendances (ou null). Même logique dans scripts/map/runtime.js. */
export function commonNode(a: AreaNode[], b: AreaNode[]): AreaNode | null {
  let best: AreaNode | null = null;
  for (const n of a) {
    if (best && n.rank <= best.rank) continue;
    if (b.some((m) => m.key === n.key)) best = n;
  }
  return best;
}

/** Zone commune la plus précise à tous ces vrais lieux, ou null. */
export function commonArea(admins: (PlaceAdmin | undefined)[]): string | null {
  const list = admins.filter((a): a is PlaceAdmin => !!a);
  if (list.length < 2) return null;
  let common = adminPath(list[0]);
  for (const a of list.slice(1)) {
    const path = adminPath(a);
    common = common.filter((n) => path.some((m) => m.key === n.key));
  }
  return common.length ? common[common.length - 1].label : null;
}

/** Pour les anciens lieux sans détails : on devine depuis l'adresse « …, Hérault, Occitanie, France ». */
export function adminFromAddress(name: string, address: string | undefined): PlaceAdmin {
  const parts = (address ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const out: PlaceAdmin = {};
  if (parts.length) out.country = parts[parts.length - 1];
  if (parts.length >= 2) out.state = parts[parts.length - 2];
  if (parts.length >= 3) out.county = parts[parts.length - 3];
  if (parts.length >= 4) out.city = parts[parts.length - 4];
  else if (parts.length <= 2) out.city = name;
  return out;
}
