import { describe, expect, it } from 'vitest';
import type { Dream, Person, Sleep } from '../data/types';
import { linkNights } from './crossStats';
import { prepareDreams } from './dreamStats';
import { countValues, dayMonthGrid, faceEvents, kindDiff, kindOfDream, kindShares, milestones, moodShares, nightQuad, nightRings, personKpis, personStats, placesWith, prepPeople, weekChain, withoutPerson, withPerson } from './personStats';
import { placeLinks, prepPlaceDreams } from './placeStats';
import { prepareSleeps } from './sleepStats';

const base = { createdAt: '2026-01-01T07:00:00.000Z', updatedAt: '2026-01-01T07:00:00.000Z', deleted: false };
let n = 0;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, ...base, dreamDate: '2026-11-01', title: '', text: '', ...p }) as Dream;
const person = (id: string, real: boolean): Person => ({ id, name: id, real, ...base }) as Person;

const people = [person('Maman', true), person('Léa', true), person('Renard', false)];
const sleeps = [{ id: 's1', ...base, date: '2026-11-02', bedTime: '23:00', asleepTime: '23:00', wakeTime: '07:00', upTime: '07:10', interruptions: [], quality: 4 } as unknown as Sleep];
const raw = [
  dream({ dreamDate: '2026-08-01', peopleIds: ['Léa'] }),
  dream({ dreamDate: '2026-11-03', peopleIds: ['Maman', 'Renard'], lucidity: 1, mood: 3, sleepId: 's1' }),
  dream({ dreamDate: '2026-11-05', peopleIds: ['Maman'], lucidity: 0, mood: 4 }),
  dream({ dreamDate: '2026-11-08', peopleIds: ['Renard'], lucidity: 3, mood: 2 }),
  dream({ dreamDate: '2026-11-12', peopleIds: ['Léa', 'Maman'], lucidity: 0, mood: 5 }),
  dream({ dreamDate: '2026-11-20' }),
];
const sd = prepareDreams(raw);
const all = prepPlaceDreams(sd, linkNights(prepareSleeps(sleeps), sd));
const nov = { start: '2026-11-01', end: '2026-11-30' };
const oct = { start: '2026-10-01', end: '2026-10-31' };
const cur = all.filter((d) => d.date >= nov.start && d.date <= nov.end);
const pm = prepPeople(people, all);

describe('statistiques des personnes (Tout)', () => {
  it('classement, chiffres clés', () => {
    expect(personStats(cur, pm).map((x) => [x.e.id, x.n])).toEqual([
      ['Maman', 3],
      ['Renard', 2],
      ['Léa', 1],
    ]);
    const k = personKpis(cur, [], pm, nov, oct);
    expect(k).toMatchObject({ met: 3, prevMet: 0, news: 2, prevNews: 0, imagShare: 1 / 3 });
    expect(k.withAny).toBeCloseTo(4 / 5);
    expect(k.perDream).toBeCloseTo(6 / 5);
    expect(k.top?.e.id).toBe('Maman');
  });
  it('vraies et imaginaires : nature des rêves, parts, haltères', () => {
    expect(cur.map((d) => kindOfDream(d, pm))).toEqual(['mix', 'real', 'imag', 'real', null]);
    const [sh] = kindShares(cur, pm, [nov]);
    expect(sh).toEqual({ n: 4, real: 0.5, mix: 0.25, imag: 0.25 });
    const k = kindDiff(cur, pm);
    expect(k.lucid).toEqual({ real: 0, imag: 3 });
    expect(k.mood.real).toBe(4.5);
  });
  it('nouveaux visages et retours (2 mois ou plus)', () => {
    const f = faceEvents(pm, nov);
    expect(f.news.map((x) => x.e.id)).toEqual(['Maman', 'Renard']);
    expect(f.rets).toEqual([{ e: pm.get('Léa'), t: expect.any(Number), gap: 103 }]);
  });
  it('constellation des personnes, nuits', () => {
    const st = personStats(cur, pm);
    expect(placeLinks(st, cur, 12, (d) => d.people).links.map((l) => l.n)).toEqual([1, 1]);
    const q = nightQuad(st, cur);
    expect(q.pts).toHaveLength(1);
    expect(q.pts[0]).toMatchObject({ h: 8, q: 4, k: 0 });
  });
});

describe('fiche d’une personne', () => {
  const maman = withPerson(cur, 'Maman');
  it('semaines, chaîne, jalons, jours × mois', () => {
    const w = weekChain(maman, nov, '2026-11-29');
    expect(w.on).toEqual([2, 1, 0, 0, 0]);
    expect(w.best).toBe(2);
    expect(milestones(withPerson(all, 'Maman'))[0].t).toBe(Date.UTC(2026, 10, 3));
    expect(milestones(withPerson(all, 'Maman'))[1].t).toBeNull();
    expect(dayMonthGrid(maman)[1][10]).toBe(1); // mardi 3 novembre
  });
  it('humeur avec / sans, nuits, lieux, genres', () => {
    expect(moodShares(maman)[4]).toBeCloseTo(1 / 3);
    const others = withoutPerson(cur, 'Maman');
    expect(others).toHaveLength(2);
    const r = nightRings(maman, others);
    expect(r[0]).toEqual({ lab: 'qualité', v: 0.75, hv: null });
    expect(placesWith(maman, new Map())).toEqual([]);
    expect(countValues([...maman, ...maman], (d) => d.emos)).toEqual([]);
  });
});
