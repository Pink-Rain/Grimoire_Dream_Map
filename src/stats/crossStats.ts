/**
 * Calculs des statistiques « Croisées » rêves × sommeil (sans interface).
 * Chaque rêve est relié à un sommeil : d'abord par son `sleepId`, sinon (anciens rêves) à la seule nuit qui
 * finit le jour du rêve. Les siestes (coucher entre 11 h et 19 h) sont gardées à part.
 */
import { isLucid, type SDream } from './dreamStats';
import { addDays, dayMs, DAY_MS, eachDay, eachMonth, monthEnd, monthStart, MONTHS_SHORT, msDay, weekday, ymd, type DateRange, type PeriodKind } from './periods';
import { avg, DURATION_BINS, median, QUALITY_LABELS, type SSleep } from './sleepStats';

/** Un sommeil et les rêves notés pendant ce sommeil (triés par heure de création). */
export interface XNight {
  s: SSleep;
  dreams: SDream[];
}

/** Jour du réveil (le coucher peut être la veille). */
export function sleepEnd(s: SSleep): string {
  const t = s.wake ?? s.up ?? s.asleep ?? s.bed;
  return t === null ? s.date : addDays(s.date, Math.floor(t / 1440));
}

/** Relie les rêves aux sommeils. Rêves sans sommeil connu : ignorés ici. */
export function linkNights(sleeps: SSleep[], dreams: SDream[]): XNight[] {
  const byId = new Map(sleeps.map((s) => [s.id, { s, dreams: [] as SDream[] }]));
  const nightsEnding = new Map<string, XNight[]>();
  for (const x of byId.values()) {
    if (x.s.nap) continue;
    const k = sleepEnd(x.s);
    nightsEnding.set(k, [...(nightsEnding.get(k) ?? []), x]);
  }
  for (const d of dreams) {
    const linked = d.sleepId ? byId.get(d.sleepId) : undefined;
    if (linked) {
      linked.dreams.push(d);
      continue;
    }
    if (d.sleepId) continue; // lié à un sommeil supprimé
    const cands = nightsEnding.get(d.date) ?? [];
    if (cands.length === 1) cands[0].dreams.push(d);
  }
  const out = [...byId.values()];
  out.forEach((x) => x.dreams.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  return out.sort((a, b) => a.s.date.localeCompare(b.s.date) || (a.s.bed ?? 0) - (b.s.bed ?? 0));
}

export const nightsIn = (list: XNight[], r: DateRange) => list.filter((x) => x.s.date >= r.start && x.s.date <= r.end);
export const hasDream = (x: XNight) => x.dreams.length > 0;
export const lucidNight = (x: XNight) => x.dreams.some(isLucid);
/** Le premier rêve noté de la nuit qui a une humeur. */
export const firstMood = (x: XNight) => x.dreams.find((d) => d.mood !== null)?.mood ?? null;
export const rateOf = (ns: XNight[]) => (ns.length ? ns.filter(hasDream).length / ns.length : 0);

// ---------------------------------------------------------------------------------------------
// Délai réveil → note
// ---------------------------------------------------------------------------------------------

/** Heure du réveil (millisecondes, heure locale). */
export function wakeMs(s: SSleep): number | null {
  const t = s.wake ?? s.up;
  if (t === null) return null;
  const { y, m, d } = ymd(s.date);
  return new Date(y, m, d, 0, 0).getTime() + t * 60_000;
}

export interface NoteDelay {
  dream: SDream;
  /** Minutes entre le réveil et la première note (rapide ou complète). */
  first: number;
  /** Minutes entre le réveil et le rêve complet (null : note rapide pas encore complétée). */
  full: number | null;
}

/** Délais de chaque rêve (les notes prises avant le réveil noté de plus de 30 min sont ignorées). */
export function noteDelays(nights: XNight[]): NoteDelay[] {
  const out: NoteDelay[] = [];
  for (const x of nights) {
    const w = wakeMs(x.s);
    if (w === null) continue;
    for (const d of x.dreams) {
      const first = (Date.parse(d.createdAt) - w) / 60_000;
      if (!Number.isFinite(first) || first < -30) continue;
      const fullIso = d.completedAt ?? (d.kind === 'full' ? d.createdAt : null);
      const full = fullIso ? Math.max(0, (Date.parse(fullIso) - w) / 60_000) : null;
      out.push({ dream: d, first: Math.max(0, first), full: full !== null && Number.isFinite(full) ? Math.max(full, Math.max(0, first)) : null });
    }
  }
  return out;
}

/** Part des valeurs ≤ chaque seuil (courbe de répartition). */
export function cdf(values: number[], steps: number[]): number[] {
  const n = values.length;
  return steps.map((t) => (n ? values.filter((v) => v <= t).length / n : 0));
}
export const CDF_STEPS = [0, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 480, 720, 1000, 1440];

// ---------------------------------------------------------------------------------------------
// « Selon … » : groupes de nuits
// ---------------------------------------------------------------------------------------------

export type CondKey = 'reveils' | 'duree' | 'qualite' | 'lever' | 'facteurs';
export const COND_LABELS: Record<CondKey, string> = { reveils: 'réveils', duree: 'durée', qualite: 'qualité', lever: 'heure du lever', facteurs: 'facteurs' };
/** « la durée », « l’heure du lever »… pour les phrases. */
export const COND_THE: Record<CondKey, string> = { reveils: 'le nombre de réveils', duree: 'la durée', qualite: 'la qualité', lever: 'l’heure du lever', facteurs: 'la veille' };

export interface CondGroup<T> {
  key: string;
  label: string;
  image?: string;
  items: T[];
}

/** Les groupes d'une condition (ordre naturel ; facteurs : les 8 plus fréquents). */
export function condTests(nights: XNight[], k: CondKey): { key: string; label: string; image?: string; test: (x: XNight) => boolean }[] {
  if (k === 'reveils')
    return [
      { key: '0', label: 'aucun réveil', test: (x) => x.s.wake !== null && x.s.wakes === 0 },
      { key: '1', label: '1 réveil', test: (x) => x.s.wake !== null && x.s.wakes === 1 },
      { key: '2', label: '2 réveils', test: (x) => x.s.wake !== null && x.s.wakes === 2 },
      { key: '3', label: '3 et +', test: (x) => x.s.wake !== null && x.s.wakes >= 3 },
    ];
  if (k === 'duree') return DURATION_BINS.map(([label, a, b]) => ({ key: label, label, test: (x: XNight) => x.s.sleep !== null && x.s.sleep >= a && x.s.sleep < b }));
  if (k === 'qualite') return QUALITY_LABELS.map((label, i) => ({ key: String(i + 1), label, image: `qualite-${i + 1}`, test: (x: XNight) => x.s.quality === i + 1 }));
  if (k === 'lever') {
    const up = (x: XNight) => (x.s.up ?? x.s.wake) === null ? null : (x.s.up ?? x.s.wake)! % 1440;
    const between = (a: number, b: number) => (x: XNight) => {
      const u = up(x);
      return u !== null && u >= a && u < b;
    };
    return [
      { key: 'a', label: 'avant 7 h 30', test: between(0, 450) },
      { key: 'b', label: '7 h 30 - 8 h 30', test: between(450, 510) },
      { key: 'c', label: '8 h 30 - 9 h 30', test: between(510, 570) },
      { key: 'd', label: 'après 9 h 30', test: between(570, 1440) },
    ];
  }
  const freq = new Map<string, number>();
  nights.forEach((x) => x.s.factors.forEach((f) => freq.set(f, (freq.get(f) ?? 0) + 1)));
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([f]) => ({ key: f, label: f, test: (x: XNight) => x.s.factors.includes(f) }));
}

export function condGroups(nights: XNight[], k: CondKey): CondGroup<XNight>[] {
  return condTests(nights, k)
    .map((t) => ({ key: t.key, label: t.label, image: t.image, items: nights.filter(t.test) }))
    .filter((g) => g.items.length > 0);
}

// ---------------------------------------------------------------------------------------------
// 1. Nuits avec ou sans rêve
// ---------------------------------------------------------------------------------------------

export interface RecallGroup {
  key: string;
  label: string;
  image?: string;
  n: number;
  withDream: number;
  rate: number;
  ids: string[];
  few: boolean;
}

export function recallGroups(nights: XNight[], k: CondKey, kind: PeriodKind): { groups: RecallGroup[]; overall: number; phrase: string } {
  const minN = kind === '30' ? 4 : 10;
  const groups = condGroups(nights, k).map((g) => ({ key: g.key, label: g.label, image: g.image, n: g.items.length, withDream: g.items.filter(hasDream).length, rate: rateOf(g.items), ids: g.items.map((x) => x.s.id), few: g.items.length < minN }));
  const overall = rateOf(nights);
  if (!groups.length) return { groups, overall, phrase: '' };
  const solid = groups.filter((g) => !g.few);
  const pool = solid.length >= 2 ? solid : groups;
  const best = pool.reduce((a, g) => (g.rate > a.rate ? g : a), pool[0]);
  const worst = pool.reduce((a, g) => (g.rate < a.rate ? g : a), pool[0]);
  let phrase: string;
  if (pool.length < 2) phrase = `« ${best.label} » : ${Math.round(best.rate * 100)} % des nuits avec un rêve noté.`;
  else if (worst.rate > 0 && best.rate / worst.rate < 1.15) phrase = `Ici, ${COND_THE[k]} ne change presque rien : environ ${Math.round(overall * 100)} % de nuits avec un rêve noté dans chaque cas.`;
  else if (worst.rate > 0) phrase = `« ${best.label} » : tu te souviens de tes rêves ${fmt(best.rate / worst.rate)} fois plus souvent qu’avec « ${worst.label} ».`;
  else phrase = `« ${best.label} » : ${Math.round(best.rate * 100)} % des nuits avec un rêve noté ; « ${worst.label} » : aucune.`;
  return { groups, overall, phrase };
}

const fmt = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

// ---------------------------------------------------------------------------------------------
// 3. Rêves lucides et réveils (arbre de fréquences)
// ---------------------------------------------------------------------------------------------

export function wbtbTree(nights: XNight[]) {
  const known = nights.filter((x) => x.s.wake !== null);
  const withW = known.filter((x) => x.s.wakes > 0);
  const noW = known.filter((x) => x.s.wakes === 0);
  const wl = withW.filter(lucidNight);
  const nl = noW.filter(lucidNight);
  const rW = withW.length ? wl.length / withW.length : 0;
  const rN = noW.length ? nl.length / noW.length : 0;
  let phrase: string;
  if (!wl.length && !nl.length) phrase = 'Pas de rêve lucide sur cette période.';
  else if (rN === 0) phrase = 'Tous tes rêves lucides de la période arrivent après une nuit avec réveil.';
  else if (rW / rN < 1.2) phrase = 'Sur cette période, les réveils ne changent pas grand-chose à tes rêves lucides.';
  else phrase = `Avec un réveil dans la nuit, tu fais ${fmt(rW / rN)} fois plus de rêves lucides : c’est le principe du « réveil puis rendormissement ».`;
  return { total: known.length, withW, noW, withWLucid: wl, noWLucid: nl, rW, rN, phrase };
}

// ---------------------------------------------------------------------------------------------
// 4. Lucidité selon le sommeil (barres divergentes)
// ---------------------------------------------------------------------------------------------

export type LucKey = 'facteurs' | 'duree' | 'lever' | 'sieste';
export interface RateRow {
  key: string;
  label: string;
  n: number;
  hits: number;
  rate: number;
  ids: string[];
  few: boolean;
}

export function lucidityRows(nights: XNight[], naps: XNight[], k: LucKey, kind: PeriodKind): { rows: RateRow[]; base: number; phrase: string } {
  const minN = kind === '30' ? 3 : 8;
  const nightDreams = nights.flatMap((x) => x.dreams);
  const napDreams = naps.flatMap((x) => x.dreams);
  const groups: { key: string; label: string; ds: SDream[] }[] =
    k === 'sieste'
      ? [
          { key: 'sieste', label: 'rêves de sieste', ds: napDreams },
          { key: 'nuit', label: 'rêves de nuit', ds: nightDreams },
        ]
      : condTests(nights, k).map((t) => ({ key: t.key, label: t.label, ds: nights.filter(t.test).flatMap((x) => x.dreams) }));
  const all = k === 'sieste' ? [...nightDreams, ...napDreams] : nightDreams;
  const base = all.length ? all.filter(isLucid).length / all.length : 0;
  const rows = groups
    .filter((g) => g.ds.length)
    .map((g) => {
      const hits = g.ds.filter(isLucid).length;
      return { key: g.key, label: g.label, n: g.ds.length, hits, rate: hits / g.ds.length, ids: g.ds.map((d) => d.id), few: g.ds.length < minN };
    })
    .sort((a, b) => b.rate - a.rate);
  const sp = rows.filter((r) => !r.few);
  let phrase = '';
  if (rows.length && rows[0].rate === 0) phrase = 'Aucun rêve lucide dans ces cas sur cette période.';
  else if (sp.length > 1) phrase = `Avec « ${sp[0].label} », ${Math.round(sp[0].rate * 100)} % de tes rêves sont lucides ; avec « ${sp[sp.length - 1].label} », ${Math.round(sp[sp.length - 1].rate * 100)} %.`;
  else if (rows.length > 1) phrase = `Avec « ${rows[0].label} », ${Math.round(rows[0].rate * 100)} % de tes rêves sont lucides (peu de rêves pour comparer).`;
  return { rows, base, phrase };
}

// ---------------------------------------------------------------------------------------------
// 5. Humeur du rêve × humeur au réveil (flux)
// ---------------------------------------------------------------------------------------------

export function moodFlows(nights: XNight[]) {
  const counts = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 0));
  const ids: string[][][] = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => [] as string[]));
  let same = 0;
  let better = 0;
  let worse = 0;
  for (const x of nights) {
    const a = firstMood(x);
    const b = x.s.mood;
    if (a === null || b === null) continue;
    counts[a][b]++;
    ids[a][b].push(x.s.id);
    if (a === b) same++;
    else if (b > a) better++;
    else worse++;
  }
  const total = same + better + worse;
  const phrase = total ? `Ton humeur au réveil reprend celle du rêve ${Math.round((same / total) * 10)} fois sur 10 ; elle est meilleure ${Math.round((better / total) * 10)} fois sur 10.` : '';
  return { counts, ids, total, same, better, worse, phrase };
}

// ---------------------------------------------------------------------------------------------
// 6. Énergie au réveil selon le rêve (tableau)
// ---------------------------------------------------------------------------------------------

export type DreamMeasure = 'humeur' | 'lucidite' | 'clarte';
export const DREAM_MEASURE_LEVELS: Record<DreamMeasure, number[]> = { humeur: [0, 1, 2, 3, 4, 5], lucidite: [0, 1, 2, 3, 4, 5], clarte: [1, 2, 3, 4, 5] };
const measureOf = (k: DreamMeasure) => (d: SDream) => (k === 'humeur' ? d.mood : k === 'lucidite' ? d.lucidity : d.clarity);

/** Lignes = énergie 5 → 1, colonnes = niveaux de la mesure (premier rêve de la nuit qui a cette mesure). */
export function energyMatrix(nights: XNight[], k: DreamMeasure) {
  const levels = DREAM_MEASURE_LEVELS[k];
  const f = measureOf(k);
  const counts = [5, 4, 3, 2, 1].map(() => levels.map(() => 0));
  const ids = [5, 4, 3, 2, 1].map(() => levels.map(() => [] as string[]));
  const byLevel = new Map<number, number[]>();
  for (const x of nights) {
    const v = x.dreams.map(f).find((y) => y !== null);
    if (v === null || v === undefined || x.s.energy === null) continue;
    const j = levels.indexOf(v);
    if (j < 0) continue;
    const i = 5 - x.s.energy;
    counts[i][j]++;
    ids[i][j].push(x.s.id);
    byLevel.set(v, [...(byLevel.get(v) ?? []), x.s.energy]);
  }
  const means = [...byLevel.entries()].map(([lv, es]) => ({ lv, n: es.length, mean: avg(es)! }));
  const pool = means.filter((m) => m.n >= 3).length ? means.filter((m) => m.n >= 3) : means;
  const best = pool.reduce<(typeof pool)[number] | null>((a, m) => (!a || m.mean > a.mean ? m : a), null);
  return { levels, counts, ids, best };
}

// ---------------------------------------------------------------------------------------------
// 7. Humeur du rêve selon la nuit (crêtes)
// ---------------------------------------------------------------------------------------------

export type MoodCond = 'qualite' | 'duree' | 'reveils' | 'facteurs';
export interface MoodRow {
  key: string;
  label: string;
  moods: number[];
  mean: number;
  ids: string[];
  few: boolean;
}

export function dreamMoodRows(nights: XNight[], k: MoodCond, kind: PeriodKind): { rows: MoodRow[]; phrase: string } {
  const minN = kind === '30' ? 3 : 8;
  const rows = condTests(nights, k)
    .map((t) => {
      const ds = nights.filter(t.test).flatMap((x) => x.dreams.filter((d) => d.mood !== null));
      return { key: t.key, label: t.label, moods: ds.map((d) => d.mood!), mean: avg(ds.map((d) => d.mood!)) ?? 0, ids: ds.map((d) => d.id), few: ds.length < minN };
    })
    .filter((r) => r.moods.length);
  if (!rows.length) return { rows, phrase: '' };
  const solid = rows.filter((r) => !r.few);
  const pool = solid.length >= 2 ? solid : rows;
  const hi = pool.reduce((a, r) => (r.mean > a.mean ? r : a), pool[0]);
  const lo = pool.reduce((a, r) => (r.mean < a.mean ? r : a), pool[0]);
  const lab = (v: number) => MOOD_NAMES[Math.max(0, Math.min(5, Math.round(v)))];
  const phrase = pool.length < 2 || hi.mean - lo.mean < 0.3 ? 'Ici, ça ne change presque rien à l’humeur de tes rêves.' : `Avec « ${hi.label} », tes rêves sont en moyenne « ${lab(hi.mean)} » ; avec « ${lo.label} », « ${lab(lo.mean)} ».`;
  return { rows, phrase };
}
const MOOD_NAMES = ['Horrible', 'Mauvaise', 'Mitigé', 'Okay', 'Bien', 'Excellente'];

/** Densité lissée (noyau gaussien) d'humeurs de 0 à 5, normalisée à 1 au maximum. */
export function moodDensity(moods: number[], steps = 50, bw = 0.55): number[] {
  const out = Array.from({ length: steps + 1 }, (_, j) => {
    const x = (j / steps) * 5;
    return moods.reduce((a, m) => a + Math.exp(-((x - m) ** 2) / (2 * bw * bw)), 0);
  });
  const mx = Math.max(1e-9, ...out);
  return out.map((v) => v / mx);
}

// ---------------------------------------------------------------------------------------------
// 9. Rêves de sieste et de nuit (radar)
// ---------------------------------------------------------------------------------------------

export const RADAR_AXES: { key: string; label: string; f: (d: SDream) => number | null; show: (v: number) => string; unit: string }[] = [
  { key: 'mots', label: 'Longueur', f: (d) => Math.min(1, d.words / 600), show: (v) => String(Math.round(v * 600)), unit: ' mots' },
  { key: 'lucid', label: 'Lucidité', f: (d) => (d.lucidity === null ? null : d.lucidity / 5), show: (v) => fmt(v * 5), unit: ' / 5' },
  { key: 'mood', label: 'Humeur', f: (d) => (d.mood === null ? null : d.mood / 5), show: (v) => fmt(v * 5), unit: ' / 5' },
  { key: 'clarity', label: 'Clarté', f: (d) => (d.clarity === null ? null : (d.clarity - 1) / 4), show: (v) => fmt(1 + v * 4), unit: ' / 5' },
];

export function napVsNight(nights: XNight[], naps: XNight[]) {
  const nap = naps.flatMap((x) => x.dreams);
  const night = nights.flatMap((x) => x.dreams);
  const mean = (ds: SDream[], f: (d: SDream) => number | null) => avg(ds.map(f).filter((v): v is number => v !== null));
  const axes = RADAR_AXES.map((a) => ({ ...a, nap: mean(nap, a.f), night: mean(night, a.f) }));
  const wN = avg(nap.map((d) => d.words));
  const wD = avg(night.map((d) => d.words));
  const phrase = nap.length && wN !== null && wD !== null ? `Tes rêves de sieste : ${Math.round(wN)} mots en moyenne, contre ${Math.round(wD)} mots la nuit.` : 'Pas de rêve de sieste sur cette période.';
  return { nap, night, axes, phrase };
}

// ---------------------------------------------------------------------------------------------
// 10. Jour par jour (calendrier en cercle)
// ---------------------------------------------------------------------------------------------

export interface DayUnit {
  start: string;
  end: string;
  /** Repère affiché au bord du cercle (premier jour du mois, de l'année…), sinon ''. */
  mark: string;
  future: boolean;
  quality: number | null;
  mood: number | null;
  clarity: number | null;
  sleepIds: string[];
  n: number;
}

/** Un rayon par jour (30 jours, 1 an), par semaine (6 mois) ou par mois (Tout). */
export function dayUnits(nights: XNight[], r: DateRange, kind: PeriodKind, today: string): DayUnit[] {
  const spans: { start: string; end: string; mark: string }[] = [];
  if (kind === '30' || kind === '1a')
    eachDay(r).forEach((d) => {
      const { d: dd, m } = ymd(d);
      spans.push({ start: d, end: d, mark: kind === '30' ? (dd % 7 === 1 ? String(dd) : '') : dd === 1 ? MONTHS_SHORT[m] : '' });
    });
  else if (kind === '6m') {
    for (let t = dayMs(addDays(r.start, -weekday(r.start))); t <= dayMs(r.end); t += 7 * DAY_MS) {
      const a = msDay(t) < r.start ? r.start : msDay(t);
      const b = msDay(t + 6 * DAY_MS) > r.end ? r.end : msDay(t + 6 * DAY_MS);
      const firstOfMonth = eachDay({ start: a, end: b }).find((d) => ymd(d).d === 1);
      spans.push({ start: a, end: b, mark: firstOfMonth ? MONTHS_SHORT[ymd(firstOfMonth).m] : '' });
    }
  } else eachMonth(r).forEach(({ y, m }, i) => spans.push({ start: monthStart(y, m), end: monthEnd(y, m), mark: m === 0 || i === 0 ? String(y) : '' }));
  return spans.map((sp) => {
    const ns = nights.filter((x) => x.s.date >= sp.start && x.s.date <= sp.end);
    const ds = ns.flatMap((x) => x.dreams);
    const num = (a: (number | null)[]) => avg(a.filter((v): v is number => v !== null));
    return {
      ...sp,
      future: sp.start > today,
      quality: num(ns.map((x) => x.s.quality)),
      mood: num(ds.map((d) => d.mood)),
      clarity: num(ds.map((d) => d.clarity)),
      sleepIds: ns.map((x) => x.s.id),
      n: ns.length,
    };
  });
}

export function goodBadPhrase(nights: XNight[]): string {
  const good = nights.filter((x) => x.s.quality !== null && x.s.quality >= 4 && firstMood(x) !== null);
  const bad = nights.filter((x) => x.s.quality !== null && x.s.quality <= 2 && firstMood(x) !== null);
  if (!good.length || !bad.length) return 'Il faut quelques bonnes et mauvaises nuits avec un rêve pour comparer : regarde sur une période plus longue.';
  const g = avg(good.map((x) => firstMood(x)!))!;
  const b = avg(bad.map((x) => firstMood(x)!))!;
  return `Après une bonne nuit, ton rêve est en moyenne « ${MOOD_NAMES[Math.round(g)]} » ; après une mauvaise, « ${MOOD_NAMES[Math.round(b)]} ».`;
}

// ---------------------------------------------------------------------------------------------
// Récap (en bref)
// ---------------------------------------------------------------------------------------------

export interface CrossTotals {
  nights: number;
  withDream: number;
  rate: number | null;
  delay: number | null;
  lucW: number | null;
  lucO: number | null;
  same: number | null;
  eGood: number | null;
  eBad: number | null;
  napDreams: number;
  napLuc: number | null;
  nightLuc: number | null;
}

export function crossTotals(nights: XNight[], naps: XNight[]): CrossTotals {
  const withDream = nights.filter(hasDream);
  const t = wbtbTree(nights);
  const flows = moodFlows(nights);
  const ds = nights.flatMap((x) => x.dreams);
  const napDs = naps.flatMap((x) => x.dreams);
  const good = nights.filter((x) => (firstMood(x) ?? -1) >= 4 && x.s.energy !== null);
  const bad = nights.filter((x) => firstMood(x) !== null && firstMood(x)! <= 1 && x.s.energy !== null);
  return {
    nights: nights.length,
    withDream: withDream.length,
    rate: nights.length ? withDream.length / nights.length : null,
    delay: median(noteDelays(nights).map((d) => d.first)),
    lucW: t.withW.length ? t.rW : null,
    lucO: t.noW.length ? t.rN : null,
    same: flows.total ? flows.same / flows.total : null,
    eGood: avg(good.map((x) => x.s.energy!)),
    eBad: avg(bad.map((x) => x.s.energy!)),
    napDreams: napDs.length,
    napLuc: napDs.length ? napDs.filter(isLucid).length / napDs.length : null,
    nightLuc: ds.length ? ds.filter(isLucid).length / ds.length : null,
  };
}
