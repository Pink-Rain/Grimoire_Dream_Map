/**
 * Ce que fait Android avec les widgets : les dessiner, les redessiner, et réagir aux boutons du sommeil
 * (l'heure est notée sans ouvrir l'app). Tourne aussi quand l'app est fermée (tâche de fond).
 */
import { requestWidgetUpdate, requestWidgetUpdateById, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { appStore, ensureLoaded } from '../data/appStore';
import { isEmptySleep, SLEEP_STEPS, tapStep, widgetTimes, type SleepStep } from './sleepSteps';
import { dynamicColors, forgetWidget, loadWidgetSettings } from './storage';
import { WIDGET_NAMES, type WidgetName } from './themes';
import { SLEEP_STEP_ACTION, widgetRepresentation, type SleepTimes } from './WidgetViews';

const SLEEP_WIDGETS: WidgetName[] = ['Sommeil', 'SommeilSimple'];
const NO_TIMES: SleepTimes = { coucher: null, endormissement: null, reveil: null, lever: null };
/** Exemple montré dans les aperçus quand aucune nuit n'est en cours. */
export const DEMO_TIMES: SleepTimes = { coucher: '23:42', endormissement: '00:05', reveil: null, lever: null };

/** Heures de la nuit en cours pour un widget de sommeil (null pour les autres, ou si rien n'est noté). */
export async function sleepTimesNow(name: WidgetName): Promise<SleepTimes | null> {
  if (!SLEEP_WIDGETS.includes(name)) return null;
  await ensureLoaded();
  const t = widgetTimes(appStore.list('sleeps'), new Date());
  return Object.values(t).some(Boolean) ? t : null;
}

const DEFAULT_SIZE: Record<WidgetName, [number, number]> = {
  Micro: [70, 70],
  Lune: [70, 70],
  MicroLune: [150, 70],
  Sommeil: [250, 80],
  SommeilSimple: [250, 80],
};

/** Taille d'un aperçu : celle du widget posé (sans dépasser `maxW`), sinon une taille habituelle. */
export function previewSize(name: WidgetName, width: number, height: number, maxW = 330): [number, number] {
  const [w, h] = width > 0 && height > 0 ? [width, height] : DEFAULT_SIZE[name] ?? [150, 70];
  return [Math.min(w, maxW), h];
}

async function representationFor(info: Pick<WidgetInfo, 'widgetName' | 'widgetId' | 'width' | 'height'>) {
  const name = info.widgetName as WidgetName;
  let times = NO_TIMES;
  if (SLEEP_WIDGETS.includes(name)) {
    await ensureLoaded();
    times = widgetTimes(appStore.list('sleeps'), new Date());
  }
  return widgetRepresentation({
    name,
    width: info.width,
    height: info.height,
    settings: await loadWidgetSettings(info.widgetId),
    times,
    dyn: dynamicColors(),
  });
}

/** Note l'heure d'une étape du sommeil (ou l'efface au 2e appui), et l'écrit sur le disque. */
async function applySleepStep(step: SleepStep): Promise<void> {
  await ensureLoaded();
  const change = tapStep(appStore.list('sleeps'), step, new Date());
  if (change.kind === 'create') {
    appStore.save('sleeps', appStore.newId(), { interruptions: [], ...change.fields });
  } else {
    const saved = appStore.save('sleeps', change.id, change.fields);
    if (isEmptySleep(saved)) appStore.remove('sleeps', change.id);
  }
  await appStore.flush();
}

/** Redessine tous les widgets d'un ou plusieurs types posés sur l'écran d'accueil. */
export async function refreshWidgets(names: WidgetName[] = WIDGET_NAMES): Promise<void> {
  for (const widgetName of names) {
    await requestWidgetUpdate({ widgetName, renderWidget: (info) => representationFor(info) }).catch(() => {});
  }
}

/** Redessine un seul widget (après un changement de réglages). */
export async function refreshWidgetById(widgetName: WidgetName, widgetId: number): Promise<void> {
  await requestWidgetUpdateById({ widgetName, widgetId, renderWidget: (info) => representationFor(info) }).catch(() => {});
}

export async function refreshSleepWidgets(): Promise<void> {
  await refreshWidgets(SLEEP_WIDGETS);
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetInfo, widgetAction } = props;
  if (!WIDGET_NAMES.includes(widgetInfo.widgetName as WidgetName)) return;
  switch (widgetAction) {
    case 'WIDGET_DELETED':
      await forgetWidget(widgetInfo.widgetId);
      return;
    case 'WIDGET_CLICK': {
      const step = props.clickActionData?.step as SleepStep | undefined;
      if (props.clickAction === SLEEP_STEP_ACTION && step && SLEEP_STEPS.includes(step)) {
        await applySleepStep(step);
        props.renderWidget(await representationFor(widgetInfo));
        // Les autres widgets de sommeil posés montrent la même nuit.
        await refreshSleepWidgets();
        return;
      }
      props.renderWidget(await representationFor(widgetInfo));
      return;
    }
    default:
      props.renderWidget(await representationFor(widgetInfo));
  }
}
