/**
 * Retrouver un lieu ou une personne qui existe déjà (formulaire du rêve, demande de la personne : « je ne retrouve
 * pas mes lieux, j'ai recréé une maison qui existait déjà »). Recherche sans accents ni majuscules, et détection
 * des doublons : même nom, ou vrai lieu au même endroit.
 */
import type { Dream, Place } from './types';

/** Sans accents, sans majuscules, espaces normalisés. */
export function fold(s: string): string {
  return (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Note de ressemblance d'un nom avec ce qu'on tape (0 = rien à voir). */
export function matchScore(text: string, query: string): number {
  const t = fold(text);
  const q = fold(query);
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const words = t.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.some((w) => w.startsWith(q))) return 60;
  if (t.includes(q)) return 40;
  // Tous les mots tapés se retrouvent (« cite verre » → « La Cité de verre »).
  const qs = q.split(/[^a-z0-9]+/).filter(Boolean);
  if (qs.length > 1 && qs.every((x) => words.some((w) => w.startsWith(x)))) return 30;
  return 0;
}

/** Dernière date de rêve de chaque lieu et de chaque personne (pour proposer d'abord les plus récents). */
export function lastDreamed(dreams: Dream[]): { places: Map<string, string>; people: Map<string, string> } {
  const places = new Map<string, string>();
  const people = new Map<string, string>();
  for (const d of dreams) {
    if (d.deleted) continue;
    for (const id of d.placeIds ?? []) if ((places.get(id) ?? '') < d.dreamDate) places.set(id, d.dreamDate);
    for (const id of d.peopleIds ?? []) if ((people.get(id) ?? '') < d.dreamDate) people.set(id, d.dreamDate);
  }
  return { places, people };
}

/**
 * Les éléments qui correspondent à ce qu'on tape, les plus ressemblants d'abord, puis les derniers rêvés.
 * Sans rien taper : les derniers rêvés (puis les derniers modifiés).
 */
export function findMatches<T extends { id: string; name: string; updatedAt: string }>(list: T[], query: string, last: Map<string, string>, extra?: (x: T) => string | undefined): T[] {
  const recent = (a: T, b: T) => (last.get(b.id) ?? '').localeCompare(last.get(a.id) ?? '') || b.updatedAt.localeCompare(a.updatedAt);
  if (!fold(query)) return [...list].sort(recent);
  return list
    .map((x) => {
      const more = extra?.(x);
      return { x, s: Math.max(matchScore(x.name, query), more ? matchScore(more, query) * 0.5 : 0) };
    })
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || recent(a.x, b.x))
    .map((r) => r.x);
}

/** Même nom (sans accents ni majuscules). */
export function sameName<T extends { name: string }>(list: T[], name: string): T | undefined {
  const n = fold(name);
  return n ? list.find((x) => fold(x.name) === n) : undefined;
}

function meters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Un vrai lieu déjà enregistré au même endroit (à moins de `radius` mètres), le plus proche. */
export function realPlaceNear(places: Place[], pos: { lat: number; lon: number }, radius = 60, skipId?: string): Place | undefined {
  let best: Place | undefined;
  let bestD = radius;
  for (const p of places) {
    if (p.deleted || p.id === skipId || !p.real || p.kind !== 'place' || p.lat === undefined || p.lon === undefined) continue;
    const d = meters(pos, { lat: p.lat, lon: p.lon });
    if (d <= bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
