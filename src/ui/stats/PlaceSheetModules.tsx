/**
 * Onglet « Lieux » des statistiques : la fiche d'un lieu.
 * D'après la page validée par la personne (canevas « Statistiques », « Fiche d'un lieu », composants Fiche.dc.html et
 * Valide-Fiche-Lieu.dc.html), dessinée avec les pièces de l'app (kit.tsx, charts.tsx), comme Rêves / Sommeil / Croisées.
 * Ordre (choisi par la personne) : « En bref » (6 tuiles sur une ligne), la carte postale du lieu (modifiable sur place),
 * puis la mosaïque : ses visites (spirale), son climat (empreinte), ce que tu y ressens (nuage de mots), qui tu y croises
 * (orbite), ses lieux voisins (constellation), sa place dans ton monde (vrai lieu : poupées russes ; imaginaire : fil
 * d'Ariane et boussole ; véhicule : ses ports), les nuits qui y mènent (recette), ses rêves (cartes).
 * Calculs : src/stats/placeStats.ts.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { appStore } from '../../data/appStore';
import { placeSizeLabel, type Person, type Place, type PlaceRole, type PlaceTerrain } from '../../data/types';
import { effectiveParentId, placeAncestry } from '../../map/cluster';
import type { XNight } from '../../stats/crossStats';
import { LUCIDITY_SHORT, MOOD_COLORS, MOOD_LEVEL_IMAGES, type SDream } from '../../stats/dreamStats';
import { addDays, dayMs, MONTHS_SHORT, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import {
  bucketsOf,
  DAY,
  distBearing,
  dreamsAt,
  few,
  homeOf,
  measure,
  MEAS_KEYS,
  neighboursOf,
  peopleAt,
  prepPlaceDreams,
  placeStats,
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
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { PlaceEditor } from '../PlaceEditor';
import { PlaceIcon } from '../IconPicker';
import { CLARITY_LEVELS, colors, DREAM_COLORS, fonts, MOOD_GRID, SLEEP_QUALITY, WAKE_ENERGY } from '../theme';
import { circlePath, GOLD, KIND_COLORS, Stage, StageDot, StageText } from './charts';
import { Card, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, Pills, SmallCaps, useStats, type LegendItem } from './kit';
import { Mosaic } from './Mosaic';

const MUTE = colors.faint;
const DIM = '#5a5380';
const ROSE = '#e39aa8';
const GREEN = '#7fc7a8';
/** La couleur du lieu dans ses dessins (empreinte, poupées russes). */
const LIEU_C = '#f4b6d2';
const HAB_C = '#a9c1f2';
const DARK = '#1d1940';

export interface SheetCtxT {
  /**
   * La fiche d'un lieu, ou d'une personne (src/ui/stats/PersonSheetModules.tsx, qui réutilise d'ici « En bref », le nuage
   * de mots et les cartes des rêves). Une personne a la même forme qu'un lieu (`PPlace`, nature real / imag).
   */
  who: 'places' | 'people';
  e: PPlace;
  /** Le lieu enregistré (fiche d'un lieu seulement). */
  raw?: Place;
  /** Classement de la période (pour le rang) et les lieux / personnes d'un rêve. */
  st: PStat[];
  idsOf: (d: PDream) => string[];
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  /** Rêves de la période, de ce lieu sur la période, de ce lieu depuis toujours, de ce lieu sur la période d'avant. */
  cur: PDream[];
  here: PDream[];
  allHere: PDream[];
  prevDreams: PDream[] | null;
  places: Map<string, PPlace>;
  rawById: Map<string, Place>;
  people: Map<string, Person>;
  home: PPlace | null;
  phone: boolean;
  open: (title: string, ids: string[]) => void;
  openDream: (id: string) => void;
}
export const SheetCtx = createContext<SheetCtxT | null>(null);
export const useSheet = () => useContext(SheetCtx)!;
const isP = (s: SheetCtxT) => s.who === 'people';
type W = { w: number };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const kmTxt = (km: number) => (km < 1 ? 'moins d’1 km' : `${Math.round(km).toLocaleString('fr-FR')} km`);
const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
const dirOf = (b: number) => DIRS[Math.round(b / 45) % 8];
const REL: Record<string, string> = { in: 'Dans', north: 'Au nord de', south: 'Au sud de', east: 'À l’est de', west: 'À l’ouest de', near: 'Près de' };
const KIND_L = { real: 'Lieu réel', imag: 'Lieu imaginaire', veh: 'Véhicule' };
const TERR_L: Record<PlaceTerrain, string> = { land: 'Terre', island: 'Île', water: 'Eau', shore: 'Rivage' };
const ROLES: [PlaceRole, string][] = [
  ['home', 'Chez moi'],
  ['old', 'Ancien chez moi'],
  ['regular', 'Lieu régulier'],
  ['passage', 'De passage'],
];
const hash = (s: string) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
const dstr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const dshort = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
const span = (j: number) => (j < 45 ? `${j} jours` : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
const ago = (t: number, today: string) => {
  const j = Math.round((dayMs(today) - t) / DAY);
  return j <= 0 ? 'aujourd’hui' : j === 1 ? 'hier' : `il y a ${span(j)}`;
};
/** « La plage » → « de la plage », « Le lycée » → « du lycée », « Les bois » → « des bois », « Orléans » → « d’Orléans ». */
export function deName(name: string): string {
  if (/^la /i.test(name)) return `de la ${name.slice(3)}`;
  if (/^le /i.test(name)) return `du ${name.slice(3)}`;
  if (/^les /i.test(name)) return `des ${name.slice(4)}`;
  if (/^l['’]/i.test(name)) return `de l’${name.slice(2)}`;
  if (/^[aeiouyàâéèêëîïôöûüh]/i.test(name)) return `d’${name}`;
  return `de ${name}`;
}
const level = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
const moodColor = (m: number | null) => (m === null ? DIM : MOOD_COLORS[level(m)]);

/** Les mots d'une mesure de l'empreinte (les mêmes que dans les formulaires). */
const MEAS_L: Record<MeasKey, { lab: string; word: (v: number) => string }> = {
  mood: { lab: 'Humeur du rêve', word: (v) => MOOD_GRID.find((g) => g.level === level(v))?.label ?? '' },
  lucid: { lab: 'Lucidité', word: (v) => LUCIDITY_SHORT[level(v)] },
  clarity: { lab: 'Clarté', word: (v) => CLARITY_LEVELS[Math.max(0, Math.min(4, Math.round(v) - 1))].label },
  wakeMood: { lab: 'Humeur au réveil', word: (v) => MOOD_GRID.find((g) => g.level === level(v))?.label ?? '' },
  energy: { lab: 'Énergie au réveil', word: (v) => WAKE_ENERGY[Math.max(0, Math.min(4, Math.round(v) - 1))].label },
  quality: { lab: 'Qualité de la nuit', word: (v) => SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(v) - 1))].label },
};

/** Une petite étiquette sur fond sombre, centrée sur (x, y) d'une scène. */
function StageChip(props: { x: number; y: number; s: number; children: ReactNode; color?: string; bg?: string; border?: string; size?: number; serif?: boolean; bold?: boolean }) {
  const w = 220;
  const size = props.size ?? 13;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: props.x * props.s - w / 2, top: props.y * props.s - size * 0.8 - 2, width: w, alignItems: 'center' }}>
      <View style={{ backgroundColor: props.bg ?? colors.paper, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1, borderWidth: props.border ? 1 : 0, borderColor: props.border }}>
        <Text numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.25, color: props.color ?? colors.muted, fontFamily: props.serif ? fonts.display : props.bold ? fonts.bodySemi : fonts.body }}>
          {props.children}
        </Text>
      </View>
    </View>
  );
}

/** Pose les étiquettes autour de points (sans chevauchement si possible), comme dans la maquette. */
function placeLabels(W: number, H: number, pts: { x: number; y: number; s: number; a: number; txt: string }[], extra: number[][] = []) {
  const boxes = [...extra, ...pts.map((p) => [p.x - p.s / 2 - 2, p.y - p.s / 2 - 2, p.x + p.s / 2 + 2, p.y + p.s / 2 + 2])];
  const hit = (b: number[]) => b[0] < 4 || b[2] > W - 4 || b[1] < 2 || b[3] > H - 2 || boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  return pts.map((p) => {
    const w = p.txt.length * 6.4 + 6;
    const h = 16;
    const d = p.s / 2 + 6;
    const sa = Math.sin(p.a);
    const ca = -Math.cos(p.a);
    const cands = [
      [p.x + sa * d + (sa > 0.35 ? w / 2 : sa < -0.35 ? -w / 2 : 0), p.y + ca * (d + 6)],
      [p.x + d + w / 2, p.y],
      [p.x - d - w / 2, p.y],
      [p.x, p.y - d - 9],
      [p.x, p.y + d + 9],
      [p.x + d + w / 2, p.y - 14],
      [p.x - d - w / 2, p.y - 14],
      [p.x + d + w / 2, p.y + 14],
      [p.x - d - w / 2, p.y + 14],
    ];
    let best: [number, number, number[]] | null = null;
    for (const [lx, ly] of cands) {
      const b = [lx - w / 2, ly - h / 2, lx + w / 2, ly + h / 2];
      if (!hit(b)) {
        best = [lx, ly, b];
        break;
      }
    }
    if (!best) {
      const [lx, ly] = cands[0];
      const x2 = Math.max(4 + w / 2, Math.min(W - 4 - w / 2, lx));
      best = [x2, ly, [x2 - w / 2, ly - h / 2, x2 + w / 2, ly + h / 2]];
    }
    boxes.push(best[2]);
    return { x: best[0], y: best[1], txt: p.txt };
  });
}

// =============================================================================================
// En bref
// =============================================================================================

export function SheetKpis() {
  const s = useSheet();
  const k = sheetKpis(s.e, s.cur, s.prevDreams, s.st, s.idsOf);
  const pn = previousName(s.kind, s.prev);
  const dl = k.prevN === null ? null : k.n > k.prevN ? { text: `▲ ${k.n - k.prevN} vs ${pn}`, color: GREEN } : k.n < k.prevN ? { text: `▼ ${k.prevN - k.n} vs ${pn}`, color: ROSE } : { text: `= vs ${pn}`, color: MUTE };
  const tiles: { title: string; value: string; image: AppIconName; small?: boolean; sub: string; delta?: { text: string; color: string } | null }[] = [
    { title: isP(s) ? 'RÊVES ENSEMBLE' : 'RÊVES ICI', value: String(k.n), image: 'stat-reves-avec', sub: s.kind === 'all' ? 'depuis le début' : 'sur la période', delta: dl },
    { title: 'PART DE TES RÊVES', value: k.share === null ? '—' : pct(k.share), image: 'stat-part', sub: `${k.n} sur ${k.total}` },
    { title: 'RANG', image: 'stat-rang', value: k.rank ? `${k.rank}${k.rank === 1 ? (isP(s) ? 're' : 'er') : 'e'}` : '—', sub: `sur ${isP(s) ? plural(k.ranked, 'personne croisée', 'personnes croisées') : plural(k.ranked, 'lieu rêvé', 'lieux rêvés')}` },
    { title: 'PREMIÈRE FOIS', image: 'stat-premiere-fois', value: k.first === null ? '—' : dshort(k.first, s.today), small: true, sub: k.first === null ? 'jamais rêvé' : ago(k.first, s.today) },
    { title: 'DERNIÈRE FOIS', image: 'stat-derniere-fois', value: k.last === null ? '—' : dshort(k.last, s.today), small: true, sub: k.last === null ? '' : ago(k.last, s.today) },
    { title: 'RYTHME', image: 'stat-rythme', value: k.meanGap === null ? '—' : isP(s) ? `~${k.meanGap} j` : plural(k.meanGap, 'jour', 'jours'), sub: k.meanGap === null ? 'rêvé une seule fois' : `${isP(s) ? '' : 'en moyenne '}entre deux rêves ; plus long silence : ${span(k.maxGap!)}` },
  ];
  return (
    <View style={styles.kpis} testID={isP(s) ? 'person-sheet-kpis' : 'place-sheet-kpis'}>
      {tiles.map((t) => (
        <View key={t.title} style={[styles.kpi, { flexBasis: s.phone ? '45%' : '14%' }]}>
          <SmallCaps>{t.title}</SmallCaps>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppIcon name={t.image} size={30} />
            <Text style={[styles.kpiValue, { flexShrink: 1 }, t.small && { fontSize: 22, lineHeight: 28 }]} numberOfLines={1}>
              {t.value}
            </Text>
          </View>
          {!!t.sub && (
            <Txt faint size={14}>
              {t.sub}
            </Txt>
          )}
          {!!t.delta && (
            <Txt size={14} style={{ color: t.delta.color }}>
              {t.delta.text}
            </Txt>
          )}
        </View>
      ))}
    </View>
  );
}

// =============================================================================================
// La carte postale (en-tête modifiable)
// =============================================================================================

const BLOB: [number, number, number, number][] = [
  [48, 52, 44, 56],
  [60, 40, 52, 48],
  [42, 58, 60, 40],
  [55, 45, 40, 60],
];

/** La médaille : le dessin du lieu sur ses taches d'aquarelle (aucune tache sans couleur), dans un cercle d'or. */
function Medal(props: { icon: string; cols: string[]; id: string }) {
  const spots = [
    [40, 46],
    [62, 36],
    [46, 70],
    [66, 64],
  ];
  const cid = `medal-${props.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={{ width: 136, height: 136 }}>
      <Svg width={136} height={136} viewBox="0 0 220 220" style={StyleSheet.absoluteFill}>
        <Circle cx={110} cy={110} r={104} fill="#100e22" fillOpacity={0.55} stroke={GOLD} strokeOpacity={0.6} strokeWidth={1.5} />
        <Circle cx={110} cy={110} r={96} fill="none" stroke={GOLD} strokeOpacity={0.35} strokeWidth={6} strokeDasharray="1 5.2" />
        <Path d="M110,2L114,18L110,14L106,18ZM110,218L106,202L110,206L114,202ZM2,110L18,106L14,110L18,114ZM218,110L202,114L206,110L202,106Z" fill={GOLD} fillOpacity={0.85} />
      </Svg>
      <Svg width={108} height={108} viewBox="0 0 108 108" style={{ position: 'absolute', left: 14, top: 14 }}>
        <Defs>
          <ClipPath id={`${cid}-c`}>
            <Circle cx={54} cy={54} r={54} />
          </ClipPath>
          {props.cols.slice(0, 4).map((c, i) => (
            <RadialGradient key={i} id={`${cid}-g${i}`} cx="45%" cy="45%" r="50%">
              <Stop offset="0" stopColor={c} stopOpacity={0.9} />
              <Stop offset="0.5" stopColor={c} stopOpacity={0.6} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <G clipPath={`url(#${cid}-c)`}>
          <Circle cx={54} cy={54} r={54} fill={DARK} />
          {props.cols.slice(0, 4).map((_, i) => {
            const sz = (1 - i * 0.16) * 118;
            return <Ellipse key={i} cx={(spots[i][0] / 100) * 108} cy={(spots[i][1] / 100) * 108} rx={sz / 2} ry={(sz * 0.84) / 2} fill={`url(#${cid}-g${i})`} />;
          })}
        </G>
      </Svg>
      <View style={{ position: 'absolute', left: 44, top: 44 }} pointerEvents="none">
        <PlaceIcon name={props.icon} size={48} color="#fffaf0" />
      </View>
    </View>
  );
}

export function Chip(props: { label: string; on?: boolean; onPress: () => void; small?: boolean; image?: AppIconName; testID?: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!props.on }}
      testID={props.testID}
      style={({ hovered }: PressState) => [styles.chip, props.on ? styles.chipOn : hovered && { backgroundColor: colors.surfaceHover }]}
    >
      {!!props.image && <AppIcon name={props.image} size={18} />}
      <Text style={[styles.chipText, props.small && { fontSize: 12 }, props.on && { color: colors.accentText }]}>{props.label}</Text>
    </Pressable>
  );
}

export function EditRow(props: { label: string; children: ReactNode; note?: string; noteGold?: boolean; phone: boolean }) {
  return (
    <View style={[styles.editRow, props.phone && { flexDirection: 'column', alignItems: 'flex-start', gap: 6 }]}>
      <Text style={styles.editLabel}>{props.label}</Text>
      <View style={styles.editOpts}>
        {props.children}
        {!!props.note && <Text style={[styles.editNote, props.noteGold && { color: GOLD, fontStyle: 'normal', fontFamily: fonts.body, fontSize: 14 }]}>{props.note}</Text>}
      </View>
    </View>
  );
}

/** Icônes dessinées de la nature d'un lieu (les mêmes que dans le formulaire). */
const NATURE_IMG = { real: 'lieu-reel', imag: 'imaginaire', veh: 'vehicule' } as const;
/** Icônes dessinées de « Dans ta vie » (commande n° 4). */
const ROLE_IMG: Record<PlaceRole, AppIconName> = { home: 'chez-moi', old: 'ancien-chez-moi', regular: 'lieu-regulier', passage: 'de-passage' };

const savePlace = (id: string, fields: Partial<Place>) => appStore.save('places', id, fields);

/** Choisir « Chez moi » : l'ancien « chez moi » devient « Ancien chez moi » (un seul centre des distances). */
function setRole(id: string, role: PlaceRole) {
  if (role === 'home') for (const p of appStore.list('places')) if (p.id !== id && !p.deleted && p.role === 'home') savePlace(p.id, { role: 'old' });
  savePlace(id, { role });
}

function Postcard() {
  const s = useSheet();
  const p = s.raw!;
  const kind = s.e.kind;
  const terrain: PlaceTerrain = p.terrain ?? 'land';
  const role: PlaceRole = p.role ?? 'passage';
  const isHome = kind === 'real' && role === 'home';
  // Le centre des distances (marqué « Chez moi », sinon celui choisi dans « Tout »).
  const isCenter = isHome || s.home?.id === p.id;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(p.name);
  const [editor, setEditor] = useState<null | { change?: 'real' | 'dream' | 'vehicle' }>(null);
  useEffect(() => setName(p.name), [p.id, p.name]);

  // Palette : les couleurs de ses rêves (les plus fréquentes d'abord), complétée par celles des formulaires.
  const cnt = new Map<string, number>();
  s.allHere.forEach((d) => d.colors.forEach((c) => cnt.set(c, (cnt.get(c) ?? 0) + 1)));
  const dreamCols = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const pal = [...new Set([...(p.stainColor ? [p.stainColor] : []), ...dreamCols, ...DREAM_COLORS.map((c) => c.hex)])].slice(0, 5);
  const stainCols = p.stainColor ? [p.stainColor, p.stainColor, p.stainColor, p.stainColor] : dreamCols;

  const parent = (() => {
    const id = effectiveParentId(p, (x) => s.rawById.get(x));
    return id ? s.rawById.get(id) : undefined;
  })();
  const relTo = p.relation ? s.rawById.get(p.relation.placeId) : undefined;
  const routeTxt = p.route ? `${s.rawById.get(p.route.fromId)?.name ?? '?'} → ${s.rawById.get(p.route.toId)?.name ?? '?'}` : '';
  const dist = isCenter ? null : s.home && s.e.lat !== undefined && s.e.lon !== undefined && s.home.lat !== undefined && s.home.lon !== undefined ? distBearing({ lat: s.home.lat, lon: s.home.lon }, { lat: s.e.lat, lon: s.e.lon }) : null;
  const town = [p.admin?.city ?? p.admin?.district, p.admin?.county ?? p.admin?.state].filter(Boolean).join(', ') || (p.address ?? '').split(',').slice(1, 3).join(',').trim();
  const where =
    kind === 'veh'
      ? routeTxt
        ? `Trajet : ${routeTxt}`
        : 'Voyage sans trajet'
      : kind === 'real'
        ? [town, isCenter ? 'c’est chez toi' : dist ? `${kmTxt(dist.km)} ${dirOf(dist.bearing)} de chez toi` : ''].filter(Boolean).join(' · ')
        : relTo && p.parentId === undefined
          ? `${REL[p.relation!.dir]} « ${relTo.name} »`
          : parent
            ? `Dans « ${parent.name} »`
            : 'Dans les Terres rêvées';
  const whereNote = kind === 'real' ? town || p.address || '' : kind === 'veh' ? routeTxt || 'aucun' : relTo && p.parentId === undefined ? `${REL[p.relation!.dir].toLowerCase()} ${relTo.name}` : parent ? `dans ${parent.name}` : 'Terres rêvées';
  const badges = [
    ...(kind === 'real' && role !== 'passage' ? [{ txt: ROLES.find((r) => r[0] === role)![1], color: isHome ? GOLD : '#cbbdfa', image: ROLE_IMG[role] }] : []),
    { txt: plural(s.allHere.length, 'rêve en tout', 'rêves en tout'), color: colors.text },
    ...(s.e.first !== null ? [{ txt: `depuis le ${dstr(s.e.first)}`, color: colors.text }] : []),
  ];
  const sizes = Array.from({ length: 13 }, (_, i) => 1 + i / 2);
  const toMode = { real: 'real', imag: 'dream', veh: 'vehicle' } as const;

  return (
    <View style={{ gap: 12 }} testID="place-postcard">
      <View style={styles.postcard}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="pc-glow" cx="80%" cy="20%" r="45%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.08} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <G>
            <Path d="M0,0H4000V4000H0Z" fill="url(#pc-glow)" />
          </G>
        </Svg>
        <View style={[styles.pcTop, s.phone && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <Medal icon={p.icon} cols={stainCols} id={p.id} />
          <View style={{ flex: 1, minWidth: 0, gap: 4, alignSelf: 'stretch', justifyContent: 'center' }}>
            <Text style={styles.nameLabel}>NOM DU LIEU</Text>
            <TextInput
              value={name}
              onChangeText={(t) => {
                setName(t);
                if (t.trim()) savePlace(p.id, { name: t.trim() });
              }}
              onBlur={() => setName(p.name)}
              accessibilityLabel="Nom du lieu"
              style={[styles.nameInput, s.phone && { fontSize: 28 }]}
              testID="place-sheet-name"
            />
            <Text style={[styles.kindTxt, { color: KIND_COLORS[kind] }]}>
              {`${KIND_L[kind]}${kind !== 'veh' ? ' · ' + TERR_L[terrain] : ''} · ${placeSizeLabel(p.size)}`.toUpperCase()}
            </Text>
            {!!where && <Txt size={14}>{where}</Txt>}
          </View>
        </View>
        <View style={styles.pcBottom}>
          {badges.map((b) => (
            <View key={b.txt} style={[styles.badge, { borderColor: b.color + '66' }]}>
              {'image' in b && !!b.image && <AppIcon name={b.image} size={16} />}
              <Text style={[styles.badgeText, { color: b.color }]}>{b.txt}</Text>
            </View>
          ))}
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => setEdit(!edit)} accessibilityRole="button" accessibilityState={{ expanded: edit }} testID="place-sheet-edit" style={[styles.editBtn, edit && styles.editBtnOn]}>
            {!edit && <AppIcon name="modifier" size={18} />}
            <Text style={[styles.editBtnText, edit && { color: colors.accentText }]}>{edit ? 'Fermer' : 'Modifier'}</Text>
          </Pressable>
        </View>
      </View>

      {edit && (
        <View style={styles.editPanel} testID="place-sheet-panel">
          <EditRow label="NATURE" phone={s.phone}>
            {(
              [
                ['real', 'Réel'],
                ['imag', 'Imaginaire'],
                ['veh', 'Véhicule'],
              ] as const
            ).map(([k, l]) => (
              <Chip key={k} label={l} image={NATURE_IMG[k]} on={kind === k} onPress={() => k !== kind && setEditor({ change: toMode[k] })} testID={`place-nature-${k}`} />
            ))}
          </EditRow>
          <EditRow label="TERRE OU EAU" phone={s.phone} note={kind === 'veh' ? 'un véhicule voyage : ni terre ni eau' : ''}>
            {kind !== 'veh' &&
              (Object.keys(TERR_L) as PlaceTerrain[]).map((t) => <Chip key={t} label={TERR_L[t]} on={terrain === t} onPress={() => savePlace(p.id, { terrain: t })} testID={`place-terrain-${t}`} />)}
          </EditRow>
          <EditRow label="TAILLE SUR LA CARTE" phone={s.phone} note={placeSizeLabel(p.size)} noteGold>
            <AppIcon name="taille-petite" size={22} />
            {sizes.map((lv) => {
              const d = 6 + (lv - 1) * 2.6;
              return (
                <Pressable
                  key={lv}
                  onPress={() => savePlace(p.id, { size: lv })}
                  accessibilityRole="button"
                  accessibilityLabel={placeSizeLabel(lv)}
                  accessibilityState={{ selected: lv === p.size }}
                  style={[{ width: d + 10, height: d + 10, borderRadius: (d + 10) / 2, alignItems: 'center', justifyContent: 'center' }, lv === p.size && { borderWidth: 1.5, borderColor: GOLD }]}
                >
                  <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: lv <= p.size ? GOLD : colors.border }} />
                </Pressable>
              );
            })}
            <AppIcon name="taille-grande" size={22} />
          </EditRow>
          <EditRow
            label="DANS TA VIE"
            phone={s.phone}
            note={kind !== 'real' ? 'seulement pour un lieu réel' : isHome ? 'les distances partent d’ici' : role === 'old' ? 'on peut mesurer depuis ici aussi' : ''}
          >
            {kind === 'real' && ROLES.map(([r, l]) => <Chip key={r} label={l} image={ROLE_IMG[r]} on={role === r} onPress={() => setRole(p.id, r)} testID={`place-role-${r}`} />)}
          </EditRow>
          <EditRow label={kind === 'real' ? 'ADRESSE' : kind === 'veh' ? 'TRAJET' : 'OÙ SE TROUVE-T-IL'} phone={s.phone}>
            <Chip label="Changer" small onPress={() => setEditor({})} testID="place-sheet-where" />
            <Text style={styles.whereNote} numberOfLines={2}>
              {whereNote}
            </Text>
          </EditRow>
          <EditRow label="TACHE SUR LA CARTE" phone={s.phone} note={p.stainColor ? 'couleur fixée' : 'tes couleurs de rêve'}>
            <Chip label="Automatique" on={!p.stainColor} onPress={() => savePlace(p.id, { stainColor: null })} testID="place-stain-auto" />
            {pal.map((c, i) => {
              const [a, b, cc, dd] = BLOB[i % 4];
              const on = p.stainColor === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => savePlace(p.id, { stainColor: c })}
                  accessibilityRole="button"
                  accessibilityLabel="Fixer cette couleur"
                  accessibilityState={{ selected: on }}
                  style={{ width: 26, height: 22, backgroundColor: c, borderTopLeftRadius: a / 4, borderTopRightRadius: b / 4, borderBottomRightRadius: cc / 4, borderBottomLeftRadius: dd / 4, borderWidth: on ? 2 : 1, borderColor: on ? '#fffaf0' : '#100e22' }}
                />
              );
            })}
          </EditRow>
        </View>
      )}
      <Phrase>{edit ? 'Tout se modifie ici, sans quitter la page.' : `La tache = ${p.stainColor ? 'la couleur fixée' : 'les couleurs de tes rêves dans ce lieu'}. « Modifier » ouvre les réglages ; le nom se change directement.`}</Phrase>
      <PlaceEditor visible={!!editor} placeId={p.id} changeMode={editor?.change} onClose={() => setEditor(null)} />
    </View>
  );
}

// =============================================================================================
// Les modules
// =============================================================================================

const MOOD_LEGEND: LegendItem = { label: 'couleur = humeur', colors: MOOD_COLORS };

/** Ses visites dans le temps — spirale. */
function VisitsModule({ w }: W) {
  const s = useSheet();
  const W0 = 540;
  const H = 520;
  const cx = 270;
  const cy = 262;
  const k = s.kind;
  const turn = k === '30' ? 7 * DAY : k === 'all' ? 365.25 * DAY : 30.44 * DAY;
  // Sur « Tout », un tour = une année qui commence le 1er janvier (les saisons tombent toujours au même endroit).
  const t0 = k === 'all' ? dayMs(`${s.range.start.slice(0, 4)}-01-01`) : dayMs(s.range.start);
  const tEnd = Math.min(dayMs(s.range.end), dayMs(s.today)) + DAY;
  const tot = Math.max(DAY, tEnd - t0);
  const turns = Math.max(1, tot / turn);
  const pos = (t: number) => {
    const u = (t - t0) / turn;
    const a = u * Math.PI * 2;
    const r = 66 + (u / turns) * 158;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r, a];
  };
  const pts: string[] = [];
  for (let i = 0; i <= 420; i++) {
    const [x, y] = pos(t0 + (tot * i) / 420);
    pts.push(`${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const WD = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const around: [number, string][] =
    k === '30'
      ? WD.map((_, i) => [i / 7, WD[(new Date(t0).getUTCDay() + i) % 7]])
      : k === 'all'
        ? [
            [34 / 365, 'hiver'],
            [125 / 365, 'printemps'],
            [217 / 365, 'été'],
            [308 / 365, 'automne'],
          ]
        : [
            [7 / 30.44, 'le 8'],
            [14 / 30.44, 'le 15'],
            [22 / 30.44, 'le 23'],
          ];
  const marks: [number, string][] = [];
  if (k === '30') for (let i = 0; i < 5; i++) {
    const d = addDays(s.range.start, i * 7);
    if (dayMs(d) < tEnd) marks.push([dayMs(d), `${Number(d.slice(8))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`]);
  }
  else if (k === 'all') for (let y = Number(s.range.start.slice(0, 4)); y <= Number(s.today.slice(0, 4)); y++) marks.push([dayMs(`${y}-01-01`), String(y)]);
  else bucketsOf(k, s.range, s.today).forEach((b, i) => (k !== '1a' || i % 3 === 0) && marks.push([dayMs(b.start), b.lab]));
  const big = s.here.length > 120;
  const sz = big ? 12 : 16;
  return (
    <Card testID="mod-sheet-visits">
      <ModuleHead title="Ses visites dans le temps" form="spirale" />
      <Legend
        items={[
          { label: `un tour = ${k === '30' ? 'une semaine' : k === 'all' ? 'une année' : 'un mois'}`, color: '#2a2452' },
          MOOD_LEGEND,
          { label: 'cœur clair = lucide', color: '#f3e7c4', round: true },
        ]}
      />
      <Stage w={w} W={W0} H={H} testID="sheet-spiral" svg={<Path d={pts.join('')} fill="none" stroke="#221d42" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" />}>
        {(sc) => (
          <>
            {around.map(([fr, l]) => {
              const a = fr * Math.PI * 2;
              return (
                <StageText key={l} x={cx + Math.sin(a) * 250} y={cy - Math.cos(a) * 242} s={sc} width={90} size={15} color={MUTE} italic>
                  {l}
                </StageText>
              );
            })}
            {marks.map(([t, l]) => {
              const [x, y] = pos(t);
              return (
                <StageChip key={l} x={x} y={y} s={sc}>
                  {l}
                </StageChip>
              );
            })}
            {s.here.map((d) => {
              const [x, y] = pos(d.t + DAY / 2);
              return (
                <StageDot
                  key={d.id}
                  x={x}
                  y={y}
                  s={sc}
                  size={sz}
                  color={moodColor(d.mood)}
                  border={1.5}
                  fill={colors.paper}
                  label={`${dstr(d.t)}${d.lucid ? ' · lucide' : ''}`}
                  onPress={() => s.openDream(d.id)}
                >
                  {!!d.lucid && <View style={{ width: sz * 0.42, height: sz * 0.42, borderRadius: sz, backgroundColor: '#f3e7c4' }} />}
                </StageDot>
              );
            })}
            <StageText x={cx} y={cy - 10} s={sc} size={40} color={colors.text} serif width={120}>
              {s.here.length}
            </StageText>
            <StageText x={cx} y={cy + 22} s={sc} size={14} color={MUTE} width={120}>
              {s.here.length > 1 ? 'rêves' : 'rêve'}
            </StageText>
          </>
        )}
      </Stage>
      <Phrase>
        {!s.here.length
          ? 'Pas rêvé sur cette période.'
          : k === 'all'
            ? 'Le temps s’enroule autour du lieu : les rêves d’une même saison s’alignent d’une année à l’autre.'
            : k === '30'
              ? 'Un tour par semaine : les rêves d’un même jour de la semaine s’alignent.'
              : 'Un tour par mois : les rêves d’un même moment du mois s’alignent.'}
      </Phrase>
    </Card>
  );
}

/** Son climat — empreinte (ce lieu comparé à tous tes rêves). */
function ClimateModule({ w }: W) {
  const s = useSheet();
  const W0 = 540;
  const H = 480;
  const cx = 270;
  const cy = 244;
  const R = 160;
  const N = MEAS_KEYS.length;
  const pt = (i: number, r: number) => [cx + Math.sin((i / N) * Math.PI * 2) * r, cy - Math.cos((i / N) * Math.PI * 2) * r];
  const hereM = MEAS_KEYS.map((k) => measure(k, s.here));
  const curM = MEAS_KEYS.map((k) => measure(k, s.cur));
  const poly = (ms: typeof hereM) => ms.map((m, i) => pt(i, R * Math.max(0.03, m?.norm ?? 0)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const diffs = MEAS_KEYS.map((k, i) => ({ k, d: hereM[i] && curM[i] ? hereM[i]!.norm - curM[i]!.norm : 0 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return (
    <Card testID="mod-sheet-climate">
      <ModuleHead title="Son climat" form="empreinte" />
      <Legend
        items={[
          { label: `ce lieu (${s.here.length})`, color: LIEU_C },
          { label: `tous tes rêves (${s.cur.length})`, color: HAB_C },
        ]}
      />
      <Stage
        w={w}
        W={W0}
        H={H}
        testID="sheet-radar"
        svg={
          <G>
            {[0.25, 0.5, 0.75, 1].map((q) => (
              <Polygon key={q} points={MEAS_KEYS.map((_, j) => pt(j, R * q).join(',')).join(' ')} fill="none" stroke={colors.borderSoft} strokeWidth={1.3} />
            ))}
            {MEAS_KEYS.map((_, j) => (
              <Path key={j} d={`M${cx},${cy}L${pt(j, R).join(',')}`} stroke={colors.borderSoft} strokeWidth={1.3} />
            ))}
            <Polygon points={poly(curM)} fill={HAB_C} fillOpacity={0.22} stroke={HAB_C} strokeWidth={3} strokeLinejoin="round" />
            {s.here.length > 0 && <Polygon points={poly(hereM)} fill={LIEU_C} fillOpacity={0.22} stroke={LIEU_C} strokeWidth={3} strokeLinejoin="round" />}
          </G>
        }
      >
        {(sc) =>
          MEAS_KEYS.map((k, i) => {
            const [x, y] = pt(i, R + 40);
            const h = hereM[i];
            const c = curM[i];
            const up = h && c ? h.norm - c.norm : 0;
            const flat = Math.abs(up) < 0.05;
            return (
              <View key={k} style={StyleSheet.absoluteFill} pointerEvents="none">
                <StageText x={x} y={y - 11} s={sc} size={14} color={colors.muted} width={150}>
                  {MEAS_L[k].lab}
                </StageText>
                <StageText x={x} y={y + 10} s={sc} size={14} color={!h || flat ? colors.text : up > 0 ? GREEN : ROSE} italic width={150}>
                  {h ? `${flat ? '' : up > 0 ? '▲ ' : '▼ '}${MEAS_L[k].word(h.avg)}` : '—'}
                </StageText>
              </View>
            );
          })
        }
      </Stage>
      <Hint>▲ plus haut, ▼ plus bas que d’habitude. Plus la forme est grande, plus la mesure est haute.</Hint>
      <Phrase>
        {few(s.here.length)
          ? 'Peu de rêves : l’empreinte se dessinera avec le temps.'
          : diffs[0].d
            ? `Ce qui le distingue le plus : ${MEAS_L[diffs[0].k].lab.toLowerCase()} ${diffs[0].d > 0 ? 'plus haute' : 'plus basse'} que d’habitude.`
            : ''}
      </Phrase>
    </Card>
  );
}

const WORD_C: Record<WordKind, string> = { emo: '#cbbdfa', tags: GOLD, genre: GREEN };
const WORD_OPTS: { value: 'all' | WordKind; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'emo', label: 'Émotions' },
  { value: 'tags', label: 'Étiquettes' },
  { value: 'genre', label: 'Genres et types' },
];

/** Ce que tu y ressens — nuage de mots (émotions, étiquettes, genres et types). */
export function WordsModule(_: W) {
  const s = useSheet();
  const [show, setShow] = useState<'all' | WordKind>('all');
  const all = sheetWords(s.here, s.cur, show);
  const items = [...all]
    .sort((a, b) => b.n - a.n)
    .slice(0, 26)
    .sort((a, b) => hash(a.w + s.e.id) - hash(b.w + s.e.id));
  const mx = Math.max(1, ...items.map((x) => x.n));
  const top = [...all].sort((a, b) => b.r * Math.min(1, b.n / 2) - a.r * Math.min(1, a.n / 2))[0];
  const has = (x: { w: string; kind: WordKind }) => (d: PDream) => (x.kind === 'emo' ? d.emos : x.kind === 'tags' ? d.tags : [...d.genres, ...d.types]).includes(x.w);
  return (
    <Card testID="mod-sheet-words">
      <ModuleHead title={isP(s) ? 'Ce que tu ressens avec elle·lui' : 'Ce que tu y ressens'} form="nuage de mots" />
      <Pills label="montrer" value={show} onChange={setShow} options={WORD_OPTS} testID="sheet-words" strong />
      <Legend
        items={[
          { label: 'émotions', color: WORD_C.emo, round: true },
          { label: 'étiquettes', color: WORD_C.tags, round: true },
          { label: 'genres, types', color: WORD_C.genre, round: true },
          { label: 'souligné = bien plus qu’ailleurs', color: GOLD, line: 'solid' },
        ]}
      />
      {!items.length ? (
        <Empty>Pas de mots sur cette période.</Empty>
      ) : (
        <View style={styles.cloud} testID="sheet-cloud">
          {items.map((x) => {
            const typical = x.r >= 1.5;
            return (
              <Pressable key={x.kind + x.w} onPress={() => s.open(`${s.e.name} · ${x.w}`, s.here.filter(has(x)).map((d) => d.id))} accessibilityLabel={`${x.w} · ${plural(x.n, 'rêve', 'rêves')}`}>
                <Text
                  style={{
                    fontSize: 14 + Math.sqrt(x.n / mx) * 26,
                    lineHeight: (14 + Math.sqrt(x.n / mx) * 26) * 1.25,
                    color: WORD_C[x.kind],
                    opacity: 0.55 + Math.min(1, x.n / mx) * 0.45,
                    fontFamily: typical ? fonts.displayItalic : fonts.body,
                    textDecorationLine: typical ? 'underline' : 'none',
                    textDecorationColor: GOLD + '66',
                  }}
                >
                  {x.w}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Phrase>{top && top.n >= 2 && top.r >= 1.5 ? `« ${top.w} » est le mot ${deName(s.e.name)} : ${fmt1(top.r)} fois plus qu’ailleurs.` : items.length ? `Taille = combien de fois ; en italique souligné = typique ${isP(s) ? 'de vos rêves ensemble' : 'de ce lieu'}.` : ''}</Phrase>
    </Card>
  );
}

/** Qui tu y croises — orbite. */
function PeopleModule({ w }: W) {
  const s = useSheet();
  const W0 = 540;
  const H = 500;
  const cx = 270;
  const cy = 246;
  const RINGS = [90, 145, 196];
  const L = peopleAt(s.here, s.cur)
    .map((x) => ({ ...x, p: s.people.get(x.k) }))
    .filter((x): x is typeof x & { p: Person } => !!x.p && !x.p.deleted)
    .slice(0, 13);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const groups = [L.slice(0, 3), L.slice(3, 8), L.slice(8, 13)];
  const dots: { x: number; y: number; s: number; a: number; txt: string; it: (typeof L)[number] }[] = [];
  groups.forEach((g, ri) =>
    g.forEach((it, j) => {
      const a = (j / g.length) * Math.PI * 2 + ri * 0.5 + 0.3;
      dots.push({ x: cx + Math.sin(a) * RINGS[ri], y: cy - Math.cos(a) * RINGS[ri], s: 12 + Math.sqrt(it.n / mx) * 24, a, txt: `${short(it.p.name, 16)} · ${it.n}`, it });
    }),
  );
  const labels = placeLabels(W0, H, dots, [[cx - 70, cy - 14, cx + 70, cy + 14]]);
  const tap = (id: string, name: string) => s.open(`${s.e.name} · ${name}`, s.here.filter((d) => d.people.includes(id)).map((d) => d.id));
  return (
    <Card testID="mod-sheet-people">
      <ModuleHead title="Qui tu y croises" form="orbite" />
      <Legend
        items={[
          { label: 'vraie personne', color: KIND_COLORS.real, round: true },
          { label: 'imaginaire', color: KIND_COLORS.imag, round: true },
          { label: 'cercle du centre = le plus souvent ici' },
        ]}
      />
      <Stage
        w={w}
        W={W0}
        H={H}
        testID="sheet-orbit"
        svg={
          <G>
            {(
              [
                [222, '#1b1736'],
                [168, '#1e1a3c'],
                [117, '#211c42'],
                [62, '#17142f'],
              ] as const
            ).map(([r, c]) => (
              <Circle key={r} cx={cx} cy={cy} r={r} fill={c} />
            ))}
          </G>
        }
      >
        {(sc) => (
          <>
            {dots.map((d) => (
              <StageDot key={d.it.k} x={d.x} y={d.y} s={sc} size={d.s} color={d.it.p.real ? KIND_COLORS.real : KIND_COLORS.imag} label={`${d.it.p.name} · ${plural(d.it.n, 'rêve', 'rêves')} ici`} onPress={() => tap(d.it.k, d.it.p.name)} />
            ))}
            {labels.map((l, i) => (
              <StageText key={i} x={l.x} y={l.y} s={sc} size={13} color={colors.muted} width={160} onPress={() => tap(dots[i].it.k, dots[i].it.p.name)}>
                {l.txt}
              </StageText>
            ))}
            <StageText x={cx} y={cy} s={sc} size={18} color={colors.text} serif width={150}>
              {short(s.e.name, 18)}
            </StageText>
            {!L.length && (
              <StageText x={cx} y={cy + 40} s={sc} size={14} color={MUTE} italic width={300}>
                personne croisée ici sur la période
              </StageText>
            )}
          </>
        )}
      </Stage>
      <Phrase>{L[0] ? `${L[0].p.name} t’y accompagne le plus souvent (${plural(L[0].n, 'rêve', 'rêves')}).` : ''}</Phrase>
    </Card>
  );
}

/** Un lieu au centre et ses voisins autour (traits : doré épais = souvent ensemble). */
function Hub(props: { w: number; L: { e: PPlace; n: number }[]; center: 'star' | 'veh'; top?: string; testID: string }) {
  const s = useSheet();
  const W0 = 540;
  const H = 480;
  const cx = 270;
  const cy = 236;
  const rx = 178;
  const ry = 166;
  const N = props.L.length;
  const mx = Math.max(1, ...props.L.map((x) => x.n));
  const nodes = props.L.map((x, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, N)) * Math.PI * 2 + 0.2;
    const t = x.n / mx;
    return { x, a, px: cx + Math.cos(a) * rx, py: cy + Math.sin(a) * ry, cls: t > 0.6 ? 0 : t > 0.3 ? 1 : 2, sz: 16 + Math.sqrt(t) * 16 };
  });
  const tap = (e: PPlace) => s.open(`${s.e.name} + ${e.name}`, s.here.filter((d) => d.places.includes(e.id)).map((d) => d.id));
  return (
    <Stage
      w={props.w}
      W={W0}
      H={H}
      testID={props.testID}
      svg={
        <G>
          {nodes.map((n) => (
            <Path key={n.x.e.id} d={`M${cx},${cy}L${n.px.toFixed(1)},${n.py.toFixed(1)}`} stroke={[GOLD, '#cbbdfa', DIM][n.cls]} strokeWidth={[3.5, 2, 1.3][n.cls]} strokeOpacity={[0.95, 0.75, 0.7][n.cls]} strokeLinecap="round" />
          ))}
        </G>
      }
    >
      {(sc) => (
        <>
          {nodes.map((n) => {
            const side = Math.cos(n.a);
            const lx = cx + Math.cos(n.a) * (rx + n.sz / 2 + 10);
            const ly = cy + Math.sin(n.a) * (ry + n.sz / 2 + 8);
            const k = n.x.e.kind;
            return (
              <View key={n.x.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                {k === 'veh' ? (
                  <Pressable onPress={() => tap(n.x.e)} accessibilityLabel={n.x.e.name} style={{ position: 'absolute', left: n.px * sc - n.sz * 0.36, top: n.py * sc - n.sz * 0.36, width: n.sz * 0.72, height: n.sz * 0.72, backgroundColor: DARK, borderWidth: 1.5, borderColor: KIND_COLORS.veh, borderRadius: 2, transform: [{ rotate: '45deg' }] }} />
                ) : (
                  <StageDot x={n.px} y={n.py} s={sc} size={n.sz} shape="ring" border={1.5} fill={DARK} color={KIND_COLORS[k]} label={n.x.e.name} onPress={() => tap(n.x.e)} />
                )}
                <StageText x={lx} y={ly} s={sc} anchor={side > 0.25 ? 'start' : side < -0.25 ? 'end' : 'middle'} width={sc < 0.8 ? 100 : 160} size={13} color={colors.text} lines={2} onPress={() => tap(n.x.e)}>
                  {`${n.x.e.name} · ${n.x.n}`}
                </StageText>
              </View>
            );
          })}
          {props.center === 'star' ? (
            <StageDot x={cx} y={cy} s={sc} size={50} shape="star" color={GOLD} label={s.e.name} />
          ) : (
            <View style={{ position: 'absolute', left: cx * sc - 20, top: cy * sc - 20, width: 40, height: 40, backgroundColor: KIND_COLORS.veh, borderRadius: 5, borderWidth: 3, borderColor: colors.paper, transform: [{ rotate: '45deg' }] }} />
          )}
          <StageChip x={cx} y={cy + (props.center === 'star' ? 38 : 40)} s={sc} color={props.center === 'star' ? GOLD : KIND_COLORS.veh} border={colors.borderSoft} size={15} serif>
            {short(s.e.name, 24)}
          </StageChip>
          {!!props.top && (
            <StageText x={cx} y={14} s={sc} size={13} color={MUTE} italic width={500}>
              {props.top}
            </StageText>
          )}
          {!N && (
            <StageText x={cx} y={300} s={sc} size={14} color={MUTE} italic width={300}>
              toujours seul dans ses rêves
            </StageText>
          )}
        </>
      )}
    </Stage>
  );
}

const neighbours = (s: SheetCtxT) =>
  neighboursOf(s.e.id, s.here, s.cur)
    .map((x) => ({ e: s.places.get(x.k)!, n: x.n }))
    .filter((x) => !!x.e);

/** Ses lieux voisins — constellation. */
function NeighboursModule({ w }: W) {
  const s = useSheet();
  const L = neighbours(s).slice(0, 10);
  return (
    <Card testID="mod-sheet-neighbours">
      <ModuleHead title="Ses lieux voisins" form="constellation" />
      <Legend
        items={[
          { label: 'trait doré épais = souvent dans le même rêve', color: GOLD, line: 'solid', lineW: 3.5 },
          { label: 'moins souvent', color: '#cbbdfa', line: 'solid' },
          { label: 'lieu réel', color: KIND_COLORS.real, ring: true },
          { label: 'imaginaire', color: KIND_COLORS.imag, ring: true },
          { label: 'véhicule', color: KIND_COLORS.veh, dia: true },
        ]}
      />
      <Hub w={w} L={L} center="star" testID="sheet-neighbours" />
      <Phrase>{!L.length ? 'Toujours seul dans ses rêves.' : `Son plus fidèle voisin : ${L[0].e.name} (${plural(L[0].n, 'rêve', 'rêves')} ensemble).`}</Phrase>
    </Card>
  );
}

/** Les zones dont le lieu fait partie, de la plus large à lui-même (comme les regroupements de la carte). */
function chainOf(s: SheetCtxT): string[] {
  const anc = placeAncestry(s.raw!, (x) => s.rawById.get(x)).map((n) => n.label);
  anc[anc.length - 1] = s.e.name;
  return s.e.kind === 'real' ? ['Monde', ...anc] : anc;
}

/** Vrai lieu : poupées russes (du monde à lui, et ce qu'il contient). */
function Nest({ w }: W) {
  const s = useSheet();
  const ch = chainOf(s);
  const W0 = 540;
  const H = 500;
  const cx = 270;
  const cy = 262;
  const Rmax = 228;
  const Rmin = 66;
  const nC = ch.length;
  const step = (Rmax - Rmin) / Math.max(1, nC - 1);
  const TONES = ['#211c42', '#2b2352', '#382a5f', '#47316a', '#583873', '#6a3f7a'];
  const rings = ch.slice(0, -1).map((l, i) => ({ l, r: Rmax - i * step, i }));
  const kids = [...s.rawById.values()].filter((p) => !p.deleted && p.id !== s.raw!.id && effectiveParentId(p, (x) => s.rawById.get(x)) === s.raw!.id).slice(0, 6);
  return (
    <>
      <Stage
        w={w}
        W={W0}
        H={H}
        testID="sheet-nest"
        svg={
          <G>
            {rings.map(({ r, i }) => (
              <Circle key={i} cx={cx} cy={cy} r={r} fill={TONES[Math.min(i, 5)]} />
            ))}
            {rings.map(({ r, i }) => (i ? <Circle key={`s${i}`} cx={cx} cy={cy} r={r + 2} fill="none" stroke={colors.paper} strokeWidth={4} /> : null))}
            <Path d={circlePath(cx, cy, Rmin - 6)} fill={LIEU_C} fillOpacity={0.22} stroke={LIEU_C} strokeWidth={2} />
          </G>
        }
      >
        {(sc) => (
          <>
            {rings.map(({ l, r, i }) => (
              <StageText key={i} x={cx} y={cy - r + 15} s={sc} size={12} spacing={1.7} color={i === nC - 2 ? colors.text : colors.muted} width={260}>
                {short(l, 30).toUpperCase()}
              </StageText>
            ))}
            <StageText x={cx} y={cy} s={sc} size={15} serif color={colors.text} width={110} lines={2}>
              {short(s.e.name, 18)}
            </StageText>
            {kids.map((k, j) => {
              const a = Math.PI * 0.75 + j * 0.42;
              const px = cx + Math.cos(a) * (Rmin + 10);
              const py = cy + Math.sin(a) * (Rmin + 10);
              const kk = k.kind === 'vehicle' ? 'veh' : k.real ? 'real' : 'imag';
              return (
                <View key={k.id} style={StyleSheet.absoluteFill} pointerEvents="none">
                  <StageDot x={px} y={py} s={sc} size={14} shape={kk === 'veh' ? 'diamond' : 'circle'} color={KIND_COLORS[kk]} />
                  <StageText x={px - 12} y={py} s={sc} anchor="end" size={13} color={colors.muted} width={150}>
                    {short(k.name, 20)}
                  </StageText>
                </View>
              );
            })}
          </>
        )}
      </Stage>
      {kids.length > 0 && <Legend items={[{ label: 'petits ronds = ce qu’il contient', color: KIND_COLORS.imag, round: true }]} />}
      <Phrase>{ch.length > 2 ? `${s.e.name} : ${ch.slice(1, -1).join(' › ')}.` : ''}</Phrase>
    </>
  );
}

/** Lieu imaginaire : fil d'Ariane (ses zones) et boussole (où il est sur ta carte, depuis chez toi). */
function Compass({ w }: W) {
  const s = useSheet();
  const ch = chainOf(s);
  const W0 = 540;
  // Les étiquettes du fil d'Ariane, à la ligne quand la place manque.
  let x0 = 0;
  let y0 = 16;
  const chips = ch.map((l, i) => {
    const cw = Math.min(200, l.length * 7.4 + 22);
    if (x0 + cw > W0) {
      x0 = 0;
      y0 += 38;
    }
    const c = { l, x: x0, y: y0, w: cw, last: i === ch.length - 1 };
    x0 += cw + 6 + (c.last ? 0 : 10);
    return c;
  });
  const R = 150;
  const cx = 270;
  const cy = y0 + 220;
  const H = cy + R + 100;
  const p = s.raw!;
  const db = s.home && s.home.lat !== undefined && s.home.lon !== undefined && p.lat !== undefined && p.lon !== undefined ? distBearing({ lat: s.home.lat, lon: s.home.lon }, { lat: p.lat, lon: p.lon }) : null;
  const ticks = Array.from({ length: 32 }, (_, k) => {
    const a = (k / 32) * Math.PI * 2;
    const l = k % 8 === 0 ? 20 : k % 4 === 0 ? 13 : 7;
    return { k, d: `M${(cx + Math.sin(a) * R).toFixed(1)},${(cy - Math.cos(a) * R).toFixed(1)}L${(cx + Math.sin(a) * (R - l)).toFixed(1)},${(cy - Math.cos(a) * (R - l)).toFixed(1)}` };
  });
  let needle: ReactNode = null;
  if (db) {
    const a = (db.bearing * Math.PI) / 180;
    const P = (r: number, da = 0) => `${(cx + Math.sin(a + da) * r).toFixed(1)},${(cy - Math.cos(a + da) * r).toFixed(1)}`;
    needle = (
      <G>
        <Polygon points={`${P(R - 30)} ${P(13, 1.57)} ${P(13, -1.57)}`} fill={GOLD} />
        <Polygon points={`${P(-(R - 60))} ${P(13, 1.57)} ${P(13, -1.57)}`} fill={DIM} />
      </G>
    );
  }
  return (
    <>
      <Stage
        w={w}
        W={W0}
        H={H}
        testID="sheet-compass"
        svg={
          <G>
            <Circle cx={cx} cy={cy} r={R} fill={DARK} stroke={GOLD} strokeOpacity={0.9} strokeWidth={2} />
            <Circle cx={cx} cy={cy} r={R - 26} fill="none" stroke={GOLD} strokeOpacity={0.3} strokeWidth={1} />
            {ticks.map((t) => (
              <Path key={t.k} d={t.d} stroke={GOLD} strokeWidth={t.k % 8 === 0 ? 3 : 1.5} strokeOpacity={0.8} />
            ))}
            {needle}
            <Circle cx={cx} cy={cy} r={7.5} fill={colors.paper} stroke={GOLD} strokeWidth={3} />
          </G>
        }
      >
        {(sc) => (
          <>
            {chips.map((c, i) => (
              <View key={i} style={StyleSheet.absoluteFill} pointerEvents="none">
                <View style={[styles.crumb, { left: c.x * sc, top: c.y * sc, maxWidth: c.w * sc + 8 }, c.last ? { backgroundColor: GOLD, borderColor: GOLD } : null]}>
                  <Text numberOfLines={1} style={[styles.crumbText, c.last && { color: colors.accentText, fontFamily: fonts.bodySemi }]}>
                    {c.l}
                  </Text>
                </View>
                {!c.last && (
                  <StageText x={c.x + c.w + 7} y={c.y + 15} s={sc} size={18} color={GOLD} width={14}>
                    ›
                  </StageText>
                )}
              </View>
            ))}
            {(
              [
                ['N', 0],
                ['E', 90],
                ['S', 180],
                ['O', 270],
              ] as const
            ).map(([l, a]) => (
              <StageText key={l} x={cx + Math.sin((a * Math.PI) / 180) * (R + 22)} y={cy - Math.cos((a * Math.PI) / 180) * (R + 22)} s={sc} size={20} color={GOLD} serif width={30}>
                {l}
              </StageText>
            ))}
            <StageText x={cx} y={cy + R + 50} s={sc} size={30} serif color={colors.text} width={420}>
              {db ? kmTxt(db.km) : '—'}
            </StageText>
            <StageText x={cx} y={cy + R + 80} s={sc} size={15} color={colors.muted} width={460}>
              {db ? `${dirOf(db.bearing)} de chez toi, sur ta carte` : 'choisis « Chez moi » sur la fiche d’un vrai lieu'}
            </StageText>
          </>
        )}
      </Stage>
      <Phrase>{db ? `Un lieu imaginaire a aussi sa place sur ta carte : à ${kmTxt(db.km)} ${dirOf(db.bearing)} de chez toi, mesuré comme un vrai lieu.` : 'Le fil d’Ariane en haut, la boussole en bas.'}</Phrase>
    </>
  );
}

/** Véhicule : ses ports (les lieux des mêmes rêves). */
function Ports({ w }: W) {
  const s = useSheet();
  const L = neighbours(s)
    .filter((x) => x.e.kind !== 'veh')
    .slice(0, 8);
  const r = s.raw!.route;
  const from = r ? s.rawById.get(r.fromId)?.name : undefined;
  const to = r ? s.rawById.get(r.toId)?.name : undefined;
  return (
    <>
      <Legend items={[{ label: 'les lieux des mêmes rêves (trait épais = souvent)', color: GOLD, line: 'solid', lineW: 3.5 }]} />
      <Hub w={w} L={L} center="veh" top={from && to ? `trajet : ${from} → ${to}` : 'pas de trajet : il voyage librement'} testID="sheet-ports" />
      <Phrase>{L[0] ? `Un véhicule n’a pas de place fixe : il te mène surtout ${deName(L[0].e.name).replace(/^de la /, 'à la ').replace(/^du /, 'au ').replace(/^des /, 'aux ').replace(/^de l’/, 'à l’').replace(/^d’/, 'à ').replace(/^de /, 'à ')}.` : 'Un véhicule n’a pas de place fixe.'}</Phrase>
    </>
  );
}

/** Sa place dans ton monde — selon sa nature. */
function WorldModule({ w }: W) {
  const s = useSheet();
  const form = s.e.kind === 'real' ? 'poupées russes' : s.e.kind === 'imag' ? 'fil d’Ariane et boussole' : 'ses ports';
  return (
    <Card testID="mod-sheet-world">
      <ModuleHead title="Sa place dans ton monde" form={form} />
      {s.e.kind === 'real' ? <Nest w={w} /> : s.e.kind === 'imag' ? <Compass w={w} /> : <Ports w={w} />}
    </Card>
  );
}

function Corner(props: { pos: object; widths: [number, number, number, number] }) {
  const [t, r, b, l] = props.widths;
  return <View style={[{ position: 'absolute', width: 18, height: 18, borderColor: GOLD + '99', borderTopWidth: t, borderRightWidth: r, borderBottomWidth: b, borderLeftWidth: l }, props.pos]} />;
}

/** Les nuits qui y mènent — recette. */
function NightsModule(_: W) {
  const s = useSheet();
  const r = recipeOf(s.here, s.cur);
  const ing = (txt: string, c: string) => (
    <View key={txt} style={[styles.ing, { backgroundColor: c + '14', borderColor: c + '77' }]}>
      <Text style={styles.ingText}>✦ {txt}</Text>
    </View>
  );
  const q = r.quality !== null ? SLEEP_QUALITY[Math.max(0, Math.min(4, Math.round(r.quality) - 1))].label.toLowerCase() : null;
  return (
    <Card testID="mod-sheet-nights">
      <ModuleHead title="Les nuits qui y mènent" form="recette" />
      <View style={styles.recipe}>
        <Corner pos={{ left: 10, top: 10 }} widths={[1.5, 0, 0, 1.5]} />
        <Corner pos={{ right: 10, top: 10 }} widths={[1.5, 1.5, 0, 0]} />
        <Corner pos={{ left: 10, bottom: 10 }} widths={[0, 0, 1.5, 1.5]} />
        <Corner pos={{ right: 10, bottom: 10 }} widths={[0, 1.5, 1.5, 0]} />
        <Text style={styles.kicker}>RECETTE</Text>
        <Text style={styles.recipeTitle}>Pour rêver {deName(s.e.name)}</Text>
        <Txt italic muted size={14}>
          {r.nights ? `d’après ${plural(r.nights, 'nuit', 'nuits')} ${s.kind === 'all' ? 'depuis le début' : 'sur la période'}` : 'pas encore de nuit notée avant ses rêves'}
        </Txt>
        {r.nights > 0 && (
          <View style={styles.ings}>
            {r.facts.length ? r.facts.map((x) => ing(`une soirée « ${x.k} » (×${fmt1(x.r)})`, GOLD)) : <Txt italic faint size={14}>aucune soirée particulière</Txt>}
            {!!r.sleepPlace && ing(`dormir « ${r.sleepPlace.k} »`, '#9fd0c8')}
            {!!q && ing(`une nuit ${q}`, KIND_COLORS.imag)}
            {r.oneIn !== null && (
              <Txt italic faint size={14} style={{ paddingVertical: 5, paddingHorizontal: 2 }}>
                et un peu de chance : 1 rêve sur {r.oneIn}
              </Txt>
            )}
          </View>
        )}
      </View>
      <Phrase>{r.nights ? 'Les ingrédients = ce qui revient le plus souvent la veille, comparé à tes autres nuits.' : ''}</Phrase>
    </Card>
  );
}


/** Ses rêves — cartes (les 6 derniers). */
export function DreamsModule({ w }: W) {
  const s = useSheet();
  const L = [...s.here].sort((a, b) => b.t - a.t).slice(0, 6);
  const two = w >= 480;
  return (
    <Card testID="mod-sheet-dreams">
      <ModuleHead title={isP(s) ? 'Vos rêves' : 'Ses rêves'} form="cartes" />
      {!L.length ? (
        <Empty>{isP(s) ? 'Pas de rêve ensemble sur cette période.' : 'Pas de rêve ici sur cette période.'}</Empty>
      ) : (
        <View style={styles.cards}>
          {L.map((d) => {
            const ppl = d.people
              .filter((id) => id !== s.e.id)
              .map((id) => s.people.get(id))
              .filter((p): p is Person => !!p && !p.deleted)
              .slice(0, 2);
            const oth = d.places
              .filter((id) => id !== s.e.id)
              .map((id) => s.places.get(id))
              .filter((e): e is PPlace => !!e)
              .slice(0, 1);
            const gid = `dc-${d.id.replace(/[^a-zA-Z0-9]/g, '')}`;
            return (
              <Pressable key={d.id} onPress={() => s.openDream(d.id)} style={({ hovered }: PressState) => [styles.dcard, { width: two ? (w - 10) / 2 : w }, hovered && { borderColor: colors.border }]} testID="sheet-dream-card">
                {d.colors.length > 0 && (
                  <Svg width={150} height={110} style={{ position: 'absolute', right: -24, bottom: -26 }} pointerEvents="none">
                    <Defs>
                      {d.colors.slice(0, 2).map((c, i) => (
                        <RadialGradient key={i} id={`${gid}-${i}`} cx="50%" cy="50%" r="50%">
                          <Stop offset="0" stopColor={c} stopOpacity={0.67} />
                          <Stop offset="1" stopColor={c} stopOpacity={0} />
                        </RadialGradient>
                      ))}
                    </Defs>
                    {d.colors.slice(0, 2).map((_, i) => (
                      <Ellipse key={i} cx={60 + i * 26} cy={60 - i * 8} rx={48} ry={40} fill={`url(#${gid}-${i})`} />
                    ))}
                  </Svg>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Txt faint size={12}>{dstr(d.t)}</Txt>
                  {!!d.lucid && <AppIcon name={`lucidite-b-${level(d.lucid)}` as AppIconName} size={18} />}
                  {!!d.lucid && <Txt faint size={12}>lucide</Txt>}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Text style={styles.dcTitle} numberOfLines={2}>
                    {d.title.trim() || 'Rêve sans titre'}
                  </Text>
                  {d.mood !== null && <AppIcon name={MOOD_LEVEL_IMAGES[level(d.mood)] as AppIconName} size={28} />}
                </View>
                {!!d.emos.length && (
                  <Txt italic muted size={12} numberOfLines={1}>
                    {d.emos.join(' · ')}
                  </Txt>
                )}
                {(ppl.length > 0 || oth.length > 0) && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                    {ppl.map((p) => (
                      <View key={p.id} style={[styles.mini, { borderColor: (p.real ? KIND_COLORS.real : KIND_COLORS.imag) + '88' }]}>
                        <Text style={styles.miniText}>{p.name}</Text>
                      </View>
                    ))}
                    {oth.map((e) => (
                      <View key={e.id} style={[styles.mini, { borderColor: KIND_COLORS[e.kind] + '88', backgroundColor: '#241f45' }]}>
                        <Text style={styles.miniText}>{e.name}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
      {s.here.length > 6 && (
        <Pressable onPress={() => s.open(s.e.name, [...s.here].sort((a, b) => b.t - a.t).map((d) => d.id))} accessibilityRole="button" style={({ hovered }: PressState) => [styles.more, hovered && { backgroundColor: colors.surfaceHover }]} testID="sheet-dreams-all">
          <Txt muted size={15}>
            Tout voir ({plural(s.here.length, 'rêve', 'rêves')})
          </Txt>
        </Pressable>
      )}
      <Phrase>{L.length ? 'Toucher une carte ouvre la page du rêve.' : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// La page
// =============================================================================================

const MODULES = [VisitsModule, ClimateModule, WordsModule, PeopleModule, NeighboursModule, WorldModule, NightsModule, DreamsModule];

export function PlaceSheetPage(props: {
  id: string;
  width: number;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  places: Place[];
  people: Person[];
  /** « Chez toi » choisi dans la cible de « Tout » (si aucun lieu n'est marqué « Chez moi »). */
  homeId: string | null;
  open: (title: string, ids: string[]) => void;
  openDream: (id: string) => void;
}) {
  useStats();
  const raw = props.places.find((p) => p.id === props.id && !p.deleted);
  if (!raw) return null;
  const all = prepPlaceDreams(props.dreams, props.nights);
  const base = prepPlaces(props.places, all);
  const { home } = homeOf(props.places, base, props.homeId);
  const places = prepPlaces(props.places, all, home?.id);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  const ctx: SheetCtxT = {
    who: 'places',
    e: places.get(raw.id)!,
    raw,
    st: placeStats(cur, places),
    idsOf: (d) => d.places,
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    cur,
    here: dreamsAt(cur, raw.id),
    allHere: dreamsAt(all, raw.id),
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    places,
    rawById: new Map(props.places.map((p) => [p.id, p])),
    people: new Map(props.people.map((p) => [p.id, p])),
    home: home ? places.get(home.id)! : null,
    phone: props.phone,
    open: props.open,
    openDream: props.openDream,
  };
  const twoCols = !props.phone && props.width >= 900;
  const colW = twoCols ? (props.width - 18) / 2 : props.width;
  return (
    <SheetCtx.Provider value={ctx}>
      <View style={{ gap: 18 }} testID="place-sheet">
        <SheetKpis />
        <Postcard key={raw.id} />
        <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`sheet|${raw.id}|${props.kind}|${props.range.start}|${Math.round(props.width)}|${raw.kind}|${raw.real}`} testID="place-sheet-mosaic">
          {MODULES.map((M, i) => (
            <M key={i} w={colW - 40} />
          ))}
        </Mosaic>
      </View>
    </SheetCtx.Provider>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flexGrow: 1, flexShrink: 1, minWidth: 0, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  kpiValue: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  postcard: { position: 'relative', minHeight: 210, borderRadius: 18, overflow: 'hidden', backgroundColor: DARK, borderWidth: 1, borderColor: colors.borderSoft },
  pcTop: { flexDirection: 'row', gap: 18, alignItems: 'center', paddingTop: 26, paddingHorizontal: 22, paddingBottom: 18 },
  pcBottom: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingHorizontal: 22, paddingBottom: 18 },
  nameLabel: { fontFamily: fonts.body, fontSize: 11, letterSpacing: 2.2, color: colors.muted },
  nameInput: { width: '100%', borderBottomWidth: 1, borderStyle: 'dashed', borderColor: DIM, color: '#fffaf0', fontFamily: fonts.display, fontSize: 34, lineHeight: 40, paddingVertical: 2, outlineStyle: 'none' } as object,
  kindTxt: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: '#100e22bb', borderWidth: 1 },
  badgeText: { fontFamily: fonts.body, fontSize: 12 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: '#100e22cc', borderWidth: 1, borderColor: GOLD + '88' },
  editBtnOn: { backgroundColor: GOLD, borderColor: GOLD },
  editBtnText: { fontFamily: fonts.body, fontSize: 14, color: GOLD },
  editPanel: { gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  editLabel: { width: 150, fontFamily: fonts.body, fontSize: 11, letterSpacing: 1.8, color: MUTE },
  editOpts: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  editNote: { fontFamily: fonts.bodyItalic, fontSize: 13, color: MUTE, marginLeft: 4 },
  whereNote: { flexShrink: 1, fontFamily: fonts.body, fontSize: 14, color: colors.text, marginLeft: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: colors.text },
  cloud: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 16, rowGap: 4, paddingVertical: 10, paddingHorizontal: 6 },
  crumb: { position: 'absolute', height: 30, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 15, backgroundColor: DARK, borderWidth: 1, borderColor: colors.border },
  crumbText: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  recipe: { position: 'relative', paddingVertical: 24, paddingHorizontal: 26, borderRadius: 18, backgroundColor: DARK, borderWidth: 1, borderColor: colors.border, gap: 12 },
  kicker: { fontFamily: fonts.body, fontSize: 12, letterSpacing: 3.6, color: GOLD },
  recipeTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: colors.text },
  ings: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  ing: { paddingHorizontal: 13, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  ingText: { fontFamily: fonts.body, fontSize: 15, color: colors.text },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dcard: { position: 'relative', overflow: 'hidden', minWidth: 0, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: DARK, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  dcTitle: { flex: 1, fontFamily: fonts.display, fontSize: 18, lineHeight: 21, color: colors.text },
  mini: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, borderWidth: 1 },
  miniText: { fontFamily: fonts.body, fontSize: 11, color: colors.text },
  more: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
});
