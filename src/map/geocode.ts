/**
 * Recherche de vrais lieux (nom → coordonnées) avec OpenStreetMap, gratuitement :
 * Photon (komoot) en priorité, Nominatim en secours. Aucune carte n'est affichée : on garde juste
 * le nom, l'adresse et les coordonnées.
 */
import type { PlaceAdmin } from '../data/types';

export interface GeoResult {
  name: string;
  address: string;
  lat: number;
  lon: number;
  osmKey?: string;
  osmType?: string;
  /** Quartier, ville, département, région, pays. */
  admin?: PlaceAdmin;
}

const CITY_TYPES = ['city', 'town', 'village', 'hamlet', 'municipality'];

function clean(a: PlaceAdmin): PlaceAdmin {
  const out: PlaceAdmin = {};
  for (const k of ['district', 'city', 'county', 'state', 'country'] as const) if (a[k]) out[k] = a[k];
  return out;
}

type Fetch = typeof fetch;

/**
 * Sur téléphone, les services de cartes gratuits demandent que l'app se présente (sinon ils refusent : erreur 403).
 * Dans un navigateur, c'est le navigateur qui s'en charge. Rien de personnel : juste le nom de l'app et son site.
 */
const isNative = typeof navigator !== 'undefined' && (navigator as { product?: string }).product === 'ReactNative';
function geoHeaders(): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json' };
  if (isNative) h['User-Agent'] = 'GrimoireDreamMap/1.0 (https://pink-rain.github.io/Grimoire_Dream_Map/)';
  return h;
}

export async function searchPlaces(query: string, fetchImpl: Fetch = fetch): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  let photonError = '';
  try {
    const r = await searchPhoton(q, fetchImpl);
    if (r.length) return r;
  } catch (e) {
    photonError = e instanceof Error ? e.message : String(e);
  }
  try {
    return await searchNominatim(q, fetchImpl);
  } catch (e) {
    // Les deux services ont échoué : on garde les deux raisons, pour pouvoir comprendre.
    throw new Error([photonError, e instanceof Error ? e.message : String(e)].filter(Boolean).join(' · '));
  }
}

function uniqueJoin(parts: (string | undefined)[]): string {
  const out: string[] = [];
  for (const p of parts) if (p && !out.includes(p)) out.push(p);
  return out.join(', ');
}

export async function searchPhoton(q: string, fetchImpl: Fetch = fetch): Promise<GeoResult[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=fr&limit=8`;
  const res = await fetchImpl(url, { headers: geoHeaders() });
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const data = await res.json();
  const out: GeoResult[] = [];
  for (const f of data.features ?? []) {
    const p = f.properties ?? {};
    const [lon, lat] = f.geometry?.coordinates ?? [];
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.city || q;
    const address = uniqueJoin([p.street && p.name ? p.street : undefined, p.city !== name ? p.city : undefined, p.county, p.state, p.country]);
    const type: string = p.osm_value ?? p.type;
    const admin = clean({
      district: p.district ?? (['suburb', 'quarter', 'neighbourhood'].includes(type) ? p.name : undefined),
      city: p.city ?? (CITY_TYPES.includes(type) ? p.name : undefined),
      county: p.county ?? (type === 'county' ? p.name : undefined),
      state: p.state ?? (type === 'state' ? p.name : undefined),
      country: p.country ?? (type === 'country' ? p.name : undefined),
    });
    out.push({ name, address, lat, lon, osmKey: p.osm_key, osmType: p.type === 'other' ? p.osm_value : p.osm_value ?? p.type, admin });
  }
  return dedupe(out);
}

export async function searchNominatim(q: string, fetchImpl: Fetch = fetch): Promise<GeoResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=8&accept-language=fr&addressdetails=1`;
  const res = await fetchImpl(url, { headers: geoHeaders() });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const data = await res.json();
  return dedupe(
    (data as any[]).map((r) => {
      const display: string = r.display_name ?? '';
      const name: string = r.name || display.split(',')[0] || q;
      return {
        name,
        address: display.split(',').slice(1).map((s) => s.trim()).filter(Boolean).join(', '),
        lat: Number(r.lat),
        lon: Number(r.lon),
        osmKey: r.category,
        osmType: r.addresstype || r.type,
        admin: nominatimAdmin(r.address),
      };
    }),
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function nominatimAdmin(a: any): PlaceAdmin {
  return clean({
    district: a?.suburb ?? a?.quarter ?? a?.neighbourhood,
    city: a?.city ?? a?.town ?? a?.village ?? a?.municipality,
    county: a?.county,
    state: a?.state,
    country: a?.country,
  });
}

/**
 * Quartier, ville, département, région, pays d'un vrai lieu, d'après ses coordonnées (pour les lieux créés
 * avant qu'on les retienne). On demande à la précision de sa taille : une ville n'a pas de quartier.
 */
export async function reverseAdmin(lat: number, lon: number, size: number, fetchImpl: Fetch = fetch): Promise<PlaceAdmin> {
  const zoom = size >= 7 ? 5 : size >= 6 ? 8 : size >= 5 ? 10 : size >= 4 ? 13 : 18;
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&zoom=${zoom}&format=jsonv2&accept-language=fr&addressdetails=1`;
  const res = await fetchImpl(url, { headers: geoHeaders() });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const data = await res.json();
  return nominatimAdmin(data?.address);
}

function dedupe(list: GeoResult[]): GeoResult[] {
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = `${r.name}|${r.address}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
