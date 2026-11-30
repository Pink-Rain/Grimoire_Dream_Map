/**
 * La page d'un lieu « façon Google Maps » (maquette validée par la personne : P16-LieuMaps, « Un lieu façon carte »).
 * Un seul composant, à deux endroits :
 * - la carte (MapScreen) : panneau flottant à gauche sur PC, volet du bas à 3 hauteurs au téléphone (`layout: 'sheet'`) ;
 * - les statistiques › Lieux › un lieu : la même page sans la carte, en une colonne centrée.
 * De haut en bas : l'image (la tache d'aquarelle de ses rêves + son dessin), le nom, la note d'humeur (« 4,3 ●●●●○ »),
 * sa nature, les onglets Aperçu · Rêves · Ressenti · Autour (collés en haut au défilement), les boutons ronds, puis
 * l'onglet choisi. Calculs : src/stats/placeStats.ts (fiche d'un lieu) et src/stats/placePanel.ts.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderHandlers } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { appStore, useStoreVersion } from '../../data/appStore';
import { localDateString } from '../../data/records';
import { placeSizeLabel, type Person, type Place, type PlaceRole, type PlaceTerrain } from '../../data/types';
import { getIcon, personIconXml } from '../../map/icons';
import { effectiveParentId, placeAncestry } from '../../map/cluster';
import { linkNights } from '../../stats/crossStats';
import { LUCIDITY_SHORT, MOOD_COLORS, MOOD_LEVEL_IMAGES, prepareDreams } from '../../stats/dreamStats';
import { MONTHS_SHORT, periodRange, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import { climateRows, excerpt, moodCounts, moodRating, sortDreams, visitsBreakdown, whenBuckets, type DreamSort } from '../../stats/placePanel';
import {
  DAY,
  distBearing,
  dreamsAt,
  homeOf,
  kindOfPlace,
  neighboursOf,
  peopleAt,
  placeStats,
  prepPlaceDreams,
  prepPlaces,
  recipeOf,
  sheetKpis,
  sheetWords,
  type MeasKey,
  type PDream,
  type PPlace,
  type PStat,
  type WordKind,
} from '../../stats/placeStats';
import { prepareSleeps } from '../../stats/sleepStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { type PressState } from '../components';
import { DetailSheet } from '../DetailSheet';
import { PlaceIcon } from '../IconPicker';
import { CLARITY_LEVELS, colors, fonts, MOOD_GRID, SLEEP_QUALITY, WAKE_ENERGY } from '../theme';
import { PlaceSettings, REL, ROLE_IMG, setRole, TERR_L, townOf } from './PlaceSettings';

// Couleurs de la maquette, prises dans la palette de l'app.
const PANEL = '#15122b';
const LINE = '#2c2752';
const TRACK = '#2a2550';
const BAR = '#5b4fa0';
const HERO = '#221c45';
const GOLD = '#e8c48f';
const GREEN = '#7fc7a8';
const ROSE = '#e39aa8';
const DIM = '#5a4a7a';
const KIND_C = { real: '#e8a96c', imag: '#ab9ae8', veh: '#7fc7a8' } as const;
const WORD_C: Record<WordKind, string> = { emo: '#b9a8f0', tags: '#e3b06a', genre: '#6fc2a8' };

const KIND_L = { real: 'Lieu réel', imag: 'Lieu imaginaire', veh: 'Véhicule' };
const ROLE_LIFE: Record<PlaceRole, string> = { home: 'chez toi', old: 'ancien chez toi', regular: 'un lieu régulier', passage: 'de passage' };
const ROLE_SHORT: Partial<Record<PlaceRole, string>> = { home: 'Chez toi', old: 'Ancien chez toi', regular: 'Lieu régulier' };
const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
const dirOf = (b: number) => DIRS[Math.round(b / 45) % 8];
const kmTxt = (km: number) => (km < 1 ? 'moins d’1 km' : `${Math.round(km).toLocaleString('fr-FR')} km`);
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const fmt1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
const level = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
const dstr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const span = (j: number) => (j < 45 ? plural(j, 'jour', 'jours') : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
const ago = (t: number, today: string) => {
  const j = Math.round((Date.parse(today + 'T00:00:00Z') - t) / DAY);
  return j <= 0 ? 'aujourd’hui' : j === 1 ? 'hier' : `il y a ${span(j)}`;
};
/** « La plage » → « de la plage », « Orléans » → « d’Orléans ». */
const deName = (name: string) =>
  /^la /i.test(name) ? `de la ${name.slice(3)}` : /^le /i.test(name) ? `du ${name.slice(3)}` : /^les /i.test(name) ? `des ${name.slice(4)}` : /^l['’]/i.test(name) ? `de l’${name.slice(2)}` : /^[aeiouyàâéèêëîïôöûüh]/i.test(name) ? `d’${name}` : `de ${name}`;
const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};

/** Les mots d'une mesure de « Son climat » (les mêmes que dans les formulaires). */
const MEAS_L: Record<MeasKey, { lab: string; word: (v: number) => string }> = {
  mood: { lab: 'Humeur du rêve', word: (v) => MOOD_GRID.find((g) => g.level === level(v))?.label ?? '' },
  lucid: { lab: 'Lucidité', word: (v) => LUCIDITY_SHORT[level(v)].toLowerCase() },
  clarity: { lab: 'Clarté', word: (v) => CLARITY_LEVELS[Math.max(0, Math.min(4, Math.round(v) - 1))].label.toLowerCase() },
  wakeMood: { lab: 'Humeur au réveil', word: (v) => MOOD_GRID.find((g) => g.level === level(v))?.label ?? '' },
  energy: { lab: 'Énergie au réveil', word: (v) => WAKE_ENERGY[Math.max(0, Math.min(4, Math.round(v) - 1))].label },
  quality: { lab: 'Qualité de la nuit', word: (v) => SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(v) - 1))].label.toLowerCase() },
};

// =============================================================================================
// Les données
// =============================================================================================

export interface PlacePeriod {
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
}

interface PanelData {
  raw: Place;
  e: PPlace;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  /** Rêves de la période ; d'ici sur la période ; d'ici depuis toujours ; de la période d'avant. */
  cur: PDream[];
  here: PDream[];
  allHere: PDream[];
  prevDreams: PDream[] | null;
  st: PStat[];
  places: Map<string, PPlace>;
  rawById: Map<string, Place>;
  people: Map<string, Person>;
  home: PPlace | null;
}

/** Tout ce qu'il faut pour la page d'un lieu (sans période : « Tout », comme sur la carte). */
function usePlaceData(placeId: string, period?: PlacePeriod, homeId?: string | null): PanelData | null {
  const version = useStoreVersion();
  return useMemo(() => {
    const rawPlaces = appStore.list('places');
    const raw = rawPlaces.find((p) => p.id === placeId && !p.deleted);
    if (!raw) return null;
    const dreams = prepareDreams(appStore.list('dreams'));
    const all = prepPlaceDreams(dreams, linkNights(prepareSleeps(appStore.list('sleeps')), dreams));
    const today = period?.today ?? localDateString();
    const kind = period?.kind ?? 'all';
    const range = period?.range ?? periodRange('all', today, dreams[0]?.date ?? today, today);
    const prev = period?.prev ?? null;
    const { home } = homeOf(rawPlaces, prepPlaces(rawPlaces, all), homeId);
    const places = prepPlaces(rawPlaces, all, home?.id);
    const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
    const cur = all.filter(inR(range));
    return {
      raw,
      e: places.get(raw.id)!,
      kind,
      range,
      prev,
      today,
      cur,
      here: dreamsAt(cur, raw.id),
      allHere: dreamsAt(all, raw.id),
      prevDreams: prev ? all.filter(inR(prev)) : null,
      st: placeStats(cur, places),
      places,
      rawById: new Map(rawPlaces.map((p) => [p.id, p])),
      people: new Map(appStore.list('people').filter((p) => !p.deleted).map((p) => [p.id, p])),
      home: home ? (places.get(home.id) ?? null) : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, placeId, period?.kind, period?.range.start, period?.range.end, period?.prev?.start, period?.today, homeId]);
}

/** Couleurs de la tache : la couleur fixée, sinon celles de ses rêves (les plus récents d'abord, 4 au plus), comme la carte. */
function stainOf(d: PanelData): string[] {
  if (d.raw.stainColor) return [d.raw.stainColor];
  const out: string[] = [];
  for (const x of [...d.allHere].sort((a, b) => b.t - a.t)) for (const c of x.colors) if (!out.includes(c) && out.length < 4) out.push(c);
  return out;
}

// =============================================================================================
// Le volet du bas (téléphone) : la tête du panneau sert de poignée
// =============================================================================================

/** Donné par le volet du bas (MapScreen) : la poignée et la tête du panneau le font glisser. */
export const SheetDrag = createContext<{ handle: GestureResponderHandlers; head: GestureResponderHandlers; onHeadHeight: (h: number) => void } | null>(null);

// =============================================================================================
// Le panneau
// =============================================================================================

type Tab = 'overview' | 'dreams' | 'feel' | 'around';
const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Aperçu' },
  { value: 'dreams', label: 'Rêves' },
  { value: 'feel', label: 'Ressenti' },
  { value: 'around', label: 'Autour' },
];

export interface PlacePanelProps {
  placeId: string;
  /** 'map' : boutons de la carte (« Sur la carte… », fermer) ; 'stats' : « Sur la carte » mène à la carte. */
  context: 'map' | 'stats';
  /** 'column' : tout défile (PC, statistiques) ; 'sheet' : volet du bas du téléphone (la tête reste en haut). */
  layout: 'column' | 'sheet';
  phone: boolean;
  period?: PlacePeriod;
  homeId?: string | null;
  heroHeight?: number;
  onClose?: () => void;
  /** « ‹ Tous les lieux » (statistiques). */
  onBack?: () => void;
  onOpenDream: (id: string) => void;
  onOpenPlace?: (id: string) => void;
  onOpenPerson?: (id: string) => void;
  onShowOnMap?: (id: string) => void;
  onDreamHere?: (id: string) => void;
  /** Carte : les outils de la carte (glisser, devant, trajet…), derrière « Sur la carte… ». */
  tools?: { open: boolean; onToggle: () => void; content: ReactNode };
  testID?: string;
}

export function PlacePanel(props: PlacePanelProps) {
  const d = usePlaceData(props.placeId, props.period, props.homeId);
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);
  const scroll = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  const tabsY = useRef(0);
  const scrollY = useRef(0);
  const drag = useContext(SheetDrag);
  if (!d) return null;
  const sheet = props.layout === 'sheet';

  const pick = (t: Tab, jump = false) => {
    setTab(t);
    if (jump && scrollY.current > tabsY.current) scroll.current?.scrollTo({ y: tabsY.current, animated: false });
  };

  const hero = <Hero d={d} height={props.heroHeight ?? (sheet ? 150 : 190)} onBack={props.onBack} onClose={sheet ? undefined : props.onClose} id={`${props.context}-${props.placeId}`} />;
  const name = <NameBlock d={d} onClose={sheet ? props.onClose : undefined} />;
  const tabs = (
    <View
      style={styles.tabs}
      role="tablist"
      onLayout={(e) => {
        tabsY.current = e.nativeEvent.layout.y;
      }}
    >
      {TABS.map((t) => (
        <Pressable
          key={t.value}
          onPress={() => pick(t.value)}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === t.value }}
          testID={`place-tab-${t.value}`}
          style={({ hovered }: PressState) => [styles.tab, tab === t.value && styles.tabOn, hovered && tab !== t.value && { backgroundColor: colors.surfaceHover }]}
        >
          <Text style={[styles.tabText, tab === t.value && styles.tabTextOn]}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
  const actions = <Actions d={d} {...props} onEdit={() => setEditing(true)} />;
  const tools = props.tools?.open ? <View style={styles.tools}>{props.tools.content}</View> : null;
  const body =
    tab === 'overview' ? (
      <Overview d={d} {...props} goDreams={() => pick('dreams', true)} />
    ) : tab === 'dreams' ? (
      <DreamsTab d={d} {...props} />
    ) : tab === 'feel' ? (
      <FeelTab d={d} />
    ) : (
      <AroundTab d={d} {...props} />
    );
  const settings = (
    <DetailSheet visible={editing} title="Modifier le lieu" phone={props.phone} onClose={() => setEditing(false)} testID="place-settings">
      <PlaceSettings place={d.raw} phone={props.phone} withName />
    </DetailSheet>
  );
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  };

  if (sheet)
    return (
      <View style={styles.fill} testID={props.testID ?? 'place-panel'}>
        <View {...drag?.head} onLayout={(e) => drag?.onHeadHeight(e.nativeEvent.layout.height)}>
          {name}
          {actions}
          {tools}
        </View>
        <ScrollView ref={scroll as never} style={styles.fill} stickyHeaderIndices={[1]} onScroll={onScroll} scrollEventThrottle={64} testID="place-panel-scroll">
          {hero}
          {tabs}
          <View style={{ paddingBottom: 30 }}>{body}</View>
        </ScrollView>
        {settings}
      </View>
    );
  return (
    <View style={styles.fill} testID={props.testID ?? 'place-panel'}>
      <ScrollView ref={scroll as never} style={styles.fill} stickyHeaderIndices={[2]} onScroll={onScroll} scrollEventThrottle={64} testID="place-panel-scroll">
        {hero}
        {name}
        {tabs}
        <View>
          {actions}
          {tools}
        </View>
        <View style={{ paddingBottom: 30 }}>{body}</View>
      </ScrollView>
      {settings}
    </View>
  );
}

// =============================================================================================
// Tête : image, nom, note, boutons
// =============================================================================================

const SPOTS: [number, number, number][] = [
  [0.3, 0.45, 0.42],
  [0.62, 0.55, 0.4],
  [0.8, 0.3, 0.35],
  [0.48, 0.85, 0.35],
];

function Hero(props: { d: PanelData; height: number; onBack?: () => void; onClose?: () => void; id: string }) {
  const { d } = props;
  const cols = stainOf(d);
  const colored = d.allHere.filter((x) => x.colors.length).length;
  const gid = `hero-${props.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  const W = 420;
  const H = props.height;
  const k = kindOfPlace(d.raw);
  return (
    <View style={{ height: H, backgroundColor: HERO, overflow: 'hidden' }} testID="place-hero">
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={`${gid}-n`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#2a2352" />
            <Stop offset="1" stopColor="#171332" />
          </LinearGradient>
          <RadialGradient id={`${gid}-glow`} cx="50%" cy="40%" r="50%">
            <Stop offset="0" stopColor={cols.length ? '#ffffff' : KIND_C[k]} stopOpacity={cols.length ? 0 : 0.1} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
          {cols.map((c, i) => (
            <RadialGradient key={i} id={`${gid}-${i}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={c} stopOpacity={0.88} />
              <Stop offset="0.5" stopColor={c} stopOpacity={0.45} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill={cols.length ? HERO : `url(#${gid}-n)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${gid}-glow)`} />
        {(cols.length === 1 ? [cols[0], cols[0], cols[0]] : cols).map((_, i) => {
          const [x, y, r] = SPOTS[i % 4];
          const c = cols.length === 1 ? 0 : i;
          const rr = r * W * (cols.length === 1 ? 1 - i * 0.18 : 1);
          return <Ellipse key={i} cx={x * W} cy={y * H} rx={rr} ry={rr * 0.8} fill={`url(#${gid}-${c})`} />;
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <PlaceIcon name={d.raw.icon} size={Math.round(H * 0.52)} color="#f3e2b8" />
      </View>
      {!!props.onBack && (
        <Pressable onPress={props.onBack} accessibilityRole="button" accessibilityLabel="Tous les lieux" testID="place-panel-back" style={({ hovered }: PressState) => [styles.heroBtn, { left: 12, top: 12 }, hovered && { backgroundColor: 'rgba(35,31,68,0.95)' }]}>
          <Ionicons name="chevron-back" size={15} color={colors.text} />
          <Text style={styles.heroBtnText}>Tous les lieux</Text>
        </Pressable>
      )}
      {!!props.onClose && (
        <Pressable onPress={props.onClose} accessibilityRole="button" accessibilityLabel="Fermer la fiche" {...({ title: 'Fermer' } as object)} testID="place-panel-close" style={({ hovered }: PressState) => [styles.heroRound, { right: 12, top: 12 }, hovered && { backgroundColor: 'rgba(35,31,68,0.95)' }]}>
          <Ionicons name="close" size={20} color={colors.text} />
        </Pressable>
      )}
      {colored > 0 && (
        <View style={styles.heroChip} pointerEvents="none">
          <Ionicons name="color-palette-outline" size={13} color="#d8cbe8" />
          <Text style={styles.heroChipText}>{plural(colored, 'rêve en couleurs', 'rêves en couleurs')}</Text>
        </View>
      )}
    </View>
  );
}

/** Cinq ronds (comme les étoiles d'une note) : pleins, à moitié ou vides, couleur de l'humeur moyenne. */
function MoodDots(props: { avg: number; size?: number }) {
  const s = props.size ?? 13;
  const c = MOOD_COLORS[level(props.avg)];
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${fmt1(props.avg)} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = props.avg >= i - 0.25 ? 1 : props.avg >= i - 0.75 ? 0.5 : 0;
        return (
          <View key={i} style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: DIM, overflow: 'hidden' }}>
            {fill > 0 && <View style={{ width: s * fill, height: s, backgroundColor: c }} />}
          </View>
        );
      })}
    </View>
  );
}

function NameBlock(props: { d: PanelData; onClose?: () => void }) {
  const { d } = props;
  const drag = useContext(SheetDrag);
  const r = moodRating(d.here);
  const k = kindOfPlace(d.raw);
  const role: PlaceRole = d.raw.role ?? 'passage';
  const cat = [KIND_L[k], getIcon(d.raw.icon)?.label, k === 'real' ? ROLE_SHORT[role] : undefined].filter(Boolean).join(' · ');
  return (
    <View style={[styles.nameBlock, !!drag && { paddingTop: 4 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <Text style={styles.name} testID="place-panel-name">
          {d.raw.name}
        </Text>
        {!!props.onClose && (
          <Pressable onPress={props.onClose} accessibilityRole="button" accessibilityLabel="Fermer la fiche" testID="place-panel-close" hitSlop={6} style={styles.closeRound}>
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
        )}
      </View>
      {d.here.length ? (
        <View style={styles.ratingRow} testID="place-rating">
          {r.avg !== null && <Text style={[styles.ratingTxt, { fontFamily: fonts.bodySemi, color: colors.text }]}>{fmt1(r.avg)}</Text>}
          {r.avg !== null && <MoodDots avg={r.avg} />}
          <Text style={styles.ratingTxt}>{r.avg !== null ? `(${plural(d.here.length, 'rêve', 'rêves')})` : plural(d.here.length, 'rêve', 'rêves')}</Text>
        </View>
      ) : (
        <Text style={styles.ratingTxt}>{d.allHere.length ? 'Pas rêvé sur cette période' : 'Dans aucun rêve pour l’instant'}</Text>
      )}
      <Text style={styles.category}>{cat}</Text>
    </View>
  );
}

function Round(props: { label: string; image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; on?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ selected: !!props.on }} testID={props.testID} style={styles.action}>
      {({ hovered, pressed }: PressState) => (
        <>
          <View style={[styles.ring, props.on && styles.ringOn, (hovered || pressed) && !props.on && { backgroundColor: colors.surfaceHover }]}>
            {props.image ? <AppIcon name={props.image} size={26} /> : <Ionicons name={props.icon ?? 'ellipse'} size={20} color={colors.accent} />}
          </View>
          <Text style={[styles.actionTxt, props.on && { fontFamily: fonts.bodySemi }]} numberOfLines={2}>
            {props.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Actions(props: PlacePanelProps & { d: PanelData; onEdit: () => void }) {
  const { d } = props;
  const k = kindOfPlace(d.raw);
  const isHome = k === 'real' && d.raw.role === 'home';
  return (
    <View style={styles.actions}>
      {props.context === 'map'
        ? !!props.tools && <Round label="Sur la carte…" icon="construct-outline" on={props.tools.open} onPress={props.tools.onToggle} testID="place-tools" />
        : !!props.onShowOnMap && <Round label="Sur la carte" image="voir-lieu-carte" on onPress={() => props.onShowOnMap!(d.raw.id)} testID="place-show-map" />}
      {!!props.onDreamHere && <Round label="Rêver ici" image="nouveau-reve-b" onPress={() => props.onDreamHere!(d.raw.id)} testID="place-dream-here" />}
      {k === 'real' && <Round label="Chez toi" image="chez-moi" on={isHome} onPress={() => !isHome && setRole(d.raw.id, 'home')} testID="place-home" />}
      <Round label="Modifier" image="modifier" onPress={props.onEdit} testID="place-edit" />
    </View>
  );
}

// =============================================================================================
// Pièces communes
// =============================================================================================

function Section(props: { title?: string; sub?: string; right?: ReactNode; children: ReactNode; last?: boolean; noPadRight?: boolean; testID?: string }) {
  return (
    <View style={[styles.section, props.last && { borderBottomWidth: 0 }, props.noPadRight && { paddingRight: 0 }]} testID={props.testID}>
      {!!props.title && (
        <View style={[styles.sectionHead, props.noPadRight && { paddingRight: 22 }]}>
          <Text style={styles.h2}>{props.title}</Text>
          {props.right}
        </View>
      )}
      {!!props.sub && <Text style={styles.sub}>{props.sub}</Text>}
      {props.children}
    </View>
  );
}

function Gold(props: { children: ReactNode }) {
  return <Text style={styles.gold}>✦ {props.children}</Text>;
}

function InfoRow(props: { image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; text: string; sub?: string; testID?: string }) {
  return (
    <View style={styles.info} testID={props.testID}>
      <View style={styles.infoIcon}>{props.image ? <AppIcon name={props.image} size={24} /> : <Ionicons name={props.icon ?? 'ellipse'} size={19} color={colors.accent} />}</View>
      <Text style={styles.infoTxt}>
        {props.text}
        {!!props.sub && <Text style={{ color: colors.faint }}> · {props.sub}</Text>}
      </Text>
    </View>
  );
}

/** Une carte de rêve (comme un avis) : humeur, titre, date · lucide · avec…, début du récit, autres lieux et personnes. */
function DreamCard(props: { d: PanelData; x: PDream; onPress: () => void; last?: boolean }) {
  const { d, x } = props;
  const text = appStore.get('dreams', x.id)?.text ?? '';
  const ppl = x.people.map((id) => d.people.get(id)).filter((p): p is Person => !!p);
  const others = x.places.filter((id) => id !== d.raw.id).map((id) => d.places.get(id)).filter((p): p is PPlace => !!p);
  const meta = [dstr(x.t), x.lucid ? 'lucide' : '', ppl.length ? `avec ${ppl[0].name}${ppl.length > 1 ? ` et ${plural(ppl.length - 1, 'autre', 'autres')}` : ''}` : ''].filter(Boolean).join(' · ');
  const lv = x.mood === null ? null : level(x.mood);
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID="place-dream-card" style={({ hovered }: PressState) => [styles.card, props.last && { borderBottomWidth: 0, paddingBottom: 4 }, hovered && { backgroundColor: 'rgba(35,31,68,0.55)' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[styles.face, { backgroundColor: lv === null ? DIM : MOOD_COLORS[lv] }]}>{lv !== null && <AppIcon name={MOOD_LEVEL_IMAGES[lv] as AppIconName} size={26} />}</View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {x.title.trim() || 'Rêve sans titre'}
          </Text>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </View>
      {!!text.trim() && <Text style={styles.cardText}>{excerpt(text)}</Text>}
      {(others.length > 0 || ppl.length > 0) && (
        <View style={styles.chips}>
          {[...ppl.slice(0, 2).map((p) => ({ id: p.id, name: p.name })), ...others.slice(0, 2).map((p) => ({ id: p.id, name: p.name }))].map((c) => (
            <View key={c.id} style={styles.tagChip}>
              <Text style={styles.tagChipText}>{c.name}</Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

/** Le dessin d'un lieu voisin sur sa petite tache. */
function PlaceThumb(props: { p: Place; id: string; height: number }) {
  const k = kindOfPlace(props.p);
  const gid = `nb-${props.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  const c = props.p.stainColor ?? KIND_C[k];
  return (
    <View style={{ height: props.height, borderRadius: 12, overflow: 'hidden', backgroundColor: HERO, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width="100%" height="100%" viewBox="0 0 128 84" preserveAspectRatio="none" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id={gid} cx="40%" cy="40%" r="60%">
            <Stop offset="0" stopColor={c} stopOpacity={0.55} />
            <Stop offset="1" stopColor={c} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={128} height={84} fill={`url(#${gid})`} />
      </Svg>
      <PlaceIcon name={props.p.icon} size={36} color={KIND_C[k]} />
    </View>
  );
}

function PersonAvatar(props: { p: Person; size: number }) {
  const c = props.p.real ? KIND_C.real : KIND_C.imag;
  const s = props.size;
  const xml = personIconXml(props.p.icon, c);
  return (
    <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 2, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
      {xml ? <SvgXml xml={xml} width={s * 0.6} height={s * 0.6} /> : <Text style={{ color: c, fontFamily: fonts.display, fontSize: s * 0.42, lineHeight: s * 0.52 }}>{(props.p.name.trim()[0] ?? '?').toUpperCase()}</Text>}
    </View>
  );
}

// =============================================================================================
// Aperçu
// =============================================================================================

/** « Montpellier, Hérault, Occitanie, France » (vrai lieu) ; où se trouve un lieu imaginaire ; le trajet d'un véhicule. */
function whereText(d: PanelData): string {
  const p = d.raw;
  const k = kindOfPlace(p);
  const get = (id: string) => d.rawById.get(id);
  if (k === 'veh') return p.route ? `Trajet : ${get(p.route.fromId)?.name ?? '?'} → ${get(p.route.toId)?.name ?? '?'}` : 'Voyage sans trajet';
  if (k === 'real') {
    const a = p.admin;
    const chain = a ? [...new Set([a.city ?? a.district, a.county, a.state, a.country].filter((x): x is string => !!x))] : [];
    if (chain.length && chain[0] !== p.name) chain.unshift(p.name);
    return chain.join(', ') || p.address || townOf(p);
  }
  const parentId = effectiveParentId(p, get);
  const parent = parentId ? get(parentId) : undefined;
  const relTo = p.relation ? get(p.relation.placeId) : undefined;
  if (relTo && p.parentId === undefined) return `${REL[p.relation!.dir]} « ${relTo.name} »`;
  if (parent) return `Dans « ${parent.name} »`;
  return 'Dans les Terres rêvées';
}

function Overview(props: PlacePanelProps & { d: PanelData; goDreams: () => void }) {
  const { d } = props;
  const p = d.raw;
  const k = kindOfPlace(p);
  const role: PlaceRole = p.role ?? 'passage';
  const kp = sheetKpis(d.e, d.cur, d.prevDreams, d.st);
  const pn = previousName(d.kind, d.prev);
  const delta = kp.prevN === null ? '' : kp.n > kp.prevN ? `▲ ${kp.n - kp.prevN} vs ${pn}` : kp.n < kp.prevN ? `▼ ${kp.prevN - kp.n} vs ${pn}` : `autant qu’en ${pn}`;
  const terrain: PlaceTerrain = p.terrain ?? 'land';
  const rows: { key: string; image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; text: string; sub?: string }[] = [];
  rows.push({ key: 'where', icon: k === 'veh' ? 'swap-horizontal-outline' : 'location-outline', text: whereText(d) });
  if (k === 'real') rows.push({ key: 'life', image: ROLE_IMG[role], text: `Dans ta vie : ${ROLE_LIFE[role]}` });
  rows.push({ key: 'n', image: 'stat-reves-avec', text: kp.n ? `${plural(kp.n, 'rêve', 'rêves')} ici` : 'Pas rêvé sur cette période', sub: d.kind === 'all' ? 'depuis le début' : !kp.n && !kp.prevN ? undefined : delta || 'sur la période' });
  if (kp.last !== null) rows.push({ key: 'last', image: 'stat-derniere-fois', text: `Dernier rêve ${ago(kp.last, d.today)}`, sub: `le ${dstr(kp.last)}` });
  if (kp.first !== null) rows.push({ key: 'first', image: 'stat-premiere-fois', text: `Rêvé depuis le ${dstr(kp.first)}`, sub: ago(kp.first, d.today) });
  if (kp.meanGap !== null) rows.push({ key: 'rhythm', image: 'stat-rythme', text: kp.meanGap === 1 ? 'Un rêve par jour en moyenne' : `Un rêve tous les ${kp.meanGap} jours`, sub: `plus long silence : ${span(kp.maxGap!)}` });
  if (kp.rank) rows.push({ key: 'rank', image: 'stat-rang', text: `${kp.rank}${kp.rank === 1 ? 'er' : 'e'} de tes ${plural(kp.ranked, 'lieu rêvé', 'lieux rêvés')}`, sub: d.kind === 'all' ? undefined : 'sur la période' });
  if (kp.share !== null && kp.n) rows.push({ key: 'share', image: 'stat-part', text: `${Math.round(kp.share * 100)} % de tes rêves`, sub: `${kp.n} sur ${kp.total}` });
  rows.push({ key: 'size', icon: 'resize-outline', text: `${k === 'veh' ? '' : TERR_L[terrain] + ' · '}${placeSizeLabel(p.size).toLowerCase()} sur la carte` });
  return (
    <View testID="place-overview">
      <View style={[styles.section, { paddingVertical: 6, paddingHorizontal: 0, gap: 0 }]} testID="place-infos">
        {rows.map((r) => (
          <InfoRow key={r.key} image={r.image} icon={r.icon} text={r.text} sub={r.sub} testID={`place-info-${r.key}`} />
        ))}
      </View>
      <WhenSection d={d} />
      <MoodSection d={d} />
      {d.here.length > 0 && (
        <Section title="Ses rêves" testID="place-dreams-short">
          {sortDreams(d.here, 'recent')
            .slice(0, 2)
            .map((x, i, a) => (
              <DreamCard key={x.id} d={d} x={x} onPress={() => props.onOpenDream(x.id)} last={i === a.length - 1} />
            ))}
          <Pressable onPress={props.goDreams} accessibilityRole="button" testID="place-see-dreams" style={({ hovered }: PressState) => [styles.outlineBtn, hovered && { backgroundColor: colors.surfaceHover }]}>
            <Text style={styles.outlineBtnText}>{d.here.length > 1 ? `Voir les ${d.here.length} rêves ›` : 'Voir le rêve ›'}</Text>
          </Pressable>
        </Section>
      )}
      <RecipeSection d={d} />
    </View>
  );
}

function WhenSection(props: { d: PanelData }) {
  const { d } = props;
  const w = whenBuckets(d.kind, d.range, d.today, d.here, d.e.first !== null ? new Date(d.e.first).toISOString().slice(0, 10) : null);
  if (!d.here.length || !w.buckets.length) return null;
  const max = Math.max(1, ...w.buckets.map((b) => b.n));
  const unitLabel = { day: 'Par jour', week: 'Par semaine', month: 'Par mois', quarter: 'Par trimestre' }[w.unit];
  const gap = w.buckets.length > 40 ? 1 : w.buckets.length > 20 ? 3 : 5;
  return (
    <Section
      title="Quand tu y rêves"
      right={
        <View style={styles.pill}>
          <Text style={styles.pillText}>{unitLabel}</Text>
        </View>
      }
      testID="place-when"
    >
      {!!w.phrase && (
        <Text style={styles.sub}>
          <Text style={{ color: GOLD }}>{w.lead}</Text> {w.phrase}
        </Text>
      )}
      <View style={[styles.bars, { gap }]}>
        {w.buckets.map((b, i) => (
          <View
            key={b.start}
            accessibilityLabel={`${b.label} : ${plural(b.n, 'rêve', 'rêves')}`}
            {...({ title: `${b.label} : ${plural(b.n, 'rêve', 'rêves')}` } as object)}
            style={{ flex: 1, height: 3 + (b.n / max) * 80, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: i === w.current ? colors.accent : BAR, opacity: b.n || i === w.current ? 1 : 0.35 }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {w.axis.map((a, i) => (
          <Text key={i} style={styles.axis}>
            {a}
          </Text>
        ))}
      </View>
    </Section>
  );
}

function MoodSection(props: { d: PanelData }) {
  const { d } = props;
  const r = moodRating(d.here);
  if (r.avg === null) return null;
  const counts = moodCounts(d.here);
  const max = Math.max(1, ...counts);
  const chips = sheetWords(d.here, d.cur, 'all')
    .filter((x) => x.kind !== 'genre')
    .sort((a, b) => b.n - a.n || b.r - a.r)
    .slice(0, 6);
  return (
    <Section title="L’humeur des rêves ici" testID="place-mood">
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 6 }}>
          {[5, 4, 3, 2, 1, 0].map((lv) => (
            <View key={lv} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.moodLab}>{MOOD_GRID[lv].label}</Text>
              <View style={styles.track}>
                <View style={{ width: `${(counts[lv] / max) * 100}%`, height: 8, borderRadius: 4, backgroundColor: MOOD_COLORS[lv] }} />
              </View>
            </View>
          ))}
        </View>
        <View style={{ width: 92, alignItems: 'center', gap: 3 }}>
          <Text style={styles.bigAvg}>{fmt1(r.avg)}</Text>
          <Text style={[styles.ratingTxt, { color: colors.text }]}>{MOOD_GRID[level(r.avg)].label}</Text>
          <Text style={styles.axis}>{plural(r.n, 'rêve', 'rêves')}</Text>
        </View>
      </View>
      {chips.length > 0 && (
        <View style={styles.chips}>
          {chips.map((c) => (
            <View key={c.kind + c.w} style={styles.wordChip}>
              <Text style={styles.wordChipText}>
                {c.w} <Text style={{ color: colors.faint }}>{c.n}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

function RecipeSection(props: { d: PanelData }) {
  const { d } = props;
  const r = recipeOf(d.here, d.cur);
  const q = r.quality !== null ? SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(r.quality) - 1))].label.toLowerCase() : null;
  const items = [...r.facts.map((x) => `une soirée « ${x.k} » (× ${fmt1(x.r)})`), ...(r.sleepPlace ? [`dormir « ${r.sleepPlace.k} »`] : []), ...(q ? [`une nuit ${q}`] : [])];
  if (!r.nights || !items.length) return null;
  return (
    <Section title="Pour y retourner en rêve" sub="Ce qui revient le plus souvent la veille, comparé à tes autres nuits" last testID="place-recipe">
      <View style={styles.chips}>
        {items.map((t) => (
          <View key={t} style={styles.recipeChip}>
            <Text style={styles.wordChipText}>✦ {t}</Text>
          </View>
        ))}
      </View>
    </Section>
  );
}

// =============================================================================================
// Rêves
// =============================================================================================

const SORTS: { value: DreamSort; label: string }[] = [
  { value: 'recent', label: 'Les plus récents' },
  { value: 'lucid', label: 'Les plus lucides' },
  { value: 'happy', label: 'Les plus heureux' },
];

function DreamsTab(props: PlacePanelProps & { d: PanelData }) {
  const { d } = props;
  const [sort, setSort] = useState<DreamSort>('recent');
  const [shown, setShown] = useState(30);
  if (!d.here.length)
    return (
      <View style={styles.section}>
        <Text style={styles.empty}>{d.allHere.length ? 'Pas de rêve ici sur cette période.' : 'Pas encore de rêve ici.'}</Text>
      </View>
    );
  const list = sortDreams(d.here, sort);
  return (
    <View testID="place-dreams-tab">
      <View style={[styles.chips, { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 6 }]}>
        {SORTS.map((s) => (
          <Pressable key={s.value} onPress={() => setSort(s.value)} accessibilityRole="button" accessibilityState={{ selected: sort === s.value }} testID={`place-sort-${s.value}`} style={[styles.sortChip, sort === s.value && styles.sortChipOn]}>
            <Text style={[styles.sortChipText, sort === s.value && { color: colors.text, fontFamily: fonts.bodySemi }]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ paddingHorizontal: 22, paddingTop: 8, gap: 16 }}>
        {list.slice(0, shown).map((x, i, a) => (
          <DreamCard key={x.id} d={d} x={x} onPress={() => props.onOpenDream(x.id)} last={i === a.length - 1 && shown >= list.length} />
        ))}
        {list.length > shown && (
          <Pressable onPress={() => setShown(shown + 30)} accessibilityRole="button" style={({ hovered }: PressState) => [styles.outlineBtn, hovered && { backgroundColor: colors.surfaceHover }]}>
            <Text style={styles.outlineBtnText}>Voir plus ({list.length - shown})</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// =============================================================================================
// Ressenti
// =============================================================================================

function FeelTab(props: { d: PanelData }) {
  const { d } = props;
  if (!d.here.length)
    return (
      <View style={styles.section}>
        <Text style={styles.empty}>{d.allHere.length ? 'Pas de rêve ici sur cette période.' : 'Pas encore de rêve ici.'}</Text>
      </View>
    );
  const c = climateRows(d.here, d.cur);
  const words = sheetWords(d.here, d.cur, 'all');
  const cloud = [...words]
    .sort((a, b) => b.n - a.n)
    .slice(0, 18)
    .sort((a, b) => hash(a.w + d.e.id) - hash(b.w + d.e.id));
  const mx = Math.max(1, ...cloud.map((x) => x.n));
  const top = [...words].sort((a, b) => b.r * Math.min(1, b.n / 2) - a.r * Math.min(1, a.n / 2))[0];
  const v = visitsBreakdown(d.kind, d.here);
  return (
    <View testID="place-feel">
      {c.rows.length > 0 && (
        <Section title="Son climat" sub="Ce lieu (orangé) comparé à tous tes rêves (trait clair)" testID="place-climate">
          {c.rows.map((r) => {
            const diff = r.all ? r.here.norm - r.all.norm : 0;
            const flat = !r.all || Math.abs(diff) < 0.05;
            return (
              <View key={r.k} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={styles.climLab}>{MEAS_L[r.k].lab}</Text>
                  <Text style={[styles.climLab, { color: flat ? GOLD : diff > 0 ? GREEN : ROSE }]}>
                    {flat ? '' : diff > 0 ? '▲ ' : '▼ '}
                    {MEAS_L[r.k].word(r.here.avg)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={{ position: 'absolute', left: 0, top: 0, height: 8, borderRadius: 4, backgroundColor: colors.accent, width: `${Math.max(2, r.here.norm * 100)}%` }} />
                  {!!r.all && <View style={{ position: 'absolute', top: -3, width: 2, height: 14, backgroundColor: colors.text, left: `${Math.min(99, r.all.norm * 100)}%` }} />}
                </View>
              </View>
            );
          })}
          {!!c.standout && (
            <Gold>
              Ce qui le distingue le plus : {MEAS_L[c.standout.k].lab.toLowerCase()} plus {c.standout.up ? 'haute' : 'basse'} que d’habitude.
            </Gold>
          )}
        </Section>
      )}
      {cloud.length > 0 && (
        <Section title="Ce que tu y ressens" testID="place-words">
          <View style={styles.cloud}>
            {cloud.map((x) => {
              const fs = 14 + Math.sqrt(x.n / mx) * 13;
              return (
                <Text key={x.kind + x.w} style={{ fontFamily: fonts.display, fontSize: fs, lineHeight: fs * 1.25, color: WORD_C[x.kind], opacity: 0.6 + Math.min(1, x.n / mx) * 0.4 }}>
                  {x.w}
                </Text>
              );
            })}
          </View>
          {top && top.n >= 2 && top.r >= 1.5 ? (
            <Gold>
              « {top.w} » est le mot {deName(d.raw.name)} : {fmt1(top.r)} fois plus qu’ailleurs.
            </Gold>
          ) : null}
        </Section>
      )}
      <Section title="Ses visites dans le temps" last testID="place-visits">
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {v.cells.map((cell) => (
            <View key={cell.label} style={[styles.visitCell, cell.n === 0 && { opacity: 0.55 }]}>
              <Text style={styles.visitN}>{cell.n}</Text>
              <Text style={styles.axis}>{cell.label}</Text>
            </View>
          ))}
        </View>
        {!!v.phrase && <Gold>{v.phrase}</Gold>}
      </Section>
    </View>
  );
}

// =============================================================================================
// Autour
// =============================================================================================

function AroundTab(props: PlacePanelProps & { d: PanelData }) {
  const { d } = props;
  const k = kindOfPlace(d.raw);
  const ppl = peopleAt(d.here, d.cur)
    .map((x) => ({ ...x, p: d.people.get(x.k) }))
    .filter((x): x is typeof x & { p: Person } => !!x.p)
    .slice(0, 8);
  const nbs = neighboursOf(d.raw.id, d.here, d.cur)
    .map((x) => ({ ...x, p: d.rawById.get(x.k) }))
    .filter((x): x is typeof x & { p: Place } => !!x.p && !x.p.deleted)
    .slice(0, 12);
  // Sa place dans ton monde.
  const get = (id: string) => d.rawById.get(id);
  const anc = k === 'veh' ? [] : placeAncestry(d.raw, get).map((n) => n.label);
  if (anc.length) anc[anc.length - 1] = d.raw.name;
  const crumbs = k === 'real' ? ['Monde', ...anc] : anc;
  const isCenter = d.home?.id === d.raw.id;
  const db = !isCenter && d.home && d.home.lat !== undefined && d.home.lon !== undefined && d.raw.lat !== undefined && d.raw.lon !== undefined ? distBearing({ lat: d.home.lat, lon: d.home.lon }, { lat: d.raw.lat, lon: d.raw.lon }) : null;
  const ports = k === 'veh' ? nbs.filter((x) => x.p.kind !== 'vehicle').slice(0, 3) : [];
  const route = d.raw.route;
  return (
    <View testID="place-around">
      {ppl.length > 0 && (
        <Section title="Qui tu y croises" testID="place-people">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
            {ppl.map((x) => {
              const inner = (
                <>
                  <PersonAvatar p={x.p} size={52} />
                  <Text style={styles.personName} numberOfLines={2}>
                    {x.p.name}
                  </Text>
                  <Text style={styles.axis}>{plural(x.n, 'rêve', 'rêves')}</Text>
                </>
              );
              return props.onOpenPerson ? (
                <Pressable key={x.k} onPress={() => props.onOpenPerson!(x.k)} accessibilityRole="button" accessibilityLabel={x.p.name} testID="place-person" style={styles.person}>
                  {inner}
                </Pressable>
              ) : (
                <View key={x.k} style={styles.person} testID="place-person">
                  {inner}
                </View>
              );
            })}
          </ScrollView>
          <Gold>
            {ppl[0].p.name} t’y accompagne le plus souvent ({plural(ppl[0].n, 'rêve', 'rêves')}).
          </Gold>
        </Section>
      )}
      <Section title="Sa place dans ton monde" testID="place-world">
        {k === 'veh' ? (
          <>
            <Text style={styles.infoTxt}>{route ? `Trajet : ${get(route.fromId)?.name ?? '?'} → ${get(route.toId)?.name ?? '?'}` : 'Pas de trajet : il voyage librement.'}</Text>
            {ports.length > 0 && <Text style={styles.sub}>Il te mène surtout vers {ports.map((x) => x.p.name).join(', ')}.</Text>}
          </>
        ) : (
          <>
            <View style={styles.crumbs}>
              {crumbs.map((c, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.crumb, i === crumbs.length - 1 && { color: colors.accent, fontFamily: fonts.bodySemi }]}>{c}</Text>
                  {i < crumbs.length - 1 && <Text style={[styles.crumb, { color: DIM }]}>›</Text>}
                </View>
              ))}
            </View>
            {isCenter && k === 'real' ? (
              <Text style={styles.sub}>C’est d’ici que partent les distances.</Text>
            ) : db ? (
              <Text style={styles.sub}>
                À {kmTxt(db.km)} {dirOf(db.bearing)} de chez toi{k === 'imag' ? ', sur ta carte' : ''}.
              </Text>
            ) : null}
          </>
        )}
      </Section>
      {nbs.length > 0 && (
        <Section title="Ses lieux voisins" sub="Rêvés dans les mêmes rêves" last noPadRight testID="place-neighbours">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 22 }}>
            {nbs.map((x) => {
              const inner = (
                <>
                  <PlaceThumb p={x.p} id={`${d.raw.id}-${x.k}`} height={84} />
                  <Text style={styles.nbName} numberOfLines={2}>
                    {x.p.name}
                  </Text>
                  <Text style={styles.axis}>{plural(x.n, 'rêve ensemble', 'rêves ensemble')}</Text>
                </>
              );
              return props.onOpenPlace ? (
                <Pressable key={x.k} onPress={() => props.onOpenPlace!(x.k)} accessibilityRole="button" accessibilityLabel={x.p.name} testID="place-neighbour" style={({ hovered }: PressState) => [styles.nb, hovered && { opacity: 0.85 }]}>
                  {inner}
                </Pressable>
              ) : (
                <View key={x.k} style={styles.nb} testID="place-neighbour">
                  {inner}
                </View>
              );
            })}
          </ScrollView>
        </Section>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  heroBtn: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(18,15,38,0.8)' },
  heroBtnText: { color: colors.text, fontFamily: fonts.body, fontSize: 14 },
  heroRound: { position: 'absolute', width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,15,38,0.8)' },
  heroChip: { position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(18,15,38,0.8)' },
  heroChipText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 12.5 },
  nameBlock: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 6, gap: 4 },
  name: { flex: 1, color: colors.text, fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  closeRound: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, marginTop: 2 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ratingTxt: { color: colors.muted, fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
  category: { color: colors.muted, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: LINE, paddingHorizontal: 8, backgroundColor: PANEL },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.accent },
  tabText: { color: colors.muted, fontFamily: fonts.body, fontSize: 15.5 },
  tabTextOn: { color: colors.accent, fontFamily: fonts.bodySemi },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 16, paddingBottom: 14, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: LINE },
  action: { width: 80, alignItems: 'center', gap: 6 },
  ring: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: DIM, alignItems: 'center', justifyContent: 'center' },
  ringOn: { backgroundColor: colors.surfaceActive, borderColor: colors.accent, borderWidth: 2 },
  actionTxt: { color: colors.accent, fontFamily: fonts.body, fontSize: 13, lineHeight: 16, textAlign: 'center' },
  tools: { paddingHorizontal: 16, paddingVertical: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: LINE, backgroundColor: 'rgba(26,23,51,0.6)' },
  section: { paddingVertical: 16, paddingHorizontal: 22, borderBottomWidth: 1, borderBottomColor: LINE, gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  h2: { color: colors.text, fontFamily: fonts.display, fontSize: 19, lineHeight: 24, flexShrink: 1 },
  sub: { color: colors.faint, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18 },
  gold: { color: GOLD, fontFamily: fonts.bodyItalic, fontSize: 14, lineHeight: 19 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 9, paddingHorizontal: 22 },
  infoIcon: { width: 26, alignItems: 'center' },
  infoTxt: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  pillText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 13 },
  bars: { height: 86, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: colors.border },
  axis: { color: colors.faint, fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  moodLab: { width: 66, color: colors.muted, fontFamily: fonts.body, fontSize: 12.5 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: TRACK, position: 'relative' },
  bigAvg: { color: colors.text, fontFamily: fonts.display, fontSize: 44, lineHeight: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  wordChip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: '#221d42' },
  wordChipText: { color: colors.text, fontFamily: fonts.body, fontSize: 13.5 },
  recipeChip: { paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: DIM },
  card: { gap: 5, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#221d42', borderRadius: 6 },
  face: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20 },
  cardMeta: { color: colors.faint, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17 },
  cardText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  tagChip: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  tagChipText: { color: colors.muted, fontFamily: fonts.body, fontSize: 12 },
  outlineBtn: { alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  outlineBtnText: { color: colors.accent, fontFamily: fonts.body, fontSize: 14 },
  sortChip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  sortChipOn: { backgroundColor: colors.surfaceActive, borderColor: colors.surfaceActive },
  sortChipText: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 13.5 },
  empty: { color: colors.faint, fontFamily: fonts.bodyItalic, fontSize: 15 },
  climLab: { color: colors.text, fontFamily: fonts.body, fontSize: 13.5 },
  cloud: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, rowGap: 2 },
  visitCell: { flex: 1, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center' },
  visitN: { color: colors.text, fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  person: { alignItems: 'center', gap: 4, width: 84 },
  personName: { color: colors.text, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 16, maxWidth: 84, textAlign: 'center' },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  crumb: { color: '#d8cbe8', fontFamily: fonts.body, fontSize: 14.5 },
  nb: { width: 128, gap: 5 },
  nbName: { color: colors.text, fontFamily: fonts.body, fontSize: 14, lineHeight: 17 },
});

export { PANEL as PLACE_PANEL_BG };
/** Ombre du panneau flottant de la carte (PC). */
export const panelShadow = Platform.OS === 'web' ? ({ boxShadow: '0 16px 40px rgba(3,2,10,0.7)' } as object) : { elevation: 12 };
