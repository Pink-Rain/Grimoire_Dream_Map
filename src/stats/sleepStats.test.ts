import { describe, expect, it } from 'vitest';
import type { Sleep } from '../data/types';
import { afterNap, bedClock, buckets, clockRings, factorEffects, highlightTest, onsetHistogram, placeLines, prepareSleeps, quadrants, regularity, sleepMean, sleepTotals, wakeEmotionRadar, weekdayCycle } from './sleepStats';

const base = { createdAt: '2026-11-01T07:00:00.000Z', updatedAt: '2026-11-01T07:00:00.000Z', deleted: false };
let n = 0;
const sleep = (p: Partial<Sleep>): Sleep => ({ id: `s${++n}`, ...base, date: '2026-11-02', ...p }) as Sleep;

const night = (date: string, bed: string, asleep: string, wake: string, up: string, extra: Partial<Sleep> = {}) => sleep({ date, bedTime: bed, asleepTime: asleep, wakeTime: wake, upTime: up, ...extra });

describe('préparation des sommeils', () => {
  it('sépare nuits et siestes (sieste = coucher entre 11 h et 19 h) et calcule les durées', () => {
    const list = prepareSleeps([
      night('2026-11-02', '23:00', '23:20', '07:00', '07:15', { quality: 4, energy: 3, factors: ['Café'], interruptions: [{ id: 'i', from: '03:00', to: '03:10' }] }),
      sleep({ date: '2026-11-02', bedTime: '14:00', asleepTime: '14:05', wakeTime: '14:35' }),
      sleep({ date: '2026-11-03', bedTime: '10:30', wakeTime: '11:00' }),
      sleep({ date: '2026-11-03', deleted: true }),
    ]);
    expect(list).toHaveLength(3);
    const a = list.find((x) => x.bed === 23 * 60)!;
    const b = list.find((x) => x.bed === 14 * 60)!;
    const c = list.find((x) => x.date === '2026-11-03')!;
    expect(a.nap).toBe(false);
    expect(a.latency).toBe(20);
    expect(a.sleep).toBe(7 * 60 + 40 - 10);
    expect(a.getUp).toBe(15);
    expect(a.wakes).toBe(1);
    expect(b.nap).toBe(true);
    expect(c.nap).toBe(false);
  });
});

describe('chiffres clés et régularité', () => {
  const list = prepareSleeps([
    night('2026-11-02', '23:00', '23:10', '07:00', '07:10', { quality: 3 }), // lundi
    night('2026-11-03', '23:30', '23:40', '07:00', '07:10', { quality: 4 }),
    night('2026-11-06', '01:00', '01:10', '09:30', '09:50', { quality: 5 }), // vendredi soir (après minuit)
    night('2026-11-07', '00:30', '00:40', '09:00', '09:20', { quality: 5 }), // samedi soir
  ]);
  it('moyennes', () => {
    const t = sleepTotals(list, []);
    expect(t.nights).toBe(4);
    expect(t.avgQuality).toBe(4.25);
    expect(t.avgBed).toBeCloseTo((23 * 60 + 23 * 60 + 30 + 25 * 60 + 24 * 60 + 30) / 4);
  });
  it('heure de coucher ramenée autour de minuit', () => {
    expect(bedClock(60)).toBe(1500);
    expect(bedClock(1380)).toBe(1380);
  });
  it('semaine / week-end', () => {
    const r = regularity(list);
    const bed = r.rows.find((x) => x.key === 'coucher')!;
    expect(bed.week).toBe(23 * 60 + 15);
    expect(bed.weekend).toBe(24 * 60 + 45);
    expect(r.extraSleep).toBeGreaterThan(0);
  });
});

describe('croisements', () => {
  const list = prepareSleeps(
    Array.from({ length: 12 }, (_, i) =>
      night(`2026-11-${String(i + 1).padStart(2, '0')}`, '23:00', i % 2 ? '23:40' : '23:05', '07:00', '07:10', {
        quality: i % 2 ? 2 : 5,
        energy: i % 2 ? 1 : 4,
        factors: i % 2 ? ['Café'] : ['Sport'],
        sleepPlaces: i < 9 ? ['Chez moi'] : ['Hôtel'],
        wakeMood: i % 2 ? 1 : 4,
        wakeEmotions: i % 2 ? ['Angoisse'] : ['Joie'],
      }),
    ),
  );
  it('moyenne par lieu (au moins 3 nuits)', () => {
    const rows = sleepMean(list, 'qualite', 'lieu');
    expect(rows.map((r) => r.cat.label)).toEqual(['Chez moi', 'Hôtel']);
  });
  it('quadrants', () => {
    const q = quadrants(list);
    expect(q.zones[0].n + q.zones[1].n + q.zones[2].n + q.zones[3].n).toBe(12);
  });
  it('effet des facteurs : le café fait mal dormir', () => {
    const e = factorEffects(list);
    const cafe = e.find((x) => x.factor === 'Café')!;
    const qual = cafe.cells.find((c) => c.metric === 'qualite')!;
    expect(qual.diff).toBeLessThan(0);
    expect(qual.better).toBe(false);
    expect(qual.level).toBe(4);
    const lat = cafe.cells.find((c) => c.metric === 'latence')!;
    expect(lat.better).toBe(false);
  });
  it('surligner les nuits avec un facteur', () => {
    expect(list.filter(highlightTest('Café'))).toHaveLength(6);
    expect(list.filter(highlightTest('Hôtel / voyage'))).toHaveLength(3);
  });
  it('anneaux de l’horloge : une nuit par anneau sur 30 jours, filtrés sur une longue période', () => {
    const r = { start: '2026-11-01', end: '2026-11-30' };
    expect(clockRings(list, '30', r, '2026-11-28', 'qualite', 'Café').filter((x) => x.on)).toHaveLength(6);
    expect(clockRings(list, '6m', { start: '2026-06-01', end: '2026-11-30' }, '2026-11-28', 'sommeil', 'Café')).toHaveLength(6);
    expect(clockRings(list, '6m', { start: '2026-06-01', end: '2026-11-30' }, '2026-11-28', 'sommeil', 'none').length).toBeLessThan(12);
  });
  it('histogrammes et cycle', () => {
    const h = onsetHistogram(list, 'latence');
    expect(h.bins[0].n).toBe(6);
    expect(h.median).toBe(22.5);
    expect(weekdayCycle(list, (s) => s.quality, '30')[0].values.length).toBeGreaterThan(0);
  });
  it('courbes par lieu et radar des émotions', () => {
    const bks = buckets({ start: '2026-11-01', end: '2026-11-30' }, '2026-11-28', 'week');
    const lines = placeLines(list, bks, 'qualite');
    expect(lines.map((l) => l.place)).toEqual(['Chez moi', 'Hôtel']);
    expect(wakeEmotionRadar(list, []).map((a) => a.label).sort()).toEqual(['Angoisse', 'Joie']);
  });
  it('la nuit suivante une sieste', () => {
    const naps = prepareSleeps([sleep({ date: '2026-11-02', bedTime: '14:00', asleepTime: '14:05', wakeTime: '14:35' })]);
    const r = afterNap(list, naps);
    expect(r.find((x) => x.metric === 'latence')!.after).toBe(40);
  });
});
