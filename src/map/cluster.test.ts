import { describe, expect, it } from 'vitest';
import type { Place } from '../data/types';
import { adminFromAddress, commonArea, commonNode, effectiveParentId, placeAncestry } from './cluster';

const comedie = { district: 'Écusson', city: 'Montpellier', county: 'Hérault', state: 'Occitanie', country: 'France' };
const gare = { district: 'Gares', city: 'Montpellier', county: 'Hérault', state: 'Occitanie', country: 'France' };
const villefranche = { city: 'Villefranche-de-Rouergue', county: 'Aveyron', state: 'Occitanie', country: 'France' };
const paris = { city: 'Paris', county: 'Paris', state: 'Île-de-France', country: 'France' };

function place(id: string, extra: Partial<Place>): Place {
  return { id, name: id, kind: 'place', real: false, icon: 'house', size: 3, createdAt: '', updatedAt: '', deleted: false, ...extra } as Place;
}
function world(list: Place[]) {
  const m = new Map(list.map((p) => [p.id, p]));
  const get = (id: string) => m.get(id);
  return { get, path: (id: string) => placeAncestry(m.get(id)!, get) };
}

describe('regroupement au dézoom', () => {
  it('prend la zone commune la plus précise', () => {
    expect(commonArea([comedie, gare])).toBe('Montpellier');
    expect(commonArea([comedie, villefranche])).toBe('Occitanie');
    expect(commonArea([comedie, villefranche, paris])).toBe('France');
    expect(commonArea([comedie])).toBeNull();
    expect(commonArea([comedie, { country: 'Japon' }])).toBeNull();
  });
  it('reconnaît la même ville même si un niveau manque, et malgré les accents', () => {
    const w = world([
      place('a', { real: true, admin: comedie }),
      place('b', { real: true, admin: { city: 'Montpellier', state: 'Occitanie', country: 'France' } }),
      place('c', { real: true, admin: { city: 'Montpellier', county: 'Herault', state: 'Occitanie', country: 'France' } }),
    ]);
    expect(commonNode(w.path('a'), w.path('b'))?.label).toBe('Montpellier');
    expect(commonNode(w.path('a'), w.path('c'))?.label).toBe('Montpellier');
  });
  it('le lieu « Montpellier » est la ville elle-même', () => {
    const w = world([place('mtp', { name: 'Montpellier', real: true, admin: { city: 'Montpellier', county: 'Hérault', state: 'Occitanie', country: 'France' } }), place('gare', { real: true, admin: gare })]);
    const n = commonNode(w.path('mtp'), w.path('gare'));
    expect(n?.label).toBe('Montpellier');
    expect(n?.placeId).toBe('mtp');
  });
  it('lieux imaginaires dans des lieux imaginaires', () => {
    const w = world([
      place('cite', { name: 'Cité de verre' }),
      place('palais', { name: 'Palais d’ambre', parentId: 'cite' }),
      place('tour', { name: 'Tour', relation: { dir: 'in', placeId: 'palais' } }),
      place('lac', { name: 'Lac', relation: { dir: 'north', placeId: 'palais' } }),
      place('seul', { name: 'Île seule' }),
    ]);
    expect(effectiveParentId(w.get('tour')!, w.get)).toBe('palais');
    expect(effectiveParentId(w.get('lac')!, w.get)).toBe('cite');
    expect(commonNode(w.path('tour'), w.path('palais'))?.label).toBe('Palais d’ambre');
    // « au nord du palais » : à côté du palais, donc dans la Cité de verre.
    expect(commonNode(w.path('lac'), w.path('tour'))?.label).toBe('Cité de verre');
    // Sans parent : « Terres rêvées ».
    expect(commonNode(w.path('seul'), w.path('cite'))?.label).toBe('Terres rêvées');
  });
  it('un lieu imaginaire dans un vrai lieu prend ses zones', () => {
    const w = world([place('gare', { name: 'Gare Saint-Roch', real: true, admin: gare }), place('quai', { name: 'Quai 9 ¾', parentId: 'gare' }), place('com', { real: true, admin: comedie })]);
    expect(commonNode(w.path('quai'), w.path('gare'))?.label).toBe('Gare Saint-Roch');
    expect(commonNode(w.path('quai'), w.path('com'))?.label).toBe('Montpellier');
  });
  it('« aucun » choisi : pas de parent, même avec « dans »', () => {
    const w = world([place('x', {}), place('y', { parentId: null, relation: { dir: 'in', placeId: 'x' } })]);
    expect(effectiveParentId(w.get('y')!, w.get)).toBeNull();
    expect(commonNode(w.path('x'), w.path('y'))?.label).toBe('Terres rêvées');
  });
  it('résiste à une boucle de parents', () => {
    const w = world([place('a', { parentId: 'b' }), place('b', { parentId: 'a' })]);
    expect(w.path('a').length).toBeGreaterThan(0);
  });
  it('pays différents : rien en commun', () => {
    const w = world([place('a', { real: true, admin: comedie }), place('b', { real: true, admin: { city: 'Kyoto', country: 'Japon' } })]);
    expect(commonNode(w.path('a'), w.path('b'))).toBeNull();
  });
  it('devine les zones depuis une ancienne adresse', () => {
    expect(adminFromAddress('Montpellier', 'Hérault, Occitanie, France')).toMatchObject({ county: 'Hérault', state: 'Occitanie', country: 'France' });
    expect(adminFromAddress('Montpellier', 'Occitanie, France')).toMatchObject({ city: 'Montpellier', state: 'Occitanie' });
  });
});
