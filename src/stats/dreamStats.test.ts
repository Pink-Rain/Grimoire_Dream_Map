import { describe, expect, it } from 'vitest';
import type { Dream } from '../data/types';
import {
  bestStreak,
  crossMatrix,
  crossMean,
  currentStreak,
  dimCategories,
  emotionRadar,
  lucidityMatrix,
  prepareDreams,
  storyStats,
  strongestLink,
  tagConstellation,
  totals,
} from './dreamStats';
import { periodLabel, periodRange, previousRange, shiftAnchor } from './periods';

const base = { createdAt: '2026-11-01T07:00:00.000Z', updatedAt: '2026-11-01T07:00:00.000Z', deleted: false };
let n = 0;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, ...base, dreamDate: '2026-11-01', title: '', text: '', ...p }) as Dream;

describe('périodes', () => {
  it('30 jours = le mois du calendrier, et la période d’avant', () => {
    const r = periodRange('30', '2026-11-15', '2024-03-02', '2026-11-28');
    expect(r).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(previousRange('30', r)).toEqual({ start: '2026-10-01', end: '2026-10-31' });
    expect(periodLabel('30', r)).toBe('Novembre 2026');
  });
  it('6 mois, 1 an, tout', () => {
    expect(periodRange('6m', '2026-11-15', '', '2026-11-28')).toEqual({ start: '2026-06-01', end: '2026-11-30' });
    expect(previousRange('6m', { start: '2026-06-01', end: '2026-11-30' })).toEqual({ start: '2025-12-01', end: '2026-05-31' });
    expect(periodRange('1a', '2026-11-15', '', '2026-11-28')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    const all = periodRange('all', '2026-11-15', '2024-03-02', '2026-11-28');
    expect(all).toEqual({ start: '2024-03-01', end: '2026-11-28' });
    expect(periodLabel('all', all)).toBe('Depuis mars 2024');
    expect(previousRange('all', all)).toBeNull();
  });
  it('‹ › passe d’un mois, de 6 mois, d’un an (et d’une année à l’autre)', () => {
    expect(shiftAnchor('30', '2026-01-10', -1)).toBe('2025-12-01');
    expect(shiftAnchor('6m', '2026-11-01', -1)).toBe('2026-05-01');
    expect(shiftAnchor('1a', '2026-11-01', 1)).toBe('2027-01-01');
  });
});

describe('statistiques des rêves', () => {
  const ds = prepareDreams([
    dream({ dreamDate: '2026-11-01', kind: 'full', mood: 4, lucidity: 3, clarity: 5, emotions: ['joie', 'Peur'], weather: ['pluie'], tags: ['mer', 'vol'], text: 'un deux trois' }),
    dream({ dreamDate: '2026-11-02', kind: 'quick', mood: 1, lucidity: 0, clarity: 2, emotions: ['peur'], weather: ['pluie', 'soleil'], tags: ['mer'] }),
    dream({ dreamDate: '2026-11-03', kind: 'full', mood: 5, lucidity: 5, clarity: 5, emotions: ['joie'], weather: ['soleil'], tags: ['mer', 'vol'], completedAt: '2026-11-04T07:00:00.000Z' }),
    dream({ dreamDate: '2026-11-03', deleted: true, mood: 0 }),
  ]);

  it('ignore les rêves supprimés et traduit les identifiants', () => {
    expect(ds).toHaveLength(3);
    expect(ds[0].emotions).toEqual(['Joie', 'Peur']);
    expect(ds[0].words).toBe(3);
  });

  it('chiffres clés et chaînes de jours', () => {
    const t = totals(ds);
    expect(t).toMatchObject({ n: 3, full: 2, quick: 1, lucid: 2 });
    expect(t.avgMood).toBeCloseTo(10 / 3);
    expect(currentStreak(ds, '2026-11-04')).toBe(3);
    expect(currentStreak(ds, '2026-11-06')).toBe(0);
    expect(bestStreak(ds, { start: '2026-11-01', end: '2026-11-30' })).toBe(3);
  });

  it('croisement « moyenne » : humeur par météo', () => {
    const rows = crossMean(ds, 'meteo', 'humeur');
    const pluie = rows.find((r) => r.cat.key === 'pluie')!;
    expect(pluie.n).toBe(2);
    expect(pluie.avg).toBeCloseTo(2.5);
    expect(pluie.cat.label).toBe('Pluie');
  });

  it('croisement catégorie × catégorie : écart à l’habitude', () => {
    const rows = dimCategories(ds, 'emotions');
    const m = crossMatrix(ds, 'emotions', rows, 'meteo');
    const joie = rows.findIndex((r) => r.key === 'Joie');
    const soleil = m.cols.findIndex((c) => c.key === 'soleil');
    expect(m.counts[joie][soleil]).toBe(1);
    expect(m.total).toBe(m.counts.flat().reduce((a, b) => a + b, 0));
    expect(m.lift[joie][soleil]).toBeGreaterThan(0);
    expect(strongestLink(m)).toBeNull(); // moins de 2 rêves par case
  });

  it('lucidité × clarté', () => {
    const m = lucidityMatrix(ds, 'clarte');
    expect(m.rows[0].key).toBe('5');
    expect(m.counts[0][5]).toBe(1);
    expect(m.counts[0][3]).toBe(1);
  });

  it('radar des émotions : parts maintenant et avant', () => {
    const axes = emotionRadar(ds, ds.slice(1));
    const joie = axes.find((a) => a.label === 'Joie')!;
    expect(joie.n).toBe(2);
    expect(joie.share).toBeCloseTo(0.5);
    expect(joie.prevShare).toBeCloseTo(0.5);
  });

  it('constellation : lucidité moyenne et liens', () => {
    const c = tagConstellation(ds);
    const mer = c.stars.find((s) => s.label === 'mer')!;
    expect(mer.avgLucidity).toBeCloseTo(8 / 3);
    expect(c.links).toEqual([{ a: 0, b: 1, n: 2 }]);
  });

  it('notes rapides complétées', () => {
    const s = storyStats(ds);
    expect(s.completed).toBe(1);
    expect(s.quickTotal).toBe(2);
    expect(s.avgDelayDays).toBeCloseTo(3);
  });
});
