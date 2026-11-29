/**
 * Écran qui s'ouvre quand on pose un widget (et avec un appui long › « Réglages » du widget) :
 * coloris, bordure, couleur des icônes (widgets 1, 2, 3 et 5), avec un aperçu.
 */
import { EBGaramond_400Regular, EBGaramond_600SemiBold } from '@expo-google-fonts/eb-garamond';
import { IMFellEnglish_400Regular } from '@expo-google-fonts/im-fell-english';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, useColorScheme, View } from 'react-native';
import { WidgetPreview, type WidgetConfigurationScreenProps } from 'react-native-android-widget';
import { appStore, ensureLoaded } from '../data/appStore';
import { colors } from '../ui/theme';
import { widgetTimes } from './sleepSteps';
import { dynamicColors, lastWidgetSettings, savedWidgetSettings, saveWidgetSettings } from './storage';
import { ICON_COLOR_WIDGETS, ICON_COLORS, THEMES, type WidgetName, type WidgetSettings } from './themes';
import { widgetRepresentation, widgetView, type SleepTimes } from './WidgetViews';

const TITLES: Record<WidgetName, string> = {
  Micro: 'Micro',
  Lune: 'Lune',
  MicroLune: 'Micro et lune',
  Sommeil: 'Sommeil',
  SommeilSimple: 'Sommeil, icônes simples',
};

/** Taille de l'aperçu si Android ne la donne pas encore. */
const DEFAULT_SIZE: Record<WidgetName, [number, number]> = {
  Micro: [70, 70],
  Lune: [70, 70],
  MicroLune: [150, 70],
  Sommeil: [250, 80],
  SommeilSimple: [250, 80],
};

const DEMO_TIMES: SleepTimes = { coucher: '23:42', endormissement: '00:05', reveil: null, lever: null };

export function WidgetConfigScreen({ widgetInfo, renderWidget, setResult }: WidgetConfigurationScreenProps) {
  const [fontsLoaded] = useFonts({ EBGaramond_400Regular, EBGaramond_600SemiBold, IMFellEnglish_400Regular });
  const dark = useColorScheme() !== 'light';
  const name = widgetInfo.widgetName as WidgetName;
  const [settings, setSettings] = useState<WidgetSettings | null>(null);
  const [times, setTimes] = useState<SleepTimes>(DEMO_TIMES);
  const dyn = dynamicColors();

  useEffect(() => {
    let alive = true;
    (async () => {
      // Un widget déjà réglé garde ses réglages ; un nouveau reprend ceux du dernier widget réglé.
      const own = await savedWidgetSettings(widgetInfo.widgetId);
      const start = own ?? (await lastWidgetSettings());
      if (alive) setSettings(start);
      if (name === 'Sommeil' || name === 'SommeilSimple') {
        await ensureLoaded();
        const real = widgetTimes(appStore.list('sleeps'), new Date());
        if (alive && Object.values(real).some(Boolean)) setTimes(real);
      }
    })();
    return () => {
      alive = false;
    };
  }, [widgetInfo.widgetId, name]);

  if (!settings || !fontsLoaded) return <View style={styles.screen} />;

  const [defW, defH] = DEFAULT_SIZE[name] ?? [150, 70];
  const width = widgetInfo.width > 0 ? widgetInfo.width : defW;
  const height = widgetInfo.height > 0 ? widgetInfo.height : defH;
  const input = { name, width, height, settings, times, dyn };
  const set = (s: Partial<WidgetSettings>) => setSettings({ ...settings, ...s });

  async function done() {
    if (!settings) return;
    await saveWidgetSettings(widgetInfo.widgetId, settings);
    renderWidget(widgetRepresentation({ ...input, settings }));
    setResult('ok');
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Ton widget · {TITLES[name] ?? name}</Text>

        <View style={[styles.preview, { backgroundColor: dark ? '#1d1b24' : '#efece6' }]}>
          <WidgetPreview renderWidget={() => widgetView(input, dark)} width={width} height={height} />
        </View>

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

        {ICON_COLOR_WIDGETS.includes(name) && (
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
      </ScrollView>

      <View style={styles.bar}>
        <Pressable onPress={() => setResult('cancel')} style={[styles.button, styles.secondary]} accessibilityRole="button">
          <Text style={styles.buttonText}>Annuler</Text>
        </Pressable>
        <Pressable onPress={done} style={[styles.button, styles.primary]} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: colors.accentText }]}>Poser le widget</Text>
        </Pressable>
      </View>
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
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 36, gap: 14 },
  title: { fontFamily: 'IMFellEnglish_400Regular', fontSize: 28, color: colors.text },
  preview: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, borderRadius: 18 },
  section: { fontFamily: 'IMFellEnglish_400Regular', fontSize: 20, color: colors.ochre, marginTop: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  text: { fontFamily: 'EBGaramond_400Regular', fontSize: 18, color: colors.text },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { fontFamily: 'EBGaramond_400Regular', fontSize: 16, color: colors.text },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.faint },
  swatchEmpty: { borderStyle: 'dashed' },
  bar: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  button: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.border },
  primary: { backgroundColor: colors.accent },
  buttonText: { fontFamily: 'EBGaramond_600SemiBold', fontSize: 17, color: colors.text },
});
