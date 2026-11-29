/**
 * Le dessin des 4 widgets de l'écran d'accueil (Android), d'après les maquettes validées :
 * 1 Micro · 2 Lune · 3 Micro et lune · 4 Sommeil, chacun en 4 coloris (le coloris est dans le nom du widget).
 * Tailles en dp ; chaque widget s'adapte à la place qu'on lui donne (largeur et hauteur réglables séparément).
 * Micro et Lune = un vrai rond ; Micro et lune = une pilule aux bouts ronds (demande de la personne).
 */
import { FlexWidget, ImageWidget, OverlapWidget } from 'react-native-android-widget';
import type { WidgetRepresentation } from 'react-native-android-widget';
import { SLEEP_STEPS, type SleepStep } from './sleepSteps';
import { palette, parseWidget, rgba, type DynamicColors, type Palette, type WidgetName } from './themes';
import { tintedIcon, type MaskName } from './tint';

const IMG = {
  micro: require('../../assets/ui/micro.png'),
  encre: require('../../assets/ui/micro-encre.png'),
  lune: require('../../assets/ui/lune-crepuscule.png'),
  coucher: require('../../assets/ui/coucher.png'),
  endormissement: require('../../assets/ui/endormissement.png'),
  reveil: require('../../assets/ui/reveil.png'),
  lever: require('../../assets/ui/lever.png'),
};

export const URI_NOTE = 'dreammap://note';
export const URI_DREAM = 'dreammap://reve';
export const SLEEP_STEP_ACTION = 'SLEEP_STEP';

const CLEAR = 'rgba(0, 0, 0, 0)' as const;

export type SleepTimes = Record<SleepStep, string | null>;

const LABELS: Record<SleepStep, string> = { coucher: 'Coucher', endormissement: 'Endormi', reveil: 'Réveil', lever: 'Lever' };

function Icon(props: { name: MaskName; size: number; tint: string | null; encre?: boolean }) {
  const size = Math.max(1, Math.round(props.size));
  const image = props.tint ? (tintedIcon(props.name, props.tint) as `data:image${string}`) : props.encre && props.name === 'micro' ? IMG.encre : IMG[props.name];
  return <ImageWidget image={image} imageWidth={size} imageHeight={size} />;
}

const border = (c: string | null) => (c ? { borderWidth: 1, borderColor: c as `#${string}` } : {});

// ------------------------------------------------------------------ 1 et 2 : Micro, Lune

function SoloWidget(props: { kind: 'micro' | 'lune'; width: number; height: number; p: Palette }) {
  const { p } = props;
  const d = Math.max(1, Math.round(Math.min(props.width, props.height) - 4));
  const moon = props.kind === 'lune';
  return (
    <FlexWidget
      style={{ width: 'match_parent', height: 'match_parent', justifyContent: 'center', alignItems: 'center' }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: moon ? URI_DREAM : URI_NOTE }}
      accessibilityLabel={moon ? 'Nouveau rêve' : 'Note rapide au micro'}
    >
      <FlexWidget
        style={{ width: d, height: d, backgroundColor: p.solo.bg, borderRadius: d / 2, ...border(p.solo.border), justifyContent: 'center', alignItems: 'center' }}
      >
        <Icon name={moon ? 'lune' : 'micro'} size={Math.min(d * 0.6, 72)} tint={p.solo.tint} encre={p.solo.encre} />
      </FlexWidget>
    </FlexWidget>
  );
}

// ------------------------------------------------------------------ 3 : Micro et lune

function DuoWidget(props: { width: number; height: number; p: Palette }) {
  const { p } = props;
  const pad = 2;
  const W = props.width - 2 * pad;
  const H = props.height - 2 * pad;
  const vertical = W < 100 && H >= 100;
  const halfW = vertical ? W : W / 2;
  const halfH = vertical ? H / 2 : H;
  const icon = Math.min(halfW * 0.6, halfH * 0.6, 60);
  const radius = Math.min(W, H) / 2;
  const half = (kind: 'micro' | 'lune') => (
    <FlexWidget
      style={{ flex: 1, height: 'match_parent', width: 'match_parent', justifyContent: 'center', alignItems: 'center' }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: kind === 'lune' ? URI_DREAM : URI_NOTE }}
      accessibilityLabel={kind === 'lune' ? 'Nouveau rêve' : 'Note rapide au micro'}
    >
      <Icon name={kind} size={icon} tint={p.solo.tint} encre={p.solo.encre} />
    </FlexWidget>
  );
  const divider = rgba(p.solo.text.startsWith('#') ? p.solo.text : '#efe5cf', 0.3);
  return (
    <FlexWidget style={{ width: 'match_parent', height: 'match_parent', padding: pad }}>
      <FlexWidget
        style={{
          width: 'match_parent', height: 'match_parent', backgroundColor: p.solo.bg, borderRadius: radius, ...border(p.solo.border),
          flexDirection: vertical ? 'column' : 'row', alignItems: 'center',
        }}
      >
        {half('micro')}
        <FlexWidget style={{ width: vertical ? Math.round(W / 2) : 1, height: vertical ? 1 : Math.round(H / 2), backgroundColor: divider }} />
        {half('lune')}
      </FlexWidget>
    </FlexWidget>
  );
}

// ------------------------------------------------------------------ 4 et 5 : Sommeil

function SleepWidget(props: { width: number; height: number; p: Palette; times: SleepTimes }) {
  const { p, times } = props;
  const W = props.width;
  const H = props.height;
  const tall = H >= 120;
  const padX = W < 200 ? 4 : 10;
  const colW = (W - 2 * padX) / 5;
  // Une barre fine ; plus haute (icônes plus grandes) quand on donne beaucoup de hauteur. Aucun texte sous les
  // icônes (demande de la personne) : une étape notée a un halo doux derrière son icône.
  const barH = Math.min(H, tall ? Math.max(60, Math.min(H, colW + 16)) : 60);
  const icon = Math.round(Math.max(20, Math.min(colW - 6, barH - 30)));
  const micSize = Math.round(Math.max(26, Math.min(colW - 2, barH + 6, icon + 22)));
  const halo = icon + 10;
  const haloColor = rgba(p.accent.startsWith('#') ? p.accent : '#d48f52', 0.3);

  const step = (s: SleepStep) => {
    const time = times[s];
    return (
      <FlexWidget
        key={s}
        style={{ flex: 1, height: 'match_parent', justifyContent: 'center', alignItems: 'center' }}
        clickAction={SLEEP_STEP_ACTION}
        clickActionData={{ step: s }}
        accessibilityLabel={LABELS[s] + (time ? ` noté à ${time}` : '')}
      >
        <FlexWidget style={{ width: halo, height: halo, borderRadius: halo / 2, backgroundColor: time ? haloColor : CLEAR, justifyContent: 'center', alignItems: 'center' }}>
          <Icon name={s} size={icon} tint={p.iconTint} />
        </FlexWidget>
      </FlexWidget>
    );
  };

  const mic = (
    <FlexWidget
      key="micro"
      style={{ flex: 1, height: 'match_parent', justifyContent: 'center', alignItems: 'center' }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: URI_NOTE }}
      accessibilityLabel="Note rapide au micro"
    >
      <FlexWidget style={{ width: micSize, height: micSize, borderRadius: micSize / 2, backgroundColor: p.mic.bg, justifyContent: 'center', alignItems: 'center' }}>
        <Icon name="micro" size={micSize * 0.64} tint={p.mic.tint} encre={!p.mic.tint && p.mic.encre} />
      </FlexWidget>
    </FlexWidget>
  );

  const [a, b, c, d] = SLEEP_STEPS;
  return (
    <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', justifyContent: 'center' }}>
        <FlexWidget style={{ width: 'match_parent', height: barH, backgroundColor: p.bg, borderRadius: barH / 2, ...border(p.border) }} />
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: padX }}>
        {step(a)}
        {step(b)}
        {mic}
        {step(c)}
        {step(d)}
      </FlexWidget>
    </OverlapWidget>
  );
}

// ------------------------------------------------------------------ Choix du widget

export interface WidgetInput {
  name: WidgetName;
  width: number;
  height: number;
  times: SleepTimes;
  dyn: DynamicColors | null;
}

export function widgetView(input: WidgetInput, dark: boolean) {
  const w = parseWidget(input.name) ?? parseWidget('Micro')!;
  const p = palette(w.theme, w.border, dark, input.dyn);
  const { width, height } = input;
  switch (w.base) {
    case 'Micro':
      return <SoloWidget kind="micro" width={width} height={height} p={p} />;
    case 'Lune':
      return <SoloWidget kind="lune" width={width} height={height} p={p} />;
    case 'MicroLune':
      return <DuoWidget width={width} height={height} p={p} />;
    default:
      return <SleepWidget width={width} height={height} p={p} times={input.times} />;
  }
}

/** Les deux versions (mode clair / sombre du téléphone) : Android choisit la bonne. */
export function widgetRepresentation(input: WidgetInput): WidgetRepresentation {
  return { light: widgetView(input, false), dark: widgetView(input, true) };
}
