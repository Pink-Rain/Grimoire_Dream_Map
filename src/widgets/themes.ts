/**
 * Les widgets et leurs coloris (maquettes validées : canevas « Widgets Dream Map »,
 * https://claude.ai/artifact/ANRFPzNF8XwxAvRKEVn485). Décision de la personne (v0.15.3) : pas de réglages dans l'app,
 * chaque widget existe en 4 coloris directement dans la liste des widgets du téléphone.
 * Ne jamais changer les noms des widgets (`WidgetName`) : ce sont eux qu'Android retient pour les widgets posés.
 */

export type WidgetBase = 'Micro' | 'Lune' | 'MicroLune' | 'Sommeil';
export type ThemeId = 'indigo' | 'orrose' | 'crepuscule' | 'parchemin' | 'transparent' | 'verre' | 'material';

export const WIDGET_BASES: { base: WidgetBase; label: string; description: string; cells: [number, number]; minWidth: string }[] = [
  { base: 'Micro', label: 'Micro', description: 'Note rapide au micro', cells: [1, 1], minWidth: '40dp' },
  { base: 'Lune', label: 'Lune', description: 'Nouveau rêve', cells: [1, 1], minWidth: '40dp' },
  { base: 'MicroLune', label: 'Micro et lune', description: 'Note rapide ou nouveau rêve', cells: [2, 1], minWidth: '40dp' },
  { base: 'Sommeil', label: 'Sommeil', description: 'Coucher, endormi, note, réveil, lever', cells: [3, 1], minWidth: '110dp' },
];

/** Les 4 coloris ; le nom du widget = base + suffixe (le coloris Nuit indigo garde le nom d'origine). */
export const WIDGET_VARIANTS: { suffix: string; theme: ThemeId; label: string; border: boolean }[] = [
  { suffix: '', theme: 'indigo', label: 'Nuit indigo', border: true },
  { suffix: 'OrRose', theme: 'orrose', label: 'Or rose', border: true },
  { suffix: 'Fond', theme: 'material', label: 'Couleurs du fond d’écran', border: false },
  { suffix: 'Transparent', theme: 'transparent', label: 'Transparent', border: false },
];

export type WidgetName = string;
export const WIDGET_NAMES: WidgetName[] = WIDGET_BASES.flatMap((b) => WIDGET_VARIANTS.map((v) => b.base + v.suffix));
export const SLEEP_WIDGETS: WidgetName[] = WIDGET_VARIANTS.map((v) => 'Sommeil' + v.suffix);

/** Base et coloris d'un widget d'après son nom (null si ce n'est pas un widget Dream Map connu). */
export function parseWidget(name: string): { base: WidgetBase; theme: ThemeId; border: boolean; title: string } | null {
  for (const b of WIDGET_BASES) {
    for (const v of WIDGET_VARIANTS) {
      if (b.base + v.suffix === name) return { base: b.base, theme: v.theme, border: v.border, title: `${b.label} · ${v.label}` };
    }
  }
  return null;
}

/** Couleurs du système (Android 12 et plus), lues par le module natif dynamic-colors. */
export interface DynamicColors {
  [name: string]: string;
}

type Color = `#${string}` | `rgba(${number}, ${number}, ${number}, ${number})`;

export function rgba(hex: string, a: number): Color {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${a})`;
}

export interface Palette {
  bg: Color;
  border: Color | null;
  text: Color;
  faint: Color;
  accent: string;
  /** Silhouette des icônes dessinées du sommeil (widget 4) : seulement pour « Couleurs du fond d'écran ». */
  iconTint: string | null;
  /** Rond du micro au milieu des widgets de sommeil. */
  mic: { bg: Color; encre: boolean; tint: string | null };
  /** Widgets 1, 2, 3 (un seul bouton / deux boutons). */
  solo: { bg: Color; border: Color | null; text: Color; encre: boolean; tint: string | null };
}

/** Couleurs du thème « Couleurs du fond d'écran » quand le téléphone ne les donne pas (avant Android 12). */
const MATERIAL_FALLBACK: DynamicColors = {
  accent1_200: '#cfbcff', accent1_600: '#6750a4', accent1_800: '#381e72',
  neutral1_100: '#e7e0ec', neutral1_900: '#1d1b20', neutral2_100: '#e6dff0', neutral2_200: '#cac4d0',
  neutral2_700: '#49454f', neutral2_800: '#2b2733',
};

/**
 * Les couleurs d'un widget. `dark` = mode sombre du téléphone : il sert aussi à deviner si le fond d'écran est
 * sombre (pour le texte des coloris Transparent et Verre).
 */
export function palette(theme: ThemeId, border: boolean, dark: boolean, dyn: DynamicColors | null): Palette {
  const glassText: Color = dark ? '#f4efe6' : '#1b1022';
  const glassFaint: Color = dark ? '#d6cfc4' : '#3f3548';
  let p: Palette;
  switch (theme) {
    case 'orrose':
      p = {
        bg: '#f3dcca', border: '#d9a27a', text: '#3a1f2b', faint: '#6b4650', accent: '#b0603a', iconTint: null,
        mic: { bg: '#2d2756', encre: false, tint: null },
        solo: { bg: '#e2a873', border: '#c98550', text: '#1b1022', encre: true, tint: null },
      };
      break;
    case 'crepuscule':
      p = {
        bg: 'rgba(58, 35, 70, 0.95)', border: '#6b3f63', text: '#f6e3e8', faint: '#d9b5c4', accent: '#ee8296', iconTint: null,
        mic: { bg: '#ee8296', encre: true, tint: null },
        solo: { bg: 'rgba(58, 35, 70, 0.95)', border: '#6b3f63', text: '#f6e3e8', encre: false, tint: null },
      };
      break;
    case 'parchemin':
      p = {
        bg: '#efe5cf', border: '#cdb994', text: '#1b1022', faint: '#5a4a3a', accent: '#a0622d', iconTint: null,
        mic: { bg: '#1a1733', encre: false, tint: null },
        solo: { bg: '#efe5cf', border: '#cdb994', text: '#1b1022', encre: false, tint: null },
      };
      break;
    case 'transparent':
      p = {
        bg: 'rgba(0, 0, 0, 0)', border: null, text: glassText, faint: glassFaint, accent: '#d48f52', iconTint: null,
        mic: { bg: '#d48f52', encre: true, tint: null },
        solo: { bg: 'rgba(0, 0, 0, 0)', border: null, text: glassText, encre: false, tint: null },
      };
      break;
    case 'verre': {
      const bg: Color = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.42)';
      const bd: Color = dark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.8)';
      p = {
        bg, border: bd, text: glassText, faint: glassFaint, accent: '#d48f52', iconTint: null,
        mic: { bg: '#d48f52', encre: true, tint: null },
        solo: { bg, border: bd, text: glassText, encre: false, tint: null },
      };
      break;
    }
    case 'material': {
      const c = { ...MATERIAL_FALLBACK, ...(dyn ?? {}) };
      const bg = (dark ? c.neutral2_800 : c.neutral2_100) as Color;
      const main = (dark ? c.accent1_200 : c.accent1_600) as Color;
      const onMain = dark ? c.accent1_800 : '#ffffff';
      p = {
        bg, border: null, text: (dark ? c.neutral1_100 : c.neutral1_900) as Color, faint: (dark ? c.neutral2_200 : c.neutral2_700) as Color,
        accent: main, iconTint: main,
        mic: { bg: main, encre: false, tint: onMain },
        solo: { bg: main, border: null, text: onMain as Color, encre: false, tint: onMain },
      };
      break;
    }
    default:
      p = {
        bg: 'rgba(26, 23, 51, 0.94)', border: '#3a335f', text: '#efe5cf', faint: '#bcb1cc', accent: '#d2a64b', iconTint: null,
        mic: { bg: '#d48f52', encre: true, tint: null },
        solo: { bg: 'rgba(26, 23, 51, 0.94)', border: '#3a335f', text: '#efe5cf', encre: false, tint: null },
      };
  }
  if (!border) {
    p.border = null;
    p.solo = { ...p.solo, border: null };
  }
  return p;
}
