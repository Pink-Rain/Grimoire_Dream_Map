/**
 * Briques de dessin des modules « Lieux » (portées de la maquette validée par la personne, canevas « Statistiques »,
 * pages « Lieux — Tout » et « Fiche d'un lieu »). Un module = un `Viz` : titre, choix, légende, puis tuiles, lignes,
 * dessin (`Scene`), tableau en bulles, nuage de mots ou cartes, et une phrase. Sans interface : le rendu est fait par
 * src/ui/stats/VizCard.tsx. Un dessin est en coordonnées 600 × H (largeur = 600) ; les points, images et textes ont
 * une taille en pixels d'écran (comme dans la maquette), seule leur position suit le dessin.
 */

export const C = {
  ink: '#efe5cf',
  lav: '#bcb1cc',
  mute: '#8f85ad',
  gold: '#e8c48f',
  line: '#2a2549',
  line2: '#3a335f',
  dim: '#5a5380',
  green: '#7fc7a8',
  rose: '#e39aa8',
  deep: '#1a1733',
  card: '#17142f',
  plate: '#1d1940',
};
/** Couleur d'un lieu selon sa nature (maquette : réel orange plein, imaginaire mauve en anneau, véhicule vert en losange). */
export type Kind = 'real' | 'imag' | 'veh';
export const KCOL: Record<Kind, string> = { real: '#e8a96c', imag: '#ab9ae8', veh: '#7fc7a8' };
export const SER = ['#e8c48f', '#ab9ae8', '#7fc7a8', '#e39aa8', '#6f86c9', '#e8a96c', '#4fa3b5', '#cbbdfa'];
export const MOOD_C = ['#a34d6d', '#b8707d', '#8f7fae', '#6f86c9', '#4fa3b5', '#d9a85a'];
export const MOOD_L = ['Horrible', 'Mauvaise', 'Mitigé', 'Okay', 'Bien', 'Excellente'];
export const MOOD_IMG = ['humeur-pleurs', 'humeur-tristesse', 'humeur-ennui', 'humeur-sourire', 'humeur-amour', 'humeur-joie'];
export const ENERGY_C = ['#7a5a3a', '#9a6a3c', '#b8955c', '#d9a85a', '#f0c98a'];

export interface Fill {
  d: string;
  c: string;
  o: number;
}
export interface Stroke {
  d: string;
  c: string;
  w: number;
  o: number;
  dash: string | null;
}
export interface Dot {
  x: number;
  y: number;
  /** Largeur (et hauteur si `h` absent), en pixels d'écran. */
  size: number;
  h?: number;
  shape?: 'circle' | 'diamond' | 'star' | 'pill';
  bg: string;
  /** Dégradé radial (centre → bord) au lieu d'un fond uni. */
  grad?: string[];
  border?: { w: number; c: string };
  opacity?: number;
  glow?: string;
  txt?: string;
  txtColor?: string;
  txtSize?: number;
  serif?: boolean;
  bold?: boolean;
  title?: string;
}
export interface Img {
  /** Niveau d'humeur 0-5 (visage dessiné par la personne). */
  mood: number;
  x: number;
  y: number;
  size: number;
  opacity?: number;
  title?: string;
}
export interface Label {
  x: number;
  y: number;
  txt: string;
  /** Ancrage horizontal : 0 = commence au point, -50 = centré, -100 = finit au point. */
  ax: number;
  size: number;
  c: string;
  serif?: boolean;
  italic?: boolean;
  bold?: boolean;
  caps?: boolean;
  spacing?: number;
}
export interface Scene {
  H: number;
  /** Ordre de dessin (comme la maquette) : traits 0-3, remplissages 0-17, traits 4-11, puis points, images, textes. */
  f: Fill[];
  s: Stroke[];
  dots: Dot[];
  imgs: Img[];
  labels: Label[];
}

export function SC(H: number): Scene {
  return {
    H,
    f: Array.from({ length: 18 }, () => ({ d: '', c: 'none', o: 1 })),
    s: Array.from({ length: 12 }, () => ({ d: '', c: 'none', w: 1, o: 1, dash: null })),
    dots: [],
    imgs: [],
    labels: [],
  };
}
export function fill(sc: Scene, k: number, d: string, c: string, o?: number) {
  sc.f[k].d += d;
  sc.f[k].c = c;
  if (o != null) sc.f[k].o = o;
}
export function strk(sc: Scene, k: number, d: string, c: string, w?: number, o?: number, dash?: string | null) {
  sc.s[k].d += d;
  sc.s[k].c = c;
  if (w != null) sc.s[k].w = w;
  if (o != null) sc.s[k].o = o;
  if (dash) sc.s[k].dash = dash;
}
export function lab(sc: Scene, x: number, y: number, txt: string, o: Partial<Omit<Label, 'x' | 'y' | 'txt'>> = {}) {
  sc.labels.push({ x, y, txt, ax: o.ax ?? -50, size: o.size ?? 12, c: o.c ?? C.lav, serif: o.serif, italic: o.italic, bold: o.bold, caps: o.caps, spacing: o.spacing });
}

export const f1 = (v: number) => Math.round(v * 10) / 10;
export const fmt = (v: number) => String(f1(v)).replace('.', ',');
export const pct = (v: number) => `${Math.round(v * 100)} %`;
export const avg = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
/** Moyenne des valeurs notées (null ignorés) ; null s'il n'y en a aucune. */
export const avgN = (a: (number | null | undefined)[]): number | null => {
  const v = a.filter((x): x is number => typeof x === 'number');
  return v.length ? avg(v) : null;
};
export const short = (s: string, n = 20) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

export const cPath = (x: number, y: number, r: number) => `M${f1(x - r)},${f1(y)}a${f1(r)},${f1(r)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r)} 0 1,0 ${f1(-2 * r)},0`;
export const rPath = (x: number, y: number, w: number, h: number) => `M${f1(x)},${f1(y)}h${f1(w)}v${f1(h)}h${f1(-w)}Z`;
export const poly = (p: number[][]) => 'M' + p.map((q) => `${f1(q[0])},${f1(q[1])}`).join('L') + 'Z';
export function curve(p: number[][]): string {
  if (!p.length) return '';
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] || p2;
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}
export const roundTop = (x: number, y: number, w: number, hh: number, r: number) =>
  `M${f1(x)},${f1(y + hh)}V${f1(y + r)}Q${f1(x)},${f1(y)} ${f1(x + r)},${f1(y)}H${f1(x + w - r)}Q${f1(x + w)},${f1(y)} ${f1(x + w)},${f1(y + r)}V${f1(y + hh)}Z`;
export function pill(x0: number, x1: number, y: number, hh: number): string {
  const a = Math.min(x0, x1);
  const b = Math.max(x0, x1);
  const r = Math.min(hh / 2, (b - a) / 2);
  if (b - a < 0.5) return '';
  return `M${f1(a + r)},${f1(y - hh / 2)}H${f1(b - r)}A${f1(r)},${f1(r)} 0 0 1 ${f1(b - r)},${f1(y + hh / 2)}H${f1(a + r)}A${f1(r)},${f1(r)} 0 0 1 ${f1(a + r)},${f1(y - hh / 2)}Z`;
}
/** Petit hasard stable (même nom → même valeur), entre 0 et 1. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Point d'un lieu dans un dessin, selon sa nature (plein / anneau / losange). */
export function kDot(kind: Kind, x: number, y: number, size: number, title: string, extra: Partial<Dot> = {}): Dot {
  return {
    x,
    y,
    size,
    shape: kind === 'veh' ? 'diamond' : 'circle',
    bg: kind === 'imag' ? C.card : KCOL[kind],
    border: kind === 'imag' ? { w: 3, c: KCOL.imag } : { w: 2, c: C.card },
    title,
    ...extra,
  };
}

// ---------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------

export type Swatch = { c: string; kind?: 'dot' | 'ring' | 'dia' | 'line' | 'star' | 'grad' | 'bar'; grad?: string[] };
export interface LegendItem {
  label: string;
  sw: Swatch;
}
export interface Kpi {
  label: string;
  val: string;
  sub: string;
  delta?: string;
  deltaC?: string;
  /** Taille du chiffre (28 par défaut, plus petit pour un nom). */
  size?: number;
}
export interface Part {
  /** Position et largeur en % de la piste. */
  l: number;
  w: number;
  h: number;
  bg: string;
  radius?: number;
  opacity?: number;
  striped?: boolean;
  blob?: boolean;
  title?: string;
}
export interface Row {
  kind?: Kind | null;
  label: string;
  sub?: string;
  subC?: string;
  dim?: boolean;
  h: number;
  parts: Part[];
  val: string;
  valSize?: number;
  valC?: string;
  /** Toucher la ligne : ouvrir la fiche de ce lieu. */
  id?: string;
}
export interface MatrixCell {
  n: number;
  size: number;
  /** Plein (couleur) ou rond vide (anneau rose) ou rien (petit point). */
  fill: string | null;
  ring: boolean;
  title: string;
  ids: string[];
}
export interface Matrix {
  heads: string[];
  rows: { label: string; dim: boolean; cells: MatrixCell[]; id: string }[];
}
export interface Word {
  txt: string;
  size: number;
  color: string;
  opacity: number;
  special: boolean;
  title: string;
}
export interface DreamCardV {
  id: string;
  kicker: string;
  title: string;
  mood: number | null;
  sub: string;
  chips: { txt: string; c: string; filled?: boolean }[];
  colors: string[];
}
export interface RecipeV {
  title: string;
  sub: string;
  chips: { txt: string; c: string | null; title?: string }[];
}
export interface TextSeg {
  txt: string;
  gold?: boolean;
}

export interface Viz {
  key: string;
  title: string;
  form: string;
  sel?: { label: string; value: string; options: { value: string; label: string }[] };
  /** Croisements rangés ailleurs (grisés). */
  selOff?: string[];
  legend: LegendItem[];
  kpi?: Kpi[];
  rows?: Row[];
  scene?: Scene;
  matrix?: Matrix;
  words?: Word[];
  cards?: DreamCardV[];
  recipe?: RecipeV;
  text?: TextSeg[][];
  note?: string;
  phrase: string;
  /** Rêves concernés par les éléments touchables des dessins (id du lieu → rêves). */
  dreamsOf?: Record<string, string[]>;
}

export function emptyViz(key: string, title: string, form: string): Viz {
  return { key, title, form, legend: [], phrase: '' };
}

export const kindLegend = (): LegendItem[] => [
  { label: 'lieu réel', sw: { c: KCOL.real } },
  { label: 'lieu imaginaire', sw: { c: KCOL.imag, kind: 'ring' } },
  { label: 'véhicule', sw: { c: KCOL.veh, kind: 'dia' } },
];
export const moodGrad: Swatch = { c: MOOD_C[3], kind: 'grad', grad: MOOD_C };
