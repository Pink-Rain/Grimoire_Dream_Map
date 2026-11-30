/**
 * Le « livre » des statistiques (onglets Rêves, Sommeil, Croisées) : quelles pages, dans quel ordre, et comment le
 * contenu d'une page est réduit pour tenir sans jamais défiler. Sans interface (testé dans book.test.ts).
 *
 * Maquettes validées par la personne (canevas « calme ») : P8 (Rêves), P9 (Sommeil), P10 (Croisées), P11 (téléphone).
 * PC : couverture (« en bref »), trois doubles pages, dos du livre. Téléphone : couverture, un module par page
 * (quelques paires partagent une page), dos du livre.
 */
import type { PeriodKind } from './periods';

export type BookTab = 'dreams' | 'sleep' | 'cross';

/** Une double page (PC) : son chapitre, les modules de la page de gauche puis ceux de la page de droite. */
export interface Spread {
  chapter: string;
  left: string[];
  right: string[];
}

export interface BookDef {
  /** Titre de la couverture. */
  title: string;
  /** Dos du livre : début de la petite ligne dorée (complétée par la période) et le module. */
  back: { label: string; module: string };
  spreads: Spread[];
  /** Téléphone : modules qui partagent une page (les autres ont chacun la leur). */
  phonePairs: string[][];
}

// Les noms des modules sont ceux des maquettes ; StatsBook.tsx les relie aux vrais modules.
export const BOOKS: Record<BookTab, BookDef> = {
  dreams: {
    title: 'Tes rêves',
    back: { label: 'LES MOTS', module: 'etiquettes' },
    spreads: [
      { chapter: 'CE QUE TU RESSENS', left: ['humeur', 'couleurs'], right: ['emotions', 'genre'] },
      { chapter: 'CE QUE TU RÊVES', left: ['lucidite', 'types'], right: ['lieux', 'meteo'] },
      { chapter: 'TA FAÇON DE NOTER', left: ['notes', 'quand'], right: ['recits', 'medias'] },
    ],
    phonePairs: [
      ['lucidite', 'types'],
      ['recits', 'medias'],
    ],
  },
  sleep: {
    title: 'Ton sommeil',
    back: { label: 'LE CERCLE DES NUITS', module: 's_nuits' },
    spreads: [
      { chapter: 'TA NUIT', left: ['s_duree', 's_qualite'], right: ['s_endorm', 's_regul'] },
      { chapter: 'TON RÉVEIL', left: ['s_humeur'], right: ['s_emotions'] },
      { chapter: 'AUTOUR DE LA NUIT', left: ['s_facteurs'], right: ['s_lieux', 's_siestes'] },
    ],
    phonePairs: [],
  },
  cross: {
    title: 'Tes rêves et tes nuits',
    back: { label: 'LE CERCLE', module: 'c_jour' },
    spreads: [
      { chapter: 'SE SOUVENIR', left: ['c_lunes'], right: ['c_note', 'c_siestes'] },
      { chapter: 'LA LUCIDITÉ', left: ['c_arbre'], right: ['c_lucid'] },
      { chapter: 'L’HUMEUR ET L’ÉNERGIE', left: ['c_flux', 'c_energie'], right: ['c_cretes'] },
    ],
    phonePairs: [],
  },
};

/** « du mois », « des six mois »… : la fin de la ligne dorée du dos du livre selon la période. */
const PERIOD_WORDS: Record<PeriodKind, string> = { '30': 'DU MOIS', '6m': 'DES SIX MOIS', '1a': 'DE L’ANNÉE', all: 'DEPUIS LE DÉBUT' };

/** Ligne dorée du dos du livre : « LES MOTS DU MOIS », « LE CERCLE DES NUITS » (déjà complète), « LE CERCLE DE L’ANNÉE ». */
export function backLabel(tab: BookTab, kind: PeriodKind): string {
  const b = BOOKS[tab].back;
  return tab === 'sleep' ? b.label : `${b.label} ${PERIOD_WORDS[kind]}`;
}

export type PcView = { kind: 'cover' } | { kind: 'spread'; chapter: string; left: string[]; right: string[]; leftNo: number; rightNo: number } | { kind: 'back' };

/** PC : couverture, doubles pages (numérotées 1-2, 3-4…), dos du livre. */
export function pcViews(def: BookDef): PcView[] {
  return [{ kind: 'cover' }, ...def.spreads.map((s, i) => ({ kind: 'spread' as const, chapter: s.chapter, left: s.left, right: s.right, leftNo: 2 * i + 1, rightNo: 2 * i + 2 })), { kind: 'back' }];
}

export type PhonePage = { kind: 'cover' } | { kind: 'page'; no: number; total: number; chapter: string; modules: string[] } | { kind: 'back' };

/** Téléphone : couverture, puis un module par page dans l'ordre du livre (gauche puis droite), dos du livre. */
export function phonePages(def: BookDef): PhonePage[] {
  const groups: { chapter: string; modules: string[] }[] = [];
  for (const s of def.spreads)
    for (const m of [...s.left, ...s.right]) {
      const pair = def.phonePairs.find((p) => p.includes(m));
      if (pair && pair[0] !== m) continue; // déjà sur la page de son voisin
      groups.push({ chapter: s.chapter, modules: pair ?? [m] });
    }
  return [{ kind: 'cover' }, ...groups.map((g, i) => ({ kind: 'page' as const, no: i + 1, total: groups.length, chapter: g.chapter, modules: g.modules })), { kind: 'back' }];
}

/** Ce qu'on lit entre les flèches du téléphone. */
export function phoneLabel(p: PhonePage): string {
  return p.kind === 'cover' ? 'couverture' : p.kind === 'back' ? 'dos du livre' : `page ${p.no} sur ${p.total}`;
}

// =============================================================================================
// Faire tenir une page sans défilement
// =============================================================================================

/**
 * Le contenu d'une page est mis en page à une largeur L (au moins celle de la page, W), mesuré (hauteur h), puis
 * réduit d'un facteur s pour tenir dans la page (W × Hp). Mettre en page plus large qu'on n'affiche permet au
 * texte de passer moins à la ligne : le contenu réduit garde toute la largeur de la page.
 */
export function fitScale(W: number, Hp: number, L: number, h: number): number {
  if (h <= 0 || L <= 0) return 1;
  return Math.min(1, Hp / h, W / L);
}

/** Largeur de mise en page à essayer ensuite : celle qui, réduite pour tenir en hauteur, remplirait la largeur. */
export function nextLayoutWidth(W: number, Hp: number, h: number, minScale: number): number {
  return Math.round(Math.max(W, Math.min(W / minScale, (W * h) / Hp)));
}

export interface FitMemo {
  /** Hauteur mesurée pour chaque largeur essayée. */
  heights: Map<number, number>;
  tries: number;
  best: { s: number; L: number } | null;
}
export const newFitMemo = (): FitMemo => ({ heights: new Map(), tries: 0, best: null });

/**
 * Une mesure vient d'arriver (hauteur h à la largeur L). Renvoie la prochaine largeur à essayer, ou null quand c'est
 * réglé. Si le contenu a changé de lui-même (autre hauteur pour une largeur déjà mesurée : un croisement choisi…),
 * on repart de zéro. Quelques essais au plus, puis on garde la meilleure largeur (la plus grande réduction s).
 */
export function fitStep(m: FitMemo, W: number, Hp: number, L: number, h: number, minScale = 0.5): number | null {
  const known = m.heights.get(L);
  if (known !== undefined && Math.abs(known - h) > 1) {
    m.heights.clear();
    m.tries = 0;
    m.best = null;
  }
  m.heights.set(L, h);
  const s = fitScale(W, Hp, L, h);
  if (!m.best || s > m.best.s + 0.002) m.best = { s, L };
  if (h <= Hp + 0.5 && L === W) return null; // tient tel quel
  const next = nextLayoutWidth(W, Hp, h, minScale);
  if (m.tries < 4 && Math.abs(next - L) > 3 && !m.heights.has(next)) {
    m.tries++;
    return next;
  }
  return m.best.L !== L ? m.best.L : null;
}
