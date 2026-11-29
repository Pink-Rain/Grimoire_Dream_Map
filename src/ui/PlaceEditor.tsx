import { AppIcon } from './AppIcon';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { appStore, useStoreVersion } from '../data/appStore';
import { placeSizeLabel, type Place, type PlaceRelationDir, type PlaceTerrain } from '../data/types';
import { DEFAULT_CENTER, defaultImaginaryPosition, relativePosition, suggestedIcon, suggestedSize } from '../map/geometry';
import { placeUsage } from '../data/placeUsage';
import { realPlaceNear, sameName } from '../data/lookup';
import { effectiveParentId, placeAncestry } from '../map/cluster';
import { searchPlaces, type GeoResult } from '../map/geocode';
import { getLastMapView } from '../map/mapState';
import { confirmAsync } from '../platform/dialogs';
import { Button, Chip, Field, IconButton, Label, Segmented, Title, Txt, type PressState } from './components';
import { IconPicker, PlaceIcon } from './IconPicker';
import { colors, fonts } from './theme';

type Mode = 'real' | 'dream' | 'vehicle';

const DIRS: { value: PlaceRelationDir; label: string }[] = [
  { value: 'north', label: 'Au nord de' },
  { value: 'south', label: 'Au sud de' },
  { value: 'east', label: 'À l’est de' },
  { value: 'west', label: 'À l’ouest de' },
  { value: 'in', label: 'Dans' },
  { value: 'near', label: 'Près de' },
];

const SHORE_DIRS = [
  { deg: 0, label: 'Nord' },
  { deg: 45, label: 'Nord-est' },
  { deg: 90, label: 'Est' },
  { deg: 135, label: 'Sud-est' },
  { deg: 180, label: 'Sud' },
  { deg: 225, label: 'Sud-ouest' },
  { deg: 270, label: 'Ouest' },
  { deg: 315, label: 'Nord-ouest' },
];

export function placeModeLabel(p: Pick<Place, 'kind' | 'real'>) {
  return p.kind === 'vehicle' ? 'Véhicule' : p.real ? 'Lieu réel' : 'Lieu imaginaire';
}

/** Liste des lieux existants, pour en choisir un (repère, départ/arrivée d'un véhicule…). */
export function PlaceChooser(props: { value: string | null; onChange: (id: string) => void; exclude?: string[]; placeholder?: string; testID?: string; onlyPlaces?: boolean }) {
  useStoreVersion();
  const [q, setQ] = useState('');
  const all = appStore
    .list('places')
    .filter((p) => !props.exclude?.includes(p.id) && (!props.onlyPlaces || p.kind === 'place'))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selected = props.value ? appStore.get('places', props.value) : undefined;
  const shown = q ? all.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())) : all.slice(0, 12);
  if (selected) {
    return (
      <View style={styles.chosen}>
        <PlaceIcon name={selected.icon} size={30} />
        <Txt style={{ flex: 1 }} numberOfLines={1}>
          {selected.name}
        </Txt>
        <Button small variant="ghost" label="Changer" onPress={() => props.onChange('')} />
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {all.length > 12 && <Field value={q} onChangeText={setQ} placeholder={props.placeholder ?? 'Chercher un lieu…'} testID={props.testID ? `${props.testID}-search` : undefined} />}
      {all.length === 0 ? (
        <Txt faint size={15}>
          Aucun lieu pour l’instant. Ajoute d’abord un lieu réel ou imaginaire.
        </Txt>
      ) : (
        <View style={styles.wrap}>
          {shown.map((p) => (
            <Chip key={p.id} label={p.name} onPress={() => props.onChange(p.id)} testID={props.testID ? `${props.testID}-${p.name}` : undefined} />
          ))}
        </View>
      )}
    </View>
  );
}

const SIZE_STEPS = Array.from({ length: 13 }, (_, i) => 1 + i / 2);

/** Taille d'un lieu : curseur de 1 (minuscule) à 7 (gigantesque), avec les entre-deux (1,5 ; 2,5…). */
export function SizePicker(props: { value: number; onChange: (v: number) => void }) {
  const [w, setW] = useState(0);
  const value = Math.max(1, Math.min(7, Math.round(props.value * 2) / 2));
  const frac = (value - 1) / 6;
  const pick = (x: number) => {
    if (!w) return;
    const v = 1 + Math.round(Math.max(0, Math.min(1, x / w)) * 12) / 2;
    if (v !== value) props.onChange(v);
  };
  return (
    <View style={{ gap: 6 }}>
      <Txt weight="semi" testID="size-label">
        {placeSizeLabel(value)}
      </Txt>
      <View
        style={styles.sizeTrack}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Taille sur la carte"
        accessibilityValue={{ text: placeSizeLabel(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => props.onChange(Math.max(1, Math.min(7, value + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5))))}
        testID="size-slider"
      >
        <View pointerEvents="none" style={styles.sizeLine} />
        <View pointerEvents="none" style={[styles.sizeLineOn, { width: `${frac * 100}%` }]} />
        {SIZE_STEPS.map((lv, i) => {
          const d = 5 + (lv - 1) * 3.2;
          return (
            <View
              key={lv}
              pointerEvents="none"
              style={[styles.sizeStep, { left: `${(i / 12) * 100}%`, width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, borderRadius: d }, lv <= value && { backgroundColor: colors.ochre }]}
            />
          );
        })}
        <View pointerEvents="none" style={[styles.sizeThumb, { left: `${frac * 100}%` }]} />
      </View>
      <View style={styles.sizeEnds} pointerEvents="none">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppIcon name="taille-petite" size={22} />
          <Txt faint size={13}>Minuscule</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt faint size={13}>Gigantesque</Txt>
          <AppIcon name="taille-grande" size={22} />
        </View>
      </View>
    </View>
  );
}

/**
 * Fenêtre pour créer ou modifier un lieu / véhicule.
 * `contextPlaceIds` : lieux du rêve en cours (pour placer un lieu imaginaire près d'eux).
 */
export function PlaceEditor(props: {
  visible: boolean;
  placeId?: string | null;
  initialMode?: Mode;
  /** Nouveau lieu : ce qu'on a tapé dans la recherche du formulaire (nom, ou recherche d'un vrai lieu). */
  initialName?: string;
  contextPlaceIds?: string[];
  /**
   * Lieu existant dont on change la nature (fiche du lieu, statistiques) : le formulaire passe dans ce mode et
   * repropose les choix d'emplacement, comme pour un nouveau lieu (recherche du vrai lieu, position, trajet).
   */
  changeMode?: Mode;
  onClose: () => void;
  onSaved?: (id: string) => void;
  onDeleted?: (id: string) => void;
}) {
  const existing = props.placeId ? appStore.get('places', props.placeId) : undefined;
  const { width, height } = useWindowDimensions();
  const wide = width >= 720;

  const [mode, setMode] = useState<Mode>('real');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('house');
  const [size, setSize] = useState(3);
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [placement, setPlacement] = useState<'relative' | 'free'>('relative');
  const [dir, setDir] = useState<PlaceRelationDir>('north');
  const [refId, setRefId] = useState<string | null>(null);
  const [fromId, setFromId] = useState<string | null>(null);
  const [toId, setToId] = useState<string | null>(null);
  const [iconTouched, setIconTouched] = useState(false);
  const [showIcons, setShowIcons] = useState(false);
  // « Fait partie de » : deviné depuis la position (« dans X », « au nord de X ») tant qu'on n'y touche pas.
  const [parentId, setParentId] = useState<string | null>(null);
  const [parentTouched, setParentTouched] = useState(false);
  const [terrain, setTerrain] = useState<PlaceTerrain>('land');
  const [shoreDir, setShoreDir] = useState<number | null>(null);
  const [isRiver, setIsRiver] = useState(false);
  const [riverFrom, setRiverFrom] = useState<string | null>(null);
  const [riverTo, setRiverTo] = useState<string | null>(null);

  // (Ré)initialise le formulaire à l'ouverture.
  useEffect(() => {
    if (!props.visible) return;
    const p = props.placeId ? appStore.get('places', props.placeId) : undefined;
    const was: Mode | null = p ? (p.kind === 'vehicle' ? 'vehicle' : p.real ? 'real' : 'dream') : null;
    const m: Mode = (p && props.changeMode) || was || props.initialMode || 'real';
    // Changement de nature : les choix d'emplacement de la nouvelle nature repartent de zéro.
    const fresh = !p || m !== was;
    setMode(m);
    setName(p?.name ?? '');
    setIcon(p?.icon ?? (m === 'vehicle' ? 'sailboat' : m === 'dream' ? 'wood-cabin' : 'house'));
    setSize(p?.size ?? (m === 'vehicle' ? 2 : 3));
    setGeo(!fresh && p?.real && p.lat !== undefined && p.lon !== undefined ? { name: p.name, address: p.address ?? '', lat: p.lat, lon: p.lon } : null);
    setQuery(fresh && m === 'real' ? (p?.name ?? props.initialName ?? '') : '');
    if (!p && m !== 'real' && props.initialName) setName(props.initialName);
    setResults([]);
    setSearchError(null);
    setPlacement(!fresh && p?.relation ? 'relative' : !fresh ? 'free' : 'relative');
    setDir((!fresh && p?.relation?.dir) || 'north');
    setRefId((!fresh && p?.relation?.placeId) || null);
    setFromId((!fresh && p?.route?.fromId) || null);
    setToId((!fresh && p?.route?.toId) || null);
    setIconTouched(!!p);
    setShowIcons(false);
    setParentId(p?.parentId ?? null);
    setParentTouched(p?.parentId !== undefined);
    setTerrain(p?.terrain ?? 'land');
    setShoreDir(p?.shoreDir ?? null);
    setIsRiver(!!p?.river);
    setRiverFrom(p?.river?.fromId ?? null);
    setRiverTo(p?.river?.toId ?? null);
  }, [props.visible, props.placeId, props.changeMode]);

  const getPlace = (pid: string) => appStore.get('places', pid);
  /** Parent deviné : « dans X » → X ; « au nord de X » → le parent de X. */
  const autoParent = useMemo(() => {
    if (placement !== 'relative' || !refId) return null;
    const ref = appStore.get('places', refId);
    if (!ref || ref.kind !== 'place') return null;
    return dir === 'in' ? ref.id : effectiveParentId(ref, getPlace);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placement, refId, dir, props.visible]);
  const shownParent = parentTouched ? parentId : autoParent;
  // On ne peut pas ranger un lieu dans lui-même, ni dans un lieu qui est déjà dedans.
  const notParents = useMemo(() => {
    if (!existing) return [];
    const key = `place:${existing.id}`;
    return appStore
      .list('places')
      .filter((p) => p.id === existing.id || placeAncestry(p, getPlace).some((n) => n.key === key))
      .map((p) => p.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id, props.visible]);

  // Recherche de vrais lieux (après une petite pause de frappe).
  const searchSeq = useRef(0);
  useEffect(() => {
    if (mode !== 'real' || query.trim().length < 2) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const t = setTimeout(() => {
      searchPlaces(query)
        .then((r) => {
          if (seq !== searchSeq.current) return;
          setResults(r);
          setSearchError(r.length ? null : 'Aucun lieu trouvé.');
        })
        .catch((e) => seq === searchSeq.current && setSearchError(`Recherche impossible : vérifie ta connexion internet. (${e instanceof Error ? e.message : e})`))
        .finally(() => seq === searchSeq.current && setSearching(false));
    }, 450);
    return () => clearTimeout(t);
  }, [query, mode]);

  function chooseGeo(r: GeoResult) {
    setGeo(r);
    setName(r.name);
    setSize(suggestedSize(r.osmType));
    if (!iconTouched) setIcon(suggestedIcon(r.osmKey, r.osmType));
    setResults([]);
    setQuery('');
  }

  // Doublons (demande de la personne : une maison recréée par erreur au même endroit) : on propose de reprendre
  // le lieu qui existe déjà. On peut quand même en créer un nouveau.
  const duplicate = useMemo(() => {
    if (existing || !props.visible) return undefined;
    const list = appStore.list('places');
    if (mode === 'real') {
      if (!geo) return undefined;
      return realPlaceNear(list, geo) ?? sameName(list.filter((p) => p.kind === 'place' && p.real), name);
    }
    return sameName(
      list.filter((p) => (mode === 'vehicle' ? p.kind === 'vehicle' : p.kind === 'place' && !p.real)),
      name,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id, props.visible, mode, geo, name]);

  function reuse(id: string) {
    props.onSaved?.(id);
    props.onClose();
  }

  const canSave =
    name.trim().length > 0 &&
    (mode === 'real' ? !!geo : mode === 'vehicle' ? !!fromId && !!toId && fromId !== toId : placement === 'free' || !!refId);

  function save() {
    if (!canSave) return;
    const id = existing?.id ?? appStore.newId();
    const base = {
      name: name.trim(),
      icon,
      size,
      ...(mode !== 'vehicle' && (terrain !== 'land' || existing?.terrain) ? { terrain } : {}),
      ...(mode !== 'vehicle' && terrain === 'shore' ? { shoreDir } : {}),
      ...(mode !== 'vehicle' && (isRiver || existing?.river)
        ? { river: terrain === 'water' && isRiver ? { ...existing?.river, fromId: riverFrom, toId: riverTo } : undefined }
        : {}),
    };
    // Un lieu qui n'est plus un vrai lieu n'a plus de place « dans ta vie » (chez moi…).
    if (existing?.role && existing.role !== 'passage' && mode !== 'real') Object.assign(base, { role: 'passage' });
    if (mode === 'real' && geo) {
      appStore.save('places', id, { ...base, kind: 'place', real: true, lat: geo.lat, lon: geo.lon, address: geo.address, ...(geo.admin ? { admin: geo.admin } : {}) });
    } else if (mode === 'vehicle') {
      appStore.save('places', id, { ...base, kind: 'vehicle', real: false, route: { ...existing?.route, fromId: fromId!, toId: toId! } });
    } else {
      let pos: { lat: number; lon: number };
      let relation: Place['relation'] | undefined;
      const ref = refId ? appStore.get('places', refId) : undefined;
      if (placement === 'relative' && ref && ref.lat !== undefined && ref.lon !== undefined) {
        relation = { dir, placeId: ref.id };
        const changed = !existing || existing.relation?.dir !== dir || existing.relation?.placeId !== ref.id || existing.size !== size;
        pos = changed || existing?.lat === undefined ? relativePosition({ lat: ref.lat, lon: ref.lon, size: ref.size }, dir, size) : { lat: existing.lat!, lon: existing.lon! };
      } else if (existing?.lat !== undefined && existing.lon !== undefined && existing.kind === 'place') {
        pos = { lat: existing.lat, lon: existing.lon };
      } else {
        const ctx = (props.contextPlaceIds ?? []).map((pid) => appStore.get('places', pid)).filter((p): p is Place => !!p && p.kind === 'place');
        const v = getLastMapView() ?? DEFAULT_CENTER;
        pos = defaultImaginaryPosition(ctx, { lat: v.lat, lon: v.lon });
      }
      const layer = relation?.dir === 'in' && ref ? Math.max(existing?.layer ?? 0, (ref.layer ?? 0) + 1) : existing?.layer;
      const parent = parentTouched ? { parentId: parentId && !notParents.includes(parentId) ? parentId : null } : {};
      appStore.save('places', id, { ...base, kind: 'place', real: false, ...pos, relation, layer, ...parent });
    }
    props.onSaved?.(id);
    props.onClose();
  }

  const usage = existing ? placeUsage(existing.id) : null;
  async function remove() {
    if (!existing || !usage?.deletable) return;
    const ok = await confirmAsync(existing.kind === 'vehicle' ? 'Supprimer ce véhicule ?' : 'Supprimer ce lieu ?', `« ${existing.name} » disparaîtra de la carte.`, 'Supprimer');
    if (!ok) return;
    appStore.remove('places', existing.id);
    props.onDeleted?.(existing.id);
    props.onClose();
  }

  const title = existing && props.changeMode ? (mode === 'vehicle' ? 'En faire un véhicule' : mode === 'real' ? 'En faire un lieu réel' : 'En faire un lieu imaginaire') : existing ? `Modifier ${mode === 'vehicle' ? 'le véhicule' : 'le lieu'}` : mode === 'vehicle' ? 'Nouveau véhicule' : 'Nouveau lieu';

  return (
    <Modal visible={props.visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={props.onClose}>
      <View style={[styles.backdrop, wide && styles.backdropWide]}>
        <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={[styles.sheet, wide ? { width: 620, maxHeight: height - 48 } : { flex: 1 }]}>
          <View style={styles.head}>
            <Title size={24} style={{ flex: 1 }}>
              {title}
            </Title>
            <IconButton image="fermer" size={18} label="Fermer" onPress={props.onClose} testID="place-close" />
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {!existing && (
              <Segmented
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  if (!iconTouched) setIcon(m === 'vehicle' ? 'sailboat' : m === 'dream' ? 'wood-cabin' : 'house');
                  setSize(m === 'vehicle' ? 2 : 3);
                }}
                options={[
                  { value: 'real', label: 'Réel', image: 'lieu-reel' },
                  { value: 'dream', label: 'Imaginaire', image: 'imaginaire' },
                  { value: 'vehicle', label: 'Véhicule', image: 'vehicule' },
                ]}
                testID="place-mode"
              />
            )}

            {mode === 'real' && (
              <View style={styles.block}>
                <Label>OÙ EST-CE, POUR DE VRAI ?</Label>
                {geo ? (
                  <View style={styles.chosen}>
                    <AppIcon name="epingle" size={26} />
                    <View style={{ flex: 1 }}>
                      <Txt weight="semi">{geo.name}</Txt>
                      {!!geo.address && (
                        <Txt muted size={14} numberOfLines={2}>
                          {geo.address}
                        </Txt>
                      )}
                    </View>
                    <Button small variant="ghost" label="Changer" onPress={() => setGeo(null)} testID="geo-change" />
                  </View>
                ) : (
                  <>
                    <Field value={query} onChangeText={setQuery} placeholder="Chercher : Montpellier, plage du Lez, Central Park…" autoFocus testID="geo-search" />
                    {searching && <ActivityIndicator color={colors.accent} />}
                    {!!searchError && !searching && (
                      <Txt faint size={15}>
                        {searchError}
                      </Txt>
                    )}
                    {results.map((r, i) => (
                      <Pressable
                        key={`${r.name}-${i}`}
                        onPress={() => chooseGeo(r)}
                        accessibilityRole="button"
                        testID="geo-result"
                        style={({ hovered, pressed }: PressState) => [styles.result, (hovered || pressed) && { backgroundColor: colors.surfaceHover }]}
                      >
                        <AppIcon name="epingle" size={24} />
                        <View style={{ flex: 1 }}>
                          <Txt>{r.name}</Txt>
                          {!!r.address && (
                            <Txt faint size={14} numberOfLines={1}>
                              {r.address}
                            </Txt>
                          )}
                        </View>
                      </Pressable>
                    ))}
                  </>
                )}
              </View>
            )}

            {(mode !== 'real' || geo) && (
              <View style={styles.block}>
                <Label>{mode === 'real' ? 'NOM SUR LA CARTE' : 'NOM'}</Label>
                <Field
                  value={name}
                  onChangeText={setName}
                  placeholder={mode === 'vehicle' ? 'Le train de nuit, une barque…' : 'La cabane de la sorcière…'}
                  testID="place-name"
                />
              </View>
            )}

            {!!duplicate && (
              <View style={styles.dup} testID="place-duplicate">
                <PlaceIcon name={duplicate.icon} size={34} color={duplicate.real ? colors.ink : colors.ochre} />
                <View style={{ flex: 1, minWidth: 180 }}>
                  <Txt weight="semi">Tu as déjà ce lieu : « {duplicate.name} »</Txt>
                  <Txt faint size={14} numberOfLines={2}>
                    {placeModeLabel(duplicate)}
                    {duplicate.address ? ` · ${duplicate.address}` : ''}. Reprends-le plutôt que d’en créer un deuxième.
                  </Txt>
                </View>
                <Button small variant="primary" label={`Reprendre « ${duplicate.name} »`} onPress={() => reuse(duplicate.id)} testID="place-reuse-duplicate" />
              </View>
            )}

            {mode === 'dream' && (
              <View style={styles.block}>
                <Label>OÙ SE TROUVE-T-IL ?</Label>
                <Segmented
                  value={placement}
                  onChange={setPlacement}
                  options={[
                    { value: 'relative', label: 'Par rapport à un lieu' },
                    { value: 'free', label: 'Je le placerai moi-même' },
                  ]}
                  testID="placement"
                />
                {placement === 'relative' ? (
                  <>
                    <View style={styles.wrap}>
                      {DIRS.map((d) => (
                        <Chip key={d.value} label={d.label} selected={dir === d.value} onPress={() => setDir(d.value)} testID={`dir-${d.value}`} />
                      ))}
                    </View>
                    <PlaceChooser value={refId} onChange={(v) => setRefId(v || null)} exclude={existing ? [existing.id] : []} onlyPlaces testID="ref" />
                  </>
                ) : (
                  <Txt muted size={15}>
                    Il apparaîtra près des autres lieux du rêve. Fais-le glisser sur la carte pour le mettre où tu veux.
                  </Txt>
                )}
              </View>
            )}

            {mode === 'dream' && (
              <View style={styles.block} testID="parent-block">
                <Label>FAIT PARTIE DE</Label>
                <PlaceChooser
                  value={shownParent}
                  onChange={(v) => {
                    setParentTouched(true);
                    setParentId(v || null);
                  }}
                  exclude={notParents}
                  onlyPlaces
                  placeholder="Chercher le lieu qui le contient…"
                  testID="parent"
                />
              </View>
            )}

            {mode === 'vehicle' && (
              <View style={styles.block}>
                <Label>TRAJET</Label>
                <Txt muted size={15}>
                  Le véhicule circule entre deux lieux : à chaque ouverture de la carte, il sera à un autre endroit de son trajet.
                </Txt>
                <Txt weight="semi">Départ</Txt>
                <PlaceChooser value={fromId} onChange={(v) => setFromId(v || null)} exclude={toId ? [toId] : []} onlyPlaces testID="from" />
                <Txt weight="semi">Arrivée</Txt>
                <PlaceChooser value={toId} onChange={(v) => setToId(v || null)} exclude={fromId ? [fromId] : []} onlyPlaces testID="to" />
              </View>
            )}

            {(mode !== 'real' || geo) && (
              <>
                <View style={styles.block}>
                  <Label>DESSIN</Label>
                  {showIcons ? (
                    <IconPicker
                      value={icon}
                      kind={mode === 'vehicle' ? 'vehicle' : 'place'}
                      onChange={(n) => {
                        setIcon(n);
                        setIconTouched(true);
                      }}
                    />
                  ) : (
                    <Pressable
                      onPress={() => setShowIcons(true)}
                      accessibilityRole="button"
                      testID="choose-icon"
                      style={({ hovered }: PressState) => [styles.chosen, hovered && { backgroundColor: colors.surfaceHover }]}
                    >
                      <PlaceIcon name={icon} size={44} />
                      <Txt style={{ flex: 1 }}>Choisir un autre dessin</Txt>
                      <AppIcon name="voir-plus" size={20} />
                    </Pressable>
                  )}
                </View>
                <View style={styles.block}>
                  <Label>TAILLE SUR LA CARTE</Label>
                  <SizePicker value={size} onChange={setSize} />
                </View>
                {mode !== 'vehicle' && (
                  <View style={styles.block}>
                    <Label>TERRE OU EAU</Label>
                    <Segmented
                      value={terrain}
                      onChange={setTerrain}
                      options={[
                        { value: 'land', label: 'Terre' },
                        { value: 'island', label: 'Île' },
                        { value: 'shore', label: 'Rivage' },
                        { value: 'water', label: 'Eau' },
                      ]}
                      testID="terrain"
                    />
                  </View>
                )}
                {mode !== 'vehicle' && terrain === 'shore' && (
                  <View style={styles.block}>
                    <Label>CÔTÉ DE L’EAU</Label>
                    <View style={styles.wrap}>
                      <Chip label="Le plus proche" selected={shoreDir === null} onPress={() => setShoreDir(null)} testID="shore-auto" />
                      {SHORE_DIRS.map((d) => (
                        <Chip key={d.deg} label={d.label} selected={shoreDir === d.deg} onPress={() => setShoreDir(d.deg)} testID={`shore-${d.deg}`} />
                      ))}
                    </View>
                  </View>
                )}
                {mode !== 'vehicle' && terrain === 'water' && (
                  <View style={styles.block}>
                    <Label>FORME</Label>
                    <Segmented
                      value={isRiver ? 'river' : 'body'}
                      onChange={(v) => setIsRiver(v === 'river')}
                      options={[
                        { value: 'body', label: 'Lac ou mer' },
                        { value: 'river', label: 'Rivière' },
                      ]}
                      testID="water-form"
                    />
                    {isRiver && (
                      <>
                        <Txt weight="semi">Prend sa source</Txt>
                        <Txt faint size={14}>
                          Sans choix : ici.
                        </Txt>
                        <PlaceChooser value={riverFrom} onChange={(v) => setRiverFrom(v || null)} exclude={existing ? [existing.id] : []} onlyPlaces testID="river-from" />
                        <Txt weight="semi">Se jette dans</Txt>
                        <Txt faint size={14}>
                          Sans choix : dans l’eau la plus proche.
                        </Txt>
                        <PlaceChooser value={riverTo} onChange={(v) => setRiverTo(v || null)} exclude={existing ? [existing.id] : []} onlyPlaces testID="river-to" />
                      </>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
          <View style={styles.foot}>
            {existing && usage?.deletable && <Button label="Supprimer" image="supprimer" variant="danger" onPress={remove} testID="place-delete" />}
            <View style={{ flex: 1 }} />
            <Button label="Annuler" variant="ghost" onPress={props.onClose} />
            <Button label={existing ? 'Enregistrer' : 'Ajouter'} image="coche" variant="primary" onPress={save} disabled={!canSave} testID="place-save" />
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,4,12,0.7)' },
  backdropWide: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: colors.bg, borderRadius: 18, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
  body: { padding: 18, gap: 18 },
  block: { gap: 10 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.borderSoft, flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dup: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.accent, backgroundColor: 'rgba(212,143,82,0.08)', flexWrap: 'wrap' },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, minHeight: 52 },
  sizeTrack: { height: 48, justifyContent: 'center', marginHorizontal: 14 },
  sizeLine: { position: 'absolute', left: 0, right: 0, top: 23, height: 2, borderRadius: 1, backgroundColor: colors.border },
  sizeLineOn: { position: 'absolute', left: 0, top: 23, height: 2, borderRadius: 1, backgroundColor: colors.ochre },
  sizeStep: { position: 'absolute', top: 24, backgroundColor: colors.faint },
  sizeThumb: { position: 'absolute', top: 24, width: 26, height: 26, marginLeft: -13, marginTop: -13, borderRadius: 13, borderWidth: 2, borderColor: colors.ochre, backgroundColor: 'rgba(212,143,82,0.18)' },
  sizeEnds: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sizeLabel: { color: colors.muted, fontFamily: fonts.body, fontSize: 13 },
});
