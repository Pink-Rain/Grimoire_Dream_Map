/** Dessins réutilisés par les modules de statistiques. */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import {
  LUCIDITY_COLORS,
  MOOD_COLORS,
  type Cat,
  type CrossMatrix,
  type DayInfo,
  type LevelMatrix,
  type MeanRow,
} from '../../stats/dreamStats';
import { addDays, dayMs, DAY_MS, eachDay, MONTHS_SHORT, monthEnd, msDay, weekday, ymd, type DateRange } from '../../stats/periods';
import { AppIcon, type AppIconName } from '../AppIcon';
import { Txt, type PressState } from '../components';
import { colors, fonts } from '../theme';
import { Legend, Pills, fmt1 } from './kit';

export const EMPTY_CELL = '#1f1b3d';

/** Icône d'une catégorie (si dessinée), sinon une pastille de couleur. */
export function CatMark(props: { cat: Cat; size?: number }) {
  const s = props.size ?? 24;
  if (props.cat.image) return <AppIcon name={props.cat.image as AppIconName} size={s} />;
  if (props.cat.hex) return <View style={{ width: s * 0.66, height: s * 0.66, borderRadius: s, backgroundColor: props.cat.hex }} />;
  return null;
}

export function CatLabel(props: { cat: Cat; size?: number }) {
  return (
    <View style={styles.catLabel}>
      <CatMark cat={props.cat} size={props.size} />
      <Txt size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
        {props.cat.label}
      </Txt>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Calendrier thermique (semaines en colonnes, jours en lignes)
// ---------------------------------------------------------------------------------------------

export function ThermCalendar<T extends { n: number } = DayInfo>(props: { range: DateRange; today: string; days: Map<string, T>; colorOf: (d: T | undefined) => string; w: number; onDay: (d: T) => void; testID?: string; unit?: string }) {
  const start = addDays(props.range.start, -weekday(props.range.start));
  const end = addDays(props.range.end, 6 - weekday(props.range.end));
  const weeks: string[][] = [];
  for (let t = dayMs(start); t <= dayMs(end); t += 7 * DAY_MS) weeks.push(Array.from({ length: 7 }, (_, i) => msDay(t + i * DAY_MS)));
  const labelW = 34;
  const gap = 3;
  const cell = Math.max(6, Math.min(28, Math.floor((props.w - labelW - gap * (weeks.length - 1)) / weeks.length)));
  const labels = weeks
    .map((wk, wi) => {
      const first = wk.find((d) => d >= props.range.start && d <= props.range.end && ymd(d).d === 1);
      return first ? { wi, text: MONTHS_SHORT[ymd(first).m] } : null;
    })
    .filter((x): x is { wi: number; text: string } => !!x);
  return (
    <View style={{ flexDirection: 'row', gap }} testID={props.testID}>
      <View style={{ width: labelW, paddingTop: 18, gap }}>
        {['lun.', '', 'mer.', '', 'ven.', '', 'dim.'].map((l, i) => (
          <Text key={i} style={[styles.tiny, { height: cell, lineHeight: cell }]}>
            {l}
          </Text>
        ))}
      </View>
      <View>
        <View style={{ height: 15, marginBottom: gap }}>
          {labels.map((l) => (
            <Text key={l.wi} style={[styles.tiny, { position: 'absolute', left: l.wi * (cell + gap), width: 60 }]} numberOfLines={1}>
              {l.text}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap }}>
          {weeks.map((wk, wi) => (
            <View key={wi} style={{ width: cell, gap }}>
              {wk.map((day) => {
                const out = day < props.range.start || day > props.range.end;
                const future = day > props.today;
                const info = props.days.get(day);
                if (out) return <View key={day} style={{ width: cell, height: cell }} />;
                if (future) return <View key={day} style={[styles.cell, { width: cell, height: cell, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border }]} />;
                return (
                  <Pressable
                    key={day}
                    disabled={!info}
                    onPress={() => info && props.onDay(info)}
                    accessibilityLabel={`${day}${info ? ` : ${info.n} ${props.unit ?? 'rêve(s)'}` : ''}`}
                    style={[styles.cell, { width: cell, height: cell, backgroundColor: props.colorOf(info) }]}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** L'année en pixels : 12 lignes (mois) × 31 colonnes (jours). */
export function YearPixels<T extends { n: number } = DayInfo>(props: { year: number; today: string; days: Map<string, T>; colorOf: (d: T | undefined) => string; w: number; onDay: (d: T) => void }) {
  const labelW = 44;
  const gap = 3;
  const cell = Math.max(6, Math.min(26, Math.floor((props.w - labelW - gap * 30) / 31)));
  return (
    <View style={{ gap }}>
      <View style={{ flexDirection: 'row', gap, paddingLeft: labelW }}>
        {Array.from({ length: 31 }, (_, i) => (
          <Text key={i} style={[styles.tiny, { width: cell, textAlign: 'center' }]}>
            {[1, 5, 10, 15, 20, 25, 31].includes(i + 1) ? i + 1 : ''}
          </Text>
        ))}
      </View>
      {MONTHS_SHORT.map((ml, m) => {
        const last = ymd(monthEnd(props.year, m)).d;
        return (
          <View key={m} style={{ flexDirection: 'row', gap, alignItems: 'center' }}>
            <Text style={[styles.small, { width: labelW - gap }]}>{ml}</Text>
            {Array.from({ length: 31 }, (_, i) => {
              const day = `${props.year}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
              if (i + 1 > last) return <View key={i} style={{ width: cell, height: cell }} />;
              if (day > props.today) return <View key={i} style={[styles.cell, { width: cell, height: cell, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border }]} />;
              const info = props.days.get(day);
              return <Pressable key={i} disabled={!info} onPress={() => info && props.onDay(info)} style={[styles.cell, { width: cell, height: cell, backgroundColor: props.colorOf(info) }]} />;
            })}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Barres
// ---------------------------------------------------------------------------------------------

/** Colonnes verticales avec une valeur au-dessus et un libellé (ou une icône) dessous. */
export function Columns(props: {
  items: { key: string; value: number; color: string; label?: string; image?: string; top?: string; dashed?: boolean; onPress?: () => void }[];
  height: number;
  max?: number;
  iconSize?: number;
}) {
  const max = Math.max(1, props.max ?? Math.max(...props.items.map((i) => i.value)));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {props.items.map((it) => (
        <Pressable key={it.key} onPress={it.onPress} disabled={!it.onPress} style={({ hovered }: PressState) => [styles.colItem, hovered && it.onPress && { backgroundColor: colors.surfaceHover }]}>
          <Txt weight="semi" size={14}>
            {it.top ?? (it.value || '')}
          </Txt>
          <View
            style={[
              { width: '70%', height: Math.max(it.value ? 3 : 0, (it.value / max) * props.height), borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: it.color },
              it.dashed && { height: 6, backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
            ]}
          />
          {it.image ? <AppIcon name={it.image as AppIconName} size={props.iconSize ?? 30} /> : null}
          {!!it.label && (
            <Txt faint size={12} numberOfLines={1}>
              {it.label}
            </Txt>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** Une ligne « libellé — barre — nombre ». */
export function HBar(props: { label: ReactNode; value: number; max: number; color: string; right?: ReactNode; onPress?: () => void; labelW?: number }) {
  return (
    <Pressable onPress={props.onPress} disabled={!props.onPress} style={({ hovered }: PressState) => [styles.hbar, hovered && props.onPress && { backgroundColor: colors.surfaceHover }]}>
      <View style={{ width: props.labelW ?? 150 }}>{typeof props.label === 'string' ? <Txt size={15}>{props.label}</Txt> : props.label}</View>
      <View style={styles.track}>
        <View style={{ width: `${props.max ? (props.value / props.max) * 100 : 0}%`, height: '100%', borderRadius: 7, backgroundColor: props.color }} />
      </View>
      <View style={{ minWidth: 30, alignItems: 'flex-end' }}>{props.right ?? <Txt weight="semi" size={15}>{props.value}</Txt>}</View>
    </Pressable>
  );
}

export function Spark(props: { values: number[]; w: number; h: number; color: string }) {
  const max = Math.max(1, ...props.values);
  const n = props.values.length;
  const pts = props.values.map((v, i) => `${n <= 1 ? 0 : (i / (n - 1)) * props.w},${props.h - 2 - (v / max) * (props.h - 4)}`).join(' ');
  return (
    <Svg width={props.w} height={props.h}>
      <Polyline points={pts} fill="none" stroke={props.color} strokeWidth={2} />
    </Svg>
  );
}

// ---------------------------------------------------------------------------------------------
// Croisements
// ---------------------------------------------------------------------------------------------

/** Vue « moyenne » : un rond (la moyenne) et un trait clair (la moitié des rêves) par ligne. */
export function MeanView(props: {
  rows: MeanRow[];
  max: number;
  heads: { image?: string; label: string }[];
  color: (avg: number) => string;
  label: (avg: number) => string;
  onRow: (r: MeanRow) => void;
  testID?: string;
  /** Bas de l'échelle (0 par défaut). */
  min?: number;
  /** « rêve » / « rêves » par défaut ; « nuit » / « nuits » pour le sommeil. */
  unit?: [string, string];
}) {
  const labelW = 170;
  const lo = props.min ?? 0;
  const span = Math.max(1e-6, props.max - lo);
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - lo) / span) * 100));
  const [one, many] = props.unit ?? ['rêve', 'rêves'];
  return (
    <View style={{ gap: 6 }} testID={props.testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: labelW }} />
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between' }}>
          {props.heads.map((h, i) => (
            <View key={i} style={{ width: 28, alignItems: 'center', overflow: 'visible' }}>
              {h.image ? <AppIcon name={h.image as AppIconName} size={26} /> : <Text style={[styles.tiny, { width: 60, textAlign: 'center' }]}>{h.label}</Text>}
            </View>
          ))}
        </View>
        <Text style={[styles.tiny, { width: 110, paddingLeft: 12 }]}>moyenne · {many}</Text>
      </View>
      {props.rows.map((r) => (
        <Pressable key={r.cat.key} onPress={() => props.onRow(r)} style={({ hovered }: PressState) => [{ flexDirection: 'row', alignItems: 'center', borderRadius: 10 }, hovered && { backgroundColor: colors.surfaceHover }]} testID="mean-row">
          <View style={{ width: labelW }}>
            <CatLabel cat={r.cat} />
          </View>
          <View style={{ flex: 1, height: 38, marginHorizontal: 14, justifyContent: 'center' }}>
            <View style={{ height: 2, backgroundColor: colors.border }} />
            <View style={{ position: 'absolute', height: 8, top: 15, borderRadius: 4, backgroundColor: 'rgba(212,143,82,0.45)', left: `${pos(r.q1)}%`, width: `${Math.max(1.5, pos(r.q3) - pos(r.q1))}%` }} />
            <View style={{ position: 'absolute', top: 9, marginLeft: -10, left: `${pos(r.avg)}%`, width: 20, height: 20, borderRadius: 10, backgroundColor: props.color(r.avg), borderWidth: 2, borderColor: colors.text }} />
          </View>
          <View style={{ width: 110, paddingLeft: 12 }}>
            <Txt weight="semi" size={14} numberOfLines={1}>
              {props.label(r.avg)}
            </Txt>
            <Txt faint size={12}>
              {r.n} {r.n > 1 ? many : one}
            </Txt>
          </View>
        </Pressable>
      ))}
      <Txt faint size={13}>
        Le rond = la moyenne ; le trait clair = où se trouve la moitié de ces {many}.
      </Txt>
    </View>
  );
}

function Grid(props: { m: CrossMatrix; cell: (i: number, j: number) => ReactNode; labelW?: number }) {
  const lw = props.labelW ?? 140;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ width: lw }} />
        {props.m.cols.map((c) => (
          <View key={c.key} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <CatMark cat={c} size={24} />
            <Text style={[styles.tiny, { textAlign: 'center' }]} numberOfLines={2}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
      {props.m.rows.map((r, i) => (
        <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: lw }}>
            <CatLabel cat={r} size={22} />
          </View>
          {props.m.cols.map((c, j) => (
            <View key={c.key} style={{ flex: 1, alignItems: 'center' }}>
              {props.cell(i, j)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Bulles en matrice : taille = nombre de rêves, couleur = écart à l'habitude (ou humeur, ou lucidité). */
export function BubbleMatrix(props: { m: CrossMatrix; onCell: (i: number, j: number) => void; testID?: string }) {
  const [by, setBy] = useState<'habit' | 'mood' | 'luc'>('habit');
  const max = Math.max(1, ...props.m.counts.flat());
  return (
    <View style={{ gap: 10 }} testID={props.testID}>
      <Pills label="Colorer les ronds par" value={by} onChange={setBy} options={[{ value: 'habit', label: 'écart à l’habitude' }, { value: 'mood', label: 'humeur' }, { value: 'luc', label: 'lucidité' }]} testID="bubble-color" />
      <Grid
        m={props.m}
        cell={(i, j) => {
          const c = props.m.counts[i][j];
          const size = c ? 10 + 26 * Math.sqrt(c / max) : 4;
          const lift = props.m.lift[i][j];
          let style: object;
          if (!c) style = { backgroundColor: colors.border };
          else if (by === 'mood') style = { backgroundColor: props.m.mood[i][j] !== null ? MOOD_COLORS[Math.round(props.m.mood[i][j]!)] : '#6f6890' };
          else if (by === 'luc') style = { backgroundColor: props.m.luc[i][j] !== null ? LUCIDITY_COLORS[Math.round(props.m.luc[i][j]!)] : '#6f6890' };
          else style = lift > 1.3 ? { backgroundColor: '#e8a96c' } : lift < 0.75 ? { borderWidth: 2, borderColor: '#9aa6e0' } : { backgroundColor: '#6f6890' };
          return (
            <Pressable disabled={!c} onPress={() => props.onCell(i, j)} style={{ height: 42, width: '100%', alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${props.m.rows[i].label} · ${props.m.cols[j].label} : ${c} rêves`} testID="bubble">
              <View style={[{ width: size, height: size, borderRadius: size / 2 }, style]} />
            </Pressable>
          );
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <Txt faint size={13}>
          Taille = nombre de rêves.
        </Txt>
        {by === 'habit' ? (
          <Legend items={[{ color: '#e8a96c', label: 'plus souvent que d’habitude', round: true }, { color: '#6f6890', label: 'comme d’habitude', round: true }, { color: '#9aa6e0', label: 'moins souvent (rond vide)', ring: true }]} />
        ) : by === 'mood' ? (
          <Legend items={[0, 2, 4, 5].map((l) => ({ color: MOOD_COLORS[l], label: ['Horrible', '', 'Mitigé', '', 'Bien', 'Excellente'][l], round: true }))} />
        ) : (
          <Legend items={[0, 2, 4, 5].map((l) => ({ color: LUCIDITY_COLORS[l], label: ['pas lucide', '', 'je savais', '', 'beaucoup de contrôle', 'contrôle total'][l], round: true }))} />
        )}
      </View>
    </View>
  );
}

/** Tableau croisé coloré : le nombre de rêves dans chaque case. */
export function CrossTable(props: { m: CrossMatrix; onCell: (i: number, j: number) => void; testID?: string }) {
  const max = Math.max(1, ...props.m.counts.flat());
  return (
    <View testID={props.testID}>
      <Grid
        m={props.m}
        cell={(i, j) => {
          const c = props.m.counts[i][j];
          const a = c / max;
          return (
            <Pressable disabled={!c} onPress={() => props.onCell(i, j)} style={{ height: 40, width: '94%', borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c ? `rgba(212,143,82,${(0.12 + a * 0.83).toFixed(2)})` : 'rgba(212,143,82,0.05)' }}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: a > 0.5 ? colors.accentText : colors.text }}>{c || ''}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const RIBBON_COLORS = ['#d2a64b', '#d48f52', '#4fa3b5', '#5f9a6a', '#8f7fae', '#6f86c9', '#a34d6d', '#5d6fa8', '#c4708a', '#7fc7a8'];

/** Catégories parallèles : des rubans relient chaque ligne (à gauche) aux colonnes (à droite). */
export function Ribbons(props: { m: CrossMatrix; w: number; onRow: (i: number) => void; leftName: string; rightName: string; testID?: string }) {
  const { m } = props;
  const H = Math.max(220, Math.min(380, 34 * Math.max(m.rows.length, m.cols.length)));
  const W = Math.max(300, props.w);
  const x0 = W * 0.3;
  const x1 = W * 0.7;
  const pad = 8;
  const gap = 6;
  const total = Math.max(1, m.total);
  const sc = (H - 2 * pad - gap * (Math.max(m.rows.length, m.cols.length) - 1)) / total;
  const ly: number[] = [];
  const ry: number[] = [];
  let y = pad;
  m.rowTotals.forEach((v) => {
    ly.push(y);
    y += v * sc + gap;
  });
  y = pad;
  m.colTotals.forEach((v) => {
    ry.push(y);
    y += v * sc + gap;
  });
  const lo = [...ly];
  const ro = [...ry];
  const mid = (x0 + x1) / 2;
  const paths = m.rows.map((_, i) => {
    let d = '';
    m.cols.forEach((__, j) => {
      const h = m.counts[i][j] * sc;
      if (h < 0.3) return;
      const a0 = lo[i];
      const a1 = lo[i] + h;
      const b0 = ro[j];
      const b1 = ro[j] + h;
      d += `M${x0},${a0}C${mid},${a0} ${mid},${b0} ${x1},${b0}L${x1},${b1}C${mid},${b1} ${mid},${a1} ${x0},${a1}Z`;
      lo[i] += h;
      ro[j] += h;
    });
    return d;
  });
  const col = (i: number) => m.rows[i].hex ?? RIBBON_COLORS[i % RIBBON_COLORS.length];
  return (
    <View style={{ gap: 6 }} testID={props.testID}>
      <Svg width={W} height={H}>
        {paths.map((d, i) => (d ? <Path key={i} d={d} fill={col(i)} fillOpacity={0.45} onPress={() => props.onRow(i)} /> : null))}
        {m.rows.map((r, i) => (
          <G key={r.key}>
            <Path d={`M${x0 - 10},${ly[i]}h10v${Math.max(1, m.rowTotals[i] * sc)}h-10Z`} fill={col(i)} />
            <SvgText x={x0 - 16} y={ly[i] + (m.rowTotals[i] * sc) / 2 + 4} fontSize={13} fill={colors.text} textAnchor="end" fontFamily={fonts.body}>
              {`${r.label} · ${m.rowTotals[i]}`}
            </SvgText>
          </G>
        ))}
        {m.cols.map((c, j) => (
          <G key={c.key}>
            <Path d={`M${x1},${ry[j]}h10v${Math.max(1, m.colTotals[j] * sc)}h-10Z`} fill={colors.muted} />
            <SvgText x={x1 + 16} y={ry[j] + (m.colTotals[j] * sc) / 2 + 4} fontSize={13} fill={colors.muted} fontFamily={fonts.body}>
              {`${c.label} · ${m.colTotals[j]}`}
            </SvgText>
          </G>
        ))}
      </Svg>
      <Txt faint size={13}>
        Chaque ruban relie {props.leftName} à {props.rightName} ; plus il est épais, plus il y a de rêves.
      </Txt>
    </View>
  );
}

/** Lucidité (colonnes 0 → 5) × clarté ou jour de la semaine (lignes), colorée par le nombre ou l'humeur. */
export function LevelMatrixView(props: { m: LevelMatrix; onCell: (i: number, l: number) => void; rowLabel: string; testID?: string }) {
  const [by, setBy] = useState<'count' | 'mood'>('count');
  const max = Math.max(1, ...props.m.counts.flat());
  const rowIsImage = !!props.m.rows[0]?.image;
  const lw = rowIsImage ? 48 : 90;
  return (
    <View style={{ gap: 8 }} testID={props.testID}>
      <View style={{ alignSelf: 'flex-end' }}>
        <Pills label="Colorer par" value={by} onChange={setBy} options={[{ value: 'count', label: 'nombre' }, { value: 'mood', label: 'humeur' }]} testID="lucmatrix-color" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[styles.tiny, { width: lw, textAlign: 'center' }]}>{props.rowLabel}</Text>
        {[0, 1, 2, 3, 4, 5].map((l) => (
          <View key={l} style={{ flex: 1, alignItems: 'center' }}>
            <AppIcon name={`lucidite-b-${l}` as AppIconName} size={28} />
          </View>
        ))}
      </View>
      {props.m.rows.map((r, i) => (
        <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: lw - 4, alignItems: rowIsImage ? 'center' : 'flex-start' }}>{rowIsImage ? <AppIcon name={r.image as AppIconName} size={28} /> : <Txt size={14}>{r.label}</Txt>}</View>
          {props.m.counts[i].map((c, l) => {
            const a = Math.min(0.95, c / max);
            const mood = props.m.mood[i][l];
            const s = c ? 14 + (c / max) * 24 : 0;
            return (
              <Pressable
                key={l}
                disabled={!c}
                onPress={() => props.onCell(i, l)}
                style={{ flex: 1, height: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: by === 'count' ? (c ? `rgba(212,143,82,${(0.12 + a * 0.85).toFixed(2)})` : 'rgba(212,143,82,0.05)') : 'rgba(255,255,255,0.03)' }}
              >
                {by === 'count' ? (
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: a > 0.45 ? colors.accentText : colors.text }}>{c || ''}</Text>
                ) : (
                  !!c && <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: mood !== null ? MOOD_COLORS[Math.round(mood)] : '#6f6890' }} />
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: lw }}>
        <Text style={styles.tiny}>← pas lucide</Text>
        <Text style={styles.tiny}>contrôle total →</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Radar, mandala, courbe, constellation
// ---------------------------------------------------------------------------------------------

export function Radar(props: { axes: { label: string; share: number; prevShare: number }[]; w: number; onAxis: (i: number) => void; testID?: string }) {
  const n = props.axes.length;
  const W = Math.min(props.w, 500);
  const H = Math.min(460, W * 0.92);
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W - (W < 400 ? 150 : 180), H - 80) / 2;
  const maxS = Math.max(0.01, ...props.axes.map((a) => Math.max(a.share, a.prevShare)));
  const pt = (v: number, i: number, r = R) => {
    const a = (i / n) * 2 * Math.PI;
    const rr = (v / maxS) * r;
    return [cx + rr * Math.sin(a), cy - rr * Math.cos(a)];
  };
  const poly = (k: 'share' | 'prevShare') => props.axes.map((a, i) => pt(a[k], i).join(',')).join(' ');
  return (
    <View style={{ alignItems: 'center' }} testID={props.testID}>
      <Svg width={W} height={H}>
        {[0.33, 0.66, 1].map((f) => (
          <Circle key={f} cx={cx} cy={cy} r={R * f} fill="none" stroke={colors.borderSoft} />
        ))}
        {props.axes.map((_, i) => {
          const [x, y] = pt(maxS, i);
          return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={colors.borderSoft} />;
        })}
        <Polygon points={poly('prevShare')} fill="none" stroke={colors.muted} strokeWidth={2} strokeDasharray="5 5" />
        <Polygon points={poly('share')} fill="rgba(212,143,82,0.32)" stroke={colors.accent} strokeWidth={2.5} strokeLinejoin="round" />
        {props.axes.map((a, i) => {
          const [x, y] = pt(maxS, i, R + 30);
          const d = Math.round((a.share - a.prevShare) * 100);
          const sub = `${Math.round(a.share * 100)} % ${d >= 2 ? `▲ ${d}` : d <= -2 ? `▼ ${-d}` : '='}`;
          const anchor = Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end';
          return (
            <G key={a.label} onPress={() => props.onAxis(i)}>
              <SvgText x={x} y={y - 2} fontSize={13} fill={colors.text} textAnchor={anchor} fontFamily={fonts.body}>
                {a.label}
              </SvgText>
              <SvgText x={x} y={y + 13} fontSize={12} fill={d >= 2 ? '#7fc7a8' : d <= -2 ? '#e39aa8' : colors.faint} textAnchor={anchor} fontFamily={fonts.body}>
                {sub}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

const P2 = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(1)},${(-r * Math.cos(a)).toFixed(1)}`;
export function arcPath(r1: number, r2: number, a0: number, a1: number): string {
  const lg = a1 - a0 > Math.PI ? 1 : 0;
  return `M${P2(r2, a0)}A${r2},${r2} 0 ${lg} 1 ${P2(r2, a1)}L${P2(r1, a1)}A${r1},${r1} 0 ${lg} 0 ${P2(r1, a0)}Z`;
}

/** Mandala des années : un anneau par année, une part par semaine colorée par l'humeur. */
export function YearsMandala(props: { rings: { year: number; weeks: (number | null | 'none')[] }[]; size: number }) {
  const S = props.size;
  const half = S / 2;
  const inner = half * 0.22;
  const ringW = (half - inner - 20) / Math.max(1, props.rings.length);
  const groups: Record<string, string> = {};
  props.rings.forEach((ring, ri) => {
    const r1 = inner + ri * ringW;
    const r2 = r1 + ringW - 4;
    ring.weeks.forEach((v, w) => {
      const a0 = (w / 52) * 2 * Math.PI + 0.004;
      const a1 = ((w + 1) / 52) * 2 * Math.PI - 0.004;
      const key = v === 'none' ? 'none' : v === null ? 'empty' : `m${v}`;
      groups[key] = (groups[key] ?? '') + arcPath(r1, r2, a0, a1);
    });
  });
  return (
    <View style={{ width: S, height: S }}>
      <Svg width={S} height={S} viewBox={`${-half} ${-half} ${S} ${S}`}>
        {groups.empty && <Path d={groups.empty} fill={EMPTY_CELL} />}
        {groups.none && <Path d={groups.none} fill="none" stroke={colors.border} strokeWidth={0.6} />}
        {MOOD_COLORS.map((c, l) => (groups[`m${l}`] ? <Path key={l} d={groups[`m${l}`]} fill={c} /> : null))}
        {MONTHS_SHORT.map((m, i) => {
          const a = ((i + 0.5) / 12) * 2 * Math.PI;
          const r = half - 9;
          return (
            <SvgText key={m} x={r * Math.sin(a)} y={-r * Math.cos(a) + 4} fontSize={11} fill={colors.muted} textAnchor="middle" fontFamily={fonts.body}>
              {m}
            </SvgText>
          );
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <Txt muted size={12} style={{ textAlign: 'center' }}>
          {props.rings[0]?.year} au centre{'\n'}
          {props.rings[props.rings.length - 1]?.year} au bord
        </Txt>
      </View>
    </View>
  );
}

/** Courbe de l'humeur moyenne par mois, avec les visages sur l'axe. */
export function MoodCurve(props: { points: (number | null)[]; labels: string[]; w: number; h: number }) {
  const W = props.w - 40;
  const n = props.points.length;
  const X = (i: number) => 8 + (n <= 1 ? 0 : (i / (n - 1)) * (W - 16));
  const Y = (v: number) => props.h - 14 - (v / 5) * (props.h - 30);
  const segs: string[] = [];
  let cur = '';
  props.points.forEach((v, i) => {
    if (v === null) {
      if (cur) segs.push(cur);
      cur = '';
    } else cur += `${cur ? ' ' : ''}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
  });
  if (cur) segs.push(cur);
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 40, height: props.h }}>
        {[0, 1, 2, 3, 4, 5].map((l) => (
          <View key={l} style={{ position: 'absolute', top: Y(l) - 12 }}>
            <AppIcon name={`humeur-${['pleurs', 'tristesse', 'ennui', 'sourire', 'amour', 'joie'][l]}` as AppIconName} size={24} />
          </View>
        ))}
      </View>
      <View>
        <Svg width={W} height={props.h}>
          {[0, 1, 2, 3, 4, 5].map((l) => (
            <Line key={l} x1={0} x2={W} y1={Y(l)} y2={Y(l)} stroke={colors.borderSoft} />
          ))}
          {segs.map((s, i) => (s.includes(' ') ? <Polyline key={i} points={s} fill="none" stroke={colors.accent} strokeWidth={3} strokeLinejoin="round" /> : <Circle key={i} cx={+s.split(',')[0]} cy={+s.split(',')[1]} r={3} fill={colors.accent} />))}
        </Svg>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {props.labels.map((l, i) => (
            <Text key={i} style={styles.tiny}>
              {l}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

/** Constellation des étiquettes : taille de l'étoile = lucidité moyenne, traits = étiquettes notées ensemble. */
export function ConstellationView(props: {
  stars: { label: string; n: number; avgLucidity: number | null; x: number; y: number }[];
  links: { a: number; b: number; n: number }[];
  w: number;
  onStar: (i: number) => void;
  testID?: string;
}) {
  const W = props.w;
  const H = Math.max(260, Math.min(360, W * 0.62));
  const maxLink = Math.max(1, ...props.links.map((l) => l.n));
  const X = (x: number) => (x / 100) * W;
  const Y = (y: number) => (y / 100) * H;
  return (
    <View style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#0f0c24', borderWidth: 1, borderColor: colors.borderSoft }} testID={props.testID}>
      <Svg width={W} height={H}>
        {props.links.map((l, i) => (
          <Line key={i} x1={X(props.stars[l.a].x)} y1={Y(props.stars[l.a].y)} x2={X(props.stars[l.b].x)} y2={Y(props.stars[l.b].y)} stroke="#e8c48f" strokeOpacity={0.2 + 0.6 * (l.n / maxLink)} strokeWidth={1 + 2 * (l.n / maxLink)} />
        ))}
        {props.stars.map((s, i) => {
          const r = 3 + ((s.avgLucidity ?? 0) / 5) * 13;
          return (
            <G key={s.label} onPress={() => props.onStar(i)}>
              <Circle cx={X(s.x)} cy={Y(s.y)} r={r * 2.2} fill="#f3d58f" fillOpacity={0.12} />
              <Circle cx={X(s.x)} cy={Y(s.y)} r={r} fill={s.avgLucidity === null ? colors.faint : '#f6e6bd'} />
              <SvgText x={X(s.x)} y={Y(s.y) + r + 15} fontSize={14} fill={colors.text} textAnchor="middle" fontFamily={fonts.display}>
                {s.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

/** Jours pris un par un (code-barres des heures). */
export function Barcode(props: { hours: { hour: number; quick: boolean }[]; w: number }) {
  return (
    <View>
      <View style={{ height: 60, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {props.hours.map((h, i) => (
          <View key={i} style={{ position: 'absolute', bottom: 0, left: `${(h.hour / 24) * 100}%`, width: 3, height: 26 + ((i * 37) % 30), borderRadius: 2, backgroundColor: h.quick ? colors.accent : '#7b5fcb' }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {['0 h', '6 h', '12 h', '18 h', '24 h'].map((l) => (
          <Text key={l} style={styles.tiny}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Scène de dessin libre (modules Lieux, d'après la maquette) : un repère de 600 de large × H.
// Les positions suivent la largeur ; les tailles des points et des textes restent en pixels d'écran.
// ---------------------------------------------------------------------------------------------

/** Couleur d'un lieu selon sa nature : réel (plein, orangé), imaginaire (anneau mauve), véhicule (losange vert). */
export const KIND_COLORS = { real: '#e8a96c', imag: '#ab9ae8', veh: '#7fc7a8' } as const;
export type KindKey = keyof typeof KIND_COLORS;
export const SERIES = ['#e8c48f', '#ab9ae8', '#7fc7a8', '#e39aa8', '#6f86c9', '#e8a96c', '#4fa3b5', '#cbbdfa'];
export const GOLD = '#e8c48f';

export const f1 = (v: number) => Math.round(v * 10) / 10;
export const cPath = (x: number, y: number, r: number) => `M${f1(x - r)},${f1(y)}a${f1(r)},${f1(r)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r)} 0 1,0 ${f1(-2 * r)},0`;
export const rPath = (x: number, y: number, w: number, h: number) => `M${f1(x)},${f1(y)}h${f1(w)}v${f1(h)}h${f1(-w)}Z`;
export const polyPath = (p: number[][]) => 'M' + p.map((q) => `${f1(q[0])},${f1(q[1])}`).join('L') + 'Z';
/** Courbe douce passant par les points. */
export function smoothPath(p: number[][]): string {
  if (!p.length) return '';
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] || p2;
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}
export const roundTopPath = (x: number, y: number, w: number, hh: number, r: number) =>
  `M${f1(x)},${f1(y + hh)}V${f1(y + r)}Q${f1(x)},${f1(y)} ${f1(x + r)},${f1(y)}H${f1(x + w - r)}Q${f1(x + w)},${f1(y)} ${f1(x + w)},${f1(y + r)}V${f1(y + hh)}Z`;
export function pillPath(x0: number, x1: number, y: number, hh: number): string {
  const a = Math.min(x0, x1);
  const b = Math.max(x0, x1);
  if (b - a < 0.5) return '';
  const r = Math.min(hh / 2, (b - a) / 2);
  return `M${f1(a + r)},${f1(y - hh / 2)}H${f1(b - r)}A${f1(r)},${f1(r)} 0 0 1 ${f1(b - r)},${f1(y + hh / 2)}H${f1(a + r)}A${f1(r)},${f1(r)} 0 0 1 ${f1(a + r)},${f1(y - hh / 2)}Z`;
}
/** Petit hasard stable (même texte → même valeur), entre 0 et 1. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
const STAR = [[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]];

export interface StageFace {
  mood: number;
  x: number;
  y: number;
  size: number;
  opacity?: number;
  onPress?: () => void;
}

/**
 * Une scène : `children(u)` dessine en coordonnées 600 × H ; `u` convertit des pixels d'écran en unités de la scène
 * (un texte de 12 px : fontSize = 12 * u). Les visages d'humeur (dessins de la personne) sont posés par-dessus.
 */
export function Stage(props: { w: number; H: number; children: (u: number) => ReactNode; faces?: StageFace[]; testID?: string }) {
  const W = Math.max(200, Math.min(props.w, 680));
  const s = W / 600;
  return (
    <View style={{ width: W, height: props.H * s, alignSelf: 'center' }} testID={props.testID}>
      <Svg width={W} height={props.H * s} viewBox={`0 0 600 ${props.H}`}>
        {props.children(1 / s)}
      </Svg>
      {(props.faces ?? []).map((f, i) => (
        <Pressable
          key={i}
          onPress={f.onPress}
          disabled={!f.onPress}
          style={{ position: 'absolute', left: f.x * s - f.size / 2, top: f.y * s - f.size / 2, width: f.size, height: f.size, opacity: f.opacity ?? 1 }}
        >
          <AppIcon name={MOOD_IMG[Math.max(0, Math.min(5, Math.round(f.mood)))] as AppIconName} size={f.size} />
        </Pressable>
      ))}
    </View>
  );
}
const MOOD_IMG = ['humeur-pleurs', 'humeur-tristesse', 'humeur-ennui', 'humeur-sourire', 'humeur-amour', 'humeur-joie'];

/** Texte d'une scène, centré verticalement sur (x, y). */
export function SText(props: {
  x: number;
  y: number;
  u: number;
  size?: number;
  color?: string;
  anchor?: 'start' | 'middle' | 'end';
  serif?: boolean;
  italic?: boolean;
  bold?: boolean;
  spacing?: number;
  opacity?: number;
  onPress?: () => void;
  children: string;
}) {
  const fs = (props.size ?? 12) * props.u;
  return (
    <SvgText
      x={props.x}
      y={props.y + fs * 0.35}
      fontSize={fs}
      fill={props.color ?? colors.muted}
      fillOpacity={props.opacity ?? 1}
      textAnchor={props.anchor ?? 'middle'}
      fontFamily={props.serif ? fonts.display : props.italic ? fonts.bodyItalic : props.bold ? fonts.bodySemi : fonts.body}
      letterSpacing={props.spacing ? props.spacing * props.u : undefined}
      onPress={props.onPress}
    >
      {props.children}
    </SvgText>
  );
}

/** Un point d'une scène (taille en pixels d'écran) : rond, losange (véhicule) ou étoile. */
export function SDot(props: {
  x: number;
  y: number;
  u: number;
  size: number;
  fill: string;
  stroke?: string;
  strokeW?: number;
  shape?: 'circle' | 'diamond' | 'star';
  opacity?: number;
  onPress?: () => void;
}) {
  const r = (props.size / 2) * props.u;
  const common = { fill: props.fill, stroke: props.stroke, strokeWidth: props.strokeW ? props.strokeW * props.u : 0, opacity: props.opacity ?? 1, onPress: props.onPress };
  if (props.shape === 'diamond') {
    const k = r * 1.15;
    return <Polygon points={`${props.x},${props.y - k} ${props.x + k},${props.y} ${props.x},${props.y + k} ${props.x - k},${props.y}`} {...common} />;
  }
  if (props.shape === 'star') {
    const pts = STAR.map(([a, b]) => `${f1(props.x + ((a - 50) / 50) * r)},${f1(props.y + ((b - 50) / 50) * r)}`).join(' ');
    return <Polygon points={pts} {...common} />;
  }
  return <Circle cx={props.x} cy={props.y} r={r} {...common} />;
}

/** Le point d'un lieu selon sa nature : plein orangé (réel), anneau mauve (imaginaire), losange vert (véhicule). */
export function KindDot(props: { kind: KindKey; x: number; y: number; u: number; size: number; opacity?: number; onPress?: () => void }) {
  const k = props.kind;
  return (
    <SDot
      x={props.x}
      y={props.y}
      u={props.u}
      size={props.size}
      shape={k === 'veh' ? 'diamond' : 'circle'}
      fill={k === 'imag' ? colors.paper : KIND_COLORS[k]}
      stroke={k === 'imag' ? KIND_COLORS.imag : colors.paper}
      strokeW={k === 'imag' ? 3 : 2}
      opacity={props.opacity}
      onPress={props.onPress}
    />
  );
}

/** Petite marque de nature d'un lieu, dans une ligne ou une légende. */
export function KindMark(props: { kind: KindKey; size?: number }) {
  const s = props.size ?? 12;
  const c = KIND_COLORS[props.kind];
  if (props.kind === 'veh') return <View style={{ width: s - 2, height: s - 2, margin: 1, backgroundColor: c, borderRadius: 2, transform: [{ rotate: '45deg' }] }} />;
  return <View style={{ width: s, height: s, borderRadius: s / 2, ...(props.kind === 'real' ? { backgroundColor: c } : { borderWidth: 2.5, borderColor: c }) }} />;
}

export function daysOf(r: DateRange): string[] {
  return eachDay(r);
}

export { fmt1 };

const styles = StyleSheet.create({
  tiny: { color: colors.faint, fontFamily: fonts.body, fontSize: 12 },
  small: { color: colors.muted, fontFamily: fonts.body, fontSize: 13 },
  cell: { borderRadius: 3 },
  catLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 6, minWidth: 0 },
  colItem: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, borderRadius: 10, paddingVertical: 2 },
  hbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2, borderRadius: 8 },
  track: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.surfaceHover },
});
