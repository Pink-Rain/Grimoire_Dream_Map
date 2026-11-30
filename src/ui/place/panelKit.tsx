/**
 * Les pièces communes des pages « façon carte » (même famille, même allure) :
 * - la page d'un lieu (PlacePanel.tsx, carte et statistiques) ;
 * - Lieux « Tout » et Personnes « Tout » des statistiques (src/ui/stats/EntityOverview.tsx) ;
 * - la page d'une personne (src/ui/stats/PersonPage.tsx).
 * Image du haut (tache d'aquarelle), onglets collés en haut, boutons ronds, sections (une idée chacune), lignes
 * d'infos, phrase dorée ✦, classement, petites cartes, paires… Aucune n'a de bouton « croiser » ni « colorer ».
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Pattern, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import type { Person } from '../../data/types';
import { personIconXml } from '../../map/icons';
import { AppIcon, type AppIconName } from '../AppIcon';
import { type PressState } from '../components';
import { colors, fonts } from '../theme';

// Couleurs des maquettes, prises dans la palette de l'app.
export const PANEL = '#15122b';
export const LINE = '#2c2752';
export const TRACK = '#2a2550';
export const BAR = '#5b4fa0';
export const HERO = '#221c45';
export const GOLD = '#e8c48f';
export const GREEN = '#7fc7a8';
export const ROSE = '#e39aa8';
export const DIM = '#5a4a7a';
export const CARD = '#1f1a3d';
export const KIND_C = { real: '#e8a96c', imag: '#ab9ae8', veh: '#7fc7a8' } as const;
export type KindKey = keyof typeof KIND_C;

export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
export const fmt1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
export const level = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
export const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
/** « La plage » → « de la plage », « Orléans » → « d’Orléans », « Léa » → « de Léa ». */
export const deName = (name: string) =>
  /^la /i.test(name) ? `de la ${name.slice(3)}` : /^le /i.test(name) ? `du ${name.slice(3)}` : /^les /i.test(name) ? `des ${name.slice(4)}` : /^l['’]/i.test(name) ? `de l’${name.slice(2)}` : /^[aeiouyàâéèêëîïôöûüh]/i.test(name) ? `d’${name}` : `de ${name}`;

// =============================================================================================
// L'image du haut : la tache d'aquarelle (couleurs des rêves), un dessin au centre, les boutons
// =============================================================================================

const SPOTS: [number, number, number][] = [
  [0.3, 0.45, 0.42],
  [0.62, 0.55, 0.4],
  [0.8, 0.3, 0.35],
  [0.48, 0.85, 0.35],
];

export function PanelHero(props: {
  height: number;
  /** Couleurs de la tache (4 au plus) ; aucune : un fond de nuit avec une lueur `glow`. */
  cols: string[];
  glow: string;
  id: string;
  children?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  onClose?: () => void;
  /** Petite étiquette en bas à droite (« 15 rêves en couleurs »). */
  chip?: string;
  testID?: string;
  backTestID?: string;
  closeTestID?: string;
}) {
  const { cols } = props;
  const gid = `hero-${props.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  const W = 420;
  const H = props.height;
  return (
    <View style={{ height: H, backgroundColor: HERO, overflow: 'hidden' }} testID={props.testID ?? 'place-hero'}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={`${gid}-n`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#2a2352" />
            <Stop offset="1" stopColor="#171332" />
          </LinearGradient>
          <RadialGradient id={`${gid}-glow`} cx="50%" cy="40%" r="50%">
            <Stop offset="0" stopColor={cols.length ? '#ffffff' : props.glow} stopOpacity={cols.length ? 0 : 0.1} />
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
        {props.children}
      </View>
      {!!props.onBack && <BackPill label={props.backLabel ?? 'Retour'} onPress={props.onBack} testID={props.backTestID ?? 'place-panel-back'} />}
      {!!props.onClose && (
        <Pressable onPress={props.onClose} accessibilityRole="button" accessibilityLabel="Fermer la fiche" {...({ title: 'Fermer' } as object)} testID={props.closeTestID ?? 'place-panel-close'} style={({ hovered }: PressState) => [ps.heroRound, { right: 12, top: 12 }, hovered && { backgroundColor: 'rgba(35,31,68,0.95)' }]}>
          <Ionicons name="close" size={20} color={colors.text} />
        </Pressable>
      )}
      {!!props.chip && (
        <View style={ps.heroChip} pointerEvents="none">
          <Ionicons name="color-palette-outline" size={13} color="#d8cbe8" />
          <Text style={ps.heroChipText}>{props.chip}</Text>
        </View>
      )}
    </View>
  );
}

/** « ‹ Tous les lieux » : en haut à gauche de l'image. */
export function BackPill(props: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" accessibilityLabel={props.label} testID={props.testID} style={({ hovered }: PressState) => [ps.heroBtn, { left: 12, top: 12 }, hovered && { backgroundColor: 'rgba(35,31,68,0.95)' }]}>
      <Ionicons name="chevron-back" size={15} color={colors.text} />
      <Text style={ps.heroBtnText}>{props.label}</Text>
    </Pressable>
  );
}

// =============================================================================================
// Onglets, boutons ronds, page qui défile
// =============================================================================================

export function PanelTabs<T extends string>(props: { tabs: { value: T; label: string }[]; value: T; onChange: (t: T) => void; testPrefix: string; onLayout?: (e: LayoutChangeEvent) => void; style?: object; small?: boolean }) {
  return (
    <View style={[ps.tabs, props.style]} role="tablist" onLayout={props.onLayout}>
      {props.tabs.map((t) => (
        <Pressable
          key={t.value}
          onPress={() => props.onChange(t.value)}
          accessibilityRole="tab"
          accessibilityState={{ selected: props.value === t.value }}
          testID={`${props.testPrefix}${t.value}`}
          style={({ hovered }: PressState) => [ps.tab, props.value === t.value && ps.tabOn, hovered && props.value !== t.value && { backgroundColor: colors.surfaceHover }]}
        >
          <Text style={[ps.tabText, props.small && { fontSize: 14, textAlign: 'center' }, props.value === t.value && ps.tabTextOn]}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Un bouton rond avec son nom dessous (« Rêver ici », « Modifier »…). */
export function Round(props: { label: string; image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; on?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" accessibilityLabel={props.label} accessibilityState={{ selected: !!props.on }} testID={props.testID} style={ps.action}>
      {({ hovered, pressed }: PressState) => (
        <>
          <View style={[ps.ring, props.on && ps.ringOn, (hovered || pressed) && !props.on && { backgroundColor: colors.surfaceHover }]}>
            {props.image ? <AppIcon name={props.image} size={26} /> : <Ionicons name={props.icon ?? 'ellipse'} size={20} color={colors.accent} />}
          </View>
          <Text style={[ps.actionTxt, props.on && { fontFamily: fonts.bodySemi }]} numberOfLines={2}>
            {props.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function ActionBar(props: { children: ReactNode; style?: object }) {
  return <View style={[ps.actions, props.style]}>{props.children}</View>;
}

/**
 * Une page qui défile toute seule, avec les onglets collés en haut : `head` (image, titre…), puis `tabs`, puis le corps.
 * Changer d'onglet ramène au début des onglets si on était descendu plus bas (`jumpRef`).
 */
export function PanelScroll(props: { head: ReactNode[]; tabs: ReactNode; children: ReactNode; testID?: string; scrollRef?: { current: { scrollTo: (o: { y: number; animated?: boolean }) => void } | null }; onScroll?: (y: number) => void }) {
  return (
    <ScrollView
      ref={props.scrollRef as never}
      style={ps.fill}
      stickyHeaderIndices={[props.head.length]}
      onScroll={(e) => props.onScroll?.(e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={64}
      testID={props.testID}
    >
      {props.head}
      {props.tabs}
      <View style={{ paddingBottom: 30 }}>{props.children}</View>
    </ScrollView>
  );
}

/** La colonne des statistiques : centrée, 620 px au plus sur PC, toute la largeur au téléphone. */
export function PanelColumn(props: { phone: boolean; children: ReactNode; testID?: string }) {
  return (
    <View style={[{ flex: 1, minHeight: 0, width: '100%', alignSelf: 'center', backgroundColor: PANEL, overflow: 'hidden' }, !props.phone && { maxWidth: 620, borderRadius: 18, borderWidth: 1, borderColor: colors.borderSoft }]} testID={props.testID}>
      {props.children}
    </View>
  );
}

// =============================================================================================
// Sections et lignes
// =============================================================================================

export function Section(props: { title?: string; sub?: string; right?: ReactNode; note?: string; children: ReactNode; last?: boolean; noPadRight?: boolean; testID?: string }) {
  return (
    <View style={[ps.section, props.last && { borderBottomWidth: 0 }, props.noPadRight && { paddingRight: 0 }]} testID={props.testID}>
      {!!props.title && (
        <View style={[ps.sectionHead, props.noPadRight && { paddingRight: 22 }]}>
          <Text style={ps.h2}>{props.title}</Text>
          {props.right}
          {!!props.note && <Text style={ps.note}>{props.note}</Text>}
        </View>
      )}
      {!!props.sub && <Text style={ps.sub}>{props.sub}</Text>}
      {props.children}
    </View>
  );
}

export function Gold(props: { children: ReactNode }) {
  return <Text style={ps.gold}>✦ {props.children}</Text>;
}

export function InfoRow(props: { image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; text: string; sub?: string; testID?: string }) {
  return (
    <View style={ps.info} testID={props.testID}>
      <View style={ps.infoIcon}>{props.image ? <AppIcon name={props.image} size={24} /> : <Ionicons name={props.icon ?? 'ellipse'} size={19} color={colors.accent} />}</View>
      <Text style={ps.infoTxt}>
        {props.text}
        {!!props.sub && <Text style={{ color: colors.faint }}> · {props.sub}</Text>}
      </Text>
    </View>
  );
}

/** Des lignes d'infos, dans leur bloc (sans titre). */
export function InfoBlock(props: { children: ReactNode; testID?: string }) {
  return (
    <View style={[ps.section, { paddingVertical: 6, paddingHorizontal: 0, gap: 0 }]} testID={props.testID}>
      {props.children}
    </View>
  );
}

export function OutlineBtn(props: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID={props.testID} style={({ hovered }: PressState) => [ps.outlineBtn, hovered && { backgroundColor: colors.surfaceHover }]}>
      <Text style={ps.outlineBtnText}>{props.label}</Text>
    </Pressable>
  );
}

export function EmptyNote(props: { children: ReactNode; testID?: string }) {
  return (
    <View style={ps.section} testID={props.testID}>
      <Text style={ps.empty}>{props.children}</Text>
    </View>
  );
}

/** Une pastille de mot (« Liberté »), teintée si `color`. */
export function WordChip(props: { text: string; color?: string; outline?: boolean }) {
  if (props.outline)
    return (
      <View style={ps.tagChip}>
        <Text style={ps.tagChipText}>{props.text}</Text>
      </View>
    );
  return (
    <View style={[ps.wordChip, props.color ? { backgroundColor: props.color + '33' } : null]}>
      <Text style={[ps.wordChipText, props.color ? { color: props.color } : null]}>{props.text}</Text>
    </View>
  );
}

/** Une tache de couleur ronde (couleurs d'un rêve). */
export function ColorDot(props: { color: string; size?: number }) {
  const s = props.size ?? 20;
  return <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: props.color }} />;
}

// =============================================================================================
// Personnes
// =============================================================================================

/** Le rond d'une personne : son dessin (s'il est choisi) ou son initiale ; orangé = réelle, mauve = imaginaire. */
export function PersonAvatar(props: { p: Pick<Person, 'name' | 'real' | 'icon'>; size: number; border?: number; bg?: string }) {
  const c = props.p.real ? KIND_C.real : KIND_C.imag;
  const s = props.size;
  const xml = personIconXml(props.p.icon, c);
  return (
    <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: props.border ?? 2, borderColor: c, alignItems: 'center', justifyContent: 'center', backgroundColor: props.bg }}>
      {xml ? <SvgXml xml={xml} width={s * 0.6} height={s * 0.6} /> : <Text style={{ color: c, fontFamily: fonts.display, fontSize: s * 0.42, lineHeight: s * 0.52 }}>{(props.p.name.trim()[0] ?? '?').toUpperCase()}</Text>}
    </View>
  );
}

// =============================================================================================
// Classement, cartes, paires, tableau (pages « Tout »)
// =============================================================================================

/** Barre d'un classement : pleine (réel, véhicule), rayée pour un imaginaire. */
export function KindBar(props: { kind: KindKey; frac: number; id: string; height?: number }) {
  const h = props.height ?? 6;
  const w = `${Math.max(2, props.frac * 100)}%` as const;
  if (props.kind !== 'imag') return <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: KIND_C[props.kind] }} />;
  const pid = `kbar-${props.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={{ width: w, height: h, borderRadius: h / 2, overflow: 'hidden' }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={pid} patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
            <Rect width={7} height={7} fill="#7d6cc0" />
            <Rect width={4} height={7} fill={KIND_C.imag} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${pid})`} />
      </Svg>
    </View>
  );
}

export function RankRow(props: { rank?: number; mark: ReactNode; name: string; count: string; frac: number; kind: KindKey; id: string; sub?: string; trend?: '▲' | '▼' | ''; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      {props.rank !== undefined && <Text style={ps.rankN}>{props.rank}</Text>}
      <View style={ps.rankMark}>{props.mark}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={ps.rankName} numberOfLines={1}>
            {props.name}
          </Text>
          <Text style={ps.rankCount}>{props.count}</Text>
        </View>
        <View style={ps.rankTrack}>
          <KindBar kind={props.kind} frac={props.frac} id={props.id} />
        </View>
        {!!props.sub && (
          <Text style={ps.axis} numberOfLines={1}>
            {props.sub}
          </Text>
        )}
      </View>
      {props.trend !== undefined && <Text style={[ps.trend, { color: props.trend === '▲' ? GREEN : ROSE }]}>{props.trend}</Text>}
    </>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityRole="button" accessibilityLabel={`${props.name}, ${props.count}`} testID={props.testID} style={({ hovered }: PressState) => [ps.rankRow, hovered && { backgroundColor: 'rgba(35,31,68,0.55)' }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={ps.rankRow} testID={props.testID}>
      {inner}
    </View>
  );
}

/** Une carte d'une rangée qui défile (NOUVEAU · RETOUR · ABSENCE, découvertes). */
export function HCard(props: { mark: ReactNode; tag: string; name: string; sub?: string; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      <View style={{ height: 34, justifyContent: 'center' }}>{props.mark}</View>
      <Text style={ps.cardTag}>{props.tag}</Text>
      <Text style={ps.cardName} numberOfLines={2}>
        {props.name}
      </Text>
      {!!props.sub && (
        <Text style={ps.axis} numberOfLines={2}>
          {props.sub}
        </Text>
      )}
    </>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityRole="button" accessibilityLabel={`${props.tag} ${props.name}`} testID={props.testID} style={({ hovered }: PressState) => [ps.hcard, hovered && { backgroundColor: colors.surfaceHover }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={ps.hcard} testID={props.testID}>
      {inner}
    </View>
  );
}

export function HCards(props: { children: ReactNode; testID?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 22 }} testID={props.testID}>
      {props.children}
    </ScrollView>
  );
}

/** Une carte « LES PLUS HEUREUX · ● Sète · humeur Excellente ». Toujours deux par rangée. */
export function BestCard(props: { label: string; dot: string; name: string; value: string; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      <Text style={ps.bestLabel} numberOfLines={2}>
        {props.label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: props.dot }} />
        <Text style={ps.bestName} numberOfLines={2}>
          {props.name}
        </Text>
      </View>
      <Text style={ps.bestValue}>{props.value}</Text>
    </>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID={props.testID} style={({ hovered }: PressState) => [ps.best, hovered && { backgroundColor: colors.surfaceHover }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={ps.best} testID={props.testID}>
      {inner}
    </View>
  );
}

export function BestGrid(props: { children: ReactNode; testID?: string }) {
  return (
    <View style={ps.bestGrid} testID={props.testID}>
      {props.children}
    </View>
  );
}

/** « ● Léa ------------ Mathis ●   4 rêves ». */
export function PairRow(props: { a: { mark: ReactNode; name: string }; b: { mark: ReactNode; name: string }; count: string; phone: boolean; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      {props.a.mark}
      <Text style={[ps.pairName, { maxWidth: props.phone ? 96 : 190 }]} numberOfLines={props.phone ? 2 : 1}>
        {props.a.name}
      </Text>
      <View style={ps.pairLine} />
      <Text style={[ps.pairName, { maxWidth: props.phone ? 96 : 190, textAlign: 'right' }]} numberOfLines={props.phone ? 2 : 1}>
        {props.b.name}
      </Text>
      {props.b.mark}
      <Text style={ps.pairN}>{props.count}</Text>
    </>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID={props.testID} style={({ hovered }: PressState) => [ps.pair, hovered && { backgroundColor: 'rgba(35,31,68,0.55)' }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={ps.pair} testID={props.testID}>
      {inner}
    </View>
  );
}

/** Une ligne d'un tableau : marque, nom, puis des pastilles à droite. */
export function TableRow(props: { mark: ReactNode; name: string; children: ReactNode; phone: boolean; onPress?: () => void; testID?: string }) {
  const inner = (
    <>
      <View style={ps.rankMark}>{props.mark}</View>
      <Text style={[ps.tableName, { width: props.phone ? 104 : 170 }]} numberOfLines={2}>
        {props.name}
      </Text>
      <View style={ps.tableChips}>{props.children}</View>
    </>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityRole="button" testID={props.testID} style={({ hovered }: PressState) => [ps.tableRow, hovered && { backgroundColor: 'rgba(35,31,68,0.55)' }]}>
      {inner}
    </Pressable>
  ) : (
    <View style={ps.tableRow} testID={props.testID}>
      {inner}
    </View>
  );
}

// =============================================================================================
// Styles (partagés : la page d'un lieu s'en sert aussi pour ses pièces à elle)
// =============================================================================================

export const ps = StyleSheet.create({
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
  note: { color: colors.faint, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16, textAlign: 'right', flexShrink: 1 },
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
  // Pages « Tout » et page d'une personne.
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 34, lineHeight: 40 },
  line1: { color: GOLD, fontFamily: fonts.body, fontSize: 15.5, lineHeight: 21 },
  line2: { color: colors.muted, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 8, paddingVertical: 2 },
  rankN: { width: 18, textAlign: 'right', color: colors.faint, fontFamily: fonts.body, fontSize: 13 },
  rankMark: { width: 32, alignItems: 'center', justifyContent: 'center' },
  rankName: { flexShrink: 1, color: colors.text, fontFamily: fonts.body, fontSize: 15.5, lineHeight: 20 },
  rankCount: { color: GOLD, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  rankTrack: { height: 6, borderRadius: 3, backgroundColor: TRACK, overflow: 'hidden' },
  trend: { width: 16, fontSize: 13, textAlign: 'center' },
  hcard: { width: 136, padding: 12, borderRadius: 14, backgroundColor: CARD, gap: 4 },
  cardTag: { color: GOLD, fontFamily: fonts.body, fontSize: 12, letterSpacing: 1 },
  cardName: { color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 18 },
  bestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  best: { flexBasis: '45%', flexGrow: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: CARD, gap: 4 },
  bestLabel: { color: colors.faint, fontFamily: fonts.body, fontSize: 12, letterSpacing: 1 },
  bestName: { flexShrink: 1, color: colors.text, fontFamily: fonts.body, fontSize: 16, lineHeight: 20 },
  bestValue: { color: GOLD, fontFamily: fonts.body, fontSize: 13, lineHeight: 17 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, paddingVertical: 2 },
  pairName: { color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 19 },
  pairLine: { flex: 1, minWidth: 14, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#6a5630' },
  pairN: { width: 64, textAlign: 'right', color: GOLD, fontFamily: fonts.body, fontSize: 13 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#221d42' },
  tableName: { color: colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 19 },
  tableChips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'flex-end' },
});
