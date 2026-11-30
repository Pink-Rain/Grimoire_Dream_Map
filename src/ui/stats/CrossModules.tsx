/** Les modules de l'onglet Statistiques › Croisées (rêves × sommeil), versions choisies par la personne. */
import { createContext, useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import {
  CDF_STEPS,
  cdf,
  COND_LABELS,
  crossTotals,
  dayUnits,
  DREAM_MEASURE_LEVELS,
  dreamMoodRows,
  energyMatrix,
  goodBadPhrase,
  lucidityRows,
  moodDensity,
  moodFlows,
  napVsNight,
  noteDelays,
  recallGroups,
  wbtbTree,
  type CondKey,
  type CrossTotals,
  type DreamMeasure,
  type LucKey,
  type MoodCond,
  type XNight,
} from '../../stats/crossStats';
import { LUCIDITY_LABELS, MOOD_COLORS, MOOD_LEVEL_IMAGES } from '../../stats/dreamStats';
import { ENERGY_LABELS, median, QUALITY_COLORS } from '../../stats/sleepStats';
import type { DateRange, PeriodKind } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { CLARITY_LEVELS, colors, fonts, MOOD_GRID } from '../theme';
import { arcPath } from './charts';
import { Card, COVER_TILE, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, Pills, plural, useChrome } from './kit';

export interface CrossCtxT {
  kind: PeriodKind;
  range: DateRange;
  today: string;
  prevName: string;
  nights: XNight[];
  naps: XNight[];
  prevNights: XNight[];
  prevNaps: XNight[];
  hasPrev: boolean;
  phone: boolean;
  openNights: (title: string, ids: string[]) => void;
  openDreams: (title: string, ids: string[]) => void;
}
export const CrossCtx = createContext<CrossCtxT | null>(null);
const useCross = () => useContext(CrossCtx)!;

type W = { w: number };
const GREEN = '#7fc7a8';
const PINK = '#e39aa8';
const EMPTY = '#1f1b3d';
const pct = (v: number) => `${Math.round(v * 100)} %`;
const nightsTitle = (label: string, n: number) => `${label} · ${plural(n, 'nuit', 'nuits')}`;
const dreamsTitle = (label: string, n: number) => `${label} · ${plural(n, 'rêve', 'rêves')}`;
const moodName = (v: number) => MOOD_GRID[Math.max(0, Math.min(5, Math.round(v)))]?.label ?? '';
/** « 18 min », « 2 h 05 », « 26 h ». */
function delayText(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`;
  return `${Math.round(m / 60)} h`;
}

const COND_OPTS = (keys: CondKey[]) => keys.map((k) => ({ value: k, label: COND_LABELS[k] }));

// =============================================================================================
// Récap : six chiffres sur une ligne
// =============================================================================================

export function CrossKpis() {
  const c = useCross();
  const cover = useChrome().book;
  const t = crossTotals(c.nights, c.naps);
  const p: CrossTotals | null = c.hasPrev ? crossTotals(c.prevNights, c.prevNaps) : null;
  const delta = (a: number | null, b: number | null | undefined, kind: 'pts' | 'ten' | 'min' | 'pt' | 'n', goodUp = true) => {
    if (!p || a === null || b === null || b === undefined) return null;
    const d = a - b;
    const show = kind === 'pts' ? Math.round(d * 100) : kind === 'ten' ? Math.round(d * 10) : kind === 'min' || kind === 'n' ? Math.round(d) : Math.round(d * 10) / 10;
    if (show === 0) return { text: '= pareil', color: colors.faint };
    const unit = kind === 'pts' ? (Math.abs(show) > 1 ? ' pts' : ' pt') : kind === 'min' ? ' min' : '';
    const good = goodUp ? d > 0 : d < 0;
    return {
      text: `${d > 0 ? '▲ +' : '▼ −'}${String(Math.abs(show)).replace('.', ',')}${unit}`,
      color: good ? GREEN : PINK,
    };
  };
  const tiles: {
    title: string;
    value: string;
    sub: string;
    d: ReturnType<typeof delta>;
    image: AppIconName;
  }[] = [
    {
      title: 'Nuits avec un rêve noté',
      value: t.rate === null ? '—' : pct(t.rate),
      sub: `${t.withDream} nuits sur ${t.nights}`,
      d: delta(t.rate, p?.rate, 'pts'),
      image: 'croise-nuit-reve',
    },
    {
      title: 'Du réveil à la note',
      value: t.delay === null ? '—' : delayText(t.delay),
      sub: 'la moitié de tes rêves sont notés plus vite que ça',
      d: delta(t.delay, p?.delay, 'min', false),
      image: 'croise-delai',
    },
    {
      title: 'Lucides après un réveil',
      value: t.lucW === null ? '—' : pct(t.lucW),
      sub: t.lucO === null ? '' : `contre ${pct(t.lucO)} des nuits sans réveil`,
      d: delta(t.lucW, p?.lucW, 'pts'),
      image: 'croise-lucide-reveil',
    },
    {
      title: 'Humeur du rêve gardée au réveil',
      value: t.same === null ? '—' : `${Math.round(t.same * 10)} / 10`,
      sub: 'nuits où tu te réveilles avec l’humeur du rêve',
      d: delta(t.same, p?.same, 'ten'),
      image: 'croise-humeur-gardee',
    },
    {
      title: 'Énergie après un beau rêve',
      value: t.eGood === null ? '—' : `${fmt1(t.eGood)} / 5`,
      sub: t.eBad === null ? 'pas de mauvais rêve pour comparer' : `contre ${fmt1(t.eBad)} après un mauvais rêve`,
      d: delta(t.eGood, p?.eGood, 'pt'),
      image: 'croise-energie',
    },
    {
      title: 'Rêves de sieste',
      value: String(t.napDreams),
      sub: t.napLuc === null ? 'pas de rêve de sieste' : `${pct(t.napLuc)} lucides, contre ${pct(t.nightLuc ?? 0)} la nuit`,
      d: delta(t.napDreams, p?.napDreams, 'n'),
      image: 'sieste',
    },
  ];
  const phrase =
    t.lucW !== null && t.lucO ? `Le plus marquant : avec un réveil dans la nuit, ${fmt1(t.lucW / t.lucO)} fois plus de rêves lucides.` : t.rate !== null ? `Tu notes un rêve ${Math.round(t.rate * 10)} nuits sur 10.` : '';
  // Couverture du livre : sans cadre ni titre (la couverture porte le titre), deux tuiles par ligne, centrées.
  if (cover)
    return (
      <View style={{ gap: 14 }} testID="mod-cross-kpis">
        {t.nights === 0 ? (
          <Empty>Aucune nuit notée sur cette période.</Empty>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }} testID="cross-kpis">
            {tiles.map((k) => (
              <View key={k.title} style={[COVER_TILE, c.phone && { paddingVertical: 10, paddingHorizontal: 8 }]}>
                <Text style={[styles.coverCaps, c.phone && { fontSize: 11, letterSpacing: 0.8 }]}>{k.title.toUpperCase()}</Text>
                <View style={[styles.kpiRow, { justifyContent: 'center', flexWrap: 'wrap' }]}>
                  <AppIcon name={k.image} size={c.phone ? 22 : 30} />
                  <Text style={[styles.mid, c.phone && { fontSize: 21 }]} numberOfLines={1}>
                    {k.value}
                  </Text>
                  {!!k.d && (
                    <Txt size={13} weight="semi" style={{ color: k.d.color }}>
                      {k.d.text}
                    </Txt>
                  )}
                </View>
                {!!k.sub && (
                  <Txt faint size={12} style={{ lineHeight: 15, textAlign: 'center' }}>
                    {k.sub}
                  </Txt>
                )}
              </View>
            ))}
          </View>
        )}
        <Phrase>{phrase}</Phrase>
      </View>
    );
  return (
    <Card testID="mod-cross-kpis">
      <ModuleHead title="Rêves et sommeil, en bref" form={c.kind === 'all' ? 'depuis le début' : `▲▼ = comparé à ${c.prevName}`} />
      {t.nights === 0 ? (
        <Empty>Aucune nuit notée sur cette période.</Empty>
      ) : (
        <View style={[styles.kpis, c.phone && { flexWrap: 'wrap' }]} testID="cross-kpis">
          {tiles.map((k) => (
            <View key={k.title} style={[styles.kpi, c.phone ? { minWidth: 140, flexBasis: '45%' } : { minWidth: 0 }]}>
              <Txt size={13} muted style={{ lineHeight: 16 }}>
                {k.title}
              </Txt>
              <View style={styles.kpiRow}>
                <AppIcon name={k.image} size={30} />
                <Text style={styles.mid} numberOfLines={1}>
                  {k.value}
                </Text>
                {!!k.d && (
                  <Txt size={13} weight="semi" style={{ color: k.d.color }}>
                    {k.d.text}
                  </Txt>
                )}
              </View>
              {!!k.sub && (
                <Txt faint size={12} style={{ lineHeight: 15 }}>
                  {k.sub}
                </Txt>
              )}
            </View>
          ))}
        </View>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Tes nuits et tes rêves, jour par jour : calendrier en cercle
// =============================================================================================

export function DayRingModule({ w }: W) {
  const c = useCross();
  const units = dayUnits(c.nights, c.range, c.kind, c.today);
  const S = Math.min(w, 440);
  const N = Math.max(1, units.length);
  const gap = N > 90 ? 0 : N > 40 ? 0.006 : 0.016;
  const step = (2 * Math.PI) / N;
  const unitName = c.kind === '6m' ? 'semaine' : c.kind === 'all' ? 'mois' : 'jour';
  const any = units.some((u) => u.n > 0);
  return (
    <Card testID="mod-cross-days">
      <ModuleHead title="Tes nuits et tes rêves, jour par jour" form={`calendrier en cercle : un rayon par ${unitName}, en partant du haut`} />
      <Legend
        items={[
          { color: GREEN, label: 'anneau extérieur = qualité de la nuit' },
          { color: MOOD_COLORS[5], label: 'pétale intérieur = humeur du rêve' },
          { color: colors.text, label: 'longueur du pétale = clarté' },
        ]}
      />
      {!any ? (
        <Empty>Aucune nuit notée sur cette période.</Empty>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <Svg width={S} height={S} viewBox="-150 -150 300 300" testID="cross-days-ring">
            <Circle r={128} fill="none" stroke={colors.borderSoft} strokeWidth={1} />
            {units.map((u, i) => {
              const a0 = i * step;
              const a1 = (i + 1) * step - gap;
              return (
                <G key={u.start} onPress={u.n ? () => c.openNights(nightsTitle(dateTitle(u.start, u.end), u.n), u.sleepIds) : undefined}>
                  {!u.future && <Path d={arcPath(100, 128, a0, a1)} fill={u.quality === null ? '#1a1733' : QUALITY_COLORS[Math.round(u.quality) - 1]} />}
                  {u.mood !== null && <Path d={arcPath(42, 50 + ((u.clarity ?? 3) / 5) * 44, a0, a1)} fill={MOOD_COLORS[Math.round(u.mood)]} />}
                  {!!u.mark && (
                    <>
                      <Line x1={96 * Math.sin(a0)} y1={-96 * Math.cos(a0)} x2={133 * Math.sin(a0)} y2={-133 * Math.cos(a0)} stroke={colors.muted} strokeOpacity={0.5} />
                      <SvgText x={142 * Math.sin(a0)} y={-142 * Math.cos(a0) + 4} fontSize={10} fill={colors.faint} textAnchor="middle" fontFamily={fonts.body}>
                        {u.mark}
                      </SvgText>
                    </>
                  )}
                </G>
              );
            })}
            <SvgText x={0} y={4} fontSize={11} fill={colors.faint} textAnchor="middle" fontFamily={fonts.body}>
              {centerText(c.kind, c.range)}
            </SvgText>
          </Svg>
        </View>
      )}
      <Hint>Lis un rayon de l’extérieur vers le centre : la nuit, puis le rêve qu’elle a donné. Vide = rien de noté. Touche un rayon pour voir ses nuits.</Hint>
      <Phrase>{goodBadPhrase(c.nights)}</Phrase>
    </Card>
  );
}
function centerText(kind: PeriodKind, r: DateRange) {
  if (kind === '30') return new Date(Date.parse(r.start + 'T12:00:00')).toLocaleDateString('fr-FR', { month: 'long' });
  if (kind === '6m') return '6 mois';
  if (kind === '1a') return r.start.slice(0, 4);
  return `${r.start.slice(0, 4)} → ${r.end.slice(0, 4)}`;
}
function dateTitle(a: string, b: string) {
  const f = (d: string) =>
    new Date(Date.parse(d + 'T12:00:00')).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
    });
  return a === b ? f(a) : `${f(a)} → ${f(b)}`;
}

// =============================================================================================
// 1. Nuits avec ou sans rêve noté : phases de lune
// =============================================================================================

function phasePath(f: number, r = 33): string {
  if (f <= 0.01) return '';
  if (f >= 0.99) return `M0,-${r}A${r},${r} 0 1,1 0,${r}A${r},${r} 0 1,1 0,-${r}Z`;
  const rx = (Math.abs(1 - 2 * f) * r).toFixed(1);
  return `M0,-${r}A${r},${r} 0 0,1 0,${r}A${rx},${r} 0 0,${f < 0.5 ? 0 : 1} 0,-${r}Z`;
}

export function RecallModule(_: W) {
  const c = useCross();
  const [k, setK] = useState<CondKey>('reveils');
  const r = recallGroups(c.nights, k, c.kind);
  return (
    <Card testID="mod-cross-recall">
      <ModuleHead title="Nuits avec ou sans rêve noté" form="phases de lune : plus la lune est pleine, plus tu te souviens" ctl={<Pills label="selon" value={k} options={COND_OPTS(['reveils', 'duree', 'qualite', 'lever', 'facteurs'])} onChange={setK} testID="recall-sel" />} />
      <Legend
        items={[
          { color: GREEN, ring: true, label: 'plus que d’habitude' },
          { color: PINK, ring: true, label: 'moins' },
        ]}
      />
      {!r.groups.length ? (
        <Empty>Pas de nuit avec cette information sur la période.</Empty>
      ) : (
        <View style={styles.moons} testID="recall-moons">
          {r.groups.map((g) => {
            const ring = g.few ? colors.border : g.rate > r.overall + 0.05 ? GREEN : g.rate < r.overall - 0.05 ? PINK : '#5a5380';
            return (
              <Pressable
                key={g.key}
                onPress={() => c.openNights(nightsTitle(g.label, g.n), g.ids)}
                style={({ hovered }: PressState) => [styles.moon, hovered && { backgroundColor: colors.surfaceHover }]}
                testID="recall-moon"
              >
                <Svg width={76} height={76} viewBox="-38 -38 76 76">
                  <Circle r={33} fill="#221d42" stroke={colors.border} strokeWidth={1.5} />
                  {!!phasePath(g.rate) && <Path d={phasePath(g.rate)} fill="#f0d9a8" />}
                  <Circle r={33} fill="none" stroke={ring} strokeWidth={2.5} />
                </Svg>
                <Txt weight="semi" size={17} style={{ color: g.few ? colors.faint : colors.text }}>
                  {pct(g.rate)}
                </Txt>
                <Txt size={13} style={{ textAlign: 'center' }} numberOfLines={2}>
                  {g.label}
                </Txt>
                <Txt faint size={11}>
                  {g.few ? `peu de nuits (${g.n})` : `${g.n} nuits`}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      )}
      <Hint>Pleine lune = toutes les nuits avec un rêve noté ; nouvelle lune = aucune. D’habitude : {pct(r.overall)}.</Hint>
      <Phrase>{r.phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 2. Du réveil à la note : courbe de répartition
// =============================================================================================

/** Abscisse : la première heure prend un peu plus de la moitié de la largeur, puis jusqu'à 24 h. */
const XL = (min: number) => (min <= 60 ? (min / 60) * 55 : 55 + (Math.log(Math.min(1440, min) / 60) / Math.log(24)) * 45);

export function DelayModule({ w }: W) {
  const c = useCross();
  const ds = noteDelays(c.nights);
  const first = ds.map((d) => d.first);
  const full = ds.filter((d) => d.full !== null).map((d) => d.full!);
  const H = 260;
  const X = (m: number) => 34 + (XL(m) / 100) * (w - 50);
  const Y = (p: number) => H - 30 - p * (H - 50);
  const line = (vals: number[]) =>
    cdf(vals, CDF_STEPS)
      .map((p, i) => `${i ? 'L' : 'M'}${X(CDF_STEPS[i]).toFixed(1)},${Y(p).toFixed(1)}`)
      .join('');
  const fast = ds.filter((d) => d.first < 10);
  const slow = ds.filter((d) => d.first >= 60);
  const words = (a: typeof ds) => Math.round(a.reduce((s, d) => s + d.dream.words, 0) / Math.max(1, a.length));
  const phrase = fast.length && slow.length ? `Notés en moins de 10 min : ${words(fast)} mots en moyenne ; après 1 h : ${words(slow)}.` : '';
  const mFirst = median(first);
  const mFull = median(full);
  const withCompleted = ds.some((d) => !!d.dream.completedAt);
  return (
    <Card testID="mod-cross-delay">
      <ModuleHead title="Du réveil à la note" form="courbe de répartition : combien de rêves sont notés en moins de…" />
      <Legend
        items={[
          { color: '#e8a96c', label: 'première note (rapide ou complète)' },
          { color: '#8f7cd6', label: 'rêve complet' },
        ]}
      />
      {!ds.length ? (
        <Empty>Pas de rêve relié à une nuit avec une heure de réveil sur cette période.</Empty>
      ) : (
        <Pressable
          onPress={() =>
            c.openDreams(
              dreamsTitle('Rêves notés', ds.length),
              ds.map((d) => d.dream.id),
            )
          }
          testID="delay-curve"
        >
          <Svg width={w} height={H}>
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <Line key={p} x1={34} x2={w - 16} y1={Y(p)} y2={Y(p)} stroke="#2a2549" />
            ))}
            {[0, 15, 60, 180, 1440].map((m) => (
              <Line key={m} x1={X(m)} x2={X(m)} y1={Y(1)} y2={Y(0)} stroke="#2a2549" />
            ))}
            <Path d={line(first)} stroke="#e8a96c" strokeWidth={3} fill="none" strokeLinejoin="round" />
            {full.length > 0 && <Path d={line(full)} stroke="#8f7cd6" strokeWidth={3} fill="none" strokeLinejoin="round" />}
            {[0, 0.5, 1].map((p) => (
              <SvgText key={p} x={0} y={Y(p) + 4} fontSize={11} fill={colors.faint} fontFamily={fonts.body}>
                {`${p * 100} %`}
              </SvgText>
            ))}
            {(
              [
                [0, '0'],
                [15, '15 min'],
                [60, '1 h'],
                [180, '3 h'],
                [1440, '24 h'],
              ] as [number, string][]
            ).map(([m, t]) => (
              <SvgText key={m} x={X(m)} y={H - 10} fontSize={11} fill={colors.faint} textAnchor="middle" fontFamily={fonts.body}>
                {t}
              </SvgText>
            ))}
          </Svg>
        </Pressable>
      )}
      {!!ds.length && (
        <Hint>
          La moitié de tes rêves sont notés moins de {delayText(mFirst ?? 0)} après le réveil
          {mFull !== null ? ` ; complets en moins de ${delayText(mFull)}` : ''}.
          {!withCompleted ? ' (L’heure où une note rapide est complétée n’est enregistrée que depuis la dernière version : la courbe violette se remplira peu à peu.)' : ''}
        </Hint>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 3. Rêves lucides et réveils : arbre de fréquences
// =============================================================================================

export function WbtbModule({ w }: W) {
  const c = useCross();
  const t = wbtbTree(c.nights);
  const a = Math.round((t.withW.length / Math.max(1, t.total)) * 100);
  const b = 100 - a;
  const al = Math.round(a * t.rW);
  const bl = Math.round(b * t.rN);
  const ys = c.phone ? 1.35 : 1;
  const H = 300 * ys;
  const box = (x: number, y0: number, bw: number, num: number, txt: string, ns: XNight[], hi?: boolean) => {
    const y = y0 * ys;
    return (
      <Pressable
        key={txt + y}
        onPress={() =>
          ns.length &&
          c.openNights(
            nightsTitle(txt, ns.length),
            ns.map((n) => n.s.id),
          )
        }
        style={({ hovered }: PressState) => [
          styles.treeBox,
          c.phone && { padding: 6 },
          { left: `${x}%`, top: y - (c.phone ? 34 : 28), width: `${bw}%` },
          hi && styles.treeHi,
          hovered && { backgroundColor: colors.surfaceHover },
        ]}
        testID="wbtb-box"
      >
        <Text style={[styles.treeNum, hi && { color: '#cbbdfa', fontSize: 28 }]}>{num}</Text>
        <Txt muted size={c.phone ? 12 : 13} style={{ lineHeight: c.phone ? 14 : 16 }}>
          {txt}
        </Txt>
      </Pressable>
    );
  };
  const W2 = Math.max(300, w);
  const px = (p: number) => (p / 100) * W2;
  const curve = (x0: number, a: number, x1: number, b: number) => {
    const y0 = a * ys;
    const y1 = b * ys;
    return `M${px(x0)},${y0} C${px((x0 + x1) / 2)},${y0} ${px((x0 + x1) / 2)},${y1} ${px(x1)},${y1}`;
  };
  return (
    <Card testID="mod-cross-wbtb">
      <ModuleHead title="Rêves lucides et réveils dans la nuit" form="arbre de fréquences : sur 100 nuits" />
      {!t.total ? (
        <Empty>Pas de nuit avec une heure de réveil sur cette période.</Empty>
      ) : (
        <View style={{ height: H, width: W2 }} testID="wbtb-tree">
          <Svg width={W2} height={H} style={{ position: 'absolute' }}>
            <Path
              d={[curve(20, 150, 34, 75), curve(20, 150, 34, 225), curve(58, 75, 72, 40), curve(58, 75, 72, 110), curve(58, 225, 72, 190), curve(58, 225, 72, 260)].join(' ')}
              stroke={colors.border}
              strokeWidth={2}
              fill="none"
            />
          </Svg>
          {box(0, 150, 20, 100, 'nuits notées', [...t.withW, ...t.noW])}
          {box(34, 75, 24, a, 'avec au moins un réveil', t.withW)}
          {box(34, 225, 24, b, 'sans réveil', t.noW)}
          {box(72, 40, 28, al, 'avec un rêve lucide', t.withWLucid, true)}
          {box(
            72,
            110,
            28,
            a - al,
            'sans rêve lucide',
            t.withW.filter((x) => !t.withWLucid.includes(x)),
          )}
          {box(72, 190, 28, bl, 'avec un rêve lucide', t.noWLucid, true)}
          {box(
            72,
            260,
            28,
            b - bl,
            'sans rêve lucide',
            t.noW.filter((x) => !t.noWLucid.includes(x)),
          )}
        </View>
      )}
      <Hint>Ramené à 100 nuits pour lire facilement ({plural(t.total, 'nuit notée', 'nuits notées')} sur la période).</Hint>
      <Phrase>{t.phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 4. Lucidité selon le sommeil : barres divergentes
// =============================================================================================

export function LucidityCrossModule(_: W) {
  const c = useCross();
  const [k, setK] = useState<LucKey>('facteurs');
  const r = lucidityRows(c.nights, c.naps, k, c.kind);
  const mx = Math.max(0.05, ...r.rows.map((x) => Math.abs(x.rate - r.base)));
  const labelW = c.phone ? 92 : 150;
  const valW = c.phone ? 82 : 100;
  return (
    <Card testID="mod-cross-lucidity">
      <ModuleHead
        title="Lucidité selon le sommeil" form="barres divergentes : écart à ta part habituelle de rêves lucides"
        ctl={
          <Pills
            label="selon"
            value={k}
            options={[
              { value: 'facteurs', label: 'facteurs' },
              { value: 'duree', label: 'durée' },
              { value: 'lever', label: 'heure du lever' },
              { value: 'sieste', label: 'sieste ou nuit' },
            ]}
            onChange={setK}
            testID="lucx-sel"
          />
        }
      />
      {!r.rows.length ? (
        <Empty>Pas de rêve relié à une nuit sur cette période.</Empty>
      ) : (
        <View style={{ gap: 6 }}>
          <View style={styles.divHead}>
            <View style={{ width: labelW }} />
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <Txt faint size={12}>
                {c.phone ? '◀ moins' : '◀ moins de lucides'}
              </Txt>
              <Txt faint size={12}>
                {c.phone ? pct(r.base) : `ta moyenne : ${pct(r.base)}`}
              </Txt>
              <Txt faint size={12}>
                {c.phone ? 'plus ▶' : 'plus de lucides ▶'}
              </Txt>
            </View>
            <View style={{ width: valW }} />
          </View>
          {r.rows.map((x) => {
            const d = x.rate - r.base;
            const col = x.few ? '#5a5380' : d > 0.01 ? '#cbbdfa' : d < -0.01 ? '#9aa6e0' : colors.faint;
            const wd = (Math.abs(d) / mx) * 48;
            return (
              <Pressable
                key={x.key}
                onPress={() => c.openDreams(dreamsTitle(x.label, x.n), x.ids)}
                style={({ hovered }: PressState) => [styles.divRow, hovered && { backgroundColor: colors.surfaceHover }]}
                testID="lucx-row"
              >
                <Txt size={c.phone ? 14 : 15} numberOfLines={1} style={{ width: labelW }}>
                  {x.label}
                </Txt>
                <View style={{ flex: 1, height: 28 }}>
                  <View
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: 0,
                      bottom: 0,
                      width: 1,
                      backgroundColor: colors.border,
                    }}
                  />
                  <View
                    style={[
                      {
                        position: 'absolute',
                        top: 6,
                        height: 16,
                        borderRadius: 4,
                        width: `${wd}%`,
                        backgroundColor: col,
                      },
                      d >= 0 ? { left: '50%' } : { right: '50%' },
                    ]}
                  />
                </View>
                <View style={{ width: valW, paddingLeft: 10 }}>
                  <Txt weight="semi" size={c.phone ? 14 : 15} style={{ color: col }}>
                    {(d >= 0 ? '▲ +' : '▼ −') + Math.abs(Math.round(d * 100)) + ' pts'}
                  </Txt>
                  <Txt faint size={11}>
                    {x.few ? `peu de rêves (${x.n})` : `${x.hits} / ${x.n} rêves`}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <Phrase>{r.phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 5. Humeur du rêve × humeur au réveil : flux
// =============================================================================================

export function MoodFlowModule({ w }: W) {
  const c = useCross();
  const f = moodFlows(c.nights);
  const H = 320;
  const W2 = Math.max(300, w);
  const x0 = W2 * 0.27;
  const x1 = W2 * 0.73;
  const pad = 8;
  const gap = 6;
  const L = [0, 1, 2, 3, 4, 5].map((a) => f.counts[a].reduce((s, v) => s + v, 0));
  const R = [0, 1, 2, 3, 4, 5].map((b) => f.counts.reduce((s, row) => s + row[b], 0));
  const sc = (H - 2 * pad - gap * 5) / Math.max(1, f.total);
  const ly: number[] = [];
  const ry: number[] = [];
  let y = pad;
  L.forEach((v) => (ly.push(y), (y += v * sc + gap)));
  y = pad;
  R.forEach((v) => (ry.push(y), (y += v * sc + gap)));
  const lo = [...ly];
  const ro = [...ry];
  const mid = (x0 + x1) / 2;
  const ribbons = [0, 1, 2, 3, 4, 5].map((a) => {
    let d = '';
    for (let b = 0; b < 6; b++) {
      const h = f.counts[a][b] * sc;
      if (h < 0.3) continue;
      d += `M${x0},${lo[a]}C${mid},${lo[a]} ${mid},${ro[b]} ${x1},${ro[b]}L${x1},${ro[b] + h}C${mid},${ro[b] + h} ${mid},${lo[a] + h} ${x0},${lo[a] + h}Z`;
      lo[a] += h;
      ro[b] += h;
    }
    return d;
  });
  const idsFrom = (a: number) => f.ids[a].flat();
  const idsTo = (b: number) => f.ids.map((row) => row[b]).flat();
  return (
    <Card testID="mod-cross-moodflow">
      <ModuleHead title="Humeur du rêve × humeur au réveil" form="flux : d’où vient ton humeur du matin" />
      {!f.total ? (
        <Empty>Pas de nuit avec à la fois l’humeur du rêve et l’humeur au réveil.</Empty>
      ) : (
        <View testID="moodflow-sankey">
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: '20%',
            }}
          >
            <Txt faint size={13}>
              humeur du rêve
            </Txt>
            <Txt faint size={13}>
              humeur au réveil
            </Txt>
          </View>
          <Svg width={W2} height={H}>
            {ribbons.map((d, a) => (d ? <Path key={a} d={d} fill={MOOD_COLORS[a]} fillOpacity={0.5} onPress={() => c.openNights(nightsTitle(`Rêve ${moodName(a).toLowerCase()}`, L[a]), idsFrom(a))} /> : null))}
            {[0, 1, 2, 3, 4, 5].map((a) => (
              <G key={a}>
                {L[a] > 0 && (
                  <>
                    <Path d={`M${x0 - 10},${ly[a]}h10v${Math.max(1, L[a] * sc)}h-10Z`} fill={MOOD_COLORS[a]} onPress={() => c.openNights(nightsTitle(`Rêve ${moodName(a).toLowerCase()}`, L[a]), idsFrom(a))} />
                    <SvgText x={x0 - 16} y={ly[a] + (L[a] * sc) / 2 + 4} fontSize={13} fill={colors.text} textAnchor="end" fontFamily={fonts.body}>
                      {`${moodName(a)} · ${L[a]}`}
                    </SvgText>
                  </>
                )}
                {R[a] > 0 && (
                  <>
                    <Path d={`M${x1},${ry[a]}h10v${Math.max(1, R[a] * sc)}h-10Z`} fill={MOOD_COLORS[a]} onPress={() => c.openNights(nightsTitle(`Réveil ${moodName(a).toLowerCase()}`, R[a]), idsTo(a))} />
                    <SvgText x={x1 + 16} y={ry[a] + (R[a] * sc) / 2 + 4} fontSize={13} fill={colors.muted} fontFamily={fonts.body}>
                      {`${moodName(a)} · ${R[a]}`}
                    </SvgText>
                  </>
                )}
              </G>
            ))}
          </Svg>
          <Hint>Chaque ruban va d’une humeur de rêve à une humeur au réveil ; plus il est épais, plus il y a de nuits.</Hint>
        </View>
      )}
      <Phrase>{f.phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 6. Énergie au réveil selon le rêve : tableau
// =============================================================================================

const MEASURE_LABEL: Record<DreamMeasure, string> = {
  humeur: 'humeur du rêve',
  lucidite: 'lucidité',
  clarte: 'clarté',
};
function measureIcon(k: DreamMeasure, l: number): string {
  if (k === 'humeur') return MOOD_LEVEL_IMAGES[l];
  if (k === 'lucidite') return `lucidite-b-${l}`;
  return CLARITY_LEVELS[l - 1].image;
}
function measureName(k: DreamMeasure, l: number): string {
  if (k === 'humeur') return moodName(l);
  if (k === 'lucidite') return LUCIDITY_LABELS[l] ?? '';
  return CLARITY_LEVELS[l - 1]?.label ?? '';
}

export function EnergyDreamModule(_: W) {
  const c = useCross();
  const [k, setK] = useState<DreamMeasure>('humeur');
  const m = energyMatrix(c.nights, k);
  const max = Math.max(1, ...m.counts.flat());
  const total = m.counts.flat().reduce((a, b) => a + b, 0);
  const levels = DREAM_MEASURE_LEVELS[k];
  const phrase = m.best ? `Après un rêve « ${measureName(k, m.best.lv)} », tu te réveilles le plus en forme (${fmt1(m.best.mean)} / 5).` : '';
  return (
    <Card testID="mod-cross-energy">
      <ModuleHead title="Énergie au réveil selon le rêve" form="tableau : le rêve × l’énergie au réveil" ctl={<Pills label="selon" value={k} options={(['humeur', 'lucidite', 'clarte'] as DreamMeasure[]).map((v) => ({ value: v, label: MEASURE_LABEL[v] }))} onChange={setK} testID="energyx-sel" />} />
      {!total ? (
        <Empty>Pas de nuit avec à la fois un rêve et l’énergie au réveil.</Empty>
      ) : (
        <View style={{ gap: 4 }} testID="energyx-table">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Txt faint size={11} style={{ width: 44, textAlign: 'center' }}>
              énergie ↓
            </Txt>
            {levels.map((l) => (
              <View key={l} style={{ flex: 1, alignItems: 'center' }}>
                <AppIcon name={measureIcon(k, l) as AppIconName} size={26} />
              </View>
            ))}
          </View>
          {m.counts.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 44, alignItems: 'center' }}>
                <AppIcon name={`energie-${5 - i}` as AppIconName} size={26} />
              </View>
              {row.map((n, j) => {
                const a = n / max;
                return (
                  <Pressable
                    key={j}
                    disabled={!n}
                    onPress={() => c.openNights(nightsTitle(`${measureName(k, levels[j])} · ${ENERGY_LABELS[4 - i].toLowerCase()}`, n), m.ids[i][j])}
                    style={{
                      flex: 1,
                      height: 38,
                      borderRadius: 8,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: n ? `rgba(212,143,82,${(0.12 + a * 0.83).toFixed(2)})` : 'rgba(212,143,82,0.05)',
                    }}
                    testID="energyx-cell"
                  >
                    <Text
                      style={{
                        fontFamily: fonts.bodySemi,
                        fontSize: 14,
                        color: a > 0.5 ? colors.accentText : colors.text,
                      }}
                    >
                      {n || ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingLeft: 48,
            }}
          >
            <Txt faint size={12}>
              ← {measureName(k, levels[0]).toLowerCase()}
            </Txt>
            <Txt faint size={12}>
              {measureName(k, levels[levels.length - 1]).toLowerCase()} →
            </Txt>
          </View>
        </View>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 7. Humeur du rêve selon la nuit : crêtes
// =============================================================================================

export function DreamMoodNightModule({ w }: W) {
  const c = useCross();
  const [k, setK] = useState<MoodCond>('qualite');
  const r = dreamMoodRows(c.nights, k, c.kind);
  const labelW = c.phone ? 96 : 150;
  const valW = 90;
  const sw = Math.max(120, w - labelW - valW - 20);
  const X = (x: number) => 6 + (x / 5) * (sw - 12);
  return (
    <Card testID="mod-cross-dreammood">
      <ModuleHead title="Humeur du rêve selon la nuit" form="crêtes : la forme des humeurs dans chaque cas (trait = moyenne)" ctl={<Pills label="selon" value={k} options={COND_OPTS(['qualite', 'duree', 'reveils', 'facteurs'])} onChange={(v) => setK(v as MoodCond)} testID="dmood-sel" />} />
      {!r.rows.length ? (
        <Empty>Pas de rêve avec une humeur relié à une nuit sur cette période.</Empty>
      ) : (
        <View testID="dmood-ridges">
          {r.rows.map((row, i) => {
            const d = moodDensity(row.moods);
            const path = `M${X(0)},64L` + d.map((v, j) => `${X((j / (d.length - 1)) * 5).toFixed(1)},${(62 - v * 52).toFixed(1)}`).join('L') + `L${X(5)},64Z`;
            const col = row.few ? colors.border : MOOD_COLORS[Math.round(row.mean)];
            return (
              <Pressable
                key={row.key}
                onPress={() => c.openDreams(dreamsTitle(row.label, row.moods.length), row.ids)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  gap: 10,
                  marginTop: i ? -18 : 0,
                }}
                testID="dmood-row"
              >
                <Txt size={14} numberOfLines={1} style={{ width: labelW, paddingBottom: 4 }}>
                  {row.label}
                </Txt>
                <Svg width={sw} height={64}>
                  <Path d={path} fill={col} fillOpacity={0.75} stroke={colors.paper} strokeWidth={2} />
                  <Line x1={X(row.mean)} x2={X(row.mean)} y1={64} y2={18} stroke={colors.text} strokeWidth={2} />
                </Svg>
                <View style={{ width: valW, paddingBottom: 4 }}>
                  <Txt weight="semi" size={14}>
                    {moodName(row.mean)}
                  </Txt>
                  <Txt faint size={11}>
                    {row.few ? `peu de rêves (${row.moods.length})` : `${row.moods.length} rêves`}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <View style={{ width: labelW }} />
            <View
              style={{
                width: sw,
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              {MOOD_LEVEL_IMAGES.map((img) => (
                <AppIcon key={img} name={img as AppIconName} size={22} />
              ))}
            </View>
          </View>
        </View>
      )}
      <Hint>Chaque crête montre où se placent tes rêves, d’horrible (gauche) à excellent (droite). Couleur = humeur moyenne.</Hint>
      <Phrase>{r.phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 9. Rêves de sieste et rêves de nuit : radar
// =============================================================================================

export function NapRadarModule({ w }: W) {
  const c = useCross();
  const v = napVsNight(c.nights, c.naps);
  const W2 = Math.max(300, w);
  const H = 270;
  const cx = W2 / 2;
  const cy = 135;
  const R = 92;
  const pt = (i: number, r: number) => {
    const a = ((i * 90 - 90) * Math.PI) / 180;
    return [cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r];
  };
  const poly = (get: (a: (typeof v.axes)[number]) => number | null) => {
    if (v.axes.every((a) => get(a) === null)) return '';
    return (
      v.axes
        .map((a, i) => pt(i, Math.max(0.03, get(a) ?? 0)))
        .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
        .join('') + 'Z'
    );
  };
  const grid =
    [0.25, 0.5, 0.75, 1]
      .map(
        (r) =>
          v.axes
            .map((_, i) => pt(i, r))
            .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
            .join('') + 'Z',
      )
      .join('') + v.axes.map((_, i) => `M${cx},${cy}L${pt(i, 1).join(',')}`).join('');
  const napD = v.nap.length ? poly((a) => a.nap) : '';
  const nightD = poly((a) => a.night);
  const anchor = (i: number): 'middle' | 'start' | 'end' => (i === 1 ? 'start' : i === 3 ? 'end' : 'middle');
  return (
    <Card testID="mod-cross-naps">
      <ModuleHead title="Rêves de sieste et rêves de nuit" form="radar : les quatre mesures, sieste contre nuit" />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pressable
          onPress={() =>
            c.openDreams(
              dreamsTitle('Rêves de sieste', v.nap.length),
              v.nap.map((d) => d.id),
            )
          }
          style={styles.legendBtn}
          testID="naps-open-nap"
        >
          <View style={[styles.sw, { backgroundColor: '#e8a96c' }]} />
          <Txt muted size={14}>
            sieste ({v.nap.length})
          </Txt>
        </Pressable>
        <Pressable
          onPress={() =>
            c.openDreams(
              dreamsTitle('Rêves de nuit', v.night.length),
              v.night.map((d) => d.id),
            )
          }
          style={styles.legendBtn}
          testID="naps-open-night"
        >
          <View style={[styles.sw, { backgroundColor: '#ab9ae8' }]} />
          <Txt muted size={14}>
            nuit ({v.night.length})
          </Txt>
        </Pressable>
      </View>
      {!v.night.length && !v.nap.length ? (
        <Empty>Pas de rêve relié à un sommeil sur cette période.</Empty>
      ) : (
        <Svg width={W2} height={H} testID="naps-radar">
          <Path d={grid} stroke="#2a2549" fill="none" />
          {!!nightD && <Path d={nightD} fill="#ab9ae8" fillOpacity={0.22} stroke="#ab9ae8" strokeWidth={3} strokeLinejoin="round" />}
          {!!napD && <Path d={napD} fill="#e8a96c" fillOpacity={0.22} stroke="#e8a96c" strokeWidth={3} strokeLinejoin="round" />}
          {v.axes.map((a, i) => {
            const [x, y] = pt(i, 1.16);
            const show = (val: number | null) => (val === null ? '·' : a.show(val));
            return (
              <SvgText key={a.key} x={x} y={y + 4} fontSize={12} fill={colors.muted} textAnchor={anchor(i)} fontFamily={fonts.body}>
                {`${a.label} : ${show(a.nap)} · ${show(a.night)}${a.unit}`}
              </SvgText>
            );
          })}
        </Svg>
      )}
      <Hint>Chiffres : sieste · nuit. Plus la forme est grande, plus la mesure est haute.</Hint>
      <Phrase>{v.phrase}</Phrase>
    </Card>
  );
}

export const CROSS_MODULES = [DayRingModule, RecallModule, DelayModule, WbtbModule, LucidityCrossModule, MoodFlowModule, EnergyDreamModule, DreamMoodNightModule, NapRadarModule];

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', gap: 8 },
  kpi: {
    flex: 1,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    gap: 3,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexWrap: 'wrap',
  },
  mid: { color: colors.text, fontFamily: fonts.display, fontSize: 26 },
  coverCaps: { color: colors.faint, fontFamily: fonts.body, fontSize: 12, letterSpacing: 1.2, textAlign: 'center' },
  moons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-start',
  },
  moon: {
    width: 112,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 6,
    borderRadius: 12,
  },
  treeBox: {
    position: 'absolute',
    padding: 8,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    gap: 2,
  },
  treeHi: { backgroundColor: 'rgba(143,124,214,0.22)', borderColor: '#8f7cd6' },
  treeNum: { color: colors.text, fontFamily: fonts.display, fontSize: 24 },
  divHead: { flexDirection: 'row', alignItems: 'center' },
  divRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 8 },
  legendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  sw: { width: 14, height: 14, borderRadius: 3 },
});
