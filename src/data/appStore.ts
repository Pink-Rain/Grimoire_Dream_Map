import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { createStorage } from './storage';
import { DataStore } from './store';

/** Le stockage local (aussi utilisé pour l'état de la synchro, sous le nom « local.sync »). */
export const appStorage = createStorage();

/** L'unique magasin de données de l'app. */
export const appStore = new DataStore({ storage: appStorage, generateId: () => randomUUID() });

let loading: Promise<void> | null = null;

/** Charge les données une seule fois (l'app et les widgets Android partagent ce chargement). */
export function ensureLoaded(): Promise<void> {
  if (!loading) {
    loading = appStore.load();
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** Redessine le composant à chaque modification des données. */
export function useStoreVersion(): number {
  return useSyncExternalStore(
    (cb) => appStore.subscribe(cb),
    () => appStore.getVersion(),
  );
}
