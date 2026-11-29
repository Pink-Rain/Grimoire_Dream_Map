/**
 * Réglages de chaque widget posé (coloris, bordure, couleur des icônes), rangés par numéro de widget
 * dans Paths.document/dreammap-widgets.json. Propres au téléphone : jamais synchronisés.
 * Et les couleurs « Material You » du téléphone (module natif modules/dynamic-colors).
 */
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { DEFAULT_SETTINGS, normalizeSettings, type DynamicColors, type WidgetSettings } from './themes';

function file() {
  return new File(Paths.document, 'dreammap-widgets.json');
}

async function readAll(): Promise<Record<string, unknown>> {
  try {
    const f = file();
    if (!f.exists) return {};
    const parsed = JSON.parse(await f.text());
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Réglages enregistrés pour ce widget, ou null s'il n'a jamais été réglé. */
export async function savedWidgetSettings(widgetId: number): Promise<WidgetSettings | null> {
  const all = await readAll();
  return all[String(widgetId)] ? normalizeSettings(all[String(widgetId)]) : null;
}

/** Réglages d'un widget ; un widget jamais réglé prend ceux du dernier widget réglé (sinon Nuit indigo). */
export async function loadWidgetSettings(widgetId: number): Promise<WidgetSettings> {
  const all = await readAll();
  const own = all[String(widgetId)] ?? all.last;
  return own ? normalizeSettings(own) : { ...DEFAULT_SETTINGS };
}

/** Réglages du dernier widget configuré : proposés par défaut pour le suivant. */
export async function lastWidgetSettings(): Promise<WidgetSettings> {
  const all = await readAll();
  return all.last ? normalizeSettings(all.last) : { ...DEFAULT_SETTINGS };
}

export async function saveWidgetSettings(widgetId: number, settings: WidgetSettings): Promise<void> {
  const all = await readAll();
  all[String(widgetId)] = settings;
  all.last = settings;
  const f = file();
  if (!f.exists) f.create({ overwrite: true });
  await f.write(JSON.stringify(all));
}

export async function forgetWidget(widgetId: number): Promise<void> {
  const all = await readAll();
  if (!(String(widgetId) in all)) return;
  delete all[String(widgetId)];
  await file().write(JSON.stringify(all));
}

const native = requireOptionalNativeModule<{ getColors(): DynamicColors | null }>('DynamicColors');

export function dynamicColors(): DynamicColors | null {
  try {
    return native?.getColors() ?? null;
  } catch {
    return null;
  }
}
