/**
 * Coloris et couleurs d'icônes des widgets (maquettes validées : canevas « Widgets Dream Map »,
 * https://claude.ai/artifact/ANRFPzNF8XwxAvRKEVn485). Ne jamais changer les `id` : ils sont enregistrés
 * dans les réglages de chaque widget.
 */

export type WidgetName = 'Micro' | 'Lune' | 'MicroLune' | 'Sommeil' | 'SommeilSimple';
export const WIDGET_NAMES: WidgetName[] = ['Micro', 'Lune', 'MicroLune', 'Sommeil', 'SommeilSimple'];

/** Noms affichés (liste des widgets du téléphone : app.json ; Réglages › Widgets). */
export const WIDGET_TITLES: Record<WidgetName, string> = {
  Micro: 'Micro',
  Lune: 'Lune',
  MicroLune: 'Micro et lune',
  Sommeil: 'Sommeil',
  SommeilSimple: 'Sommeil (icônes simples)',
};

/** « Couleur des icônes » : seulement pour les widgets 1, 2, 3 et 5 (pas le 4, décision de la personne). */
export const ICON_COLOR_WIDGETS: WidgetName[] = ['Micro', 'Lune', 'MicroLune', 'SommeilSimple'];

export type ThemeId = 'indigo' | 'orrose' | 'crepuscule' | 'parchemin' | 'transparent' | 'verre' | 'material';

export const THEMES: { id: ThemeId; name: string; swatch: string }[] = [
  { id: 'indigo', name: 'Nuit indigo', swatch: '#1a1733' },
  { id: 'orrose', name: 'Or rose', swatch: '#f3dcca' },
  { id: 'crepuscule', name: 'Crépuscule', swatch: '#3a2346' },
  { id: 'parchemin', name: 'Parchemin', swatch: '#efe5cf' },
  { id: 'transparent', name: 'Transparent', swatch: 'transparent' },
  { id: 'verre', name: 'Verre', swatch: '#cfd3dc' },
  { id: 'material', name: 'Couleurs du fond d’écran', swatch: '#8f7fd0' },
];

export interface IconColor {
  id: string;
  name: string;
  hex: string;
  /** Couleur du micro posé sur un rond de cette couleur (widget 5) : encre sur les clairs, blanc sur les sombres. */
  onHex: string;
}

const INK = '#1b1022';
export const ICON_COLORS: IconColor[] = [
  { id: 'blanc', name: 'Blanc', hex: '#ffffff', onHex: INK },
  { id: 'gris', name: 'Gris', hex: '#9b97a3', onHex: INK },
  { id: 'noir', name: 'Noir', hex: '#1b1022', onHex: '#ffffff' },
  { id: 'cuivre', name: 'Cuivre', hex: '#d48f52', onHex: INK },
  { id: 'cuivre-sombre', name: 'Cuivre sombre', hex: '#8c5428', onHex: '#ffffff' },
  { id: 'rose', name: 'Vieux rose', hex: '#d9a6b0', onHex: INK },
  { id: 'rose-sombre', name: 'Vieux rose sombre', hex: '#8a4d5c', onHex: '#ffffff' },
  { id: 'lavande', name: 'Lavande', hex: '#ab9ae8', onHex: INK },
  { id: 'lavande-sombre', name: 'Lavande sombre', hex: '#5a4b8f', onHex: '#ffffff' },
  { id: 'bleu', name: 'Bleu pastel', hex: '#b4cde6', onHex: INK },
  { id: 'bleu-sombre', name: 'Bleu sombre', hex: '#2f4e6e', onHex: '#ffffff' },
];

export interface WidgetSettings {
  theme: ThemeId;
  border: boolean;
  /** 'origine' ou un id de ICON_COLORS. */
  iconColor: string;
}

export const DEFAULT_SETTINGS: WidgetSettings = { theme: 'indigo', border: true, iconColor: 'origine' };

export function normalizeSettings(raw: unknown): WidgetSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<WidgetSettings>;
  return {
    theme: THEMES.some((t) => t.id === r.theme) ? (r.theme as ThemeId) : DEFAULT_SETTINGS.theme,
    border: typeof r.border === 'boolean' ? r.border : DEFAULT_SETTINGS.border,
    iconColor: ICON_COLORS.some((c) => c.id === r.iconColor) ? (r.iconColor as string) : 'origine',
  };
}

export function iconColorOf(settings: WidgetSettings, widget: WidgetName): IconColor | null {
  if (!ICON_COLOR_WIDGETS.includes(widget)) return null;
  return ICON_COLORS.find((c) => c.id === settings.iconColor) ?? null;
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
