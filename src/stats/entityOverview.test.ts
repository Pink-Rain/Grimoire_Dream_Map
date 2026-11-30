import { describe, expect, it } from 'vitest';
import { bestOf, discoveries, faceCards, nightCards, periodPhrase, realBands, topCats, topPairs, topPer, wakeBest } from './entityOverview';
import { dayMs } from './periods';
import type { PDream, PPlace, PStat } from './placeStats';

let n = 0;
const d = (date: string, p: Partial<PDream> = {}): PDream => ({
  id: `d${++n}`,
  title: '',
  date,
  t: dayMs(date),
  mood: null,
  lucid: null,
  clarity: null,
  emos: [],
  genres: [],
  types: [],
  weather: [],
  moments: [],
  tags: [],
  colors: [],
  places: [],
  people: [],
  night: false,
  wakeMood: null,
  energy: null,
  quality: null,
  sleepMin: null,
  factors: [],
  sleepPlaces: [],
  ...p,
});
const ent = (id: string, dates: string[] = [], p: Partial<PPlace> = {}): PPlace => {
  const ts = dates.map(dayMs).sort((a, b) => a - b);
  return { id, name: id, kind: 'real', dates: ts, first: ts[0] ?? null, last: ts[ts.length - 1] ?? null, ...p };
};
const stat = (e: PPlace, ds: PDream[]): PStat => ({ e, ds, n: ds.length });

describe('pages « Tout » : la période en mots', () => {
  it('30 jours, 6 mois, 1 an, Tout', () => {
    expect(periodPhrase('30', { start: '2026-11-01', end: '2026-11-30' })).toBe('en novembre 2026');
    expect(periodPhrase('6m', { start: '2026-06-01', end: '2026-11-30' })).toBe('de juin à novembre 2026');
    expect(periodPhrase('6m', { start: '2025-11-01', end: '2026-04-30' })).toBe('de novembre 2025 à avril 2026');
    expect(periodPhrase('1a', { start: '2026-01-01', end: '2026-12-31' })).toBe('en 2026');
    expect(periodPhrase('all', { start: '2026-01-01', end: '2026-11-30' }, dayMs('2026-08-14'))).toBe('depuis août 2026');
    expect(periodPhrase('all', { start: '2026-01-01', end: '2026-11-30' }, null)).toBe('');
  });
});

describe('pages « Tout » : les plus heureux, lucides, nets, sombres', () => {
  const A = stat(ent('A'), [d('2026-11-01', { mood: 5, lucid: 0, clarity: 5 }), d('2026-11-02', { mood: 5, lucid: 0, clarity: 4 }), d('2026-11-03', { mood: 4, lucid: 0, clarity: 5 })]);
  const B = stat(ent('B'), [d('2026-11-01', { mood: 1, lucid: 3, clarity: 2 }), d('2026-11-02', { mood: 2, lucid: 2 }), d('2026-11-03', { mood: 1, lucid: 0 })]);
  const C = stat(ent('C'), [d('2026-11-01', { mood: 0, lucid: 5, clarity: 5 }), d('2026-11-02', { mood: 0, lucid: 5, clarity: 5 })]);
  it('seuil de 3 rêves : C (2 rêves) n’est jamais retenu', () => {
    const b = bestOf([A, B, C]);
    expect(b.happy?.x.e.id).toBe('A');
    expect(b.dark?.x.e.id).toBe('B');
    expect(b.lucid?.x.e.id).toBe('B');
    expect(b.lucid?.lucid).toBe(2);
    expect(b.clear?.x.e.id).toBe('A');
  });
  it('carte cachée quand personne ne passe le seuil, pas de « sombre » s’il n’y a qu’un lieu', () => {
    const b = bestOf([A, C]);
    expect(b.dark).toBeNull();
    expect(b.lucid).toBeNull();
    expect(bestOf([C])).toEqual({ happy: null, lucid: null, clear: null, dark: null });
  });
  it('le réveil d’après : meilleure humeur, plus d’énergie', () => {
    const X = stat(ent('X'), [d('2026-11-01', { wakeMood: 5, energy: 2 }), d('2026-11-02', { wakeMood: 4 }), d('2026-11-03')]);
    const Y = stat(ent('Y'), [d('2026-11-01', { wakeMood: 2, energy: 5 }), d('2026-11-02', { energy: 4 }), d('2026-11-03')]);
    const w = wakeBest([X, Y, C]);
    expect(w.mood?.x.e.id).toBe('X');
    expect(w.energy?.x.e.id).toBe('Y');
    expect(w.energy?.v).toBe(4.5);
  });
});

describe('pages « Tout » : ce qui revient avec chacun', () => {
  const A = stat(ent('A'), [d('2026-11-01', { emos: ['Joie', 'Peur'], genres: ['Aventure'], weather: ['Soleil'], tags: ['mer'] }), d('2026-11-02', { emos: ['Joie', 'Calme'], genres: ['Aventure'] }), d('2026-11-03', { emos: ['Calme'] })]);
  const B = stat(ent('B'), [d('2026-11-01')]);
  it('les 2 émotions les plus fréquentes (à égalité : ordre alphabétique), sans les vides', () => {
    expect(topPer([A, B], (x) => x.emos, 2)).toEqual([{ x: A, vals: [['Calme', 2], ['Joie', 2]] }]);
  });
  it('genre, type, météo, moment, étiquette : la plus fréquente de chaque', () => {
    expect(topCats([A, B])).toEqual([{ x: A, vals: [{ cat: 'genre', v: 'Aventure' }, { cat: 'meteo', v: 'Soleil' }, { cat: 'tags', v: 'mer' }] }]);
  });
  it('paires : les plus fréquentes d’abord', () => {
    const ds = [d('2026-11-01', { places: ['a', 'b'] }), d('2026-11-02', { places: ['a', 'b', 'c'] }), d('2026-11-03', { places: ['b', 'c'] }), d('2026-11-04', { places: ['a', 'b'] })];
    const st = ['a', 'b', 'c'].map((id) => stat(ent(id), ds.filter((x) => x.places.includes(id)))).sort((p, q) => q.n - p.n);
    const pairs = topPairs(st, ds, (x) => x.places);
    expect(pairs.map((p) => [p.a.e.id, p.b.e.id, p.n])).toEqual([
      ['b', 'a', 3],
      ['b', 'c', 2],
      ['a', 'c', 1],
    ]);
  });
});

describe('pages « Tout » : nouveaux, retours, absences', () => {
  it('nouveau, retour après 60 jours, absence d’un habitué', () => {
    const m = new Map<string, PPlace>([
      ['new', ent('new', ['2026-11-20'])],
      ['back', ent('back', ['2026-08-01', '2026-11-10'])],
      ['gone', ent('gone', ['2026-06-01', '2026-06-10', '2026-07-01'])],
      ['rare', ent('rare', ['2026-06-01'])],
      ['here', ent('here', ['2026-11-01', '2026-11-02', '2026-11-03'])],
    ]);
    const c = faceCards(m, { start: '2026-11-01', end: '2026-11-30' }, '2026-11-30');
    expect(c.map((x) => [x.type, x.e.id])).toEqual([
      ['new', 'new'],
      ['return', 'back'],
      ['new', 'here'],
      ['absence', 'gone'],
    ]);
    expect(c[1].gap).toBe(101);
  });
});

describe('pages « Tout » : lieux', () => {
  it('le monde réel : chez toi, bandes de distance, le plus lointain', () => {
    const home = stat(ent('home', [], { km: 0 }), [d('2026-11-01'), d('2026-11-02')]);
    const near = stat(ent('near', [], { km: 4 }), [d('2026-11-01'), d('2026-11-03'), d('2026-11-04')]);
    const mid = stat(ent('mid', [], { km: 27 }), [d('2026-11-05')]);
    const imag = stat(ent('imag', [], { kind: 'imag' }), [d('2026-11-05')]);
    const r = realBands([near, home, mid, imag], 'home');
    expect(r.home?.e.id).toBe('home');
    expect(r.bands.map((b) => [b.lab, b.n])).toEqual([
      ['À moins de 10 km', 3],
      ['De 10 à 100 km', 1],
    ]);
    expect(r.far?.e.id).toBe('mid');
    expect(r.nearShare).toBe(0.75);
  });
  it('découvertes : par semaine (30 jours), par mois, par trimestre (Tout)', () => {
    const m = new Map<string, PPlace>([
      ['a', ent('a', ['2026-11-02'])],
      ['b', ent('b', ['2026-11-03'])],
      ['c', ent('c', ['2026-11-20'])],
      ['old', ent('old', ['2026-08-03', '2026-11-04'])],
    ]);
    expect(discoveries(m, '30', { start: '2026-11-01', end: '2026-11-30' }, '2026-11-30').map((x) => [x.lab, x.es.map((e) => e.id)])).toEqual([
      ['semaine du 1 nov.', ['a', 'b']],
      ['semaine du 15 nov.', ['c']],
    ]);
    expect(discoveries(m, '6m', { start: '2026-06-01', end: '2026-11-30' }, '2026-11-30').map((x) => x.lab)).toEqual(['août', 'novembre']);
    expect(discoveries(m, 'all', { start: '2026-08-01', end: '2026-11-30' }, '2026-11-30').map((x) => x.lab)).toEqual(['3e trimestre 2026', '4e trimestre 2026']);
  });
});

describe('pages « Tout » : les nuits où ils viennent', () => {
  it('nuits plus longues, meilleure qualité, plus courtes, plus de réveils (au moins 3 nuits)', () => {
    const night = (h: number, q: number, w: number) => d('2026-11-01', { night: true, sleepMin: h * 60, quality: q, wakes: w });
    const A = stat(ent('A'), [night(9, 5, 0), night(9, 5, 0), night(9, 4, 0)]);
    const B = stat(ent('B'), [night(5, 2, 3), night(5, 2, 3), night(6, 2, 2)]);
    const C = stat(ent('C'), [night(12, 5, 5), night(12, 5, 5)]);
    const cur = [...A.ds, ...B.ds, ...C.ds];
    const c = nightCards([A, B, C], cur);
    expect(c.map((x) => [x.key, x.x.e.id])).toEqual([
      ['longer', 'A'],
      ['quality', 'A'],
      ['shorter', 'B'],
      ['wakes', 'B'],
    ]);
  });
});
