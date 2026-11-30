/**
 * Les réglages d'une personne (« Modifier » de sa page, statistiques › Personnes ; avant : « ✎ Modifier » du camée) :
 * nom, nature (vraie / imaginaire), « Dans ta vie » (`people.link`), dessin (catalogue des personnes, avec recherche).
 * Tout s'enregistre tout de suite. `LinkChoice` = seulement « Dans ta vie » (bouton rond de la page).
 */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { appStore, useStoreVersion } from '../../data/appStore';
import { PERSON_LINKS, personLink, type Person, type PersonLink } from '../../data/types';
import { personIconXml, searchPersonIcons } from '../../map/icons';
import { type AppIconName } from '../AppIcon';
import { type PressState } from '../components';
import { colors, fonts } from '../theme';
import { Chip, EditRow } from './PlaceSettings';

const GOLD = '#e8c48f';
const MUTE = colors.faint;

/** Icônes dessinées de « Dans ta vie » d'une personne (commande n° 4). */
export const LINK_IMG: Record<PersonLink, AppIconName> = { famille: 'lien-famille', ami: 'lien-ami', amour: 'lien-amour', travail: 'lien-travail', animal: 'lien-animal', inconnu: 'lien-inconnu', personnage: 'lien-personnage' };
export const linkLabel = (p: Pick<Person, 'link' | 'real'>) => PERSON_LINKS.find((x) => x[0] === personLink(p))![1];

export const savePerson = (id: string, fields: Partial<Person>) => appStore.save('people', id, fields);

/** « Dans ta vie » : les liens possibles (un seul choisi). */
export function LinkChoice(props: { p: Person; phone: boolean; onPicked?: () => void }) {
  const link = personLink(props.p);
  return (
    <View style={styles.row} testID="person-link-choice">
      {PERSON_LINKS.map(([k, l]) => (
        <Chip
          key={k}
          label={l}
          image={LINK_IMG[k]}
          on={link === k}
          onPress={() => {
            savePerson(props.p.id, { link: k });
            props.onPicked?.();
          }}
          testID={`person-link-${k}`}
        />
      ))}
    </View>
  );
}

export function PersonSettings(props: { personId: string; phone: boolean; withName?: boolean }) {
  useStoreVersion();
  const p = appStore.get('people', props.personId);
  const [name, setName] = useState(p?.name ?? '');
  const [q, setQ] = useState('');
  useEffect(() => setName(p?.name ?? ''), [p?.id, p?.name]);
  if (!p) return null;
  const icons = searchPersonIcons(q).slice(0, 36);
  return (
    <View style={{ gap: 12 }} testID="person-settings">
      {props.withName && (
        <EditRow label="NOM" phone={props.phone}>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (t.trim()) savePerson(p.id, { name: t.trim() });
            }}
            onBlur={() => setName(p.name)}
            accessibilityLabel="Nom"
            style={styles.nameInput}
            testID="person-settings-name"
          />
        </EditRow>
      )}
      <EditRow label="NATURE" phone={props.phone}>
        <Chip label="Vraie personne" image="personne" on={p.real} onPress={() => savePerson(p.id, { real: true })} testID="person-nature-real" />
        <Chip label="Imaginaire" image="imaginaire" on={!p.real} onPress={() => savePerson(p.id, { real: false })} testID="person-nature-imag" />
      </EditRow>
      <EditRow label="DANS TA VIE" phone={props.phone}>
        {PERSON_LINKS.map(([k, l]) => (
          <Chip key={k} label={l} image={LINK_IMG[k]} on={personLink(p) === k} onPress={() => savePerson(p.id, { link: k })} testID={`person-link-${k}`} />
        ))}
      </EditRow>
      <EditRow label="ICÔNE" phone={props.phone} note="tes icônes dessinées viendront ici">
        <View style={{ width: '100%', gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip label="Son initiale" on={!p.icon} onPress={() => savePerson(p.id, { icon: null })} testID="person-icon-none" />
            <TextInput value={q} onChangeText={setQ} placeholder="Chercher un dessin…" placeholderTextColor={MUTE} style={styles.iconSearch} testID="person-icon-search" />
          </View>
          <ScrollView style={{ maxHeight: 170 }} contentContainerStyle={styles.iconGrid}>
            {icons.map((ic) => {
              const on = p.icon === ic.name;
              return (
                <Pressable
                  key={ic.name}
                  onPress={() => savePerson(p.id, { icon: ic.name })}
                  accessibilityLabel={ic.label}
                  accessibilityState={{ selected: on }}
                  style={({ hovered }: PressState) => [styles.iconCell, on && styles.iconCellOn, !on && hovered && { backgroundColor: colors.surfaceHover }]}
                >
                  <SvgXml xml={personIconXml(ic.name, colors.text)!} width={24} height={24} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </EditRow>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  nameInput: { flex: 1, minWidth: 180, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#5a5380', color: '#fffaf0', fontFamily: fonts.display, fontSize: 24, lineHeight: 30, paddingVertical: 2, outlineStyle: 'none' } as object,
  iconSearch: { flex: 1, minWidth: 160, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, fontFamily: fonts.body, fontSize: 14, outlineStyle: 'none' } as object,
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconCell: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  iconCellOn: { backgroundColor: GOLD + '33', borderColor: GOLD, borderWidth: 1.5 },
});
