import { describe, expect, it } from 'vitest';
import { findMatches, fold, lastDreamed, matchScore, realPlaceNear, sameName } from './lookup';
import type { Dream, Place } from './types';

const base = { createdAt: '2026-11-01T07:00:00.000Z', updatedAt: '2026-11-01T07:00:00.000Z', deleted: false };
const place = (id: string, name: string, p: Partial<Place> = {}): Place => ({ id, name, kind: 'place', real: false, icon: 'house', size: 3, ...base, ...p }) as Place;

describe('retrouver un lieu ou une personne', () => {
  it('sans accents ni majuscules', () => {
    expect(fold('  Élodie  ')).toBe('elodie');
    expect(matchScore('Élodie', 'elo')).toBe(80);
    expect(matchScore('La Cité de verre', 'cite')).toBe(60);
    expect(matchScore('La Cité de verre', 'cite verre')).toBe(30);
    expect(matchScore('Maison', 'zz')).toBe(0);
  });
  it('les plus ressemblants d’abord, puis les derniers rêvés ; l’adresse compte aussi', () => {
    const list = [place('a', 'Maison de mamie'), place('b', 'Ma maison', { real: true, address: '3 rue des Lilas, Lyon' }), place('c', 'Lac')];
    const last = new Map([['a', '2026-10-01'], ['b', '2026-11-20']]);
    expect(findMatches(list, 'maison', last).map((p) => p.id)).toEqual(['a', 'b']);
    expect(findMatches(list, 'lilas', last, (p) => p.address).map((p) => p.id)).toEqual(['b']);
    expect(findMatches(list, '', last).map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });
  it('doublons : même nom, ou vrai lieu au même endroit', () => {
    const list = [place('m', 'Maison', { real: true, lat: 43.6, lon: 3.88 }), place('x', 'Cité de verre')];
    expect(sameName(list, 'cite de VERRE')?.id).toBe('x');
    expect(realPlaceNear(list, { lat: 43.6002, lon: 3.8801 })?.id).toBe('m'); // ~25 m
    expect(realPlaceNear(list, { lat: 43.61, lon: 3.88 })).toBeUndefined(); // ~1 km
    expect(realPlaceNear(list, { lat: 43.6, lon: 3.88 }, 60, 'm')).toBeUndefined();
  });
  it('dernière date de rêve', () => {
    const d = (date: string, placeIds: string[]): Dream => ({ id: date, ...base, dreamDate: date, title: '', text: '', placeIds, peopleIds: ['p'] }) as Dream;
    const r = lastDreamed([d('2026-01-01', ['a']), d('2026-03-01', ['a']), d('2026-02-01', ['b'])]);
    expect(r.places.get('a')).toBe('2026-03-01');
    expect(r.people.get('p')).toBe('2026-03-01');
  });
});
