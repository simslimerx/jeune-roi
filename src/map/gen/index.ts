/**
 * Entrée publique du générateur de monde (voir MapGenApi dans src/contracts.ts).
 */
import type { GenProgress, MapGenApi, WorldConfig, WorldData } from '../../contracts';
import { spawnEra } from './ere';
import { GEN_VERSION, generateWorld } from './versions';
import type { DemandeWorker, MessageWorker } from './worker';

export { GEN_VERSION, generateWorld, spawnEra };

/** Génère dans un Web Worker ; retombe sur un calcul direct si Worker est absent ou ne démarre pas. */
export function generateWorldAsync(
  config: WorldConfig,
  onProgress?: (p: GenProgress) => void,
  genVersion: number = GEN_VERSION,
): Promise<WorldData> {
  const direct = (): Promise<WorldData> =>
    new Promise((ok, ko) => {
      // Laisse l'interface se dessiner avant un calcul bloquant.
      setTimeout(() => {
        try {
          ok(generateWorld(config, onProgress, genVersion));
        } catch (e) {
          ko(e);
        }
      }, 0);
    });
  if (typeof Worker === 'undefined') return direct();

  return new Promise<WorldData>((ok, ko) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      direct().then(ok, ko);
      return;
    }
    worker.onmessage = (ev: MessageEvent<MessageWorker>) => {
      const m = ev.data;
      if (m.type === 'progres') {
        onProgress?.(m.progres);
        return;
      }
      worker.terminate();
      if (m.type === 'fini') ok(m.monde);
      else ko(new Error(m.message));
    };
    // Échec de chargement du script du worker (réseau, navigateur ancien) : calcul direct.
    worker.onerror = (ev) => {
      ev.preventDefault();
      worker.terminate();
      direct().then(ok, ko);
    };
    worker.postMessage({ config, genVersion } satisfies DemandeWorker);
  });
}

export const MAP_GEN: MapGenApi = { generateWorld, generateWorldAsync, spawnEra, GEN_VERSION };
