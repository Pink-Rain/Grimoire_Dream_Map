/**
 * Widgets de l'écran d'accueil Android (4 widgets × 4 coloris, voir AGENTS.md › Widgets).
 * `registerWidgets` est appelé par index.ts ; `installWidgetRefresh` par l'app une fois lancée.
 */
import { AppState } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { appStore } from '../data/appStore';
import { refreshSleepWidgets, refreshWidgets, widgetTaskHandler } from './handler';
import { removeOldWidgetLog } from './storage';

export function registerWidgets(): void {
  // Pas d'écran de réglage du widget : le coloris est dans le nom du widget choisi dans la liste du téléphone.
  registerWidgetTaskHandler(widgetTaskHandler);
}

/**
 * Quand les sommeils changent dans l'app (ou arrivent par la synchro), les widgets de sommeil se redessinent.
 * À l'ouverture, tous les widgets se redessinent (les couleurs du fond d'écran ont pu changer).
 */
export function installWidgetRefresh(): () => void {
  removeOldWidgetLog();
  void refreshWidgets();
  // À chaque retour dans l'app, tous les widgets sont redessinés (taille, couleurs du fond d'écran, nuit en cours).
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') void refreshWidgets();
  });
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
    sub.remove();
  };
}
