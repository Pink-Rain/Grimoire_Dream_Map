/**
 * Réglages › Widgets de l'écran d'accueil : la liste des widgets Dream Map posés sur le téléphone, avec un aperçu,
 * et pour chacun son coloris, sa bordure et la couleur des icônes. Les changements s'appliquent tout de suite.
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { getWidgetInfo, WidgetPreview } from 'react-native-android-widget';
import { Section } from '../ui/components';
import { colors, fonts } from '../ui/theme';
import { DEMO_TIMES, previewSize, refreshWidgetById, sleepTimesNow } from './handler';
import { dynamicColors, loadWidgetSettings, saveWidgetSettings } from './storage';
import { WIDGET_NAMES, WIDGET_TITLES, type WidgetName, type WidgetSettings } from './themes';
import { widgetView, type SleepTimes } from './WidgetViews';
import { WidgetStyleEditor } from './WidgetStyleEditor';

interface Placed {
  name: WidgetName;
  id: number;
  width: number;
  height: number;
  settings: WidgetSettings;
}

export function WidgetsSection() {
  const [placed, setPlaced] = useState<Placed[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [times, setTimes] = useState<SleepTimes>(DEMO_TIMES);
  const dark = useColorScheme() !== 'light';
  const dyn = dynamicColors();

  const load = useCallback(async () => {
    const out: Placed[] = [];
    for (const name of WIDGET_NAMES) {
      const infos = await getWidgetInfo(name).catch(() => []);
      for (const info of infos) {
        out.push({ name, id: info.widgetId, width: info.width, height: info.height, settings: await loadWidgetSettings(info.widgetId) });
      }
    }
    setPlaced(out);
    const t = await sleepTimesNow('Sommeil');
    if (t) setTimes(t);
  }, []);

  useEffect(() => {
    void load();
    // En revenant dans l'app après avoir posé un widget, la liste se met à jour.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void load();
    });
    return () => sub.remove();
  }, [load]);

  async function change(w: Placed, settings: WidgetSettings) {
    setPlaced((list) => (list ?? []).map((x) => (x.id === w.id ? { ...x, settings } : x)));
    await saveWidgetSettings(w.id, settings);
    await refreshWidgetById(w.name, w.id);
  }

  return (
    <Section title="Widgets de l’écran d’accueil">
      {placed === null ? null : placed.length === 0 ? (
        <Text style={styles.p}>
          Aucun widget Dream Map sur ton écran d’accueil pour l’instant. Pour en poser un : appui long sur un espace vide de
          l’écran d’accueil › Widgets › Dream Map, puis fais-le glisser où tu veux. Reviens ensuite ici pour choisir son
          coloris.
        </Text>
      ) : (
        <>
          <Text style={styles.p}>Touche un widget pour choisir son coloris, sa bordure et la couleur de ses icônes.</Text>
          {placed.map((w) => {
            const [width, height] = previewSize(w.name, w.width, w.height);
            const input = { name: w.name, width, height, settings: w.settings, times, dyn };
            const isOpen = open === w.id;
            return (
              <View key={w.id} style={styles.card}>
                <Pressable
                  onPress={() => setOpen(isOpen ? null : w.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  style={styles.head}
                >
                  <Text style={styles.name}>{WIDGET_TITLES[w.name]}</Text>
                  <Text style={styles.more}>{isOpen ? 'Fermer' : 'Modifier'}</Text>
                </Pressable>
                <View style={[styles.preview, { backgroundColor: dark ? '#1d1b24' : '#efece6' }]}>
                  <WidgetPreview renderWidget={() => widgetView(input, dark)} width={width} height={height} />
                </View>
                {isOpen && <WidgetStyleEditor name={w.name} settings={w.settings} onChange={(s) => void change(w, s)} />}
              </View>
            );
          })}
        </>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  p: { color: colors.muted, fontSize: 16, lineHeight: 23, fontFamily: fonts.body },
  card: { gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  name: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  more: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.accent },
  preview: { alignItems: 'center', justifyContent: 'center', paddingVertical: 20, borderRadius: 14 },
});
