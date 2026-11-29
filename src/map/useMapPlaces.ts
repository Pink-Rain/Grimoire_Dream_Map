import { useMemo } from 'react';
import { appStore, useStoreVersion } from '../data/appStore';
import type { Place } from '../data/types';
import { placeAncestry, type AreaNode } from './cluster';
import { iconBody } from './icons';

/** Ce que la page de la carte reçoit pour chaque lieu. */
export interface MapPlace {
  id: string;
  name: string;
  lat: number;
  lon: number;
  size: number;
  layer: number;
  real: boolean;
  kind: 'place' | 'vehicle';
  icon: string;
  colors: string[];
  draggable: boolean;
  /** Zones dont le lieu fait partie (pays → … → lui-même), pour les regroupements au dézoom. Vide pour un véhicule. */
  groups: AreaNode[];
  /** Continents : terre (par défaut), île, ou dans l'eau. */
  terrain: 'land' | 'island' | 'water' | 'shore';
  /** Rivage : côté de l'eau (degrés), null = automatique. */
  shoreDir?: number | null;
  /** Rivière (lieu Eau) : source, embouchure, cours dessiné. */
  river?: { fromId?: string | null; toId?: string | null; points?: [number, number][] };
  /** Nombre de rêves faits ici (le lieu le plus rêvé donne son nom aux terres imaginaires). */
  dreams: number;
  /** Vrais lieux : région et pays (pour nommer les terres : « Terres d'Occitanie »). */
  region?: string;
  country?: string;
  /** Véhicule : son trajet ([lat, lon]…) ; la carte le fait voyager dessus, d'après l'heure. */
  path?: [number, number][];
}

/**
 * Prépare les lieux pour la carte : couleurs d'aquarelle (couleurs des rêves où le lieu apparaît, les plus
 * récents d'abord), trajet des véhicules (la carte les fait voyager dessus, voir scripts/map/runtime.js).
 */
export function useMapPlaces(filterDreamId?: string | null, dragId?: string | null): MapPlace[] {
  const version = useStoreVersion();

  return useMemo(() => {
    const dreams = appStore.list('dreams').sort((a, b) => b.dreamDate.localeCompare(a.dreamDate));
    const colorsByPlace = new Map<string, string[]>();
    const dreamCount = new Map<string, number>();
    for (const d of dreams) {
      for (const pid of d.placeIds ?? []) {
        dreamCount.set(pid, (dreamCount.get(pid) ?? 0) + 1);
        const list = colorsByPlace.get(pid) ?? [];
        for (const c of d.colors ?? []) if (!list.includes(c) && list.length < 4) list.push(c);
        colorsByPlace.set(pid, list);
      }
    }
    const onlyIds = filterDreamId ? new Set(appStore.get('dreams', filterDreamId)?.placeIds ?? []) : null;
    const all = appStore.list('places');
    const byId = new Map(all.map((p) => [p.id, p]));
    const get = (id: string) => byId.get(id);
    const out: MapPlace[] = [];
    const toMap = (p: Place, lat: number, lon: number): MapPlace => {
      const groups = p.kind === 'place' ? placeAncestry(p, get) : [];
      const zone = (level: string) => (p.real ? groups.find((n) => n.key.startsWith(level + ':'))?.label : undefined);
      return {
      id: p.id,
      name: p.name,
      lat,
      lon,
      size: p.size,
      layer: p.layer ?? 0,
      real: p.real,
      kind: p.kind,
      icon: iconBody(p.icon),
      // (v13) couleur fixée dans la fiche du lieu, sinon les couleurs de ses rêves
      colors: p.stainColor ? [p.stainColor] : colorsByPlace.get(p.id) ?? [],
      // On ne peut déplacer un lieu imaginaire qu'après avoir touché son bouton « glisser » (évite les erreurs).
      draggable: p.kind === 'place' && !p.real && p.id === dragId,
      groups,
      terrain: p.terrain ?? 'land',
      shoreDir: p.terrain === 'shore' ? (p.shoreDir ?? null) : undefined,
      river: p.terrain === 'water' && p.river ? p.river : undefined,
      dreams: dreamCount.get(p.id) ?? 0,
      region: zone('state'),
      country: zone('country'),
    };
    };
    for (const p of all) {
      if (onlyIds && !onlyIds.has(p.id)) continue;
      if (p.kind === 'vehicle') {
        // Trajet dessiné à la main, sinon la ligne entre les deux lieux.
        const drawn = p.route?.points;
        let path: [number, number][] | null = drawn && drawn.length >= 2 ? drawn : null;
        if (!path) {
          const a = p.route ? byId.get(p.route.fromId) : undefined;
          const b = p.route ? byId.get(p.route.toId) : undefined;
          if (!a || !b || a.lat === undefined || a.lon === undefined || b.lat === undefined || b.lon === undefined) continue;
          path = [
            [a.lat, a.lon],
            [b.lat, b.lon],
          ];
        }
        out.push({ ...toMap(p, path[0][0], path[0][1]), path });
      } else if (p.lat !== undefined && p.lon !== undefined) {
        out.push(toMap(p, p.lat, p.lon));
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, filterDreamId, dragId]);
}
