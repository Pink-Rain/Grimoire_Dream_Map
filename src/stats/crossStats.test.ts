import { describe, expect, it } from 'vitest';
import type { Dream, Sleep } from '../data/types';
import { cdf, crossTotals, dayUnits, dreamMoodRows, energyMatrix, linkNights, lucidityRows, moodDensity, moodFlows, napVsNight, noteDelays, recallGroups, sleepEnd, wbtbTree } from './crossStats';
import { prepareDreams } from './dreamStats';
import { prepareSleeps } from './sleepStats';

const base = { updatedAt: '2026-11-01T07:00:00.000Z', deleted: false };
let n = 0;
const sleep = (p: Partial<Sleep>): Sleep => ({ id: `s${++n}`, createdAt: '2026-11-01T07:00:00.000Z', ...base, date: '2026-11-02', ...p }) as Sleep;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, createdAt: '2026-11-03T07:30:00.000Z', ...base, dreamDate: '2026-11-03', title: '', text: 'un deux trois', ...p }) as Dream;
/** ISO d'une heure locale. */
const local = (date: string, hhmm: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi).toISOString();
};

describe('lien rêves ↔ sommeils', () => {
  const s1 = sleep({ id: 'n1', date: '2026-11-02', bedTime: '23:00', asleepTime: '23:10', wakeTime: '07:00', upTime: '07:10', interruptions: [{ id: 'i', from: '03:00', to: '03:10' }], quality: 4, energy: 4, wakeMood: 3 });
  const s2 = sleep({ id: 'n2', date: '2026-11-03', bedTime: '23:30', wakeTime: '06:30', quality: 2, energy: 2, wakeMood: 1 });
  const nap = sleep({ id: 'z1', date: '2026-11-03', bedTime: '14:00', wakeTime: '14:40' });
  const sleeps = prepareSleeps([s1, s2, nap]);
  const dreams = prepareDreams([
    dream({ id: 'a', sleepId: 'n1', kind: 'quick', createdAt: local('2026-11-03', '07:05'), completedAt: local('2026-11-03', '07:30'), mood: 3, lucidity: 2 }),
    dream({ id: 'b', dreamDate: '2026-11-04', kind: 'full', createdAt: local('2026-11-04', '08:30'), mood: 0, lucidity: 0, clarity: 2 }), // sans sleepId : la nuit qui finit le 4
    dream({ id: 'c', sleepId: 'z1', createdAt: local('2026-11-03', '14:50'), mood: 4, lucidity: 3 }),
    dream({ id: 'd', sleepId: 'perdu' }),
  ]);
  const all = linkNights(sleeps, dreams);
  const nights = all.filter((x) => !x.s.nap);
  const naps = all.filter((x) => x.s.nap);

  it('relie par sleepId, sinon à la seule nuit qui finit ce jour-là', () => {
    expect(sleepEnd(sleeps.find((s) => s.id === 'n1')!)).toBe('2026-11-03');
    expect(nights.find((x) => x.s.id === 'n1')!.dreams.map((d) => d.id)).toEqual(['a']);
    expect(nights.find((x) => x.s.id === 'n2')!.dreams.map((d) => d.id)).toEqual(['b']);
    expect(naps[0].dreams.map((d) => d.id)).toEqual(['c']);
  });

  it('délais réveil → note (rapide) et rêve complet', () => {
    const ds = noteDelays(nights);
    const a = ds.find((x) => x.dream.id === 'a')!;
    expect(Math.round(a.first)).toBe(5);
    expect(Math.round(a.full!)).toBe(30);
    const b = ds.find((x) => x.dream.id === 'b')!;
    expect(Math.round(b.first)).toBe(120);
    expect(b.full).toBe(b.first);
    expect(cdf([5, 120], [0, 10, 200])).toEqual([0, 0.5, 1]);
  });

  it('rappel, réveils, lucidité, humeurs, énergie', () => {
    const r = recallGroups(nights, 'reveils', '30');
    expect(r.groups.map((g) => [g.label, g.rate])).toEqual([
      ['aucun réveil', 1],
      ['1 réveil', 1],
    ]);
    const t = wbtbTree(nights);
    expect(t.withWLucid.map((x) => x.s.id)).toEqual(['n1']);
    expect(t.noWLucid).toHaveLength(0);
    const l = lucidityRows(nights, naps, 'sieste', '30');
    expect(l.rows.find((x) => x.key === 'sieste')!.rate).toBe(1);
    const f = moodFlows(nights);
    expect(f.counts[3][3]).toBe(1);
    expect(f.counts[0][1]).toBe(1);
    expect(f.same).toBe(1);
    expect(f.better).toBe(1);
    const e = energyMatrix(nights, 'humeur');
    expect(e.counts[1][3]).toBe(1); // énergie 4, humeur 3
    expect(e.counts[3][0]).toBe(1); // énergie 2, humeur 0
    const m = dreamMoodRows(nights, 'qualite', '30');
    expect(m.rows.map((x) => [x.label, x.mean])).toEqual([
      ['Mauvaise', 0],
      ['Bonne', 3],
    ]);
    const nv = napVsNight(nights, naps);
    expect(nv.nap).toHaveLength(1);
    expect(nv.axes.find((a) => a.key === 'mood')!.nap).toBeCloseTo(0.8);
    const tot = crossTotals(nights, naps);
    expect(tot.rate).toBe(1);
    expect(tot.lucW).toBe(1);
    expect(tot.napDreams).toBe(1);
  });

  it('calendrier : un rayon par jour (30 j), par semaine (6 mois), par mois (Tout)', () => {
    const u = dayUnits(nights, { start: '2026-11-01', end: '2026-11-30' }, '30', '2026-11-10');
    expect(u).toHaveLength(30);
    expect(u[1].quality).toBe(4);
    expect(u[1].mood).toBe(3);
    expect(u[20].future).toBe(true);
    expect(dayUnits(nights, { start: '2026-06-01', end: '2026-11-30' }, '6m', '2026-11-10').length).toBeGreaterThan(25);
    expect(dayUnits(nights, { start: '2026-03-01', end: '2026-11-10' }, 'all', '2026-11-10')).toHaveLength(9);
  });

  it('densité des humeurs', () => {
    const d = moodDensity([5, 5, 5]);
    expect(d[d.length - 1]).toBe(1);
    expect(d[0]).toBeLessThan(0.01);
  });
});
