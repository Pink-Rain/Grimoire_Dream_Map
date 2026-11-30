/**
 * Les réglages d'un lieu (« Modifier » de la page d'un lieu, sur la carte et dans les statistiques ; avant : « ✎ Modifier »
 * de la carte postale de la fiche) : nom, nature (rouvre PlaceEditor avec `changeMode`), terre ou eau, taille (13 crans),
 * dans ta vie, adresse / trajet / où (« Changer »), dessin, tache de la carte (Automatique ou une couleur fixée).
 * Tout s'enregistre tout de suite.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { appStore, useStoreVersion } from '../../data/appStore';
import { placeSizeLabel, type Place, type PlaceRole, type PlaceTerrain } from '../../data/types';
import { effectiveParentId } from '../../map/cluster';
import { kindOfPlace } from '../../stats/placeStats';
import { AppIcon, type AppIconName } from '../AppIcon';
import { type PressState } from '../components';
import { PlaceIcon } from '../IconPicker';
import { PlaceEditor } from '../PlaceEditor';
import { colors, DREAM_COLORS, fonts } from '../theme';

const GOLD = '#e8c48f';
const MUTE = colors.faint;
const DIM = '#5a5380';

export const REL: Record<string, string> = { in: 'Dans', north: 'Au nord de', south: 'Au sud de', east: 'À l’est de', west: 'À l’ouest de', near: 'Près de' };
export const TERR_L: Record<PlaceTerrain, string> = { land: 'Terre', island: 'Île', water: 'Eau', shore: 'Rivage' };
export const ROLES: [PlaceRole, string][] = [
  ['home', 'Chez moi'],
  ['old', 'Ancien chez moi'],
  ['regular', 'Lieu régulier'],
  ['passage', 'De passage'],
];
/** Icônes dessinées de la nature d'un lieu (les mêmes que dans le formulaire). */
export const NATURE_IMG = { real: 'lieu-reel', imag: 'imaginaire', veh: 'vehicule' } as const;
/** Icônes dessinées de « Dans ta vie » (commande n° 4). */
export const ROLE_IMG: Record<PlaceRole, AppIconName> = { home: 'chez-moi', old: 'ancien-chez-moi', regular: 'lieu-regulier', passage: 'de-passage' };

const BLOB: [number, number, number, number][] = [
  [48, 52, 44, 56],
  [60, 40, 52, 48],
  [42, 58, 60, 40],
  [55, 45, 40, 60],
];

export const savePlace = (id: string, fields: Partial<Place>) => appStore.save('places', id, fields);

/** Choisir « Chez moi » : l'ancien « chez moi » devient « Ancien chez moi » (un seul centre des distances). */
export function setRole(id: string, role: PlaceRole) {
  if (role === 'home') for (const p of appStore.list('places')) if (p.id !== id && !p.deleted && p.role === 'home') savePlace(p.id, { role: 'old' });
  savePlace(id, { role });
}

export function Chip(props: { label: string; on?: boolean; onPress: () => void; small?: boolean; image?: AppIconName; testID?: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!props.on }}
      testID={props.testID}
      style={({ hovered }: PressState) => [styles.chip, props.on ? styles.chipOn : hovered && { backgroundColor: colors.surfaceHover }]}
    >
      {!!props.image && <AppIcon name={props.image} size={18} />}
      <Text style={[styles.chipText, props.small && { fontSize: 12 }, props.on && { color: colors.accentText }]}>{props.label}</Text>
    </Pressable>
  );
}

export function EditRow(props: { label: string; children: ReactNode; note?: string; noteGold?: boolean; phone: boolean }) {
  return (
    <View style={[styles.editRow, props.phone && { flexDirection: 'column', alignItems: 'flex-start', gap: 6 }]}>
      <Text style={styles.editLabel}>{props.label}</Text>
      <View style={styles.editOpts}>
        {props.children}
        {!!props.note && <Text style={[styles.editNote, props.noteGold && { color: GOLD, fontStyle: 'normal', fontFamily: fonts.body, fontSize: 14 }]}>{props.note}</Text>}
      </View>
    </View>
  );
}

/** « Montpellier, Hérault » (vrai lieu), d'après `admin`, sinon l'adresse. */
export function townOf(p: Place): string {
  return [p.admin?.city ?? p.admin?.district, p.admin?.county ?? p.admin?.state].filter(Boolean).join(', ') || (p.address ?? '').split(',').slice(1, 3).join(',').trim();
}

/** Les réglages d'un lieu. `withName` : montrer aussi le champ du nom (la carte postale le change sur place). */
export function PlaceSettings(props: { place: Place; phone: boolean; withName?: boolean }) {
  useStoreVersion();
  const p = props.place;
  const kind = kindOfPlace(p);
  const terrain: PlaceTerrain = p.terrain ?? 'land';
  const role: PlaceRole = p.role ?? 'passage';
  const isHome = kind === 'real' && role === 'home';
  const [name, setName] = useState(p.name);
  const [editor, setEditor] = useState<null | { change?: 'real' | 'dream' | 'vehicle' }>(null);
  useEffect(() => setName(p.name), [p.id, p.name]);

  // Palette : les couleurs de ses rêves (les plus fréquentes d'abord), complétée par celles des formulaires.
  const cnt = new Map<string, number>();
  for (const d of appStore.list('dreams')) if (!d.deleted && d.placeIds?.includes(p.id)) for (const c of d.colors ?? []) cnt.set(c.toLowerCase(), (cnt.get(c.toLowerCase()) ?? 0) + 1);
  const dreamCols = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const pal = [...new Set([...(p.stainColor ? [p.stainColor] : []), ...dreamCols, ...DREAM_COLORS.map((c) => c.hex)])].slice(0, 5);

  const get = (id: string) => appStore.get('places', id);
  const parent = (() => {
    const id = effectiveParentId(p, get);
    return id ? get(id) : undefined;
  })();
  const relTo = p.relation ? get(p.relation.placeId) : undefined;
  const routeTxt = p.route ? `${get(p.route.fromId)?.name ?? '?'} → ${get(p.route.toId)?.name ?? '?'}` : '';
  const town = townOf(p);
  const whereNote = kind === 'real' ? town || p.address || '' : kind === 'veh' ? routeTxt || 'aucun' : relTo && p.parentId === undefined ? `${REL[p.relation!.dir].toLowerCase()} ${relTo.name}` : parent ? `dans ${parent.name}` : 'Terres rêvées';
  const sizes = Array.from({ length: 13 }, (_, i) => 1 + i / 2);
  const toMode = { real: 'real', imag: 'dream', veh: 'vehicle' } as const;

  return (
    <View style={styles.editPanel} testID="place-sheet-panel">
      {props.withName && (
        <EditRow label="NOM" phone={props.phone}>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (t.trim()) savePlace(p.id, { name: t.trim() });
            }}
            onBlur={() => setName(p.name)}
            accessibilityLabel="Nom du lieu"
            style={styles.nameInput}
            testID="place-settings-name"
          />
        </EditRow>
      )}
      <EditRow label="NATURE" phone={props.phone}>
        {(
          [
            ['real', 'Réel'],
            ['imag', 'Imaginaire'],
            ['veh', 'Véhicule'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} label={l} image={NATURE_IMG[k]} on={kind === k} onPress={() => k !== kind && setEditor({ change: toMode[k] })} testID={`place-nature-${k}`} />
        ))}
      </EditRow>
      <EditRow label="TERRE OU EAU" phone={props.phone} note={kind === 'veh' ? 'un véhicule voyage : ni terre ni eau' : ''}>
        {kind !== 'veh' && (Object.keys(TERR_L) as PlaceTerrain[]).map((t) => <Chip key={t} label={TERR_L[t]} on={terrain === t} onPress={() => savePlace(p.id, { terrain: t })} testID={`place-terrain-${t}`} />)}
      </EditRow>
      <EditRow label="TAILLE SUR LA CARTE" phone={props.phone} note={placeSizeLabel(p.size)} noteGold>
        <AppIcon name="taille-petite" size={22} />
        {sizes.map((lv) => {
          const d = 6 + (lv - 1) * 2.6;
          return (
            <Pressable
              key={lv}
              onPress={() => savePlace(p.id, { size: lv })}
              accessibilityRole="button"
              accessibilityLabel={placeSizeLabel(lv)}
              accessibilityState={{ selected: lv === p.size }}
              style={[{ width: d + 10, height: d + 10, borderRadius: (d + 10) / 2, alignItems: 'center', justifyContent: 'center' }, lv === p.size && { borderWidth: 1.5, borderColor: GOLD }]}
            >
              <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: lv <= p.size ? GOLD : colors.border }} />
            </Pressable>
          );
        })}
        <AppIcon name="taille-grande" size={22} />
      </EditRow>
      <EditRow label="DANS TA VIE" phone={props.phone} note={kind !== 'real' ? 'seulement pour un lieu réel' : isHome ? 'les distances partent d’ici' : role === 'old' ? 'on peut mesurer depuis ici aussi' : ''}>
        {kind === 'real' && ROLES.map(([r, l]) => <Chip key={r} label={l} image={ROLE_IMG[r]} on={role === r} onPress={() => setRole(p.id, r)} testID={`place-role-${r}`} />)}
      </EditRow>
      <EditRow label={kind === 'real' ? 'ADRESSE' : kind === 'veh' ? 'TRAJET' : 'OÙ SE TROUVE-T-IL'} phone={props.phone}>
        <Chip label="Changer" small onPress={() => setEditor({})} testID="place-sheet-where" />
        <Text style={styles.whereNote} numberOfLines={2}>
          {whereNote}
        </Text>
      </EditRow>
      {props.withName && (
        <EditRow label="DESSIN" phone={props.phone}>
          <PlaceIcon name={p.icon} size={30} color={colors.ink} />
          <Chip label="Changer" small onPress={() => setEditor({})} testID="place-settings-icon" />
        </EditRow>
      )}
      <EditRow label="TACHE SUR LA CARTE" phone={props.phone} note={p.stainColor ? 'couleur fixée' : 'tes couleurs de rêve'}>
        <Chip label="Automatique" on={!p.stainColor} onPress={() => savePlace(p.id, { stainColor: null })} testID="place-stain-auto" />
        {pal.map((c, i) => {
          const [a, b, cc, dd] = BLOB[i % 4];
          const on = p.stainColor === c;
          return (
            <Pressable
              key={c}
              onPress={() => savePlace(p.id, { stainColor: c })}
              accessibilityRole="button"
              accessibilityLabel="Fixer cette couleur"
              accessibilityState={{ selected: on }}
              style={{ width: 26, height: 22, backgroundColor: c, borderTopLeftRadius: a / 4, borderTopRightRadius: b / 4, borderBottomRightRadius: cc / 4, borderBottomLeftRadius: dd / 4, borderWidth: on ? 2 : 1, borderColor: on ? '#fffaf0' : '#100e22' }}
            />
          );
        })}
      </EditRow>
      <PlaceEditor visible={!!editor} placeId={p.id} changeMode={editor?.change} onClose={() => setEditor(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  editPanel: { gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  editLabel: { width: 150, fontFamily: fonts.body, fontSize: 11, letterSpacing: 1.8, color: MUTE },
  editOpts: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  editNote: { fontFamily: fonts.bodyItalic, fontSize: 13, color: MUTE, marginLeft: 4 },
  whereNote: { flexShrink: 1, fontFamily: fonts.body, fontSize: 14, color: colors.text, marginLeft: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: GOLD, borderColor: GOLD },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: colors.text },
  nameInput: { flex: 1, minWidth: 160, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: DIM, color: '#fffaf0', fontFamily: fonts.display, fontSize: 24, lineHeight: 30, paddingVertical: 2, outlineStyle: 'none' } as object,
});
