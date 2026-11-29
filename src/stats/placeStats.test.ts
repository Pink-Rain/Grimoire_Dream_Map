import { describe, expect, it } from 'vitest';
import type { Dream, Place, Sleep } from '../data/types';
import { linkNights } from './crossStats';
import { prepareDreams } from './dreamStats';
import {
  bucketsOf,
  distBearing,
  gapsDays,
  homeOf,
  moodPodium,
  placeBubbles,
  placeChain,
  placeFiche,
  placeKpis,
  placeLinks,
  placeStats,
  prepPlaceDreams,
  prepPlaces,
  questStops,
  ratioList,
  wakeRows,
} from './placeStats';
import { prepareSleeps } from './sleepStats';

const base = { createdAt: '2026-01-01T07:00:00.000Z', updatedAt: '2026-01-01T07:00:00.000Z', deleted: false };
let n = 0;
const dream = (p: Partial<Dream>): Dream => ({ id: `d${++n}`, ...base, dreamDate: '2026-11-01', title: '', text: '', ...p }) as Dream;
const place = (id: string, p: Partial<Place> = {}): Place => ({ id, name: id, kind: 'place', real: false, icon: 'house', size: 3, ...base, ...p }) as Place;

const places = [
  place('home', { name: 'Chez moi', real: true, lat: 43.6, lon: 3.88, role: 'home', admin: { country: 'France', state: 'Occitanie', city: 'Montpellier' } }),
  place('plage', { name: 'La plage', real: true, lat: 43.53, lon: 3.93 }),
  place('cite', { name: 'Cité de verre', lat: 44, lon: 3 }),
  place('tour', { name: 'La tour', parentId: 'cite' }),
  place('bateau', { name: 'Bateau', kind: 'vehicle', route: { fromId: 'cite', toId: 'plage' } }),
];
const sleeps: Sleep[] = [{ id: 's1', ...base, date: '2026-10-31', bedTime: '23:00', asleepTime: '23:10', wakeTime: '07:00', upTime: '07:10', interruptions: [], energy: 4, wakeMood: 5, factors: ['Sport'], sleepPlaces: ['Chez moi'] } as unknown as Sleep];
const raw = [
  dream({ dreamDate: '2026-11-01', placeIds: ['cite', 'plage'], mood: 4, lucidity: 2, clarity: 4, sleepId: 's1', colors: ['#5b6ee1'], genres: ['Aventure'] }),
  dream({ dreamDate: '2026-11-03', placeIds: ['cite', 'plage'], mood: 5, lucidity: 1, clarity: 5, genres: ['Aventure'] }),
  dream({ dreamDate: '2026-11-10', placeIds: ['cite'], mood: 3, lucidity: 0, clarity: 3 }),
  dream({ dreamDate: '2026-11-12', placeIds: ['plage', 'home'], mood: 1, lucidity: 0, clarity: 2 }),
  dream({ dreamDate: '2026-11-20', placeIds: ['plage'], mood: 0, lucidity: 0, clarity: 1 }),
  dream({ dreamDate: '2026-10-05', placeIds: ['home'], mood: 2 }),
];
const sd = prepareDreams(raw);
const all = prepPlaceDreams(sd, linkNights(prepareSleeps(sleeps), sd));
const map = prepPlaces(places, all);
const nov = { start: '2026-11-01', end: '2026-11-30' };
const oct = { start: '2026-10-01', end: '2026-10-31' };
const cur = all.filter((d) => d.date >= nov.start && d.date <= nov.end);
const prev = all.filter((d) => d.date >= oct.start && d.date <= oct.end);

describe('statistiques des lieux', () => {
  it('prépare les rêves avec leur nuit, et les lieux avec la distance depuis chez toi', () => {
    const d = all.find((x) => x.date === '2026-11-01')!;
    expect(d.wakeMood).toBe(5);
    expect(d.energy).toBe(4);
    expect(d.factors).toEqual(['Sport']);
    expect(homeOf(map)?.id).toBe('home');
    const p = map.get('plage')!;
    expect(Math.round(p.km!)).toBe(Math.round(distBearing({ lat: 43.6, lon: 3.88 }, { lat: 43.53, lon: 3.93 }).km));
    expect(p.bearing!).toBeGreaterThan(90);
    expect(p.bearing!).toBeLessThan(180); // au sud-est
    expect(map.get('bateau')!.km).toBeUndefined();
    expect(map.get('cite')!.first).toBe(Date.UTC(2026, 10, 1));
  });
  it('classement, chiffres clés, nouveaux lieux', () => {
    const st = placeStats(cur, map);
    expect(st.map((x) => [x.e.id, x.n])).toEqual([
      ['plage', 4],
      ['cite', 3],
      ['home', 1],
    ]);
    const k = placeKpis(cur, prev, map, nov, oct);
    expect(k.visited).toBe(3);
    expect(k.prevVisited).toBe(1);
    expect(k.news).toBe(2); // plage et cite (chez moi rêvé en octobre)
    expect(k.withAny).toBe(1);
    expect(k.top?.e.id).toBe('plage');
    expect(k.far?.id).toBe('plage');
    const q = questStops(map, '30', nov, '2026-11-29');
    expect(q.news.map((e) => e.id).sort()).toEqual(['cite', 'plage']);
    expect(bucketsOf('30', nov, '2026-11-29').map((b) => b.lab)).toEqual(['1 nov.', '8 nov.', '15 nov.', '22 nov.', '29 nov.']);
  });
  it('podium, réveil, lieux ensemble, bulles', () => {
    const st = placeStats(cur, map);
    const pod = moodPodium(st);
    expect(pod.map((x) => x.x.e.id)).toEqual(['cite', 'plage']); // 4 contre 2,5 ; « chez moi » : un seul rêve
    const w = wakeRows(st, cur);
    expect(w.rows.map((r) => r.x.e.id)).toEqual(['plage', 'cite']);
    expect(w.rows[0].wm).toBe(5);
    const l = placeLinks(st, cur);
    expect(l.links.find((x) => x.n === 2)).toBeTruthy();
    const b = placeBubbles(st, cur, (d) => d.genres);
    expect(b.cats.map((c) => c.k)).toEqual(['Aventure']);
    expect(b.cells[1][0].n).toBe(2); // cité × aventure
  });
  it('fiche : rang, écarts, fil d’Ariane, recette', () => {
    const f = placeFiche('cite', map, all, cur, prev)!;
    expect(f.rank).toBe(2);
    expect(f.here).toHaveLength(3);
    expect(f.palette).toEqual(['#5b6ee1']);
    expect(gapsDays(f)).toEqual([2, 7]);
    expect(placeChain(map.get('tour')!, map)).toEqual(['Terres rêvées', 'Cité de verre', 'La tour']);
    expect(placeChain(map.get('home')!, map)).toEqual(['Monde', 'France', 'Occitanie', 'Montpellier', 'Chez moi']);
    expect(placeChain(map.get('bateau')!, map)).toBeNull();
    const r = ratioList(f, cur, (d) => d.factors);
    expect(r[0]).toMatchObject({ k: 'Sport', n: 1 });
  });
});
