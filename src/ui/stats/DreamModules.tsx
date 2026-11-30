/** Les modules de l'onglet Statistiques › Rêves (maquette v3, version « A » + choix de la personne). */
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import {
  ATMOSPHERE_COLORS,
  bestStreak,
  byDay,
  byMonth,
  byQuarter,
  colorStats,
  countList,
  crossMatrix,
  currentStreak,
  crossMean,
  DIM_LABELS,
  dimCategories,
  emotionRadar,
  LENGTH_BUCKETS,
  LUCIDITY_COLORS,
  LUCIDITY_SHORT,
  mediaStats,
  monthlySeries,
  MOOD_COLORS,
  MOOD_LEVEL_IMAGES,
  moodLevels,
  placesPeople,
  rhythmStats,
  sparkSeries,
  storyStats,
  strongestLink,
  tagConstellation,
  topEmotionCats,
  topFaces,
  totals,
  weeklyMood,
  type DayInfo,
  type DimKey,
  type MeanRow,
  type SDream,
} from '../../stats/dreamStats';
import { addDays, eachMonth, MONTHS_LONG, MONTHS_SHORT, monthEnd, monthStart, periodLabel, WEEKDAYS_LONG, WEEKDAYS_SHORT, ymd } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { ATMOSPHERE_LEVELS, colors, DREAM_TYPES, fonts, MOOD_GRID, optionFor, TIMES_OF_DAY, WEATHERS } from '../theme';
import { WatercolorDot } from '../widgets';
import {
  Barcode,
  BubbleMatrix,
  CatLabel,
  Columns,
  ConstellationView,
  CrossTable,
  EMPTY_CELL,
  HBar,
  LevelMatrixView,
  MeanView,
  MoodCurve,
  Radar,
  Ribbons,
  Spark,
  ThermCalendar,
  YearPixels,
  YearsMandala,
} from './charts';
import { Card, COVER_TILE, CrossPicker, Empty, fmt1, Hint, isLong, Legend, ModuleHead, Phrase, Pills, plural, SmallCaps, useChrome, useStats } from './kit';
import { lucidityMatrix } from '../../stats/dreamStats';

type W = { w: number };
const HEAT = [EMPTY_CELL, 'rgba(212,143,82,0.42)', 'rgba(212,143,82,0.72)', '#e8a96c'];
const opts = (keys: DimKey[]) => keys.map((k) => ({ value: k, label: DIM_LABELS[k] }));
const moodLabel = (v: number) => MOOD_GRID[Math.round(v)]?.label ?? '';
const titleOf = (label: string, n: number) => `${label} · ${plural(n, 'rêve', 'rêves')}`;
const ids = (ds: SDream[]) => ds.map((d) => d.id);

function dayTitle(day: string): string {
  const { y, m, d } = ymd(day);
  return `${d} ${MONTHS_LONG[m]} ${y}`;
}

// =============================================================================================
// 1. Rêves notés
// =============================================================================================

export function NotedModule({ w }: W) {
  const s = useStats();
  const book = useChrome().book;
  const [by, setBy] = useState<'type' | 'humeur' | 'lucidite'>('type');
  const days = useMemo(() => byDay(s.cur), [s.cur]);
  const colorOf = (d: DayInfo | undefined) => {
    if (!d || !d.n) return EMPTY_CELL;
    if (by === 'humeur') return d.mood !== null ? MOOD_COLORS[d.mood] : colors.border;
    if (by === 'lucidite') return d.lucidity !== null ? LUCIDITY_COLORS[d.lucidity] : colors.border;
    return HEAT[Math.min(3, d.n)];
  };
  const openDay = (d: DayInfo) => s.open(dayTitle(d.date), d.ids);
  const t = totals(s.cur);
  const legend =
    by === 'humeur'
      ? MOOD_GRID.map((g) => ({ color: MOOD_COLORS[g.level], label: g.label }))
      : by === 'lucidite'
        ? [0, 2, 4, 5].map((l) => ({ color: LUCIDITY_COLORS[l], label: LUCIDITY_SHORT[l].toLowerCase() }))
        : s.kind === '30'
          ? [{ color: '#7b5fcb', label: 'Rêves complets' }, { color: colors.accent, label: 'Notes rapides' }]
          : [{ color: HEAT[0], label: 'aucun' }, { color: HEAT[1], label: '1 rêve' }, { color: HEAT[2], label: '2' }, { color: HEAT[3], label: '3 et +' }];
  const form = (s.kind === '30' ? 'colonnes par jour' : s.kind === 'all' ? 'frise des années' : 'calendrier thermique') + (by !== 'type' ? ` · coloré par ${by === 'humeur' ? 'l’humeur' : 'la lucidité'}` : '');

  let body;
  if (!s.cur.length) body = <Empty />;
  else if (s.kind === '30') {
    const list = [...days.values()];
    const maxN = Math.max(3, ...list.map((d) => d.n));
    const unit = (book ? 100 : 130) / maxN;
    const range = monthDaysOf(s.range.start);
    body = (
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: book ? 110 : 140, borderBottomWidth: 1, borderBottomColor: colors.border }} testID="noted-columns">
          {range.map((day) => {
            const d = days.get(day);
            return (
              <Pressable key={day} disabled={!d} onPress={() => d && openDay(d)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', gap: 2 }} accessibilityLabel={`${dayTitle(day)} : ${d?.n ?? 0} rêve(s)`}>
                {d && by === 'type' ? (
                  <>
                    {d.quick > 0 && <View style={{ height: d.quick * unit - 2, borderRadius: 4, backgroundColor: colors.accent }} />}
                    {d.full > 0 && <View style={{ height: d.full * unit - 2, borderRadius: 4, backgroundColor: '#7b5fcb' }} />}
                  </>
                ) : d ? (
                  <View style={{ height: d.n * unit - 2, borderRadius: 4, backgroundColor: colorOf(d) }} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {[1, 8, 15, 22, range.length].map((d) => (
            <Text key={d} style={st.tiny}>
              {d === 1 || d === range.length ? `${d} ${MONTHS_SHORT[ymd(s.range.start).m]}` : d}
            </Text>
          ))}
        </View>
      </View>
    );
  } else if (s.kind !== 'all') {
    const side = w >= 860;
    const months = byMonth(s.cur, s.range, s.today);
    const mMax = Math.max(1, ...months.map((m) => m.n));
    const calW = side ? w - 300 : w;
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 24, alignItems: side ? 'flex-end' : 'stretch' }}>
        <ThermCalendar range={s.range} today={s.today} days={days} colorOf={colorOf} w={calW} onDay={openDay} testID="noted-therm" />
        <View style={{ width: side ? 270 : '100%', gap: 6 }}>
          <SmallCaps>PAR MOIS · COMPLETS ET NOTES</SmallCaps>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: book ? 100 : 150, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            {months.map((m) => (
              <Pressable key={`${m.y}-${m.m}`} disabled={!m.n} onPress={() => s.open(`${MONTHS_LONG[m.m]} ${m.y}`, m.ids)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', gap: 2 }}>
                <Txt weight="semi" size={12} style={{ textAlign: 'center' }}>
                  {m.future ? '' : m.n}
                </Txt>
                <View style={{ height: (m.quick / mMax) * (book ? 66 : 110), borderRadius: 3, backgroundColor: colors.accent }} />
                <View style={{ height: (m.full / mMax) * (book ? 66 : 110), borderRadius: 3, backgroundColor: '#7b5fcb' }} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {months.map((m) => (
              <Text key={`${m.y}-${m.m}`} style={[st.tiny, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
                {months.length > 6 ? MONTHS_SHORT[m.m].charAt(0).toUpperCase() : MONTHS_SHORT[m.m]}
              </Text>
            ))}
          </View>
        </View>
      </View>
    );
  } else {
    const y0 = ymd(s.range.start).y;
    const y1 = ymd(s.today).y;
    const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
    const all = byMonth(s.cur, s.range, s.today);
    const max = Math.max(1, ...all.map((m) => (by === 'lucidite' ? m.lucid : m.n)));
    body = (
      <View style={{ gap: 5 }} testID="noted-frieze">
        <View style={{ flexDirection: 'row', gap: 5 }}>
          <View style={{ width: 56 }} />
          {MONTHS_SHORT.map((m) => (
            <Text key={m} style={[st.tiny, { flex: 1, textAlign: 'center' }]}>
              {m}
            </Text>
          ))}
          <Text style={[st.tiny, { width: 50, textAlign: 'right' }]}>total</Text>
        </View>
        {years.map((y) => {
          const ms = all.filter((m) => m.y === y);
          return (
            <View key={y} style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              <Text style={{ width: 56, color: colors.text, fontFamily: fonts.display, fontSize: 19 }}>{y}</Text>
              {MONTHS_SHORT.map((_, mi) => {
                const m = ms.find((x) => x.m === mi);
                const start = monthStart(y, mi);
                const out = !m || start > s.today || monthEnd(y, mi) < s.range.start;
                if (out) return <View key={mi} style={[st.frieze, { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border }]} />;
                const v = by === 'lucidite' ? m.lucid : m.n;
                const a = Math.min(1, v / max);
                const bg = by === 'humeur' ? (m.avgMood !== null ? MOOD_COLORS[Math.round(m.avgMood)] : EMPTY_CELL) : by === 'lucidite' ? `rgba(171,154,232,${(0.12 + a * 0.85).toFixed(2)})` : `rgba(212,143,82,${(0.12 + a * 0.85).toFixed(2)})`;
                const dark = by === 'humeur' ? m.avgMood !== null && Math.round(m.avgMood) > 0 : a > 0.5;
                return (
                  <Pressable key={mi} disabled={!m.n} onPress={() => s.open(`${MONTHS_LONG[mi]} ${y}`, m.ids)} style={[st.frieze, { backgroundColor: bg }]}>
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: dark ? colors.accentText : colors.text }}>{v || ''}</Text>
                  </Pressable>
                );
              })}
              <Txt weight="semi" size={16} style={{ width: 50, textAlign: 'right' }}>
                {ms.reduce((a, m) => a + (by === 'lucidite' ? m.lucid : m.n), 0)}
              </Txt>
            </View>
          );
        })}
      </View>
    );
  }

  const wd = rhythmStats(s.cur).weekdays;
  const best = wd.indexOf(Math.max(...wd));
  const phrase = !s.cur.length
    ? ''
    : by === 'humeur'
      ? `Ton humeur moyenne sur la période : ${moodLabel(t.avgMood ?? 0)} (${fmt1(t.avgMood ?? 0)} sur 5).`
      : by === 'lucidite'
        ? `${plural(t.lucid, 'rêve lucide', 'rêves lucides')} sur ${t.n}.`
        : `${plural(t.n, 'rêve noté', 'rêves notés')}, dont ${t.full} complet${t.full > 1 ? 's' : ''} et ${plural(t.quick, 'note rapide', 'notes rapides')}. Tu notes le plus souvent le ${WEEKDAYS_LONG[best]}.`;

  return (
    <Card testID="mod-noted">
      <ModuleHead big title="Rêves notés" form={form} right={<Pills label="Colorer par" value={by} onChange={setBy} options={[{ value: 'type', label: 'complet / note' }, { value: 'humeur', label: 'humeur' }, { value: 'lucidite', label: 'lucidité' }]} testID="noted-by" />} />
      <Legend items={legend} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

function monthDaysOf(start: string): string[] {
  const { y, m } = ymd(start);
  const last = ymd(monthEnd(y, m)).d;
  return Array.from({ length: last }, (_, i) => `${y}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
}

// =============================================================================================
// 2. Humeur
// =============================================================================================

const MOOD_CROSS: DimKey[] = ['emotions', 'meteo', 'moment', 'lucidite', 'clarte', 'atmo', 'couleurs', 'genre', 'ambiance', 'type', 'tags', 'jour', 'longueur'];
const MOOD_HEADS = MOOD_GRID.map((g) => ({ image: MOOD_LEVEL_IMAGES[g.level], label: g.label }));

function meanPhrase(rows: MeanRow[], hi: string, lo: string, label: (v: number) => string): string {
  if (rows.length < 2) return '';
  const top = rows.reduce((a, r) => (r.avg > a.avg ? r : a));
  const low = rows.reduce((a, r) => (r.avg < a.avg ? r : a));
  return `Avec « ${top.cat.label} », ${hi} (${label(top.avg)}) ; avec « ${low.cat.label} », ${lo} (${label(low.avg)}).`;
}

export function MoodModule({ w }: W) {
  const s = useStats();
  // Livre : dessins un peu plus compacts et côte à côte plus tôt, pour que la page reste lisible sans réduire.
  const book = useChrome().book;
  const [cross, setCross] = useState('none');
  const levels = moodLevels(s.cur);
  const withMood = s.cur.filter((d) => d.mood !== null);
  const days = useMemo(() => byDay(s.cur), [s.cur]);
  const colorOf = (d: DayInfo | undefined) => (d && d.mood !== null ? MOOD_COLORS[d.mood] : EMPTY_CELL);
  const openDay = (d: DayInfo) => s.open(dayTitle(d.date), d.ids);
  const rows = cross === 'none' ? [] : crossMean(s.cur, cross as DimKey, 'humeur');
  const mLabel = (v: number) => `${moodLabel(v)} · ${fmt1(v)}`;

  let body;
  if (cross !== 'none') body = rows.length ? <MeanView rows={rows} max={5} heads={MOOD_HEADS} color={(v) => MOOD_COLORS[Math.round(v)]} label={mLabel} onRow={(r) => s.open(titleOf(r.cat.label, r.n), r.ids)} testID="mood-mean" /> : <Empty>Pas assez de rêves avec ces deux informations.</Empty>;
  else if (!withMood.length) body = <Empty>Aucune humeur notée sur cette période.</Empty>;
  else if (s.kind === '30') {
    const faces = topFaces(s.cur);
    const fMax = Math.max(1, ...faces.map((f) => f.n));
    const side = w >= (book ? 420 : 760);
    const fs = book ? 26 : 34;
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: book ? 18 : 28, alignItems: side ? 'flex-end' : 'stretch' }}>
        <View style={{ flex: side ? 3 : undefined }}>
          <Columns height={book ? 110 : 150} iconSize={book ? 28 : 40} items={levels.map((l) => ({ key: String(l.level), value: l.n, color: MOOD_COLORS[l.level], image: MOOD_LEVEL_IMAGES[l.level], label: MOOD_GRID[l.level].label, onPress: l.n ? () => s.open(titleOf(MOOD_GRID[l.level].label, l.n), l.ids) : undefined }))} />
        </View>
        <View style={{ flex: side ? 1.2 : undefined, gap: 8 }}>
          <SmallCaps>VISAGES CHOISIS</SmallCaps>
          {faces.map((f) => (
            <Pressable key={f.image} onPress={() => s.open(titleOf(f.label, f.n), f.ids)} style={({ hovered }: PressState) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8 }, hovered && { backgroundColor: colors.surfaceHover }]}>
              <AppIcon name={f.image as AppIconName} size={fs} />
              <View style={{ flex: 1, gap: 3 }}>
                <Txt size={15}>{f.label}</Txt>
                <View style={{ height: 6, borderRadius: 3, width: `${(f.n / fMax) * 100}%`, backgroundColor: colors.accent }} />
              </View>
              <Txt weight="semi" size={15}>
                {f.n}
              </Txt>
            </Pressable>
          ))}
        </View>
      </View>
    );
  } else if (s.kind === '6m') {
    const side = w >= 860;
    const max = Math.max(1, ...levels.map((l) => l.n));
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 24 }}>
        <ThermCalendar range={s.range} today={s.today} days={days} colorOf={colorOf} w={side ? w - 300 : w} onDay={openDay} testID="mood-therm" />
        <View style={{ width: side ? 270 : '100%', gap: 8 }}>
          <SmallCaps>RÉPARTITION</SmallCaps>
          {levels.map((l) => (
            <HBar key={l.level} labelW={34} label={<AppIcon name={MOOD_LEVEL_IMAGES[l.level] as AppIconName} size={30} />} value={l.n} max={max} color={MOOD_COLORS[l.level]} onPress={l.n ? () => s.open(titleOf(MOOD_GRID[l.level].label, l.n), l.ids) : undefined} />
          ))}
        </View>
      </View>
    );
  } else if (s.kind === '1a') {
    const side = w >= 900;
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 24 }}>
        <YearPixels year={ymd(s.range.start).y} today={s.today} days={days} colorOf={colorOf} w={side ? w - 230 : w} onDay={openDay} />
        <View style={{ gap: 8 }}>
          <SmallCaps>LÉGENDE</SmallCaps>
          {MOOD_GRID.map((g) => (
            <View key={g.level} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: MOOD_COLORS[g.level] }} />
              <AppIcon name={MOOD_LEVEL_IMAGES[g.level] as AppIconName} size={24} />
              <Txt size={15}>{g.label}</Txt>
            </View>
          ))}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: EMPTY_CELL }} />
            <Txt muted size={15}>
              pas de rêve noté
            </Txt>
          </View>
        </View>
      </View>
    );
  } else {
    const y0 = ymd(s.range.start).y;
    const years = Array.from({ length: ymd(s.today).y - y0 + 1 }, (_, i) => y0 + i);
    const rings = weeklyMood(s.cur, years, s.range.start, s.today);
    const months = byMonth(s.cur, s.range, s.today);
    const side = w >= 900;
    const size = Math.min(book ? 250 : 460, side ? 460 : w);
    body = (
      <View style={{ flexDirection: side ? 'row' : 'column', gap: 24, alignItems: 'center' }}>
        <YearsMandala rings={rings} size={size} />
        <View style={{ flex: side ? 1 : undefined, gap: 8, width: side ? undefined : '100%' }}>
          <SmallCaps>HUMEUR MOYENNE PAR MOIS</SmallCaps>
          <MoodCurve points={months.map((m) => m.avgMood)} labels={years.map(String)} w={side ? w - size - 24 : w} h={book ? 140 : 220} />
        </View>
      </View>
    );
  }

  const good = levels[4].n + levels[5].n;
  const phrase =
    cross !== 'none'
      ? meanPhrase(rows, 'ton humeur est au plus haut', 'au plus bas', mLabel)
      : withMood.length
        ? `${good} rêve${good > 1 ? 's' : ''} sur ${withMood.length} ${good > 1 ? 'sont' : 'est'} « Bien » ou « Excellente ».`
        : '';
  const form = cross !== 'none' ? 'moyenne par ligne' : s.kind === '30' ? 'barres et visages' : s.kind === '6m' ? 'calendrier d’humeur' : s.kind === '1a' ? 'année en pixels' : 'mandala des années et courbe';
  return (
    <Card accent testID="mod-mood">
      <ModuleHead big title="Humeur" form={form} ctl={<CrossPicker value={cross} onChange={setCross} options={opts(MOOD_CROSS)} testID="mood-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
      <Hint>Touche une barre, une case ou une ligne pour voir les rêves concernés.</Hint>
    </Card>
  );
}

// =============================================================================================
// 3. Lucidité
// =============================================================================================

const LUC_CROSS: DimKey[] = ['clarte', 'jour', 'emotions', 'meteo', 'moment', 'atmo', 'genre', 'type', 'longueur'];
const LUC_HEADS = [0, 1, 2, 3, 4, 5].map((l) => ({ image: `lucidite-b-${l}`, label: LUCIDITY_SHORT[l] }));

export function LucidityModule({ w }: W) {
  const s = useStats();
  const [cross, setCross] = useState('none');
  const withLuc = s.cur.filter((d) => d.lucidity !== null);
  const matrixRows = cross === 'jour' ? 'jour' : cross === 'clarte' || (cross === 'none' && s.kind === '30') ? 'clarte' : null;
  const rows = cross !== 'none' && !matrixRows ? crossMean(s.cur, cross as DimKey, 'lucidite') : [];
  const lLabel = (v: number) => `${LUCIDITY_SHORT[Math.round(v)]} · ${fmt1(v)}`;

  let body;
  let phrase = '';
  if (matrixRows) {
    const m = lucidityMatrix(s.cur, matrixRows);
    body = withLuc.length ? <LevelMatrixView m={m} rowLabel={matrixRows === 'clarte' ? 'clarté' : 'jour'} onCell={(i, l) => s.open(`${m.rows[i].label} · ${LUCIDITY_SHORT[l]}`, m.ids[i][l])} testID="luc-matrix" /> : <Empty>Aucune lucidité notée sur cette période.</Empty>;
    if (withLuc.length) {
      if (matrixRows === 'clarte') {
        const lucid = withLuc.filter((d) => d.lucidity! >= 2);
        const net = lucid.filter((d) => (d.clarity ?? 0) >= 4).length;
        phrase = lucid.length ? `Quand tu es lucide, ton rêve est net ${net} fois sur ${lucid.length}.` : `${plural(withLuc.length, 'rêve', 'rêves')} avec une lucidité notée, aucun vraiment lucide.`;
      } else {
        const per = m.counts.map((r) => r.slice(1).reduce((a, b) => a + b, 0));
        const bi = per.indexOf(Math.max(...per));
        phrase = per[bi] ? `Tes rêves lucides arrivent surtout le ${WEEKDAYS_LONG[bi]}.` : '';
      }
    }
  } else if (cross !== 'none') {
    body = rows.length ? <MeanView rows={rows} max={5} heads={LUC_HEADS} color={(v) => LUCIDITY_COLORS[Math.round(v)]} label={lLabel} onRow={(r) => s.open(titleOf(r.cat.label, r.n), r.ids)} testID="luc-mean" /> : <Empty>Pas assez de rêves avec ces deux informations.</Empty>;
    phrase = meanPhrase(rows, 'ta lucidité est au plus haut', 'au plus bas', lLabel);
  } else {
    const steps =
      s.kind === 'all'
        ? byQuarter(s.cur, s.range, s.today).map((q) => ({ key: q.label, label: q.label, lvl: q.maxLucidity, ids: q.ids, future: q.future }))
        : byMonth(s.cur, s.range, s.today).map((m) => ({ key: `${m.y}-${m.m}`, label: MONTHS_SHORT[m.m], lvl: m.maxLucidity, ids: m.ids, future: m.future }));
    body = withLuc.length ? (
      <View style={{ gap: 4 }} testID="luc-stairs">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 230, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          {steps.map((x) => (
            <Pressable key={x.key} disabled={!x.ids.length} onPress={() => s.open(x.label, x.ids)} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%' }}>
              {x.lvl !== null && x.lvl > 0 && !x.future && <AppIcon name={`lucidite-b-${x.lvl}` as AppIconName} size={Math.min(26, (w / steps.length) * 0.8)} />}
              {x.future ? (
                <View style={{ width: '100%', height: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: 3 }} />
              ) : (
                <View style={{ width: '100%', height: 8 + (x.lvl ?? 0) * 32, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: x.lvl !== null ? LUCIDITY_COLORS[x.lvl] : EMPTY_CELL }} />
              )}
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {steps.map((x) => (
            <Text key={x.key} style={[st.tiny, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
              {x.label}
            </Text>
          ))}
        </View>
        <Hint>La marche = le niveau de lucidité le plus haut atteint {s.kind === 'all' ? 'chaque trimestre' : 'chaque mois'}.</Hint>
      </View>
    ) : (
      <Empty>Aucune lucidité notée sur cette période.</Empty>
    );
    const top = steps.filter((x) => x.lvl !== null).reduce<(typeof steps)[number] | null>((a, x) => (!a || (x.lvl ?? 0) > (a.lvl ?? 0) ? x : a), null);
    phrase = top && top.lvl ? `Ton plus haut niveau : « ${LUCIDITY_SHORT[top.lvl].toLowerCase()} », atteint en ${top.label}.` : '';
  }
  const form = cross === 'none' ? (s.kind === '30' ? 'matrice lucidité × clarté' : 'escalier') : matrixRows ? 'matrice' : 'moyenne par ligne';
  return (
    <Card testID="mod-lucidity">
      <ModuleHead title="Lucidité" form={form} ctl={<CrossPicker value={cross} onChange={setCross} options={opts(LUC_CROSS)} testID="luc-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 4. Émotions
// =============================================================================================

const EMO_BUBBLES: DimKey[] = ['meteo', 'moment', 'couleurs', 'jour'];
const EMO_RIBBONS: DimKey[] = ['genre', 'ambiance', 'type', 'tags'];
const SINGULAR: Partial<Record<DimKey, string>> = { genre: 'un genre', ambiance: 'une ambiance', type: 'un type de rêve', tags: 'une étiquette' };

export function EmotionsModule({ w }: W) {
  const s = useStats();
  const [cross, setCross] = useState('none');
  let body;
  let phrase = '';
  if (cross === 'none') {
    const axes = emotionRadar(s.cur, s.prevDreams);
    if (!axes.length) body = <Empty>Aucune émotion notée sur cette période.</Empty>;
    else if (axes.length < 3) {
      const max = Math.max(...axes.map((a) => a.n));
      body = (
        <View style={{ gap: 6 }}>
          {axes.map((a) => (
            <HBar key={a.label} label={a.label} value={a.n} max={max} color="#7b5fcb" onPress={() => s.open(titleOf(a.label, a.n), a.ids)} />
          ))}
        </View>
      );
    } else {
      body = (
        <View style={{ gap: 8 }}>
          <Radar axes={axes} w={w} onAxis={(i) => s.open(titleOf(axes[i].label, axes[i].n), axes[i].ids)} testID="emo-radar" />
          <Legend items={[{ color: 'rgba(212,143,82,0.6)', label: 'plein : cette période' }, { color: colors.muted, label: `pointillé : ${s.prev ? s.prevName : 'ta première année'}`, ring: true }]} />
        </View>
      );
      const diffs = axes.map((a) => ({ a, d: a.share - a.prevShare })).sort((x, y) => y.d - x.d);
      const topE = axes.reduce((a, b) => (b.n > a.n ? b : a));
      const vs = s.prev ? (s.kind === '6m' ? 'aux 6 mois d’avant' : `à ${s.prevName}`) : 'à ta première année';
      phrase = `« ${topE.label} » est ton émotion la plus fréquente` + (diffs[0].d > 0.02 && diffs[0].a.label !== topE.label ? ` ; « ${diffs[0].a.label} » est celle qui gagne le plus de place par rapport ${vs}.` : diffs[0].d > 0.02 ? `, et sa part grandit par rapport ${vs}.` : '.');
    }
  } else {
    const all = crossMatrix(s.cur, 'emotions', topEmotionCats(s.cur, 10), cross as DimKey);
    // Les rubans n'affichent que les émotions qui croisent vraiment la deuxième chose.
    const m = EMO_BUBBLES.includes(cross as DimKey) ? all : crossMatrix(s.cur, 'emotions', all.rows.filter((_, i) => all.rowTotals[i] > 0), cross as DimKey);
    const onCell = (i: number, j: number) => s.open(`${m.rows[i].label} · ${m.cols[j].label}`, m.ids[i][j]);
    if (!m.total) body = <Empty>Pas assez de rêves avec ces deux informations.</Empty>;
    else if (EMO_BUBBLES.includes(cross as DimKey)) body = <BubbleMatrix m={m} onCell={onCell} testID="emo-bubbles" />;
    else body = <Ribbons m={m} w={w} leftName="une émotion" rightName={SINGULAR[cross as DimKey] ?? 'une valeur'} onRow={(i) => s.open(titleOf(m.rows[i].label, m.rowTotals[i]), [...new Set(m.ids[i].flat())])} testID="emo-ribbons" />;
    const link = strongestLink(m);
    phrase = link ? `Avec « ${link.col.label} », « ${link.row.label} » revient ${fmt1(link.lift)} fois plus souvent que d’habitude.` : '';
  }
  const form = cross === 'none' ? 'radars superposés · 10 émotions les plus notées' : EMO_BUBBLES.includes(cross as DimKey) ? 'bulles + écart à l’habitude' : 'catégories parallèles';
  return (
    <Card testID="mod-emotions">
      <ModuleHead title="Émotions" form={form} ctl={<CrossPicker value={cross} onChange={setCross} options={opts([...EMO_BUBBLES, ...EMO_RIBBONS])} testID="emo-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 5. Couleurs
// =============================================================================================

export function ColorsModule({ w }: W) {
  const s = useStats();
  const [by, setBy] = useState<'size' | 'mood'>('size');
  const book = useChrome().book;
  const list = colorStats(s.cur).slice(0, 10);
  const max = Math.max(1, ...list.map((c) => c.n));
  let body;
  if (!list.length) body = <Empty>Aucune couleur notée sur cette période.</Empty>;
  else if (by === 'size')
    body = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: book ? 110 : 170 }} testID="color-stains">
        {list.map((c, i) => {
          const size = book ? Math.round(30 + 54 * Math.sqrt(c.n / max)) : Math.round(40 + 84 * Math.sqrt(c.n / max));
          return (
            <Pressable key={c.hex} onPress={() => s.open(titleOf(c.name, c.n), c.ids)} style={({ hovered }: PressState) => [{ alignItems: 'center', gap: 2, padding: 4, borderRadius: 12 }, hovered && { backgroundColor: colors.surfaceHover }]}>
              <WatercolorDot color={c.hex} size={size} seed={i + 3} />
              <Txt muted size={14}>
                {c.name} · {c.n}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    );
  else {
    const withMood = list.filter((c) => c.avgMood !== null);
    body = (
      <View style={{ gap: 6 }}>
        <View style={{ height: 170, marginHorizontal: 30 }}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 80, height: 2, backgroundColor: colors.border }} />
          {withMood.map((c, i) => {
            const size = Math.round(26 + 54 * Math.sqrt(c.n / max));
            return (
              <Pressable key={c.hex} onPress={() => s.open(titleOf(c.name, c.n), c.ids)} style={{ position: 'absolute', top: 80 - size / 2 + (i % 2 ? -24 : 24), left: `${(c.avgMood! / 5) * 100}%`, marginLeft: -size / 2 }} accessibilityLabel={`${c.name} : humeur ${fmt1(c.avgMood!)}`}>
                <WatercolorDot color={c.hex} size={size} seed={i + 3} />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 16 }}>
          {MOOD_LEVEL_IMAGES.map((img) => (
            <AppIcon key={img} name={img as AppIconName} size={26} />
          ))}
        </View>
      </View>
    );
  }
  const happiest = list.filter((c) => c.avgMood !== null && c.n >= 2).sort((a, b) => b.avgMood! - a.avgMood!)[0];
  const phrase = list.length ? `${list[0].name} revient le plus souvent` + (happiest && happiest.hex !== list[0].hex ? ` ; ${happiest.name.toLowerCase()} accompagne tes rêves les plus heureux.` : '.') : '';
  return (
    <Card testID="mod-colors">
      <ModuleHead title="Couleurs" form="taches d’aquarelle" right={<Pills label="Ranger par" value={by} onChange={setBy} options={[{ value: 'size', label: 'fréquence' }, { value: 'mood', label: 'humeur' }]} testID="colors-by" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 6. Étiquettes
// =============================================================================================

export function TagsModule({ w }: W) {
  const s = useStats();
  const chrome = useChrome();
  const [cross, setCross] = useState('none');
  const list = countList(s.cur, (d) => d.tags, 24);
  const max = Math.max(1, ...list.map((t) => t.n));
  let body;
  let phrase = '';
  if (!list.length) body = <Empty>Aucune étiquette notée sur cette période.</Empty>;
  else if (cross === 'none') {
    body = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center', columnGap: 14, rowGap: 4, paddingVertical: 8 }} testID="tag-cloud">
        {list.map((t) => {
          const r = t.n / max;
          return (
            <Pressable key={t.label} onPress={() => s.open(titleOf(t.label, t.n), t.ids)} style={({ hovered }: PressState) => [{ paddingHorizontal: 4, borderRadius: 8 }, hovered && { backgroundColor: colors.surfaceHover }]}>
              <Text style={{ fontFamily: fonts.display, fontSize: 15 + r * 24, color: r > 0.66 ? '#e8c48f' : r > 0.33 ? colors.text : colors.faint }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    );
    phrase = list[0].n >= 3 ? `« ${list[0].label} » revient dans ${list[0].n} rêves : c’est peut-être un rêve récurrent.` : '';
  } else {
    const c = tagConstellation(s.cur);
    body = (
      <View style={{ gap: 6 }}>
        <ConstellationView stars={c.stars} links={c.links} w={w} onStar={(i) => s.open(titleOf(c.stars[i].label, c.stars[i].n), c.stars[i].ids)} testID="tag-constellation" />
        <Hint>Taille de l’étoile = lucidité moyenne des rêves qui portent l’étiquette. Un trait relie deux étiquettes notées dans les mêmes rêves ; plus il est franc, plus c’est souvent.</Hint>
      </View>
    );
    const brightest = c.stars.filter((x) => x.avgLucidity !== null).sort((a, b) => b.avgLucidity! - a.avgLucidity!)[0];
    phrase = brightest ? `« ${brightest.label} » est ton étoile la plus brillante : lucidité moyenne ${fmt1(brightest.avgLucidity!)} sur 5.` : '';
  }
  return (
    <Card testID="mod-tags">
      <ModuleHead title="Étiquettes" form={cross === 'none' ? 'nuage' : 'constellation · taille = lucidité'} ctl={<CrossPicker value={cross} onChange={setCross} options={[{ value: 'lucidite', label: 'lucidité' }]} testID="tags-cross" />} />
      {/* Dos du livre : le nuage occupe la place libre, la phrase reste en bas. */}
      {chrome.centered ? <View style={{ flexGrow: 1, justifyContent: 'center' }}>{body}</View> : body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 7. Types de rêve
// =============================================================================================

export function TypesModule({ w }: W) {
  const s = useStats();
  const list = countList(s.cur, (d) => d.types);
  const prev = countList(s.prevDreams, (d) => d.types);
  const max = Math.max(1, ...list.map((t) => t.n));
  const dark = new Set(['Cauchemar', 'Mauvais rêve', 'Paralysie du sommeil']);
  const nightmares = list.find((t) => t.label === optionFor(DREAM_TYPES, 'cauchemar').label)?.n ?? 0;
  const prevNight = prev.find((t) => t.label === optionFor(DREAM_TYPES, 'cauchemar').label)?.n ?? 0;
  const than = s.kind === '6m' ? 'que les 6 mois d’avant' : `qu’en ${s.prevName}`;
  const phrase = !list.length ? '' : s.prev && nightmares !== prevNight ? `${nightmares < prevNight ? 'Moins' : 'Plus'} de cauchemars ${than} (${nightmares} contre ${prevNight}).` : `« ${list[0].label} » est le type le plus fréquent.`;
  return (
    <Card testID="mod-types">
      <ModuleHead title="Types de rêve" form={s.kind === '30' ? `comparé à ${s.prevName}` : 'avec la tendance'} />
      {!list.length ? (
        <Empty>Aucun type de rêve noté sur cette période.</Empty>
      ) : (
        <View style={{ gap: 6 }}>
          {list.map((t) => {
            const p = prev.find((x) => x.label === t.label)?.n ?? 0;
            const bad = dark.has(t.label);
            const color = bad ? '#c4708a' : '#9a85e0';
            const right =
              s.kind === '30' ? (
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Txt weight="semi" size={15}>
                    {t.n}
                  </Txt>
                  <Txt size={13} style={{ width: 70, color: t.n === p ? colors.faint : t.n > p === bad ? '#e39aa8' : '#7fc7a8' }}>
                    {t.n > p ? `▲ ${t.n - p}` : t.n < p ? `▼ ${p - t.n}` : '='}
                  </Txt>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Txt weight="semi" size={15}>
                    {t.n}
                  </Txt>
                  <Spark values={monthlySeries(s.cur, s.range, (d) => d.types.includes(t.label))} w={80} h={22} color={color} />
                </View>
              );
            return <HBar key={t.label} labelW={Math.min(170, w * 0.32)} label={t.label} value={t.n} max={max} color={color} right={right} onPress={() => s.open(titleOf(t.label, t.n), t.ids)} />;
          })}
        </View>
      )}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 8. Genre, ambiance, atmosphère
// =============================================================================================

export function GenreModule({ w }: W) {
  const s = useStats();
  const [tab, setTab] = useState<'genre' | 'ambiance' | 'atmo'>('genre');
  const list = countList(s.cur, (d) => (tab === 'genre' ? d.genres : d.ambiances), 8);
  const max = Math.max(1, ...list.map((t) => t.n));
  const atmo = ATMOSPHERE_LEVELS.map((a) => {
    const ds = s.cur.filter((d) => d.atmosphere === a.value);
    return { ...a, n: ds.length, ids: ids(ds) };
  });
  let body;
  if (tab === 'atmo')
    body = atmo.some((a) => a.n) ? (
      <View style={{ gap: 6 }}>
        <Columns height={130} items={atmo.map((a, i) => ({ key: String(a.value), value: a.n, color: ATMOSPHERE_COLORS[i], label: a.label, onPress: a.n ? () => s.open(titleOf(a.label, a.n), a.ids) : undefined }))} />
        <View style={{ height: 6, borderRadius: 3, flexDirection: 'row', overflow: 'hidden' }}>
          {ATMOSPHERE_COLORS.map((c) => (
            <View key={c} style={{ flex: 1, backgroundColor: c }} />
          ))}
        </View>
      </View>
    ) : (
      <Empty>Aucune atmosphère notée sur cette période.</Empty>
    );
  else
    body = list.length ? (
      <View style={{ gap: 6 }}>
        {list.map((t) => (
          <HBar key={t.label} label={t.label} labelW={Math.min(150, w * 0.32)} value={t.n} max={max} color={tab === 'ambiance' ? '#4fa3b5' : colors.accent} onPress={() => s.open(titleOf(t.label, t.n), t.ids)} />
        ))}
      </View>
    ) : (
      <Empty>{tab === 'genre' ? 'Aucun genre noté sur cette période.' : 'Aucune ambiance notée sur cette période.'}</Empty>
    );
  const topAtmo = atmo.reduce((a, b) => (b.n > a.n ? b : a));
  const phrase = tab === 'atmo' ? (topAtmo.n ? `Tes mondes rêvés sont le plus souvent « ${topAtmo.label.toLowerCase()} ».` : '') : list.length ? `${tab === 'genre' ? 'Le genre' : 'L’ambiance'} le plus fréquent : « ${list[0].label} ».` : '';
  return (
    <Card testID="mod-genre">
      <ModuleHead title="Genre, ambiance, atmosphère" right={<Pills value={tab} onChange={setTab} options={[{ value: 'genre', label: 'Genre' }, { value: 'ambiance', label: 'Ambiance' }, { value: 'atmo', label: 'Atmosphère' }]} strong testID="genre-tab" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 9. Météo et moment
// =============================================================================================

export function WeatherModule({ w }: W) {
  const s = useStats();
  const [cross, setCross] = useState('none');
  let body;
  let phrase = '';
  if (cross === 'none') {
    const weather = countList(s.cur, (d) => d.weather, 8);
    const wMax = Math.max(1, ...weather.map((x) => x.n));
    const moments = countList(s.cur, (d) => d.moments);
    const mMax = Math.max(1, ...moments.map((x) => x.n));
    body = (
      <View style={{ gap: 8 }}>
        {weather.length ? (
          weather.map((x) => {
            const o = optionFor(WEATHERS, x.label);
            return <HBar key={x.label} labelW={Math.min(170, w * 0.36)} label={<CatLabel cat={{ key: o.id, label: o.label, image: o.image }} />} value={x.n} max={wMax} color="#6f86c9" onPress={() => s.open(titleOf(o.label, x.n), x.ids)} />;
          })
        ) : (
          <Empty>Aucune météo notée sur cette période.</Empty>
        )}
        {moments.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {moments.map((x) => {
              const o = optionFor(TIMES_OF_DAY, x.label);
              return (
                <Pressable key={x.label} onPress={() => s.open(titleOf(o.label, x.n), x.ids)} style={({ hovered }: PressState) => [st.moment, hovered && { backgroundColor: colors.surfaceHover }]}>
                  {o.image ? <AppIcon name={o.image as AppIconName} size={36} /> : null}
                  <Txt muted size={14}>
                    {o.label}
                  </Txt>
                  <View style={{ height: 6, width: '100%', borderRadius: 3, backgroundColor: colors.surfaceHover }}>
                    <View style={{ height: 6, borderRadius: 3, width: `${(x.n / mMax) * 100}%`, backgroundColor: colors.accent }} />
                  </View>
                  <Txt weight="semi" size={15}>
                    {x.n}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
    if (weather.length) phrase = `La météo la plus fréquente : « ${optionFor(WEATHERS, weather[0].label).label.toLowerCase()} »` + (moments.length ? `, surtout « ${optionFor(TIMES_OF_DAY, moments[0].label).label.toLowerCase()} ».` : '.');
  } else {
    const rows = dimCategories(s.cur, 'meteo', 8);
    const m = crossMatrix(s.cur, 'meteo', rows, cross as DimKey);
    const onCell = (i: number, j: number) => s.open(`${m.rows[i].label} · ${m.cols[j].label}`, m.ids[i][j]);
    body = !m.total ? <Empty>Pas assez de rêves avec ces deux informations.</Empty> : cross === 'moment' ? <CrossTable m={m} onCell={onCell} testID="weather-table" /> : <BubbleMatrix m={m} onCell={onCell} testID="weather-bubbles" />;
    const link = strongestLink(m);
    phrase = link ? `Le ${link.col.label.toLowerCase()}, « ${link.row.label.toLowerCase()} » revient ${fmt1(link.lift)} fois plus souvent que d’habitude.` : '';
    if (cross === 'moment' && link) phrase = `« ${link.row.label} » et « ${link.col.label.toLowerCase()} » vont souvent ensemble.`;
  }
  return (
    <Card testID="mod-weather">
      <ModuleHead title="Météo et moment" form={cross === 'none' ? 'barres' : cross === 'moment' ? 'tableau croisé coloré' : 'bulles + écart à l’habitude'} ctl={<CrossPicker value={cross} onChange={setCross} options={[{ value: 'moment', label: 'moment' }, { value: 'jour', label: 'jour de la semaine' }]} testID="weather-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 10. Lieux et personnes
// =============================================================================================

export function PlacesPeopleModule({ w }: W) {
  const s = useStats();
  const p = placesPeople(s.cur, s.places, s.people, s.range);
  const two = w >= 480;
  const col = (icon: AppIconName, n: number, what: string, parts: { icon: AppIconName; text: string }[], bars: { n: number; color: string }[], top: { label: string; n: number; id: string }[], kind: 'place' | 'person', note: string) => (
    <View style={{ flex: 1, gap: 8, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <AppIcon name={icon} size={34} />
        <Text style={{ fontFamily: fonts.display, fontSize: 32, color: colors.text }}>{n}</Text>
        <Txt muted>{what}</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {parts.map((x) => (
          <View key={x.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppIcon name={x.icon} size={22} />
            <Txt muted size={15}>
              {x.text}
            </Txt>
          </View>
        ))}
      </View>
      <View style={{ height: 8, borderRadius: 4, flexDirection: 'row', overflow: 'hidden', backgroundColor: colors.surfaceHover }}>
        {bars.map((b, i) => (
          <View key={i} style={{ flex: b.n, backgroundColor: b.color }} />
        ))}
      </View>
      {top.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => s.open(t.label, s.cur.filter((d) => (kind === 'place' ? d.placeIds : d.peopleIds).includes(t.id)).map((d) => d.id))}
          style={({ hovered }: PressState) => [{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.borderSoft, borderStyle: 'dotted', paddingVertical: 2 }, hovered && { backgroundColor: colors.surfaceHover }]}
        >
          <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
            {t.label}
          </Txt>
          <Txt weight="semi" size={15}>
            {t.n}
          </Txt>
        </Pressable>
      ))}
      <Hint>{note}</Hint>
    </View>
  );
  return (
    <Card testID="mod-places">
      <ModuleHead title="Lieux et personnes" form="le détail viendra dans les onglets Lieux et Personnes" />
      {!s.cur.length ? (
        <Empty />
      ) : (
        <View style={{ flexDirection: two ? 'row' : 'column', gap: 16 }}>
          {col(
            'compte-lieux',
            p.places,
            'lieux visités',
            [
              { icon: 'lieu-reel', text: `${p.real} réels` },
              { icon: 'imaginaire', text: `${p.imaginary} imaginaires` },
              { icon: 'vehicule', text: `${p.vehicles} véhicules` },
            ],
            [
              { n: p.real, color: '#3f8fa8' },
              { n: p.imaginary + p.vehicles, color: '#b9a6f0' },
            ],
            p.topPlaces,
            'place',
            `${plural(p.newPlaces, 'nouveau lieu', 'nouveaux lieux')} sur la période`,
          )}
          {col(
            'compte-personnes',
            p.people,
            'personnes',
            [
              { icon: 'personne', text: `${p.peopleReal} réelles` },
              { icon: 'imaginaire', text: `${p.peopleImaginary} imaginaires` },
            ],
            [
              { n: p.peopleReal, color: '#3f8fa8' },
              { n: p.peopleImaginary, color: '#b9a6f0' },
            ],
            p.topPeople,
            'person',
            `${plural(p.noPerson, 'rêve', 'rêves')} sans personne, ${p.noPlace} sans lieu`,
          )}
        </View>
      )}
      <Phrase>{p.topPlaces[0] ? `« ${p.topPlaces[0].label} » est ton lieu le plus rêvé (${plural(p.topPlaces[0].n, 'rêve', 'rêves')}).` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 11. Récits
// =============================================================================================

const WORD_HEADS = ['0 mot', '150', '300', '450', '600 +'].map((label) => ({ label }));

export function StoriesModule({ w }: W) {
  const s = useStats();
  const [cross, setCross] = useState('none');
  const st2 = storyStats(s.cur);
  const book = useChrome().book;
  const max = Math.max(1, ...st2.buckets.map((b) => b.n));
  const rows = cross === 'jour' ? crossMean(s.cur, 'jour', 'mots', 7) : [];
  const words = (v: number) => `${Math.round(v * 150)} mots`;
  let body;
  if (cross === 'jour') body = rows.length ? <MeanView rows={rows} max={4} heads={WORD_HEADS} color={() => '#b59a7a'} label={words} onRow={(r) => s.open(titleOf(r.cat.label, r.n), r.ids)} testID="stories-mean" /> : <Empty>Aucun récit écrit sur cette période.</Empty>;
  else
    body = (
      <View style={{ flexDirection: w >= 520 ? 'row' : 'column', gap: 18, alignItems: w >= 520 ? 'flex-end' : 'stretch' }}>
        <View style={{ flex: 1, gap: 6 }}>
          <SmallCaps>LONGUEUR DES RÉCITS</SmallCaps>
          <Columns height={95} items={st2.buckets.map((b, i) => ({ key: String(i), value: b.n, color: '#b59a7a', label: LENGTH_BUCKETS[i].replace(' mots', '').replace(' et +', ' +'), onPress: b.n ? () => s.open(titleOf(b.label, b.n), b.ids) : undefined }))} />
          <Txt muted size={15}>
            Médiane : <Txt weight="semi" size={15}>{st2.median} mots</Txt>
            {st2.longest ? ` · le plus long : ${st2.longest.words} mots${st2.longest.title ? `, « ${st2.longest.title} »` : ''}` : ''}
          </Txt>
        </View>
        <Pressable onPress={() => st2.completed && s.open('Notes rapides complétées', st2.completedIds)} style={[st.tile, book && { minWidth: 0, padding: 12, gap: 6 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppIcon name="completer" size={30} />
            <SmallCaps>NOTES RAPIDES COMPLÉTÉES</SmallCaps>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: book ? 26 : 32, color: colors.text }}>{st2.completed}</Text>
            <Txt muted>sur {st2.quickTotal}</Txt>
          </View>
          <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceHover }}>
            <View style={{ height: 8, width: `${st2.quickTotal ? (st2.completed / st2.quickTotal) * 100 : 0}%`, backgroundColor: '#7b5fcb' }} />
          </View>
          <Hint>{st2.avgDelayDays !== null ? `complétées en moyenne ${fmt1(st2.avgDelayDays)} jour${st2.avgDelayDays >= 2 ? 's' : ''} après` : 'aucune note complétée pour l’instant'}</Hint>
        </Pressable>
      </View>
    );
  const phrase = cross === 'jour' ? meanPhrase(rows, 'tes récits sont les plus longs', 'les plus courts', words) : st2.median ? `La moitié de tes récits font moins de ${st2.median} mots.` : '';
  return (
    <Card testID="mod-stories">
      <ModuleHead title="Récits" form={cross === 'jour' ? 'longueur moyenne par jour' : undefined} ctl={<CrossPicker value={cross} onChange={setCross} options={[{ value: 'jour', label: 'jour de la semaine' }]} testID="stories-cross" />} />
      {body}
      <Phrase>{phrase}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 12. Médias
// =============================================================================================

export function MediaModule({ w }: W) {
  const s = useStats();
  const m = mediaStats(s.cur);
  const min = Math.round(m.voiceMs / 60000);
  const voiceTime = min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
  // Livre : les trois tuiles restent sur une ligne (plus petites).
  const book = useChrome().book;
  const tile = (icon: AppIconName, n: number, label: string, sub: string) => (
    <View style={[st.tile, { flex: 1, alignItems: 'center', minWidth: 120 }, book && { minWidth: 0, padding: 10, gap: 4 }]}>
      <AppIcon name={icon} size={book ? 30 : 40} />
      <Text style={{ fontFamily: fonts.display, fontSize: book ? 24 : 30, color: colors.text }}>{n}</Text>
      <Txt muted size={book ? 14 : 15} style={book && { textAlign: 'center' }}>
        {label}
      </Txt>
      {book ? (
        <Txt faint size={12} style={{ textAlign: 'center' }}>
          {sub}
        </Txt>
      ) : (
        <Hint>{sub}</Hint>
      )}
    </View>
  );
  return (
    <Card testID="mod-media">
      <ModuleHead title="Médias" />
      <View style={{ flexDirection: 'row', flexWrap: book ? 'nowrap' : 'wrap', gap: book ? 8 : 10 }}>
        {tile('micro', m.voice, 'notes vocales', `${voiceTime} au total`)}
        {tile('image', m.images, 'images', 'dessins, photos')}
        {tile('musique', m.other, 'autres médias', 'musiques, liens, vidéos')}
      </View>
      <Pressable onPress={() => m.withMediaIds.length && s.open('Rêves avec un média', m.withMediaIds)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceHover }}>
          <View style={{ height: 8, width: `${m.withMediaPct}%`, backgroundColor: colors.accent }} />
        </View>
        <Txt muted size={15}>
          {m.withMediaPct} % des rêves ont au moins un média
        </Txt>
      </Pressable>
      <Phrase>{m.voice ? `${plural(m.voice, 'note vocale', 'notes vocales')} enregistrée${m.voice > 1 ? 's' : ''}, ${voiceTime} en tout.` : ''}</Phrase>
    </Card>
  );
}

// =============================================================================================
// 13. Quand tu notes tes rêves
// =============================================================================================

export function RhythmModule({ w }: W) {
  const s = useStats();
  const r = rhythmStats(s.cur);
  const book = useChrome().book;
  const side = w >= 900;
  // Livre : « jour de la semaine » et « noté quand ? » côte à côte sous les heures.
  const pair = !side && book && w >= 400;
  const gMax = Math.max(1, ...r.grid.flat());
  const wMax = Math.max(1, ...r.weekdays);
  const peak = (() => {
    let best = { wd: 0, h: 0, n: 0 };
    r.grid.forEach((row, wd) => row.forEach((n, h) => n > best.n && (best = { wd, h, n })));
    return best;
  })();
  return (
    <Card testID="mod-rhythm">
      <ModuleHead big title="Quand tu notes tes rêves" form={s.kind === '30' ? 'code-barres des heures' : 'heure × jour de la semaine'} />
      {!s.cur.length ? (
        <Empty />
      ) : (
        <View style={{ flexDirection: side ? 'row' : 'column', gap: book ? 18 : 28 }}>
          <View style={{ flex: side ? 2 : undefined, gap: 6, minWidth: 0 }}>
            <SmallCaps>HEURE DE NOTATION</SmallCaps>
            {s.kind === '30' ? (
              <Barcode hours={r.hours} w={side ? w * 0.45 : w} />
            ) : (
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', gap: 2, paddingLeft: 36 }}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <Text key={h} style={[st.tiny, { flex: 1 }]} numberOfLines={1}>
                      {h % 6 === 0 ? `${h} h` : ''}
                    </Text>
                  ))}
                </View>
                {r.grid.map((row, wd) => (
                  <View key={wd} style={{ flexDirection: 'row', gap: 2, alignItems: 'center' }}>
                    <Text style={[st.tiny, { width: 34 }]}>{WEEKDAYS_SHORT[wd]}</Text>
                    {row.map((n, h) => (
                      <View key={h} style={{ flex: 1, height: 18, borderRadius: 3, backgroundColor: n ? `rgba(212,143,82,${(0.15 + (n / gMax) * 0.85).toFixed(2)})` : EMPTY_CELL }} />
                    ))}
                  </View>
                ))}
              </View>
            )}
          </View>
          <Pair on={pair}>
          <View style={{ flex: side || pair ? 1 : undefined, gap: 6 }}>
            <SmallCaps>JOUR DE LA SEMAINE</SmallCaps>
            <Columns height={90} max={wMax} items={r.weekdays.map((n, i) => ({ key: String(i), value: n, color: i >= 5 ? colors.accent : '#7b5fcb', label: ['L', 'M', 'M', 'J', 'V', 'S', 'D'][i], onPress: n ? () => s.open(`Rêves du ${WEEKDAYS_LONG[i]}`, s.cur.filter((d) => new Date(Date.parse(d.date + 'T00:00:00Z')).getUTCDay() === (i + 1) % 7).map((d) => d.id)) : undefined }))} />
          </View>
          <View style={{ flex: side || pair ? 1 : undefined, gap: 8 }}>
            <SmallCaps>NOTÉ QUAND ?</SmallCaps>
            <View style={{ height: 28, borderRadius: 8, overflow: 'hidden', flexDirection: 'row' }}>
              <View style={{ flex: r.same || 0.0001, backgroundColor: colors.accent }} />
              <View style={{ flex: r.next || 0.0001, backgroundColor: '#7b5fcb' }} />
              <View style={{ flex: r.later || 0.0001, backgroundColor: '#4a4278' }} />
            </View>
            <Legend items={[{ color: colors.accent, label: `le jour même · ${r.same} %` }, { color: '#7b5fcb', label: `le lendemain · ${r.next} %` }, { color: '#4a4278', label: `plus tard · ${r.later} %` }]} />
            <Hint>Comparaison entre la date du rêve et le jour où il a été écrit.</Hint>
          </View>
          </Pair>
        </View>
      )}
      <Phrase>{peak.n ? `Tu notes le plus souvent le ${WEEKDAYS_LONG[peak.wd]} vers ${peak.h} h ; ${r.same} % de tes rêves sont écrits le jour même.` : ''}</Phrase>
    </Card>
  );
}

/** Deux blocs côte à côte (`on`), sinon l'un sous l'autre comme avant. */
function Pair(props: { on: boolean; children: ReactNode }) {
  return props.on ? <View style={{ flexDirection: 'row', gap: 20 }}>{props.children}</View> : <>{props.children}</>;
}

export { eachMonth };

// =============================================================================================
// Chiffres clés (« en bref ») : sur la couverture du livre, deux par ligne, centrés.
// =============================================================================================

export function DreamKpis() {
  const s = useStats();
  const cover = useChrome().book;
  // Couverture du téléphone : chiffres un peu plus petits.
  const small = cover && s.phone;
  const t = totals(s.cur);
  const pt = s.prev ? totals(s.prevDreams) : null;
  const delta = (a: number, b: number | undefined, f: (v: number) => string = String) =>
    b === undefined ? { text: s.kind === 'all' ? `depuis ${periodLabel('all', s.range).slice(7)}` : '', color: colors.faint } : { text: `${a > b ? `▲ ${f(a - b)}` : a < b ? `▼ ${f(b - a)}` : '='} vs ${s.prevName}`, color: a > b ? '#7fc7a8' : a < b ? '#e39aa8' : colors.faint };
  const spark = sparkSeries(s.cur, s.range, s.kind, s.today);
  const smax = Math.max(1, ...spark);
  const pts = spark.map((v, i) => `${spark.length <= 1 ? 0 : (i / (spark.length - 1)) * 120},${24 - (v / smax) * 20}`).join(' ');
  const lvl = t.avgMood !== null ? Math.round(t.avgMood) : null;
  const dn = delta(t.n, pt?.n);
  const dl = delta(t.lucid, pt?.lucid);
  const dm = t.avgMood !== null && pt?.avgMood != null ? delta(Math.round(t.avgMood * 10), Math.round(pt.avgMood * 10), (v) => fmt1(v / 10)) : null;
  const streak = currentStreak(s.all, s.today);
  const last10 = Array.from({ length: 10 }, (_, i) => addDays(s.today, i - 9));
  const days = new Set(s.all.map((d) => d.date));
  const row = [kp.row, cover && { justifyContent: 'center' as const }];
  const tile = (label: string, children: ReactNode) => (
    <View style={cover ? [COVER_TILE, small && { paddingVertical: 10, paddingHorizontal: 8 }] : [kp.tile, { minWidth: s.phone ? 150 : 180 }]}>
      <Text style={[kp.caps, cover && { textAlign: 'center' }, small && { fontSize: 11, letterSpacing: 1 }]}>{label}</Text>
      {children}
    </View>
  );
  return (
    <View style={[kp.tiles, cover && { justifyContent: 'center' }]} testID="stats-kpis">
      {tile(
        'RÊVES NOTÉS',
        <>
          <View style={row}>
            <AppIcon name="stat-reves-notes" size={small ? 26 : 34} />
            <Text style={[kp.big, small && { fontSize: 30 }]}>{t.n}</Text>
            <Txt size={15} style={{ color: dn.color }}>
              {dn.text}
            </Txt>
          </View>
          <Svg width="100%" height={26} viewBox="0 0 120 26" preserveAspectRatio="none">
            <Polyline points={pts} fill="none" stroke={colors.accent} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </Svg>
        </>,
      )}
      {tile(
        'COMPLETS · NOTES',
        <>
          <View style={row}>
            <AppIcon name="lune-crepuscule" size={small ? 20 : 26} />
            <Text style={[kp.mid, small && { fontSize: 22 }]}>{t.full}</Text>
            <AppIcon name="lune-contour" size={small ? 20 : 26} />
            <Text style={[kp.mid, small && { fontSize: 22 }]}>{t.quick}</Text>
          </View>
          <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceHover, alignSelf: 'stretch' }}>
            <View style={{ flex: t.full, backgroundColor: '#7b5fcb' }} />
            <View style={{ flex: t.quick, backgroundColor: colors.accent }} />
          </View>
        </>,
      )}
      {tile(
        'HUMEUR MOYENNE',
        lvl !== null ? (
          <>
            <View style={row}>
              <AppIcon name={MOOD_LEVEL_IMAGES[lvl] as AppIconName} size={small ? 30 : 40} />
              <Text style={[kp.mid, small && { fontSize: 22 }]}>{MOOD_GRID[lvl].label}</Text>
            </View>
            <Txt size={14} style={[{ color: dm?.color ?? colors.faint }, cover && { textAlign: 'center' }]}>
              moyenne {fmt1(t.avgMood!)} / 5{dm ? ` · ${dm.text}` : ''}
            </Txt>
          </>
        ) : (
          <Txt faint>—</Txt>
        ),
      )}
      {tile(
        'RÊVES LUCIDES',
        <>
          <View style={row}>
            <AppIcon name="lucidite-b-3" size={small ? 28 : 38} />
            <Text style={[kp.big, small && { fontSize: 30 }]}>{t.lucid}</Text>
            <Txt muted size={15}>
              soit {t.n ? Math.round((t.lucid / t.n) * 100) : 0} %
            </Txt>
          </View>
          <Txt size={15} style={{ color: dl.color }}>
            {dl.text}
          </Txt>
        </>,
      )}
      {tile(
        'CHAÎNE DE JOURS',
        <>
          <View style={row}>
            <AppIcon name="stat-chaine" size={small ? 26 : 34} />
            <Text style={[kp.big, small && { fontSize: 30 }]}>{streak}</Text>
            <Txt muted size={15}>
              jour{streak > 1 ? 's' : ''} d'affilée
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            {last10.map((d) => (
              <View key={d} style={days.has(d) ? { width: 11, height: 11, borderRadius: 6, backgroundColor: '#7fc7a8' } : { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.border }} />
            ))}
          </View>
          <Txt faint size={14} style={cover && { textAlign: 'center' }}>
            record sur la période : {bestStreak(s.cur, s.range)} jours
          </Txt>
        </>,
      )}
    </View>
  );
}

const kp = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  caps: { color: colors.faint, fontFamily: fonts.body, fontSize: 13, letterSpacing: 1.5 },
  big: { color: colors.text, fontFamily: fonts.display, fontSize: 38 },
  mid: { color: colors.text, fontFamily: fonts.display, fontSize: 28 },
});

const st = StyleSheet.create({
  tiny: { color: colors.faint, fontFamily: fonts.body, fontSize: 12 },
  frieze: { flex: 1, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  moment: { flex: 1, minWidth: 90, alignItems: 'center', gap: 4, padding: 8, borderRadius: 12, backgroundColor: colors.surface },
  tile: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: colors.surface, minWidth: 200 },
});
