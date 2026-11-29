/**
 * Les réglages d'apparence d'un widget (coloris, bordure, couleur des icônes) : utilisés par Réglages › Widgets
 * et par l'écran « Paramètres » du widget (appui long sur le widget).
 */
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { colors, fonts } from '../ui/theme';
import { ICON_COLOR_WIDGETS, ICON_COLORS, THEMES, type WidgetName, type WidgetSettings } from './themes';

export function WidgetStyleEditor(props: { name: WidgetName; settings: WidgetSettings; onChange: (s: WidgetSettings) => void }) {
  const { settings } = props;
  const set = (s: Partial<WidgetSettings>) => props.onChange({ ...settings, ...s });
  return (
    <View style={styles.box}>
      <Text style={styles.section}>Coloris</Text>
      <View style={styles.wrap}>
        {THEMES.map((t) => (
          <Pill key={t.id} label={t.name} swatch={t.swatch} selected={settings.theme === t.id} onPress={() => set({ theme: t.id })} />
        ))}
      </View>

      <View style={styles.row}>
        <Text style={styles.text}>Bordure</Text>
        <Switch
          value={settings.border}
          onValueChange={(border) => set({ border })}
          trackColor={{ true: colors.accent, false: colors.border }}
          thumbColor={colors.text}
          accessibilityLabel="Bordure"
        />
      </View>

      {ICON_COLOR_WIDGETS.includes(props.name) && (
        <>
          <Text style={styles.section}>Couleur des icônes</Text>
          <View style={styles.wrap}>
            <Pill label="D’origine" swatch="transparent" selected={settings.iconColor === 'origine'} onPress={() => set({ iconColor: 'origine' })} />
            {ICON_COLORS.map((c) => (
              <Pill key={c.id} label={c.name} swatch={c.hex} selected={settings.iconColor === c.id} onPress={() => set({ iconColor: c.id })} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function Pill(props: { label: string; swatch: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      style={[styles.pill, props.selected && styles.pillOn]}
    >
      <View style={[styles.swatch, { backgroundColor: props.swatch }, props.swatch === 'transparent' && styles.swatchEmpty]} />
      <Text style={[styles.pillText, props.selected && { color: colors.accentText }]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  section: { fontFamily: fonts.display, fontSize: 19, color: colors.ochre, marginTop: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  text: { fontFamily: fonts.body, fontSize: 18, color: colors.text },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { fontFamily: fonts.body, fontSize: 16, color: colors.text },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.faint },
  swatchEmpty: { borderStyle: 'dashed' },
});
