/**
 * Liens entre les rêves et les sommeils (demande de la personne) : partout où on voit un sommeil ou un rêve
 * complet, l'app propose d'elle-même les rêves de cette nuit (ou la nuit de ce rêve) ; « Lier… » ouvre un petit
 * choix avec une recherche, et des boutons pour créer ce qui manque (nouveau rêve, note rapide, nouveau sommeil).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { appStore, useStoreVersion } from '../data/appStore';
import { fold } from '../data/lookup';
import { candidateDreamsFor, candidateSleepsFor, formatDuration, nightOf, sleepTitle, summarizeSleep } from '../data/sleep';
import type { Dream, Sleep } from '../data/types';
import { AppIcon } from './AppIcon';
import { Button, Chip, Field, IconButton, Txt, type PressState } from './components';
import { formatShortDate } from './dates';
import { DetailSheet } from './DetailSheet';
import { colors, fonts } from './theme';

const sleepExists = (id: string) => !!appStore.get('sleeps', id);
const dreamLabel = (d: Dream) => d.title.trim() || 'Sans titre';

function SearchBox(props: { value: string; onChange: (v: string) => void; placeholder: string; testID?: string }) {
  return (
    <View style={styles.search}>
      <AppIcon name="rechercher" size={22} />
      <Field value={props.value} onChangeText={props.onChange} placeholder={props.placeholder} style={styles.searchField} testID={props.testID} />
    </View>
  );
}

function Row(props: { image: 'lune-contour' | 'lune-crepuscule' | 'sommeil'; title: string; sub: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`Lier : ${props.title}`}
      testID={props.testID}
      style={({ hovered, pressed }: PressState) => [styles.row, (hovered || pressed) && { backgroundColor: colors.surfaceHover }]}
    >
      <AppIcon name={props.image} size={26} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={1}>{props.title}</Txt>
        {!!props.sub && (
          <Txt faint size={13} numberOfLines={1}>
            {props.sub}
          </Txt>
        )}
      </View>
      <AppIcon name="ajouter-petit" size={20} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- Rêves d'un sommeil

/**
 * Rêves d'un sommeil : ceux qui sont liés (toucher = ouvrir), les rêves de cette nuit pas encore liés proposés
 * d'office, et « Lier un rêve » (recherche, nouveau rêve, note rapide).
 */
export function SleepDreams(props: {
  sleep: Sleep;
  phone: boolean;
  onOpenDream?: (id: string) => void;
  onNewDream?: (kind: 'quick' | 'full') => void;
}) {
  useStoreVersion();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const s = props.sleep;
  const all = appStore.list('dreams');
  const linked = all.filter((d) => d.sleepId === s.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const suggested = candidateDreamsFor(s, all, sleepExists);
  const link = (id: string) => appStore.save('dreams', id, { sleepId: s.id });

  const query = fold(q);
  const others = all
    .filter((d) => d.sleepId !== s.id && !suggested.includes(d))
    .filter((d) => !query || fold(`${d.title} ${d.text} ${formatShortDate(d.dreamDate)}`).includes(query))
    .sort((a, b) => b.dreamDate.localeCompare(a.dreamDate) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, query ? 40 : 20);
  const shownSuggested = suggested.filter((d) => !query || fold(`${d.title} ${d.text}`).includes(query));
  const sub = (d: Dream) => {
    const other = d.sleepId ? appStore.get('sleeps', d.sleepId) : undefined;
    return `${formatShortDate(d.dreamDate)}${d.kind === 'quick' ? ' · note rapide' : ''}${other ? ` · déjà lié à la ${sleepTitle(other).charAt(0).toLowerCase()}${sleepTitle(other).slice(1)}` : ''}`;
  };

  return (
    <View style={{ gap: 8 }}>
      {linked.map((d) => (
        <View key={d.id} style={styles.linked}>
          <Pressable
            onPress={() => props.onOpenDream?.(d.id)}
            accessibilityRole="button"
            style={({ hovered }: PressState) => [styles.linkedMain, hovered && { backgroundColor: colors.surfaceHover }]}
            testID="sleep-dream"
          >
            <AppIcon name={d.kind === 'quick' ? 'lune-contour' : 'lune-crepuscule'} size={26} />
            <Txt style={styles.linkedTitle} numberOfLines={1}>
              {dreamLabel(d)}
            </Txt>
          </Pressable>
          <IconButton image="retirer" size={16} label={`Détacher « ${dreamLabel(d)} » de ce sommeil`} onPress={() => appStore.save('dreams', d.id, { sleepId: null })} testID="unlink-dream" />
        </View>
      ))}
      {suggested.length > 0 && (
        <View style={styles.suggest}>
          <Txt faint size={14}>
            {suggested.length > 1 ? 'Rêvés cette nuit ?' : 'Rêvé cette nuit ?'}
          </Txt>
          {suggested.map((d) => (
            <Chip key={d.id} label={`Lier « ${dreamLabel(d)} »`} image={d.kind === 'quick' ? 'lune-contour' : 'lune-crepuscule'} onPress={() => link(d.id)} testID="link-dream" />
          ))}
        </View>
      )}
      <View style={styles.actions}>
        <Button small label="Lier un rêve" image="ajouter-petit" onPress={() => (setQ(''), setOpen(true))} testID="open-link-dream" />
      </View>
      <DetailSheet visible={open} phone={props.phone} title="Lier un rêve à ce sommeil" onClose={() => setOpen(false)} testID="link-dream-sheet">
        <View style={styles.actions}>
          <Button small label="Nouveau rêve" image="nouveau-reve-b" onPress={() => (setOpen(false), props.onNewDream?.('full'))} testID="link-new-dream" />
          <Button small label="Note rapide" image="eclair" onPress={() => (setOpen(false), props.onNewDream?.('quick'))} testID="link-new-quick" />
        </View>
        <SearchBox value={q} onChange={setQ} placeholder="Chercher un rêve…" testID="link-dream-search" />
        {shownSuggested.length > 0 && (
          <View style={{ gap: 2 }}>
            <Txt faint size={14}>
              Rêvés cette nuit :
            </Txt>
            {shownSuggested.map((d) => (
              <Row key={d.id} image={d.kind === 'quick' ? 'lune-contour' : 'lune-crepuscule'} title={dreamLabel(d)} sub={sub(d)} onPress={() => (link(d.id), setOpen(false))} testID="link-dream-row" />
            ))}
          </View>
        )}
        <View style={{ gap: 2 }}>
          {others.length > 0 && (
            <Txt faint size={14}>
              {query ? 'Rêves trouvés :' : 'Derniers rêves :'}
            </Txt>
          )}
          {others.map((d) => (
            <Row key={d.id} image={d.kind === 'quick' ? 'lune-contour' : 'lune-crepuscule'} title={dreamLabel(d)} sub={sub(d)} onPress={() => (link(d.id), setOpen(false))} testID="link-dream-row" />
          ))}
          {!others.length && !shownSuggested.length && (
            <Txt faint size={14}>
              {query ? 'Aucun rêve ne correspond.' : 'Aucun autre rêve à lier.'}
            </Txt>
          )}
        </View>
      </DetailSheet>
    </View>
  );
}

// ---------------------------------------------------------------- Nuit d'un rêve

/**
 * Nuit (ou sieste) d'un rêve : le sommeil lié (toucher = ouvrir), sinon les nuits possibles proposées d'office et
 * « Lier à une nuit » (recherche, nouveau sommeil).
 */
export function DreamSleep(props: {
  sleepId: string | null;
  dreamDate: string;
  phone: boolean;
  /** Seulement le sommeil lié (note rapide : pas de propositions). */
  linkedOnly?: boolean;
  onChange: (id: string | null) => void;
  onOpenSleep?: (id: string) => void;
  onNewSleep?: () => void;
}) {
  useStoreVersion();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const linked = props.sleepId ? appStore.get('sleeps', props.sleepId) : undefined;
  if (linked) {
    const sum = summarizeSleep(linked);
    return (
      <View style={styles.linked} testID="dream-sleep">
        <Pressable
          onPress={() => props.onOpenSleep?.(linked.id)}
          accessibilityRole="button"
          style={({ hovered }: PressState) => [styles.linkedMain, hovered && { backgroundColor: colors.surfaceHover }]}
        >
          <AppIcon name="sommeil" size={26} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={15} weight="semi" numberOfLines={1}>
              {sleepTitle(linked)}
            </Txt>
            {sum.sleep !== null && (
              <Txt faint size={13}>
                {formatDuration(sum.sleep)} de sommeil
              </Txt>
            )}
          </View>
        </Pressable>
        <IconButton image="retirer" size={16} label="Détacher ce rêve de ce sommeil" onPress={() => props.onChange(null)} testID="unlink-sleep" />
      </View>
    );
  }
  if (props.linkedOnly) return null;

  const sleeps = appStore.list('sleeps');
  const suggested = candidateSleepsFor(sleeps, props.dreamDate).sort((a, b) => Number(summarizeSleep(a).isNap) - Number(summarizeSleep(b).isNap));
  const query = fold(q);
  const text = (s: Sleep) => fold(`${sleepTitle(s)} ${sleepTitle(s, true)} ${formatShortDate(nightOf(s))}`);
  const others = sleeps
    .filter((s) => !suggested.includes(s))
    .filter((s) => !query || text(s).includes(query))
    .sort((a, b) => nightOf(b).localeCompare(nightOf(a)) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, query ? 40 : 20);
  const shownSuggested = suggested.filter((s) => !query || text(s).includes(query));
  const sub = (s: Sleep) => {
    const sum = summarizeSleep(s);
    const n = appStore.list('dreams').filter((d) => d.sleepId === s.id).length;
    return [sum.sleep !== null ? `${formatDuration(sum.sleep)} de sommeil` : 'Heures à compléter', n ? `${n} rêve${n > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  };
  const pick = (id: string) => {
    props.onChange(id);
    setOpen(false);
  };

  return (
    <View style={styles.suggest}>
      {suggested.length > 0 && (
        <>
          <Txt faint size={14}>
            Rêvé pendant :
          </Txt>
          {suggested.map((c) => (
            <Chip key={c.id} label={sleepTitle(c)} image="sommeil" onPress={() => props.onChange(c.id)} testID="link-sleep" />
          ))}
        </>
      )}
      <Button small variant={suggested.length ? 'ghost' : 'secondary'} label={suggested.length ? 'Autre nuit…' : 'Lier à une nuit'} image="sommeil" onPress={() => (setQ(''), setOpen(true))} testID="open-link-sleep" />
      <DetailSheet visible={open} phone={props.phone} title="Lier ce rêve à une nuit" onClose={() => setOpen(false)} testID="link-sleep-sheet">
        <View style={styles.actions}>
          <Button small label="Nouveau sommeil" image="sommeil" onPress={() => (setOpen(false), props.onNewSleep?.())} testID="link-new-sleep" />
        </View>
        <SearchBox value={q} onChange={setQ} placeholder="Chercher une nuit (ex. 28 nov)…" testID="link-sleep-search" />
        {shownSuggested.length > 0 && (
          <View style={{ gap: 2 }}>
            <Txt faint size={14}>
              Nuits de ce rêve :
            </Txt>
            {shownSuggested.map((s) => (
              <Row key={s.id} image="sommeil" title={sleepTitle(s, true)} sub={sub(s)} onPress={() => pick(s.id)} testID="link-sleep-row" />
            ))}
          </View>
        )}
        <View style={{ gap: 2 }}>
          {others.length > 0 && (
            <Txt faint size={14}>
              {query ? 'Nuits trouvées :' : 'Dernières nuits :'}
            </Txt>
          )}
          {others.map((s) => (
            <Row key={s.id} image="sommeil" title={sleepTitle(s, true)} sub={sub(s)} onPress={() => pick(s.id)} testID="link-sleep-row" />
          ))}
          {!others.length && !shownSuggested.length && (
            <Txt faint size={14}>
              {query ? 'Aucune nuit ne correspond.' : 'Aucun sommeil noté pour l’instant.'}
            </Txt>
          )}
        </View>
      </DetailSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchField: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 10 },
  linked: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  linkedMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, minWidth: 0 },
  linkedTitle: { flex: 1, color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  suggest: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
