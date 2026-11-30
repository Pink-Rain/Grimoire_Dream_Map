import { describe, expect, it } from 'vitest';
import type { PDream } from './placeStats';
import { climateRows, excerpt, moodCounts, moodRating, sortDreams, visitsBreakdown, whenBuckets, whenUnit } from './placePanel';
import { dayMs } from './periods';

let n = 0;
const d = (date: string, p: Partial<PDream> = {}): PDream => ({
  id: `d${++n}`,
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
  places: ['p'],
  people: [],
  night: false,
  wakeMood: null,
  energy: null,
  quality: null,
  sleepMin: null,
  factors: [],
  sleepPlaces: [],
  ...p,
});

describe('page d’un lieu : note d’humeur', () => {
  it('moyenne sur 5, ronds pleins arrondis, rêves sans humeur ignorés', () => {
    expect(moodRating([d('2026-11-01', { mood: 4 }), d('2026-11-02', { mood: 5 }), d('2026-11-03', { mood: 4 }), d('2026-11-04')])).toEqual({ avg: 13 / 3, n: 3, dots: 4 });
    expect(moodRating([d('2026-11-01')])).toEqual({ avg: null, n: 0, dots: 0 });
  });
  it('répartition par niveau', () => {
    expect(moodCounts([d('2026-11-01', { mood: 5 }), d('2026-11-02', { mood: 5 }), d('2026-11-03', { mood: 0 }), d('2026-11-04')])).toEqual([1, 0, 0, 0, 0, 2]);
  });
});

describe('page d’un lieu : quand tu y rêves', () => {
  it('granularité selon la période', () => {
    const r = { start: '2026-01-01', end: '2026-11-30' };
    expect(whenUnit('30', r, '2026-11-30')).toBe('day');
    expect(whenUnit('6m', r, '2026-11-30')).toBe('week');
    expect(whenUnit('1a', r, '2026-11-30')).toBe('month');
    expect(whenUnit('all', { start: '2026-08-01', end: '2026-11-30' }, '2026-11-30')).toBe('week');
    expect(whenUnit('all', { start: '2024-03-01', end: '2026-11-30' }, '2026-11-30')).toBe('month');
    expect(whenUnit('all', { start: '2019-03-01', end: '2026-11-30' }, '2026-11-30')).toBe('quarter');
  });
  it('30 jours : un jour par case, jamais dans le futur, aujourd’hui en cours', () => {
    const w = whenBuckets('30', { start: '2026-11-01', end: '2026-11-30' }, '2026-11-20', [d('2026-11-03'), d('2026-11-03'), d('2026-11-20')], '2026-11-03');
    expect(w.unit).toBe('day');
    expect(w.buckets).toHaveLength(20);
    expect(w.buckets[2].n).toBe(2);
    expect(w.current).toBe(19);
    expect(w.peak).toBe(2);
    // Habitude : du 3 au 19 novembre (17 jours, 2 rêves).
    expect(w.habit).toBeCloseTo(2 / 17);
    expect(w.lead).toBe('En ce moment :');
    expect(w.phrase).toBe('1 rêve ici aujourd’hui, plus que d’habitude.');
    expect(w.axis).toEqual(['1 nov.', '10 nov.', 'aujourd’hui']);
  });
  it('semaines alignées sur le lundi ; comme d’habitude', () => {
    const here = [d('2026-08-26'), d('2026-09-02'), d('2026-09-09'), d('2026-09-16'), d('2026-11-25')];
    const w = whenBuckets('all', { start: '2026-08-01', end: '2026-11-30' }, '2026-11-30', here, '2026-08-26');
    expect(w.unit).toBe('week');
    expect(w.buckets[0].start).toBe('2026-07-27');
    expect(w.buckets.every((b) => b.start <= '2026-11-30')).toBe(true);
    expect(w.buckets[w.current!].start).toBe('2026-11-30');
    expect(w.phrase).toBe('pas de rêve ici cette semaine, comme d’habitude.');
    expect(w.axis[2]).toBe('cette semaine');
  });
  it('période passée : la case la plus remplie', () => {
    const w = whenBuckets('1a', { start: '2025-01-01', end: '2025-12-31' }, '2026-11-30', [d('2025-03-02'), d('2025-03-20'), d('2025-07-01')]);
    expect(w.buckets).toHaveLength(12);
    expect(w.current).toBeNull();
    expect(w.lead).toBe('Au plus fort :');
    expect(w.phrase).toBe('en mars, 2 rêves.');
  });
  it('trimestres sur une longue histoire', () => {
    const w = whenBuckets('all', { start: '2020-02-01', end: '2026-11-30' }, '2026-11-30', [d('2020-02-10'), d('2026-11-01')]);
    expect(w.unit).toBe('quarter');
    expect(w.buckets[0]).toMatchObject({ start: '2020-01-01', label: 'T1 2020', n: 1 });
    expect(w.buckets[w.buckets.length - 1]).toMatchObject({ label: 'T4 2026', n: 1 });
  });
});

describe('page d’un lieu : tri des rêves et extraits', () => {
  const a = d('2026-11-01', { mood: 5, lucid: 0 });
  const b = d('2026-11-05', { mood: null, lucid: 3 });
  const c = d('2026-11-03', { mood: 2, lucid: null });
  it('récents, lucides, heureux (sans valeur à la fin)', () => {
    expect(sortDreams([a, b, c], 'recent').map((x) => x.id)).toEqual([b.id, c.id, a.id]);
    expect(sortDreams([a, b, c], 'lucid').map((x) => x.id)).toEqual([b.id, a.id, c.id]);
    expect(sortDreams([a, b, c], 'happy').map((x) => x.id)).toEqual([a.id, c.id, b.id]);
  });
  it('extrait coupé à un mot', () => {
    expect(excerpt('Court.')).toBe('Court.');
    expect(excerpt('Les quais changeaient de place dès que je les regardais, et le train', 40)).toBe('Les quais changeaient de place dès que…');
  });
});

describe('page d’un lieu : visites et climat', () => {
  it('saisons (1 an, Tout) avec la phrase', () => {
    const v = visitsBreakdown('all', [d('2026-10-01'), d('2026-11-02'), d('2026-09-05'), d('2026-12-24'), d('2026-07-14')]);
    expect(v.cells.map((c) => c.n)).toEqual([1, 0, 1, 3]);
    expect(v.phrase).toBe('Surtout en automne : 3 rêves sur 5.');
  });
  it('jours de la semaine (30 jours, 6 mois), pas de phrase sans gagnant', () => {
    const v = visitsBreakdown('30', [d('2026-11-30'), d('2026-11-28'), d('2026-11-21')]); // lundi, samedi, samedi
    expect(v.mode).toBe('weekday');
    expect(v.cells[0].n).toBe(1);
    expect(v.cells[5].n).toBe(2);
    expect(v.phrase).toBe('Surtout le samedi : 2 rêves sur 3.');
    expect(visitsBreakdown('30', [d('2026-11-30'), d('2026-11-28')]).phrase).toBe('');
  });
  it('climat : seulement les mesures notées ici, et l’écart le plus net', () => {
    const here = [d('2026-11-01', { mood: 5, clarity: 5 }), d('2026-11-02', { mood: 5, clarity: 5 }), d('2026-11-03', { mood: 4, clarity: 5 })];
    const cur = [...here, d('2026-11-04', { mood: 4, clarity: 1 }), d('2026-11-05', { mood: 5, clarity: 1 })];
    const c = climateRows(here, cur);
    expect(c.rows.map((r) => r.k)).toEqual(['mood', 'clarity']);
    expect(c.standout).toEqual({ k: 'clarity', up: true });
    expect(climateRows(here.slice(0, 2), cur).standout).toBeNull();
  });
});
