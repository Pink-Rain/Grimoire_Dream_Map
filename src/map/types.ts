import type { MapPlace } from './useMapPlaces';

export interface DreamMapProps {
  places: MapPlace[];
  selectedId: string | null;
  /** Centrer sur un lieu : changer l'objet (n) pour relancer. */
  focus?: { id: string; n: number } | null;
  /** Changer ce nombre pour recadrer sur tous les lieux. */
  fitSignal?: number;
  onSelect: (id: string | null) => void;
  onMove: (id: string, lat: number, lon: number) => void;
  /** Trajet d'un véhicule à montrer (pointillés), et mode « dessiner le trajet » : chaque touche ajoute un point. */
  route?: [number, number][] | null;
  drawing?: boolean;
  onTap?: (lat: number, lon: number) => void;
  /** Noms donnés à la main aux terres et aux eaux (sinon, la carte les nomme toute seule). */
  areas?: { id: string; kind: 'land' | 'water'; placeId?: string; autoName?: string; name: string; createdAt: string }[];
  /** Coups de pinceau (terre, eau, gomme), dans l'ordre. */
  strokes?: { id: string; mode: 'land' | 'water' | 'erase'; points: [number, number][]; radius: number; createdAt: string }[];
  onStroke?: (s: { mode: 'land' | 'water' | 'erase'; points: [number, number][]; radius: number }) => void;
  /** « Annuler » du pinceau : retirer le dernier coup. */
  onStrokeUndo?: () => void;
  /** Toucher le nom d'une terre ou d'une eau : pour le renommer. */
  onArea?: (a: { kind: 'land' | 'water'; placeId?: string; autoName: string; name: string; areaId: string | null }) => void;
}
