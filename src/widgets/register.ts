/**
 * Widgets de l'écran d'accueil : Android seulement (register.android.tsx).
 * Sur le web et l'app PC, rien à faire.
 */
export function registerWidgets(): void {}

/** Redessine les widgets quand les données changent. Renvoie de quoi arrêter. */
export function installWidgetRefresh(): () => void {
  return () => {};
}
