/**
 * Petites choses propres au téléphone pour les widgets (jamais synchronisées) :
 * - les couleurs « Material You » du téléphone (module natif modules/dynamic-colors) ;
 * - un journal des widgets (Paths.document/dreammap-widgets-log.txt, 60 dernières lignes), affiché dans
 *   Réglages › Widgets : il dit si la tâche de fond des widgets démarre et, sinon, où elle s'arrête.
 */
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import type { DynamicColors } from './themes';

const native = requireOptionalNativeModule<{ getColors(): DynamicColors | null }>('DynamicColors');

export function dynamicColors(): DynamicColors | null {
  try {
    return native?.getColors() ?? null;
  } catch {
    return null;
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
