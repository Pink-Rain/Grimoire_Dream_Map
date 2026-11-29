/**
 * Petites choses propres au téléphone pour les widgets (jamais synchronisées) :
 * - les couleurs « Material You » du téléphone (module natif modules/dynamic-colors) ;
 * - un journal des widgets (Paths.document/dreammap-widgets-log.txt, 60 dernières lignes), affiché dans
 *   Réglages › Widgets : il dit si la tâche de fond des widgets démarre et, sinon, où elle s'arrête.
 */
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import type { DynamicColors } from './themes';

const native = requireOptionalNativeModule<{
  getColors(): DynamicColors | null;
  readLogs?(lines: number): string;
  pokeWidgets?(): number;
}>('DynamicColors');

export function dynamicColors(): DynamicColors | null {
  try {
    return native?.getColors() ?? null;
  } catch {
    return null;
  }
}

/**
 * Diagnostic : demande aux widgets posés de se mettre à jour par le même chemin que le téléphone (tâche de fond).
 * Renvoie le nombre de widgets concernés (-1 si l'outil natif manque).
 */
export function pokeWidgets(): number {
  try {
    return native?.pokeWidgets?.() ?? -1;
  } catch {
    return -1;
  }
}

/** Diagnostic : les lignes du journal Android de l'app qui parlent des widgets, de la tâche de fond ou d'erreurs. */
export function technicalLog(): string {
  try {
    const raw = native?.readLogs?.(3000) ?? 'Outil natif absent.';
    const keep = /ReactNative|RNWidget|reactnativeandroidwidget|WM-|WorkManager|Headless|AndroidRuntime|FATAL|Exception|expo|dreammap|SoLoader|Hermes/i;
    const lines = raw.split('\n').filter((l) => keep.test(l));
    return lines.slice(-70).join('\n') || 'Rien d’utile dans le journal Android.';
  } catch (e) {
    return 'Journal Android illisible : ' + String(e);
  }
}

const MAX_LINES = 60;
let writing: Promise<void> = Promise.resolve();

function logFile() {
  return new File(Paths.document, 'dreammap-widgets-log.txt');
}

/** Ajoute une ligne au journal des widgets (jamais d'erreur : le journal ne doit rien casser). */
export function logWidget(line: string): Promise<void> {
  const d = new Date();
  const stamp = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  writing = writing.then(async () => {
    try {
      const f = logFile();
      const old = f.exists ? (await f.text()).split('\n').filter(Boolean) : [];
      const lines = [...old, `${stamp}  ${line}`].slice(-MAX_LINES);
      if (!f.exists) f.create({ overwrite: true });
      await f.write(lines.join('\n') + '\n');
    } catch {
      // rien
    }
  });
  return writing;
}

export async function readWidgetLog(): Promise<string> {
  try {
    const f = logFile();
    return f.exists ? await f.text() : '';
  } catch (e) {
    return 'Journal illisible : ' + String(e);
  }
}

export async function clearWidgetLog(): Promise<void> {
  try {
    const f = logFile();
    if (f.exists) f.delete();
  } catch {
    // rien
  }
}
