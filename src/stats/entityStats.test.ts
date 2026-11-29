import { describe, expect, it } from 'vitest';
import type { Dream, Person, Place } from '../data/types';
import { prepareDreams } from './dreamStats';
import { buckets, crowd, discoveries, entityDetail, entityRows, filterRows, meanByEntity, overview, pairs, personEntities, placeEntities, sortRows } from './entityStats';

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

describe('vue « Tout »', () => {
  it('chiffres clés', () => {
    const o = overview(rows, 'people', cur, nov);
    expect(o.used).toBe(3);
    expect(o.byType).toEqual({ real: 2, imaginary: 1, vehicle: 0 });
    expect(o.discovered).toBe(2); // b et c rêvés pour la première fois en novembre
    expect(o.recurring).toBe(2);
    expect(o.withAny).toBe(3);
    expect(o.dreams).toBe(4);
  });
  it('nouveaux et retours, par semaine sur un mois', () => {
    expect(buckets(nov).length).toBe(5);
    const b = discoveries(rows, 'people', cur, nov, '2026-11-29');
    expect(b[0]).toMatchObject({ fresh: 1, back: 1 }); // 1-7 nov. : b nouveau, a revient
    expect(b[2]).toMatchObject({ fresh: 1, back: 0 }); // 15-21 nov. : c
  });
  it('seul ou entouré, duos, humeur par personne', () => {
    const c = crowd('people', cur, new Set(ents.map((e) => e.id)));
    expect(c.map((x) => x.n)).toEqual([1, 1, 2, 0, 0]);
    expect(c[2].mood).toBe(4.5);
    const p = pairs(rows, 'people', cur);
    expect(p).toHaveLength(1);
    expect([p[0].a.id, p[0].b.id].sort()).toEqual(['a', 'b']);
    const m = meanByEntity(rows, 'people', cur, 'humeur');
    expect(m.map((r) => r.cat.key)).toEqual(['a', 'b']); // c : un seul rêve, pas de moyenne
    expect(m[0].avg).toBe(4.5);
  });
});

describe('fiche', () => {
  it('rang, écart, comparaison, compagnons', () => {
    const d = entityDetail('a', 'people', dreams, cur, rows, [], ents);
    expect(d.dreams).toHaveLength(2);
    expect(d.rank).toBe(1);
    expect(d.gap).toBe(28); // 10 sept. → 5 nov. : 56 jours, 2 écarts
    expect(d.share).toBe(0.5);
    const mood = d.compare.find((c) => c.scale === 'humeur')!;
    expect(mood.here).toBe(4.5);
    expect(mood.others).toBe(1);
    expect(d.sameKind.map((c) => c.id)).toEqual(['b']);
    expect(d.emotions[0]).toMatchObject({ label: 'Joie', n: 2 });
    expect(d.emotions[0].lift).toBe(2);
    const z = entityDetail('z', 'people', dreams, cur, rows, [], ents);
    expect(z.rank).toBeNull();
    expect(z.gap).toBeNull();
  });
});
