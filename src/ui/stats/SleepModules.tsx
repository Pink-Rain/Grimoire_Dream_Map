/** Les modules de l'onglet Statistiques › Sommeil (maquette « Sommeil », versions choisies par la personne). */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { MOOD_COLORS, MOOD_LEVEL_IMAGES } from '../../stats/dreamStats';
import { MONTHS_LONG, WEEKDAYS_SHORT, ymd, eachDay, type DateRange, type PeriodKind } from '../../stats/periods';
import {
  afterNap,
  avg,
  bedClock,
  buckets,
  clock,
  clockRings,
  DURATION_BINS,
  ENERGY_COLORS,
  ENERGY_LABELS,
  factorEffects,
  factorRanking,
  HARVEY_METRICS,
  hm,
  inBucket,
  levelCounts,
  median,
  monthlyMean,
  napStats,
  onsetHistogram,
  placeLines,
  quadrants,
  QUALITY_COLORS,
  QUALITY_LABELS,
  qualityEnergyMatrix,
  regularity,
  sleepDays,
  sleepMean,
  sleepTotals,
  sleepTrend,
  durationHills,
  wakeEmotionRadar,
  wakeFaces,
  weekdayCycle,
  weeklyWakeMood,
  type GroupKey,
  type NightColor,
  type OnsetMeasure,
  type SleepDay,
  type SleepMetric,
  type SSleep,
} from '../../stats/sleepStats';
import { faceLabel } from '../../stats/dreamStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { colors, fonts, MOOD_GRID } from '../theme';
import { Columns, EMPTY_CELL, HBar, MeanView, MoodCurve, Radar, ThermCalendar, YearPixels, YearsMandala } from './charts';
import { Card, COVER_TILE, CrossPicker, Empty, fmt1, Hint, Legend, ModuleHead, Phrase, Pills, plural, SmallCaps, useChrome } from './kit';

export interface SleepCtxT {
  kind: PeriodKind;
  range: DateRange;
  prev: DateRange | null;
  prevName: string;
  today: string;
  first: string;
  /** Toutes les nuits (hors siestes), toutes périodes. */
  allNights: SSleep[];
  nights: SSleep[];
  naps: SSleep[];
  prevNights: SSleep[];
  phone: boolean;
  /** Ouvre la liste des sommeils concernés. */
  open: (title: string, ids: string[]) => void;
}
export const SleepCtx = createContext<SleepCtxT | null>(null);
const useSleep = () => useContext(SleepCtx)!;

type W = { w: number };
const GOLD = '#e8c48f';
const nightsTitle = (label: string, n: number) => `${label} · ${plural(n, 'nuit', 'nuits')}`;
const sid = (ss: SSleep[]) => ss.map((s) => s.id);
const moodLabel = (v: number) => MOOD_GRID[Math.max(0, Math.min(5, Math.round(v)))]?.label ?? '';

/** Ce qui est rangé dans un autre module : affiché grisé avec le nom du module. */
const elsewhere = (label: string, module: string) => ({ value: `go-${label}`, label: `${label} → voir « ${module} »`, disabled: true });

function GoldNote(props: { children: ReactNode }) {
  if (!props.children) return null;
  return (
    <Txt size={15} style={{ color: GOLD }} testID="sleep-help">
      {props.children}
    </Txt>
  );
}

// =============================================================================================
// Chiffres clés
// =============================================================================================

export function SleepKpis() {
  const s = useSleep();
  const t = sleepTotals(s.nights, s.naps);
  const p = s.prev ? sleepTotals(s.prevNights, []) : null;
  const cmp = (a: number | null, b: number | null | undefined, f: (v: number) => string, goodUp: boolean) => {
    if (a === null || b === null || b === undefined) return { text: s.kind === 'all' ? `${t.nights} nuits notées` : '', color: colors.faint };
    const d = a - b;
    if (Math.abs(d) < 0.05) return { text: `= vs ${s.prevName}`, color: colors.faint };
    const better = goodUp ? d > 0 : d < 0;
    return { text: `${d > 0 ? '▲' : '▼'} ${f(Math.abs(d))} vs ${s.prevName}`, color: better ? '#7fc7a8' : '#e39aa8' };
  };
  const ql = t.avgQuality !== null ? Math.round(t.avgQuality) : null;
  const el = t.avgEnergy !== null ? Math.round(t.avgEnergy) : null;
  const tiles: { title: string; value: string; image?: string; sub: { text: string; color: string } }[] = [
    { title: 'DURÉE MOYENNE', value: t.avgSleep !== null ? hm(t.avgSleep) : '—', image: 'sommeil', sub: cmp(t.avgSleep, p?.avgSleep, (v) => `${Math.round(v)} min`, true) },
    { title: 'QUALITÉ', value: ql !== null ? QUALITY_LABELS[ql - 1] : '—', image: ql !== null ? `qualite-${ql}` : undefined, sub: cmp(t.avgQuality, p?.avgQuality, fmt1, true) },
    { title: 'ÉNERGIE AU RÉVEIL', value: el !== null ? ENERGY_LABELS[el - 1] : '—', image: el !== null ? `energie-${el}` : undefined, sub: cmp(t.avgEnergy, p?.avgEnergy, fmt1, true) },
    { title: 'COUCHER MOYEN', value: t.avgBed !== null ? clock(t.avgBed) : '—', image: 'coucher', sub: { text: t.sdBed !== null ? `régularité ± ${Math.round(t.sdBed)} min` : '', color: colors.faint } },
    { title: 'RÉVEILS PAR NUIT', value: t.avgWakes !== null ? fmt1(t.avgWakes) : '—', image: 'reveil', sub: cmp(t.avgWakes, p?.avgWakes, fmt1, false) },
    { title: 'SIESTES', value: String(t.naps), image: 'sieste', sub: { text: plural(t.nights, 'nuit notée', 'nuits notées'), color: colors.faint } },
  ];
  // Couverture du livre : deux tuiles par ligne, centrées.
  const cover = useChrome().book;
  const small = cover && s.phone;
  return (
    <View style={[styles.kpis, cover && { justifyContent: 'center' }]} testID="sleep-kpis">
      {tiles.map((k) => (
        <View key={k.title} style={cover ? [COVER_TILE, small && { paddingVertical: 10, paddingHorizontal: 8 }] : [styles.kpi, { minWidth: s.phone ? 150 : 170 }]}>
          <SmallCaps>{k.title}</SmallCaps>
          <View style={[styles.row, cover && { justifyContent: 'center' }]}>
            {!!k.image && <AppIcon name={k.image as AppIconName} size={small ? 24 : 32} />}
            <Text style={[styles.mid, small && { fontSize: 21 }]}>{k.value}</Text>
          </View>
          {!!k.sub.text && (
            <Txt size={small ? 13 : 14} style={[{ color: k.sub.color }, cover && { textAlign: 'center' }]}>
              {k.sub.text}
            </Txt>
          )}
        </View>
      ))}
    </View>
  );
}

// =============================================================================================
// Tes nuits (horloge des nuits)
// =============================================================================================

const COLOR_OPTS: { value: NightColor; label: string }[] = [
  { value: 'sommeil', label: 'sommeil' },
  { value: 'qualite', label: 'qualité' },
  { value: 'energie', label: 'énergie' },
  { value: 'humeur', label: 'humeur' },
];

function classColor(c: NightColor, v: number | null): string {
  if (c === 'sommeil') return '#ab9ae8';
  if (v === null) return '#6f6890';
  if (c === 'qualite') return QUALITY_COLORS[Math.max(0, Math.min(4, Math.round(v) - 1))];
  if (c === 'energie') return ENERGY_COLORS[Math.max(0, Math.min(4, Math.round(v) - 1))];
  return MOOD_COLORS[Math.max(0, Math.min(5, Math.round(v)))];
}

export function NightsModule({ w }: W) {
  const s = useSleep();
  const centered = !!useChrome().centered;
  const [color, setColor] = useState<NightColor>('sommeil');
  const [hl, setHl] = useState('none');
  const factors = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of s.allNights) for (const f of n.factors) m.set(f, (m.get(f) ?? 0) + 1);
    return [...m.keys()].sort((a, b) => m.get(b)! - m.get(a)!);
  }, [s.allNights]);
  const rings = clockRings(s.nights, s.kind, s.range, s.today, color, hl);
  const unit = s.kind === '30' || hl !== 'none' ? 'nuit' : s.kind === 'all' ? 'mois' : 'semaine';
  const S = Math.max(240, Math.min(w - (w >= 760 ? 280 : 0), 520));
  const half = S / 2;
  const r0 = S * 0.09;
  const rMax = half - 40;
  const step = (rMax - r0) / Math.max(1, rings.length);
  const sw = Math.max(1.2, step * 0.72);
  const pt = (r: number, m: number) => {
    const a = ((((m % 1440) + 1440) % 1440) / 1440) * 2 * Math.PI;
    return `${(r * Math.sin(a)).toFixed(1)},${(-r * Math.cos(a)).toFixed(1)}`;
  };
  const arc = (r: number, m0: number, m1: number) => (m1 <= m0 ? '' : `M${pt(r, m0)}A${r.toFixed(1)},${r.toFixed(1)} 0 ${m1 - m0 > 720 ? 1 : 0} 1 ${pt(r, m1)}`);
  let bed = '';
  let faded = '';
  const sleepPaths = new Map<string, string>();
  rings.forEach((g, i) => {
    const r = r0 + (i + 0.5) * step;
    if (!g.on) {
      faded += arc(r, g.bed, g.up);
      return;
    }
    bed += arc(r, g.bed, g.up);
    const c = classColor(color, g.value);
    sleepPaths.set(c, (sleepPaths.get(c) ?? '') + arc(r, g.asleep, g.wake));
  });
  let ticks = '';
  for (let h = 0; h < 24; h++) {
    const a = (h / 24) * 2 * Math.PI;
    const r1 = h % 6 ? half - 16 : half - 22;
    ticks += `M${(r1 * Math.sin(a)).toFixed(1)},${(-r1 * Math.cos(a)).toFixed(1)}L${((half - 10) * Math.sin(a)).toFixed(1)},${(-(half - 10) * Math.cos(a)).toFixed(1)}`;
  }
  const hlLabel = hl === 'Hôtel / voyage' ? 'à l’hôtel ou en voyage' : `avec « ${hl} »`;
  const nOn = rings.filter((g) => g.on).length;
  const help = [
    color !== 'sommeil' && `La couleur du sommeil montre ${color === 'qualite' ? 'la qualité de la nuit' : color === 'energie' ? 'l’énergie au réveil' : 'l’humeur au réveil'}${unit === 'nuit' ? '' : ` (moyenne de chaque ${unit})`}.`,
    hl !== 'none' && (s.kind === '30' ? `Les nuits ${hlLabel} restent nettes, les autres sont grisées.` : `Seules les nuits ${hlLabel} sont dessinées, une par anneau (${plural(nOn, 'nuit', 'nuits')}).`),
  ]
    .filter(Boolean)
    .join(' ');
  const legend =
    color === 'qualite'
      ? QUALITY_LABELS.map((l, i) => ({ color: QUALITY_COLORS[i], label: `qualité ${l.toLowerCase()}` }))
      : color === 'energie'
        ? ENERGY_LABELS.map((l, i) => ({ color: ENERGY_COLORS[i], label: l }))
        : color === 'humeur'
          ? MOOD_GRID.map((g) => ({ color: MOOD_COLORS[g.level], label: g.label }))
          : [
              { color: '#4a4278', label: 'au lit, éveillé·e' },
              { color: '#ab9ae8', label: 'endormi·e' },
            ];
  const t = sleepTotals(s.nights, []);
  const avgUp = avg(s.nights.filter((n) => n.up !== null && n.bed !== null).map((n) => bedClock(n.bed!) + (n.up! - n.bed!)));
  const side = w >= 760;
  return (
    <Card testID="mod-nights">
      <ModuleHead
        big
        title="Tes nuits"
        form="horloge des nuits"
        ctl={
          <>
            <Pills label="Colorer par" value={color} options={COLOR_OPTS} onChange={setColor} testID="nights-color" />
            <Pills label="Surligner les nuits avec" value={hl} options={[{ value: 'none', label: 'rien' }, ...factors.map((f) => ({ value: f, label: f })), { value: 'Hôtel / voyage', label: 'Hôtel / voyage' }]} onChange={setHl} testID="nights-hl" strong />
          </>
        }
      />
      <GoldNote>{help}</GoldNote>
      <Legend items={legend} />
      {!rings.length ? (
        <Empty>{hl !== 'none' ? `Aucune nuit ${hlLabel} sur cette période.` : 'Aucune nuit notée sur cette période.'}</Empty>
      ) : (
        <View style={{ flexDirection: side ? 'row' : 'column', alignItems: 'center', gap: 24, justifyContent: 'center' }}>
          <Pressable onPress={() => s.open(nightsTitle('Nuits affichées', nOn), rings.filter((g) => g.on).flatMap((g) => g.ids))} accessibilityLabel="Horloge des nuits" testID="nights-clock">
            <Svg width={S} height={S} viewBox={`${-half} ${-half} ${S} ${S}`}>
              <Circle cx={0} cy={0} r={half - 10} fill="none" stroke={colors.borderSoft} />
              <Path d={ticks} stroke={colors.border} strokeWidth={1.5} />
              {!!faded && <Path d={faded} fill="none" stroke="#2a2549" strokeWidth={sw} strokeLinecap="round" />}
              {!!bed && <Path d={bed} fill="none" stroke="#4a4278" strokeWidth={sw} strokeLinecap="round" />}
              {[...sleepPaths].map(([c, d]) => (
                <Path key={c} d={d} fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" />
              ))}
              {[
                ['0 h', 0, -half + 32],
                ['6 h', half - 30, 4],
                ['12 h', 0, half - 24],
                ['18 h', -half + 30, 4],
              ].map(([l, x, y]) => (
                <SvgText key={l as string} x={x as number} y={y as number} fontSize={13} fill={colors.muted} textAnchor="middle" fontFamily={fonts.body}>
                  {l as string}
                </SvgText>
              ))}
            </Svg>
          </Pressable>
          <Txt muted size={15} style={{ maxWidth: side ? 240 : undefined, textAlign: centered ? 'center' : undefined }}>
            Minuit en haut, midi en bas : une horloge de 24 h. Un anneau par {unit}, du centre (le plus ancien) au bord (le plus récent). Partie sombre : au lit sans dormir ; partie claire : endormi·e.
          </Txt>
        </View>
      )}
      <Phrase>{t.avgBed !== null && avgUp !== null ? `Tu te couches en moyenne à ${clock(t.avgBed)} et tu te lèves vers ${clock(avgUp)}.` : ''}</Phrase>
      <Hint>Touche l’horloge pour voir la liste des nuits.</Hint>
    </Card>
  );
}

// =============================================================================================
// Durée de sommeil
// =============================================================================================

const DUR_HEADS = ['5 h', '6 h', '7 h', '8 h', '9 h', '10 h'].map((label) => ({ label }));

function CyclePlot(props: { w: number; data: { values: number[]; mean: number | null; ids: string[] }[]; lo: number; hi: number; band?: [number, number]; onDay: (i: number) => void; colors?: string[] }) {
  const H = 210;
  const pw = props.w / 7;
  const Y = (v: number) => H - 10 - ((Math.max(props.lo, Math.min(props.hi, v)) - props.lo) / (props.hi - props.lo)) * (H - 30);
  return (
    <View>
      <Svg width={props.w} height={H}>
        {props.data.map((d, wd) => {
          const x0 = wd * pw + 6;
          const x1 = (wd + 1) * pw - 6;
          const k = Math.max(1, d.values.length - 1);
          const pts = d.values.map((v, i) => `${(x0 + (i / k) * (x1 - x0)).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
          return (
            <G key={wd}>
              <Rect x={x0} y={8} width={x1 - x0} height={H - 16} fill="none" stroke={colors.borderSoft} />
              {props.band && <Rect x={x0} y={Y(props.band[1])} width={x1 - x0} height={Y(props.band[0]) - Y(props.band[1])} fill="rgba(127,199,168,0.10)" />}
              {d.values.length > 1 && <Polyline points={pts} fill="none" stroke={props.colors?.[wd] ?? '#ab9ae8'} strokeWidth={2} />}
              {d.mean !== null && <Line x1={x0} x2={x1} y1={Y(d.mean)} y2={Y(d.mean)} stroke={colors.text} strokeWidth={3} />}
            </G>
          );
        })}
      </Svg>
      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS_SHORT.map((l, i) => (
          <Pressable key={l} onPress={() => props.onDay(i)} style={{ flex: 1, alignItems: 'center' }}>
            <Txt muted size={13}>
              {l}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function DurationModule({ w }: W) {
  const s = useSleep();
  const [cross, setCross] = useState('none');
  const withSleep = s.nights.filter((n) => n.sleep !== null);
  const mean = avg(withSleep.map((n) => n.sleep!));
  let body: ReactNode;
  let form = '';
  if (cross === 'jour') {
    form = 'cycle par jour de la semaine';
    const data = weekdayCycle(s.nights, (n) => n.sleep, s.kind);
    body = <CyclePlot w={w} data={data} lo={300} hi={660} band={[420, 540]} colors={['#ab9ae8', '#ab9ae8', '#ab9ae8', '#ab9ae8', '#e8a96c', '#e8a96c', '#ab9ae8']} onDay={(i) => s.open(nightsTitle(`${WEEKDAYS_SHORT[i]} soir`, data[i].ids.length), data[i].ids)} />;
  } else if (cross !== 'none') {
    form = cross === 'energie' ? 'durée moyenne selon l’énergie au réveil' : 'durée moyenne selon l’émotion au réveil';
    const rows = sleepMean(s.nights, 'duree', cross as GroupKey);
    body = rows.length ? <MeanView rows={rows} min={5} max={10} heads={DUR_HEADS} color={() => '#8f7cd6'} label={(v) => hm(v * 60)} unit={['nuit', 'nuits']} onRow={(r) => s.open(nightsTitle(r.cat.label, r.n), r.ids)} testID="duration-mean" /> : <Empty>Pas assez de nuits avec ces deux informations.</Empty>;
  } else if (!withSleep.length) body = <Empty>Aucune durée de sommeil sur cette période.</Empty>;
  else if (s.kind === '30') {
    form = 'barres + moyenne';
    const H = 200;
    const hp = (m: number) => (Math.min(660, m) / 660) * H;
    const days = eachDay(s.range);
    body = (
      <View>
        <View style={{ height: H, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: hp(420), height: hp(540) - hp(420), backgroundColor: 'rgba(127,199,168,0.10)' }} />
          <View style={{ position: 'absolute', inset: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 3 } as object}>
            {days.map((d) => {
              const ns = withSleep.filter((n) => n.date === d);
              const v = ns.length ? ns[ns.length - 1].sleep! : 0;
              return (
                <Pressable key={d} disabled={!ns.length} onPress={() => s.open(`${ymd(d).d} ${MONTHS_LONG[ymd(d).m]}`, sid(ns))} style={{ flex: 1, height: hp(v), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: v < 420 ? '#c4708a' : v > 540 ? '#4fa3b5' : '#7b5fcb' }} />
              );
            })}
          </View>
          {mean !== null && <View style={{ position: 'absolute', left: 0, right: 0, bottom: hp(mean), borderTopWidth: 2, borderStyle: 'dashed', borderTopColor: GOLD }} />}
          {mean !== null && (
            <Txt size={13} style={{ position: 'absolute', right: 4, bottom: hp(mean) + 4, color: GOLD, backgroundColor: colors.paper, paddingHorizontal: 4 }}>
              moyenne {hm(mean)}
            </Txt>
          )}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt faint size={12}>1 {MONTHS_LONG[ymd(s.range.start).m].slice(0, 4)}.</Txt>
          <Txt faint size={12}>15</Txt>
          <Txt faint size={12}>{ymd(s.range.end).d}</Txt>
        </View>
      </View>
    );
  } else if (s.kind !== 'all') {
    form = 'courbe + tendance';
    const H = 220;
    const t0 = Date.parse(s.range.start);
    const t1 = Date.parse(s.range.end < s.today ? s.range.end : s.today);
    const X = (d: string) => 30 + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (w - 40);
    const Y = (m: number) => H - 10 - ((Math.min(660, Math.max(240, m)) - 240) / 420) * (H - 20);
    const trend = sleepTrend(s.nights, s.range, s.today);
    body = (
      <Pressable onPress={() => s.open(nightsTitle('Nuits de la période', withSleep.length), sid(withSleep))}>
        <Svg width={w} height={H}>
          <Rect x={30} y={Y(540)} width={w - 40} height={Y(420) - Y(540)} fill="rgba(127,199,168,0.10)" />
          <SvgText x={2} y={Y(420) + 4} fontSize={12} fill={colors.faint} fontFamily={fonts.body}>
            7 h
          </SvgText>
          <SvgText x={2} y={Y(540) + 4} fontSize={12} fill={colors.faint} fontFamily={fonts.body}>
            9 h
          </SvgText>
          <Path d={withSleep.map((n) => `M${(X(n.date) - 2).toFixed(1)},${Y(n.sleep!).toFixed(1)}a2,2 0 1,0 4,0a2,2 0 1,0 -4,0`).join('')} fill="#8f7cd6" fillOpacity={0.45} />
          {trend.length > 1 && <Polyline points={trend.map((p) => `${X(p.date).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ')} fill="none" stroke="#e8a96c" strokeWidth={3} strokeLinejoin="round" />}
        </Svg>
      </Pressable>
    );
  } else {
    form = 'collines par année';
    const hills = durationHills(s.nights);
    const H = 70 + hills.length * 60;
    const xs = (m: number) => ((m - 240) / 480) * w;
    const maxD = Math.max(1e-6, ...hills.flatMap((h) => h.density));
    body = (
      <View>
        <Svg width={w} height={H}>
          <Rect x={xs(420)} y={0} width={xs(540) - xs(420)} height={H} fill="rgba(127,199,168,0.08)" />
          {hills.map((h, i) => {
            const base = 70 + i * 60;
            const d = `M0,${base}L${h.density.map((v, k) => `${xs(240 + k * 10).toFixed(1)},${(base - (v / maxD) * 80).toFixed(1)}`).join('L')}L${w},${base}Z`;
            return <Path key={h.year} d={d} fill={['#5b4a9e', '#7461bd', '#ab9ae8', '#cbbdfa'][i % 4]} fillOpacity={0.85} stroke={colors.paper} />;
          })}
          {hills.map((h, i) => (
            <SvgText key={`t${h.year}`} x={4} y={70 + i * 60 - 22} fontSize={13} fill={colors.text} fontFamily={fonts.body}>
              {`${h.year} · ${hm(h.median)}`}
            </SvgText>
          ))}
        </Svg>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {['4 h', '6 h', '8 h', '10 h', '12 h'].map((l) => (
            <Txt key={l} faint size={12}>
              {l}
            </Txt>
          ))}
        </View>
      </View>
    );
  }
  const inBand = withSleep.filter((n) => n.sleep! >= 420 && n.sleep! <= 540).length;
  const phrase =
    cross === 'jour'
      ? (() => {
          const d = weekdayCycle(s.nights, (n) => n.sleep, s.kind);
          const best = d.reduce((a, x, i) => (x.mean !== null && (a < 0 || x.mean > d[a].mean!) ? i : a), -1);
          return best >= 0 ? `Tes nuits du ${WEEKDAYS_SHORT[best]} soir sont les plus longues (${hm(d[best].mean!)}).` : '';
        })()
      : cross !== 'none'
        ? ''
        : mean !== null
          ? `Tu dors ${hm(mean)} en moyenne ; ${Math.round((inBand / withSleep.length) * 100)} % de tes nuits sont entre 7 et 9 h.`
          : '';
  return (
    <Card testID="mod-duration">
      <ModuleHead
        title="Durée de sommeil" form={form}
        ctl={
          <CrossPicker
            value={cross}
            onChange={setCross}
            testID="duration-cross"
            options={[
              { value: 'jour', label: 'jour de la semaine' },
              { value: 'energie', label: 'énergie' },
              { value: 'emotions', label: 'émotions au réveil' },
              elsewhere('qualité', 'Qualité et énergie'),
              elsewhere('humeur', 'Humeur au réveil'),
              elsewhere('lieu', 'Où tu dors'),
              elsewhere('facteurs', 'Facteurs de la veille'),
              elsewhere('sieste', 'Siestes'),
            ]}
          />
        }
      />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Qualité et énergie
// =============================================================================================

const Q_HEADS = [1, 2, 3, 4, 5].map((l) => ({ image: `qualite-${l}`, label: QUALITY_LABELS[l - 1] }));

export function QualityModule({ w }: W) {
  const s = useSleep();
  const [cross, setCross] = useState('none');
  const [view, setView] = useState<'qualite' | 'energie'>('qualite');
  const [mxBy, setMxBy] = useState<'count' | 'mood'>('count');
  const days = useMemo(() => sleepDays(s.nights), [s.nights]);
  const colorOf = (d: SleepDay | undefined) => {
    const v = view === 'qualite' ? d?.quality : d?.energy;
    return v === null || v === undefined ? EMPTY_CELL : (view === 'qualite' ? QUALITY_COLORS : ENERGY_COLORS)[v - 1];
  };
  const openDay = (d: SleepDay) => s.open(`${ymd(d.date).d} ${MONTHS_LONG[ymd(d.date).m]}`, d.ids);
  const qAvg = avg(s.nights.filter((n) => n.quality !== null).map((n) => n.quality!));
  const eAvg = avg(s.nights.filter((n) => n.energy !== null).map((n) => n.energy!));
  const toggle = <Pills value={view} options={[{ value: 'qualite', label: 'qualité' }, { value: 'energie', label: 'énergie' }]} onChange={setView} testID="quality-view" />;
  const legend = <Legend items={(view === 'qualite' ? QUALITY_LABELS : ENERGY_LABELS).map((l, i) => ({ color: (view === 'qualite' ? QUALITY_COLORS : ENERGY_COLORS)[i], label: l }))} />;
  let body: ReactNode;
  let form = '';
  let phrase = qAvg !== null && eAvg !== null ? `Qualité moyenne : ${QUALITY_LABELS[Math.round(qAvg) - 1].toLowerCase()} ; énergie au réveil : ${ENERGY_LABELS[Math.round(eAvg) - 1].toLowerCase()}.` : '';
  if (cross === 'energie') {
    form = 'matrice qualité × énergie';
    const m = qualityEnergyMatrix(s.nights);
    const max = Math.max(1, ...m.counts.flat());
    body = (
      <View style={{ gap: 6 }} testID="quality-matrix">
        <View style={{ alignSelf: 'flex-end' }}>
          <Pills label="Colorer par" value={mxBy} options={[{ value: 'count', label: 'nombre' }, { value: 'mood', label: 'humeur au réveil' }]} onChange={setMxBy} testID="qmatrix-color" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Txt faint size={12} style={{ width: 48, textAlign: 'center' }}>
            énergie
          </Txt>
          {[1, 2, 3, 4, 5].map((q) => (
            <View key={q} style={{ flex: 1, alignItems: 'center' }}>
              <AppIcon name={`qualite-${q}` as AppIconName} size={28} />
            </View>
          ))}
        </View>
        {m.counts.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 44, alignItems: 'center' }}>
              <AppIcon name={`energie-${5 - i}` as AppIconName} size={28} />
            </View>
            {row.map((c, j) => {
              const a = Math.min(0.95, c / max);
              const mood = m.mood[i][j];
              const sz = c ? 12 + Math.sqrt(c / max) * 26 : 0;
              return (
                <Pressable key={j} disabled={!c} onPress={() => s.open(nightsTitle(`Qualité ${QUALITY_LABELS[j].toLowerCase()} · ${ENERGY_LABELS[4 - i].toLowerCase()}`, c), m.ids[i][j])} style={{ flex: 1, height: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: mxBy === 'count' ? (c ? `rgba(212,143,82,${(0.12 + a * 0.83).toFixed(2)})` : 'rgba(212,143,82,0.05)') : 'rgba(255,255,255,0.03)' }}>
                  {mxBy === 'count' ? <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: a > 0.5 ? colors.accentText : colors.text }}>{c || ''}</Text> : !!c && <View style={{ width: sz, height: sz, borderRadius: sz / 2, backgroundColor: mood !== null ? MOOD_COLORS[Math.round(mood)] : '#6f6890' }} />}
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 48 }}>
          <Txt faint size={12}>← qualité très mauvaise</Txt>
          <Txt faint size={12}>excellente →</Txt>
        </View>
      </View>
    );
    phrase = 'Quand tu dors bien, regarde si tu te réveilles aussi en forme : les cases foncées sur la diagonale.';
  } else if (cross === 'duree') {
    form = 'quadrants durée × qualité';
    const q = quadrants(s.nights);
    const H = 300;
    const X = (h: number) => 40 + ((Math.min(11, Math.max(4, h)) - 4) / 7) * (w - 50);
    const Y = (v: number) => H - 30 - ((v - 1) / 4) * (H - 50);
    const tot = Math.max(1, q.points.length);
    const zoneColor = ['#7fc7a8', '#d2a64b', '#9aa6e0', '#e39aa8'];
    const zoneText = ['assez dormi et bien dormi', 'assez dormi mais mal', 'trop court mais bien', 'trop court et mal'];
    const paths = ['', '', '', ''];
    q.points.forEach((p, i) => {
      const jit = (((i * 37) % 11) / 11 - 0.5) * 0.6;
      paths[p.zone] += `M${(X(p.hours) - 3).toFixed(1)},${Y(p.quality + jit).toFixed(1)}a3,3 0 1,0 6,0a3,3 0 1,0 -6,0`;
    });
    body = q.points.length ? (
      <View style={{ gap: 6 }} testID="quality-quadrants">
        <Svg width={w} height={H}>
          <Rect x={X(7)} y={10} width={w - 10 - X(7)} height={Y(3) - 10} fill="rgba(127,199,168,0.10)" />
          <Rect x={40} y={Y(3)} width={X(7) - 40} height={H - 30 - Y(3)} fill="rgba(196,112,138,0.10)" />
          <Line x1={X(7)} x2={X(7)} y1={10} y2={H - 30} stroke={colors.muted} strokeDasharray="4 4" />
          <Line x1={40} x2={w - 10} y1={Y(3)} y2={Y(3)} stroke={colors.muted} strokeDasharray="4 4" />
          {paths.map((d, z) => (d ? <Path key={z} d={d} fill={zoneColor[z]} fillOpacity={0.8} /> : null))}
          <SvgText x={(w + 40) / 2} y={H - 8} fontSize={13} fill={colors.faint} textAnchor="middle" fontFamily={fonts.body}>
            durée de sommeil → (ligne : 7 h)
          </SvgText>
        </Svg>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {q.zones.map((z, i) => (
            <Pressable key={i} disabled={!z.n} onPress={() => s.open(nightsTitle(zoneText[i], z.n), z.ids)} style={({ hovered }: PressState) => [styles.zone, hovered && { backgroundColor: colors.surfaceHover }]}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: zoneColor[i] }} />
              <Txt size={14} style={{ color: zoneColor[i] }}>
                {Math.round((z.n / tot) * 100)} % {zoneText[i]}
              </Txt>
            </Pressable>
          ))}
        </View>
      </View>
    ) : (
      <Empty>Pas assez de nuits avec la durée et la qualité.</Empty>
    );
    phrase = q.points.length ? `${Math.round((q.zones[0].n / tot) * 100)} % de tes nuits sont à la fois assez longues et de bonne qualité.` : '';
  } else if (cross !== 'none') {
    form = cross === 'jour' ? 'qualité moyenne par soir de la semaine' : 'qualité moyenne selon l’émotion au réveil';
    const rows = sleepMean(s.nights, 'qualite', cross as GroupKey);
    body = rows.length ? <MeanView rows={rows} min={1} max={5} heads={Q_HEADS} color={(v) => QUALITY_COLORS[Math.max(0, Math.round(v) - 1)]} label={(v) => `${QUALITY_LABELS[Math.max(0, Math.round(v) - 1)]} · ${fmt1(v)}`} unit={['nuit', 'nuits']} onRow={(r) => s.open(nightsTitle(r.cat.label, r.n), r.ids)} testID="quality-mean" /> : <Empty>Pas assez de nuits avec ces deux informations.</Empty>;
    phrase = rows.length > 1 ? (() => { const hi = rows.reduce((a, r) => (r.avg > a.avg ? r : a)); const lo = rows.reduce((a, r) => (r.avg < a.avg ? r : a)); return `${hi.cat.label} : tu dors le mieux ; ${lo.cat.label} : le moins bien.`; })() : '';
  } else if (qAvg === null && eAvg === null) body = <Empty>Ni qualité ni énergie notées sur cette période.</Empty>;
  else if (s.kind === '30') {
    form = 'barres avec icônes';
    const ql = levelCounts(s.nights, (n) => n.quality, [1, 2, 3, 4, 5]);
    const el = levelCounts(s.nights, (n) => n.energy, [1, 2, 3, 4, 5]);
    const max = Math.max(1, ...ql.map((x) => x.n), ...el.map((x) => x.n));
    const side = w >= 520;
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 20 }}>
        {[
          ['QUALITÉ DU SOMMEIL', ql, QUALITY_COLORS, QUALITY_LABELS, 'qualite'] as const,
          ['ÉNERGIE AU RÉVEIL', el, ENERGY_COLORS, ENERGY_LABELS, 'energie'] as const,
        ].map(([title, lv, cols, labels, icon]) => (
          <View key={title} style={{ flex: 1, gap: 6 }}>
            <SmallCaps>{title}</SmallCaps>
            <Columns height={120} max={max} iconSize={28} items={lv.map((x) => ({ key: String(x.level), value: x.n, color: cols[x.level - 1], image: `${icon}-${x.level}`, onPress: x.n ? () => s.open(nightsTitle(labels[x.level - 1], x.n), x.ids) : undefined }))} />
          </View>
        ))}
      </View>
    );
  } else if (s.kind === '6m') {
    form = 'calendrier thermique';
    body = (
      <View style={{ gap: 8 }}>
        {toggle}
        <ThermCalendar<SleepDay> range={s.range} today={s.today} days={days} colorOf={colorOf} w={w} onDay={openDay} unit="nuit(s)" testID="quality-therm" />
        {legend}
      </View>
    );
  } else if (s.kind === '1a') {
    form = 'année en pixels';
    body = (
      <View style={{ gap: 8 }}>
        {toggle}
        <YearPixels<SleepDay> year={ymd(s.range.start).y} today={s.today} days={days} colorOf={colorOf} w={w} onDay={openDay} />
        {legend}
      </View>
    );
  } else {
    form = 'deux courbes';
    const qm = monthlyMean(s.nights, s.range, s.today, (n) => n.quality);
    const em = monthlyMean(s.nights, s.range, s.today, (n) => n.energy);
    const H = 220;
    const W2 = w - 80;
    const X = (i: number) => 20 + (qm.length <= 1 ? 0 : (i / (qm.length - 1)) * (W2 - 30));
    const Y = (v: number) => H - 14 - ((v - 1) / 4) * (H - 30);
    const line = (a: { value: number | null }[]) => a.map((p, i) => (p.value === null ? null : `${X(i).toFixed(1)},${Y(p.value).toFixed(1)}`)).filter(Boolean).join(' ');
    const lastQ = [...qm].reverse().find((p) => p.value !== null)?.value ?? null;
    const lastE = [...em].reverse().find((p) => p.value !== null)?.value ?? null;
    let qy = lastQ !== null ? Y(lastQ) + 5 : 0;
    let ey = lastE !== null ? Y(lastE) + 5 : 0;
    if (Math.abs(qy - ey) < 16) ey = qy + 16;
    body = (
      <View>
        <Svg width={w} height={H}>
          {[1, 2, 3, 4, 5].map((v) => (
            <Line key={v} x1={20} x2={W2} y1={Y(v)} y2={Y(v)} stroke={colors.borderSoft} />
          ))}
          <Polyline points={line(qm)} fill="none" stroke="#ab9ae8" strokeWidth={3} />
          <Polyline points={line(em)} fill="none" stroke="#e8a96c" strokeWidth={3} />
          {lastQ !== null && (
            <SvgText x={W2 + 6} y={qy} fontSize={15} fill="#ab9ae8" fontFamily={fonts.body}>
              qualité
            </SvgText>
          )}
          {lastE !== null && (
            <SvgText x={W2 + 6} y={ey} fontSize={15} fill="#e8a96c" fontFamily={fonts.body}>
              énergie
            </SvgText>
          )}
        </Svg>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingRight: 80 }}>
          {[...new Set(qm.map((p) => p.label).filter((l) => /^\d{4}$/.test(l)))].map((l) => (
            <Txt key={l} faint size={12}>
              {l}
            </Txt>
          ))}
        </View>
      </View>
    );
  }
  return (
    <Card testID="mod-quality">
      <ModuleHead
        title="Qualité et énergie" form={form}
        ctl={
          <CrossPicker
            value={cross}
            onChange={setCross}
            testID="quality-cross"
            options={[
              { value: 'energie', label: 'énergie' },
              { value: 'duree', label: 'durée de sommeil' },
              { value: 'jour', label: 'jour de la semaine' },
              { value: 'emotions', label: 'émotions au réveil' },
              elsewhere('humeur', 'Humeur au réveil'),
              elsewhere('lieu', 'Où tu dors'),
              elsewhere('facteurs', 'Facteurs de la veille'),
              elsewhere('sieste', 'Siestes'),
            ]}
          />
        }
      />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Humeur au réveil
// =============================================================================================

const MOOD_HEADS = MOOD_GRID.map((g) => ({ image: MOOD_LEVEL_IMAGES[g.level], label: g.label }));
const HUM_CROSS: { value: GroupKey; label: string }[] = [
  { value: 'qualite', label: 'qualité' },
  { value: 'energie', label: 'énergie' },
  { value: 'duree', label: 'durée de sommeil' },
  { value: 'lieu', label: 'lieu du sommeil' },
  { value: 'jour', label: 'jour de la semaine' },
  { value: 'emotions', label: 'émotions au réveil' },
];

export function WakeMoodModule({ w }: W) {
  const s = useSleep();
  const [cross, setCross] = useState('none');
  const withMood = s.nights.filter((n) => n.mood !== null);
  const days = useMemo(() => sleepDays(s.nights), [s.nights]);
  const colorOf = (d: SleepDay | undefined) => (d && d.mood !== null ? MOOD_COLORS[d.mood] : EMPTY_CELL);
  const openDay = (d: SleepDay) => s.open(`${ymd(d.date).d} ${MONTHS_LONG[ymd(d.date).m]}`, d.ids);
  const levels = levelCounts(s.nights, (n) => n.mood, [0, 1, 2, 3, 4, 5]);
  let body: ReactNode;
  let form = '';
  let phrase = '';
  const legend = <Legend items={MOOD_GRID.map((g) => ({ color: MOOD_COLORS[g.level], label: g.label }))} />;
  if (cross !== 'none') {
    form = 'moyenne par ligne';
    const rows = sleepMean(s.nights, 'humeur', cross as GroupKey);
    body = rows.length ? <MeanView rows={rows} max={5} heads={MOOD_HEADS} color={(v) => MOOD_COLORS[Math.round(v)]} label={(v) => `${moodLabel(v)} · ${fmt1(v)}`} unit={['nuit', 'nuits']} onRow={(r) => s.open(nightsTitle(r.cat.label, r.n), r.ids)} testID="wakemood-mean" /> : <Empty>Pas assez de nuits avec ces deux informations.</Empty>;
    if (rows.length > 1) {
      const hi = rows.reduce((a, r) => (r.avg > a.avg ? r : a));
      const lo = rows.reduce((a, r) => (r.avg < a.avg ? r : a));
      phrase = `${hi.cat.label} : ton humeur au réveil est au plus haut (${moodLabel(hi.avg)}) ; ${lo.cat.label} : au plus bas (${moodLabel(lo.avg)}).`;
    }
  } else if (!withMood.length) body = <Empty>Aucune humeur au réveil notée sur cette période.</Empty>;
  else if (s.kind === '30') {
    form = 'barres et visages';
    const faces = wakeFaces(s.nights, 4);
    const fMax = Math.max(1, ...faces.map((f) => f.n));
    const side = w >= 520;
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 20, alignItems: side ? 'flex-end' : 'stretch' }}>
        <View style={{ flex: side ? 3 : undefined }}>
          <Columns height={130} iconSize={34} items={levels.map((l) => ({ key: String(l.level), value: l.n, color: MOOD_COLORS[l.level], image: MOOD_LEVEL_IMAGES[l.level], label: MOOD_GRID[l.level].label, onPress: l.n ? () => s.open(nightsTitle(MOOD_GRID[l.level].label, l.n), l.ids) : undefined }))} />
        </View>
        <View style={{ flex: side ? 1.4 : undefined, gap: 6 }}>
          <SmallCaps>VISAGES CHOISIS</SmallCaps>
          {faces.map((f) => (
            <Pressable key={f.image} onPress={() => s.open(nightsTitle(faceLabel(f.image), f.n), f.ids)} style={({ hovered }: PressState) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8 }, hovered && { backgroundColor: colors.surfaceHover }]}>
              <AppIcon name={f.image as AppIconName} size={30} />
              <View style={{ flex: 1, gap: 3 }}>
                <Txt size={14}>{faceLabel(f.image)}</Txt>
                <View style={{ height: 5, borderRadius: 3, width: `${(f.n / fMax) * 100}%`, backgroundColor: colors.accent }} />
              </View>
              <Txt weight="semi" size={14}>
                {f.n}
              </Txt>
            </Pressable>
          ))}
        </View>
      </View>
    );
  } else if (s.kind === '6m') {
    form = 'calendrier d’humeur';
    body = (
      <View style={{ gap: 8 }}>
        <ThermCalendar<SleepDay> range={s.range} today={s.today} days={days} colorOf={colorOf} w={w} onDay={openDay} unit="nuit(s)" />
        {legend}
      </View>
    );
  } else if (s.kind === '1a') {
    form = 'année en pixels';
    body = (
      <View style={{ gap: 8 }}>
        <YearPixels<SleepDay> year={ymd(s.range.start).y} today={s.today} days={days} colorOf={colorOf} w={w} onDay={openDay} />
        {legend}
      </View>
    );
  } else {
    form = 'mandala des années';
    const y0 = ymd(s.range.start).y;
    const years = Array.from({ length: ymd(s.today).y - y0 + 1 }, (_, i) => y0 + i);
    const size = Math.min(400, w);
    body = (
      <View style={{ alignItems: 'center', gap: 10 }}>
        <YearsMandala rings={weeklyWakeMood(s.nights, years, s.range.start, s.today)} size={size} />
        <View style={{ alignSelf: 'stretch', gap: 6 }}>
          <SmallCaps>HUMEUR MOYENNE AU RÉVEIL, PAR MOIS</SmallCaps>
          <MoodCurve points={monthlyMean(s.nights, s.range, s.today, (n) => n.mood).map((p) => p.value)} labels={years.map(String)} w={w} h={180} />
        </View>
      </View>
    );
  }
  if (cross === 'none' && withMood.length) {
    const good = levels[4].n + levels[5].n;
    phrase = `${good} réveil${good > 1 ? 's' : ''} sur ${withMood.length} ${good > 1 ? 'sont' : 'est'} « Bien » ou « Excellente ».`;
  }
  return (
    <Card testID="mod-wakemood">
      <ModuleHead title="Humeur au réveil" form={form} ctl={<CrossPicker value={cross} onChange={setCross} testID="wakemood-cross" options={[...HUM_CROSS, elsewhere('facteurs', 'Facteurs de la veille'), elsewhere('sieste', 'Siestes')]} />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Émotions au réveil
// =============================================================================================

export function WakeEmotionsModule({ w }: W) {
  const s = useSleep();
  const prev = s.prev ? s.prevNights : s.allNights.filter((n) => n.date.slice(0, 4) === s.first.slice(0, 4));
  const axes = wakeEmotionRadar(s.nights, prev);
  const prevName = s.prev ? s.prevName : s.first.slice(0, 4);
  let body: ReactNode;
  if (!axes.length) body = <Empty>Aucune émotion au réveil notée sur cette période.</Empty>;
  else if (axes.length < 3) {
    const max = Math.max(...axes.map((a) => a.n));
    body = (
      <View style={{ gap: 6 }}>
        {axes.map((a) => (
          <HBar key={a.label} label={a.label} value={a.n} max={max} color="#7b5fcb" onPress={() => s.open(nightsTitle(a.label, a.n), a.ids)} />
        ))}
      </View>
    );
  } else
    body = (
      <View style={{ gap: 6 }}>
        <Radar axes={axes} w={w} onAxis={(i) => s.open(nightsTitle(axes[i].label, axes[i].n), axes[i].ids)} testID="wake-radar" />
        <Legend
          items={[
            { color: 'rgba(212,143,82,0.6)', label: `plein : cette période` },
            { color: colors.muted, label: `pointillé : ${prevName}`, ring: true },
          ]}
        />
      </View>
    );
  const top = [...axes].sort((a, b) => b.n - a.n)[0];
  return (
    <Card testID="mod-wakeemotions">
      <ModuleHead title="Émotions au réveil" form={axes.length >= 3 ? 'radars superposés (top 10)' : 'barres'} />
      {body}
      <Phrase>{top ? `« ${top.label} » est l’émotion la plus fréquente au réveil.` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Endormissement et réveils
// =============================================================================================

const ONSET_OPTS: { value: OnsetMeasure; label: string }[] = [
  { value: 'latence', label: 'endormissement' },
  { value: 'lever', label: 'temps pour se lever' },
  { value: 'reveils', label: 'réveils dans la nuit' },
];
const ONSET_TITLE: Record<OnsetMeasure, string> = { latence: 'TEMPS POUR S’ENDORMIR', lever: 'TEMPS ENTRE LE RÉVEIL ET LE LEVER', reveils: 'RÉVEILS DANS LA NUIT' };

export function OnsetModule(_: W) {
  const s = useSleep();
  const [m, setM] = useState<OnsetMeasure>('latence');
  const h = onsetHistogram(s.nights, m);
  const total = h.bins.reduce((a, b) => a + b.n, 0);
  const sum = m === 'reveils' ? (h.mean !== null ? `en moyenne ${fmt1(h.mean)} par nuit` : '') : h.median !== null ? `médiane : ${Math.round(h.median)} min` : '';
  const phrase = !total
    ? ''
    : m === 'latence'
      ? `Tu mets ${Math.round(h.median!)} min à t’endormir (médiane).`
      : m === 'lever'
        ? `Tu restes ${Math.round(h.median!)} min au lit après le réveil (médiane).`
        : `${Math.round((h.bins[0].n / total) * 100)} % de tes nuits sont sans réveil.`;
  return (
    <Card testID="mod-onset">
      <ModuleHead title="Endormissement et réveils" form="histogramme" ctl={<Pills value={m} options={ONSET_OPTS} onChange={setM} testID="onset-measure" />} />
      <SmallCaps>{ONSET_TITLE[m]}</SmallCaps>
      {total ? <Columns height={150} items={h.bins.map((b) => ({ key: b.label, value: b.n, color: b.color, label: b.label, onPress: b.n ? () => s.open(nightsTitle(b.label, b.n), b.ids) : undefined }))} /> : <Empty>Pas d’heures notées pour ça sur cette période.</Empty>}
      {!!sum && (
        <Txt muted size={15}>
          {sum}
        </Txt>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Régularité des horaires
// =============================================================================================

function Dumbbell(props: { a: number | null; b: number | null; lo: number; hi: number; colorA: string; colorB: string; lineColor?: string }) {
  const X = (v: number) => Math.max(0, Math.min(100, ((v - props.lo) / (props.hi - props.lo)) * 100));
  if (props.a === null || props.b === null) return <View style={{ height: 26 }} />;
  const l = Math.min(X(props.a), X(props.b));
  const r = Math.max(X(props.a), X(props.b));
  return (
    <View style={{ height: 26, justifyContent: 'center' }}>
      <View style={{ height: 1, backgroundColor: colors.surfaceHover }} />
      <View style={{ position: 'absolute', top: 11, height: 3, left: `${l}%`, width: `${r - l}%`, backgroundColor: props.lineColor ?? colors.border }} />
      <View style={[styles.dot, { left: `${X(props.a)}%`, backgroundColor: props.colorA }]} />
      <View style={[styles.dot, { left: `${X(props.b)}%`, backgroundColor: props.colorB }]} />
    </View>
  );
}

export function RegularityModule(_: W) {
  const s = useSleep();
  const r = regularity(s.nights);
  const lo = 21 * 60;
  const hi = 35 * 60;
  const ROWS = { coucher: ['Coucher', 'coucher'], milieu: ['Milieu de la nuit', 'sommeil'], lever: ['Lever', 'lever'] } as const;
  const has = r.rows.some((x) => x.week !== null && x.weekend !== null);
  const labW = s.phone ? 112 : 150;
  return (
    <Card testID="mod-regularity">
      <ModuleHead title="Régularité des horaires" form="haltères semaine / week-end" />
      {!has ? (
        <Empty>Il faut des nuits en semaine et le week-end pour comparer.</Empty>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: labW }} />
            <View style={{ flex: 1, height: 16 }}>
              {(s.phone ? [21, 1, 5, 9] : [21, 23, 1, 3, 5, 7, 9, 11]).map((h) => (
                <Txt key={h} faint size={11} style={{ position: 'absolute', left: `${(((h < 12 ? h + 24 : h) * 60 - lo) / (hi - lo)) * 100}%`, width: 40, marginLeft: -20, textAlign: 'center' }}>
                  {h} h
                </Txt>
              ))}
            </View>
            <View style={{ width: 70 }} />
          </View>
          {r.rows.map((row) => (
            <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: labW, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppIcon name={ROWS[row.key][1] as AppIconName} size={24} />
                <Txt size={15}>{ROWS[row.key][0]}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Dumbbell a={row.week} b={row.weekend} lo={lo} hi={hi} colorA="#8f7cd6" colorB="#e8a96c" />
              </View>
              <Txt weight="semi" size={15} style={{ width: 70 }}>
                {row.week !== null && row.weekend !== null ? `${row.weekend >= row.week ? '+' : '−'}${hm(Math.abs(row.weekend - row.week))}` : '—'}
              </Txt>
            </View>
          ))}
          <Legend
            items={[
              { color: '#8f7cd6', label: 'en semaine', round: true },
              { color: '#e8a96c', label: 'le week-end (vendredi et samedi soir)', round: true },
            ]}
          />
          {r.sdBed !== null && (
            <Txt muted size={15}>
              Régularité du coucher : ± {Math.round(r.sdBed)} min
            </Txt>
          )}
        </View>
      )}
      <Phrase>{r.extraSleep !== null ? `Le week-end, tu dors ${hm(Math.abs(r.extraSleep))} de ${r.extraSleep >= 0 ? 'plus' : 'moins'} et tu décales ta nuit : c’est le « décalage horaire social ».` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Où tu dors (multi-courbes)
// =============================================================================================

const PLACE_COLORS = ['#8f7cd6', '#e8a96c', '#4fa3b5', '#d2a64b', '#c4708a', '#7fc7a8'];

export function PlacesModule({ w }: W) {
  const s = useSleep();
  const [m, setM] = useState<'energie' | 'qualite' | 'duree'>('energie');
  const unit = s.kind === '30' ? 'week' : s.kind === 'all' ? 'quarter' : 'month';
  const bks = buckets(s.range, s.today, unit).filter((b) => !b.future);
  const lines = placeLines(s.nights, bks, m);
  const lo = m === 'duree' ? 5 : 1;
  const hi = m === 'duree' ? 10 : 5;
  const H = 240;
  const labW = 120;
  const W2 = Math.max(120, w - labW - 50);
  const X = (i: number) => 44 + (bks.length <= 1 ? W2 / 2 : (i / (bks.length - 1)) * W2);
  const Y = (v: number) => H - 14 - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - 30);
  const fmtV = (v: number) => (m === 'duree' ? hm(v * 60) : fmt1(v));
  const steps = m === 'duree' ? [5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5];
  const ends = lines
    .map((l, k) => {
      const i = l.points.map((p, j) => (p === null ? -1 : j)).filter((j) => j >= 0).pop();
      return i === undefined ? null : { y: Y(l.points[i]!), text: `${l.place} · ${fmtV(l.points[i]!)}`, color: PLACE_COLORS[k] };
    })
    .filter((x): x is { y: number; text: string; color: string } => !!x)
    .sort((a, b) => a.y - b.y);
  for (let q = 1; q < ends.length; q++) if (ends[q].y - ends[q - 1].y < 16) ends[q].y = ends[q - 1].y + 16;
  const nLab = s.phone ? 4 : 8;
  const ranked = [...lines].filter((l) => l.mean !== null).sort((a, b) => b.mean! - a.mean!);
  const what = m === 'duree' ? 'tu dors le plus longtemps' : m === 'qualite' ? 'tu dors le mieux' : 'tu te réveilles le plus en forme';
  return (
    <Card testID="mod-places">
      <ModuleHead title="Où tu dors" form="multi-courbes par lieu" ctl={<Pills value={m} options={[{ value: 'energie', label: 'énergie au réveil' }, { value: 'qualite', label: 'qualité' }, { value: 'duree', label: 'durée de sommeil' }]} onChange={setM} testID="places-metric" />} />
      {!lines.length ? (
        <Empty>Note le lieu de tes nuits pour voir cette courbe.</Empty>
      ) : (
        <View>
          <Svg width={w} height={H}>
            {steps.map((v) => (
              <Line key={v} x1={44} x2={44 + W2} y1={Y(v)} y2={Y(v)} stroke={colors.borderSoft} />
            ))}
            {steps.map((v) => (
              <SvgText key={`l${v}`} x={40} y={Y(v) + 4} fontSize={11} fill={colors.faint} textAnchor="end" fontFamily={fonts.body}>
                {m === 'duree' ? `${v} h` : String(v)}
              </SvgText>
            ))}
            {lines.map((l, k) => {
              let d = '';
              let pen = false;
              let dots = '';
              l.points.forEach((p, i) => {
                if (p === null) {
                  pen = false;
                  return;
                }
                d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p).toFixed(1)}`;
                dots += `M${(X(i) - 3).toFixed(1)},${Y(p).toFixed(1)}a3,3 0 1,0 6,0a3,3 0 1,0 -6,0`;
                pen = true;
              });
              return (
                <G key={l.place}>
                  <Path d={d} fill="none" stroke={PLACE_COLORS[k]} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
                  <Path d={dots} fill={PLACE_COLORS[k]} />
                </G>
              );
            })}
            {ends.map((e) => (
              <SvgText key={e.text} x={44 + W2 + 8} y={e.y + 4} fontSize={12} fill={e.color} fontFamily={fonts.body}>
                {e.text}
              </SvgText>
            ))}
          </Svg>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 44, paddingRight: labW }}>
            {bks.filter((_, i) => bks.length <= nLab || i % Math.ceil(bks.length / nLab) === 0).map((b) => (
              <Txt key={b.start} faint size={11}>
                {b.label}
              </Txt>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {lines.map((l, k) => (
              <Pressable key={l.place} onPress={() => s.open(nightsTitle(l.place, l.n), l.ids)} style={({ hovered }: PressState) => [styles.zone, hovered && { backgroundColor: colors.surfaceHover }]}>
                <View style={{ width: 12, height: 3, backgroundColor: PLACE_COLORS[k] }} />
                <Txt size={14}>{`${l.place} · ${plural(l.n, 'nuit', 'nuits')}`}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <Hint>Une courbe par lieu (au moins 3 nuits), nommée au bout. Les trous = pas de nuit à cet endroit ce {unit === 'week' ? 'semaine' : unit === 'month' ? 'mois' : 'trimestre'}-là.</Hint>
      <Phrase>{ranked.length > 1 ? `${ranked[0].place} : ${what} ; ${ranked[ranked.length - 1].place} : le moins.` : lines.length ? 'Sur cette période, tu as dormi presque toujours au même endroit : prends une période plus longue pour comparer les lieux.' : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Siestes
// =============================================================================================

const NEXT_ROWS: Record<string, { label: string; icon: string; lo: number; hi: number; fmt: (v: number) => string }> = {
  latence: { label: 'Temps pour s’endormir', icon: 'endormissement', lo: 0, hi: 45, fmt: (v) => `${Math.round(v)} min` },
  duree: { label: 'Durée de sommeil', icon: 'sommeil', lo: 5, hi: 10, fmt: (v) => hm(v * 60) },
  qualite: { label: 'Qualité', icon: 'qualite-4', lo: 1, hi: 5, fmt: fmt1 },
  energie: { label: 'Énergie au réveil', icon: 'energie-4', lo: 1, hi: 5, fmt: fmt1 },
  humeur: { label: 'Humeur au réveil', icon: 'humeur-amour', lo: 0, hi: 5, fmt: fmt1 },
};

export function NapsModule({ w }: W) {
  const s = useSleep();
  const [cross, setCross] = useState('none');
  const st = napStats(s.naps);
  const S = Math.min(260, w);
  const half = S / 2;
  const pt = (r: number, m: number) => {
    const a = (m / 1440) * 2 * Math.PI;
    return `${(r * Math.sin(a)).toFixed(1)},${(-r * Math.cos(a)).toFixed(1)}`;
  };
  const R = half * 0.7;
  const arcs = s.naps
    .filter((n) => n.bed !== null)
    .map((n) => {
      const a = n.bed! % 1440;
      const b = a + Math.max(8, n.sleep ?? n.inBed ?? 20);
      return `M${pt(R, a)}A${R.toFixed(1)},${R.toFixed(1)} 0 0 1 ${pt(R, b)}`;
    })
    .join('');
  let ticks = '';
  for (let h = 0; h < 24; h++) {
    const a = (h / 24) * 2 * Math.PI;
    const r1 = h % 6 ? half - 14 : half - 20;
    ticks += `M${(r1 * Math.sin(a)).toFixed(1)},${(-r1 * Math.cos(a)).toFixed(1)}L${((half - 8) * Math.sin(a)).toFixed(1)},${(-(half - 8) * Math.cos(a)).toFixed(1)}`;
  }
  const long = s.kind !== '30';
  const bks = long ? buckets(s.range, s.today, s.kind === 'all' ? 'quarter' : 'month').filter((b) => !b.future) : [];
  const side = w >= 560;
  let body: ReactNode;
  if (cross === 'suivante') {
    const rows = afterNap(s.nights, s.naps);
    body = !s.naps.length ? (
      <Empty>Aucune sieste sur cette période.</Empty>
    ) : (
      <View style={{ gap: 10 }} testID="naps-next">
        <SmallCaps>LA NUIT SUIVANTE</SmallCaps>
        {rows.map((r) => {
          const def = NEXT_ROWS[r.metric];
          const diff = r.after !== null && r.without !== null ? r.after - r.without : null;
          const goodUp = r.metric !== 'latence';
          const better = diff !== null && (goodUp ? diff > 0 : diff < 0);
          return (
            <Pressable key={r.metric} onPress={() => s.open(nightsTitle('Nuits après une sieste', r.ids.length), r.ids)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppIcon name={def.icon as AppIconName} size={22} />
                <Txt size={14}>{def.label}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Dumbbell a={r.without} b={r.after} lo={def.lo} hi={def.hi} colorA="#8f85ad" colorB="#e8a96c" />
              </View>
              <Txt weight="semi" size={14} style={{ width: 80, color: diff === null || Math.abs(diff) < 0.05 ? colors.faint : better ? '#7fc7a8' : '#e39aa8' }}>
                {diff === null ? '—' : `${diff >= 0 ? '+' : '−'}${def.fmt(Math.abs(diff))}`}
              </Txt>
            </Pressable>
          );
        })}
        <Legend
          items={[
            { color: '#8f85ad', label: 'sans sieste', round: true },
            { color: '#e8a96c', label: 'après une sieste', round: true },
          ]}
        />
      </View>
    );
  } else if (!s.naps.length) body = <Empty>Aucune sieste sur cette période (une sieste = un sommeil qui commence entre 11 h et 19 h).</Empty>;
  else
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 20, alignItems: side ? 'center' : 'stretch' }}>
        <Pressable onPress={() => s.open(plural(s.naps.length, 'sieste', 'siestes'), sid(s.naps))} style={{ alignSelf: 'center' }} testID="naps-clock">
          <Svg width={S} height={S} viewBox={`${-half} ${-half} ${S} ${S}`}>
            <Circle cx={0} cy={0} r={half - 8} fill={colors.surface} stroke={colors.border} />
            <Path d={ticks} stroke={colors.border} strokeWidth={1.5} />
            <Path d={arcs} fill="none" stroke="#e8a96c" strokeOpacity={0.35} strokeWidth={16} strokeLinecap="round" />
            {[
              ['0 h', 0, -half + 28],
              ['6 h', half - 28, 4],
              ['12 h', 0, half - 20],
              ['18 h', -half + 28, 4],
            ].map(([l, x, y]) => (
              <SvgText key={l as string} x={x as number} y={y as number} fontSize={12} fill={colors.muted} textAnchor="middle" fontFamily={fonts.body}>
                {l as string}
              </SvgText>
            ))}
          </Svg>
        </Pressable>
        {long && (
          <View style={{ flex: 1, gap: 6 }}>
            <SmallCaps>PAR {s.kind === 'all' ? 'TRIMESTRE' : 'MOIS'}</SmallCaps>
            <Columns
              height={100}
              items={bks.map((b) => {
                const ns = inBucket(s.naps, b);
                return { key: b.start, value: ns.length, color: '#e8a96c', label: b.label, onPress: ns.length ? () => s.open(plural(ns.length, 'sieste', 'siestes'), sid(ns)) : undefined };
              })}
            />
          </View>
        )}
      </View>
    );
  return (
    <Card testID="mod-naps">
      <ModuleHead title="Siestes" form={cross === 'suivante' ? 'haltères avec / sans sieste' : 'horloge de 24 h'} ctl={<CrossPicker value={cross} onChange={setCross} options={[{ value: 'suivante', label: 'la nuit suivante' }]} testID="naps-cross" />} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        <Txt size={15}>
          <Text style={styles.mid}>{st.n}</Text> sieste{st.n > 1 ? 's' : ''}
        </Txt>
        {st.avgDuration !== null && (
          <Txt size={15}>
            <Text style={styles.mid}>{hm(st.avgDuration)}</Text> en moyenne
          </Txt>
        )}
        {st.usualStart !== null && (
          <Txt size={15}>
            <Text style={styles.mid}>{clock(st.usualStart)}</Text> heure habituelle
          </Txt>
        )}
      </View>
      {body}
      <Phrase>{st.n ? (cross === 'suivante' ? 'Compare la nuit qui suit une sieste avec les autres nuits.' : `${plural(st.n, 'sieste', 'siestes')}, surtout vers ${clock(st.usualStart ?? 0)}.`) : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// Facteurs de la veille
// =============================================================================================

const HARVEY_HEADS: Record<SleepMetric, { label: string; icon: string; fmt: (v: number) => string }> = {
  duree: { label: 'Durée', icon: 'sommeil', fmt: (v) => hm(v * 60) },
  qualite: { label: 'Qualité', icon: 'qualite-4', fmt: fmt1 },
  energie: { label: 'Énergie', icon: 'energie-4', fmt: fmt1 },
  latence: { label: 'Endormissement', icon: 'endormissement', fmt: (v) => `${Math.round(v)} min` },
  reveils: { label: 'Réveils', icon: 'reveil', fmt: fmt1 },
  humeur: { label: 'Humeur au réveil', icon: 'humeur-amour', fmt: fmt1 },
  lever: { label: 'Lever', icon: 'lever', fmt: (v) => `${Math.round(v)} min` },
};

function HarveyBall(props: { level: number; color: string }) {
  const r = 11;
  const frac = props.level / 4;
  const a = frac * 2 * Math.PI;
  const x = r * Math.sin(a);
  const y = -r * Math.cos(a);
  const d = frac >= 1 ? '' : frac <= 0 ? '' : `M0,0L0,${-r}A${r},${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(2)},${y.toFixed(2)}Z`;
  return (
    <Svg width={26} height={26} viewBox="-13 -13 26 26">
      <Circle cx={0} cy={0} r={r} fill={frac >= 1 ? props.color : 'none'} stroke={props.color} strokeWidth={2} />
      {!!d && <Path d={d} fill={props.color} />}
    </Svg>
  );
}

export function FactorsModule({ w }: W) {
  const s = useSleep();
  const [cross, setCross] = useState('none');
  const ranking = factorRanking(s.nights, s.range, s.today);
  let body: ReactNode;
  let form = '';
  if (cross === 'toutes') {
    form = 'pastilles de Harvey : tous les facteurs × toutes les mesures';
    const eff = factorEffects(s.nights);
    body = !eff.length ? (
      <Empty>Aucun facteur noté sur cette période.</Empty>
    ) : (
      <View style={{ gap: 8 }} testID="factors-harvey">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ width: 150 }} />
          {HARVEY_METRICS.map((m) => (
            <View key={m} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <AppIcon name={HARVEY_HEADS[m].icon as AppIconName} size={24} />
              <Txt faint size={12} style={{ textAlign: 'center' }} numberOfLines={2}>
                {HARVEY_HEADS[m].label}
              </Txt>
            </View>
          ))}
        </View>
        {eff.map((f) => (
          <Pressable key={f.factor} onPress={() => s.open(nightsTitle(f.factor, f.n), f.ids)} style={({ hovered }: PressState) => [{ flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingVertical: 2 }, hovered && { backgroundColor: colors.surfaceHover }]}>
            <View style={{ width: 150 }}>
              <Txt size={15}>{f.factor}</Txt>
              <Txt faint size={12}>
                {plural(f.n, 'soir', 'soirs')}
              </Txt>
            </View>
            {f.cells.map((c) => {
              const col = c.level === 0 ? colors.faint : c.better ? '#7fc7a8' : '#e39aa8';
              return (
                <View key={c.metric} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }} accessibilityLabel={c.with !== null && c.without !== null ? `${f.factor} · ${HARVEY_HEADS[c.metric].label} : ${HARVEY_HEADS[c.metric].fmt(c.with)} avec, ${HARVEY_HEADS[c.metric].fmt(c.without)} sans` : ''}>
                  <HarveyBall level={c.level} color={col} />
                  <Text style={{ width: 10, fontSize: 11, color: col }}>{c.level === 0 ? '' : c.better ? '▲' : '▼'}</Text>
                </View>
              );
            })}
          </Pressable>
        ))}
        <Hint>Pastille pleine = gros effet ; quart de pastille = petit effet. Vert ▲ = mieux, rose ▼ = moins bien, comparé aux soirs sans ce facteur. Peu de soirs = résultat fragile.</Hint>
      </View>
    );
  } else if (!ranking.length) body = <Empty>Aucun facteur de la veille noté sur cette période.</Empty>;
  else if (s.kind === '30') {
    form = 'grille d’habitudes';
    const days = eachDay(s.range);
    const byDate = new Map<string, SSleep>();
    for (const n of s.nights) byDate.set(n.date, n);
    const cell = Math.max(6, Math.min(24, Math.floor((w - 160 - days.length * 3) / days.length)));
    body = (
      <View style={{ gap: 3 }} testID="factors-grid">
        <View style={{ flexDirection: 'row', gap: 3, paddingLeft: 124 }}>
          {days.map((d) => (
            <View key={d} style={{ width: cell, height: 13 }}>
              <Text style={{ position: 'absolute', left: cell / 2 - 12, width: 24, fontSize: 10, color: colors.faint, textAlign: 'center' }}>{ymd(d).d % (cell >= 14 ? 5 : 10) === 1 ? ymd(d).d : ''}</Text>
            </View>
          ))}
        </View>
        {ranking.map((f) => (
          <Pressable key={f.factor} onPress={() => s.open(nightsTitle(f.factor, f.n), f.ids)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Txt size={15} numberOfLines={1} style={{ width: 120 }}>
              {f.factor}
            </Txt>
            {days.map((d) => {
              const n = byDate.get(d);
              const on = !!n && n.factors.includes(f.factor);
              const future = d > s.today;
              return <View key={d} style={{ width: cell, height: cell, borderRadius: 3, backgroundColor: on ? colors.accent : 'transparent', borderWidth: on ? 0 : 1, borderColor: future || !n ? colors.borderSoft : colors.border, borderStyle: future || !n ? 'dashed' : 'solid' }} />;
            })}
            <Txt weight="semi" size={14} style={{ width: 30, textAlign: 'right' }}>
              {f.n}
            </Txt>
          </Pressable>
        ))}
      </View>
    );
  } else {
    form = 'classement';
    const max = Math.max(1, ranking[0].n);
    body = (
      <View style={{ gap: 6 }}>
        {ranking.map((f) => (
          <Pressable key={f.factor} onPress={() => s.open(nightsTitle(f.factor, f.n), f.ids)} style={({ hovered }: PressState) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 8 }, hovered && { backgroundColor: colors.surfaceHover }]}>
            <Txt size={16} style={{ width: 140 }}>
              {f.factor}
            </Txt>
            <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surfaceHover }}>
              <View style={{ width: `${(f.n / max) * 100}%`, height: '100%', borderRadius: 6, backgroundColor: colors.accent }} />
            </View>
            <Txt muted size={14} style={{ width: 100, textAlign: 'right' }}>
              {Math.round(f.share * 100)} % des soirs
            </Txt>
            {w > 600 && <SparkLine values={f.monthly} w={110} h={24} />}
          </Pressable>
        ))}
      </View>
    );
  }
  const phrase =
    cross === 'toutes'
      ? (() => {
          const eff = factorEffects(s.nights).filter((f) => f.n >= 3);
          const score = (f: (typeof eff)[number]) => f.cells.reduce((a, c) => a + (c.level ? (c.better ? c.level : -c.level) : 0), 0);
          if (eff.length < 2) return '';
          const sorted = [...eff].sort((a, b) => score(b) - score(a));
          return `« ${sorted[0].factor} » aide le plus tes nuits ; « ${sorted[sorted.length - 1].factor} » les abîme le plus.`;
        })()
      : ranking.length
        ? `« ${ranking[0].factor} » est le facteur le plus fréquent (${Math.round(ranking[0].share * 100)} % des soirs).`
        : '';
  return (
    <Card testID="mod-factors">
      <ModuleHead big title="Facteurs de la veille" form={form} ctl={<CrossPicker value={cross} onChange={setCross} options={[{ value: 'toutes', label: 'tous les facteurs × toutes les mesures' }]} testID="factors-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

function SparkLine(props: { values: number[]; w: number; h: number }) {
  const max = Math.max(0.01, ...props.values);
  const n = props.values.length;
  const pts = props.values.map((v, i) => `${n <= 1 ? 0 : (i / (n - 1)) * props.w},${props.h - 2 - (v / max) * (props.h - 4)}`).join(' ');
  return (
    <Svg width={props.w} height={props.h}>
      <Polyline points={pts} fill="none" stroke={colors.accent} strokeWidth={2} />
    </Svg>
  );
}

/** Les durées en tranches (pour d'autres écrans). */
export { DURATION_BINS, median };

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpi: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  mid: { color: colors.text, fontFamily: fonts.display, fontSize: 26 },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.surface },
  dot: { position: 'absolute', top: 5, width: 15, height: 15, marginLeft: -7.5, borderRadius: 8 },
});
