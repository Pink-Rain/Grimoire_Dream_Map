/**
 * Réglages › Widgets de l'écran d'accueil (Android) : comment poser un widget, un bouton pour redessiner tous les
 * widgets posés, et le journal des widgets (ce que fait la tâche de fond : à envoyer à l'agent si un widget bloque).
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Button, Section } from '../ui/components';
import { colors, fonts } from '../ui/theme';
import { refreshWidgets } from './handler';
import { clearWidgetLog, logWidget, pokeWidgets, readWidgetLog, technicalLog } from './storage';

export function WidgetsSection() {
  const [log, setLog] = useState('');
  const [busy, setBusy] = useState(false);
  const [tech, setTech] = useState<string | null>(null);

  const load = useCallback(async () => setLog(await readWidgetLog()), []);

  useEffect(() => {
    void load();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void load();
    });
    return () => sub.remove();
  }, [load]);

  async function redraw() {
    setBusy(true);
    await logWidget('Réglages : redessiner tous les widgets');
    const n = await refreshWidgets();
    await logWidget(`  ${n} widget(s) redessiné(s) depuis l’app`);
    await load();
    setBusy(false);
  }

  /** Fait comme le téléphone (tâche de fond), attend un peu, puis montre les deux journaux. */
  async function test() {
    setBusy(true);
    setTech(null);
    await logWidget('Test : le téléphone demande aux widgets de se dessiner…');
    const n = pokeWidgets();
    await logWidget(n < 0 ? '  ! outil natif absent' : `  ${n} widget(s) posé(s) prévenu(s) ; on attend leur réponse (8 s)`);
    await new Promise((r) => setTimeout(r, 8000));
    await logWidget('Test terminé');
    await load();
    setTech(technicalLog());
    setBusy(false);
  }

  const lines = log.trim().split('\n').filter(Boolean);
  return (
    <Section title="Widgets de l’écran d’accueil">
      <Text style={styles.p}>
        Pour poser un widget : appui long sur un espace vide de l’écran d’accueil › Widgets › Dream Map. Chaque widget
        (Micro, Lune, Micro et lune, Sommeil) existe en Nuit indigo, Or rose, Couleurs du fond d’écran et Transparent.
      </Text>
      <Button label={busy ? 'Un instant…' : 'Redessiner mes widgets'} icon="refresh" onPress={redraw} disabled={busy} />
      <Button label={busy ? 'Test en cours (8 s)…' : 'Tester les widgets (diagnostic)'} icon="pulse-outline" onPress={test} disabled={busy} />
      <Text style={styles.h}>Journal des widgets</Text>
      <Text style={styles.small}>
        Ce que le téléphone demande aux widgets (les plus récents en bas). Si un widget ne répond pas, fais une capture de
        ce journal et envoie-la.
      </Text>
      <View style={styles.log}>
        <Text style={styles.mono} selectable>
          {lines.length ? lines.slice(-25).join('\n') : 'Rien pour l’instant : le téléphone n’a encore rien demandé aux widgets.'}
        </Text>
      </View>
      {tech !== null && (
        <>
          <Text style={styles.h}>Journal technique d’Android</Text>
          <Text style={styles.small}>Les lignes d’Android qui parlent des widgets. Fais-en une capture (ou plusieurs en faisant défiler).</Text>
          <View style={styles.log}>
            <Text style={styles.mono} selectable>
              {tech}
            </Text>
          </View>
        </>
      )}
      <Button label="Effacer le journal" icon="trash-outline" variant="ghost" small onPress={async () => { await clearWidgetLog(); await load(); }} />
    </Section>
  );
}

const styles = StyleSheet.create({
  p: { color: colors.muted, fontSize: 16, lineHeight: 23, fontFamily: fonts.body },
  h: { color: colors.text, fontSize: 18, fontFamily: fonts.display, marginTop: 6 },
  small: { color: colors.faint, fontSize: 14, lineHeight: 20, fontFamily: fonts.body },
  log: { padding: 12, borderRadius: 12, backgroundColor: colors.bgDeep, borderWidth: 1, borderColor: colors.borderSoft },
  mono: { color: colors.muted, fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },
});
