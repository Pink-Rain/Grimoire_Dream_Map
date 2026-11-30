import { describe, expect, it } from 'vitest';
import { backLabel, BOOKS, fitScale, fitStep, newFitMemo, nextLayoutWidth, pcViews, phoneLabel, phonePages, type BookTab } from './book';

/** Rejoue l'ajustement d'une page comme le fait FitBox : mise en page, mesure, prochaine largeur… */
function settle(W: number, Hp: number, heightAt: (L: number) => number) {
  const m = newFitMemo();
  let L = W;
  for (let k = 0; k < 20; k++) {
    const h = heightAt(L);
    const next = fitStep(m, W, Hp, L, h);
    if (next === null) return { L, s: fitScale(W, Hp, L, h), steps: k + 1 };
    L = next;
  }
  throw new Error('ne se règle pas');
}

describe('le livre des statistiques', () => {
  it('Rêves : couverture, trois doubles pages, dos du livre (maquette P8)', () => {
    const v = pcViews(BOOKS.dreams);
    expect(v.map((x) => x.kind)).toEqual(['cover', 'spread', 'spread', 'spread', 'back']);
    expect(v[1]).toMatchObject({ chapter: 'CE QUE TU RESSENS', left: ['humeur', 'couleurs'], right: ['emotions', 'genre'], leftNo: 1, rightNo: 2 });
    expect(v[3]).toMatchObject({ chapter: 'TA FAÇON DE NOTER', leftNo: 5, rightNo: 6 });
    expect(BOOKS.dreams.back.module).toBe('etiquettes');
  });

  it('chaque module n’apparaît qu’une fois par livre', () => {
    for (const tab of Object.keys(BOOKS) as BookTab[]) {
      const b = BOOKS[tab];
      const all = [...b.spreads.flatMap((s) => [...s.left, ...s.right]), b.back.module];
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('téléphone : un module par page, sauf les paires, « page X sur 10 » (maquette P11)', () => {
    const p = phonePages(BOOKS.dreams);
    expect(p[0].kind).toBe('cover');
    expect(p[p.length - 1].kind).toBe('back');
    const pages = p.filter((x) => x.kind === 'page');
    expect(pages.map((x) => (x.kind === 'page' ? x.modules.join('+') : ''))).toEqual(['humeur', 'couleurs', 'emotions', 'genre', 'lucidite+types', 'lieux', 'meteo', 'notes', 'quand', 'recits+medias']);
    expect(pages[4]).toMatchObject({ no: 5, total: 10, chapter: 'CE QUE TU RÊVES' });
    expect(phoneLabel(p[1])).toBe('page 1 sur 10');
    expect(phoneLabel(p[0])).toBe('couverture');
    expect(phoneLabel(p[p.length - 1])).toBe('dos du livre');
    // Sommeil et Croisées : tous les modules, chacun sa page.
    expect(phonePages(BOOKS.sleep).filter((x) => x.kind === 'page')).toHaveLength(9);
    expect(phonePages(BOOKS.cross).filter((x) => x.kind === 'page')).toHaveLength(8);
  });

  it('dos du livre : la ligne dorée suit la période', () => {
    expect(backLabel('dreams', '30')).toBe('LES MOTS DU MOIS');
    expect(backLabel('cross', '30')).toBe('LE CERCLE DU MOIS');
    expect(backLabel('dreams', '1a')).toBe('LES MOTS DE L’ANNÉE');
    expect(backLabel('sleep', 'all')).toBe('LE CERCLE DES NUITS');
  });
});

describe('faire tenir une page', () => {
  it('ce qui tient n’est pas réduit', () => {
    expect(fitScale(500, 800, 500, 600)).toBe(1);
    expect(settle(500, 800, () => 600)).toMatchObject({ L: 500, s: 1, steps: 1 });
  });

  it('un texte qui passe moins à la ligne quand on l’élargit : mis en page plus large, réduit moins', () => {
    // Hauteur ~ 400 000 / L : à 500 px, 800 + 400 = 1200 px pour 800 de haut.
    const h = (L: number) => 400 + 400000 / L;
    const r = settle(500, 800, h);
    expect(r.L).toBeGreaterThan(500);
    expect(r.s).toBeGreaterThan(800 / h(500)); // mieux que de réduire sans élargir
    expect(r.s * h(r.L)).toBeLessThanOrEqual(800 + 0.5); // tient en hauteur
    expect(r.s * r.L).toBeLessThanOrEqual(500 + 0.5); // et en largeur
  });

  it('un dessin qui grandit avec la largeur : on garde la largeur de la page', () => {
    const r = settle(500, 400, (L) => L * 1.2);
    expect(r.L).toBe(500);
    expect(r.s).toBeCloseTo(400 / 600);
  });

  it('jamais plus large que la largeur qui donnerait la réduction minimale', () => {
    expect(nextLayoutWidth(500, 100, 10000, 0.5)).toBe(1000);
    expect(nextLayoutWidth(500, 1000, 200, 0.5)).toBe(500);
  });

  it('si le contenu change (croisement choisi), on repart de zéro', () => {
    const m = newFitMemo();
    expect(fitStep(m, 500, 800, 500, 600)).toBeNull();
    // Même largeur, contenu plus haut : nouvel essai plus large.
    const next = fitStep(m, 500, 800, 500, 1600);
    expect(next).toBeGreaterThan(500);
  });
});
