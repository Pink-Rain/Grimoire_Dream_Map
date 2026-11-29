/**
 * Widgets de l'écran d'accueil Android (5 widgets, voir AGENTS.md › Widgets).
 * `registerWidgets` est appelé par index.ts ; `installWidgetRefresh` par l'app une fois lancée.
 */
import { registerWidgetConfigurationScreen, registerWidgetTaskHandler } from 'react-native-android-widget';
import { appStore } from '../data/appStore';
import { refreshSleepWidgets, refreshWidgets, widgetTaskHandler } from './handler';
import { WidgetConfigScreen } from './WidgetConfigScreen';

export function registerWidgets(): void {
  registerWidgetTaskHandler(widgetTaskHandler);
  registerWidgetConfigurationScreen(WidgetConfigScreen);
}

/**
 * Quand les sommeils changent dans l'app (ou arrivent par la synchro), les widgets de sommeil se redessinent.
 * À l'ouverture, tous les widgets se redessinent (les couleurs du fond d'écran ont pu changer).
 */
export function installWidgetRefresh(): () => void {
  void refreshWidgets();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const off = appStore.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void refreshSleepWidgets();
    }, 800);
  });
  return () => {
    if (timer) clearTimeout(timer);
    off();
  };
}
