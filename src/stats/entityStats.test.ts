import { describe, expect, it } from 'vitest';
import type { Dream, Person, Place } from '../data/types';
import { prepareDreams } from './dreamStats';
import { entityRows, filterRows, personEntities, placeEntities, sortRows } from './entityStats';

const base = { createdAt: '2026-11-01T07:00:00.000Z', updatedAt: '2026-11-01T07:00:00.000Z', deleted: false };
let n = 0;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, ...base, dreamDate: '2026-11-01', title: '', text: '', ...p }) as Dream;
const person = (id: string, name: string, real = true): Person => ({ id, name, real, ...base }) as Person;
const place = (id: string, name: string, p: Partial<Place> = {}): Place => ({ id, name, kind: 'place', real: false, icon: 'house', size: 3, ...base, ...p }) as Place;

const people = [person('a', 'Alice'), person('b', 'Bastien'), person('c', 'Chimère', false), person('z', 'Zoé')];
const dreams = prepareDreams([
  dream({ dreamDate: '2026-09-10', peopleIds: ['a'], mood: 1 }),
  dream({ dreamDate: '2026-11-02', peopleIds: ['a', 'b'], mood: 4, emotions: ['joie'] }),
  dream({ dreamDate: '2026-11-05', peopleIds: ['b', 'a'], mood: 5, emotions: ['joie'] }),
  dream({ dreamDate: '2026-11-20', peopleIds: ['c'], mood: 0, emotions: ['peur'] }),
  dream({ dreamDate: '2026-11-21', peopleIds: [], mood: 2 }),
]);
const nov = { start: '2026-11-01', end: '2026-11-30' };
const cur = dreams.filter((d) => d.date >= nov.start && d.date <= nov.end);
const ents = personEntities(people);
const rows = entityRows(ents, 'people', dreams, cur);

describe('liste des lieux et personnes', () => {
  it('du plus rêvé au moins rêvé ; à égalité, le dernier rêvé au-dessus', () => {
    const order = sortRows(rows, 'count').map((r) => r.id);
    // a et b : 2 rêves en novembre (égalité) ; a et b ont le même dernier rêve (5 nov.) → nom ; c : 1 ; z : 0.
    expect(order).toEqual(['a', 'b', 'c', 'z']);
    const a = rows.find((r) => r.id === 'a')!;
    expect(a.n).toBe(2);
    expect(a.total).toBe(3);
    expect(a.first).toBe('2026-09-10');
  });
  it('égalité départagée par la date du dernier rêve', () => {
    const r2 = entityRows(ents, 'people', dreams, dreams.filter((d) => d.date >= '2026-11-03'));
    // b : 1 (5 nov.), a : 1 (5 nov.), c : 1 (20 nov.) → c d'abord.
    expect(sortRows(r2, 'count')[0].id).toBe('c');
  });
  it('récents, A → Z, filtres et recherche sans accents', () => {
    expect(sortRows(rows, 'recent')[0].id).toBe('c');
    expect(sortRows(rows, 'alpha').map((r) => r.name)).toEqual(['Alice', 'Bastien', 'Chimère', 'Zoé']);
    expect(filterRows(rows, '', 'imaginary').map((r) => r.id)).toEqual(['c']);
    expect(filterRows(rows, 'chimere', 'all').map((r) => r.id)).toEqual(['c']);
    expect(filterRows(rows, 'ZOE', 'real').map((r) => r.id)).toEqual(['z']);
  });
  it('lieux : réels, imaginaires, véhicules', () => {
    const e = placeEntities([place('p', 'Paris', { real: true }), place('v', 'Bateau', { kind: 'vehicle' }), place('x', 'Cité de verre'), place('gone', 'Supprimé', { deleted: true })]);
    expect(e.map((x) => x.type)).toEqual(['real', 'vehicle', 'imaginary']);
  });
});
