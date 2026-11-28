/**
 * Périodes des statistiques : 30 jours (un mois du calendrier), 6 mois, 1 an (année civile) et Tout.
 * Les dates sont des chaînes « AAAA-MM-JJ » ; les calculs passent par des jours UTC pour éviter les
 * décalages d'heure d'été.
 */

export type PeriodKind = '30' | '6m' | '1a' | 'all';

export interface DateRange {
  /** Premier jour inclus, AAAA-MM-JJ. */
  start: string;
  /** Dernier jour inclus, AAAA-MM-JJ. */
  end: string;
}

export const DAY_MS = 86_400_000;

export const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const WEEKDAYS_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
export const WEEKDAYS_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const pad = (n: number) => String(n).padStart(2, '0');

/** « AAAA-MM-JJ » → millisecondes (minuit UTC). */
export function dayMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/** Millisecondes → « AAAA-MM-JJ » (UTC). */
export function msDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(date: string, n: number): string {
  return msDay(dayMs(date) + n * DAY_MS);
}

/** Jour de la semaine, lundi = 0 … dimanche = 6. */
export function weekday(date: string): number {
  return (new Date(dayMs(date)).getUTCDay() + 6) % 7;
}

export function ymd(date: string): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m: m - 1, d };
}

export function monthStart(y: number, m: number): string {
  const t = new Date(Date.UTC(y, m, 1));
  return msDay(t.getTime());
}

export function monthEnd(y: number, m: number): string {
  return msDay(Date.UTC(y, m + 1, 0));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((dayMs(b) - dayMs(a)) / DAY_MS);
}

/** Tous les jours de la période, dans l'ordre. */
export function eachDay(r: DateRange): string[] {
  const out: string[] = [];
  for (let t = dayMs(r.start), end = dayMs(r.end); t <= end; t += DAY_MS) out.push(msDay(t));
  return out;
}

/** Les mois couverts par la période : { y, m } (m de 0 à 11). */
export function eachMonth(r: DateRange): { y: number; m: number }[] {
  const a = ymd(r.start);
  const b = ymd(r.end);
  const out: { y: number; m: number }[] = [];
  let y = a.y;
  let m = a.m;
  while (y < b.y || (y === b.y && m <= b.m)) {
    out.push({ y, m });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}

/**
 * La période affichée.
 * - `anchor` : un jour dans le mois (30 j, 6 mois) ou l'année (1 an) visés.
 * - `first` : premier jour avec des données (pour « Tout »), `today` : aujourd'hui.
 */
export function periodRange(kind: PeriodKind, anchor: string, first: string, today: string): DateRange {
  const { y, m } = ymd(anchor);
  if (kind === '30') return { start: monthStart(y, m), end: monthEnd(y, m) };
  if (kind === '6m') return { start: monthStart(y, m - 5), end: monthEnd(y, m) };
  if (kind === '1a') return { start: `${y}-01-01`, end: `${y}-12-31` };
  const f = ymd(first <= today ? first : today);
  return { start: monthStart(f.y, f.m), end: today };
}

/** La période d'avant, de même longueur (aucune pour « Tout »). */
export function previousRange(kind: PeriodKind, r: DateRange): DateRange | null {
  if (kind === 'all') return null;
  const { y, m } = ymd(r.start);
  if (kind === '30') return { start: monthStart(y, m - 1), end: monthEnd(y, m - 1) };
  if (kind === '6m') return { start: monthStart(y, m - 6), end: monthEnd(y, m - 1) };
  return { start: `${y - 1}-01-01`, end: `${y - 1}-12-31` };
}

/** Avance ou recule la période d'un cran (‹ ›). */
export function shiftAnchor(kind: PeriodKind, anchor: string, dir: -1 | 1): string {
  const { y, m } = ymd(anchor);
  if (kind === '30') return monthStart(y, m + dir);
  if (kind === '6m') return monthStart(y, m + 6 * dir);
  if (kind === '1a') return `${y + dir}-01-01`;
  return anchor;
}

/** Libellé de la période : « Novembre 2026 », « Juin → nov. 2026 », « 2026 », « Depuis mars 2024 ». */
export function periodLabel(kind: PeriodKind, r: DateRange): string {
  const a = ymd(r.start);
  const b = ymd(r.end);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (kind === '30') return `${cap(MONTHS_LONG[a.m])} ${a.y}`;
  if (kind === '6m') return a.y === b.y ? `${cap(MONTHS_LONG[a.m])} → ${MONTHS_SHORT[b.m]} ${b.y}` : `${cap(MONTHS_SHORT[a.m])} ${a.y} → ${MONTHS_SHORT[b.m]} ${b.y}`;
  if (kind === '1a') return String(a.y);
  return `Depuis ${MONTHS_LONG[a.m]} ${a.y}`;
}

/** Nom court de la période d'avant, pour « ▲ 4 vs octobre ». */
export function previousName(kind: PeriodKind, prev: DateRange | null): string {
  if (!prev) return '';
  const a = ymd(prev.start);
  if (kind === '30') return MONTHS_LONG[a.m];
  if (kind === '6m') return 'les 6 mois d’avant';
  return String(a.y);
}

export function inRange(date: string, r: DateRange): boolean {
  return date >= r.start && date <= r.end;
}
