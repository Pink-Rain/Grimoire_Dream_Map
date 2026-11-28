/**
 * Calculs des statistiques « Sommeil » (sans interface). Tout part de la liste des sommeils de la période ;
 * les nuits et les siestes sont séparées (sieste = coucher entre 11 h et 19 h, voir src/data/sleep.ts).
 * Les heures sont en minutes depuis le minuit du jour du coucher (elles dépassent 1440 après minuit).
 */
import { summarizeSleep } from '../data/sleep';
import type { Sleep } from '../data/types';
import { EMOTIONS, moodImageFor } from '../ui/theme';
import type { Cat, MeanRow } from './dreamStats';
import { addDays, dayMs, DAY_MS, eachMonth, monthEnd, monthStart, MONTHS_SHORT, msDay, weekday, WEEKDAYS_LONG, WEEKDAYS_SHORT, ymd, type DateRange, type PeriodKind } from './periods';

/** Un sommeil prêt pour les calculs. */
export interface SSleep {
  id: string;
  date: string;
  /** Lundi = 0 … dimanche = 6 (jour du coucher). */
  wd: number;
  nap: boolean;
  bed: number | null;
  asleep: number | null;
  wake: number | null;
  up: number | null;
  interruptions: { from: number; to: number }[];
  /** Nombre de réveils dans la nuit. */
  wakes: number;
  /** Minutes de sommeil (sans les réveils). */
  sleep: number | null;
  /** Coucher → lever. */
  inBed: number | null;
  /** Coucher → endormissement. */
  latency: number | null;
  /** Réveil → lever. */
  getUp: number | null;
  quality: number | null;
  energy: number | null;
  mood: number | null;
  moodEmoji: string | null;
  emotions: string[];
  factors: string[];
  places: string[];
}

const uniq = (a: unknown) => (Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string' && x.trim() !== ''))] : []);
const level = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : null);

/** Sommeils non supprimés, avec leurs heures calculées, triés par date. */
export function prepareSleeps(list: Sleep[]): SSleep[] {
  return list
    .filter((s) => !s.deleted && typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date))
    .map((s) => {
      const sum = summarizeSleep(s);
      return {
        id: s.id,
        date: s.date,
        wd: weekday(s.date),
        nap: sum.isNap,
        bed: sum.bed,
        asleep: sum.asleep,
        wake: sum.wake,
        up: sum.up,
        interruptions: sum.interruptions,
        wakes: sum.interruptions.length,
        sleep: sum.sleep,
        inBed: sum.inBed,
        latency: sum.fallAsleep,
        getUp: sum.getUp,
        quality: level(s.quality, 1, 5),
        energy: level(s.energy, 1, 5),
        mood: level(s.wakeMood, 0, 5),
        moodEmoji: typeof s.wakeMoodEmoji === 'string' ? s.wakeMoodEmoji : null,
        emotions: uniq(s.wakeEmotions),
        factors: uniq(s.factors),
        places: uniq(s.sleepPlaces),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || (a.bed ?? 0) - (b.bed ?? 0));
}

export function sleepsIn(list: SSleep[], r: DateRange): SSleep[] {
  return list.filter((s) => s.date >= r.start && s.date <= r.end);
}

export const avg = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : null);
export function median(a: number[]): number | null {
  if (!a.length) return null;
  const s = [...a].sort((p, q) => p - q);
  const k = Math.floor(s.length / 2);
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}
export function stdDev(a: number[]): number | null {
  const m = avg(a);
  if (m === null) return null;
  return Math.sqrt(avg(a.map((v) => (v - m) * (v - m)))!);
}
function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
const vals = <T>(list: T[], f: (x: T) => number | null | undefined) => list.map(f).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

/** Heure de coucher ramenée autour de minuit (18 h → 30 h), pour les moyennes. */
export const bedClock = (m: number) => (m % 1440 < 12 * 60 ? (m % 1440) + 1440 : m % 1440);

/** « 23 h 05 ». */
export function clock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
/** « 7 h 25 » ou « 45 min ». */
export function hm(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m % 60} min`;
}

// ---------------------------------------------------------------------------------------------
// Mesures et regroupements
// ---------------------------------------------------------------------------------------------

export type SleepMetric = 'duree' | 'qualite' | 'energie' | 'humeur' | 'latence' | 'lever' | 'reveils';
export const METRIC_OF: Record<SleepMetric, (s: SSleep) => number | null> = {
  duree: (s) => (s.sleep === null ? null : s.sleep / 60),
  qualite: (s) => s.quality,
  energie: (s) => s.energy,
  humeur: (s) => s.mood,
  latence: (s) => s.latency,
  lever: (s) => s.getUp,
  reveils: (s) => (s.wake === null ? null : s.wakes),
};
/** Pour chaque mesure : plus haut = mieux ? */
export const METRIC_GOOD_UP: Record<SleepMetric, boolean> = { duree: true, qualite: true, energie: true, humeur: true, latence: false, lever: false, reveils: false };

export const QUALITY_LABELS = ['Très mauvaise', 'Mauvaise', 'Moyenne', 'Bonne', 'Excellente'];
export const ENERGY_LABELS = ['À plat', 'Fatigue', 'Moyenne', 'En forme', 'Pleine forme'];
export const QUALITY_COLORS = ['#a34d6d', '#b8707d', '#8f7fae', '#6f86c9', '#7fc7a8'];
export const ENERGY_COLORS = ['#6b4a2c', '#9a6a3c', '#b8955c', '#d48f52', '#f0c98a'];

export type GroupKey = 'jour' | 'lieu' | 'qualite' | 'energie' | 'duree' | 'emotions';
export const DURATION_BINS: [string, number, number][] = [
  ['moins de 6 h', 0, 360],
  ['6 h à 7 h', 360, 420],
  ['7 h à 8 h', 420, 480],
  ['8 h à 9 h', 480, 540],
  ['9 h et plus', 540, 99999],
];

/** Les valeurs d'un regroupement présentes dans la liste, avec le test qui dit si un sommeil en fait partie. */
export function groupsOf(list: SSleep[], key: GroupKey, max = 10): { cat: Cat; test: (s: SSleep) => boolean }[] {
  if (key === 'jour') return WEEKDAYS_LONG.map((l, i) => ({ cat: { key: String(i), label: `${l} soir` }, test: (s: SSleep) => s.wd === i }));
  if (key === 'qualite') return QUALITY_LABELS.map((l, i) => ({ cat: { key: String(i + 1), label: `Qualité ${l.toLowerCase()}`, image: `qualite-${i + 1}` }, test: (s: SSleep) => s.quality === i + 1 }));
  if (key === 'energie') return ENERGY_LABELS.map((l, i) => ({ cat: { key: String(i + 1), label: l, image: `energie-${i + 1}` }, test: (s: SSleep) => s.energy === i + 1 }));
  if (key === 'duree') return DURATION_BINS.map(([l, a, b]) => ({ cat: { key: l, label: l }, test: (s: SSleep) => s.sleep !== null && s.sleep >= a && s.sleep < b }));
  const pick = key === 'lieu' ? (s: SSleep) => s.places : (s: SSleep) => s.emotions;
  const counts = new Map<string, number>();
  for (const s of list) for (const v of pick(s)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.keys()]
    .sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b))
    .slice(0, max)
    .map((v) => ({ cat: { key: v, label: v }, test: (s: SSleep) => pick(s).includes(v) }));
}

/** Vue « moyenne » : pour chaque valeur du regroupement, la moyenne d'une mesure (≥ 3 sommeils). */
export function sleepMean(list: SSleep[], metric: SleepMetric, key: GroupKey): MeanRow[] {
  const f = METRIC_OF[metric];
  return groupsOf(list, key)
    .map(({ cat, test }) => {
      const ss = list.filter((s) => test(s) && f(s) !== null);
      const v = ss.map((s) => f(s)!).sort((a, b) => a - b);
      return { cat, n: v.length, avg: avg(v) ?? 0, q1: quantile(v, 0.25), q3: quantile(v, 0.75), ids: ss.map((s) => s.id) };
    })
    .filter((r) => r.n >= 3);
}

// ---------------------------------------------------------------------------------------------
// Découpage du temps
// ---------------------------------------------------------------------------------------------

export interface Bucket {
  label: string;
  start: string;
  end: string;
  future: boolean;
}

/** Semaines (du lundi), mois ou trimestres de la période. */
export function buckets(r: DateRange, today: string, unit: 'week' | 'month' | 'quarter'): Bucket[] {
  const out: Bucket[] = [];
  if (unit === 'week') {
    let t = dayMs(addDays(r.start, -weekday(r.start)));
    while (t <= dayMs(r.end)) {
      const start = msDay(t);
      const end = msDay(t + 6 * DAY_MS);
      const { d, m } = ymd(start < r.start ? r.start : start);
      out.push({ label: `${d} ${MONTHS_SHORT[m]}`, start: start < r.start ? r.start : start, end: end > r.end ? r.end : end, future: start > today });
      t += 7 * DAY_MS;
    }
    return out;
  }
  if (unit === 'month') return eachMonth(r).map(({ y, m }) => ({ label: m === 0 ? String(y) : MONTHS_SHORT[m], start: monthStart(y, m), end: monthEnd(y, m), future: monthStart(y, m) > today }));
  const a = ymd(r.start);
  for (let y = a.y, q = Math.floor(a.m / 3); ; q++) {
    if (q > 3) {
      q = 0;
      y++;
    }
    const start = monthStart(y, q * 3);
    if (start > r.end) break;
    out.push({ label: `T${q + 1} ${String(y).slice(2)}`, start, end: monthEnd(y, q * 3 + 2), future: start > today });
  }
  return out;
}

export const inBucket = (list: SSleep[], b: Bucket) => list.filter((s) => s.date >= b.start && s.date <= b.end);

// ---------------------------------------------------------------------------------------------
// Chiffres clés
// ---------------------------------------------------------------------------------------------

export interface SleepTotals {
  nights: number;
  naps: number;
  avgSleep: number | null;
  avgQuality: number | null;
  avgEnergy: number | null;
  avgBed: number | null;
  sdBed: number | null;
  avgWakes: number | null;
}

export function sleepTotals(nights: SSleep[], naps: SSleep[]): SleepTotals {
  const beds = vals(nights, (s) => (s.bed === null ? null : bedClock(s.bed)));
  return {
    nights: nights.length,
    naps: naps.length,
    avgSleep: avg(vals(nights, (s) => s.sleep)),
    avgQuality: avg(vals(nights, (s) => s.quality)),
    avgEnergy: avg(vals(nights, (s) => s.energy)),
    avgBed: avg(beds),
    sdBed: beds.length >= 2 ? stdDev(beds) : null,
    avgWakes: avg(vals(nights, (s) => (s.wake === null ? null : s.wakes))),
  };
}

// ---------------------------------------------------------------------------------------------
// Tes nuits (horloge)
// ---------------------------------------------------------------------------------------------

export type NightColor = 'sommeil' | 'qualite' | 'energie' | 'humeur';
export interface ClockRing {
  bed: number;
  asleep: number;
  wake: number;
  up: number;
  /** Valeur pour la couleur (qualité, énergie, humeur), moyenne si plusieurs nuits. */
  value: number | null;
  /** false = nuit grisée (surligner). */
  on: boolean;
  ids: string[];
  label: string;
}

/** Une nuit est-elle concernée par « surligner les nuits avec… » ? */
export function highlightTest(h: string): (s: SSleep) => boolean {
  if (h === 'none') return () => true;
  if (h === 'Hôtel / voyage') return (s) => s.places.some((p) => p === 'Hôtel' || p === 'En voyage');
  return (s) => s.factors.includes(h);
}

const colorValue = (s: SSleep, c: NightColor) => (c === 'qualite' ? s.quality : c === 'energie' ? s.energy : c === 'humeur' ? s.mood : null);

/**
 * Les anneaux de l'horloge : une nuit par anneau sur 30 jours ; une semaine (6 mois, 1 an) ou un mois (Tout) sinon,
 * en médianes. Avec « surligner » sur une longue période : seules les nuits concernées, une par anneau.
 */
export function clockRings(nights: SSleep[], kind: PeriodKind, r: DateRange, today: string, color: NightColor, highlight: string): ClockRing[] {
  const test = highlightTest(highlight);
  const full = nights.filter((s) => s.bed !== null && s.up !== null);
  const one = (s: SSleep, on: boolean): ClockRing => ({ bed: s.bed!, asleep: s.asleep ?? s.bed!, wake: s.wake ?? s.up!, up: s.up!, value: colorValue(s, color), on, ids: [s.id], label: s.date });
  if (kind === '30') return full.map((s) => one(s, test(s)));
  if (highlight !== 'none') return full.filter(test).map((s) => one(s, true));
  return buckets(r, today, kind === 'all' ? 'month' : 'week')
    .map((b) => {
      const ss = inBucket(full, b);
      if (!ss.length) return null;
      const med = (f: (s: SSleep) => number | null) => median(vals(ss, f))!;
      return {
        bed: med((s) => s.bed),
        asleep: med((s) => s.asleep ?? s.bed),
        wake: med((s) => s.wake ?? s.up),
        up: med((s) => s.up),
        value: avg(vals(ss, (s) => colorValue(s, color))),
        on: true,
        ids: ss.map((s) => s.id),
        label: b.label,
      } as ClockRing;
    })
    .filter((x): x is ClockRing => !!x);
}

// ---------------------------------------------------------------------------------------------
// Durée
// ---------------------------------------------------------------------------------------------

/** Tendance lissée : moyenne des nuits à ± 10 jours, une valeur par semaine. */
export function sleepTrend(nights: SSleep[], r: DateRange, today: string): { date: string; value: number }[] {
  const out: { date: string; value: number }[] = [];
  const end = r.end < today ? r.end : today;
  for (let t = dayMs(r.start); t <= dayMs(end); t += 7 * DAY_MS) {
    const ss = nights.filter((s) => s.sleep !== null && Math.abs(dayMs(s.date) - t) <= 10 * DAY_MS);
    const v = avg(vals(ss, (s) => s.sleep));
    if (v !== null) out.push({ date: msDay(t), value: v });
  }
  return out;
}

/** Collines par année : densité des durées (de 4 h à 12 h, par pas de 10 min). */
export function durationHills(nights: SSleep[]): { year: number; median: number; density: number[] }[] {
  const years = [...new Set(nights.map((s) => ymd(s.date).y))].sort();
  return years.map((year) => {
    const v = vals(
      nights.filter((s) => ymd(s.date).y === year),
      (s) => s.sleep,
    );
    const density: number[] = [];
    for (let m = 240; m <= 720; m += 10) density.push(v.reduce((a, x) => a + Math.exp(-Math.pow((m - x) / 25, 2) / 2), 0) / Math.max(1, v.length));
    return { year, median: median(v) ?? 0, density };
  });
}

/** Cycle par jour de la semaine : les valeurs de chaque soir (nuit par nuit sur 30 jours, médianes par mois sinon). */
export function weekdayCycle(nights: SSleep[], f: (s: SSleep) => number | null, kind: PeriodKind): { values: number[]; mean: number | null; ids: string[] }[] {
  return [0, 1, 2, 3, 4, 5, 6].map((wd) => {
    const ss = nights.filter((s) => s.wd === wd && f(s) !== null);
    let values: number[];
    if (kind === '30') values = ss.map((s) => f(s)!);
    else {
      const byM = new Map<string, number[]>();
      for (const s of ss) {
        const k = s.date.slice(0, 7);
        byM.set(k, [...(byM.get(k) ?? []), f(s)!]);
      }
      values = [...byM.keys()].sort().map((k) => median(byM.get(k)!)!);
    }
    return { values, mean: avg(ss.map((s) => f(s)!)), ids: ss.map((s) => s.id) };
  });
}

// ---------------------------------------------------------------------------------------------
// Qualité, énergie, humeur au réveil
// ---------------------------------------------------------------------------------------------

export function levelCounts(list: SSleep[], f: (s: SSleep) => number | null, levels: number[]): { level: number; n: number; ids: string[] }[] {
  return levels.map((l) => {
    const ss = list.filter((s) => f(s) === l);
    return { level: l, n: ss.length, ids: ss.map((s) => s.id) };
  });
}

/** Par jour (calendrier, pixels) : moyennes arrondies de la qualité, de l'énergie et de l'humeur. */
export interface SleepDay {
  date: string;
  n: number;
  ids: string[];
  quality: number | null;
  energy: number | null;
  mood: number | null;
}
export function sleepDays(list: SSleep[]): Map<string, SleepDay> {
  const map = new Map<string, SSleep[]>();
  for (const s of list) map.set(s.date, [...(map.get(s.date) ?? []), s]);
  const out = new Map<string, SleepDay>();
  for (const [date, ss] of map) {
    const r = (f: (s: SSleep) => number | null) => {
      const a = avg(vals(ss, f));
      return a === null ? null : Math.round(a);
    };
    out.set(date, { date, n: ss.length, ids: ss.map((s) => s.id), quality: r((s) => s.quality), energy: r((s) => s.energy), mood: r((s) => s.mood) });
  }
  return out;
}

/** Moyenne mensuelle d'une mesure, du premier mois de la période au mois d'aujourd'hui. */
export function monthlyMean(list: SSleep[], r: DateRange, today: string, f: (s: SSleep) => number | null): { label: string; value: number | null }[] {
  return eachMonth(r)
    .filter(({ y, m }) => monthStart(y, m) <= today)
    .map(({ y, m }) => ({ label: m === 0 ? String(y) : MONTHS_SHORT[m], value: avg(vals(sleepsIn(list, { start: monthStart(y, m), end: monthEnd(y, m) }), f)) }));
}

/** Matrice qualité (colonnes) × énergie (lignes, de 5 à 1). */
export function qualityEnergyMatrix(list: SSleep[]): { counts: number[][]; mood: (number | null)[][]; ids: string[][][] } {
  const rows = [5, 4, 3, 2, 1];
  const ids = rows.map((e) => [1, 2, 3, 4, 5].map((q) => list.filter((s) => s.energy === e && s.quality === q).map((s) => s.id)));
  const counts = ids.map((r) => r.map((c) => c.length));
  const mood = rows.map((e) => [1, 2, 3, 4, 5].map((q) => avg(vals(list.filter((s) => s.energy === e && s.quality === q), (s) => s.mood))));
  return { counts, mood, ids };
}

/** Quadrants durée × qualité (7 h, qualité « moyenne » = 3). */
export function quadrants(list: SSleep[]): { points: { hours: number; quality: number; zone: number; id: string }[]; zones: { n: number; ids: string[] }[] } {
  const points = list
    .filter((s) => s.sleep !== null && s.quality !== null)
    .map((s) => {
      const long = s.sleep! >= 420;
      const good = s.quality! >= 3;
      return { hours: s.sleep! / 60, quality: s.quality!, zone: long ? (good ? 0 : 1) : good ? 2 : 3, id: s.id };
    });
  const zones = [0, 1, 2, 3].map((z) => {
    const p = points.filter((x) => x.zone === z);
    return { n: p.length, ids: p.map((x) => x.id) };
  });
  return { points, zones };
}

export function wakeFaces(list: SSleep[], max = 5): { image: string; n: number; ids: string[] }[] {
  const map = new Map<string, { image: string; n: number; ids: string[] }>();
  for (const s of list) {
    if (s.mood === null && !s.moodEmoji) continue;
    const image = moodImageFor(s.moodEmoji, s.mood);
    if (!image) continue;
    const e = map.get(image) ?? { image, n: 0, ids: [] };
    e.n++;
    e.ids.push(s.id);
    map.set(image, e);
  }
  return [...map.values()].sort((a, b) => b.n - a.n).slice(0, max);
}

/** Humeur au réveil moyenne par semaine de chaque année (mandala des années). */
export function weeklyWakeMood(list: SSleep[], years: number[], first: string, today: string): { year: number; weeks: (number | null | 'none')[] }[] {
  return years.map((year) => {
    const weeks: (number | null | 'none')[] = [];
    for (let w = 0; w < 52; w++) {
      const start = msDay(Date.UTC(year, 0, 1) + w * 7 * DAY_MS);
      const end = addDays(start, 6);
      if (end < first || start > today) {
        weeks.push('none');
        continue;
      }
      const a = avg(vals(sleepsIn(list, { start, end }), (s) => s.mood));
      weeks.push(a === null ? null : Math.round(a));
    }
    return { year, weeks };
  });
}

// ---------------------------------------------------------------------------------------------
// Émotions au réveil
// ---------------------------------------------------------------------------------------------

export function wakeEmotionRadar(cur: SSleep[], prev: SSleep[], max = 10): { label: string; n: number; share: number; prevShare: number; ids: string[] }[] {
  const count = (list: SSleep[]) => {
    const m = new Map<string, number>();
    for (const s of list) for (const e of s.emotions) m.set(e, (m.get(e) ?? 0) + 1);
    return m;
  };
  const c = count(cur);
  const p = count(prev);
  const ct = [...c.values()].reduce((a, b) => a + b, 0) || 1;
  const pt = [...p.values()].reduce((a, b) => a + b, 0) || 1;
  const order = EMOTIONS.map((e) => e.label);
  const top = [...c.keys()].sort((a, b) => c.get(b)! - c.get(a)! || a.localeCompare(b)).slice(0, max);
  top.sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)));
  return top.map((label) => ({ label, n: c.get(label)!, share: c.get(label)! / ct, prevShare: (p.get(label) ?? 0) / pt, ids: cur.filter((s) => s.emotions.includes(label)).map((s) => s.id) }));
}

// ---------------------------------------------------------------------------------------------
// Endormissement, lever, réveils
// ---------------------------------------------------------------------------------------------

export type OnsetMeasure = 'latence' | 'lever' | 'reveils';
export const ONSET_BINS: Record<OnsetMeasure, { label: string; lo: number; hi: number; color: string }[]> = {
  latence: [
    { label: '< 10 min', lo: 0, hi: 10, color: '#7fc7a8' },
    { label: '10-20 min', lo: 10, hi: 20, color: '#d2a64b' },
    { label: '20-30 min', lo: 20, hi: 30, color: '#d2a64b' },
    { label: '30-45 min', lo: 30, hi: 45, color: '#c4708a' },
    { label: '45 min +', lo: 45, hi: 1e9, color: '#c4708a' },
  ],
  lever: [
    { label: '< 5 min', lo: 0, hi: 5, color: '#7fc7a8' },
    { label: '5-10 min', lo: 5, hi: 10, color: '#d2a64b' },
    { label: '10-20 min', lo: 10, hi: 20, color: '#d2a64b' },
    { label: '20-30 min', lo: 20, hi: 30, color: '#c4708a' },
    { label: '30 min +', lo: 30, hi: 1e9, color: '#c4708a' },
  ],
  reveils: [
    { label: 'aucun', lo: 0, hi: 1, color: '#7fc7a8' },
    { label: '1', lo: 1, hi: 2, color: '#9aa6e0' },
    { label: '2', lo: 2, hi: 3, color: '#9aa6e0' },
    { label: '3 et +', lo: 3, hi: 1e9, color: '#c4708a' },
  ],
};

export function onsetHistogram(list: SSleep[], m: OnsetMeasure): { bins: { label: string; color: string; n: number; ids: string[] }[]; median: number | null; mean: number | null } {
  const f = METRIC_OF[m];
  const withV = list.filter((s) => f(s) !== null);
  return {
    bins: ONSET_BINS[m].map((b) => {
      const ss = withV.filter((s) => f(s)! >= b.lo && f(s)! < b.hi);
      return { label: b.label, color: b.color, n: ss.length, ids: ss.map((s) => s.id) };
    }),
    median: median(withV.map((s) => f(s)!)),
    mean: avg(withV.map((s) => f(s)!)),
  };
}

// ---------------------------------------------------------------------------------------------
// Régularité
// ---------------------------------------------------------------------------------------------

/** Nuits du week-end = coucher le vendredi ou le samedi soir. */
export const isWeekendNight = (s: SSleep) => s.wd === 4 || s.wd === 5;

export function regularity(nights: SSleep[]): { rows: { key: 'coucher' | 'milieu' | 'lever'; week: number | null; weekend: number | null }[]; sdBed: number | null; extraSleep: number | null } {
  const wk = nights.filter((s) => !isWeekendNight(s));
  const we = nights.filter(isWeekendNight);
  const mid = (s: SSleep) => (s.asleep !== null && s.wake !== null ? (bedClock(s.asleep) + bedClock(s.asleep) + (s.wake - s.asleep)) / 2 : null);
  const row = (key: 'coucher' | 'milieu' | 'lever', f: (s: SSleep) => number | null) => ({ key, week: median(vals(wk, f)), weekend: median(vals(we, f)) });
  const beds = vals(nights, (s) => (s.bed === null ? null : bedClock(s.bed)));
  const a = avg(vals(we, (s) => s.sleep));
  const b = avg(vals(wk, (s) => s.sleep));
  return {
    rows: [
      row('coucher', (s) => (s.bed === null ? null : bedClock(s.bed))),
      row('milieu', mid),
      row('lever', (s) => (s.up === null || s.bed === null ? null : bedClock(s.bed) + (s.up - s.bed))),
    ],
    sdBed: beds.length >= 2 ? stdDev(beds) : null,
    extraSleep: a !== null && b !== null ? a - b : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Où tu dors (multi-courbes)
// ---------------------------------------------------------------------------------------------

export function placeLines(
  nights: SSleep[],
  bks: Bucket[],
  metric: 'energie' | 'qualite' | 'duree',
): { place: string; n: number; points: (number | null)[]; mean: number | null; ids: string[] }[] {
  const f = METRIC_OF[metric];
  const counts = new Map<string, number>();
  for (const s of nights) for (const p of s.places) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts.keys()]
    .filter((p) => counts.get(p)! >= 3)
    .sort((a, b) => counts.get(b)! - counts.get(a)!)
    .slice(0, 6)
    .map((place) => {
      const ss = nights.filter((s) => s.places.includes(place));
      return { place, n: ss.length, points: bks.map((b) => avg(vals(inBucket(ss, b), f))), mean: avg(vals(ss, f)), ids: ss.map((s) => s.id) };
    });
}

// ---------------------------------------------------------------------------------------------
// Siestes
// ---------------------------------------------------------------------------------------------

export function napStats(naps: SSleep[]): { n: number; avgDuration: number | null; usualStart: number | null } {
  return { n: naps.length, avgDuration: avg(vals(naps, (s) => s.sleep ?? s.inBed)), usualStart: median(vals(naps, (s) => (s.bed === null ? null : s.bed % 1440))) };
}

/** La nuit suivante : nuits dont le coucher a lieu le jour d'une sieste, comparées aux autres. */
export function afterNap(nights: SSleep[], naps: SSleep[]): { metric: SleepMetric; without: number | null; after: number | null; ids: string[] }[] {
  const napDays = new Set(naps.map((s) => s.date));
  const after = nights.filter((s) => napDays.has(s.date));
  const without = nights.filter((s) => !napDays.has(s.date));
  return (['latence', 'duree', 'qualite', 'energie', 'humeur'] as SleepMetric[]).map((metric) => ({
    metric,
    without: avg(vals(without, METRIC_OF[metric])),
    after: avg(vals(after, METRIC_OF[metric])),
    ids: after.map((s) => s.id),
  }));
}

// ---------------------------------------------------------------------------------------------
// Facteurs de la veille
// ---------------------------------------------------------------------------------------------

export function factorRanking(nights: SSleep[], r: DateRange, today: string): { factor: string; n: number; share: number; monthly: number[]; ids: string[] }[] {
  const counts = new Map<string, number>();
  for (const s of nights) for (const f of s.factors) counts.set(f, (counts.get(f) ?? 0) + 1);
  const months = eachMonth(r).filter(({ y, m }) => monthStart(y, m) <= today);
  return [...counts.keys()]
    .sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b))
    .map((factor) => ({
      factor,
      n: counts.get(factor)!,
      share: counts.get(factor)! / Math.max(1, nights.length),
      monthly: months.map(({ y, m }) => {
        const ss = sleepsIn(nights, { start: monthStart(y, m), end: monthEnd(y, m) });
        return ss.length ? ss.filter((s) => s.factors.includes(factor)).length / ss.length : 0;
      }),
      ids: nights.filter((s) => s.factors.includes(factor)).map((s) => s.id),
    }));
}

export const HARVEY_METRICS: SleepMetric[] = ['duree', 'qualite', 'energie', 'latence', 'reveils', 'humeur'];

/**
 * Pastilles de Harvey : pour chaque facteur et chaque mesure, la différence entre les soirs avec et sans ce facteur.
 * `level` de 0 à 4 (quart de pastille) relatif au plus gros écart de la mesure ; `better` selon le sens de la mesure.
 */
export function factorEffects(nights: SSleep[]): { factor: string; n: number; cells: { metric: SleepMetric; with: number | null; without: number | null; diff: number | null; level: number; better: boolean }[]; ids: string[] }[] {
  const factors = [...new Set(nights.flatMap((s) => s.factors))];
  const raw = factors.map((factor) => {
    const w = nights.filter((s) => s.factors.includes(factor));
    const wo = nights.filter((s) => !s.factors.includes(factor));
    return {
      factor,
      n: w.length,
      ids: w.map((s) => s.id),
      cells: HARVEY_METRICS.map((metric) => {
        const a = avg(vals(w, METRIC_OF[metric]));
        const b = avg(vals(wo, METRIC_OF[metric]));
        return { metric, with: a, without: b, diff: a !== null && b !== null ? a - b : null };
      }),
    };
  });
  const maxAbs = HARVEY_METRICS.map((_, j) => Math.max(1e-6, ...raw.map((r) => Math.abs(r.cells[j].diff ?? 0))));
  return raw
    .sort((a, b) => b.n - a.n || a.factor.localeCompare(b.factor))
    .map((r) => ({
      ...r,
      cells: r.cells.map((c, j) => ({
        ...c,
        level: c.diff === null ? 0 : Math.min(4, Math.round((Math.abs(c.diff) / maxAbs[j]) * 4)),
        better: c.diff !== null && (METRIC_GOOD_UP[c.metric] ? c.diff > 0 : c.diff < 0),
      })),
    }));
}

export { WEEKDAYS_SHORT };
