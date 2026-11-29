import { describe, expect, it } from 'vitest';
import { summarizeSleep } from '../data/sleep';
import { activeNight, isEmptySleep, tapStep, widgetTimes } from './sleepSteps';

type S = { id: string; date: string; updatedAt: string; deleted: boolean; bedTime?: string | null; asleepTime?: string | null; wakeTime?: string | null; upTime?: string | null };
const at = (s: string) => new Date(s);
const night = (o: Partial<S>): S => ({ id: 'n1', date: '2026-11-28', updatedAt: at('2026-11-28T23:00').toISOString(), deleted: false, ...o });

describe('widget sommeil : appuis', () => {
  it('Coucher sans nuit en cours : nouvelle nuit datée du jour', () => {
    expect(tapStep([], 'coucher', at('2026-11-28T23:12'))).toEqual({ kind: 'create', fields: { date: '2026-11-28', bedTime: '23:12' } });
  });

  it('Coucher après minuit : la nuit est datée du jour même', () => {
    expect(tapStep([], 'coucher', at('2026-11-29T00:40'))).toEqual({ kind: 'create', fields: { date: '2026-11-29', bedTime: '00:40' } });
  });

  it('Réveil sans coucher (oubli) : la nuit est quand même créée, datée de la veille', () => {
    expect(tapStep([], 'reveil', at('2026-11-29T07:30'))).toEqual({ kind: 'create', fields: { date: '2026-11-28', wakeTime: '07:30' } });
  });

  it('les étapes suivantes complètent la nuit en cours', () => {
    const n = night({ bedTime: '23:00' });
    expect(tapStep([n], 'endormissement', at('2026-11-28T23:20'))).toEqual({ kind: 'update', id: 'n1', fields: { asleepTime: '23:20' } });
    expect(tapStep([n], 'reveil', at('2026-11-29T07:05'))).toEqual({ kind: 'update', id: 'n1', fields: { wakeTime: '07:05' } });
  });

  it('un 2e appui sur le même bouton efface l’heure', () => {
    const n = night({ bedTime: '23:00' });
    expect(tapStep([n], 'coucher', at('2026-11-28T23:01'))).toEqual({ kind: 'update', id: 'n1', fields: { bedTime: null } });
  });

  it('Coucher alors que la nuit a déjà un réveil : nouvelle nuit', () => {
    const n = night({ bedTime: '23:00', wakeTime: '07:00', updatedAt: at('2026-11-29T07:00').toISOString() });
    const r = tapStep([n], 'coucher', at('2026-11-29T22:50'));
    expect(r).toEqual({ kind: 'create', fields: { date: '2026-11-29', bedTime: '22:50' } });
  });

  it('Coucher pour une sieste : la règle de l’app en fait une sieste', () => {
    const r = tapStep([], 'coucher', at('2026-11-29T14:30'));
    expect(r.kind).toBe('create');
    expect(summarizeSleep(r.fields as never).isNap).toBe(true);
  });
});

describe('widget sommeil : nuit affichée', () => {
  it('reste allumé moins d’1 heure après Lever, puis repart à zéro', () => {
    const n = night({ bedTime: '23:00', wakeTime: '07:00', upTime: '07:20', updatedAt: at('2026-11-29T07:20').toISOString() });
    expect(activeNight([n], at('2026-11-29T08:00'))?.id).toBe('n1');
    expect(activeNight([n], at('2026-11-29T08:21'))).toBeNull();
    expect(widgetTimes([n], at('2026-11-29T08:30')).lever).toBeNull();
  });

  it('oublie une nuit trop ancienne', () => {
    const n = night({ bedTime: '23:00' });
    expect(activeNight([n], at('2026-11-29T16:30'))).toBeNull();
  });

  it('prend la nuit modifiée le plus récemment', () => {
    const a = night({ id: 'a', bedTime: '23:00' });
    const b = night({ id: 'b', bedTime: '23:30', updatedAt: at('2026-11-28T23:30').toISOString() });
    expect(widgetTimes([a, b], at('2026-11-28T23:45')).coucher).toBe('23:30');
  });

  it('ignore les nuits supprimées', () => {
    expect(activeNight([night({ bedTime: '23:00', deleted: true })], at('2026-11-28T23:30'))).toBeNull();
  });

  it('reconnaît un sommeil vide', () => {
    expect(isEmptySleep({ bedTime: null, interruptions: [] })).toBe(true);
    expect(isEmptySleep({ bedTime: null, quality: 3 })).toBe(false);
  });
});
