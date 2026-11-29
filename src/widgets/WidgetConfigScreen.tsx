/**
 * Écran « Paramètres » d'un widget (appui long sur le widget › Paramètres, selon le téléphone).
 * Il ne s'ouvre PAS quand on pose le widget (`configuration_optional`) : sur un Samsung, le widget restait « en main »
 * tant que cet écran n'avait pas répondu. Le choix principal se fait dans l'app : Réglages › Widgets.
 */
import { EBGaramond_400Regular, EBGaramond_600SemiBold } from '@expo-google-fonts/eb-garamond';
import { IMFellEnglish_400Regular } from '@expo-google-fonts/im-fell-english';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { WidgetPreview, type WidgetConfigurationScreenProps } from 'react-native-android-widget';
import { colors } from '../ui/theme';
import { DEMO_TIMES, previewSize, sleepTimesNow } from './handler';
import { dynamicColors, loadWidgetSettings, saveWidgetSettings } from './storage';
import { WIDGET_TITLES, type WidgetName, type WidgetSettings } from './themes';
import { widgetRepresentation, widgetView, type SleepTimes } from './WidgetViews';
import { WidgetStyleEditor } from './WidgetStyleEditor';

export function WidgetConfigScreen({ widgetInfo, renderWidget, setResult }: WidgetConfigurationScreenProps) {
  useFonts({ EBGaramond_400Regular, EBGaramond_600SemiBold, IMFellEnglish_400Regular });
  const dark = useColorScheme() !== 'light';
  const name = widgetInfo.widgetName as WidgetName;
  const [settings, setSettings] = useState<WidgetSettings | null>(null);
  const [times, setTimes] = useState<SleepTimes>(DEMO_TIMES);
  const dyn = dynamicColors();

  useEffect(() => {
    let alive = true;
    void loadWidgetSettings(widgetInfo.widgetId).then((s) => alive && setSettings(s));
    void sleepTimesNow(name).then((t) => alive && t && setTimes(t));
    return () => {
      alive = false;
    };
  }, [widgetInfo.widgetId, name]);

  const [width, height] = previewSize(name, widgetInfo.width, widgetInfo.height);
  const input = settings ? { name, width, height, settings, times, dyn } : null;

  async function done() {
    if (!settings || !input) return setResult('ok');
    await saveWidgetSettings(widgetInfo.widgetId, settings);
    renderWidget(widgetRepresentation(input));
    setResult('ok');
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Ton widget · {WIDGET_TITLES[name] ?? name}</Text>
        {input && settings ? (
          <>
            <View style={[styles.preview, { backgroundColor: dark ? '#1d1b24' : '#efece6' }]}>
              <WidgetPreview renderWidget={() => widgetView(input, dark)} width={width} height={height} />
            </View>
            <WidgetStyleEditor name={name} settings={settings} onChange={setSettings} />
          </>
        ) : null}
      </ScrollView>
      <View style={styles.bar}>
        <Pressable onPress={() => setResult('cancel')} style={[styles.button, styles.secondary]} accessibilityRole="button">
          <Text style={styles.buttonText}>Annuler</Text>
        </Pressable>
        <Pressable onPress={done} style={[styles.button, styles.primary]} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: colors.accentText }]}>Enregistrer</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 36, gap: 14 },
  title: { fontFamily: 'IMFellEnglish_400Regular', fontSize: 28, color: colors.text },
  preview: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, borderRadius: 18 },
  bar: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  button: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.border },
  primary: { backgroundColor: colors.accent },
  buttonText: { fontFamily: 'EBGaramond_600SemiBold', fontSize: 17, color: colors.text },
});
