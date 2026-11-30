/**
 * Le « livre » des statistiques Rêves, Sommeil et Croisées (maquettes validées P8 à P11, canevas « calme ») : une
 * page calme à la fois, qui ne défile jamais.
 * - PC : un livre ouvert (pages en portrait), flèches de part et d'autre, rien en dessous. Couverture = « en bref »,
 *   puis trois doubles pages, puis le dos du livre.
 * - Téléphone : couverture, un module par page (« page 3 sur 10 »), dos du livre ; flèches en bas.
 * Quand le contenu d'une page est trop haut, il est réduit pour tenir entièrement (FitBox, calculs dans
 * src/stats/book.ts). Les modules sont les mêmes que d'habitude, habillés en mode « livre » (ChromeCtx).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { backLabel, BOOKS, fitScale, fitStep, newFitMemo, pcViews, phoneLabel, phonePages, type BookTab, type FitMemo } from '../../stats/book';
import type { PeriodKind } from '../../stats/periods';
import type { PressState } from '../components';
import { colors, fonts } from '../theme';
import { DayRingModule, DelayModule, DreamMoodNightModule, EnergyDreamModule, LucidityCrossModule, MoodFlowModule, NapRadarModule, RecallModule, WbtbModule, CrossKpis } from './CrossModules';
import { ColorsModule, DreamKpis, EmotionsModule, GenreModule, LucidityModule, MediaModule, MoodModule, NotedModule, PlacesPeopleModule, RhythmModule, StoriesModule, TagsModule, TypesModule, WeatherModule } from './DreamModules';
import { BOOK_CARD_PAD, ChromeCtx, type Chrome } from './kit';
import { DurationModule, FactorsModule, NapsModule, NightsModule, OnsetModule, PlacesModule, QualityModule, RegularityModule, SleepKpis, WakeEmotionsModule, WakeMoodModule } from './SleepModules';

type Mod = ComponentType<{ w: number }>;
const MODULES: Record<string, Mod> = {
  humeur: MoodModule,
  couleurs: ColorsModule,
  emotions: EmotionsModule,
  genre: GenreModule,
  lucidite: LucidityModule,
  types: TypesModule,
  lieux: PlacesPeopleModule,
  meteo: WeatherModule,
  notes: NotedModule,
  quand: RhythmModule,
  recits: StoriesModule,
  medias: MediaModule,
  etiquettes: TagsModule,
  s_duree: DurationModule,
  s_qualite: QualityModule,
  s_endorm: OnsetModule,
  s_regul: RegularityModule,
  s_humeur: WakeMoodModule,
  s_emotions: WakeEmotionsModule,
  s_facteurs: FactorsModule,
  s_lieux: PlacesModule,
  s_siestes: NapsModule,
  s_nuits: NightsModule,
  c_lunes: RecallModule,
  c_note: DelayModule,
  c_siestes: NapRadarModule,
  c_arbre: WbtbModule,
  c_lucid: LucidityCrossModule,
  c_flux: MoodFlowModule,
  c_energie: EnergyDreamModule,
  c_cretes: DreamMoodNightModule,
  c_jour: DayRingModule,
};
const KPIS: Record<BookTab, ComponentType> = { dreams: DreamKpis, sleep: SleepKpis, cross: CrossKpis };

const MIN_SCALE = 0.46;
const GOLD = '#e2b866';
const FAINT = '#8f86ad';

// =============================================================================================
// Faire tenir le contenu dans la page
// =============================================================================================

/**
 * Boîte de taille fixe (la page) : son contenu est mis en page à une largeur L ≥ width, mesuré, puis réduit pour
 * tenir (pas en dessous de MIN_SCALE ; dans ce cas extrême seulement, la page défile). `fill` : le contenu fait
 * au moins la hauteur de la page (couvertures : contenu centré, phrase en bas).
 */
function FitBox(props: { width: number; height: number; fill?: boolean; children: (w: number) => ReactNode; testID?: string }) {
  const { width: W, height: Hp } = props;
  const [L, setL] = useState(W);
  const [H, setH] = useState(0);
  const memo = useRef<FitMemo>(newFitMemo());
  const onLayout = (e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    setH(h);
    const next = fitStep(memo.current, W, Hp, L, h, MIN_SCALE);
    if (next !== null && next !== L) setL(next);
  };
  const s = H ? Math.max(MIN_SCALE, fitScale(W, Hp, L, H)) : 1;
  // Toujours le même arbre (sinon les modules seraient recréés et perdraient leurs réglages) : le défilement
  // n'est permis que dans le cas extrême où même réduit de moitié, le contenu ne tient pas.
  const scroll = H * s > Hp + 1;
  return (
    <ScrollView style={{ width: W, height: Hp }} scrollEnabled={scroll} showsVerticalScrollIndicator={scroll} testID={scroll ? 'fitbox-scroll' : 'fitbox'}>
      <View style={{ width: W, height: Math.max(Hp, H * s) }}>
        <View
          onLayout={onLayout}
          style={{ position: 'absolute', top: 0, left: Math.max(0, (W - L * s) / 2), width: L, minHeight: props.fill ? Hp : undefined, transformOrigin: 'left top', transform: [{ scale: s }], opacity: H ? 1 : 0 }}
          testID={props.testID}
        >
          {props.children(L)}
        </View>
      </View>
    </ScrollView>
  );
}

/** Zone qui prend toute la place libre et donne sa taille à une FitBox. */
function Fit(props: { fill?: boolean; children: (w: number) => ReactNode; fitKey: string; testID?: string }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View style={{ flex: 1, minHeight: 0, alignSelf: 'stretch' }} onLayout={(e) => setSize({ w: Math.floor(e.nativeEvent.layout.width), h: Math.floor(e.nativeEvent.layout.height) })}>
      {size && size.w > 0 && size.h > 0 && (
        <FitBox key={`${props.fitKey}|${size.w}x${size.h}`} width={size.w} height={size.h} fill={props.fill} testID={props.testID}>
          {props.children}
        </FitBox>
      )}
    </View>
  );
}

// =============================================================================================
// Papier, reliure, flèches
// =============================================================================================

type Stops = [number, string][];
/** Fond dégradé (react-native-svg : marche aussi sur Android). */
function Paper(props: { linear?: { x1: number; y1: number; x2: number; y2: number }; radial?: { cx: number; cy: number; r: number }; stops: Stops }) {
  const id = 'bk' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const stops = props.stops.map(([o, c]) => <Stop key={o} offset={o} stopColor={c} />);
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        {props.radial ? (
          <RadialGradient id={id} cx={props.radial.cx} cy={props.radial.cy} r={props.radial.r} fx={props.radial.cx} fy={props.radial.cy}>
            {stops}
          </RadialGradient>
        ) : (
          <LinearGradient id={id} x1={props.linear?.x1 ?? 0} y1={props.linear?.y1 ?? 0} x2={props.linear?.x2 ?? 1} y2={props.linear?.y2 ?? 0}>
            {stops}
          </LinearGradient>
        )}
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function Arrow(props: { dir: 'prev' | 'next'; on: boolean; onPress: () => void; size: number }) {
  return (
    <Pressable
      onPress={props.on ? props.onPress : undefined}
      disabled={!props.on}
      accessibilityRole="button"
      accessibilityLabel={props.dir === 'prev' ? 'Page précédente' : 'Page suivante'}
      accessibilityState={{ disabled: !props.on }}
      testID={`book-${props.dir}`}
      style={({ hovered }: PressState) => [
        { width: props.size, height: props.size, borderRadius: props.size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: props.on ? '#5a4a7a' : 'transparent', backgroundColor: props.on ? (hovered ? colors.surfaceHover : 'rgba(255,255,255,0.03)') : 'transparent' },
      ]}
    >
      {props.on && <Ionicons name={props.dir === 'prev' ? 'chevron-back' : 'chevron-forward'} size={props.size * 0.42} color={colors.accent} />}
    </Pressable>
  );
}

/** Petit trait doré avec une étoile au milieu. */
function Divider(props: { width: string; small?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, width: props.width as ViewStyle['width'], alignSelf: 'center' }} aria-hidden>
      <View style={{ flex: 1, height: 1, overflow: 'hidden' }}>
        <Paper stops={[[0, 'rgba(226,184,102,0)'], [1, GOLD]]} />
      </View>
      <Text style={{ color: GOLD, fontSize: props.small ? 12 : 14 }}>✦</Text>
      <View style={{ flex: 1, height: 1, overflow: 'hidden' }}>
        <Paper stops={[[0, GOLD], [1, 'rgba(226,184,102,0)']]} />
      </View>
    </View>
  );
}

/** Cadre doré (double filet) des couvertures. */
function GoldFrame(props: { children: ReactNode; style?: ViewStyle; inset: number }) {
  return (
    <View style={[styles.frame, props.style]}>
      <View pointerEvents="none" style={[styles.frameInner, { top: props.inset, left: props.inset, right: props.inset, bottom: props.inset }]} />
      {props.children}
    </View>
  );
}

// =============================================================================================
// Contenu des pages
// =============================================================================================

const BOOK: Chrome = { book: true, phone: false };

function Modules(props: { ids: string[]; w: number; phone: boolean }) {
  return (
    <ChromeCtx.Provider value={props.phone ? { book: true, phone: true } : BOOK}>
      <View style={{ gap: 14 }}>
        {props.ids.map((id) => {
          const M = MODULES[id];
          return M ? <M key={id} w={props.w - 2 * BOOK_CARD_PAD} /> : null;
        })}
      </View>
    </ChromeCtx.Provider>
  );
}

function CoverContent(props: { tab: BookTab; period: string; phone: boolean }) {
  const K = KPIS[props.tab];
  const p = props.phone;
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: p ? 10 : 16, paddingVertical: 4 }} testID="book-cover">
      <Text style={[styles.caps, { color: GOLD, letterSpacing: p ? 4 : 5, fontSize: p ? 10.5 : 12 }]}>GRIMOIRE</Text>
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: p ? 32 : props.tab === 'cross' ? 44 : 50, lineHeight: (p ? 32 : props.tab === 'cross' ? 44 : 50) * 1.12, textAlign: 'center' }}>{BOOKS[props.tab].title}</Text>
      <Text style={{ color: '#d8cbe8', fontFamily: fonts.bodyItalic, fontSize: p ? 15 : 20 }}>{props.period}</Text>
      <Divider width="60%" small={p} />
      <View style={{ alignSelf: 'stretch', marginTop: p ? 4 : 6 }}>
        <ChromeCtx.Provider value={{ book: true, phone: p }}>
          <K />
        </ChromeCtx.Provider>
      </View>
    </View>
  );
}

function BackContent(props: { tab: BookTab; label: string; w: number; phone: boolean }) {
  const M = MODULES[BOOKS[props.tab].back.module];
  return (
    <View style={{ flexGrow: 1, alignItems: 'stretch', gap: props.phone ? 10 : 12 }} testID="book-back">
      <Text style={[styles.caps, { color: GOLD, letterSpacing: props.phone ? 4 : 5, fontSize: props.phone ? 10.5 : 12, textAlign: 'center' }]}>{props.label}</Text>
      <View style={{ flexGrow: 1 }}>
        <ChromeCtx.Provider value={{ book: true, phone: props.phone, centered: true, bare: true, noForm: props.tab === 'sleep' }}>
          <M w={props.w} />
        </ChromeCtx.Provider>
      </View>
      <Divider width="50%" small={props.phone} />
    </View>
  );
}

// =============================================================================================
// Le livre
// =============================================================================================

export function StatsBook(props: { tab: BookTab; kind: PeriodKind; phone: boolean; period: string; bottomInset: number }) {
  const resetKey = `${props.tab}|${props.kind}`;
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [pos, setPos] = useState({ key: resetKey, i: 0 });
  // Changer d'onglet ou de genre de période : retour à la couverture (un autre livre). Les flèches ‹ › de la
  // période gardent la page (pour comparer un mois au suivant sur la même page).
  const i0 = pos.key === resetKey ? pos.i : 0;
  const def = BOOKS[props.tab];
  const views = props.phone ? phonePages(def) : pcViews(def);
  const i = Math.min(i0, views.length - 1);
  const go = (d: number) => setPos({ key: resetKey, i: Math.max(0, Math.min(views.length - 1, i + d)) });
  const label = backLabel(props.tab, props.kind);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} testID="stats-book">
      {box && (props.phone ? renderPhone(box) : renderPc(box))}
    </View>
  );

  function renderPc(b: { w: number; h: number }) {
    const ARROW = 52;
    const GAP = 14;
    const availH = b.h - 16 - 22;
    const availW = Math.min(b.w - 48, 1280) - 2 * (ARROW + GAP);
    const bookH = Math.max(320, Math.floor(Math.min(860, availH, availW / 1.44)));
    // Marges des pages : celles de la maquette (28 px) sur un grand livre, plus fines sur un petit.
    const pad = Math.round(Math.max(14, Math.min(28, bookH * 0.036)));
    const v = views[i] as ReturnType<typeof pcViews>[number];
    const viewKey = `${props.tab}|${i}`;
    let book: ReactNode;
    if (v.kind === 'cover')
      book = (
        <View style={[styles.shadow, { width: Math.round(bookH * 0.72), height: bookH, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 18 }]}>
          <View style={[styles.clip, { borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 18 }]}>
            <View style={{ width: 22 }}>
              <Paper stops={[[0, '#0d0a1f'], [0.7, '#251f4a'], [1, '#1a1538']]} />
            </View>
            <View style={{ flex: 1, padding: 16 }}>
              <Paper radial={{ cx: 0.5, cy: 0, r: 1.05 }} stops={[[0, '#2a2356'], [0.7, '#1a1636'], [1, '#1a1636']]} />
              <GoldFrame inset={7} style={{ paddingVertical: 22, paddingHorizontal: 26 }}>
                <Fit fill fitKey={viewKey}>
                  {() => <CoverContent tab={props.tab} period={props.period} phone={false} />}
                </Fit>
              </GoldFrame>
            </View>
          </View>
        </View>
      );
    else if (v.kind === 'back')
      book = (
        <View style={[styles.shadow, { width: Math.round(bookH * 0.72), height: bookH, borderTopLeftRadius: 18, borderBottomLeftRadius: 18, borderTopRightRadius: 6, borderBottomRightRadius: 6 }]}>
          <View style={[styles.clip, { borderTopLeftRadius: 18, borderBottomLeftRadius: 18, borderTopRightRadius: 6, borderBottomRightRadius: 6 }]}>
            <View style={{ flex: 1, padding: 16 }}>
              <Paper radial={{ cx: 0.5, cy: 1, r: 1.05 }} stops={[[0, '#2a2356'], [0.7, '#1a1636'], [1, '#1a1636']]} />
              <GoldFrame inset={7} style={{ paddingTop: 26, paddingBottom: 20, paddingHorizontal: 26 }}>
                <Fit fill fitKey={viewKey}>
                  {(w) => <BackContent tab={props.tab} label={label} w={w} phone={false} />}
                </Fit>
              </GoldFrame>
            </View>
            <View style={{ width: 22 }}>
              <Paper stops={[[0, '#1a1538'], [0.3, '#251f4a'], [1, '#0d0a1f']]} />
            </View>
          </View>
        </View>
      );
    else
      book = (
        <View style={[styles.shadow, { width: Math.round(bookH * 1.44), height: bookH, borderRadius: 14 }]}>
          <View style={[styles.clip, { borderRadius: 14 }]}>
            <PcPage side="left" head={v.chapter} no={v.leftNo} fitKey={`${viewKey}|l`} ids={v.left} pad={pad} />
            <View style={{ width: 2, backgroundColor: '#0a0818' }} />
            <PcPage side="right" head={props.period.toUpperCase()} no={v.rightNo} fitKey={`${viewKey}|r`} ids={v.right} pad={pad} />
          </View>
        </View>
      );
    return (
      <View style={{ flex: 1, paddingTop: 16, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: GAP }}>
        <View style={{ height: bookH, justifyContent: 'center' }}>
          <Arrow dir="prev" on={i > 0} onPress={() => go(-1)} size={ARROW} />
        </View>
        {book}
        <View style={{ height: bookH, justifyContent: 'center' }}>
          <Arrow dir="next" on={i < views.length - 1} onPress={() => go(1)} size={ARROW} />
        </View>
      </View>
    );
  }

  function renderPhone(b: { w: number; h: number }) {
    const v = views[i] as ReturnType<typeof phonePages>[number];
    const viewKey = `${props.tab}|${i}`;
    const cover = v.kind === 'cover';
    const back = v.kind === 'back';
    const r = cover ? [4, 16, 16, 4] : back ? [16, 4, 4, 16] : [6, 14, 14, 6];
    const radius = { borderTopLeftRadius: r[0], borderTopRightRadius: r[1], borderBottomRightRadius: r[2], borderBottomLeftRadius: r[3] };
    return (
      <View style={{ width: b.w, height: b.h, paddingBottom: props.bottomInset }}>
        <View style={{ flex: 1, paddingTop: 4, paddingRight: 14, paddingBottom: 6, paddingLeft: 12 }}>
          {v.kind === 'page' && (
            // Tranche des pages suivantes, à droite.
            <View pointerEvents="none" style={{ position: 'absolute', top: 10, bottom: 12, right: 8, width: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
              {[0, 1, 2].map((k) => (
                <View key={k} style={{ width: 1.5, backgroundColor: '#2a2550', borderRadius: 1 }} />
              ))}
            </View>
          )}
          <View style={[styles.shadow, radius, { flex: 1 }]}>
            <View style={[styles.clip, radius, { flexDirection: 'column' }, cover && { borderLeftWidth: 10, borderLeftColor: '#1a1538' }, back && { borderRightWidth: 10, borderRightColor: '#1a1538' }]}>
              {cover || back ? (
                <Paper radial={{ cx: 0.5, cy: cover ? 0 : 1, r: 1.05 }} stops={[[0, '#2a2356'], [0.7, '#1a1636'], [1, '#1a1636']]} />
              ) : (
                <Paper stops={[[0, '#141128'], [0.12, '#1e1a3c'], [1, '#1b1736']]} />
              )}
              {v.kind === 'page' ? (
                <View style={{ flex: 1, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: 8 }}>
                    <Text style={[styles.caps, { fontSize: 10.5, letterSpacing: 2 }]}>{v.chapter}</Text>
                    <Text style={[styles.caps, { fontSize: 10.5, letterSpacing: 2 }]}>{v.no}</Text>
                  </View>
                  <Fit fitKey={viewKey} testID="book-page-content">
                    {(w) => <Modules ids={v.modules} w={w} phone />}
                  </Fit>
                </View>
              ) : (
                <View style={{ flex: 1, padding: 10 }}>
                  <GoldFrame inset={5} style={{ paddingVertical: cover ? 14 : 18, paddingHorizontal: 12, paddingBottom: 14 }}>
                    <Fit fill fitKey={viewKey}>
                      {(w) => (cover ? <CoverContent tab={props.tab} period={props.period} phone /> : <BackContent tab={props.tab} label={label} w={w} phone />)}
                    </Fit>
                  </GoldFrame>
                </View>
              )}
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: 2, paddingBottom: 8 }}>
          <Arrow dir="prev" on={i > 0} onPress={() => go(-1)} size={40} />
          <Text style={{ minWidth: 110, textAlign: 'center', color: colors.muted, fontFamily: fonts.body, fontSize: 14 }} testID="book-where">
            {phoneLabel(v)}
          </Text>
          <Arrow dir="next" on={i < views.length - 1} onPress={() => go(1)} size={40} />
        </View>
      </View>
    );
  }
}

/** Une page du livre ouvert (PC) : en-tête (chapitre ou période), modules réduits pour tenir, numéro de page. */
function PcPage(props: { side: 'left' | 'right'; head: string; no: number; fitKey: string; ids: string[]; pad: number }) {
  const left = props.side === 'left';
  return (
    <View style={{ flex: 1, minWidth: 0, paddingTop: Math.round(props.pad * 0.7), paddingHorizontal: props.pad, paddingBottom: 12, gap: 10 }} testID={`book-page-${props.side}`}>
      <Paper stops={left ? [[0, '#1b1736'], [0.82, '#1e1a3c'], [1, '#141128']] : [[0, '#141128'], [0.18, '#1e1a3c'], [1, '#1b1736']]} />
      <Text style={[styles.caps, { textAlign: left ? 'left' : 'right' }]} numberOfLines={1}>
        {props.head}
      </Text>
      <Fit fitKey={props.fitKey} testID={`book-content-${props.side}`}>
        {(w) => <Modules ids={props.ids} w={w} phone={false} />}
      </Fit>
      <Text style={{ color: FAINT, fontFamily: fonts.display, fontSize: 15, textAlign: left ? 'left' : 'right' }}>{props.no}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caps: { color: FAINT, fontFamily: fonts.body, fontSize: 12, letterSpacing: 3 },
  shadow: { backgroundColor: '#1a1636', shadowColor: '#03020a', shadowOpacity: 0.7, shadowRadius: 30, shadowOffset: { width: 0, height: 24 }, elevation: 16 },
  clip: { flex: 1, flexDirection: 'row', overflow: 'hidden' },
  frame: { flex: 1, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(226,184,102,0.55)' },
  frameInner: { position: 'absolute', borderRadius: 6, borderWidth: 1, borderColor: 'rgba(226,184,102,0.25)' },
});
