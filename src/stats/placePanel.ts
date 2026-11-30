/**
 * Calculs de la page d'un lieu « façon Google Maps » (src/ui/place/PlacePanel.tsx), sans interface :
 * note d'humeur (« 4,3 ●●●●○ »), « Quand tu y rêves » (comme les heures d'affluence), répartition de l'humeur,
 * tri des rêves, « Ses visites dans le temps » (saisons ou jours de la semaine), « Son climat » (barres).
 * Le reste vient de placeStats.ts (sheetKpis, sheetWords, peopleAt, neighboursOf, recipeOf…).
 */
import { avgOf, few, measure, MEAS_KEYS, type MeasKey, type PDream } from './placeStats';
import { addDays, dayMs, daysBetween, eachMonth, MONTHS_SHORT, monthEnd, monthStart, weekday, type DateRange, type PeriodKind } from './periods';

// ---------------------------------------------------------------------------------------------
// Note d'humeur
// ---------------------------------------------------------------------------------------------

/** Humeur moyenne des rêves d'ici (0 à 5), le nombre de rêves avec une humeur et les ronds pleins (sur 5). */
export function moodRating(here: Pick<PDream, 'mood'>[]): { avg: number | null; n: number; dots: number } {
  const avg = avgOf(here.map((d) => d.mood));
  const n = here.filter((d) => d.mood !== null).length;
  return { avg, n, dots: avg === null ? 0 : Math.max(0, Math.min(5, Math.round(avg))) };
}

/** Nombre de rêves par niveau d'humeur (0 = Horrible … 5 = Excellente). */
export function moodCounts(here: Pick<PDream, 'mood'>[]): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  for (const d of here) if (d.mood !== null) out[Math.max(0, Math.min(5, Math.round(d.mood)))]++;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Quand tu y rêves
// ---------------------------------------------------------------------------------------------

export type WhenUnit = 'day' | 'week' | 'month' | 'quarter';

export interface WhenBucket {
  start: string;
  end: string;
  n: number;
  ids: string[];
  label: string;
}

export interface WhenData {
  unit: WhenUnit;
  buckets: WhenBucket[];
  /** La case d'aujourd'hui (null si la période est passée). */
  current: number | null;
  /** La case la plus remplie (la plus récente à égalité), null si aucun rêve. */
  peak: number | null;
  /** Moyenne des cases avant celle d'aujourd'hui, depuis le premier rêve ici (null s'il n'y en a pas). */
  habit: number | null;
  /** Début de la phrase (« En ce moment : », « Au plus fort : ») et la suite. */
  lead: string;
  phrase: string;
  /** Trois repères sous les barres : début, milieu, fin. */
  axis: [string, string, string];
}

/** Granularité selon la période : 30 j → jours, 6 mois → semaines, 1 an → mois, Tout → semaines, mois ou trimestres. */
export function whenUnit(kind: PeriodKind, r: DateRange, today: string): WhenUnit {
  if (kind === '30') return 'day';
  if (kind === '6m') return 'week';
  if (kind === '1a') return 'month';
  const span = daysBetween(r.start, r.end < today ? r.end : today);
  return span <= 190 ? 'week' : span <= 4 * 366 ? 'month' : 'quarter';
}

const dayLabel = (d: string) => `${Number(d.slice(8))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;
const NOW_WORD: Record<WhenUnit, string> = { day: 'aujourd’hui', week: 'cette semaine', month: 'ce mois-ci', quarter: 'ce trimestre' };

/** Les cases de la période (jamais dans le futur), avec les rêves d'ici dans chacune. */
export function whenBuckets(kind: PeriodKind, r: DateRange, today: string, here: Pick<PDream, 'id' | 'date'>[], firstDate?: string | null): WhenData {
  const unit = whenUnit(kind, r, today);
  const end = r.end < today ? r.end : today;
  const spans: { start: string; end: string; label: string }[] = [];
  if (unit === 'day') for (let d = r.start; d <= end; d = addDays(d, 1)) spans.push({ start: d, end: d, label: dayLabel(d) });
  else if (unit === 'week') {
    for (let d = addDays(r.start, -weekday(r.start)); d <= end; d = addDays(d, 7)) spans.push({ start: d, end: addDays(d, 6), label: `sem. du ${dayLabel(d)}` });
  } else {
    const months = eachMonth({ start: r.start, end });
    const years = new Set(months.map((m) => m.y)).size > 1;
    if (unit === 'month') for (const { y, m } of months) spans.push({ start: monthStart(y, m), end: monthEnd(y, m), label: `${MONTHS_SHORT[m]}${years ? ' ' + y : ''}` });
    else
      for (const { y, m } of months) {
        if (m % 3 !== 0 && spans.length) continue;
        const q = Math.floor(m / 3);
        spans.push({ start: monthStart(y, q * 3), end: monthEnd(y, q * 3 + 2), label: `T${q + 1} ${y}` });
      }
  }
  const buckets: WhenBucket[] = spans.map((s) => ({ ...s, n: 0, ids: [] }));
  for (const d of here) {
    const b = buckets.find((x) => d.date >= x.start && d.date <= x.end);
    if (b) {
      b.n++;
      b.ids.push(d.id);
    }
  }
  const nowIn = today >= r.start && today <= r.end;
  const current = nowIn ? buckets.findIndex((b) => today >= b.start && today <= b.end) : -1;
  let peak: number | null = null;
  buckets.forEach((b, i) => {
    if (b.n && (peak === null || b.n >= buckets[peak].n)) peak = i;
  });
  const from = firstDate ? Math.max(0, buckets.findIndex((b) => b.end >= firstDate)) : 0;
  const before = current > 0 ? buckets.slice(from, current) : [];
  const habit = before.length ? before.reduce((a, b) => a + b.n, 0) / before.length : null;

  let lead = '';
  let phrase = '';
  if (current >= 0) {
    const n = buckets[current].n;
    lead = 'En ce moment :';
    const when = NOW_WORD[unit];
    phrase = n ? `${n} rêve${n > 1 ? 's' : ''} ici ${when}` : `pas de rêve ici ${when}`;
    if (habit !== null) phrase += Math.abs(n - habit) < Math.max(0.5, habit * 0.25) ? ', comme d’habitude' : n > habit ? ', plus que d’habitude' : ', moins que d’habitude';
    phrase += '.';
  } else if (peak !== null) {
    const b = buckets[peak];
    lead = 'Au plus fort :';
    phrase = `${unit === 'day' ? 'le ' : unit === 'month' ? 'en ' : ''}${b.label}, ${b.n} rêve${b.n > 1 ? 's' : ''}.`;
  }
  const last = buckets.length - 1;
  const axis: [string, string, string] = buckets.length
    ? [buckets[0].label, buckets[Math.floor(last / 2)].label, current === last && last > 0 ? NOW_WORD[unit] : buckets[last].label]
    : ['', '', ''];
  return { unit, buckets, current: current >= 0 ? current : null, peak, habit, lead, phrase, axis };
}

// ---------------------------------------------------------------------------------------------
// Ses rêves : tri
// ---------------------------------------------------------------------------------------------

export type DreamSort = 'recent' | 'lucid' | 'happy';

/** Les plus récents ; les plus lucides ; les plus heureux (sans valeur : à la fin ; à égalité : le plus récent d'abord). */
export function sortDreams<T extends Pick<PDream, 'id' | 't' | 'lucid' | 'mood'>>(list: T[], mode: DreamSort): T[] {
  const key = (d: T) => (mode === 'lucid' ? d.lucid : mode === 'happy' ? d.mood : 0);
  return [...list].sort((a, b) => {
    if (mode !== 'recent') {
      const ka = key(a);
      const kb = key(b);
      if (ka === null && kb !== null) return 1;
      if (kb === null && ka !== null) return -1;
      if (ka !== null && kb !== null && ka !== kb) return kb - ka;
    }
    return b.t - a.t || a.id.localeCompare(b.id);
  });
}

/** Le début d'un récit : au plus `max` caractères, coupé à un mot, avec « … ». */
export function excerpt(text: string, max = 150): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.!?…-]+$/, '') + '…';
}

// ---------------------------------------------------------------------------------------------
// Ses visites dans le temps
// ---------------------------------------------------------------------------------------------

const SEASONS = ['hiver', 'printemps', 'été', 'automne'];
const SEASON_IN = ['en hiver', 'au printemps', 'en été', 'en automne'];
const WD = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const WD_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/**
 * Sur 1 an et Tout : par saison (hiver = déc., janv., févr.) ; sur 30 jours et 6 mois : par jour de la semaine.
 * `top` : la case qui domine (au moins 3 rêves en tout, 2 dans la case, sans égalité), pour la phrase.
 */
export function visitsBreakdown(kind: PeriodKind, here: Pick<PDream, 'date'>[]): { mode: 'season' | 'weekday'; cells: { label: string; n: number }[]; total: number; phrase: string } {
  const season = kind === '1a' || kind === 'all';
  const cells = (season ? SEASONS : WD).map((label) => ({ label, n: 0 }));
  for (const d of here) {
    const i = season ? Math.floor(((Number(d.date.slice(5, 7)) % 12) / 3)) : weekday(d.date);
    cells[i].n++;
  }
  const total = here.length;
  const max = Math.max(0, ...cells.map((c) => c.n));
  const tops = cells.map((c, i) => ({ c, i })).filter((x) => x.c.n === max);
  let phrase = '';
  if (total >= 3 && max >= 2 && tops.length === 1) {
    const i = tops[0].i;
    phrase = `Surtout ${season ? SEASON_IN[i] : 'le ' + WD_LONG[i]} : ${max} rêve${max > 1 ? 's' : ''} sur ${total}.`;
  }
  return { mode: season ? 'season' : 'weekday', cells, total, phrase };
}

// ---------------------------------------------------------------------------------------------
// Son climat
// ---------------------------------------------------------------------------------------------

export interface ClimateRow {
  k: MeasKey;
  here: { avg: number; norm: number };
  all: { avg: number; norm: number } | null;
}

/** Les mesures notées ici (humeur, lucidité, clarté, réveil, énergie, qualité), et l'habitude ; `standout` = l'écart le plus net. */
export function climateRows(here: PDream[], cur: PDream[]): { rows: ClimateRow[]; standout: { k: MeasKey; up: boolean } | null } {
  const rows: ClimateRow[] = [];
  for (const k of MEAS_KEYS) {
    const h = measure(k, here);
    if (h) rows.push({ k, here: h, all: measure(k, cur) });
  }
  let standout: { k: MeasKey; up: boolean; d: number } | null = null;
  if (!few(here.length))
    for (const r of rows) {
      if (!r.all) continue;
      const d = r.here.norm - r.all.norm;
      if (Math.abs(d) >= 0.08 && (!standout || Math.abs(d) > Math.abs(standout.d))) standout = { k: r.k, up: d > 0, d };
    }
  return { rows, standout: standout ? { k: standout.k, up: standout.up } : null };
}

/** Jours depuis une date (en millisecondes, minuit UTC) jusqu'à aujourd'hui. */
export const daysSince = (t: number, today: string) => Math.round((dayMs(today) - t) / 86400000);
