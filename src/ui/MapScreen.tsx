import { AppIcon, type AppIconName } from './AppIcon';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { appStore, useStoreVersion } from '../data/appStore';
import { placeUsage, placeUsageReason } from '../data/placeUsage';
import { confirmAsync } from '../platform/dialogs';
import type { PlaceTerrain } from '../data/types';
import { DreamMap } from '../map/DreamMap';
import { useMapPlaces } from '../map/useMapPlaces';
import { useAdminRepair } from '../map/adminRepair';
import { Button, Field, Txt, type PressState } from './components';
import { DetailSheet } from './DetailSheet';
import { BottomSheet, type SnapState } from './place/BottomSheet';
import { panelShadow, PlacePanel, PLACE_PANEL_BG } from './place/PlacePanel';
import { Chip, TERR_L } from './place/PlaceSettings';
import { colors } from './theme';

/** L'atlas : la carte de tous les rêves, et la fiche du lieu touché. */
export function MapScreen(props: {
  phone: boolean;
  bottomInset: number;
  onOpenDream: (id: string) => void;
  /** « Rêver ici » : un nouveau rêve avec ce lieu. */
  onDreamHere?: (placeId: string) => void;
  focus: { id: string; n: number } | null;
}) {
  useStoreVersion();
  const [selected, setSelectedRaw] = useState<string | null>(null);
  // « Glisser » : le lieu imaginaire ne se déplace qu'après avoir touché ce bouton (évite les erreurs).
  const [dragId, setDragId] = useState<string | null>(null);
  // Dessin du trajet d'un véhicule : chaque touche sur la carte ajoute un point.
  const [draw, setDraw] = useState<{ id: string; points: [number, number][] } | null>(null);
  const places = useMapPlaces(null, dragId);
  const version = useStoreVersion();
  const areas = useMemo(
    () => appStore.list('areas').map((a) => ({ id: a.id, kind: a.kind, placeId: a.placeId, autoName: a.autoName, name: a.name, createdAt: a.createdAt })),
    [version],
  );
  const strokes = useMemo(
    () => appStore.list('strokes').map((st) => ({ id: st.id, mode: st.mode, points: st.points, radius: st.radius, createdAt: st.createdAt })),
    [version],
  );
  // Renommer une terre ou une eau (on touche son nom sur la carte).
  const [areaEdit, setAreaEdit] = useState<{ kind: 'land' | 'water'; placeId?: string; autoName: string; name: string; areaId: string | null } | null>(null);
  const [areaDraft, setAreaDraft] = useState('');
  function closeArea() {
    const a = areaEdit;
    setAreaEdit(null);
    if (!a) return;
    const name = areaDraft.trim();
    if (!name || name === a.name) return;
    if (name === a.autoName) {
      if (a.areaId) appStore.remove('areas', a.areaId);
      return;
    }
    if (a.areaId) appStore.save('areas', a.areaId, { name });
    else appStore.save('areas', appStore.newId(), a.kind === 'land' ? { kind: 'land', placeId: a.placeId, name } : { kind: 'water', autoName: a.autoName, name });
  }
  const setSelected = (id: string | null) => {
    if (draw) return; // pendant le dessin, la carte sert à poser les points
    setSelectedRaw(id);
    if (id !== dragId) setDragId(null);
    if (id !== selected) {
      setToolsOpen(false);
      setSnap('peek');
    }
  };
  const [toolsOpen, setToolsOpen] = useState(false);
  const [snap, setSnap] = useState<SnapState>('peek');
  const [localFocus, setLocalFocus] = useState<{ id: string; n: number } | null>(null);
  const place = selected ? appStore.get('places', selected) : undefined;
  useEffect(() => {
    if (!props.focus) return;
    setSelectedRaw(props.focus.id);
    setToolsOpen(false);
    setSnap('peek');
  }, [props.focus]);
  const focus = localFocus && (!props.focus || localFocus.n > props.focus.n) ? localFocus : props.focus;

  const usage = place ? placeUsage(place.id) : null;
  useAdminRepair();
  async function removePlace() {
    if (!place || !usage?.deletable) return;
    const ok = await confirmAsync(place.kind === 'vehicle' ? 'Supprimer ce véhicule ?' : 'Supprimer ce lieu ?', `« ${place.name} » disparaîtra de la carte.`, 'Supprimer');
    if (!ok) return;
    appStore.remove('places', place.id);
    setSelectedRaw(null);
  }

  function relayer(dir: 1 | -1) {
    if (!place) return;
    const layers = appStore.list('places').map((p) => p.layer ?? 0);
    const layer = dir === 1 ? Math.max(0, ...layers) + 1 : Math.min(0, ...layers) - 1;
    appStore.save('places', place.id, { layer });
  }

  const toolsOn = toolsOpen || !!draw;
  const tools = place && (
    <View style={{ gap: 10 }} testID="place-map-tools">
      {dragId === place.id && (
        <Txt size={14} style={{ color: colors.ochre }} testID="drag-hint">
          Fais-le glisser sur la carte, puis retouche le bouton pour terminer.
        </Txt>
      )}
      {draw?.id === place.id ? (
        <View style={{ gap: 8 }} testID="route-draw">
          <Txt size={14} style={{ color: colors.ochre }}>
            Touche la carte pour poser les points {place.kind === 'vehicle' ? 'du trajet' : 'du cours'} ({draw.points.length} point{draw.points.length > 1 ? 's' : ''}).
          </Txt>
          <View style={styles.actions}>
            <Tool image="retirer-point" label="Retirer le dernier point" onPress={() => setDraw({ ...draw, points: draw.points.slice(0, -1) })} testID="route-undo" />
            <Tool image="supprimer" label="Tout effacer" onPress={() => setDraw({ ...draw, points: [] })} testID="route-clear" />
            <Tool image="fermer" label="Annuler" onPress={() => setDraw(null)} testID="route-cancel" />
            <Button
              small
              variant="primary"
              label="Enregistrer"
              image="enregistrer-encre"
              onPress={() => {
                const points = draw.points.length >= 2 ? draw.points : undefined;
                if (place.kind === 'vehicle') {
                  const route = place.route ?? { fromId: '', toId: '' };
                  appStore.save('places', place.id, { route: { ...route, points } });
                } else appStore.save('places', place.id, { river: { ...place.river, points } });
                setDraw(null);
              }}
              testID="route-save"
            />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.actions}>
            <Tool image="recentrer-fin" label="Centrer" onPress={() => setLocalFocus({ id: place.id, n: Date.now() })} testID="place-center" />
            <Tool image="devant" label="Devant" onPress={() => relayer(1)} testID="place-front" />
            <Tool image="derriere" label="Derrière" onPress={() => relayer(-1)} testID="place-back" />
            {place.kind === 'place' && !place.real && (
              <Tool image="glisser" label={dragId === place.id ? 'Terminer le déplacement' : 'Déplacer (glisser sur la carte)'} active={dragId === place.id} onPress={() => setDragId(dragId === place.id ? null : place.id)} testID="place-drag" />
            )}
            {place.kind === 'vehicle' && (
              <Tool
                image="dessiner-trajet"
                label="Dessiner le trajet"
                onPress={() => {
                  setDraw({ id: place.id, points: place.route?.points ?? [] });
                  setSnap('peek');
                }}
                testID="route-draw-start"
              />
            )}
            {place.terrain === 'water' && place.river && (
              <Tool
                image="dessiner-riviere"
                label="Dessiner le cours de la rivière à la main"
                onPress={() => {
                  setDraw({ id: place.id, points: place.river?.points ?? [] });
                  setSnap('peek');
                }}
                testID="river-draw-start"
              />
            )}
            {place.terrain === 'water' && !!place.river?.points?.length && (
              <Tool image="cours-auto" label="Revenir au cours automatique" onPress={() => appStore.save('places', place.id, { river: { ...place.river, points: undefined } })} testID="river-auto" />
            )}
            {usage?.deletable && <Tool image="supprimer" label={place.kind === 'vehicle' ? 'Supprimer ce véhicule' : 'Supprimer ce lieu'} onPress={removePlace} testID="place-remove" />}
          </View>
          {place.kind === 'place' && (
            <View style={styles.terrain}>
              <Txt faint size={13} style={{ letterSpacing: 1.5 }}>
                TERRE OU EAU
              </Txt>
              {(Object.keys(TERR_L) as PlaceTerrain[]).map((t) => (
                <Chip key={t} label={TERR_L[t]} on={(place.terrain ?? 'land') === t} onPress={() => appStore.save('places', place.id, { terrain: t })} testID={`map-terrain-${t}`} />
              ))}
            </View>
          )}
        </>
      )}
      {usage && !usage.deletable && (
        <Txt faint size={13} testID="place-in-use">
          {placeUsageReason(usage)}
        </Txt>
      )}
    </View>
  );

  const panelProps = place && {
    placeId: place.id,
    context: 'map' as const,
    phone: props.phone,
    onClose: () => setSelected(null),
    onOpenDream: props.onOpenDream,
    onOpenPlace: (id: string) => {
      setSelected(id);
      setLocalFocus({ id, n: Date.now() });
    },
    onDreamHere: props.onDreamHere,
    tools: { open: toolsOn, onToggle: () => setToolsOpen(!toolsOpen), content: tools },
  };
  const panel =
    panelProps &&
    (props.phone ? (
      <BottomSheet key={place.id} snap={snap} onSnap={setSnap} onClose={draw ? undefined : () => setSelected(null)} background={PLACE_PANEL_BG} testID="place-sheet">
        <PlacePanel {...panelProps} layout="sheet" />
      </BottomSheet>
    ) : (
      <View style={[styles.floating, panelShadow]}>
        <PlacePanel {...panelProps} layout="column" />
      </View>
    ));

  return (
    <View style={styles.fill}>
      <DreamMap
        places={places}
        selectedId={selected}
        focus={focus}
        onSelect={setSelected}
        onMove={(id, lat, lon) => appStore.save('places', id, { lat, lon })}
        route={draw ? draw.points : place?.kind === 'vehicle' ? vehicleLine(place) : null}
        drawing={!!draw}
        onTap={(lat, lon) => draw && setDraw({ ...draw, points: [...draw.points, [lat, lon]] })}
        areas={areas}
        strokes={strokes}
        onStroke={(st) => appStore.save('strokes', appStore.newId(), st)}
        onStrokeUndo={() => {
          const last = strokes.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
          if (last) appStore.remove('strokes', last.id);
        }}
        onArea={(a) => {
          if (draw) return;
          setAreaEdit(a);
          setAreaDraft(a.name);
        }}
      />
      {panel}
      <DetailSheet visible={!!areaEdit} title={areaEdit?.kind === 'land' ? 'Nom de cette terre' : 'Nom de cette eau'} phone={props.phone} onClose={closeArea} testID="area-sheet">
        <Field value={areaDraft} onChangeText={setAreaDraft} placeholder={areaEdit?.autoName} onSubmitEditing={closeArea} autoFocus testID="area-name" />
        {!!areaEdit && (
          <Txt faint size={14}>
            Nom automatique : {areaEdit.autoName}
          </Txt>
        )}
        {!!areaEdit?.areaId && (
          <Button
            label="Revenir au nom automatique"
            variant="ghost"
            onPress={() => {
              appStore.remove('areas', areaEdit.areaId!);
              setAreaEdit(null);
            }}
            testID="area-auto"
          />
        )}
      </DetailSheet>
    </View>
  );
}

/** Trajet d'un véhicule à montrer : celui dessiné, sinon la ligne entre ses deux lieux. */
function vehicleLine(p: { route?: { fromId: string; toId: string; points?: [number, number][] } }): [number, number][] | null {
  if (p.route?.points && p.route.points.length >= 2) return p.route.points;
  const a = p.route ? appStore.get('places', p.route.fromId) : undefined;
  const b = p.route ? appStore.get('places', p.route.toId) : undefined;
  if (a?.lat === undefined || a.lon === undefined || b?.lat === undefined || b.lon === undefined) return null;
  return [
    [a.lat, a.lon],
    [b.lat, b.lon],
  ];
}

/** Bouton de la fiche lieu : juste l'icône (le nom s'affiche au survol et est lu par les lecteurs d'écran). */
function Tool(props: { image?: AppIconName; icon?: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; active?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: !!props.active }}
      {...({ title: props.label } as object)}
      testID={props.testID}
      style={({ hovered, pressed }: PressState) => [styles.tool, props.active && styles.toolOn, (hovered || pressed) && !props.active && { backgroundColor: colors.surfaceHover }]}
    >
      {props.image ? <AppIcon name={props.image} size={26} /> : <Ionicons name={props.icon ?? 'ellipse'} size={22} color={colors.accent} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tool: { width: 48, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  toolOn: { borderColor: colors.accent, backgroundColor: colors.surfaceActive },
  fill: { flex: 1, backgroundColor: colors.paper },
  floating: { position: 'absolute', left: 14, top: 14, bottom: 14, width: 420, maxWidth: '92%', borderRadius: 16, backgroundColor: PLACE_PANEL_BG, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderSoft },
  terrain: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
