/**
 * Le dessin des 5 widgets de l'écran d'accueil (Android), d'après les maquettes validées :
 * 1 Micro · 2 Lune · 3 Micro et lune · 4 Sommeil · 5 Sommeil (icônes simples).
 * Tailles en dp ; chaque widget s'adapte à la place qu'on lui donne (largeur et hauteur réglables séparément).
 */
import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetRepresentation } from 'react-native-android-widget';
import { SLEEP_STEPS, type SleepStep } from './sleepSteps';
import { iconColorOf, palette, rgba, type DynamicColors, type IconColor, type Palette, type WidgetName, type WidgetSettings } from './themes';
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
const FONT = 'EBGaramond_400Regular';
const FONT_SEMI = 'EBGaramond_600SemiBold';

export type SleepTimes = Record<SleepStep, string | null>;

const LABELS: Record<SleepStep, string> = { coucher: 'Coucher', endormissement: 'Endormi', reveil: 'Réveil', lever: 'Lever' };

function Icon(props: { name: MaskName; size: number; tint: string | null; encre?: boolean }) {
  const size = Math.max(1, Math.round(props.size));
  const image = props.tint ? (tintedIcon(props.name, props.tint) as `data:image${string}`) : props.encre && props.name === 'micro' ? IMG.encre : IMG[props.name];
  return <ImageWidget image={image} imageWidth={size} imageHeight={size} />;
}

const border = (c: string | null) => (c ? { borderWidth: 1, borderColor: c as `#${string}` } : {});

// ------------------------------------------------------------------ 1 et 2 : Micro, Lune

function SoloWidget(props: { kind: 'micro' | 'lune'; width: number; height: number; p: Palette; ic: IconColor | null }) {
  const { p, ic } = props;
  const pad = 2;
  const small = Math.min(props.width, props.height) - 2 * pad;
  const radius = small < 100 ? small / 2 : 30;
  const moon = props.kind === 'lune';
  return (
    <FlexWidget
      style={{ width: 'match_parent', height: 'match_parent', padding: pad }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: moon ? URI_DREAM : URI_NOTE }}
      accessibilityLabel={moon ? 'Nouveau rêve' : 'Note rapide au micro'}
    >
      <FlexWidget
        style={{
          width: 'match_parent', height: 'match_parent', backgroundColor: p.solo.bg, borderRadius: radius, ...border(p.solo.border),
          justifyContent: 'center', alignItems: 'center',
        }}
      >
        <Icon name={moon ? 'lune' : 'micro'} size={Math.min(small * 0.62, 72)} tint={ic ? ic.hex : p.solo.tint} encre={p.solo.encre} />
      </FlexWidget>
    </FlexWidget>
  );
}

// ------------------------------------------------------------------ 3 : Micro et lune

function DuoWidget(props: { width: number; height: number; p: Palette; ic: IconColor | null }) {
  const { p, ic } = props;
  const pad = 2;
  const W = props.width - 2 * pad;
  const H = props.height - 2 * pad;
  const vertical = W < 100 && H >= 100;
  const halfW = vertical ? W : W / 2;
  const halfH = vertical ? H / 2 : H;
  const tall = halfH >= 150;
  const withLabel = !vertical && (halfW >= 170 || (tall && halfW >= 120));
  const icon = Math.min(halfW * 0.6, halfH * 0.6, 60);
  const radius = Math.min(W, H) < 100 ? Math.min(W, H) / 2 : 30;
  const tint = ic ? ic.hex : p.solo.tint;
  const half = (kind: 'micro' | 'lune') => (
    <FlexWidget
      style={{ flex: 1, height: 'match_parent', width: 'match_parent', flexDirection: tall ? 'column' : 'row', justifyContent: 'center', alignItems: 'center', flexGap: 10 }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: kind === 'lune' ? URI_DREAM : URI_NOTE }}
      accessibilityLabel={kind === 'lune' ? 'Nouveau rêve' : 'Note rapide au micro'}
    >
      <Icon name={kind} size={icon} tint={tint} encre={p.solo.encre} />
      {withLabel ? <TextWidget text={kind === 'lune' ? 'Nouveau rêve' : 'Note rapide'} style={{ fontSize: 17, fontFamily: FONT, color: p.solo.text }} /> : null}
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

const BASIC_SVG: Record<SleepStep, string> = {
  coucher: '<path d="M3 19V6"/><path d="M3 15h18v4"/><path d="M21 15v-2.5a3 3 0 0 0-3-3h-7V15"/><circle cx="7" cy="12" r="1.8"/>',
  endormissement: '<path d="M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10z"/><path d="M15 3.5h4l-4 4h4"/>',
  reveil: '<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.5"/><path d="M4 5.5l3-2.5"/><path d="M20 5.5l-3-2.5"/>',
  lever: '<path d="M3 18h18"/><path d="M7.5 18a4.5 4.5 0 0 1 9 0"/><path d="M12 6v3"/><path d="M5.5 10.5l2 1.5"/><path d="M18.5 10.5l-2 1.5"/><path d="M9 21.5h6"/>',
};

function basicSvg(step: SleepStep, color: string, size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${BASIC_SVG[step]}</svg>`;
}

function SleepWidget(props: { simple: boolean; width: number; height: number; p: Palette; ic: IconColor | null; times: SleepTimes }) {
  const { p, ic, times, simple } = props;
  const W = props.width;
  const H = props.height;
  const tall = H >= 100;
  const padX = W < 200 ? 4 : 10;
  const colW = (W - 2 * padX) / 5;
  const barH = tall ? H : Math.min(H, simple ? 50 : 60);
  const icon = simple
    ? Math.round(Math.max(16, Math.min(colW - 8, tall ? 32 : 20)))
    : Math.round(Math.max(20, Math.min(colW - 6, tall ? 54 : 28)));
  const micSize = simple
    ? Math.round(Math.max(24, Math.min(colW - 4, tall ? icon + 14 : barH + 4)))
    : Math.round(Math.max(26, Math.min(colW - 2, tall ? icon + 10 : barH + 6)));
  const halo = icon + (tall ? 14 : 10);
  const accent = simple && ic ? ic.hex : p.accent.startsWith('#') ? p.accent : '#d48f52';
  const haloColor = rgba(accent, 0.3);
  const micBg = simple && ic ? (ic.hex as `#${string}`) : p.mic.bg;
  const micTint = simple && ic ? ic.onHex : p.mic.tint;
  const stroke = simple && ic ? ic.hex : p.text.startsWith('#') ? p.text : '#efe5cf';
  const timeSize = tall ? 15 : 12;

  const step = (s: SleepStep) => {
    const time = times[s];
    return (
      <FlexWidget
        key={s}
        style={{ flex: 1, height: 'match_parent', justifyContent: 'center', alignItems: 'center', flexGap: tall ? 6 : 0 }}
        clickAction={SLEEP_STEP_ACTION}
        clickActionData={{ step: s }}
        accessibilityLabel={LABELS[s] + (time ? ` noté à ${time}` : '')}
      >
        <FlexWidget style={{ width: halo, height: halo, borderRadius: halo / 2, backgroundColor: time ? haloColor : CLEAR, justifyContent: 'center', alignItems: 'center' }}>
          {simple ? (
            <SvgWidget svg={basicSvg(s, stroke, icon)} style={{ width: icon, height: icon }} />
          ) : (
            <Icon name={s} size={icon} tint={p.iconTint} />
          )}
        </FlexWidget>
        {tall ? <TextWidget text={LABELS[s]} style={{ fontSize: 13, fontFamily: FONT, color: p.faint }} /> : null}
        {tall ? <TextWidget text={time ?? ' '} style={{ fontSize: timeSize, fontFamily: FONT_SEMI, color: p.text }} /> : null}
      </FlexWidget>
    );
  };

  const mic = (
    <FlexWidget
      key="micro"
      style={{ flex: 1, height: 'match_parent', justifyContent: 'center', alignItems: 'center', flexGap: tall ? 6 : 0 }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: URI_NOTE }}
      accessibilityLabel="Note rapide au micro"
    >
      <FlexWidget style={{ width: micSize, height: micSize, borderRadius: micSize / 2, backgroundColor: micBg, justifyContent: 'center', alignItems: 'center' }}>
        <Icon name="micro" size={micSize * 0.64} tint={micTint} encre={!micTint && p.mic.encre} />
      </FlexWidget>
      {tall ? <TextWidget text="Note" style={{ fontSize: 13, fontFamily: FONT, color: p.faint }} /> : null}
      {tall ? <TextWidget text=" " style={{ fontSize: timeSize, fontFamily: FONT_SEMI, color: p.text }} /> : null}
    </FlexWidget>
  );

  const [a, b, c, d] = SLEEP_STEPS;
  return (
    <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', justifyContent: 'center' }}>
        <FlexWidget style={{ width: 'match_parent', height: barH, backgroundColor: p.bg, borderRadius: Math.min(28, barH / 2), ...border(p.border) }} />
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
  settings: WidgetSettings;
  times: SleepTimes;
  dyn: DynamicColors | null;
}

export function widgetView(input: WidgetInput, dark: boolean) {
  const p = palette(input.settings.theme, input.settings.border, dark, input.dyn);
  const ic = iconColorOf(input.settings, input.name);
  const { width, height } = input;
  switch (input.name) {
    case 'Micro':
      return <SoloWidget kind="micro" width={width} height={height} p={p} ic={ic} />;
    case 'Lune':
      return <SoloWidget kind="lune" width={width} height={height} p={p} ic={ic} />;
    case 'MicroLune':
      return <DuoWidget width={width} height={height} p={p} ic={ic} />;
    case 'Sommeil':
      return <SleepWidget simple={false} width={width} height={height} p={p} ic={null} times={input.times} />;
    default:
      return <SleepWidget simple width={width} height={height} p={p} ic={ic} times={input.times} />;
  }
}

/** Les deux versions (mode clair / sombre du téléphone) : Android choisit la bonne. */
export function widgetRepresentation(input: WidgetInput): WidgetRepresentation {
  return { light: widgetView(input, false), dark: widgetView(input, true) };
}
