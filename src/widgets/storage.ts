/**
 * Petites choses propres au téléphone pour les widgets : les couleurs « Material You » du téléphone
 * (module natif modules/dynamic-colors), pour le coloris « Couleurs du fond d'écran ».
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

/** Efface le journal de diagnostic des versions 0.15.3 à 0.15.5 s'il est encore sur le téléphone. */
export function removeOldWidgetLog(): void {
  try {
    const f = new File(Paths.document, 'dreammap-widgets-log.txt');
    if (f.exists) f.delete();
  } catch {
    // rien
  }
}
