import { describe, expect, it } from 'vitest';
import type { Dream, Place, Sleep } from '../data/types';
import { linkNights } from './crossStats';
import { prepareDreams } from './dreamStats';
import { bucketsOf, CAT_GET, dreamsAt, flowers, gapsOf, homeCandidates, homeOf, measure, neighboursOf, peopleAt, recipeOf, sheetKpis, sheetWords, lucClarity, moodPodium, placeCross, placeKpis, placeLinks, placeStats, prepPlaceDreams, prepPlaces, questStops, swatches, wakeRows } from './placeStats';
import { prepareSleeps } from './sleepStats';

const base = { createdAt: '2026-01-01T07:00:00.000Z', updatedAt: '2026-01-01T07:00:00.000Z', deleted: false };
let n = 0;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, ...base, dreamDate: '2026-11-01', title: '', text: '', ...p }) as Dream;
const place = (id: string, p: Partial<Place> = {}): Place => ({ id, name: id, kind: 'place', real: false, icon: 'house', size: 3, ...base, ...p }) as Place;

const places = [
  place('home', { name: 'Chez moi', real: true, lat: 43.6, lon: 3.88 }),
  place('plage', { name: 'La plage', real: true, lat: 43.53, lon: 3.93 }),
  place('cite', { name: 'Cité de verre', lat: 44, lon: 3 }),
  place('bateau', { name: 'Bateau', kind: 'vehicle', route: { fromId: 'cite', toId: 'plage' } }),
];
const sleeps = [{ id: 's1', ...base, date: '2026-10-31', bedTime: '23:00', asleepTime: '23:10', wakeTime: '07:00', upTime: '07:10', interruptions: [], energy: 4, wakeMood: 5 } as unknown as Sleep];
const raw = [
  dream({ dreamDate: '2026-11-01', placeIds: ['cite', 'plage'], mood: 4, lucidity: 2, clarity: 4, sleepId: 's1', colors: ['#5b6ee1'], genres: ['Aventure'], emotions: ['joie'] }),
  dream({ dreamDate: '2026-11-03', placeIds: ['cite', 'plage'], mood: 5, lucidity: 1, clarity: 5, genres: ['Aventure'], emotions: ['joie'] }),
  dream({ dreamDate: '2026-11-10', placeIds: ['cite'], mood: 3, lucidity: 0, clarity: 3 }),
  dream({ dreamDate: '2026-11-12', placeIds: ['plage', 'home'], mood: 1, lucidity: 0, clarity: 2 }),
  dream({ dreamDate: '2026-11-20', placeIds: ['plage'], mood: 0, lucidity: 0, clarity: 1, emotions: ['peur'] }),
  dream({ dreamDate: '2026-10-05', placeIds: ['home'], mood: 2 }),
];
const sd = prepareDreams(raw);
const all = prepPlaceDreams(sd, linkNights(prepareSleeps(sleeps), sd));
const nov = { start: '2026-11-01', end: '2026-11-30' };
const oct = { start: '2026-10-01', end: '2026-10-31' };
const cur = all.filter((d) => d.date >= nov.start && d.date <= nov.end);
const prev = all.filter((d) => d.date >= oct.start && d.date <= oct.end);

describe('statistiques des lieux (Tout)', () => {
  it('chez toi = un vrai lieu ; distances et directions depuis lui', () => {
    const m0 = prepPlaces(places, all);
    expect(homeCandidates(m0).map((e) => e.id)).toEqual(['plage', 'home']); // le plus rêvé d'abord
    const m = prepPlaces(places, all, 'home');
    const p = m.get('plage')!;
    expect(Math.round(p.km!)).toBe(9);
    expect(p.bearing!).toBeGreaterThan(90);
    expect(p.bearing!).toBeLessThan(180); // au sud-est
    expect(m.get('cite')!.km).toBeUndefined(); // seulement les vrais lieux
    expect(all.find((d) => d.date === '2026-11-01')!.wakeMood).toBe(5);
  });
  it('classement (à égalité, le dernier rêvé d’abord), chiffres clés, nouveaux', () => {
    const m = prepPlaces(places, all, 'home');
    const st = placeStats(cur, m);
    expect(st.map((x) => [x.e.id, x.n])).toEqual([
      ['plage', 4],
      ['cite', 3],
      ['home', 1],
    ]);
    const k = placeKpis(cur, prev, m, nov, oct);
    expect(k).toMatchObject({ visited: 3, prevVisited: 1, news: 2, withAny: 1 });
    expect(k.far?.id).toBe('plage');
    expect(questStops(m, '30', nov, '2026-11-29').news.map((e) => e.id).sort()).toEqual(['cite', 'plage']);
    expect(bucketsOf('30', nov, '2026-11-29').map((b) => b.lab)).toEqual(['1 nov.', '8 nov.', '15 nov.', '22 nov.', '29 nov.']);
  });
  it('podium, réveil, constellation, nuage, fleurs, couleurs, bulles', () => {
    const m = prepPlaces(places, all, 'home');
    const st = placeStats(cur, m);
    expect(moodPodium(st).map((x) => x.x.e.id)).toEqual(['cite', 'plage']);
    expect(wakeRows(st, cur).rows.map((r) => r.x.e.id)).toEqual(['plage', 'cite']);
    expect(placeLinks(st, cur).links.find((l) => l.n === 2)).toBeTruthy();
    expect(lucClarity(st, cur).L).toHaveLength(3);
    const f = flowers(st, cur);
    expect(f.emos[0]).toBe('Joie');
    expect(swatches(st)[0].cols).toEqual([['#5b6ee1', 1]]);
    const b = placeCross(st, cur, CAT_GET.genre, () => '#fff');
    expect(b.m.cols.map((c) => c.label)).toEqual(['Aventure']);
    expect(b.m.counts.map((r) => r[0])).toEqual([2, 2, 0]);
  });
});

describe('fiche d’un lieu', () => {
  it('chez toi = le lieu marqué « Chez moi », sinon le choix, sinon le plus rêvé', () => {
    const base = prepPlaces(places, all);
    expect(homeOf(places, base, null).home?.id).toBe('plage');
    expect(homeOf(places, base, 'home').home?.id).toBe('home');
    const marked = places.map((p) => (p.id === 'home' ? { ...p, role: 'home' as const } : p.id === 'plage' ? { ...p, role: 'old' as const } : p));
    const h = homeOf(marked, base, null);
    expect(h.home?.id).toBe('home');
    expect(h.options.map((e) => e.id)).toEqual(['home', 'plage']);
  });
  it('en bref : nombre, part, rang, rythme', () => {
    const m = prepPlaces(places, all, 'home');
    const k = sheetKpis(m.get('cite')!, cur, prev, placeStats(cur, m));
    expect(k).toMatchObject({ n: 3, prevN: 0, total: 5, rank: 2, ranked: 3 });
    expect(k.share).toBeCloseTo(0.6);
    expect(gapsOf(m.get('cite')!.dates)).toEqual([2, 7]);
    expect(k.meanGap).toBe(5); // 4,5 arrondi
    expect(k.maxGap).toBe(7);
  });
  it('empreinte, mots, voisins, personnes, recette', () => {
    const here = dreamsAt(cur, 'cite');
    expect(measure('mood', here)!.norm).toBeCloseTo(0.8);
    expect(measure('lucid', here)!.norm).toBeCloseTo(0.4); // 1 / 2,5
    expect(measure('quality', here)).toBeNull();
    expect(measure('wakeMood', here)!.avg).toBe(5);
    const w = sheetWords(here, cur, 'all');
    expect(w.find((x) => x.w === 'Joie')).toMatchObject({ kind: 'emo', n: 2 });
    expect(w.find((x) => x.w === 'Aventure')!.r).toBeCloseTo(2 / 3 / (2 / 5));
    expect(neighboursOf('cite', here, cur)).toEqual([{ k: 'plage', n: 2, r: expect.any(Number) }]);
    const ppl = [dream({ placeIds: ['x'], peopleIds: ['p1', 'p2'] }), dream({ placeIds: ['x'], peopleIds: ['p1'] }), dream({ peopleIds: ['p2'] })];
    const pd = prepPlaceDreams(prepareDreams(ppl), []);
    expect(peopleAt(dreamsAt(pd, 'x'), pd).map((x) => [x.k, x.n])).toEqual([
      ['p1', 2],
      ['p2', 1],
    ]);
    const r = recipeOf(here, cur);
    expect(r).toMatchObject({ nights: 1, facts: [], quality: null, oneIn: 2 });
  });
});
