import { useEffect } from 'react';
import { appStore } from '../data/appStore';
import { reverseAdmin } from './geocode';

let started = false;

/**
 * Les vrais lieux créés avant la v0.8 n'ont pas leur quartier / ville / département / région / pays : on les
 * redemande une fois (en ligne, un lieu par seconde, comme le demande OpenStreetMap) pour bien nommer les
 * regroupements de la carte. Sans internet : on réessaiera au prochain lancement.
 */
export async function repairAdmins(fetchImpl: typeof fetch = fetch, pauseMs = 1100): Promise<number> {
  const todo = appStore.list('places').filter((p) => p.real && p.kind === 'place' && !p.admin && p.lat !== undefined && p.lon !== undefined);
  let fixed = 0;
  for (const p of todo) {
    try {
      const admin = await reverseAdmin(p.lat!, p.lon!, p.size, fetchImpl);
      const current = appStore.get('places', p.id);
      if (current && !current.admin && Object.keys(admin).length) {
        appStore.save('places', p.id, { admin });
        fixed++;
      }
    } catch {
      return fixed; // pas de connexion : on arrête, on réessaiera plus tard
    }
    if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return fixed;
}

/** Lance la réparation une fois par ouverture de l'app, quand on ouvre la carte. */
export function useAdminRepair() {
  useEffect(() => {
    if (started) return;
    const t = setTimeout(() => {
      started = true;
      void repairAdmins();
    }, 3000);
    return () => clearTimeout(t);
  }, []);
}
