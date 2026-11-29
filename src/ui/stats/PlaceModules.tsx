/**
 * Onglet « Lieux » des statistiques : la vue « Tout » et la fiche d'un lieu, d'après la maquette validée par la
 * personne (canevas « Statistiques », pages finies « Lieux — Tout » et « Fiche d'un lieu »). Calculs :
 * src/stats/placeStats.ts. Pièces de dessin partagées : charts.tsx (Stage, SText, SDot, KindDot…) et kit.tsx.
 *
 * « Tout » : chiffres clés, puis deux colonnes — à gauche les lieux qui reviennent (classement), explorer (carte de
 * quête), l'humeur (podium), le réveil (papillon), les couleurs (nuancier) ; à droite le monde réel (cible des
 * distances), les lieux qui vont ensemble (constellation), lucidité et clarté (nuage), les émotions (fleurs), genre,
 * type, météo, moment, étiquettes (bulles).
 * Fiche : l'en-tête modifiable (carte postale), puis à gauche en bref (tuiles), son climat (empreinte), qui tu y
 * croises (orbite), sa place dans ton monde (selon le type) ; à droite ses visites (spirale), ce que tu y ressens
 * (nuage de mots), ses lieux voisins (constellation), les nuits qui y mènent (recette), ses rêves (cartes).
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { appStore } from '../../data/appStore';
import type { Person, Place, PlaceRole, PlaceTerrain } from '../../data/types';
import type { XNight } from '../../stats/crossStats';
import type { SDream } from '../../stats/dreamStats';
import { placeSizeLabel } from '../../data/types';
import { MOOD_COLORS } from '../../stats/dreamStats';
import { DAY_MS, MONTHS_SHORT, dayMs, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import {
  avgOf,
  bucketsOf,
  CAT_GET,
  catTop,
  few,
  gapsDays,
  homeOf,
  homesOf,
  isNewIn,
  kidsOf,
  lucClarity,
  MEAS,
  measNorm,
  measWord,
  moodPodium,
  neighbours,
  peopleHere,
  placeBubbles,
  placeChain,
  placeKpis,
  placeFiche,
  placeLinks,
  placeStats,
  prepPlaceDreams,
  prepPlaces,
  placeWords,
  questStops,
  ratioList,
  REL_L,
  swatches,
  wakeRows,
  type CatKey,
  type MeasKey,
  type PDream,
  type PlaceFiche,
  type PPerson,
  type PPlace,
  type PStat,
} from '../../stats/placeStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Title, Txt, type PressState } from '../components';
import { PlaceIcon } from '../IconPicker';
import { PlaceEditor } from '../PlaceEditor';
import { colors, fonts } from '../theme';
import { WatercolorDot } from '../widgets';
import { cPath, GOLD, hash01, KIND_COLORS, KindDot, KindMark, pillPath, polyPath, rPath, roundTopPath, SDot, SERIES, smoothPath, Stage, SText, type StageFace } from './charts';
import { Card, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, Pills, SmallCaps, type LegendItem } from './kit';

const C = { ink: colors.text, lav: colors.muted, mute: colors.faint, line: colors.borderSoft, line2: colors.border, dim: '#5a5380', green: '#7fc7a8', rose: '#e39aa8', plate: '#1d1940', card: colors.paper };
const ENERGY_C = ['#7a5a3a', '#9a6a3c', '#b8955c', '#d9a85a', '#f0c98a'];

export interface PlaceCtxT {
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  all: PDream[];
  cur: PDream[];
  prevDreams: PDream[] | null;
  places: Map<string, PPlace>;
  people: Map<string, PPerson>;
  st: PStat[];
  homes: PPlace[];
  home: PPlace | null;
  setHomeId: (id: string) => void;
  phone: boolean;
  /** Liste des rêves concernés → page du rêve. */
  open: (title: string, ids: string[]) => void;
  openDream: (id: string) => void;
  /** Ouvre la fiche d'un lieu (dans la liste). */
  openPlace: (id: string) => void;
  /** Ouvre le formulaire habituel du lieu (adresse, trajet, position). */
  editPlace: (id: string) => void;
  onShowOnMap?: (id: string) => void;
}
export const PlaceCtx = createContext<PlaceCtxT | null>(null);
const usePlace = () => useContext(PlaceCtx)!;
type W = { w: number };

// ---------------------------------------------------------------------------------------------
// Petits outils
// ---------------------------------------------------------------------------------------------

const plural = (n: number, a: string, b: string) => (n > 1 ? b : a);
const short = (s: string, n = 20) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const kmTxt = (km: number) => (km < 1 ? 'moins d’1 km' : `${Math.round(km).toLocaleString('fr-FR')} km`);
const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
const dirOf = (b: number) => DIRS[Math.round(b / 45) % 8];
const dstr = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const dshort = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
const ago = (t: number, today: string) => {
  const j = Math.round((dayMs(today) - t) / DAY_MS);
  return j <= 0 ? 'aujourd’hui' : j === 1 ? 'hier' : j < 45 ? `il y a ${j} jours` : j < 540 ? `il y a ${Math.round(j / 30.4)} mois` : `il y a ${fmt1(j / 365)} ans`;
};
const spanTxt = (j: number) => (j < 45 ? `${Math.round(j)} jours` : j < 540 ? `${Math.round(j / 30.4)} mois` : `${fmt1(j / 365)} ans`);
/** « de la Cité de verre », « du château », « d’Aix ». */
export function deName(s: string): string {
  if (/^Le /.test(s)) return 'du ' + s.slice(3);
  if (/^Les /.test(s)) return 'des ' + s.slice(4);
  if (/^La /.test(s)) return 'de la ' + s.slice(3);
  if (/^L[’']/.test(s)) return 'de l’' + s.slice(2);
  return (/^[AEIOUYÉÈÊHaeiouyéèêh]/.test(s) ? 'd’' : 'de ') + s;
}
const withE = (e: PPlace, cap = false) => `${cap ? 'Dans' : 'dans'} « ${e.name} »`;
const kindLegend = (): LegendItem[] => [
  { label: 'lieu réel', color: KIND_COLORS.real, round: true },
  { label: 'lieu imaginaire', color: KIND_COLORS.imag, ring: true },
  { label: 'véhicule', color: KIND_COLORS.veh, dia: true },
];
const moodLevel = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
const dreamsOf = (x: PStat) => x.ds.map((d) => d.id);

/** Une tuile de chiffre clé (même style que les autres onglets). */
function Tile(props: { label: string; value: string; sub?: string; delta?: { text: string; color: string } | null; small?: boolean; phone: boolean }) {
  return (
    <View style={[styles.kpi, { flexBasis: props.phone ? '45%' : '30%' }]}>
      <SmallCaps>{props.label}</SmallCaps>
      <View style={styles.kpiRow}>
        <Text style={[styles.mid, props.small && { fontSize: 20 }]} numberOfLines={2}>
          {props.value}
        </Text>
        {!!props.delta?.text && (
          <Txt size={14} style={{ color: props.delta.color }}>
            {props.delta.text}
          </Txt>
        )}
      </View>
      {!!props.sub && (
        <Txt faint size={14}>
          {props.sub}
        </Txt>
      )}
    </View>
  );
}

/** Ligne « nom — piste — valeur » (classement, nuancier). */
function Row(props: { e: PPlace; sub?: string; subC?: string; dim?: boolean; val: string; valSmall?: boolean; onPress?: () => void; children: ReactNode; h?: number }) {
  return (
    <Pressable onPress={props.onPress} disabled={!props.onPress} style={({ hovered }: PressState) => [styles.row, props.dim && { opacity: 0.55 }, hovered && { backgroundColor: colors.surfaceHover }]}>
      <View style={styles.rowLabel}>
        <KindMark kind={props.e.kind} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={15} numberOfLines={1}>
            {props.e.name}
          </Txt>
          {!!props.sub && (
            <Txt size={12} style={{ color: props.subC ?? colors.faint }}>
              {props.sub}
            </Txt>
          )}
        </View>
      </View>
      <View style={{ flex: 1, height: props.h ?? 18, justifyContent: 'center' }}>{props.children}</View>
      <Txt size={props.valSmall ? 13 : 15} style={{ minWidth: 40, textAlign: 'right', color: props.valSmall ? colors.faint : colors.text }}>
        {props.val}
      </Txt>
    </Pressable>
  );
}

// =============================================================================================
// « Tout »
// =============================================================================================

export function PlaceKpis() {
  const s = usePlace();
  const k = placeKpis(s.cur, s.prevDreams, s.places, s.range, s.prev);
  const pn = previousName(s.kind, s.prev);
  const dl = (a: number, b: number | null, isPct = false) => {
    if (b === null) return null;
    const d = a - b;
    if (Math.abs(d) < (isPct ? 0.01 : 0.5)) return { text: `= vs ${pn}`, color: colors.faint };
    return { text: `${d > 0 ? '▲' : '▼'} ${isPct ? `${Math.round(Math.abs(d) * 100)} pts` : Math.round(Math.abs(d))} vs ${pn}`, color: colors.muted };
  };
  return (
    <View style={styles.kpis} testID="places-kpis">
      <Tile phone={s.phone} label="LIEUX VISITÉS" value={String(k.visited)} sub="différents" delta={dl(k.visited, k.prevVisited)} />
      <Tile phone={s.phone} label="NOUVEAUX" value={String(k.news)} sub="jamais rêvés avant" delta={dl(k.news, k.prevNews)} />
      <Tile phone={s.phone} label="RÊVES AVEC UN LIEU" value={pct(k.withAny)} sub={`sur ${plural(k.dreams, `${k.dreams} rêve`, `${k.dreams} rêves`)}`} delta={dl(k.withAny, k.prevWithAny, true)} />
      <Tile phone={s.phone} label="IMAGINAIRES" value={pct(k.imagShare)} sub="des lieux (véhicules compris)" delta={dl(k.imagShare, k.prevImagShare, true)} />
      <Tile phone={s.phone} label="LE PLUS VISITÉ" value={k.top ? k.top.e.name : '—'} small sub={k.top ? plural(k.top.n, '1 rêve', `${k.top.n} rêves`) : ''} />
      <Tile phone={s.phone} label="LE PLUS LOINTAIN" value={k.far ? k.far.name : '—'} small sub={k.far ? `${kmTxt(k.far.km!)} de chez toi` : s.home ? '' : 'choisis « chez toi » dans la fiche d’un lieu'} />
    </View>
  );
}

/** Les lieux qui reviennent — classement. */
export function TopModule(_: W) {
  const s = usePlace();
  const L = s.st.slice(0, s.kind === '30' ? 8 : 10);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const prevCount = (id: string) => (s.prevDreams ? s.prevDreams.filter((d) => d.places.includes(id)).length : null);
  const rest = s.st.length - L.length;
  const t = s.st[0];
  return (
    <Card testID="mod-place-top">
      <ModuleHead title="Les lieux qui reviennent" form="classement" />
      <Legend items={kindLegend()} />
      {!L.length ? (
        <Empty>Aucun lieu noté sur cette période.</Empty>
      ) : (
        <View style={{ gap: 8 }}>
          {L.map((x) => {
            const pn = prevCount(x.e.id);
            const isNew = s.kind !== 'all' && isNewIn(x.e, s.range);
            const sub = isNew ? '✦ nouveau' : pn === null ? '' : x.n > pn ? `▲ ${x.n - pn} de plus qu’avant` : x.n < pn ? `▼ ${pn - x.n} de moins` : '= comme avant';
            const c = KIND_COLORS[x.e.kind];
            return (
              <Row key={x.e.id} e={x.e} sub={sub} subC={isNew ? GOLD : undefined} val={String(x.n)} onPress={() => s.open(x.e.name, dreamsOf(x))}>
                <View style={[styles.track, { height: 14 }]}>
                  <View style={{ width: `${(x.n / mx) * 100}%`, height: '100%', borderRadius: 7, backgroundColor: c, opacity: x.e.kind === 'imag' ? 0.55 : 0.9, borderWidth: x.e.kind === 'imag' ? 1.5 : 0, borderColor: c }} />
                </View>
              </Row>
            );
          })}
        </View>
      )}
      {rest > 0 && <Hint>+ {rest} autres lieux, vus moins souvent.</Hint>}
      <Phrase>{t ? `${t.e.name} revient dans ${t.n} rêve${t.n > 1 ? 's' : ''} sur ${s.cur.length} : le lieu le plus visité ${s.kind === '30' ? 'ce mois-ci' : 'sur la période'}.` : ''}</Phrase>
    </Card>
  );
}

/** Explorer : nouveaux lieux — carte de quête. */
export function QuestModule({ w }: W) {
  const s = usePlace();
  const q = questStops(s.places, s.kind, s.range, s.today);
  const n = q.stops.length;
  const rows = Math.max(1, Math.ceil(n / 5));
  const H = n ? 60 + (rows - 1) * 110 + 70 : 120;
  const pts = q.stops.map((_, i) => {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const cx = row % 2 ? 520 - col * 110 : 80 + col * 110;
    return [cx, 50 + row * 110 + (col % 2) * 14];
  });
  const last = q.news[q.news.length - 1];
  return (
    <Card testID="mod-place-quest">
      <ModuleHead title="Explorer : nouveaux lieux, retours" form="carte de quête" />
      <Legend items={[{ label: 'chaque étape = un lieu découvert', color: GOLD, ring: true }, ...kindLegend()]} />
      {!n ? (
        <Empty>Aucun nouveau lieu sur cette période.</Empty>
      ) : (
        <Stage w={w} H={H} testID="quest">
          {(u) => (
            <G>
              {pts.length > 1 && <Path d={smoothPath(pts)} fill="none" stroke={GOLD} strokeWidth={2.5 * u} strokeOpacity={0.7} strokeDasharray={`${2 * u} ${7 * u}`} strokeLinecap="round" />}
              {q.stops.map((st, i) => {
                const [x, y] = pts[i];
                const e = st.es[0];
                const ids = s.all.filter((d) => st.es.some((z) => d.places.includes(z.id)) && st.es.some((z) => z.first === d.t)).map((d) => d.id);
                const tap = () => s.open(st.es.map((z) => z.name).join(', '), ids);
                return (
                  <G key={i}>
                    <SDot x={x} y={y} u={u} size={30} fill={C.plate} stroke={KIND_COLORS[e.kind]} strokeW={2.5} onPress={tap} />
                    <SText x={x} y={y} u={u} size={13} bold color={C.ink} onPress={tap}>
                      {q.grouped ? String(st.es.length) : String(i + 1)}
                    </SText>
                    <SText x={x} y={y + 28} u={u} size={12} color={C.ink}>
                      {q.grouped ? st.lab ?? '' : short(e.name, 18)}
                    </SText>
                    <SText x={x} y={y + 43} u={u} size={10} color={C.mute}>
                      {q.grouped ? `${short(e.name, 16)}${st.es.length > 1 ? ' …' : ''}` : dshort(e.first!, s.today)}
                    </SText>
                  </G>
                );
              })}
            </G>
          )}
        </Stage>
      )}
      <Phrase>{q.news.length ? `${q.news.length} ${q.news.length > 1 ? 'nouveaux lieux' : 'nouveau lieu'} sur ta route ; le dernier : ${last.name}.` : ''}</Phrase>
    </Card>
  );
}

/** L'humeur de chaque lieu — podium. */
export function PodiumModule({ w }: W) {
  const s = usePlace();
  const L = moodPodium(s.st);
  const H = 320;
  if (L.length < 2)
    return (
      <Card testID="mod-place-podium">
        <ModuleHead title="L’humeur de chaque lieu" form="podium" />
        <Empty>Pas assez de rêves pour un podium (au moins 3 rêves avec une humeur, pour 2 lieux).</Empty>
      </Card>
    );
  const nS = Math.min(3, Math.floor(L.length / 2)) || 1;
  const doux = L.slice(0, nS);
  const durs = L.slice(-nS).reverse();
  const base = 250;
  const BW = 80;
  const GAP = 8;
  const HTS = [104, 76, 54];
  const SLOT = [1, 0, 2];
  const ROMAN = ['I', 'II', 'III'];
  const FACE = [52, 44, 40];
  const faces: StageFace[] = [];
  const sides: [typeof L, number, string, string][] = [
    [doux, 28, 'LES PLUS DOUX', GOLD],
    [durs, 320, 'LES PLUS DURS', C.rose],
  ];
  sides.forEach(([arr, x0]) =>
    arr.forEach((it, r) => {
      const bx = x0 + SLOT[r] * (BW + GAP);
      const by = base - HTS[r];
      faces.push({ mood: it.mu, x: bx + BW / 2, y: by - FACE[r] / 2 - 4, size: FACE[r] * Math.min(1, w / 600 + 0.15), onPress: () => s.open(it.x.e.name, dreamsOf(it.x)) });
    }),
  );
  return (
    <Card testID="mod-place-podium">
      <ModuleHead title="L’humeur de chaque lieu" form="podium" />
      <Stage w={w} H={H} faces={faces} testID="podium">
        {(u) => (
          <G>
            <Path d="M300,10V280" stroke={C.line} strokeWidth={u} />
            {sides.map(([arr, x0, title, col]) => {
              const wTot = 3 * BW + 2 * GAP;
              const cxp = x0 + wTot / 2;
              return (
                <G key={title}>
                  <SText x={cxp} y={14} u={u} size={13} serif color={col} spacing={2.5}>
                    {title}
                  </SText>
                  <Path d={`M${cxp - 30},30H${cxp + 30}`} stroke={col} strokeOpacity={0.5} strokeWidth={u} />
                  {arr.map((it, r) => {
                    const bx = x0 + SLOT[r] * (BW + GAP);
                    const hh = HTS[r];
                    const by = base - hh;
                    return (
                      <G key={it.x.e.id} onPress={() => s.open(it.x.e.name, dreamsOf(it.x))}>
                        <Path d={rPath(bx, by, BW, hh)} fill={C.plate} stroke={col} strokeOpacity={0.55} strokeWidth={u} />
                        <Path d={`M${bx},${by}H${bx + BW}`} stroke={col} strokeWidth={2.5 * u} strokeOpacity={0.95} />
                        <SText x={bx + BW / 2} y={by + Math.min(34, hh / 2)} u={u} size={r ? 20 : 26} serif color={col}>
                          {ROMAN[r]}
                        </SText>
                        <SText x={bx + BW / 2} y={base + 16} u={u} size={12} color={C.ink}>
                          {short(it.x.e.name, 15)}
                        </SText>
                        <SText x={bx + BW / 2} y={base + 32} u={u} size={10} color={C.mute}>
                          {`${fmt1(it.mu)} · ${it.x.n} rêves`}
                        </SText>
                      </G>
                    );
                  })}
                  <Path d={`M${x0 - 10},${base}H${x0 + wTot + 10}`} stroke={C.dim} strokeWidth={1.5 * u} />
                </G>
              );
            })}
          </G>
        )}
      </Stage>
      <Hint>Seulement les lieux d’au moins 3 rêves avec une humeur. Sous chaque nom : humeur moyenne sur 5 et nombre de rêves.</Hint>
      <Phrase>{`Le lieu le plus doux : ${L[0].x.e.name}. Le plus dur : ${L[L.length - 1].x.e.name}.`}</Phrase>
    </Card>
  );
}

/** Le réveil après chaque lieu — papillon. */
export function WakeModule({ w }: W) {
  const s = usePlace();
  const { rows, gw, ge } = wakeRows(s.st, s.cur);
  const H = 70 + rows.length * 38;
  const XL = (wm: number) => 218 - (wm / 5) * 190;
  const XR = (en: number) => 382 + ((en - 1) / 4) * 190;
  const faces: StageFace[] = rows.filter((x) => x.wm !== null).map((x) => ({ mood: x.wm!, x: XL(x.wm!) - 14, y: 54 + rows.indexOf(x) * 38, size: 24, opacity: few(x.k) ? 0.45 : 1 }));
  const best = rows
    .filter((x) => !few(x.k) && x.wm !== null && x.en !== null && gw !== null && ge !== null)
    .map((x) => ({ x, sc: x.wm! - gw! + (x.en! - ge!) }))
    .sort((a, b) => b.sc - a.sc)[0];
  return (
    <Card testID="mod-place-wake">
      <ModuleHead title="Le réveil après chaque lieu" form="papillon" />
      <Legend items={[{ label: 'à gauche : humeur au réveil (couleur et visage)', grad: MOOD_COLORS }, { label: 'à droite : énergie', color: '#d9a85a', round: true }]} />
      {!rows.length ? (
        <Empty>Aucun réveil noté pour les rêves de cette période (il faut lier le rêve à sa nuit).</Empty>
      ) : (
        <Stage w={w} H={H} faces={faces} testID="wake">
          {(u) => (
            <G>
              <SText x={120} y={20} u={u} size={14} serif color={C.lav}>
                ◂ Humeur au réveil
              </SText>
              <SText x={480} y={20} u={u} size={14} serif color={GOLD}>
                Énergie au réveil ▸
              </SText>
              {gw !== null && <Path d={`M${XL(gw)},40V${H - 14}`} stroke={C.lav} strokeOpacity={0.55} strokeWidth={u} strokeDasharray={`${3 * u} ${4 * u}`} />}
              {ge !== null && <Path d={`M${XR(ge)},40V${H - 14}`} stroke={C.lav} strokeOpacity={0.55} strokeWidth={u} strokeDasharray={`${3 * u} ${4 * u}`} />}
              {gw !== null && (
                <SText x={XL(gw)} y={H - 6} u={u} size={9.5} italic color={C.mute}>
                  ton habitude
                </SText>
              )}
              {ge !== null && (
                <SText x={XR(ge)} y={H - 6} u={u} size={9.5} italic color={C.mute}>
                  ton habitude
                </SText>
              )}
              {rows.map((x, i) => {
                const y = 54 + i * 38;
                const fw = few(x.k);
                const tap = () => s.open(x.x.e.name, dreamsOf(x.x));
                return (
                  <G key={x.x.e.id} onPress={tap}>
                    {x.wm !== null && <Path d={pillPath(XL(x.wm), 218, y, 18)} fill={MOOD_COLORS[moodLevel(x.wm)]} fillOpacity={fw ? 0.35 : 0.9} />}
                    {x.en !== null && <Path d={pillPath(382, XR(x.en), y, 18)} fill={ENERGY_C[Math.max(0, Math.min(4, Math.round(x.en - 1)))]} fillOpacity={fw ? 0.35 : 0.9} />}
                    {x.en !== null && (
                      <SText x={XR(x.en) + 8} y={y} u={u} size={11} anchor="start" color={fw ? C.dim : C.ink}>
                        {`${fmt1(x.en)} / 5`}
                      </SText>
                    )}
                    <SText x={300} y={y} u={u} size={12} color={fw ? C.dim : C.ink}>
                      {short(x.x.e.name, 22)}
                    </SText>
                  </G>
                );
              })}
            </G>
          )}
        </Stage>
      )}
      <Phrase>{best && best.sc > 0 ? `Après un rêve ${withE(best.x.x.e)}, tu te réveilles de meilleure humeur et avec plus d’énergie que d’habitude.` : ''}</Phrase>
    </Card>
  );
}

/** Les couleurs de chaque lieu — nuancier. */
export function SwatchModule(_: W) {
  const s = usePlace();
  const L = swatches(s.st);
  return (
    <Card testID="mod-place-colors">
      <ModuleHead title="Les couleurs de chaque lieu" form="nuancier" />
      {!L.length ? (
        <Empty>Aucune couleur choisie dans les rêves de cette période.</Empty>
      ) : (
        <View style={{ gap: 8 }}>
          {L.map(({ x, cols }) => {
            const t = cols.reduce((a, b) => a + b[1], 0) || 1;
            return (
              <Row key={x.e.id} e={x.e} dim={few(x.n)} val={`${x.n} rêves`} valSmall h={28} onPress={() => s.open(x.e.name, dreamsOf(x))}>
                <View style={{ flexDirection: 'row', height: 26, gap: 2 }}>
                  {cols.map(([h, n], i) => (
                    <View key={h} style={{ flex: n / t, backgroundColor: h, opacity: 0.85, borderTopLeftRadius: 13 - (i % 3) * 3, borderBottomLeftRadius: 9 + (i % 2) * 4, borderTopRightRadius: 10 + (i % 2) * 4, borderBottomRightRadius: 13 - (i % 3) * 2 }} />
                  ))}
                </View>
              </Row>
            );
          })}
        </View>
      )}
      <Phrase>{L[0] ? `${L[0].x.e.name} a sa propre palette : les couleurs que tu donnes à ses rêves.` : ''}</Phrase>
    </Card>
  );
}

/** Tes rêves dans le monde réel — cible des distances. */
export function GeoModule({ w }: W) {
  const s = usePlace();
  const H = 500;
  const cx = 300;
  const cy = 250;
  const rings: [number, number, string][] = [
    [1, 46, '1 km'],
    [10, 92, '10 km'],
    [100, 138, '100 km'],
    [1000, 184, '1 000 km'],
    [20000, 222, 'bout du monde'],
  ];
  const R = (km: number) => {
    if (km < 1) return 8 + km * 38;
    const lg = Math.log10(km);
    const k = Math.min(3, Math.floor(lg));
    const r0 = rings[k][1];
    const r1 = rings[k + 1][1];
    return Math.min(222, r0 + (lg - k) * (r1 - r0) * (k === 3 ? 0.36 : 1));
  };
  const L = s.st.filter((x) => x.e.kind === 'real' && x.e.km !== undefined && x.e.id !== s.home?.id);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const far = [...L].sort((a, b) => b.e.km! - a.e.km!)[0];
  const near = L.filter((x) => x.e.km! < 10).reduce((a, x) => a + x.n, 0);
  const tot = L.reduce((a, x) => a + x.n, 0) || 1;
  return (
    <Card testID="mod-place-geo">
      <ModuleHead title="Tes rêves dans le monde réel" form="cible des distances" />
      {s.homes.length > 1 && <Pills label="Chez toi" value={s.home?.id ?? ''} onChange={s.setHomeId} options={s.homes.map((h) => ({ value: h.id, label: h.name }))} testID="place-home" />}
      {!s.home ? (
        <Empty>Choisis d’abord ton « chez toi » : dans la fiche d’un vrai lieu, « ✎ Modifier » › Dans ta vie › Chez moi.</Empty>
      ) : (
        <>
          <Legend
            items={[
              { label: 'centre = chez toi', color: GOLD, round: true },
              { label: 'un rond = un lieu réel (taille = rêves)', color: KIND_COLORS.real, round: true },
              { label: 'angle = la vraie direction', color: C.mute, line: true },
            ]}
          />
          <Stage w={w} H={H} testID="target">
            {(u) => (
              <G>
                {rings.map(([, r, l], i) => (
                  <G key={l}>
                    <Path d={cPath(cx, cy, r)} fill="none" stroke={C.line2} strokeWidth={u} strokeOpacity={0.9} strokeDasharray={i === rings.length - 1 ? `${2 * u} ${5 * u}` : undefined} />
                    <SText x={cx + 4} y={cy - r + 9} u={u} size={10} anchor="start" color={C.mute}>
                      {l}
                    </SText>
                  </G>
                ))}
                <Path d={`M${cx},${cy - 228}V${cy + 228}M${cx - 228},${cy}H${cx + 228}`} stroke={colors.surfaceHover} strokeWidth={u} />
                {(
                  [
                    ['N', 0],
                    ['E', 90],
                    ['S', 180],
                    ['O', 270],
                  ] as [string, number][]
                ).map(([l, a]) => (
                  <SText key={l} x={cx + Math.sin((a * Math.PI) / 180) * 238} y={cy - Math.cos((a * Math.PI) / 180) * 238} u={u} size={14} serif color={GOLD}>
                    {l}
                  </SText>
                ))}
                {L.map((x, i) => {
                  const r = R(x.e.km!);
                  const a = ((x.e.bearing ?? 0) * Math.PI) / 180;
                  const px = cx + Math.sin(a) * r;
                  const py = cy - Math.cos(a) * r;
                  const size = 8 + Math.sqrt(x.n / mx) * 18;
                  const tap = () => s.open(x.e.name, dreamsOf(x));
                  return (
                    <G key={x.e.id}>
                      <SDot x={px} y={py} u={u} size={size} fill={KIND_COLORS.real} stroke={C.card} strokeW={2} onPress={tap} />
                      {x.e.km! > 0.5 && (i < 9 || x.e.km! > 1000) && (
                        <SText x={px + ((size / 2 + 4) * u)} y={py} u={u} size={11} anchor="start" color={C.ink} onPress={tap}>
                          {x.e.name}
                        </SText>
                      )}
                    </G>
                  );
                })}
                <SDot x={cx} y={cy} u={u} size={14} fill={GOLD} />
              </G>
            )}
          </Stage>
        </>
      )}
      <Phrase>{s.home && far ? `${pct(near / tot)} de tes rêves réels se passent à moins de 10 km de chez toi ; le plus lointain : ${far.e.name} (${kmTxt(far.e.km!)}).` : ''}</Phrase>
    </Card>
  );
}

/** Les lieux qui vont ensemble — constellation. */
export function ConstModule({ w }: W) {
  const s = usePlace();
  const H = 400;
  const { L, links } = placeLinks(s.st, s.cur);
  const nodes = useMemo(() => {
    const ns = L.map((_, i) => {
      const a = i * 2.39996;
      const r = 40 + 26 * Math.sqrt(i + 1);
      return { x: 300 + Math.cos(a) * r * 1.6, y: 200 + Math.sin(a) * r };
    });
    for (let it = 0; it < 320; it++) {
      for (let i = 0; i < ns.length; i++)
        for (let j = i + 1; j < ns.length; j++) {
          const a = ns[i];
          const b = ns[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          const d2 = Math.max(80, dx * dx + dy * dy);
          const f = 2600 / d2;
          const d = Math.sqrt(d2);
          dx /= d;
          dy /= d;
          a.x -= dx * f;
          a.y -= dy * f;
          b.x += dx * f;
          b.y += dy * f;
        }
      links.forEach((l) => {
        const a = ns[l.i];
        const b = ns[l.j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (d - Math.max(50, 120 - l.n * 8)) * 0.012 * Math.sqrt(l.n);
        a.x += (dx / d) * f;
        a.y += (dy / d) * f;
        b.x -= (dx / d) * f;
        b.y -= (dy / d) * f;
      });
      ns.forEach((a) => {
        a.x += (300 - a.x) * 0.01;
        a.y += (200 - a.y) * 0.01;
        a.x = Math.max(60, Math.min(540, a.x));
        a.y = Math.max(36, Math.min(H - 44, a.y));
      });
    }
    return ns;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L.map((x) => x.e.id + x.n).join(), links.length]);
  const mxl = Math.max(1, ...links.map((l) => l.n));
  const mx = Math.max(1, ...L.map((x) => x.n));
  const top = [...links].sort((a, b) => b.n - a.n)[0];
  return (
    <Card testID="mod-place-const">
      <ModuleHead title="Les lieux qui vont ensemble" form="constellation" />
      <Legend
        items={[
          { label: 'trait doré = souvent ensemble', color: GOLD },
          { label: '2 rêves ou plus', color: '#cbbdfa' },
          { label: 'une fois', color: C.dim, line: true },
          { label: 'étoile mauve = imaginaire', color: '#cbbdfa', round: true },
        ]}
      />
      {!L.length ? (
        <Empty>Aucun lieu noté sur cette période.</Empty>
      ) : (
        <Stage w={w} H={H} testID="constellation">
          {(u) => (
            <G>
              {links.map((l) => {
                const a = nodes[l.i];
                const b = nodes[l.j];
                const k = l.n >= Math.max(3, mxl * 0.5) ? 2 : l.n >= 2 ? 1 : 0;
                return (
                  <Path
                    key={`${l.i}-${l.j}`}
                    d={`M${a.x},${a.y}L${b.x},${b.y}`}
                    stroke={k === 2 ? GOLD : k === 1 ? '#cbbdfa' : C.dim}
                    strokeWidth={[1, 1.8, 3.2][k] * u}
                    strokeOpacity={[0.6, 0.8, 0.95][k]}
                    strokeDasharray={k === 0 ? `${3 * u} ${4 * u}` : undefined}
                    onPress={() => s.open(`${L[l.i].e.name} et ${L[l.j].e.name}`, l.ids)}
                  />
                );
              })}
              {L.map((x, i) => {
                const a = nodes[i];
                const k = x.e.kind;
                const size = 10 + Math.sqrt(x.n / mx) * 18;
                const tap = () => s.open(x.e.name, dreamsOf(x));
                return (
                  <G key={x.e.id}>
                    <SDot x={a.x} y={a.y} u={u} size={size + 6} shape="star" fill={KIND_COLORS[k]} opacity={0.25} />
                    <SDot x={a.x} y={a.y} u={u} size={size} shape="star" fill={k === 'imag' ? '#cbbdfa' : k === 'veh' ? KIND_COLORS.veh : '#fff1d0'} onPress={tap} />
                    <SText x={a.x} y={a.y + (size / 2 + 9) * u} u={u} size={12} color={k === 'real' ? '#f0d9b5' : '#cbbdfa'} onPress={tap}>
                      {x.e.name}
                    </SText>
                  </G>
                );
              })}
            </G>
          )}
        </Stage>
      )}
      <Phrase>{top ? `${L[top.i].e.name} et ${L[top.j].e.name} reviennent ensemble dans ${top.n} rêve${top.n > 1 ? 's' : ''}.` : L.length ? 'Pas encore de lieux liés sur cette période.' : ''}</Phrase>
    </Card>
  );
}

/** Lucidité et clarté de chaque lieu — nuage. */
export function LucClaModule({ w }: W) {
  const s = usePlace();
  const { L, gl, gc } = lucClarity(s.st, s.cur);
  const H = 460;
  const mx = Math.max(1, ...L.map((x) => x.x.n));
  const dx = Math.max(0.5, ...L.map((x) => Math.abs(x.cl - gc))) * 1.2;
  const dy = Math.max(0.25, ...L.map((x) => Math.abs(x.lu - gl))) * 1.2;
  const cx = 300;
  const cy = 225;
  const HW = 250;
  const HH = 175;
  const X = (c: number) => cx + ((c - gc) / dx) * HW;
  const Y = (l: number) => cy - ((l - gl) / dy) * HH;
  const ok = L.filter((y) => !few(y.x.n))
    .map((y) => ({ y, sc: (y.lu - gl) / dy + (y.cl - gc) / dx }))
    .sort((a, b) => b.sc - a.sc);
  return (
    <Card testID="mod-place-luccla">
      <ModuleHead title="Lucidité et clarté de chaque lieu" form="nuage" />
      <Legend items={[...kindLegend(), { label: 'centre ✦ = ton habitude', color: GOLD, round: true }]} />
      {!L.length ? (
        <Empty>Ni lucidité ni clarté notées dans les rêves de cette période.</Empty>
      ) : (
        <Stage w={w} H={H} testID="luccla">
          {(u) => {
            const boxes: number[][] = [[cx - 90 * u, cy - 22 * u, cx, cy - 6 * u]];
            const free = (b: number[]) => boxes.every((o) => b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]);
            const quads: [number, number, number, number, string, number][] = [
              [cx + 6, cy - HH, HW - 6, HH - 6, '#cbbdfa', 0.1],
              [cx - HW, cy - HH, HW - 6, HH - 6, '#9fd0c8', 0.06],
              [cx + 6, cy + 6, HW - 6, HH - 6, GOLD, 0.06],
              [cx - HW, cy + 6, HW - 6, HH - 6, C.dim, 0.1],
            ];
            const sorted = [...L].sort((a, b) => b.x.n - a.x.n);
            return (
              <G>
                {quads.map(([x, y, ww, hh, c, o], i) => (
                  <Path key={i} d={roundTopPath(x, y, ww, hh, 14)} fill={c} fillOpacity={o} />
                ))}
                {[0.33, 0.66, 1].map((k) => (
                  <Path key={k} d={`M${cx - HW * k},${cy}a${HW * k},${HH * k} 0 1,0 ${2 * HW * k},0a${HW * k},${HH * k} 0 1,0 ${-2 * HW * k},0`} fill="none" stroke={GOLD} strokeOpacity={0.18} strokeWidth={0.8 * u} strokeDasharray={`${u} ${5 * u}`} />
                ))}
                <Path d={`M${cx - HW},${cy}H${cx + HW}M${cx},${cy - HH}V${cy + HH}`} stroke={GOLD} strokeOpacity={0.45} strokeWidth={u} />
                <SText x={cx + HW - 8} y={cy - HH + 16} u={u} size={15} serif anchor="end" color="#cbbdfa">
                  Lucides et nets
                </SText>
                <SText x={cx - HW + 8} y={cy - HH + 16} u={u} size={15} serif anchor="start" color="#9fd0c8">
                  Lucides mais flous
                </SText>
                <SText x={cx + HW - 8} y={cy + HH - 14} u={u} size={15} serif anchor="end" color={GOLD}>
                  Nets, sans lucidité
                </SText>
                <SText x={cx - HW + 8} y={cy + HH - 14} u={u} size={15} serif anchor="start" color={C.mute}>
                  Flous, sans lucidité
                </SText>
                <SText x={cx + HW} y={cy + 14} u={u} size={11} anchor="end" color={C.mute}>
                  plus nets ▸
                </SText>
                <SText x={cx - HW} y={cy + 14} u={u} size={11} anchor="start" color={C.mute}>
                  ◂ plus flous
                </SText>
                <SText x={cx + 8} y={cy - HH - 12} u={u} size={11} anchor="start" color={C.mute}>
                  ▴ plus lucides
                </SText>
                <SText x={cx + 8} y={cy + HH + 12} u={u} size={11} anchor="start" color={C.mute}>
                  ▾ moins lucides
                </SText>
                <SDot x={cx} y={cy} u={u} size={22} shape="star" fill={GOLD} />
                <SText x={cx - 10} y={cy - 14 * u} u={u} size={11} italic anchor="end" color={GOLD}>
                  ton habitude
                </SText>
                {sorted.map((y) => {
                  const px = X(y.cl);
                  const py = Y(y.lu);
                  const sz = 10 + Math.sqrt(y.x.n / mx) * 16;
                  const fw = few(y.x.n);
                  const tap = () => s.open(y.x.e.name, dreamsOf(y.x));
                  const name = short(y.x.e.name, 20);
                  const lw = (name.length * 5.6 + 4) * u;
                  const r = (sz / 2) * u;
                  const tries: [number, number, 'start' | 'end' | 'middle'][] = [
                    [px + r + 5 * u, py, 'start'],
                    [px - r - 5 * u, py, 'end'],
                    [px, py + r + 10 * u, 'middle'],
                    [px, py - r - 10 * u, 'middle'],
                  ];
                  let label: ReactNode = null;
                  for (const [lx, ly, an] of tries) {
                    const x0 = an === 'start' ? lx : an === 'end' ? lx - lw : lx - lw / 2;
                    const b = [x0, ly - 7 * u, x0 + lw, ly + 7 * u];
                    if (free(b) && b[0] > 0 && b[2] < 600) {
                      boxes.push(b);
                      label = (
                        <SText x={lx} y={ly} u={u} size={11} anchor={an} color={fw ? C.dim : C.ink}>
                          {name}
                        </SText>
                      );
                      break;
                    }
                  }
                  return (
                    <G key={y.x.e.id} onPress={tap}>
                      <KindDot kind={y.x.e.kind} x={px} y={py} u={u} size={sz} opacity={fw ? 0.45 : 1} />
                      {label}
                    </G>
                  );
                })}
              </G>
            );
          }}
        </Stage>
      )}
      <Phrase>{ok.length && ok[0].sc > 0 ? `${withE(ok[0].y.x.e, true)}, tes rêves sont à la fois plus lucides et plus nets que d’habitude.` : ''}</Phrase>
    </Card>
  );
}

/** Les émotions de chaque lieu — fleurs. */
export function FlowersModule({ w }: W) {
  const s = usePlace();
  const get = CAT_GET.emo;
  const L = s.st.slice(0, 6);
  const cats = catTop(s.cur, get, 6);
  const rows = Math.max(1, Math.ceil(L.length / 3));
  const H = 40 + rows * 175 + 20;
  const top = L[0] && cats.length ? cats.map((c) => ({ c, n: L[0].ds.filter((d) => get(d).includes(c.k)).length })).sort((a, b) => b.n - a.n)[0] : null;
  return (
    <Card testID="mod-place-flowers">
      <ModuleHead title="Les émotions de chaque lieu" form="fleurs" />
      {!L.length || !cats.length ? (
        <Empty>Aucune émotion notée dans les rêves de cette période.</Empty>
      ) : (
        <>
          <Legend items={[...cats.map((c, j) => ({ label: c.k, color: SERIES[j], round: true })), { label: 'pétale long = souvent', color: C.mute, line: true }]} />
          <Stage w={w} H={H} testID="flowers">
            {(u) => (
              <G>
                {L.map((x, i) => {
                  const cx = 100 + (i % 3) * 200;
                  const cy = 105 + Math.floor(i / 3) * 175;
                  const tap = () => s.open(x.e.name, dreamsOf(x));
                  return (
                    <G key={x.e.id} onPress={tap}>
                      {cats.map((c, j) => {
                        const share = x.ds.filter((d) => get(d).includes(c.k)).length / x.n;
                        const len = 14 + share * 62;
                        const a = (j / cats.length) * Math.PI * 2;
                        const wd = 0.32;
                        const p1 = [cx + Math.sin(a - wd) * len * 0.55, cy - Math.cos(a - wd) * len * 0.55];
                        const tip = [cx + Math.sin(a) * len, cy - Math.cos(a) * len];
                        const p2 = [cx + Math.sin(a + wd) * len * 0.55, cy - Math.cos(a + wd) * len * 0.55];
                        return <Path key={c.k} d={`M${cx},${cy}Q${p1[0]},${p1[1]} ${tip[0]},${tip[1]}Q${p2[0]},${p2[1]} ${cx},${cy}Z`} fill={SERIES[j]} fillOpacity={0.85} />;
                      })}
                      <KindDot kind={x.e.kind} x={cx} y={cy} u={u} size={14} />
                      <SText x={cx} y={cy + 84} u={u} size={13} color={few(x.n) ? C.dim : C.ink}>
                        {short(x.e.name, 24)}
                      </SText>
                    </G>
                  );
                })}
              </G>
            )}
          </Stage>
        </>
      )}
      <Phrase>{top && top.n ? `Chaque fleur est un lieu : ${L[0].e.name} fleurit surtout en « ${top.c.k.toLowerCase()} ».` : ''}</Phrase>
    </Card>
  );
}

const OTHER_OPTS: { value: CatKey; label: string }[] = [
  { value: 'genre', label: 'Genre' },
  { value: 'type', label: 'Type' },
  { value: 'meteo', label: 'Météo' },
  { value: 'moment', label: 'Moment' },
  { value: 'tags', label: 'Étiquettes' },
];

/** Genre, type, météo, moment, étiquettes — bulles. */
export function OthersModule(_: W) {
  const s = usePlace();
  const [ck, setCk] = useState<CatKey>('genre');
  const b = placeBubbles(s.st, s.cur, CAT_GET[ck]);
  return (
    <Card testID="mod-place-others">
      <ModuleHead title="Genre, type, météo, moment, étiquettes" form="bulles" />
      <Pills label="Croiser avec" value={ck} onChange={setCk} options={OTHER_OPTS} testID="place-others" strong />
      <Legend
        items={[
          { label: 'taille = nombre de rêves', color: '#ab9ae8', round: true },
          { label: 'vert = plus souvent que d’habitude', color: C.green, round: true },
          { label: 'rond vide = moins souvent', color: C.rose, ring: true },
        ]}
      />
      {!b.L.length || !b.cats.length ? (
        <Empty>Rien de noté sur cette période.</Empty>
      ) : (
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <View style={{ width: 140 }} />
            {b.cats.map((c) => (
              <Txt key={c.k} muted size={12} numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
                {c.k}
              </Txt>
            ))}
          </View>
          {b.L.map((x, i) => (
            <View key={x.e.id} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Txt size={14} numberOfLines={1} style={{ width: 140, color: few(x.n) ? C.dim : colors.text }}>
                {x.e.name}
              </Txt>
              {b.cats.map((c, j) => {
                const cell = b.cells[i][j];
                const size = cell.n ? 8 + Math.sqrt(cell.n / b.mx) * 28 : 0;
                const col = few(x.n) ? C.dim : cell.r >= 1.3 ? C.green : cell.r <= 0.75 ? null : '#ab9ae8';
                return (
                  <Pressable
                    key={c.k}
                    disabled={!cell.n}
                    onPress={() => s.open(`${x.e.name} × ${c.k}`, cell.ids)}
                    accessibilityLabel={`${x.e.name} × ${c.k} : ${cell.n} rêve${cell.n > 1 ? 's' : ''}`}
                    style={({ hovered }: PressState) => [styles.cell, hovered && cell.n > 0 && { backgroundColor: colors.surfaceHover }]}
                  >
                    {!cell.n ? (
                      <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: C.line2 }} />
                    ) : col ? (
                      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: col }} />
                    ) : (
                      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: C.rose }} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )}
      <Phrase>{b.best ? `${b.best.c} revient ${fmt1(b.best.r)} fois plus souvent ${withE(b.best.x.e)} que dans l’ensemble de tes rêves.` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Fiche d'un lieu
// =============================================================================================

const FicheCtx = createContext<PlaceFiche | null>(null);
export const FicheProvider = FicheCtx.Provider;
const useFiche = () => useContext(FicheCtx)!;

const KIND_L = { real: 'Lieu réel', imag: 'Lieu imaginaire', veh: 'Véhicule' };
const TERR_L: Record<PlaceTerrain, string> = { land: 'Terre', island: 'Île', water: 'Eau', shore: 'Rivage' };
const ROLES: [PlaceRole, string][] = [
  ['home', '⌂ Chez moi'],
  ['old', 'Ancien chez moi'],
  ['regular', 'Lieu régulier'],
  ['passage', 'De passage'],
];

/** Une tache d'aquarelle douce (couleurs du lieu), pour l'en-tête et le centre des dessins. */
function Stain(props: { id: string; cols: string[]; size: number }) {
  const cols = props.cols.length ? props.cols.slice(0, 4) : [GOLD];
  const spots = [
    [40, 46],
    [62, 36],
    [46, 70],
    [66, 64],
  ];
  return (
    <Svg width={props.size} height={props.size} viewBox="0 0 100 100" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        {cols.map((c, i) => (
          <RadialGradient key={i} id={`st-${props.id}-${i}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={c} stopOpacity={0.9} />
            <Stop offset="0.5" stopColor={c} stopOpacity={0.6} />
            <Stop offset="1" stopColor={c} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>
      {cols.map((_, i) => {
        const r = 46 * (1 - i * 0.16);
        return <Circle key={i} cx={spots[i][0]} cy={spots[i][1]} r={r} fill={`url(#st-${props.id}-${i})`} />;
      })}
    </Svg>
  );
}

/** L'en-tête du lieu — carte postale (modifiable sur place). */
export function PlaceHeader() {
  const s = usePlace();
  const f = useFiche();
  const e = f.e;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(e.name);
  const pal = f.palette;
  const cols = e.stainColor ? [e.stainColor] : pal;
  const home = e.role === 'home';
  const where = (() => {
    if (e.kind === 'veh') {
      const a = e.route ? s.places.get(e.route.fromId) : undefined;
      const b = e.route ? s.places.get(e.route.toId) : undefined;
      return a && b ? `Trajet : ${a.name} → ${b.name}` : 'Voyage sans trajet';
    }
    if (e.kind === 'real') {
      const place = [e.admin?.city, e.admin?.district].filter(Boolean).join(', ') || e.address || '';
      const dist = home ? 'c’est chez toi' : e.km !== undefined ? `${kmTxt(e.km)} ${dirOf(e.bearing!)} de chez toi` : '';
      return [place, dist].filter(Boolean).join(' · ');
    }
    const p = e.rel ? s.places.get(e.rel.id) : undefined;
    return p ? `${REL_L[e.rel!.dir]} « ${p.name} »` : 'Dans les Terres rêvées';
  })();
  const save = (fields: Record<string, unknown>) => appStore.save('places', e.id, fields);
  const setRole = (r: PlaceRole) => {
    if (r === 'home')
      for (const p of appStore.list('places')) if (p.id !== e.id && p.role === 'home') appStore.save('places', p.id, { role: 'old' });
    save({ role: r });
  };
  const sizes = Array.from({ length: 13 }, (_, i) => 1 + i / 2);
  const chip = (label: string, on: boolean, onPress: () => void, key: string, disabled = false) => (
    <Pressable key={key} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: on, disabled }} style={({ hovered }: PressState) => [styles.chip, on && styles.chipOn, disabled && { opacity: 0.4 }, !on && hovered && { backgroundColor: colors.surfaceHover }]}>
      <Text style={[styles.chipText, on && { color: colors.accentText }]}>{label}</Text>
    </Pressable>
  );
  const field = (label: string, children: ReactNode, note?: string) => (
    <View style={[styles.field, s.phone && { flexDirection: 'column', alignItems: 'flex-start' }]} key={label}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldBody}>
        {children}
        {!!note && (
          <Txt faint italic size={13}>
            {note}
          </Txt>
        )}
      </View>
    </View>
  );
  return (
    <View style={{ gap: 12 }} testID="place-header">
      <View style={styles.postcard}>
        <View style={[styles.postRow, s.phone && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <View style={{ width: 136, height: 136 }}>
            <Svg width={136} height={136} viewBox="0 0 220 220" style={{ position: 'absolute' }}>
              <Circle cx={110} cy={110} r={104} fill="#100e22" fillOpacity={0.55} stroke={GOLD} strokeOpacity={0.6} strokeWidth={1.5} />
              <Circle cx={110} cy={110} r={96} fill="none" stroke={GOLD} strokeOpacity={0.35} strokeWidth={6} strokeDasharray="1 5.2" />
              <Path d="M110,2L114,18L110,14L106,18ZM110,218L106,202L110,206L114,202ZM2,110L18,106L14,110L18,114ZM218,110L202,114L206,110L202,106Z" fill={GOLD} fillOpacity={0.85} />
            </Svg>
            <View style={styles.medal}>
              <Stain id={e.id} cols={cols} size={108} />
              <View style={{ position: 'absolute', left: 30, top: 30 }}>
                <PlaceIcon name={e.icon} size={48} color="#fffaf0" />
              </View>
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4, alignSelf: 'stretch' }}>
            <Text style={styles.fieldLabel}>NOM DU LIEU</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              onBlur={() => name.trim() && name.trim() !== e.name && save({ name: name.trim() })}
              onSubmitEditing={() => name.trim() && name.trim() !== e.name && save({ name: name.trim() })}
              style={styles.nameInput}
              accessibilityLabel="Nom du lieu"
              testID="place-header-name"
            />
            <Text style={[styles.kindLine, { color: KIND_COLORS[e.kind] }]}>
              {`${KIND_L[e.kind]}${e.kind !== 'veh' ? ' · ' + TERR_L[e.terrain] : ''} · ${placeSizeLabel(e.size)}`.toUpperCase()}
            </Text>
            {!!where && <Txt size={14}>{where}</Txt>}
          </View>
        </View>
        <View style={styles.badges}>
          {e.kind === 'real' && e.role !== 'passage' && <Text style={[styles.badge, { color: home ? GOLD : '#cbbdfa' }]}>{ROLES.find((r) => r[0] === e.role)![1]}</Text>}
          <Text style={styles.badge}>{plural(f.allHere.length, '1 rêve en tout', `${f.allHere.length} rêves en tout`)}</Text>
          {e.first !== null && <Text style={styles.badge}>{`depuis le ${dstr(e.first)}`}</Text>}
          <View style={{ flex: 1 }} />
          {s.onShowOnMap && e.kind !== 'veh' && e.lat !== undefined && (
            <Pressable onPress={() => s.onShowOnMap!(e.id)} accessibilityRole="button" accessibilityLabel={`Voir ${e.name} sur la carte`} style={styles.editBtn}>
              <AppIcon name="voir-carte" size={18} />
            </Pressable>
          )}
          <Pressable onPress={() => setEdit(!edit)} accessibilityRole="button" accessibilityState={{ expanded: edit }} style={[styles.editBtn, edit && { backgroundColor: GOLD, borderColor: GOLD }]} testID="place-header-edit">
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: edit ? colors.accentText : GOLD }}>{edit ? 'Fermer' : '✎ Modifier'}</Text>
          </Pressable>
        </View>
      </View>
      {edit && (
        <View style={styles.editPanel} testID="place-header-panel">
          {field(
            'NATURE',
            (
              [
                ['real', 'Réel'],
                ['imag', 'Imaginaire'],
                ['veh', 'Véhicule'],
              ] as const
            ).map(([k, l]) => chip(l, e.kind === k, () => save({ real: k === 'real' }), k, (k === 'veh') !== (e.kind === 'veh'))),
            e.kind === 'veh' ? 'un véhicule reste un véhicule' : 'un lieu ne peut pas devenir un véhicule',
          )}
          {e.kind !== 'veh' &&
            field(
              'TERRE OU EAU',
              (Object.keys(TERR_L) as PlaceTerrain[]).map((k) => chip(TERR_L[k], e.terrain === k, () => save({ terrain: k }), k)),
            )}
          {field(
            'TAILLE SUR LA CARTE',
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
              {sizes.map((lv) => {
                const d = 6 + (lv - 1) * 2.2;
                return (
                  <Pressable key={lv} onPress={() => save({ size: lv })} accessibilityLabel={placeSizeLabel(lv)} style={{ width: d + 10, height: d + 10, alignItems: 'center', justifyContent: 'center', borderRadius: (d + 10) / 2, borderWidth: lv === e.size ? 1.5 : 0, borderColor: GOLD }}>
                    <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: lv <= e.size ? GOLD : C.line2 }} />
                  </Pressable>
                );
              })}
              <Txt size={14} style={{ color: GOLD, marginLeft: 6 }}>
                {placeSizeLabel(e.size)}
              </Txt>
            </View>,
          )}
          {field(
            'DANS TA VIE',
            e.kind === 'real' ? ROLES.map(([k, l]) => chip(l, e.role === k, () => setRole(k), k)) : null,
            e.kind !== 'real' ? 'seulement pour un lieu réel' : home ? 'les distances partent d’ici' : e.role === 'old' ? 'on peut aussi mesurer depuis ici' : '',
          )}
          {field(
            e.kind === 'real' ? 'ADRESSE' : e.kind === 'veh' ? 'TRAJET' : 'OÙ SE TROUVE-T-IL',
            <>
              {chip('Changer', false, () => s.editPlace(e.id), 'change')}
              <Txt size={14}>{e.kind === 'real' ? e.address ?? '' : where}</Txt>
            </>,
          )}
          {field(
            'TACHE SUR LA CARTE',
            <>
              {chip('Automatique', !e.stainColor, () => save({ stainColor: null }), 'auto')}
              {pal.slice(0, 5).map((c, i) => (
                <Pressable key={c} onPress={() => save({ stainColor: c })} accessibilityLabel="Fixer cette couleur" style={{ padding: 2, borderRadius: 14, borderWidth: e.stainColor === c ? 2 : 0, borderColor: '#fffaf0' }}>
                  <WatercolorDot color={c} size={24} seed={i + 3} />
                </Pressable>
              ))}
            </>,
            !pal.length ? 'pas encore de couleur dans ses rêves' : e.stainColor ? 'couleur fixée' : 'les couleurs de tes rêves',
          )}
        </View>
      )}
    </View>
  );
}

/** En bref — tuiles. */
export function BriefModule() {
  const s = usePlace();
  const f = useFiche();
  const n = f.here.length;
  const dl = f.herePrev === null ? null : n > f.herePrev.length ? { text: `▲ ${n - f.herePrev.length}`, color: C.green } : n < f.herePrev.length ? { text: `▼ ${f.herePrev.length - n}`, color: C.rose } : { text: '=', color: colors.faint };
  const g = gapsDays(f);
  const mg = avgOf(g);
  const mx = g.length ? Math.max(...g) : 0;
  return (
    <Card testID="mod-fiche-brief">
      <ModuleHead title="En bref" form="tuiles" />
      <View style={styles.kpis}>
        <Tile phone={s.phone} label="RÊVES ICI" value={String(n)} sub={s.kind === 'all' ? 'depuis le début' : 'sur la période'} delta={dl} />
        <Tile phone={s.phone} label="PART DE TES RÊVES" value={s.cur.length ? pct(n / s.cur.length) : '—'} sub={`${n} sur ${s.cur.length}`} />
        <Tile phone={s.phone} label="RANG" value={f.rank ? `${f.rank}${f.rank === 1 ? 'ᵉʳ' : 'ᵉ'}` : '—'} sub={`sur ${f.ranked} lieux rêvés`} />
        <Tile phone={s.phone} label="PREMIÈRE FOIS" small value={f.e.first !== null ? dshort(f.e.first, s.today) : '—'} sub={f.e.first !== null ? ago(f.e.first, s.today) : ''} />
        <Tile phone={s.phone} label="DERNIÈRE FOIS" small value={f.e.last !== null ? dshort(f.e.last, s.today) : '—'} sub={f.e.last !== null ? ago(f.e.last, s.today) : ''} />
        <Tile phone={s.phone} label="RYTHME" value={mg !== null ? `~${Math.max(1, Math.round(mg))} j` : '—'} sub={mg !== null ? `entre deux rêves ; plus long silence : ${spanTxt(mx)}` : 'rêvé une seule fois'} />
      </View>
      <Phrase>{s.kind === 'all' ? '' : `▲▼ : comparé à ${previousName(s.kind, s.prev)}.`}</Phrase>
    </Card>
  );
}

const RADAR_KEYS: MeasKey[] = ['humeur', 'lucidite', 'clarte', 'reveil', 'energie', 'qualite'];

/** Son climat — empreinte. */
export function ClimateModule({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 400;
  const cx = 300;
  const cy = 205;
  const R = 150;
  const N = RADAR_KEYS.length;
  const pt = (i: number, r: number) => [cx + Math.sin((i / N) * Math.PI * 2) * r, cy - Math.cos((i / N) * Math.PI * 2) * r];
  const pg = RADAR_KEYS.map((k, i) => pt(i, R * (measNorm(k, s.cur) ?? 0)));
  const ph = RADAR_KEYS.map((k, i) => pt(i, R * (measNorm(k, f.here) ?? 0)));
  const diffs = RADAR_KEYS.map((k) => {
    const a = measNorm(k, f.here);
    const b = measNorm(k, s.cur);
    return { k, d: a !== null && b !== null ? a - b : 0 };
  }).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const col = (f.e.stainColor ?? f.palette[0]) || GOLD;
  return (
    <Card testID="mod-fiche-climate">
      <ModuleHead title="Son climat" form="empreinte" />
      <Legend
        items={[
          { label: 'ce lieu', color: GOLD, round: true },
          { label: 'tous tes rêves', color: C.lav, line: true },
        ]}
      />
      {!f.here.length ? (
        <Empty>Pas de rêve ici sur cette période.</Empty>
      ) : (
        <Stage w={w} H={H} testID="climate">
          {(u) => (
            <G>
              {[0.25, 0.5, 0.75, 1].map((q) => (
                <Path key={q} d={polyPath(RADAR_KEYS.map((_, i) => pt(i, R * q)))} fill="none" stroke={C.line} strokeWidth={u} />
              ))}
              {RADAR_KEYS.map((k, i) => {
                const [x, y] = pt(i, R);
                const [lx, ly] = pt(i, R + 26);
                const a = avgOf(f.here.map(MEAS[k].get));
                return (
                  <G key={k}>
                    <Path d={`M${cx},${cy}L${x},${y}`} stroke={C.line} strokeWidth={u} />
                    <SText x={lx} y={ly - 7} u={u} size={12} color={C.lav}>
                      {MEAS[k].lab}
                    </SText>
                    <SText x={lx} y={ly + 8} u={u} size={11} italic color={GOLD}>
                      {a !== null ? measWord(k, a) : '—'}
                    </SText>
                  </G>
                );
              })}
              <Path d={polyPath(ph)} fill={col} fillOpacity={0.35} stroke={GOLD} strokeWidth={2.2 * u} strokeLinejoin="round" />
              <Path d={polyPath(pg)} fill="none" stroke={C.lav} strokeOpacity={0.9} strokeWidth={1.5 * u} strokeDasharray={`${5 * u} ${4 * u}`} />
              {ph.map((p, i) => (
                <SDot key={i} x={p[0]} y={p[1]} u={u} size={8} fill={GOLD} />
              ))}
            </G>
          )}
        </Stage>
      )}
      <Phrase>{few(f.here.length) ? 'Peu de rêves : l’empreinte se dessinera avec le temps.' : diffs[0].d ? `Ce qui le distingue le plus : ${MEAS[diffs[0].k].lab.toLowerCase()} ${diffs[0].d > 0 ? 'plus haute' : 'plus basse'} que d’habitude.` : ''}</Phrase>
    </Card>
  );
}

/** Qui tu y croises — orbite. */
export function OrbitModule({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 420;
  const cx = 300;
  const cy = 210;
  const L = peopleHere(f, s.people).slice(0, 12);
  const mx = Math.max(1, ...L.map((x) => x.k));
  const cols = f.e.stainColor ? [f.e.stainColor] : f.palette;
  return (
    <Card testID="mod-fiche-orbit">
      <ModuleHead title="Qui tu y croises" form="orbite" />
      <Legend
        items={[
          { label: 'vraie personne', color: KIND_COLORS.real, ring: true },
          { label: 'imaginaire', color: KIND_COLORS.imag, ring: true },
          { label: 'plus près = plus souvent ici', color: GOLD, line: true },
        ]}
      />
      <Stage w={w} H={H} testID="orbit">
        {(u) => (
          <G>
            <Defs>
              <RadialGradient id={`orb-${f.e.id}`} cx="42%" cy="40%" r="50%">
                <Stop offset="0" stopColor={cols[0] ?? GOLD} stopOpacity={0.93} />
                <Stop offset="0.6" stopColor={cols[1] ?? cols[0] ?? GOLD} stopOpacity={0.55} />
                <Stop offset="1" stopColor={cols[1] ?? cols[0] ?? GOLD} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {[80, 135, 185].map((r, i) => (
              <Path key={r} d={cPath(cx, cy, r)} fill="none" stroke={C.line2} strokeOpacity={0.8 - i * 0.2} strokeWidth={u} strokeDasharray={`${2 * u} ${6 * u}`} />
            ))}
            {L.map((x, i) => {
              const ring = x.k / mx > 0.5 ? 80 : x.k / mx > 0.22 ? 135 : 185;
              const a = i * 2.39996 + 0.3;
              const px = cx + Math.sin(a) * ring;
              const py = cy - Math.cos(a) * ring * 0.92;
              return <Path key={x.p.id} d={`M${cx},${cy}L${px},${py}`} stroke={GOLD} strokeOpacity={0.45} strokeWidth={(ring === 80 ? 2.5 : ring === 135 ? 1.4 : 0.8) * u} />;
            })}
            <Circle cx={cx} cy={cy} r={35 * u} fill={`url(#orb-${f.e.id})`} />
            <SText x={cx} y={cy} u={u} size={12} serif color="#fffaf0">
              {short(f.e.name, 16)}
            </SText>
            {L.map((x, i) => {
              const ring = x.k / mx > 0.5 ? 80 : x.k / mx > 0.22 ? 135 : 185;
              const a = i * 2.39996 + 0.3;
              const px = cx + Math.sin(a) * ring;
              const py = cy - Math.cos(a) * ring * 0.92;
              const sz = 22 + Math.sqrt(x.k / mx) * 22;
              const c = x.p.real ? KIND_COLORS.real : KIND_COLORS.imag;
              const tap = () => s.open(`${x.p.name} · ${f.e.name}`, x.ids);
              return (
                <G key={x.p.id} onPress={tap}>
                  <SDot x={px} y={py} u={u} size={sz} fill={C.plate} stroke={c} strokeW={2} />
                  <SText x={px} y={py} u={u} size={sz * 0.5} serif color={c}>
                    {(x.p.name.trim()[0] ?? '?').toUpperCase()}
                  </SText>
                  <SText x={px} y={py + (sz / 2 + 9) * u} u={u} size={11} color={C.ink}>
                    {short(x.p.name, 18)}
                  </SText>
                </G>
              );
            })}
            {!L.length && (
              <SText x={cx} y={cy + 70} u={u} size={12} italic color={C.mute}>
                personne croisée ici sur la période
              </SText>
            )}
          </G>
        )}
      </Stage>
      <Phrase>{!L.length ? 'Tu n’y as croisé personne pour l’instant.' : `${L[0].p.name} t’y accompagne le plus souvent (${L[0].k} rêve${L[0].k > 1 ? 's' : ''}).`}</Phrase>
    </Card>
  );
}

/** Sa place dans ton monde — selon le type (imaginaire : fil d'Ariane et boussole ; réel : poupées russes ; véhicule : ports). */
export function WorldModule({ w }: W) {
  const f = useFiche();
  if (f.e.kind === 'imag') return <CompassView w={w} />;
  if (f.e.kind === 'veh') return <PortsView w={w} />;
  return <NestView w={w} />;
}

function NestView({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 400;
  const ch = placeChain(f.e, s.places) ?? [f.e.name];
  const kids = kidsOf(f.e, s.places);
  const nC = ch.length;
  const cx = 300;
  const cy = 215;
  const cols = f.e.stainColor ? [f.e.stainColor] : f.palette;
  return (
    <Card testID="mod-fiche-world">
      <ModuleHead title="Sa place dans ton monde" form="poupées russes" />
      {kids.length > 0 && <Legend items={[{ label: 'petits ronds = ce qu’il contient', color: KIND_COLORS.imag, ring: true }]} />}
      <Stage w={w} H={H} testID="nest">
        {(u) => (
          <G>
            <Defs>
              <RadialGradient id={`nest-${f.e.id}`} cx="42%" cy="40%" r="50%">
                <Stop offset="0" stopColor={cols[0] ?? GOLD} stopOpacity={0.93} />
                <Stop offset="0.55" stopColor={cols[1] ?? cols[0] ?? GOLD} stopOpacity={0.55} />
                <Stop offset="1" stopColor={cols[2] ?? cols[0] ?? GOLD} stopOpacity={0.2} />
              </RadialGradient>
            </Defs>
            {ch.map((l, i) => {
              const r = 190 - i * (150 / Math.max(1, nC - 1));
              const yc = cy + i * 6;
              const c = SERIES[(i + 1) % SERIES.length];
              if (i === nC - 1)
                return (
                  <G key={i}>
                    <Circle cx={cx} cy={yc} r={Math.min(r, 60)} fill={`url(#nest-${f.e.id})`} stroke={GOLD} strokeWidth={2 * u} />
                    <SText x={cx} y={yc} u={u} size={13} serif color="#fffaf0">
                      {short(l, 18)}
                    </SText>
                  </G>
                );
              return (
                <G key={i}>
                  <Path d={cPath(cx, yc, r)} fill={c} fillOpacity={0.06 + i * 0.03} stroke={c} strokeOpacity={0.7} strokeWidth={1.2 * u} />
                  <SText x={cx} y={yc - r + 13} u={u} size={12} color={c} spacing={0.7}>
                    {short(l, 30).toUpperCase()}
                  </SText>
                </G>
              );
            })}
            {kids.map((k, j) => {
              const a = -0.9 + j * 0.8;
              const px = cx + Math.sin(a) * 44;
              const py = cy + (nC - 1) * 6 + 72 + Math.cos(a) * 6;
              return (
                <G key={k.id} onPress={() => s.openPlace(k.id)}>
                  <KindDot kind={k.kind} x={px} y={py} u={u} size={16} />
                  <SText x={px} y={py + 16 * u} u={u} size={10} color={C.lav}>
                    {short(k.name, 18)}
                  </SText>
                </G>
              );
            })}
          </G>
        )}
      </Stage>
      <Phrase>{f.e.kind === 'real' ? `${f.e.name} : ${ch.slice(1, -1).join(' › ')}.` : ''}</Phrase>
    </Card>
  );
}

function CompassView({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 430;
  const e = f.e;
  const ch = placeChain(e, s.places);
  const cx = 300;
  const cy = 230;
  const bearing = e.km !== undefined && e.km >= 1 ? e.bearing ?? null : null;
  const txt = !s.home ? 'Pas de « chez toi »' : e.km === undefined ? 'Sans position' : e.km < 1 ? 'Tout près de chez toi' : kmTxt(e.km);
  const sub = !s.home ? 'choisis-le dans la fiche d’un vrai lieu' : e.km === undefined ? 'pose-le sur la carte' : e.km < 1 ? 'à deux pas' : `${dirOf(e.bearing!)} de chez toi, sur ta carte`;
  return (
    <Card testID="mod-fiche-world">
      <ModuleHead title="Sa place dans ton monde" form="fil d’Ariane et boussole" />
      <Stage w={w} H={H} testID="compass">
        {(u) => {
          const W2 = ch ? 560 / ch.length : 0;
          return (
            <G>
              {ch?.map((l, i) => {
                const x = 20 + W2 * (i + 0.5);
                const last = i === ch.length - 1;
                return (
                  <G key={i}>
                    <Path d={pillPath(x - (W2 - 10) / 2, x + (W2 - 10) / 2, 46, 40 * u)} fill={last ? GOLD : C.plate} stroke={last ? GOLD : C.line2} strokeWidth={u} />
                    <SText x={x} y={46} u={u} size={12} bold={last} color={last ? colors.accentText : C.lav}>
                      {short(l, Math.max(6, Math.floor(W2 / (7.5 * u))))}
                    </SText>
                    {i > 0 && (
                      <SText x={20 + W2 * i} y={46} u={u} size={18} color={GOLD}>
                        ›
                      </SText>
                    )}
                  </G>
                );
              })}
              {Array.from({ length: 32 }, (_, k) => {
                const a = (k / 32) * Math.PI * 2;
                const l = k % 8 === 0 ? 18 : k % 4 === 0 ? 12 : 6;
                return <Path key={k} d={`M${cx + Math.sin(a) * 110},${cy - Math.cos(a) * 110}L${cx + Math.sin(a) * (110 - l)},${cy - Math.cos(a) * (110 - l)}`} stroke={GOLD} strokeOpacity={0.7} strokeWidth={(k % 8 === 0 ? 2 : 1) * u} />;
              })}
              <Path d={cPath(cx, cy, 110)} fill="none" stroke={GOLD} strokeOpacity={0.6} strokeWidth={1.2 * u} />
              <Path d={cPath(cx, cy, 86)} fill="none" stroke={GOLD} strokeOpacity={0.3} strokeWidth={0.6 * u} />
              {(
                [
                  ['N', 0],
                  ['E', 90],
                  ['S', 180],
                  ['O', 270],
                ] as [string, number][]
              ).map(([l, a]) => (
                <SText key={l} x={cx + Math.sin((a * Math.PI) / 180) * 128} y={cy - Math.cos((a * Math.PI) / 180) * 128} u={u} size={15} serif color={GOLD}>
                  {l}
                </SText>
              ))}
              {bearing !== null &&
                (() => {
                  const a = (bearing * Math.PI) / 180;
                  return (
                    <Path
                      d={`M${cx + Math.sin(a) * 96},${cy - Math.cos(a) * 96}L${cx + Math.sin(a + 1.57) * 9},${cy - Math.cos(a + 1.57) * 9}L${cx - Math.sin(a) * 30},${cy + Math.cos(a) * 30}L${cx + Math.sin(a - 1.57) * 9},${cy - Math.cos(a - 1.57) * 9}Z`}
                      fill={GOLD}
                      fillOpacity={0.95}
                    />
                  );
                })()}
              <SDot x={cx} y={cy} u={u} size={12} fill={C.card} stroke={GOLD} strokeW={2} />
              <SText x={cx} y={cy + 160} u={u} size={20} serif color={C.ink}>
                {txt}
              </SText>
              <SText x={cx} y={cy + 184} u={u} size={13} color={C.lav}>
                {sub}
              </SText>
            </G>
          );
        }}
      </Stage>
      <Phrase>{s.home && e.km !== undefined && e.km >= 1 ? `Un lieu imaginaire a aussi sa place sur ta carte : à ${kmTxt(e.km)} ${dirOf(e.bearing!)} de chez toi, mesuré comme un vrai lieu.` : 'Le fil d’Ariane en haut, la boussole en bas.'}</Phrase>
    </Card>
  );
}

function PortsView({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 400;
  const cx = 300;
  const cy = 200;
  const cp = neighbours(f, s.places).slice(0, 6);
  const mx = Math.max(1, ...cp.map((c) => c.k));
  const a = f.e.route ? s.places.get(f.e.route.fromId) : undefined;
  const b = f.e.route ? s.places.get(f.e.route.toId) : undefined;
  return (
    <Card testID="mod-fiche-world">
      <ModuleHead title="Sa place dans ton monde" form="ports d’attache" />
      <Stage w={w} H={H} testID="ports">
        {(u) => (
          <G>
            <SText x={cx} y={22} u={u} size={12} italic color={C.mute}>
              {a && b ? `trajet : ${a.name} → ${b.name}` : 'pas de trajet : il voyage librement'}
            </SText>
            <Path d={cPath(cx, cy, 130)} fill="none" stroke={C.line2} strokeOpacity={0.8} strokeWidth={u} strokeDasharray={`${2 * u} ${6 * u}`} />
            {cp.map((c, j) => {
              const an = -Math.PI / 2 + (j / Math.max(1, cp.length)) * Math.PI * 2 + 0.4;
              const px = cx + Math.cos(an) * 130;
              const py = cy + Math.sin(an) * 130 * 0.9;
              return (
                <G key={c.e.id} onPress={() => s.open(`${f.e.name} · ${c.e.name}`, c.ids)}>
                  <Path d={`M${cx},${cy}L${px},${py}`} stroke={KIND_COLORS.veh} strokeOpacity={0.7} strokeWidth={2 * u} strokeDasharray={`${6 * u} ${4 * u}`} />
                  <KindDot kind={c.e.kind} x={px} y={py} u={u} size={10 + (c.k / mx) * 12} />
                  <SText x={px} y={py + 18 * u} u={u} size={11} color={C.lav}>
                    {`${short(c.e.name, 20)} · ${c.k}`}
                  </SText>
                </G>
              );
            })}
            <SDot x={cx} y={cy} u={u} size={30} shape="diamond" fill={KIND_COLORS.veh} />
            <SText x={cx} y={cy + 34 * u} u={u} size={14} serif color={KIND_COLORS.veh}>
              {f.e.name}
            </SText>
          </G>
        )}
      </Stage>
      <Phrase>{cp[0] ? `Un véhicule n’a pas de place fixe : il te mène surtout à ${cp[0].e.name}.` : 'Un véhicule n’a pas de place fixe.'}</Phrase>
    </Card>
  );
}

/** Ses visites dans le temps — spirale. */
export function SpiralModule({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 420;
  const cx = 300;
  const cy = 210;
  const turnDays = s.kind === '30' ? 7 : s.kind === 'all' ? 365.25 : 30.44;
  const t0 = dayMs(s.range.start);
  const tEnd = Math.min(dayMs(s.range.end), dayMs(s.today)) + DAY_MS;
  const tot = Math.max(DAY_MS, tEnd - t0);
  const turns = Math.max(1, tot / (turnDays * DAY_MS));
  const pos = (t: number) => {
    const uu = (t - t0) / (turnDays * DAY_MS);
    const a = uu * Math.PI * 2;
    const r = 40 + (uu / turns) * 150;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  };
  const pts = Array.from({ length: 401 }, (_, k) => pos(t0 + (tot * k) / 400));
  const marks: [number, string][] =
    s.kind === '30'
      ? [1, 8, 15, 22, 29].map((d) => [dayMs(`${s.range.start.slice(0, 8)}${String(d).padStart(2, '0')}`), `${d} ${MONTHS_SHORT[Number(s.range.start.slice(5, 7)) - 1]}`] as [number, string]).filter(([t]) => t < tEnd)
      : s.kind === 'all'
        ? Array.from({ length: Math.ceil(turns) }, (_, i) => {
            const t = t0 + i * 365.25 * DAY_MS;
            const d = new Date(t);
            return [t, `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`] as [number, string];
          })
        : bucketsOf(s.kind, s.range, s.today)
            .filter((_, i) => s.kind !== '1a' || i % 2 === 0)
            .map((b) => [dayMs(b.start), b.lab] as [number, string]);
  const cols = f.e.stainColor ? [f.e.stainColor] : f.palette;
  return (
    <Card testID="mod-fiche-spiral">
      <ModuleHead title="Ses visites dans le temps" form="spirale" />
      <Legend
        items={[
          { label: `un tour = ${s.kind === '30' ? 'une semaine' : s.kind === 'all' ? 'une année' : 'un mois'}`, color: C.line2, line: true },
          { label: 'couleur = humeur ; halo = lucide', grad: MOOD_COLORS },
        ]}
      />
      <Stage w={w} H={H} testID="spiral">
        {(u) => (
          <G>
            <Defs>
              <RadialGradient id={`sp-${f.e.id}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={cols[0] ?? GOLD} stopOpacity={0.8} />
                <Stop offset="0.6" stopColor={cols[1] ?? cols[0] ?? GOLD} stopOpacity={0.33} />
                <Stop offset="1" stopColor={cols[1] ?? cols[0] ?? GOLD} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={cx} cy={cy} r={26 * u} fill={`url(#sp-${f.e.id})`} />
            <Path d={smoothPath(pts)} fill="none" stroke={C.line2} strokeOpacity={0.9} strokeWidth={1.2 * u} />
            {marks.map(([t, l], i) => {
              const [x, y] = pos(t);
              return (
                <SText key={i} x={x} y={y - 12 * u} u={u} size={10} color={C.mute}>
                  {l}
                </SText>
              );
            })}
            {f.here.map((d) => {
              const [x, y] = pos(d.t + DAY_MS / 2);
              const lucid = (d.lucid ?? 0) >= 1;
              return (
                <G key={d.id} onPress={() => s.openDream(d.id)}>
                  {lucid && <SDot x={x} y={y} u={u} size={22} fill="#f3e7c4" opacity={0.35} />}
                  <SDot x={x} y={y} u={u} size={lucid ? 15 : 11} fill={d.mood !== null ? MOOD_COLORS[d.mood] : C.lav} stroke={C.card} strokeW={2} />
                </G>
              );
            })}
          </G>
        )}
      </Stage>
      <Phrase>{f.here.length ? 'Le temps s’enroule autour du lieu : les rêves qui reviennent à la même saison s’alignent.' : ''}</Phrase>
    </Card>
  );
}

const WORD_C = { emo: '#cbbdfa', tags: GOLD, genre: C.green };

/** Ce que tu y ressens — nuage de mots. */
export function WordsModule(_: W) {
  const s = usePlace();
  const f = useFiche();
  const [by, setBy] = useState<'tout' | 'emo' | 'tags' | 'genre'>('tout');
  const items = placeWords(f, s.cur, by);
  const mx = Math.max(1, ...items.map((x) => x.k));
  const shown = [...items].sort((a, b) => hash01(a.w + f.e.id) - hash01(b.w + f.e.id)).slice(0, 26);
  const top = [...items].sort((a, b) => b.r * Math.min(1, b.k / 2) - a.r * Math.min(1, a.k / 2))[0];
  return (
    <Card testID="mod-fiche-words">
      <ModuleHead title="Ce que tu y ressens" form="nuage de mots" />
      <Pills
        label="Montrer"
        value={by}
        onChange={setBy}
        options={[
          { value: 'tout', label: 'Tout' },
          { value: 'emo', label: 'Émotions' },
          { value: 'tags', label: 'Étiquettes' },
          { value: 'genre', label: 'Genres et types' },
        ]}
        testID="place-words"
      />
      <Legend
        items={[
          { label: 'émotions', color: WORD_C.emo, round: true },
          { label: 'étiquettes', color: WORD_C.tags, round: true },
          { label: 'genres, types', color: WORD_C.genre, round: true },
          { label: 'souligné = bien plus qu’ailleurs', color: GOLD, line: true },
        ]}
      />
      {!items.length ? (
        <Empty>Pas de mots sur cette période.</Empty>
      ) : (
        <View style={styles.words}>
          {shown.map((x) => {
            const special = x.r >= 1.5;
            return (
              <Text
                key={x.kind + x.w}
                accessibilityLabel={`${x.w} : ${x.k} rêve${x.k > 1 ? 's' : ''}`}
                style={{
                  fontFamily: special ? fonts.displayItalic : fonts.body,
                  fontSize: Math.round(14 + Math.sqrt(x.k / mx) * 22),
                  color: WORD_C[x.kind],
                  opacity: 0.55 + Math.min(1, x.k / mx) * 0.45,
                  textDecorationLine: special ? 'underline' : 'none',
                  textDecorationColor: 'rgba(232,196,143,0.4)',
                }}
              >
                {x.w}
              </Text>
            );
          })}
        </View>
      )}
      <Phrase>{top && top.k >= 2 && top.r >= 1.5 ? `« ${top.w} » est le mot ${deName(f.e.name)} : ${fmt1(top.r)} fois plus qu’ailleurs.` : items.length ? 'Taille = combien de fois ; en italique souligné = typique de ce lieu.' : ''}</Phrase>
    </Card>
  );
}

/** Ses lieux voisins — constellation. */
export function NeighboursModule({ w }: W) {
  const s = usePlace();
  const f = useFiche();
  const H = 420;
  const cx = 300;
  const cy = 210;
  const L = neighbours(f, s.places).slice(0, 10);
  const mx = Math.max(1, ...L.map((x) => x.k));
  return (
    <Card testID="mod-fiche-neigh">
      <ModuleHead title="Ses lieux voisins" form="constellation" />
      <Legend
        items={[
          { label: 'trait doré = souvent dans le même rêve', color: GOLD, line: true },
          { label: 'plus près = plus souvent', color: '#cbbdfa', round: true },
        ]}
      />
      <Stage w={w} H={H} testID="neighbours">
        {(u) => (
          <G>
            {Array.from({ length: 40 }, (_, k) => (
              <SDot key={k} x={hash01('s' + k + f.e.id) * 600} y={hash01('t' + k + f.e.id) * H} u={u} size={1.5 + hash01('u' + k) * 1.5} fill={colors.text} opacity={0.35} />
            ))}
            {L.map((x, i) => {
              const a = i * 2.39996 + 0.6;
              const r = 175 - (x.k / mx) * 85;
              const px = cx + Math.sin(a) * r * 1.35;
              const py = cy - Math.cos(a) * r * 0.95;
              const slot = x.k / mx > 0.6 ? 1 : x.k / mx > 0.3 ? 2 : 3;
              return <Path key={x.e.id} d={`M${cx},${cy}L${px},${py}`} stroke={slot === 1 ? GOLD : '#cbbdfa'} strokeOpacity={slot === 1 ? 0.9 : 0.6} strokeWidth={(slot === 1 ? 2.4 : slot === 2 ? 1.4 : 0.8) * u} />;
            })}
            {L.map((x, i) => {
              const a = i * 2.39996 + 0.6;
              const r = 175 - (x.k / mx) * 85;
              const px = cx + Math.sin(a) * r * 1.35;
              const py = cy - Math.cos(a) * r * 0.95;
              const tap = () => s.open(`${f.e.name} · ${x.e.name}`, x.ids);
              return (
                <G key={x.e.id} onPress={tap}>
                  <KindDot kind={x.e.kind} x={px} y={py} u={u} size={9 + (x.k / mx) * 12} />
                  <SText x={px} y={py + 16 * u} u={u} size={11} color={C.lav}>
                    {`${short(x.e.name, 20)} · ${x.k}`}
                  </SText>
                </G>
              );
            })}
            <SDot x={cx} y={cy} u={u} size={44} shape="star" fill={GOLD} opacity={0.2} />
            <SDot x={cx} y={cy} u={u} size={34} shape="star" fill={GOLD} />
            <SText x={cx} y={cy + 28 * u} u={u} size={13} serif color={GOLD}>
              {short(f.e.name, 24)}
            </SText>
            {!L.length && (
              <SText x={cx} y={cy + 60 * u} u={u} size={12} italic color={C.mute}>
                toujours seul dans ses rêves
              </SText>
            )}
          </G>
        )}
      </Stage>
      <Phrase>{!L.length ? 'Toujours seul dans ses rêves.' : `Son plus fidèle voisin : ${L[0].e.name} (${L[0].k} rêve${L[0].k > 1 ? 's' : ''} ensemble).`}</Phrase>
    </Card>
  );
}

/** Les nuits qui y mènent — recette. */
export function RecipeModule(_: W) {
  const s = usePlace();
  const f = useFiche();
  const withNight = f.here.filter((d) => d.quality !== null || d.factors.length || d.sleepPlaces.length);
  const facts = ratioList(f, s.cur, (d) => d.factors)
    .filter((x) => x.n >= 2 && x.r >= 1.2)
    .slice(0, 3);
  const sp = ratioList(f, s.cur, (d) => d.sleepPlaces)
    .filter((x) => x.n >= 1)
    .sort((a, b) => b.n - a.n)[0];
  const q = avgOf(f.here.map((d) => d.quality));
  const chance = Math.max(1, Math.round(s.cur.length / Math.max(1, f.here.length)));
  const ing = (txt: string, c: string, key: string) => (
    <Text key={key} style={[styles.ingredient, { borderColor: c + '77', backgroundColor: c + '14' }]}>
      {'✦ ' + txt}
    </Text>
  );
  return (
    <Card testID="mod-fiche-recipe">
      <ModuleHead title="Les nuits qui y mènent" form="recette" />
      <View style={styles.recipe}>
        {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
          <View
            key={k}
            style={[
              styles.corner,
              k[0] === 't' ? { top: 10, borderTopWidth: 1.5 } : { bottom: 10, borderBottomWidth: 1.5 },
              k[1] === 'l' ? { left: 10, borderLeftWidth: 1.5 } : { right: 10, borderRightWidth: 1.5 },
            ]}
          />
        ))}
        <Text style={styles.kicker}>RECETTE</Text>
        <Title size={28}>{`Pour rêver ${deName(f.e.name)}`}</Title>
        <Txt italic muted size={14}>
          {withNight.length ? `d’après ${plural(withNight.length, '1 nuit', `${withNight.length} nuits`)} ${s.kind === 'all' ? 'depuis le début' : 'sur la période'}` : 'pas encore de nuit notée avant ces rêves'}
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {facts.length ? facts.map((x) => ing(`une soirée « ${x.k} » (×${fmt1(x.r)})`, GOLD, x.k)) : withNight.length ? <Txt key="none" faint italic size={14}>aucune soirée particulière</Txt> : null}
          {sp && ing(`dormir « ${sp.k} »`, '#9fd0c8', 'sp')}
          {q !== null && ing(`une nuit ${measWord('qualite', q).toLowerCase()}`, '#ab9ae8', 'q')}
          {f.here.length > 0 && (
            <Txt key="chance" faint italic size={14} style={{ paddingVertical: 5 }}>
              {`et un peu de chance : 1 rêve sur ${chance}`}
            </Txt>
          )}
        </View>
      </View>
      <Phrase>Les ingrédients = ce qui revient le plus souvent la veille, comparé à tes autres nuits.</Phrase>
    </Card>
  );
}

const LUC_SHORT = ['', 'un peu', 'assez', 'bien', 'très', 'totalement'];

/** Ses rêves — cartes. */
export function DreamCardsModule(_: W) {
  const s = usePlace();
  const f = useFiche();
  const L = [...f.here].sort((a, b) => b.t - a.t || b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  return (
    <Card testID="mod-fiche-dreams">
      <ModuleHead title="Ses rêves" form="cartes" />
      {!L.length ? (
        <Empty>Pas de rêve ici sur cette période.</Empty>
      ) : (
        <View style={styles.cards}>
          {L.map((d, i) => {
            const ppl = d.people.map((id) => s.people.get(id)).filter((p): p is PPerson => !!p).slice(0, 2);
            const oth = d.places.filter((id) => id !== f.e.id).map((id) => s.places.get(id)).filter((p): p is PPlace => !!p).slice(0, 1);
            return (
              <Pressable key={d.id} onPress={() => s.openDream(d.id)} accessibilityRole="button" testID="fiche-dream-card" style={({ hovered }: PressState) => [styles.dreamCard, { flexBasis: s.phone ? '100%' : '48%' }, hovered && { borderColor: colors.border }]}>
                {d.colors.slice(0, 2).map((c, k) => (
                  <View key={c} style={{ position: 'absolute', right: -20 + k * 26, bottom: -26 + k * 8, opacity: 0.55 }} pointerEvents="none">
                    <WatercolorDot color={c} size={80} seed={i + k + 2} />
                  </View>
                ))}
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Txt faint size={12}>{`${dstr(d.t)}${(d.lucid ?? 0) >= 1 ? ` · ${LUC_SHORT[d.lucid!]} lucide` : ''}`}</Txt>
                    <Title size={18} numberOfLines={2}>
                      {d.title || 'Sans titre'}
                    </Title>
                  </View>
                  {d.mood !== null && <AppIcon name={MOOD_ICON[d.mood] as AppIconName} size={34} />}
                </View>
                {!!d.emos.length && (
                  <Txt italic muted size={12}>
                    {d.emos.join(' · ')}
                  </Txt>
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                  {ppl.map((p) => (
                    <Text key={p.id} style={[styles.miniChip, { borderColor: (p.real ? KIND_COLORS.real : KIND_COLORS.imag) + '88' }]}>
                      {p.name}
                    </Text>
                  ))}
                  {oth.map((p) => (
                    <Text key={p.id} style={[styles.miniChip, { backgroundColor: '#241f45', borderColor: KIND_COLORS[p.kind] + '88' }]}>
                      {p.name}
                    </Text>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {f.here.length > 6 && (
        <Pressable onPress={() => s.open(f.e.name, f.here.map((d) => d.id))} accessibilityRole="button">
          <Txt size={14} style={{ color: GOLD }}>{`Voir les ${f.here.length} rêves`}</Txt>
        </Pressable>
      )}
      <Phrase>{L.length ? 'Toucher une carte ouvre la page du rêve.' : ''}</Phrase>
    </Card>
  );
}
const MOOD_ICON = ['humeur-pleurs', 'humeur-tristesse', 'humeur-ennui', 'humeur-sourire', 'humeur-amour', 'humeur-joie'];

// =============================================================================================
// Mise en page des deux vues (ordre de la maquette)
// =============================================================================================

/** Deux colonnes sur PC (comme la maquette), une seule au téléphone (on alterne gauche / droite). */
export function TwoColumns(props: { left: ((w: number) => ReactNode)[]; right: ((w: number) => ReactNode)[]; width: number; phone: boolean }) {
  // Deux colonnes comme la maquette ; une seule au téléphone ou dans une fenêtre trop étroite (< 460 px par colonne).
  const two = !props.phone && props.width >= 938;
  const gap = 18;
  const colW = two ? (props.width - gap) / 2 : props.width;
  const content = colW - 38;
  if (!two) {
    const out: ReactNode[] = [];
    for (let i = 0; i < Math.max(props.left.length, props.right.length); i++) {
      if (props.left[i]) out.push(<View key={`l${i}`}>{props.left[i](content)}</View>);
      if (props.right[i]) out.push(<View key={`r${i}`}>{props.right[i](content)}</View>);
    }
    return <View style={{ gap }}>{out}</View>;
  }
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, minWidth: 0, gap }}>
        {props.left.map((m, i) => (
          <View key={i}>{m(content)}</View>
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap }}>
        {props.right.map((m, i) => (
          <View key={i}>{m(content)}</View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  kpiRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  mid: { color: colors.text, fontFamily: fonts.display, fontSize: 26, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, paddingHorizontal: 2, borderRadius: 8 },
  rowLabel: { width: 190, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  track: { height: 14, borderRadius: 7, backgroundColor: colors.surfaceHover, justifyContent: 'center' },
  cell: { flex: 1, height: 42, borderRadius: 8, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, alignItems: 'baseline', justifyContent: 'center', padding: 12, borderRadius: 16, backgroundColor: colors.surface },
  postcard: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#1d1940', borderWidth: 1, borderColor: colors.borderSoft },
  postRow: { flexDirection: 'row', gap: 18, alignItems: 'center', paddingHorizontal: 22, paddingTop: 26, paddingBottom: 18 },
  medal: { position: 'absolute', left: 14, top: 14, width: 108, height: 108, borderRadius: 54, overflow: 'hidden', backgroundColor: '#1d1940' },
  nameInput: { color: '#fffaf0', fontFamily: fonts.display, fontSize: 32, paddingVertical: 2, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#5a5380', outlineStyle: 'none' } as object,
  kindLine: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 1 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 22, paddingBottom: 18 },
  badge: { fontFamily: fonts.body, fontSize: 12, color: colors.text, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(16,14,34,0.73)', borderWidth: 1, borderColor: 'rgba(58,51,95,0.4)', overflow: 'hidden' },
  editBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(232,196,143,0.55)', backgroundColor: 'rgba(16,14,34,0.8)', alignItems: 'center', justifyContent: 'center' },
  editPanel: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  field: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  fieldLabel: { width: 150, color: colors.faint, fontFamily: fonts.body, fontSize: 11, letterSpacing: 1.8 },
  fieldBody: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0 },
  chip: { paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { color: colors.text, fontFamily: fonts.body, fontSize: 13 },
  recipe: { padding: 26, borderRadius: 18, backgroundColor: '#1d1940', borderWidth: 1, borderColor: colors.border, gap: 12 },
  corner: { position: 'absolute', width: 18, height: 18, borderColor: 'rgba(232,196,143,0.6)' },
  kicker: { color: GOLD, fontFamily: fonts.body, fontSize: 12, letterSpacing: 3.6 },
  ingredient: { color: colors.text, fontFamily: fonts.body, fontSize: 15, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 999, borderWidth: 1, overflow: 'hidden' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dreamCard: { flexGrow: 1, minWidth: 0, overflow: 'hidden', padding: 14, borderRadius: 14, backgroundColor: '#1d1940', borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  miniChip: { color: colors.text, fontFamily: fonts.body, fontSize: 11, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, borderWidth: 1, overflow: 'hidden' },
});

// =============================================================================================
// La page de l'onglet Lieux (« Tout » ou la fiche), avec ses calculs
// =============================================================================================

export function PlacesPage(props: {
  sel: string;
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
  open: (title: string, ids: string[]) => void;
  openDream: (id: string) => void;
  openPlace: (id: string) => void;
  onShowOnMap?: (id: string) => void;
}) {
  const [homeId, setHomeId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const all = useMemo(() => prepPlaceDreams(props.dreams, props.nights), [props.dreams, props.nights]);
  const places = useMemo(() => prepPlaces(props.places, all, homeId), [props.places, all, homeId]);
  const people = useMemo(() => new Map(props.people.filter((p) => !p.deleted).map((p) => [p.id, { id: p.id, name: p.name || 'Sans nom', real: p.real }])), [props.people]);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  const prevDreams = props.prev ? all.filter(inR(props.prev)) : null;
  const ctx: PlaceCtxT = {
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    all,
    cur,
    prevDreams,
    places,
    people,
    st: placeStats(cur, places),
    homes: homesOf(places),
    home: homeOf(places, homeId),
    setHomeId,
    phone: props.phone,
    open: props.open,
    openDream: props.openDream,
    openPlace: props.openPlace,
    editPlace: setEditing,
    onShowOnMap: props.onShowOnMap,
  };
  const fiche = props.sel !== 'all' ? placeFiche(props.sel, places, all, cur, prevDreams) : null;
  const m = (C2: (p: W) => ReactNode) => (w: number) => <C2 w={w} />;
  return (
    <PlaceCtx.Provider value={ctx}>
      {props.sel === 'all' ? (
        <View style={{ gap: 18 }} testID="places-all">
          <PlaceKpis />
          <TwoColumns width={props.width} phone={props.phone} left={[m(TopModule), m(QuestModule), m(PodiumModule), m(WakeModule), m(SwatchModule)]} right={[m(GeoModule), m(ConstModule), m(LucClaModule), m(FlowersModule), m(OthersModule)]} />
        </View>
      ) : fiche ? (
        <FicheProvider value={fiche}>
          <View style={{ gap: 18 }} testID="places-fiche">
            <PlaceHeader key={fiche.e.id + fiche.e.name} />
            <TwoColumns width={props.width} phone={props.phone} left={[() => <BriefModule />, m(ClimateModule), m(OrbitModule), m(WorldModule)]} right={[m(SpiralModule), m(WordsModule), m(NeighboursModule), m(RecipeModule), m(DreamCardsModule)]} />
          </View>
        </FicheProvider>
      ) : null}
      <PlaceEditor visible={!!editing} placeId={editing} onClose={() => setEditing(null)} />
    </PlaceCtx.Provider>
  );
}
