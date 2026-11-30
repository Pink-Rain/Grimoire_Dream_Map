import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { appStore, useStoreVersion } from '../data/appStore';
import { findMatches, lastDreamed, sameName } from '../data/lookup';
import { AppIcon } from './AppIcon';
import type { Place } from '../data/types';
import { Button, Chip, Field, IconButton, Txt, type PressState } from './components';
import { PlaceIcon } from './IconPicker';
import { PlaceEditor, placeModeLabel } from './PlaceEditor';
import { colors } from './theme';

// ---------------------------------------------------------------- Personnes

export function PeopleSection(props: { value: string[]; onChange: (ids: string[]) => void }) {
  useStoreVersion();
  const [q, setQ] = useState('');
  const people = appStore.list('people');
  const inDream = props.value.map((id) => appStore.get('people', id)).filter((p): p is NonNullable<typeof p> => !!p);
  const query = q.trim();
  const last = useMemo(() => lastDreamed(appStore.list('dreams')).people, [people.length, props.value.length]);
  // Ce qu'on tape retrouve d'abord les personnes qui existent (sans accents ni majuscules) ; sinon les dernières rêvées.
  const suggestions = findMatches(
    people.filter((p) => !props.value.includes(p.id)),
    query,
    last,
  ).slice(0, 10);
  const exact = sameName(people, query);

  function add(id: string) {
    if (!props.value.includes(id)) props.onChange([...props.value, id]);
    setQ('');
  }
  function create(real: boolean) {
    if (!query) return;
    const p = appStore.save('people', appStore.newId(), { name: query, real });
    add(p.id);
  }

  return (
    <View style={{ gap: 10 }}>
      {inDream.length > 0 && (
        <View style={styles.wrap}>
          {inDream.map((p) => (
            <Chip
              key={p.id}
              label={p.name}
              image={p.real ? 'personne' : 'imaginaire'}
              onRemove={() => props.onChange(props.value.filter((id) => id !== p.id))}
              testID={`person-${p.name}`}
            />
          ))}
        </View>
      )}
      <View style={styles.search}>
        <AppIcon name="rechercher" size={22} />
        <Field
          value={q}
          onChangeText={setQ}
          placeholder="Chercher ou ajouter une personne…"
          style={styles.searchField}
          onSubmitEditing={() => {
            if (suggestions.length && query) add(suggestions[0].id);
          }}
          testID="person-input"
        />
      </View>
      {/* Propositions seulement pendant la frappe (demande de la personne : la liste prenait trop de place). */}
      {query.length > 0 && suggestions.length > 0 && (
        <View style={{ gap: 6 }}>
          <Txt faint size={14}>
            Déjà dans tes personnes :
          </Txt>
          <View style={styles.wrap}>
            {suggestions.map((p) => (
              <Chip key={p.id} label={p.name} image={p.real ? 'personne' : 'imaginaire'} onPress={() => add(p.id)} testID={`person-suggest-${p.name}`} />
            ))}
          </View>
        </View>
      )}
      {query.length > 0 && !exact && (
        <View style={{ gap: 6 }}>
          <Txt faint size={14}>
            {suggestions.length ? 'Ou une nouvelle personne :' : 'Nouvelle personne :'}
          </Txt>
          <View style={styles.wrap}>
            <Button small image="personne" label={`« ${query} » existe vraiment`} onPress={() => create(true)} testID="person-add-real" />
            <Button small image="imaginaire" label={`« ${query} » est imaginaire`} onPress={() => create(false)} testID="person-add-dream" />
          </View>
        </View>
      )}
      {!!exact && props.value.includes(exact.id) && (
        <Txt faint size={14}>
          « {exact.name} » est déjà dans ce rêve.
        </Txt>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- Lieux et véhicules

function PlaceRow(props: { place: Place; onEdit: () => void; onRemove: () => void; onShow?: () => void }) {
  const p = props.place;
  const route = p.kind === 'vehicle' && p.route ? `${appStore.get('places', p.route.fromId)?.name ?? '?'} → ${appStore.get('places', p.route.toId)?.name ?? '?'}` : null;
  const rel = p.relation ? appStore.get('places', p.relation.placeId)?.name : null;
  const relLabel: Record<string, string> = { north: 'au nord de', south: 'au sud de', east: 'à l’est de', west: 'à l’ouest de', in: 'dans', near: 'près de' };
  return (
    <View style={styles.placeRow} testID={`dream-place-${p.name}`}>
      <Pressable
        onPress={props.onEdit}
        accessibilityRole="button"
        accessibilityLabel={`Modifier ${p.name}`}
        style={({ hovered }: PressState) => [styles.placeMain, hovered && { backgroundColor: colors.surfaceHover }]}
      >
        <View style={styles.placeIcon}>
          <PlaceIcon name={p.icon} size={34} color={p.real ? colors.ink : colors.ochre} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="semi" numberOfLines={1}>
            {p.name}
          </Txt>
          <Txt faint size={14} numberOfLines={1}>
            {placeModeLabel(p)}
            {route ? ` · ${route}` : rel && p.relation ? ` · ${relLabel[p.relation.dir]} ${rel}` : p.address ? ` · ${p.address}` : ''}
          </Txt>
        </View>
      </Pressable>
      {props.onShow && <IconButton image="voir-lieu-carte" label={`Voir ${p.name} sur la carte`} color={colors.faint} onPress={props.onShow} />}
      <IconButton image="retirer" size={18} label={`Retirer ${p.name} du rêve`} onPress={props.onRemove} />
    </View>
  );
}

/** Une ligne de résultat : un lieu qui existe déjà (dessin, nom, type, adresse). */
function FoundPlace(props: { place: Place; onPress: () => void }) {
  const p = props.place;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ajouter ${p.name}`}
      testID={`reuse-${p.name}`}
      style={({ hovered }: PressState) => [styles.found, hovered && { backgroundColor: colors.surfaceHover }]}
    >
      <PlaceIcon name={p.icon} size={28} color={p.real ? colors.ink : colors.ochre} />
      <View style={{ flex: 1 }}>
        <Txt numberOfLines={1}>{p.name}</Txt>
        <Txt faint size={13} numberOfLines={1}>
          {placeModeLabel(p)}
          {p.address ? ` · ${p.address}` : ''}
        </Txt>
      </View>
      <AppIcon name="ajouter-petit" size={20} />
    </Pressable>
  );
}

export function PlacesSection(props: { value: string[]; onChange: (ids: string[]) => void; onShowOnMap?: (placeId: string) => void }) {
  useStoreVersion();
  const [editor, setEditor] = useState<{ id: string | null; mode: 'real' | 'dream' | 'vehicle'; name?: string } | null>(null);
  const [q, setQ] = useState('');
  const inDream = props.value.map((id) => appStore.get('places', id)).filter((p): p is Place => !!p);
  const all = appStore.list('places');
  const query = q.trim();
  const last = useMemo(() => lastDreamed(appStore.list('dreams')).places, [all.length, props.value.length]);
  // On cherche d'abord dans les lieux qui existent (nom, puis adresse) ; on ne crée qu'ensuite.
  const found = findMatches(
    all.filter((p) => !props.value.includes(p.id)),
    query,
    last,
    (p) => p.address,
  ).slice(0, 8);
  const add = (id: string) => {
    if (!props.value.includes(id)) props.onChange([...props.value, id]);
    setQ('');
  };

  return (
    <View style={{ gap: 10 }}>
      {inDream.map((p) => (
        <PlaceRow
          key={p.id}
          place={p}
          onEdit={() => setEditor({ id: p.id, mode: p.kind === 'vehicle' ? 'vehicle' : p.real ? 'real' : 'dream' })}
          onRemove={() => props.onChange(props.value.filter((id) => id !== p.id))}
          onShow={props.onShowOnMap ? () => props.onShowOnMap!(p.id) : undefined}
        />
      ))}
      <View style={styles.search}>
        <AppIcon name="rechercher" size={22} />
        <Field
          value={q}
          onChangeText={setQ}
          placeholder="Chercher un lieu, ou en ajouter un…"
          style={styles.searchField}
          onSubmitEditing={() => {
            if (found.length && query) add(found[0].id);
          }}
          testID="reuse-place"
        />
      </View>
      {/* Propositions seulement pendant la frappe (demande de la personne : la liste prenait trop de place). */}
      {query.length > 0 && found.length > 0 && (
        <View style={{ gap: 4 }}>
          <Txt faint size={14}>
            Déjà dans tes lieux :
          </Txt>
          {found.map((p) => (
            <FoundPlace key={p.id} place={p} onPress={() => add(p.id)} />
          ))}
        </View>
      )}
      {query.length > 0 && !found.length && (
        <Txt faint size={14}>
          Aucun de tes lieux ne s’appelle comme ça.
        </Txt>
      )}
      {query.length > 0 && (
        <View style={{ gap: 6 }}>
          <Txt faint size={14}>
            Nouveau lieu « {query} » :
          </Txt>
          <View style={styles.wrap}>
            <Button small image="lieu-reel" label="Lieu réel" onPress={() => setEditor({ id: null, mode: 'real', name: query })} testID="add-real-place" />
            <Button small image="imaginaire" label="Lieu imaginaire" onPress={() => setEditor({ id: null, mode: 'dream', name: query })} testID="add-dream-place" />
            <Button small image="vehicule" label="Véhicule" onPress={() => setEditor({ id: null, mode: 'vehicle', name: query })} testID="add-vehicle" />
          </View>
        </View>
      )}
      <PlaceEditor
        visible={!!editor}
        placeId={editor?.id}
        initialMode={editor?.mode}
        initialName={editor?.name}
        contextPlaceIds={props.value}
        onClose={() => setEditor(null)}
        onSaved={(id) => {
          if (!props.value.includes(id)) props.onChange([...props.value, id]);
          setQ('');
        }}
        onDeleted={(id) => props.onChange(props.value.filter((x) => x !== id))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchField: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', minWidth: 0 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  placeMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, borderRadius: 12, minHeight: 52 },
  placeIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderSoft, alignItems: 'center', justifyContent: 'center' },
});
