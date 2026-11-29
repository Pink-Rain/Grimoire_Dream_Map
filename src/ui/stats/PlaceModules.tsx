/**
 * Onglet « Lieux » des statistiques, vue « Tout » (la fiche d'un lieu viendra plus tard : la personne la refait).
 * D'après la maquette validée par la personne (canevas « Statistiques », page « Lieux · page validée (« Tout ») —
 * DA de Sommeil », composant Lieux.dc.html), dessinée avec les pièces de l'app (kit.tsx, charts.tsx).
 * Ordre : chiffres clés, puis la mosaïque : les lieux qui reviennent (classement), le monde réel (cible des distances),
 * explorer (carte de quête), les lieux qui vont ensemble (constellation), l'humeur (podium), lucidité et clarté
 * (nuage), le réveil (papillon), les émotions (fleurs), les couleurs (nuancier), genre / type / météo / moment /
 * étiquettes (bulles, comme dans l'onglet Rêves). Calculs : src/stats/placeStats.ts.
 */
import { createContext, useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import type { Place } from '../../data/types';
import type { XNight } from '../../stats/crossStats';
import { MOOD_COLORS, MOOD_LEVEL_IMAGES, type SDream } from '../../stats/dreamStats';
import { MONTHS_SHORT, previousName, type DateRange, type PeriodKind } from '../../stats/periods';
import {
  CAT_GET,
  few,
  flowers,
  homeOf,
  isNewIn,
  lucClarity,
  moodPodium,
  placeCross,
  placeKpis,
  placeLinks,
  placeStats,
  prepPlaceDreams,
  prepPlaces,
  questStops,
  swatches,
  wakeRows,
  type CatKey,
  type PDream,
  type PPlace,
  type PStat,
} from '../../stats/placeStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { colors, fonts, MOOD_GRID } from '../theme';
import { BubbleMatrix, circlePath, GOLD, KIND_COLORS, KindDot, KindMark, Stage, StageDot, StageText } from './charts';
import { Card, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, Pills, SmallCaps, type LegendItem } from './kit';
import { Mosaic } from './Mosaic';

const MUTE = colors.faint;
const DIM = '#5a5380';
const ROSE = '#e39aa8';
const GREEN = '#7fc7a8';
const ENERGY_C = ['#7a5a3a', '#9a6a3c', '#b8955c', '#d9a85a', '#f0c98a'];
const EMO_C = ['#e8c48f', '#ab9ae8', '#7fc7a8', '#e39aa8', '#6f86c9', '#e8a96c'];

export interface PlaceCtxT {
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  cur: PDream[];
  prevDreams: PDream[] | null;
  places: Map<string, PPlace>;
  st: PStat[];
  homes: PPlace[];
  home: PPlace | null;
  setHomeId: (id: string) => void;
  phone: boolean;
  /** Liste des rêves concernés → page du rêve. */
  open: (title: string, ids: string[]) => void;
  /**
   * Onglet : les lieux, ou les personnes (onglet Personnes « Tout », src/ui/stats/PersonModules.tsx), qui réutilise les
   * modules communs d'ici : constellation, podium, nuage, papillon, fleurs, nuancier, bulles.
   */
  who: 'places' | 'people';
  /** Les lieux (ou les personnes) d'un rêve. */
  idsOf: (d: PDream) => string[];
}
export const PlaceCtx = createContext<PlaceCtxT | null>(null);
export const usePlace = () => useContext(PlaceCtx)!;
const isPeople = (s: PlaceCtxT) => s.who === 'people';
type W = { w: number };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pct = (v: number) => `${Math.round(v * 100)} %`;
const kmTxt = (km: number) => `${Math.round(km).toLocaleString('fr-FR')} km`;
/** « La Cité » → « la Cité » au milieu d'une phrase. */
const low = (s: string) => s.replace(/^(La |Le |Les |L’)/, (z) => z.toLowerCase());
const level = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
const ids = (x: PStat) => x.ds.map((d) => d.id);
const dshort = (t: number, today: string) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}${String(d.getUTCFullYear()) === today.slice(0, 4) ? '' : ' ' + d.getUTCFullYear()}`;
};
const kindLegend = (who: PlaceCtxT['who'] = 'places'): LegendItem[] =>
  who === 'people'
    ? [
        { label: 'vraie personne', color: KIND_COLORS.real, round: true },
        { label: 'personnage imaginaire', color: KIND_COLORS.imag, ring: true },
      ]
    : [
        { label: 'lieu réel', color: KIND_COLORS.real, round: true },
        { label: 'lieu imaginaire', color: KIND_COLORS.imag, ring: true },
        { label: 'véhicule', color: KIND_COLORS.veh, dia: true },
      ];

/** Médaillon d'une personne : son initiale dans un rond sombre bordé de sa couleur (vraie / imaginaire). */
export function PersonMed(props: { e: Pick<PPlace, 'name' | 'kind'>; size: number }) {
  const c = KIND_COLORS[props.e.kind];
  const s = props.size;
  return (
    <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: '#1d1940', borderWidth: s > 24 ? 2 : 1.5, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c, fontFamily: fonts.display, fontSize: s * 0.5, lineHeight: s * 0.62 }}>{(props.e.name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

/** La marque d'un lieu (selon sa nature) ou d'une personne (médaillon). */
function EntMark(props: { e: PPlace; size?: number }) {
  const s = usePlace();
  return isPeople(s) ? <PersonMed e={props.e} size={(props.size ?? 14) + 10} /> : <KindMark kind={props.e.kind} size={props.size} />;
}

/** Place une étiquette près d'un point, là où elle ne chevauche rien (sinon : pas d'étiquette). */
function labelSpot(boxes: number[][], W: number, H: number, x: number, y: number, r: number, name: string): { x: number; y: number; anchor: 'start' | 'end' | 'middle' } | null {
  const w = name.length * 6.6 + 6;
  const h = 16;
  const tries: [number, number, 'start' | 'end' | 'middle'][] = [
    [x + r + 4, y - h / 2, 'start'],
    [x - r - 4 - w, y - h / 2, 'end'],
    [x - w / 2, y + r + 2, 'middle'],
    [x - w / 2, y - r - h - 2, 'middle'],
  ];
  for (const [lx, ly, a] of tries) {
    const b = [lx, ly, lx + w, ly + h];
    if (lx >= 0 && lx + w <= W && ly >= 0 && ly + h <= H && boxes.every((o) => b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3])) {
      boxes.push(b);
      return { x: a === 'end' ? lx + w : a === 'middle' ? lx + w / 2 : lx, y: ly + h / 2, anchor: a };
    }
  }
  return null;
}

// =============================================================================================
// Chiffres clés
// =============================================================================================

function PlaceKpis() {
  const s = usePlace();
  const k = placeKpis(s.cur, s.prevDreams, s.places, s.range, s.prev);
  const pn = previousName(s.kind, s.prev);
  const dl = (a: number, b: number | null, isPct = false) => {
    if (b === null) return null;
    const d = a - b;
    if (Math.abs(d) < (isPct ? 0.01 : 0.5)) return { text: `= vs ${pn}`, color: MUTE };
    return { text: `${d > 0 ? '▲' : '▼'} ${isPct ? `${Math.round(Math.abs(d) * 100)} pts` : Math.round(Math.abs(d))} vs ${pn}`, color: d > 0 ? GREEN : ROSE };
  };
  const tiles: { title: string; value: string; image?: AppIconName; sub: { text: string; color: string } | null }[] = [
    { title: 'LIEUX VISITÉS', value: String(k.visited), image: 'compte-lieux', sub: dl(k.visited, k.prevVisited) },
    { title: 'NOUVEAUX', value: String(k.news), image: 'nouveau-lieu', sub: dl(k.news, k.prevNews) ?? { text: 'jamais rêvés avant', color: MUTE } },
    { title: 'RÊVES AVEC UN LIEU', value: pct(k.withAny), image: 'reve-avec-lieu', sub: dl(k.withAny, k.prevWithAny, true) },
    { title: 'IMAGINAIRES', value: pct(k.imagShare), image: 'imaginaire', sub: dl(k.imagShare, k.prevImagShare, true) },
    { title: 'LE PLUS VISITÉ', value: k.top ? short(k.top.e.name, 22) : '—', image: 'le-plus', sub: k.top ? { text: plural(k.top.n, 'rêve', 'rêves'), color: MUTE } : null },
    { title: 'LE PLUS LOINTAIN', value: k.far ? k.far.name : '—', image: 'le-plus-loin', sub: k.far ? { text: `${kmTxt(k.far.km!)} de chez toi`, color: MUTE } : { text: s.home ? '' : 'choisis « chez toi » dans la cible', color: MUTE } },
  ];
  return (
    <View style={styles.kpis} testID="places-kpis">
      {tiles.map((t) => (
        <View key={t.title} style={[styles.kpi, { flexBasis: s.phone ? '45%' : '14%' }]}>
          <SmallCaps>{t.title}</SmallCaps>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!!t.image && <AppIcon name={t.image} size={32} />}
            <Text style={[styles.kpiValue, { flexShrink: 1 }, t.value.length > 12 && { fontSize: 21 }]} numberOfLines={2}>
              {t.value}
            </Text>
          </View>
          {!!t.sub?.text && (
            <Txt size={14} style={{ color: t.sub.color }}>
              {t.sub.text}
            </Txt>
          )}
        </View>
      ))}
    </View>
  );
}

// =============================================================================================
// Les modules
// =============================================================================================

/** Barre d'un classement : pleine pour un vrai lieu et un véhicule, rayée pour un lieu imaginaire. */
function KindBar(props: { kind: PPlace['kind']; frac: number; id: string }) {
  if (props.kind !== 'imag') return <View style={{ width: `${props.frac * 100}%`, height: '100%', borderRadius: 8, backgroundColor: KIND_COLORS[props.kind] }} />;
  const pid = `stripe-${props.id}`;
  return (
    <View style={{ width: `${props.frac * 100}%`, height: '100%', borderRadius: 8, overflow: 'hidden' }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={pid} patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(45)">
            <Rect width={10} height={10} fill="#8f7cd6" />
            <Rect width={6} height={10} fill="#ab9ae8" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${pid})`} />
      </Svg>
    </View>
  );
}

/** Les lieux qui reviennent — classement. */
export function TopModule(_: W) {
  const s = usePlace();
  const L = s.st.slice(0, 10);
  const mx = Math.max(1, ...L.map((x) => x.n));
  const prevCount = (id: string) => (s.prevDreams ? s.prevDreams.filter((d) => d.places.includes(id)).length : null);
  const t = s.st[0];
  return (
    <Card testID="mod-place-top">
      <ModuleHead title="Les lieux qui reviennent" form="classement" />
      <Legend items={kindLegend()} />
      {!L.length ? (
        <Empty>Aucun lieu noté sur cette période.</Empty>
      ) : (
        <View style={{ gap: 10 }}>
          {L.map((x) => {
            const pn = prevCount(x.e.id);
            const nw = s.kind !== 'all' && isNewIn(x.e, s.range);
            const sub = nw ? '✦ nouveau' : pn === null ? '' : x.n > pn ? `▲ ${x.n - pn} de plus qu’avant` : x.n < pn ? `▼ ${pn - x.n} de moins` : '= comme avant';
            return (
              <Pressable key={x.e.id} onPress={() => s.open(x.e.name, ids(x))} style={({ hovered }: PressState) => [styles.rankRow, hovered && { backgroundColor: colors.surfaceHover }]} testID="place-rank-row">
                <View style={[styles.rankName, s.phone && { width: 150 }]}>
                  <KindMark kind={x.e.kind} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt size={16} numberOfLines={1}>
                      {x.e.name}
                    </Txt>
                    {!!sub && (
                      <Txt size={12} style={{ color: nw ? GOLD : MUTE }}>
                        {sub}
                      </Txt>
                    )}
                  </View>
                </View>
                <View style={styles.rankTrack}>
                  <KindBar kind={x.e.kind} frac={x.n / mx} id={x.e.id} />
                </View>
                <Text style={styles.rankCount}>{x.n}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Phrase>{t ? `${t.e.name} revient dans ${t.n} rêve${t.n > 1 ? 's' : ''} sur ${s.cur.length} : le lieu le plus visité ${s.kind === '30' ? 'ce mois-ci' : 'sur la période'}.` : ''}</Phrase>
    </Card>
  );
}

/** Tes rêves dans le monde réel — cible des distances. */
export function GeoModule({ w }: W) {
  const s = usePlace();
  const W0 = 540;
  const H = 470;
  const cx = 270;
  const cy = 235;
  const R: [number, number, string][] = [
    [1, 44, '1 km'],
    [10, 88, '10 km'],
    [100, 132, '100 km'],
    [1000, 176, '1 000 km'],
    [20000, 214, 'au bout du monde'],
  ];
  const rr = (km: number) => {
    if (km < 1) return 10 + km * 30;
    const lg = Math.log10(km);
    const k = Math.min(3, Math.floor(lg));
    return Math.min(214, R[k][1] + (lg - k) * (R[k + 1][1] - R[k][1]) * (k === 3 ? 0.42 : 1));
  };
  const realS = s.st.filter((x) => x.e.km !== undefined && x.e.id !== s.home?.id);
  const mx = Math.max(1, ...realS.map((x) => x.n));
  const pts = realS
    .map((x) => {
      const a = ((x.e.bearing ?? 0) * Math.PI) / 180;
      const r = rr(x.e.km!);
      return { x, px: cx + Math.sin(a) * r, py: cy - Math.cos(a) * r, sz: 9 + Math.sqrt(x.n / mx) * 17 };
    })
    .sort((a, b) => b.x.n - a.x.n);
  const boxes: number[][] = [[cx - 14, cy - 14, cx + 14, cy + 14], ...pts.map((p) => [p.px - p.sz / 2, p.py - p.sz / 2, p.px + p.sz / 2, p.py + p.sz / 2])];
  const labels = pts.slice(0, 12).map((p) => ({ p, spot: labelSpot(boxes, W0, H, p.px, p.py, p.sz / 2, short(p.x.e.name, 20)) }));
  const far = [...realS].sort((a, b) => b.e.km! - a.e.km!)[0];
  const near = realS.filter((x) => x.e.km! < 10).reduce((a, x) => a + x.n, 0);
  const tot = realS.reduce((a, x) => a + x.n, 0) || 1;
  return (
    <Card testID="mod-place-geo">
      <ModuleHead
        title="Tes rêves dans le monde réel"
        form="cible des distances"
        right={s.homes.length > 0 ? <Pills label="chez toi" value={s.home?.id ?? ''} onChange={s.setHomeId} options={s.homes.slice(0, 4).map((h) => ({ value: h.id, label: h.name }))} testID="place-home" /> : undefined}
      />
      <Legend
        items={[
          { label: 'au centre : chez toi', image: 'chez-moi' },
          { label: 'un lieu réel (taille = rêves)', color: KIND_COLORS.real, round: true },
        ]}
      />
      {!s.home ? (
        <Empty>Aucun vrai lieu avec une adresse pour l’instant : la cible part de chez toi, choisi parmi tes vrais lieux.</Empty>
      ) : (
        <Stage
          w={w}
          W={W0}
          H={H}
          testID="target"
          svg={
            <G>
              {R.map(([, r], i) => (
                <Path key={r} d={circlePath(cx, cy, r)} fill="none" stroke={i === 4 ? colors.border : '#2f2a55'} strokeWidth={1} strokeDasharray={i === 4 ? '3 5' : undefined} />
              ))}
              <Path d={`M${cx},${cy - 222}V${cy + 222}M${cx - 222},${cy}H${cx + 222}`} stroke={colors.surfaceHover} strokeWidth={1} />
            </G>
          }
        >
          {(k) => (
            <>
              {R.map(([, r, l]) => (
                <StageText key={l} x={cx + 5} y={cy - r + 9} s={k} anchor="start" size={10} color={MUTE}>
                  {l}
                </StageText>
              ))}
              {(
                [
                  ['N', 0],
                  ['E', 90],
                  ['S', 180],
                  ['O', 270],
                ] as [string, number][]
              ).map(([l, a]) => (
                <StageText key={l} x={cx + Math.sin((a * Math.PI) / 180) * 232} y={cy - Math.cos((a * Math.PI) / 180) * 232} s={k} width={30} size={17} serif color={GOLD}>
                  {l}
                </StageText>
              ))}
              {pts.map((p) => (
                <StageDot key={p.x.e.id} x={p.px} y={p.py} s={k} size={p.sz} color={KIND_COLORS.real} border={2} label={`${p.x.e.name} · ${kmTxt(p.x.e.km!)}`} onPress={() => s.open(p.x.e.name, ids(p.x))} />
              ))}
              {labels.map(({ p, spot }) =>
                spot ? (
                  <StageText key={p.x.e.id} x={spot.x} y={spot.y} s={k} anchor={spot.anchor} width={150} size={12} color={colors.text}>
                    {short(p.x.e.name, 20)}
                  </StageText>
                ) : null,
              )}
              <View accessibilityLabel="chez toi" style={{ position: 'absolute', left: cx * k - 15, top: cy * k - 15 }}>
                <AppIcon name="chez-moi" size={30} />
              </View>
            </>
          )}
        </Stage>
      )}
      <Phrase>{s.home && far ? `${pct(near / tot)} de tes rêves réels se passent à moins de 10 km de chez toi ; le plus lointain : ${far.e.name} (${kmTxt(far.e.km!)}).` : ''}</Phrase>
    </Card>
  );
}

/** Explorer : nouveaux lieux, retours — carte de quête. */
export function QuestModule({ w }: W) {
  const s = usePlace();
  const q = questStops(s.places, s.kind, s.range, s.today);
  const n = q.stops.length;
  const rows = Math.max(1, Math.ceil(n / 4));
  const W0 = 540;
  const H = 40 + rows * 132;
  const pts = q.stops.map((_, i) => {
    const row = Math.floor(i / 4);
    const col = i % 4;
    return [row % 2 ? 470 - col * 133 : 70 + col * 133, 52 + row * 132 + (col % 2) * 10];
  });
  let d = '';
  if (pts.length > 1) {
    d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = pts[i - 1];
      const [c2, e2] = pts[i];
      d += a === c2 || Math.abs(e2 - b) > 60 ? `C${a + (a > 300 ? 60 : -60)},${b} ${c2 + (c2 > 300 ? 60 : -60)},${e2} ${c2},${e2}` : `C${(a + c2) / 2},${b} ${(a + c2) / 2},${e2} ${c2},${e2}`;
    }
  }
  const last = q.news[q.news.length - 1];
  const unit = s.kind === '30' ? 'semaine' : s.kind === 'all' ? 'trimestre' : 'mois';
  return (
    <Card testID="mod-place-quest">
      <ModuleHead title="Explorer : nouveaux lieux, retours" form="carte de quête" />
      <Legend items={kindLegend()} />
      {!n ? (
        <Empty>Aucun nouveau lieu sur cette période.</Empty>
      ) : (
        <Stage w={w} W={W0} H={H} testID="quest" svg={d ? <Path d={d} fill="none" stroke={GOLD} strokeWidth={2.5} strokeOpacity={0.75} strokeDasharray="2 8" strokeLinecap="round" /> : undefined}>
          {(k) =>
            q.stops.map((st, i) => {
              const [x, y] = pts[i];
              const e = st.es[0];
              const tap = () => s.open(st.es.map((z) => z.name).join(', '), s.cur.filter((dd) => st.es.some((z) => dd.places.includes(z.id) && dd.t === z.first)).map((dd) => dd.id));
              return (
                <View key={i} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <StageDot x={x} y={y} s={k} size={36} shape="ring" color={KIND_COLORS[e.kind]} fill="#1d1940" border={2.5} onPress={tap} label={st.es.map((z) => z.name).join(', ')}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 15, color: colors.text }}>{q.grouped ? String(st.es.length) : String(i + 1)}</Text>
                  </StageDot>
                  <StageText x={x} y={y + 34} s={k} width={124} size={q.grouped ? 15 : 13} serif={q.grouped} color={colors.text} lines={2}>
                    {q.grouped ? st.lab : e.name}
                  </StageText>
                  <StageText x={x} y={y + (q.grouped ? 52 : 62)} s={k} width={124} size={11} color={MUTE}>
                    {q.grouped ? st.es.slice(0, 2).map((z) => short(z.name, 18)).join(', ') + (st.es.length > 2 ? '…' : '') : dshort(e.first!, s.today)}
                  </StageText>
                </View>
              );
            })
          }
        </Stage>
      )}
      <Phrase>{q.news.length ? `${plural(q.news.length, 'nouveau lieu', 'nouveaux lieux')} sur ta route${q.grouped ? ` (une étape par ${unit})` : ''} ; le dernier : ${last.name}.` : ''}</Phrase>
    </Card>
  );
}

/** Les lieux qui vont ensemble — constellation. */
export function ConstModule({ w }: W) {
  const s = usePlace();
  const { L, links } = placeLinks(s.st, s.cur, 12, s.idsOf);
  const W0 = 540;
  const H = 440;
  const cx = 270;
  const cy = 218;
  const rx = 168;
  const ry = 150;
  const N = L.length;
  const pos = L.map((_, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, N)) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, a];
  });
  const mxl = Math.max(1, ...links.map((l) => l.n));
  const mx = Math.max(1, ...L.map((x) => x.n));
  const top = [...links].sort((a, b) => b.n - a.n)[0];
  return (
    <Card testID="mod-place-const">
      <ModuleHead title={isPeople(s) ? 'Qui apparaît avec qui' : 'Les lieux qui vont ensemble'} form="constellation" />
      <Legend
        items={[
          { label: 'trait doré = souvent ensemble', color: GOLD, line: 'solid', lineW: 3 },
          { label: '2 rêves ou plus', color: '#cbbdfa', line: 'solid' },
          { label: 'une fois', color: DIM, line: 'dashed' },
          ...kindLegend(s.who),
        ]}
      />
      {!N ? (
        <Empty>Aucun lieu noté sur cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={W0}
          H={H}
          testID="constellation"
          svg={
            <G>
              {links.map((l) => {
                const [x1, y1] = pos[l.i];
                const [x2, y2] = pos[l.j];
                const mxp = (x1 + x2) / 2;
                const myp = (y1 + y2) / 2;
                const k = l.n >= Math.max(3, mxl * 0.5) ? 2 : l.n >= 2 ? 1 : 0;
                return (
                  <Path
                    key={`${l.i}-${l.j}`}
                    d={`M${x1},${y1}Q${mxp + (cx - mxp) * 0.45},${myp + (cy - myp) * 0.45} ${x2},${y2}`}
                    fill="none"
                    stroke={k === 2 ? GOLD : k === 1 ? '#cbbdfa' : DIM}
                    strokeWidth={[1, 1.6, 3][k]}
                    strokeOpacity={[0.55, 0.7, 0.95][k]}
                    strokeDasharray={k === 0 ? '3 5' : undefined}
                    strokeLinecap="round"
                  />
                );
              })}
            </G>
          }
        >
          {(k) =>
            L.map((x, i) => {
              const [px, py, a] = pos[i];
              const sz = 16 + Math.sqrt(x.n / mx) * 20;
              const side = Math.cos(a);
              const lx = cx + Math.cos(a) * (rx + sz / 2 + 10);
              const ly = cy + Math.sin(a) * (ry + sz / 2 + 8);
              const tap = () => s.open(x.e.name, ids(x));
              return (
                <View key={x.e.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                  <StageDot x={px} y={py} s={k} size={sz} shape="star" color={KIND_COLORS[x.e.kind]} onPress={tap} label={`${x.e.name} · ${plural(x.n, 'rêve', 'rêves')}`} />
                  <StageText x={lx} y={ly} s={k} anchor={side > 0.25 ? 'start' : side < -0.25 ? 'end' : 'middle'} width={k < 0.8 ? 84 : 150} size={k < 0.8 ? 12 : 13} color={colors.text} lines={2} onPress={tap}>
                    {x.e.name}
                  </StageText>
                </View>
              );
            })
          }
        </Stage>
      )}
      <Phrase>
        {top
          ? `${L[top.i].e.name} et ${low(L[top.j].e.name)} ${isPeople(s) ? 'apparaissent' : 'reviennent'} ensemble dans ${top.n} rêve${top.n > 1 ? 's' : ''}.`
          : N
            ? isPeople(s)
              ? 'Pas encore de duo sur cette période.'
              : 'Pas encore de lieux liés sur cette période.'
            : ''}
      </Phrase>
    </Card>
  );
}

/** L'humeur de chaque lieu — podium. */
export function PodiumModule(_: W) {
  const s = usePlace();
  const ok = moodPodium(s.st);
  const nS = Math.min(3, Math.floor(ok.length / 2));
  const HT = [118, 86, 62];
  const FS = [56, 46, 40];
  const side = (arr: typeof ok, col: string, shades: string[], title: string) => (
    <View key={title} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 12 }}>
      <Text style={[styles.podTitle, { color: col }]}>{title}</Text>
      <View style={styles.podBase}>
        {[1, 0, 2]
          .filter((r) => r < arr.length)
          .map((r) => {
            const it = arr[r];
            const mi = level(it.mu);
            return (
              <Pressable key={it.x.e.id} onPress={() => s.open(it.x.e.name, ids(it.x))} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 4 }} accessibilityLabel={`${it.x.e.name} : humeur moyenne ${fmt1(it.mu)}`}>
                <Txt italic size={12} style={{ color: MOOD_COLORS[mi] }}>
                  {MOOD_GRID[mi].label}
                </Txt>
                <AppIcon name={MOOD_LEVEL_IMAGES[mi] as AppIconName} size={FS[r]} />
                <View style={[styles.podBlock, { height: HT[r], borderColor: col + '66', borderTopColor: col }]}>
                  <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                    <Defs>
                      <LinearGradient id={`pod-${title === "LES PLUS DOUX" ? "d" : "h"}-${r}`} x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={shades[r]} />
                        <Stop offset="1" stopColor={colors.paper} />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill={`url(#pod-${title === "LES PLUS DOUX" ? "d" : "h"}-${r})`} />
                  </Svg>
                  <Text style={{ fontFamily: fonts.display, fontSize: r ? 22 : 28, color: col, marginTop: 8 }}>{['I', 'II', 'III'][r]}</Text>
                </View>
              </Pressable>
            );
          })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, width: '100%' }}>
        {[1, 0, 2]
          .filter((r) => r < arr.length)
          .map((r) => (
            <View key={r} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
              <Txt size={13} style={{ textAlign: 'center' }}>
                {arr[r].x.e.name}
              </Txt>
              <Txt faint size={11} style={{ textAlign: 'center' }}>
                {`${fmt1(arr[r].mu)} · ${plural(arr[r].x.n, 'rêve', 'rêves')}`}
              </Txt>
            </View>
          ))}
      </View>
    </View>
  );
  return (
    <Card testID="mod-place-podium">
      <ModuleHead title={isPeople(s) ? 'L’humeur avec chacun' : 'L’humeur de chaque lieu'} form="podium" />
      {nS < 1 ? (
        <Empty>{isPeople(s) ? 'Il faut au moins deux personnes avec 3 rêves dont l’humeur est notée.' : 'Il faut au moins deux lieux avec 3 rêves dont l’humeur est notée.'}</Empty>
      ) : (
        <View style={{ flexDirection: s.phone ? 'column' : 'row', gap: 22 }}>
          {side(ok.slice(0, nS), GOLD, ['#4a3d2a', '#3a3150', '#2f2a4a'], 'LES PLUS DOUX')}
          {side(ok.slice(-nS).reverse(), ROSE, ['#4a2a3a', '#3a2a48', '#2f2a4a'], 'LES PLUS DURS')}
        </View>
      )}
      {nS >= 1 && <Hint>Seulement les {isPeople(s) ? 'personnes' : 'lieux'} d’au moins 3 rêves avec une humeur. Sous chaque nom : humeur moyenne sur 5 et nombre de rêves.</Hint>}
      <Phrase>
        {ok.length < 2
          ? ''
          : isPeople(s)
            ? `Avec ${low(ok[0].x.e.name)}, tes rêves sont les plus doux ; avec ${low(ok[ok.length - 1].x.e.name)}, les plus durs.`
            : `Le lieu le plus doux : ${ok[0].x.e.name}. Le plus dur : ${low(ok[ok.length - 1].x.e.name)}.`}
      </Phrase>
    </Card>
  );
}

/** Lucidité et clarté de chaque lieu — nuage. */
export function LucClaModule({ w }: W) {
  const s = usePlace();
  const { L, gl, gc } = lucClarity(s.st, s.cur);
  const W0 = 540;
  const H = 470;
  const cx = 270;
  const cy = 232;
  const HW = 255;
  const HH = 200;
  const dx = Math.max(0.5, ...L.map((y) => Math.abs(y.cl - gc))) * 1.2;
  const dy = Math.max(0.25, ...L.map((y) => Math.abs(y.lu - gl))) * 1.2;
  const X = (c: number) => cx + ((c - gc) / dx) * HW;
  const Y = (l: number) => cy - ((l - gl) / dy) * HH;
  const mx = Math.max(1, ...L.map((y) => y.x.n));
  const P = L.map((y) => ({ y, px: X(y.cl), py: Y(y.lu), sz: 11 + Math.sqrt(y.x.n / mx) * 15 })).sort((a, b) => b.y.x.n - a.y.x.n);
  const boxes: number[][] = [
    [cx - 12, cy - 12, cx + 12, cy + 12],
    [cx - 90, cy + 8, cx - 12, cy + 24],
    ...P.map((p) => [p.px - p.sz / 2, p.py - p.sz / 2, p.px + p.sz / 2, p.py + p.sz / 2]),
  ];
  const labels = P.map((p) => ({ p, spot: labelSpot(boxes, W0, H, p.px, p.py, p.sz / 2, short(p.y.x.e.name, 22)) }));
  const best = L.filter((y) => !few(y.x.n))
    .map((y) => ({ y, sc: (y.lu - gl) / dy + (y.cl - gc) / dx }))
    .sort((a, b) => b.sc - a.sc)[0];
  const quads: [number, number, string, number][] = [
    [cx + 4, cy - HH, '#cbbdfa', 0.09],
    [cx - HW, cy - HH, '#9fd0c8', 0.06],
    [cx + 4, cy + 4, GOLD, 0.06],
    [cx - HW, cy + 4, DIM, 0.12],
  ];
  return (
    <Card testID="mod-place-luccla">
      <ModuleHead title={isPeople(s) ? 'Lucidité et clarté avec chacun' : 'Lucidité et clarté de chaque lieu'} form="nuage" />
      <Legend items={kindLegend(s.who)} />
      {!L.length ? (
        <Empty>Ni lucidité ni clarté notées dans les rêves de cette période.</Empty>
      ) : (
        <Stage
          w={w}
          W={W0}
          H={H}
          testID="luccla"
          svg={
            <G>
              {quads.map(([x, y, c, o], i) => (
                <Rect key={i} x={x} y={y} width={HW - 4} height={HH - 4} rx={12} fill={c} fillOpacity={o} />
              ))}
              <Path d={`M${cx - HW},${cy}H${cx + HW}M${cx},${cy - HH}V${cy + HH}`} stroke={GOLD} strokeOpacity={0.4} strokeWidth={1} />
            </G>
          }
        >
          {(k) => (
            <>
              <StageText x={cx + HW - 10} y={cy - HH + 16} s={k} anchor="end" width={200} size={16} serif color="#cbbdfa">
                Lucides et nets
              </StageText>
              <StageText x={cx - HW + 10} y={cy - HH + 16} s={k} anchor="start" width={200} size={16} serif color="#9fd0c8">
                Lucides mais flous
              </StageText>
              <StageText x={cx + HW - 10} y={cy + HH - 14} s={k} anchor="end" width={200} size={16} serif color={GOLD}>
                Nets, sans lucidité
              </StageText>
              <StageText x={cx - HW + 10} y={cy + HH - 14} s={k} anchor="start" width={200} size={16} serif color={MUTE}>
                Flous, sans lucidité
              </StageText>
              <StageText x={cx + HW} y={cy + HH + 18} s={k} anchor="end" size={12} color={MUTE}>
                plus nets ▸
              </StageText>
              <StageText x={cx - HW} y={cy + HH + 18} s={k} anchor="start" size={12} color={MUTE}>
                ◂ plus flous
              </StageText>
              <StageText x={cx + 8} y={cy - HH - 12} s={k} anchor="start" size={12} color={MUTE}>
                ▴ plus lucides
              </StageText>
              <StageDot x={cx} y={cy} s={k} size={22} shape="star" color={GOLD} label={`ton habitude : lucidité ${fmt1(gl)}, clarté ${fmt1(gc)}`} />
              <StageText x={cx - 14} y={cy + 16} s={k} anchor="end" size={11} italic color={GOLD}>
                ton habitude
              </StageText>
              {P.map((p) =>
                isPeople(s) ? (
                  <StageDot key={p.y.x.e.id} x={p.px} y={p.py} s={k} size={p.sz + 8} color="transparent" opacity={few(p.y.x.n) ? 0.45 : 1} label={p.y.x.e.name} onPress={() => s.open(p.y.x.e.name, ids(p.y.x))}>
                    <PersonMed e={p.y.x.e} size={p.sz + 8} />
                  </StageDot>
                ) : (
                  <KindDot key={p.y.x.e.id} kind={p.y.x.e.kind} x={p.px} y={p.py} s={k} size={p.sz} opacity={few(p.y.x.n) ? 0.45 : 1} label={p.y.x.e.name} onPress={() => s.open(p.y.x.e.name, ids(p.y.x))} />
                ),
              )}
              {labels.map(({ p, spot }) =>
                spot ? (
                  <StageText key={p.y.x.e.id} x={spot.x} y={spot.y} s={k} anchor={spot.anchor} width={170} size={12} color={few(p.y.x.n) ? DIM : colors.text}>
                    {short(p.y.x.e.name, 22)}
                  </StageText>
                ) : null,
              )}
            </>
          )}
        </Stage>
      )}
      <Phrase>{best && best.sc > 0 ? `${isPeople(s) ? `Avec ${low(best.y.x.e.name)}` : `Dans « ${best.y.x.e.name} »`}, tes rêves sont à la fois plus lucides et plus nets que d’habitude.` : ''}</Phrase>
    </Card>
  );
}

/** Le réveil après chaque lieu — papillon. */
export function WakeModule(_: W) {
  const s = usePlace();
  const { rows, gw, ge } = wakeRows(s.st, s.cur);
  const midW = s.phone ? 96 : 150;
  const best = rows
    .filter((r) => !few(r.x.n) && r.wm !== null && r.en !== null && gw !== null && ge !== null)
    .map((r) => ({ r, sc: r.wm! - gw! + (r.en! - ge!) }))
    .sort((a, b) => b.sc - a.sc)[0];
  return (
    <Card testID="mod-place-wake">
      <ModuleHead title={isPeople(s) ? 'Le réveil après chacun' : 'Le réveil après chaque lieu'} form="papillon" />
      {!rows.length ? (
        <Empty>Aucun réveil noté après les rêves de cette période (il faut lier le rêve à sa nuit).</Empty>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={styles.wakeRow}>
            <Text style={[styles.wakeHead, { flex: 1, textAlign: 'right', color: colors.muted }]}>◂ humeur au réveil</Text>
            <View style={{ width: midW }} />
            <Text style={[styles.wakeHead, { flex: 1, color: GOLD }]}>énergie au réveil ▸</Text>
          </View>
          {rows.map((r) => {
            const o = few(r.x.n) ? 0.45 : 1;
            const mi = r.wm !== null ? level(r.wm) : null;
            const ei = r.en !== null ? Math.max(0, Math.min(4, Math.round(r.en - 1))) : null;
            return (
              <Pressable key={r.x.e.id} onPress={() => s.open(r.x.e.name, ids(r.x))} style={({ hovered }: PressState) => [styles.wakeRow, hovered && { backgroundColor: colors.surfaceHover }]} accessibilityLabel={`${r.x.e.name} · réveil ${mi !== null ? MOOD_GRID[mi].label : '—'} · énergie ${r.en !== null ? fmt1(r.en) : '—'}`}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {!s.phone && (
                    <Txt faint size={12} numberOfLines={1}>
                      {mi !== null ? MOOD_GRID[mi].label : ''}
                    </Txt>
                  )}
                  {mi !== null ? <AppIcon name={MOOD_LEVEL_IMAGES[mi] as AppIconName} size={24} /> : <View style={{ width: 24 }} />}
                  <View style={styles.wakeTrack}>
                    {r.wm !== null && <View style={{ position: 'absolute', right: 0, top: 3, bottom: 3, width: `${(r.wm / 5) * 100}%`, borderTopLeftRadius: 8, borderBottomLeftRadius: 8, backgroundColor: MOOD_COLORS[mi!], opacity: o }} />}
                    {gw !== null && <View style={[styles.habit, { right: `${(gw / 5) * 100}%` }]} />}
                  </View>
                </View>
                <Txt size={14} numberOfLines={2} style={{ width: midW, textAlign: 'center', opacity: few(r.x.n) ? 0.6 : 1 }}>
                  {r.x.e.name}
                </Txt>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.wakeTrack}>
                    {r.en !== null && <View style={{ position: 'absolute', left: 0, top: 3, bottom: 3, width: `${((r.en - 1) / 4) * 100}%`, borderTopRightRadius: 8, borderBottomRightRadius: 8, backgroundColor: ENERGY_C[ei!], opacity: o }} />}
                    {ge !== null && <View style={[styles.habit, { left: `${((ge - 1) / 4) * 100}%` }]} />}
                  </View>
                  <Txt faint size={12}>
                    {r.en !== null ? `${fmt1(r.en)} / 5` : '—'}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
          <View style={styles.wakeRow}>
            <Txt faint size={11} style={{ flex: 1, textAlign: 'right' }}>
              {gw !== null ? `pointillé : habitude ${MOOD_GRID[level(gw)].label.toLowerCase()}` : ''}
            </Txt>
            <View style={{ width: midW }} />
            <Txt faint size={11} style={{ flex: 1 }}>
              {ge !== null ? `pointillé : habitude ${fmt1(ge)} / 5` : ''}
            </Txt>
          </View>
        </View>
      )}
      <Phrase>{best && best.sc > 0 ? `Après un rêve ${isPeople(s) ? `avec ${low(best.r.x.e.name)}` : `dans « ${best.r.x.e.name} »`}, tu te réveilles de meilleure humeur et avec plus d’énergie que d’habitude.` : ''}</Phrase>
    </Card>
  );
}

/** Les émotions de chaque lieu — fleurs. */
export function FlowersModule({ w }: W) {
  const s = usePlace();
  const { emos, L } = flowers(s.st, s.cur);
  const cols = w < 420 ? 2 : 3;
  const top = L[0] ? emos.map((k, j) => ({ k, sh: L[0].shares[j] })).sort((a, b) => b.sh - a.sh)[0] : null;
  return (
    <Card testID="mod-place-flowers">
      <ModuleHead title={isPeople(s) ? 'Les émotions avec chacun' : 'Les émotions de chaque lieu'} form="fleurs" />
      {!L.length || !emos.length ? (
        <Empty>Aucune émotion notée dans les rêves de cette période.</Empty>
      ) : (
        <>
          <Legend items={emos.map((k, j) => ({ label: k, color: EMO_C[j], round: true }))} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {L.map(({ x, shares }) => (
              <Pressable key={x.e.id} onPress={() => s.open(x.e.name, ids(x))} style={({ hovered }: PressState) => [styles.flower, { flexBasis: `${100 / cols - 3}%` }, hovered && { backgroundColor: colors.surfaceHover }]} accessibilityLabel={x.e.name}>
                <Svg width="100%" height={130} viewBox="0 0 170 150">
                  {emos.map((k, j) => {
                    const cx = 85;
                    const cy = 74;
                    const len = 18 + shares[j] * 62;
                    const a = (j / emos.length) * Math.PI * 2;
                    const wd = 0.34;
                    const p1 = [cx + Math.sin(a - wd) * len * 0.55, cy - Math.cos(a - wd) * len * 0.55];
                    const tip = [cx + Math.sin(a) * len, cy - Math.cos(a) * len];
                    const p2 = [cx + Math.sin(a + wd) * len * 0.55, cy - Math.cos(a + wd) * len * 0.55];
                    return <Path key={k} d={`M${cx},${cy}Q${p1[0]},${p1[1]} ${tip[0]},${tip[1]}Q${p2[0]},${p2[1]} ${cx},${cy}Z`} fill={EMO_C[j]} fillOpacity={0.88} />;
                  })}
                  <Circle cx={85} cy={74} r={8} fill={KIND_COLORS[x.e.kind]} stroke={colors.paper} strokeWidth={2} />
                </Svg>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
                  <EntMark e={x.e} size={12} />
                  <Txt size={14} numberOfLines={2} style={{ textAlign: 'center', flexShrink: 1 }}>
                    {x.e.name}
                  </Txt>
                </View>
                <Txt faint size={12}>
                  {plural(x.n, 'rêve', 'rêves')}
                </Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Phrase>{top && top.sh > 0 ? `${L[0].x.e.name} fleurit surtout en « ${top.k.toLowerCase()} ».` : ''}</Phrase>
    </Card>
  );
}

const BLOB_R: [number, number, number, number][] = [
  [14, 12, 13, 11],
  [11, 14, 12, 13],
  [13, 11, 14, 12],
  [12, 13, 11, 14],
];

/** Les couleurs de chaque lieu — nuancier. */
export function SwatchModule(_: W) {
  const s = usePlace();
  const L = swatches(s.st);
  return (
    <Card testID="mod-place-colors">
      <ModuleHead title={isPeople(s) ? 'Les couleurs avec chacun' : 'Les couleurs de chaque lieu'} form="nuancier" />
      {!L.length ? (
        <Empty>Aucune couleur choisie dans les rêves de cette période.</Empty>
      ) : (
        <View style={{ gap: 10 }}>
          {L.map(({ x, cols }) => {
            const t = cols.reduce((a, b) => a + b[1], 0) || 1;
            return (
              <Pressable key={x.e.id} onPress={() => s.open(x.e.name, ids(x))} style={({ hovered }: PressState) => [styles.rankRow, hovered && { backgroundColor: colors.surfaceHover }]}>
                <View style={[styles.rankName, { width: s.phone ? 130 : 190 }]}>
                  <EntMark e={x.e} size={12} />
                  <Txt size={15} numberOfLines={1} style={{ flex: 1 }}>
                    {x.e.name}
                  </Txt>
                </View>
                <View style={{ flex: 1, flexDirection: 'row', gap: 3, alignItems: 'center' }}>
                  {cols.map(([h, n], i) => {
                    const [a, b, c, d] = BLOB_R[i % 4];
                    return <View key={h} style={{ flexGrow: n / t, flexBasis: 0, minWidth: 12, height: 28, backgroundColor: h, borderTopLeftRadius: a, borderTopRightRadius: b, borderBottomRightRadius: c, borderBottomLeftRadius: d }} />;
                  })}
                </View>
                <Txt faint size={13} style={{ width: 64, textAlign: 'right' }}>
                  {plural(x.n, 'rêve', 'rêves')}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      )}
      <Phrase>{!L.length ? '' : isPeople(s) ? 'Les couleurs que tu donnes aux rêves où chacun apparaît.' : 'Les couleurs que tu donnes aux rêves de chaque lieu : ce sont elles qui peignent ses taches sur la carte.'}</Phrase>
    </Card>
  );
}

const OTHER_OPTS: { value: CatKey; label: string }[] = [
  { value: 'genre', label: 'genre' },
  { value: 'type', label: 'type' },
  { value: 'meteo', label: 'météo' },
  { value: 'moment', label: 'moment' },
  { value: 'tags', label: 'étiquettes' },
];

/** Genre, type, météo, moment, étiquettes — bulles (le même tableau que les croisements de l'onglet Rêves). */
export function OthersModule(_: W) {
  const s = usePlace();
  const [ck, setCk] = useState<CatKey>('genre');
  const { m, best } = placeCross(s.st, s.cur, CAT_GET[ck], (e) => KIND_COLORS[e.kind]);
  return (
    <Card testID="mod-place-others">
      <ModuleHead title="Genre, type, météo, moment, étiquettes" form="bulles" />
      <Pills label={isPeople(s) ? 'personnes ×' : 'lieux ×'} value={ck} onChange={setCk} options={OTHER_OPTS} testID="place-others" strong />
      {!m.rows.length || !m.cols.length ? <Empty>Rien de noté sur cette période.</Empty> : <BubbleMatrix m={m} onCell={(i, j) => s.open(`${m.rows[i].label} × ${m.cols[j].label}`, m.ids[i][j])} testID="place-bubbles" />}
      <Phrase>{best ? `« ${best.cat} » revient ${fmt1(best.r)} fois plus souvent ${isPeople(s) ? `avec ${low(best.place)}` : `dans « ${best.place} »`} que dans l’ensemble de tes rêves.` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// La page « Tout »
// =============================================================================================

const MODULES = [TopModule, GeoModule, QuestModule, ConstModule, PodiumModule, LucClaModule, WakeModule, FlowersModule, SwatchModule, OthersModule];

export function PlacesAllPage(props: {
  width: number;
  phone: boolean;
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  today: string;
  dreams: SDream[];
  nights: XNight[];
  places: Place[];
  homeId: string | null;
  setHomeId: (id: string) => void;
  open: (title: string, ids: string[]) => void;
}) {
  const all = prepPlaceDreams(props.dreams, props.nights);
  const base = prepPlaces(props.places, all);
  const { home, options: homes } = homeOf(props.places, base, props.homeId);
  const places = prepPlaces(props.places, all, home?.id);
  const inR = (r: DateRange) => (d: PDream) => d.date >= r.start && d.date <= r.end;
  const cur = all.filter(inR(props.range));
  const ctx: PlaceCtxT = {
    kind: props.kind,
    range: props.range,
    prev: props.prev,
    today: props.today,
    cur,
    prevDreams: props.prev ? all.filter(inR(props.prev)) : null,
    places,
    st: placeStats(cur, places),
    homes,
    home: home ? places.get(home.id)! : null,
    setHomeId: props.setHomeId,
    phone: props.phone,
    open: props.open,
    who: 'places',
    idsOf: (d) => d.places,
  };
  const twoCols = !props.phone && props.width >= 900;
  const colW = twoCols ? (props.width - 18) / 2 : props.width;
  return (
    <PlaceCtx.Provider value={ctx}>
      <View style={{ gap: 18 }} testID="places-all">
        <PlaceKpis />
        <Mosaic cols={twoCols ? 2 : 1} colW={colW} gap={18} layoutKey={`places|${props.kind}|${props.range.start}|${Math.round(props.width)}`} testID="places-mosaic">
          {MODULES.map((M, i) => (
            <M key={i} w={colW - 40} />
          ))}
        </Mosaic>
      </View>
    </PlaceCtx.Provider>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flexGrow: 1, flexShrink: 1, minWidth: 0, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  kpiValue: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 8, paddingVertical: 1 },
  rankName: { width: 210, flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 0 },
  rankTrack: { flex: 1, height: 16, borderRadius: 8, backgroundColor: '#231f44', overflow: 'hidden' },
  rankCount: { width: 36, textAlign: 'right', color: colors.text, fontFamily: fonts.display, fontSize: 20 },
  podTitle: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 2.8 },
  podBase: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, width: '100%', borderBottomWidth: 2, borderBottomColor: colors.border },
  podBlock: { width: '100%', borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1, borderTopWidth: 3, alignItems: 'center', overflow: 'hidden' },
  wakeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8 },
  wakeHead: { fontFamily: fonts.display, fontSize: 16 },
  wakeTrack: { flex: 1, height: 24 },
  habit: { position: 'absolute', top: -4, bottom: -4, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: MUTE },
  flower: { flexGrow: 1, alignItems: 'center', gap: 2, paddingTop: 6, paddingBottom: 10, paddingHorizontal: 4, borderRadius: 14, backgroundColor: colors.surface },
});


