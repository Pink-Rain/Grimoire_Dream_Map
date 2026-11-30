import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { appStore } from '../data/appStore';
import { completeInterruption, dateForNight, defaultSleepDate, formatDuration, guessNight, nightLabel, nightOf, shiftDate, sleepEndDate, summarizeSleep, type SleepSummary } from '../data/sleep';
import { useStoreVersion } from '../data/appStore';
import type { Sleep } from '../data/types';
import { confirmAsync } from '../platform/dialogs';
import { AppIcon, type AppIconName } from './AppIcon';
import { SaveBar, SavedAt } from './SaveBar';
import { SLEEP_FIELD_TITLES, SLEEP_FIELDS, SleepFieldEditor } from './sleepFields';
import { Button, Chip, IconButton, Section, Txt } from './components';
import { EmojiScale, MoodPicker, WordPicker } from './widgets';
import { TimePicker } from './TimePicker';
import { SleepDreams } from './links';
import type { PressState } from './components';
import { addDays, formatLongDate } from './dates';
import { colors, EMOTIONS, fonts, MOOD_GRID, optionFor, SLEEP_FACTORS, SLEEP_PLACES, SLEEP_QUALITY, WAKE_ENERGY } from './theme';

type Draft = Required<
  Pick<Sleep, 'date' | 'bedTime' | 'asleepTime' | 'wakeTime' | 'upTime' | 'interruptions' | 'quality' | 'energy' | 'factors' | 'sleepPlaces' | 'wakeMood' | 'wakeMoodEmoji' | 'wakeEmotions'>
>;

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Champ d'heure : on le touche pour ouvrir le mini popup horloge. */
function TimeField(props: { label: string; emoji: string; image?: AppIconName; value: string | null; onChange: (v: string | null) => void; testID: string; compact?: boolean; phone?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.timeRow, props.compact && { gap: 6, minHeight: 0, flexShrink: 1 }]}>
      {!props.compact && (props.image ? <AppIcon name={props.image} size={32} /> : <Text style={styles.timeEmoji}>{props.emoji}</Text>)}
      {!props.compact && (
        <Txt style={{ flex: 1 }} weight="semi">
          {props.label}
        </Txt>
      )}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${props.label} : ${props.value ?? 'non renseigné'}`}
        testID={props.testID}
        style={({ hovered }: PressState) => [styles.timeInput, props.compact && { width: 74 }, hovered && { borderColor: colors.accent }]}
      >
        <Text style={[styles.timeText, props.compact && { fontSize: 19 }, !props.value && { color: colors.faint }]}>{props.value ?? '--:--'}</Text>
      </Pressable>
      {/* Sur téléphone, « Maintenant » est dans la petite horloge (la ligne débordait). */}
      {!props.compact && !props.phone && <Button small variant="ghost" label="Maintenant" onPress={() => props.onChange(nowHHMM())} testID={`${props.testID}-now`} />}
      <TimePicker visible={open} title={props.label} value={props.value} onClose={() => setOpen(false)} onChange={props.onChange} />
    </View>
  );
}

/** Frise de la nuit : endormissement, sommeil, réveils, lever. */
function Timeline({ s }: { s: SleepSummary }) {
  const start = s.bed ?? s.asleep;
  const end = s.up ?? s.wake;
  if (start === null || end === null || end <= start) return null;
  const span = end - start;
  const pct = (a: number, b: number) => ({ left: `${((a - start) / span) * 100}%` as const, width: `${((b - a) / span) * 100}%` as const });
  const segs: { a: number; b: number; color: string }[] = [];
  if (s.bed !== null && s.asleep !== null) segs.push({ a: s.bed, b: s.asleep, color: colors.border });
  if (s.asleep !== null && s.wake !== null) segs.push({ a: s.asleep, b: s.wake, color: '#5b4bb0' });
  for (const i of s.interruptions) segs.push({ a: i.from, b: i.to, color: colors.accent });
  if (s.wake !== null && s.up !== null) segs.push({ a: s.wake, b: s.up, color: colors.ochre });
  const hh = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return (
    <View style={{ gap: 6 }} testID="sleep-timeline">
      <View style={styles.track}>
        {segs.map((g, i) => (
          <View key={i} style={[styles.seg, pct(g.a, g.b), { backgroundColor: g.color }]} />
        ))}
      </View>
      <View style={styles.trackLabels}>
        <Txt faint size={13}>{hh(start)}</Txt>
        <Txt faint size={13}>{hh(end)}</Txt>
      </View>
      <View style={styles.legend}>
        <Legend color={colors.border} label="Endormissement" />
        <Legend color="#5b4bb0" label="Sommeil" />
        <Legend color={colors.accent} label="Réveils" />
        <Legend color={colors.ochre} label="Lever" />
      </View>
    </View>
  );
}

function Legend(props: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: props.color }} />
      <Txt faint size={13}>
        {props.label}
      </Txt>
    </View>
  );
}

function Stat(props: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.stat}>
      <Txt faint size={13}>
        {props.label}
      </Txt>
      <Text style={styles.statValue} testID={props.testID}>
        {props.value}
      </Text>
    </View>
  );
}

/** Sommeil (nuit ou sieste) : troisième type d'entrée, indépendant des rêves. Enregistrement automatique. */
export function SleepEditor(props: {
  sleepId: string;
  initialDate?: string;
  onDeleted: () => void;
  onOpenDream?: (id: string) => void;
  onNewDream?: (sleepId: string, date: string, kind: 'quick' | 'full') => void;
  /** Rêve à lier à ce sommeil dès qu'il est enregistré (« Nouveau sommeil » depuis un rêve). */
  linkDreamId?: string;
  phone?: boolean;
  /** Bouton « Enregistrer » : referme le formulaire. */
  onDone?: () => void;
  bottomInset: number;
}) {
  useStoreVersion();
  const existing = appStore.get('sleeps', props.sleepId);
  const [d, setD] = useState<Draft>(() => ({
    date: existing?.date ?? props.initialDate ?? defaultSleepDate(),
    bedTime: existing?.bedTime ?? null,
    asleepTime: existing?.asleepTime ?? null,
    wakeTime: existing?.wakeTime ?? null,
    upTime: existing?.upTime ?? null,
    interruptions: existing?.interruptions ?? [],
    quality: existing?.quality ?? null,
    energy: existing?.energy ?? null,
    factors: existing?.factors ?? [],
    sleepPlaces: existing?.sleepPlaces ?? [],
    wakeMood: existing?.wakeMood ?? null,
    wakeMoodEmoji: existing?.wakeMoodEmoji ?? null,
    wakeEmotions: existing?.wakeEmotions ?? [],
  }));
  const exists = useRef(!!existing);
  // On raisonne en NUITS (demande de la personne) : « Nuit du sam. 28 au dim. 29 ». Quelles que soient les heures
  // tapées, le sommeil reste dans cette nuit ; l'app calcule le vrai jour du coucher (`dateForNight`).
  // Tant qu'on n'a pas choisi la nuit soi-même, c'est la plus récente déjà passée et pas encore notée (`guessNight`).
  const [night, setNight] = useState(() => (existing ? nightOf(existing) : props.initialDate ?? defaultSleepDate()));
  const autoNight = useRef(!existing && !props.initialDate);
  const setBed = (k: 'bedTime' | 'asleepTime', v: string | null) => commit({ [k]: v });

  function placeIn(n: string, next: Draft): Draft {
    return { ...next, date: dateForNight(n, next) };
  }
  function changeNight(delta: number) {
    autoNight.current = false;
    const n = shiftDate(night, delta);
    setNight(n);
    commit({}, n);
  }

  function commit(fields: Partial<Draft>, forNight?: string) {
    let next = { ...d, ...fields };
    if (forNight || 'bedTime' in fields || 'asleepTime' in fields || 'wakeTime' in fields) {
      let n = forNight ?? night;
      if (!forNight && autoNight.current) {
        n = guessNight(next, appStore.list('sleeps'), props.sleepId);
        setNight(n);
      }
      next = placeIn(n, next);
    }
    setD(next);
    const hasContent = !!(
      next.bedTime ||
      next.asleepTime ||
      next.wakeTime ||
      next.upTime ||
      next.interruptions.length ||
      next.quality ||
      next.energy ||
      next.factors.length ||
      next.sleepPlaces.length ||
      next.wakeMood !== null ||
      next.wakeEmotions.length
    );
    if (!exists.current && !hasContent) return;
    appStore.save('sleeps', props.sleepId, next);
    if (!exists.current && props.linkDreamId && appStore.get('dreams', props.linkDreamId)) appStore.save('dreams', props.linkDreamId, { sleepId: props.sleepId });
    exists.current = true;
  }

  async function onDelete() {
    if (!exists.current) return props.onDeleted();
    if (!(await confirmAsync('Supprimer ce sommeil ?', 'Ses heures seront effacées.', 'Supprimer'))) return;
    appStore.remove('sleeps', props.sleepId);
    props.onDeleted();
  }

  const s = summarizeSleep(d);
  const setInt = (id: string, k: 'from' | 'to', v: string | null) =>
    commit({ interruptions: d.interruptions.map((i) => (i.id === id ? { ...i, ...completeInterruption({ ...i, [k]: v ?? '' }, k) } : i)) });
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.content, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <View style={styles.badge}>
            <AppIcon name="sommeil" size={20} />
            <Txt size={14} weight="semi" style={{ color: colors.ochre }}>
              {s.isNap ? 'Sieste' : 'Sommeil'}
            </Txt>
          </View>
          <View style={styles.dateRow}>
            <IconButton image="chevron-gauche" size={16} label={s.isNap ? 'Jour précédent' : 'Nuit précédente'} onPress={() => changeNight(-1)} testID="sleep-date-prev" />
            <Txt muted size={15} style={{ textAlign: 'center', flexShrink: 1 }} testID="sleep-date">
              {s.isNap ? `Sieste du ${formatLongDate(d.date)}` : nightLabel(night)}
            </Txt>
            <IconButton image="chevron-droit" size={16} label={s.isNap ? 'Jour suivant' : 'Nuit suivante'} onPress={() => changeNight(1)} testID="sleep-date-next" />
          </View>
        </View>

        {exists.current && <SavedAt at={appStore.get('sleeps', props.sleepId)?.updatedAt} />}
        <Section title="Heures">
          <TimeField label="Coucher" emoji="🛏️" image="coucher" value={d.bedTime} onChange={(v) => setBed('bedTime', v)} testID="bed-time" phone={props.phone} />
          <TimeField label="Endormissement" emoji="😴" image="endormissement" value={d.asleepTime} onChange={(v) => setBed('asleepTime', v)} testID="asleep-time" phone={props.phone} />
          <TimeField label="Réveil" emoji="⏰" image="reveil" value={d.wakeTime} onChange={(v) => commit({ wakeTime: v })} testID="wake-time" phone={props.phone} />
          <TimeField label="Lever" emoji="🚶" image="lever" value={d.upTime} onChange={(v) => commit({ upTime: v })} testID="up-time" phone={props.phone} />
        </Section>

        <Section title="Réveils pendant le sommeil">
          {d.interruptions.length === 0 && (
            <Txt faint size={15}>
              Aucun réveil noté.
            </Txt>
          )}
          {d.interruptions.map((i, n) => (
            <View key={i.id} style={styles.intRow} testID="interruption">
              <Txt weight="semi" style={{ width: 22 }}>
                {n + 1}.
              </Txt>
              <Txt muted>de</Txt>
              <TimeField compact label={`Réveil ${n + 1}, début`} emoji="" value={i.from || null} onChange={(v) => setInt(i.id, 'from', v)} testID={`int-${n}-from`} />
              <Txt muted>à</Txt>
              <TimeField compact label={`Réveil ${n + 1}, fin`} emoji="" value={i.to || null} onChange={(v) => setInt(i.id, 'to', v)} testID={`int-${n}-to`} />
              <View style={{ flex: 1, minWidth: 0 }} />
              <IconButton image="retirer" size={18} label={`Retirer le réveil ${n + 1}`} onPress={() => commit({ interruptions: d.interruptions.filter((x) => x.id !== i.id) })} />
            </View>
          ))}
          <Button small label="Ajouter un réveil" image="ajouter-petit" onPress={() => commit({ interruptions: [...d.interruptions, { id: randomUUID(), from: '', to: '' }] })} testID="add-interruption" />
        </Section>

        {SLEEP_FIELDS.map((f) => (
          <Section key={f} title={SLEEP_FIELD_TITLES[f]}>
            <SleepFieldEditor field={f} draft={d} commit={commit} />
          </Section>
        ))}

        <Section title="Rêves de cette nuit">
          <SleepDreams
            sleep={{ ...(appStore.get('sleeps', props.sleepId) ?? { id: props.sleepId, createdAt: '', updatedAt: '', deleted: false }), ...d }}
            phone={!!props.phone}
            onOpenDream={props.onOpenDream}
            onNewDream={(kind) => {
              appStore.save('sleeps', props.sleepId, d);
              exists.current = true;
              props.onNewDream?.(props.sleepId, sleepEndDate(d), kind);
            }}
          />
        </Section>

        <Section title="Bilan">
          <View style={styles.stats}>
            <Stat label="Temps de sommeil" value={formatDuration(s.sleep)} testID="stat-sleep" />
            <Stat label="Endormissement" value={formatDuration(s.fallAsleep)} testID="stat-fall" />
            <Stat label={`Réveils (${s.interruptions.length})`} value={s.interruptions.length ? formatDuration(s.awake) : '—'} testID="stat-awake" />
            <Stat label="Temps pour se lever" value={formatDuration(s.getUp)} testID="stat-getup" />
            <Stat label="Temps total au lit" value={formatDuration(s.inBed)} testID="stat-inbed" />
          </View>
          <Timeline s={s} />
        </Section>

      </ScrollView>
      <SaveBar onSave={props.onDone} onDelete={onDelete} bottomInset={props.bottomInset} deleteTestID="delete-sleep" />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, maxWidth: 820, width: '100%', alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, borderWidth: 1, borderColor: colors.ochre },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  timeEmoji: { fontSize: 24, width: 32, textAlign: 'center' },
  timeInput: {
    width: 86,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: { color: colors.text, fontFamily: fonts.display, fontSize: 22 },
  intRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexGrow: 1, minWidth: 140, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderSoft, gap: 2 },
  statValue: { color: colors.text, fontFamily: fonts.display, fontSize: 24 },
  track: { height: 18, borderRadius: 9, backgroundColor: colors.bg, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderSoft },
  seg: { position: 'absolute', top: 0, bottom: 0 },
  trackLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  dreamRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  wrapRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 8 },
});
