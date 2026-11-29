/**
 * Ce que fait Android avec les widgets : les dessiner, les redessiner, et réagir aux boutons du sommeil
 * (l'heure est notée sans ouvrir l'app). Tourne aussi quand l'app est fermée (tâche de fond).
 */
import { requestWidgetUpdate, requestWidgetUpdateById, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { appStore, ensureLoaded } from '../data/appStore';
import { isEmptySleep, SLEEP_STEPS, tapStep, widgetTimes, type SleepStep } from './sleepSteps';
import { dynamicColors } from './storage';
import { parseWidget, SLEEP_WIDGETS, WIDGET_NAMES, type WidgetName } from './themes';
import { SLEEP_STEP_ACTION, widgetRepresentation, type SleepTimes } from './WidgetViews';

const NO_TIMES: SleepTimes = { coucher: null, endormissement: null, reveil: null, lever: null };

async function timesFor(name: WidgetName): Promise<SleepTimes> {
  if (!SLEEP_WIDGETS.includes(name)) return NO_TIMES;
  try {
    await ensureLoaded();
    return widgetTimes(appStore.list('sleeps'), new Date());
  } catch {
    return NO_TIMES;
  }
}

async function representationFor(info: Pick<WidgetInfo, 'widgetName' | 'width' | 'height'>) {
  return widgetRepresentation({
    name: info.widgetName,
    width: info.width,
    height: info.height,
    times: await timesFor(info.widgetName),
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
export async function refreshWidgets(names: WidgetName[] = WIDGET_NAMES): Promise<number> {
  let count = 0;
  for (const widgetName of names) {
    await requestWidgetUpdate({
      widgetName,
      renderWidget: (info) => {
        count++;
        return representationFor(info);
      },
    }).catch(() => {});
  }
  return count;
}

export async function refreshWidgetById(widgetName: WidgetName, widgetId: number): Promise<void> {
  await requestWidgetUpdateById({ widgetName, widgetId, renderWidget: (info) => representationFor(info) }).catch(() => {});
}

export async function refreshSleepWidgets(): Promise<void> {
  await refreshWidgets(SLEEP_WIDGETS);
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetInfo, widgetAction } = props;
  const name = widgetInfo.widgetName;
  const step = props.clickActionData?.step as SleepStep | undefined;
  if (!parseWidget(name)) return;
  if (widgetAction === 'WIDGET_DELETED') return;
  try {
    if (widgetAction === 'WIDGET_CLICK' && props.clickAction === SLEEP_STEP_ACTION && step && SLEEP_STEPS.includes(step)) {
      await applySleepStep(step);
      props.renderWidget(await representationFor(widgetInfo));
      // Les autres widgets de sommeil posés montrent la même nuit.
      await refreshSleepWidgets();
      return;
    }
    props.renderWidget(await representationFor(widgetInfo));
  } catch {
    // Au moins un dessin, même sans les heures du sommeil.
    try {
      props.renderWidget(widgetRepresentation({ name, width: widgetInfo.width, height: widgetInfo.height, times: NO_TIMES, dyn: null }));
    } catch {
      // rien
    }
  }
}
