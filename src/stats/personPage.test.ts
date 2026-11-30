import { describe, expect, it } from 'vitest';
import { chainOf, nightCompare, placesTrend, threadOf, typeCells } from './personPage';
import { dayMs } from './periods';
import type { PDream, PPlace } from './placeStats';

let n = 0;
const d = (date: string, p: Partial<PDream> = {}): PDream => ({
  id: `d${String(++n).padStart(3, '0')}`,
  title: '',
  date,
  t: dayMs(date),
  mood: null,
  lucid: null,
  clarity: null,
  emos: [],
  genres: [],
  types: [],
  weather: [],
  moments: [],
  tags: [],
  colors: [],
  places: [],
  people: ['lea'],
  night: false,
  wakeMood: null,
  energy: null,
  quality: null,
  sleepMin: null,
  factors: [],
  sleepPlaces: [],
  ...p,
});

describe('page d’une personne : la chaîne', () => {
  it('30 jours : un maillon par jour, jamais dans le futur ; plus longue chaîne (la plus récente à égalité)', () => {
    const here = [d('2026-11-01'), d('2026-11-02'), d('2026-11-05'), d('2026-11-06'), d('2026-11-06')];
    const c = chainOf('30', { start: '2026-11-01', end: '2026-11-30' }, '2026-11-10', here);
    expect(c.unit).toBe('day');
    expect(c.cells).toHaveLength(10);
    expect(c.cells.map((x) => x.n)).toEqual([1, 1, 0, 0, 1, 2, 0, 0, 0, 0]);
    expect([c.best, c.bestEnd]).toEqual([2, 5]);
  });
  it('6 mois et 1 an : par semaine ; Tout : par mois', () => {
    const here = [d('2026-06-03'), d('2026-06-09'), d('2026-07-20')];
    const w = chainOf('6m', { start: '2026-06-01', end: '2026-11-30' }, '2026-11-30', here);
    expect(w.unit).toBe('week');
    expect(w.cells[0]).toMatchObject({ start: '2026-06-01', end: '2026-06-07', n: 1 });
    expect([w.best, w.bestEnd]).toEqual([2, 1]);
    const y = chainOf('1a', { start: '2026-01-01', end: '2026-12-31' }, '2026-11-30', here);
    expect(y.unit).toBe('week');
    expect(y.cells).toHaveLength(48);
    const m = chainOf('all', { start: '2026-06-01', end: '2026-11-30' }, '2026-11-30', here);
    expect(m.unit).toBe('month');
    expect(m.cells.map((x) => x.n)).toEqual([2, 1, 0, 0, 0, 0]);
    expect([m.best, m.bestEnd]).toEqual([2, 1]);
  });
  it('aucun rêve : pas de chaîne', () => {
    const c = chainOf('30', { start: '2026-11-01', end: '2026-11-30' }, '2026-11-30', []);
    expect([c.best, c.bestEnd]).toEqual([0, -1]);
  });
});

describe('page d’une personne : le fil', () => {
  it('du plus récent au plus ancien, un titre par mois, jalons sous leur rêve', () => {
    const all = [d('2026-01-05'), ...Array.from({ length: 9 }, (_, i) => d(`2026-01-${String(10 + i).padStart(2, '0')}`)), d('2026-05-01')];
    const { items, more } = threadOf(all, all);
    expect(more).toBe(0);
    const flat = items.map((x) => (x.kind === 'month' ? `M${x.m}` : x.kind === 'dream' ? x.d.date : x.step.type === 'nth' ? `#${x.step.n}` : x.step.type === 'return' ? `R${x.step.gap}` : 'first'));
    expect(flat.slice(0, 4)).toEqual(['M4', '2026-05-01', 'R103', 'M0']);
    // Le 10e rêve (18 janv.) porte son jalon ; la première rencontre est tout en bas.
    expect(flat.slice(4, 6)).toEqual(['2026-01-18', '#10']);
    expect(flat.slice(-2)).toEqual(['2026-01-05', 'first']);
  });
  it('jalons comptés sur tous vos rêves, même si la période n’en montre qu’une partie ; « Voir plus »', () => {
    const all = Array.from({ length: 12 }, (_, i) => d(`2026-03-${String(i + 1).padStart(2, '0')}`));
    const here = all.slice(8);
    const t = threadOf(here, all, 2);
    expect(t.more).toBe(2);
    expect(t.items.filter((x) => x.kind === 'dream')).toHaveLength(2);
    expect(threadOf(all.slice(9, 10), all).items.some((x) => x.kind === 'step' && x.step.type === 'nth' && x.step.n === 10)).toBe(true);
    expect(threadOf(all.slice(9, 10), all).items.some((x) => x.kind === 'step' && x.step.type === 'first')).toBe(false);
  });
});

describe('page d’une personne : nuits, lieux, types', () => {
  it('nuits avec / sans : moyennes, places de 0 à 1, mesures sans valeur omises', () => {
    const here = [d('2026-11-01', { night: true, sleepMin: 480, quality: 5, wakes: 0 }), d('2026-11-02', { night: true, sleepMin: 420, quality: 4, wakes: 1 })];
    const others = [d('2026-11-03', { night: true, sleepMin: 360, quality: 3, wakes: 2 }), d('2026-11-04')];
    const r = nightCompare(here, others);
    expect(r.map((x) => x.k)).toEqual(['dur', 'quality', 'wakes']);
    expect(r[0]).toMatchObject({ a: 7.5, b: 6, n: 2 });
    expect(r[0].na).toBeCloseTo(3.5 / 6);
    expect(r[2]).toMatchObject({ a: 0.5, b: 2 });
  });
  it('lieux : ▲ plus souvent qu’ailleurs, ▼ moins souvent', () => {
    const places = new Map<string, PPlace>(['a', 'b', 'c'].map((id) => [id, { id, name: id, kind: 'real' as const, dates: [], first: null, last: null }]));
    const here = [d('2026-11-01', { places: ['a', 'b'] }), d('2026-11-02', { places: ['a', 'c'] })];
    const others = [d('2026-11-03', { places: ['b'] }), d('2026-11-04', { places: ['b'] }), d('2026-11-05', { places: ['b', 'c'] }), d('2026-11-06', { places: ['c'] })];
    expect(placesTrend(here, others, places).map((x) => [x.e.id, x.n, x.trend])).toEqual([
      ['a', 2, '▲'],
      ['b', 1, '▼'],
      ['c', 1, ''],
    ]);
  });
  it('types : cases partagées, « Sans type »', () => {
    const here = [d('2026-11-01', { types: ['Récurrent'] }), d('2026-11-02', { types: ['Récurrent', 'Cauchemar'] }), d('2026-11-03'), d('2026-11-04')];
    const t = typeCells(here, 40);
    expect(t.legend).toEqual([
      ['Récurrent', 2],
      ['Sans type', 2],
      ['Cauchemar', 1],
    ]);
    expect(t.cells.filter((c) => c === 'Récurrent')).toHaveLength(15);
    expect(t.cells.filter((c) => c === 'Sans type')).toHaveLength(20);
    expect(t.cells).toHaveLength(40);
  });
});
