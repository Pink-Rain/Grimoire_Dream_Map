import { describe, expect, it } from 'vitest';
import { defaultSleepDate, formatDuration, normalizeTime, sleepEndDate, summarizeSleep } from './sleep';

describe('sommeil', () => {
  it('une nuit qui passe minuit', () => {
    const s = summarizeSleep({ bedTime: '23:30', asleepTime: '23:50', wakeTime: '07:10', upTime: '07:30' });
    expect(s.fallAsleep).toBe(20);
    expect(s.sleep).toBe(7 * 60 + 20);
    expect(s.getUp).toBe(20);
    expect(s.inBed).toBe(8 * 60);
    expect(s.wakeDayOffset).toBe(1);
    expect(s.isNap).toBe(false);
  });

  it('enlève les réveils pendant la nuit', () => {
    const s = summarizeSleep({
      bedTime: '23:00',
      asleepTime: '23:15',
      wakeTime: '07:15',
      interruptions: [
        { id: 'b', from: '04:00', to: '04:30' },
        { id: 'a', from: '01:00', to: '01:10' },
      ],
    });
    expect(s.awake).toBe(40);
    expect(s.sleep).toBe(8 * 60 - 40);
    expect(s.interruptions[0].from).toBe(25 * 60);
  });

  it('une sieste commence entre 11 h et 19 h', () => {
    expect(summarizeSleep({ bedTime: '10:30', wakeTime: '11:00' }).isNap).toBe(false);
    expect(summarizeSleep({ bedTime: '11:00', wakeTime: '11:40' }).isNap).toBe(true);
    expect(summarizeSleep({ bedTime: '18:50', wakeTime: '19:20' }).isNap).toBe(true);
    expect(summarizeSleep({ bedTime: '19:00', wakeTime: '19:30' }).isNap).toBe(false);
  });

  it('une sieste dans l’après-midi', () => {
    const s = summarizeSleep({ bedTime: '14:00', asleepTime: '14:10', wakeTime: '14:50' });
    expect(s.sleep).toBe(40);
    expect(s.isNap).toBe(true);
    expect(s.wakeDayOffset).toBe(0);
  });

  it('un endormissement après minuit', () => {
    const s = summarizeSleep({ bedTime: '23:40', asleepTime: '00:20', wakeTime: '08:00' });
    expect(s.fallAsleep).toBe(40);
    expect(s.sleep).toBe(7 * 60 + 40);
  });

  it('fonctionne avec des heures manquantes', () => {
    const s = summarizeSleep({ wakeTime: '07:00' });
    expect(s.sleep).toBeNull();
    expect(s.fallAsleep).toBeNull();
    expect(summarizeSleep({ bedTime: '22:00', wakeTime: '06:00' }).inBed).toBe(8 * 60);
  });

  it('range la nuit au jour du réveil', () => {
    expect(sleepEndDate({ date: '2026-11-26', bedTime: '23:30', wakeTime: '07:00' })).toBe('2026-11-27');
    expect(sleepEndDate({ date: '2026-11-27', bedTime: '00:30', wakeTime: '07:00' })).toBe('2026-11-27');
  });

  it('comprend les heures tapées vite', () => {
    expect(normalizeTime('2330')).toBe('23:30');
    expect(normalizeTime('7h05')).toBe('07:05');
    expect(normalizeTime('7')).toBe('07:00');
    expect(normalizeTime('25:00')).toBeNull();
    expect(formatDuration(445)).toBe('7 h 25');
    expect(formatDuration(40)).toBe('40 min');
  });

  it('propose la veille quand on note le matin', () => {
    expect(defaultSleepDate(new Date(2026, 10, 27, 8, 0))).toBe('2026-11-26');
    expect(defaultSleepDate(new Date(2026, 10, 27, 16, 0))).toBe('2026-11-27');
  });
});

import { autoSleepFor, candidateSleepsFor, sleepTitle } from './sleep';
describe('lien rêves ↔ sommeil', () => {
  const night = { date: '2026-11-26', bedTime: '23:30', wakeTime: '07:00' };
  const nap = { date: '2026-11-27', bedTime: '14:00', wakeTime: '14:40' };
  it('lie un rêve du matin à la nuit qui vient de finir', () => {
    expect(autoSleepFor([night, nap], '2026-11-27')).toBe(night);
    expect(autoSleepFor([nap], '2026-11-27')).toBeNull();
    expect(candidateSleepsFor([night, nap], '2026-11-27')).toEqual([night, nap]);
  });
  it('nomme les nuits et les siestes', () => {
    expect(sleepTitle(night)).toBe('Nuit du 26 au 27 nov.');
    expect(sleepTitle(nap)).toBe('Sieste du 27 nov.');
  });
});

import { trackerSegments } from './sleep';
describe('tracker de sommeil', () => {
  it('une nuit tient sur la ligne du soir, de midi à midi', () => {
    const seg = trackerSegments({ date: '2026-11-26', bedTime: '23:00', asleepTime: '23:30', wakeTime: '07:00', upTime: '07:20', interruptions: [{ id: 'a', from: '03:00', to: '03:30' }] });
    expect(seg.every((x) => x.row === '2026-11-26')).toBe(true);
    expect(seg.map((x) => [x.kind, x.start, x.end])).toEqual([
      ['bed', 660, 690],
      ['sleep', 690, 900],
      ['awake', 900, 930],
      ['sleep', 930, 1140],
      ['up', 1140, 1160],
    ]);
  });
  it('un coucher après minuit reste sur la ligne de la veille', () => {
    const seg = trackerSegments({ date: '2026-11-27', bedTime: '00:30', wakeTime: '08:00' });
    expect(seg[0]).toEqual({ row: '2026-11-26', start: 750, end: 1200, kind: 'sleep' });
  });
  it('une sieste apparaît dans l’après-midi de sa journée', () => {
    const seg = trackerSegments({ date: '2026-11-27', bedTime: '14:00', wakeTime: '14:45' });
    expect(seg[0]).toEqual({ row: '2026-11-27', start: 120, end: 165, kind: 'sleep' });
  });
});

import { addMinutes, autoSleepDate, completeInterruption } from './sleep';
describe('date du coucher proposée', () => {
  const morning = new Date(2026, 10, 27, 8, 0);
  it('le matin : hier, sauf si on s’est couché après minuit', () => {
    expect(autoSleepDate(null, morning)).toBe('2026-11-26');
    expect(autoSleepDate('23:40', morning)).toBe('2026-11-26');
    expect(autoSleepDate('00:30', morning)).toBe('2026-11-27');
  });
  it('l’après-midi : aujourd’hui (sieste ou nuit à venir)', () => {
    expect(autoSleepDate('00:30', new Date(2026, 10, 27, 15, 0))).toBe('2026-11-27');
  });
});
describe('réveils pendant la nuit', () => {
  it('remplit l’autre heure 5 minutes plus tard ou plus tôt', () => {
    expect(completeInterruption({ from: '03:00', to: '' }, 'from')).toEqual({ from: '03:00', to: '03:05' });
    expect(completeInterruption({ from: '', to: '03:00' }, 'to')).toEqual({ from: '02:55', to: '03:00' });
    expect(completeInterruption({ from: '03:00', to: '03:40' }, 'from')).toEqual({ from: '03:00', to: '03:40' });
  });
  it('passe minuit', () => {
    expect(addMinutes('23:58', 5)).toBe('00:03');
    expect(addMinutes('00:02', -5)).toBe('23:57');
  });
});

import { candidateDreamsFor, dateForNight, guessNight, nightLabel, nightOf } from './sleep';
describe('nuits qui passent minuit', () => {
  const sunday = { date: '2026-11-29', bedTime: '01:54', wakeTime: '12:20', upTime: '12:26' };
  it('un coucher après minuit appartient à la nuit de la veille', () => {
    expect(nightOf(sunday)).toBe('2026-11-28');
    expect(sleepTitle(sunday)).toBe('Nuit du 28 au 29 nov.');
    expect(nightOf({ date: '2026-11-28', bedTime: '23:10', wakeTime: '07:00' })).toBe('2026-11-28');
  });
  it('garde la nuit choisie quelle que soit l’heure du coucher', () => {
    expect(dateForNight('2026-11-28', { bedTime: '01:54' })).toBe('2026-11-29');
    expect(dateForNight('2026-11-28', { bedTime: '23:10' })).toBe('2026-11-28');
    expect(dateForNight('2026-11-28', { bedTime: null })).toBe('2026-11-28');
    expect(dateForNight('2026-11-28', { bedTime: '15:00' })).toBe('2026-11-28');
  });
  it('propose la dernière nuit passée, en sautant celles déjà notées', () => {
    const monday = new Date(2026, 10, 30, 12, 47);
    expect(guessNight({ bedTime: '01:54' }, [], 'x', monday)).toBe('2026-11-29');
    const lastNight = { id: 'a', date: '2026-11-30', bedTime: '00:40', wakeTime: '08:00' };
    expect(guessNight({ bedTime: '01:54' }, [lastNight], 'x', monday)).toBe('2026-11-28');
    expect(guessNight({ bedTime: '01:54' }, [lastNight], 'a', monday)).toBe('2026-11-29');
    // Le soir, une heure de coucher pas encore arrivée : c'est la nuit d'hier.
    expect(guessNight({ bedTime: '23:30' }, [], 'x', new Date(2026, 10, 30, 20, 0))).toBe('2026-11-29');
    // Sieste : aujourd'hui.
    expect(guessNight({ bedTime: '14:00' }, [lastNight], 'x', new Date(2026, 10, 30, 16, 0))).toBe('2026-11-30');
  });
  it('libellé d’une nuit', () => {
    expect(nightLabel('2026-11-28')).toBe('Nuit du sam 28 au dim 29 nov.');
    expect(nightLabel('2026-11-30')).toBe('Nuit du lun 30 nov. au mar 1 déc.');
  });
  it('propose les rêves de la nuit qui ne sont pas encore liés', () => {
    const dreams = [
      { id: '1', dreamDate: '2026-11-29', sleepId: null },
      { id: '2', dreamDate: '2026-11-29', sleepId: 'autre' },
      { id: '3', dreamDate: '2026-11-29', sleepId: 'disparu' },
      { id: '4', dreamDate: '2026-11-27', sleepId: null },
    ];
    expect(candidateDreamsFor(sunday, dreams, (id) => id === 'autre').map((d) => d.id)).toEqual(['1', '3']);
  });
});

describe('nuit pas encore finie', () => {
  it('un coucher le soir sans réveil noté finit le lendemain', () => {
    const s = { date: '2026-11-29', bedTime: '23:09' };
    expect(sleepEndDate(s)).toBe('2026-11-30');
    expect(sleepTitle(s)).toBe('Nuit du 29 au 30 nov.');
    expect(sleepEndDate({ date: '2026-11-29', bedTime: '14:00' })).toBe('2026-11-29');
  });
});
