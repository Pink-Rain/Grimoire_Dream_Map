/**
 * Les boutons du sommeil des widgets 4 et 5 : Coucher, Endormi, Réveil, Lever.
 * Toucher un bouton note l'heure tout de suite, sans ouvrir l'app (décisions de la personne) :
 * - un 2e appui sur le même bouton efface l'heure ;
 * - « Coucher » ouvre une nouvelle nuit si la nuit en cours a déjà un réveil ou un lever ;
 * - une étape touchée sans les précédentes crée quand même la nuit (on complète dans l'app) ;
 * - le widget repart à zéro 1 heure après « Lever » ;
 * - un coucher entre 11 h et 19 h est une sieste (règle de l'app, `summarizeSleep`).
 * Calculs sans interface, testés dans sleepSteps.test.ts.
 */
import { autoSleepDate, defaultSleepDate, parseTime, shiftDate } from '../data/sleep';
import type { Sleep } from '../data/types';

export type SleepStep = 'coucher' | 'endormissement' | 'reveil' | 'lever';
export const SLEEP_STEPS: SleepStep[] = ['coucher', 'endormissement', 'reveil', 'lever'];

const FIELD: Record<SleepStep, 'bedTime' | 'asleepTime' | 'wakeTime' | 'upTime'> = {
  coucher: 'bedTime',
  endormissement: 'asleepTime',
  reveil: 'wakeTime',
  lever: 'upTime',
};

/** Une nuit modifiée il y a plus longtemps que ça n'est plus « en cours » pour le widget. */
const ACTIVE_MS = 16 * 3600 * 1000;
/** Après « Lever », le widget reste allumé ce temps-là. */
const AFTER_UP_MIN = 60;
/** Un 2e appui efface l'heure s'il arrive moins de ce temps après le 1er (sinon : on corrige l'heure). */
const UNDO_MIN = 3 * 60;

type SleepLike = Pick<Sleep, 'id' | 'date' | 'updatedAt' | 'deleted' | 'bedTime' | 'asleepTime' | 'wakeTime' | 'upTime'>;

export function clock(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function localDate(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Minutes écoulées depuis l'heure « HH:MM » (aujourd'hui ou hier), de 0 à 1439. */
function minutesSince(time: string | null | undefined, now: Date): number | null {
  const t = parseTime(time ?? null);
  if (t === null) return null;
  const n = now.getHours() * 60 + now.getMinutes();
  return (((n - t) % 1440) + 1440) % 1440;
}

/** La nuit que montre le widget : la dernière modifiée (récente), sauf si on s'est levé·e il y a plus d'1 heure. */
export function activeNight<T extends SleepLike>(sleeps: T[], now: Date): T | null {
  const minDate = shiftDate(localDate(now), -2);
  let best: T | null = null;
  for (const s of sleeps) {
    if (s.deleted || s.date < minDate) continue;
    const age = now.getTime() - Date.parse(s.updatedAt);
    if (!(age >= -60_000 && age < ACTIVE_MS)) continue;
    if (!best || s.updatedAt > best.updatedAt) best = s;
  }
  if (!best) return null;
  if (best.upTime) {
    const since = minutesSince(best.upTime, now);
    if (since !== null && since >= AFTER_UP_MIN) return null;
  }
  return best;
}

/** Ce que le widget affiche : l'heure notée pour chaque étape (ou null). */
export function widgetTimes(sleeps: SleepLike[], now: Date): Record<SleepStep, string | null> {
  const night = activeNight(sleeps, now);
  const out = {} as Record<SleepStep, string | null>;
  for (const step of SLEEP_STEPS) out[step] = night?.[FIELD[step]] ?? null;
  return out;
}

export type StepChange =
  /** Créer une nouvelle nuit avec ces champs. */
  | { kind: 'create'; fields: Pick<Sleep, 'date'> & Partial<Sleep> }
  /** Modifier la nuit `id`. */
  | { kind: 'update'; id: string; fields: Partial<Sleep> };

/** Ce que fait un appui sur `step` à l'instant `now`. */
export function tapStep(sleeps: SleepLike[], step: SleepStep, now: Date): StepChange {
  const field = FIELD[step];
  const time = clock(now);
  const night = activeNight(sleeps, now);
  const fresh = (): StepChange => ({
    kind: 'create',
    fields: {
      date: step === 'coucher' || step === 'endormissement' ? autoSleepDate(time, now) : defaultSleepDate(now),
      [field]: time,
    },
  });
  if (!night) return fresh();
  // Une nuit déjà réveillée : « Coucher » commence la suivante.
  if (step === 'coucher' && (night.wakeTime || night.upTime)) return fresh();
  const current = night[field];
  if (current) {
    const since = minutesSince(current, now);
    if (since !== null && since < UNDO_MIN) return { kind: 'update', id: night.id, fields: { [field]: null } };
    if (step === 'coucher') return fresh();
  }
  return { kind: 'update', id: night.id, fields: { [field]: time } };
}

/** Vrai si un sommeil n'a plus rien du tout (toutes les heures effacées, rien d'autre de noté). */
export function isEmptySleep(s: Partial<Sleep>): boolean {
  const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '');
  return ![
    s.bedTime, s.asleepTime, s.wakeTime, s.upTime, s.interruptions, s.quality, s.energy,
    s.factors, s.sleepPlaces, s.wakeMood, s.wakeMoodEmoji, s.wakeEmotions,
  ].some(filled);
}
