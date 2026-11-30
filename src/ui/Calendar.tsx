/** Petit calendrier du journal (mois entier) et bande de la semaine (téléphone). */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { localDateString } from '../data/records';
import { AppIcon } from './AppIcon';
import { IconButton, type PressState } from './components';
import { addDays, parseLocalDate } from './dates';
import { colors, fonts } from './theme';

type Marks = Map<string, { dream: boolean; sleep: boolean }>;
const WD = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const pad = (n: number) => String(n).padStart(2, '0');

export function monthOf(day: string) {
  return day.slice(0, 7);
}
function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1, 12);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(y, m - 1, 1, 12).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

/** Nom du mois à toucher : ouvre le choix rapide de l'année et du mois. */
function MonthTitle(props: { month: string; open: boolean; onToggle: () => void }) {
  return (
    <Pressable
      onPress={props.onToggle}
      accessibilityRole="button"
      accessibilityLabel={props.open ? 'Fermer le choix du mois' : 'Choisir le mois et l’année'}
      testID="cal-month"
      style={({ hovered }: PressState) => [styles.monthBtn, (hovered || props.open) && { backgroundColor: colors.surfaceHover }]}
    >
      <Text style={styles.month} numberOfLines={1}>
        {monthLabel(props.month)}
      </Text>
      <Text style={styles.caret}>{props.open ? '▴' : '▾'}</Text>
    </Pressable>
  );
}

/** Choix rapide : l'année (‹ ›) puis les 12 mois (demande de la personne : se déplacer facilement d'année en mois). */
function MonthPicker(props: { month: string; marks: Marks; onPick: (month: string) => void }) {
  const [year, setYear] = useState(Number(props.month.slice(0, 4)));
  const now = localDateString().slice(0, 7);
  const noted = new Set([...props.marks.keys()].map((d) => d.slice(0, 7)));
  return (
    <View style={{ gap: 6 }} testID="month-picker">
      <View style={styles.head}>
        <IconButton image="chevron-gauche" size={16} label="Année précédente" onPress={() => setYear(year - 1)} testID="cal-year-prev" />
        <Text style={styles.month}>{year}</Text>
        <IconButton image="chevron-droit" size={16} label="Année suivante" onPress={() => setYear(year + 1)} testID="cal-year-next" />
      </View>
      <View style={styles.grid}>
        {MONTHS.map((label, i) => {
          const m = `${year}-${pad(i + 1)}`;
          const on = m === props.month;
          return (
            <View key={m} style={styles.monthCell}>
              <Pressable
                onPress={() => props.onPick(m)}
                accessibilityRole="button"
                accessibilityLabel={monthLabel(m)}
                testID={`cal-m-${m}`}
                style={({ hovered }: PressState) => [styles.cell, on && styles.cellOn, !on && m === now && styles.cellToday, hovered && !on && { backgroundColor: colors.surfaceHover }]}
              >
                <Text style={[styles.num, on && { color: colors.accentText, fontFamily: fonts.bodySemi }, !on && m === now && { color: colors.ochre }]}>{label}</Text>
                <View style={styles.marks}>{noted.has(m) && <AppIcon name="marque-reve" size={9} />}</View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Lundi de la semaine de ce jour. */
function monday(day: string) {
  const wd = (parseLocalDate(day).getDay() + 6) % 7;
  return addDays(day, -wd);
}

function DayCell(props: { day: string; label: string; wd?: string; selected: boolean; marks?: { dream: boolean; sleep: boolean }; onPick: (d: string) => void; tall?: boolean }) {
  const today = props.day === localDateString();
  return (
    <Pressable
      onPress={() => props.onPick(props.day)}
      accessibilityRole="button"
      accessibilityLabel={props.day}
      testID={`cal-${props.day}`}
      style={({ hovered }: PressState) => [styles.cell, props.tall && styles.cellTall, props.selected && styles.cellOn, !props.selected && today && styles.cellToday, hovered && !props.selected && { backgroundColor: colors.surfaceHover }]}
    >
      {props.wd && <Text style={[styles.wd, props.selected && { color: colors.accentText }]}>{props.wd}</Text>}
      <Text style={[styles.num, props.selected && { color: colors.accentText, fontFamily: fonts.bodySemi }, !props.selected && today && { color: colors.ochre }]}>{props.label}</Text>
      <View style={styles.marks}>
        {props.marks?.dream && <AppIcon name="marque-reve" size={11} />}
        {props.marks?.sleep && <AppIcon name="marque-sommeil" size={11} />}
      </View>
    </Pressable>
  );
}

export function MonthCalendar(props: { month: string; selected: string | null; marks: Marks; onPick: (day: string) => void; onMonth: (month: string) => void; onToday: () => void; onCollapse?: () => void }) {
  const [y, m] = props.month.split('-').map(Number);
  const first = `${props.month}-01`;
  const offset = (parseLocalDate(first).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => `${props.month}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.card} testID="calendar">
      <View style={styles.head}>
        <IconButton image="chevron-gauche" size={16} label="Mois précédent" onPress={() => props.onMonth(shiftMonth(props.month, -1))} testID="cal-prev" />
        <MonthTitle month={props.month} open={picking} onToggle={() => setPicking(!picking)} />
        <IconButton image="chevron-droit" size={16} label="Mois suivant" onPress={() => props.onMonth(shiftMonth(props.month, 1))} testID="cal-next" />
        <IconButton image="aujourdhui" size={20} label="Aujourd’hui" onPress={props.onToday} testID="cal-today" />
        {props.onCollapse && <IconButton image="replier" size={20} label="Replier le calendrier" onPress={props.onCollapse} testID="cal-collapse" />}
      </View>
      {picking ? (
        <MonthPicker month={props.month} marks={props.marks} onPick={(m) => (setPicking(false), props.onMonth(m))} />
      ) : (
      <View style={styles.grid}>
        {WD.map((w, i) => (
          <Text key={i} style={[styles.wd, styles.gridCell]}>
            {w}
          </Text>
        ))}
        {cells.map((d, i) =>
          d ? (
            <View key={i} style={styles.gridCell}>
              <DayCell day={d} label={String(Number(d.slice(8)))} selected={d === props.selected} marks={props.marks.get(d)} onPick={props.onPick} />
            </View>
          ) : (
            <View key={i} style={styles.gridCell} />
          ),
        )}
      </View>
      )}
    </View>
  );
}

export function WeekStrip(props: { day: string; selected: string | null; marks: Marks; onPick: (day: string) => void; onExpand: () => void; onToday: () => void; card?: boolean }) {
  const start = monday(props.day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const [picking, setPicking] = useState(false);
  return (
    <View style={[styles.strip, props.card && styles.card]} testID="week-strip">
      <View style={styles.head}>
        <IconButton image="chevron-gauche" size={16} label="Semaine précédente" onPress={() => props.onPick(addDays(start, -7))} />
        <MonthTitle month={monthOf(props.day)} open={picking} onToggle={() => setPicking(!picking)} />
        <IconButton image="chevron-droit" size={16} label="Semaine suivante" onPress={() => props.onPick(addDays(start, 7))} />
        <IconButton image="aujourdhui" size={20} label="Aujourd’hui" onPress={props.onToday} />
        <IconButton image="deplier" size={20} label="Voir le mois entier" onPress={props.onExpand} testID="cal-expand" />
      </View>
      {picking ? (
        <MonthPicker month={monthOf(props.day)} marks={props.marks} onPick={(m) => (setPicking(false), props.onPick(m === monthOf(localDateString()) ? localDateString() : `${m}-01`))} />
      ) : (
        <View style={styles.grid}>
          {week.map((d, i) => (
            <View key={d} style={styles.gridCell}>
              <DayCell day={d} wd={WD[i]} label={String(Number(d.slice(8)))} selected={d === props.selected} marks={props.marks.get(d)} onPick={props.onPick} tall />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface, gap: 4 },
  strip: { gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  month: { flexShrink: 1, textAlign: 'center', color: colors.text, fontFamily: fonts.display, fontSize: 19 },
  monthBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4, borderRadius: 10, minWidth: 0 },
  caret: { color: colors.faint, fontSize: 12 },
  monthCell: { width: '25%', padding: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { width: `${100 / 7}%`, padding: 1, alignItems: 'stretch', textAlign: 'center' },
  wd: { color: colors.faint, fontFamily: fonts.body, fontSize: 12, textAlign: 'center' },
  cell: { height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  cellTall: { height: 54 },
  cellOn: { backgroundColor: colors.accent },
  cellToday: { borderWidth: 1, borderColor: colors.border },
  num: { color: colors.muted, fontFamily: fonts.body, fontSize: 14, lineHeight: 16 },
  marks: { flexDirection: 'row', gap: 1, height: 12, alignItems: 'center' },
});
