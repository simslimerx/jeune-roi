/** Web Worker : génère le monde hors du fil principal et transfère les tableaux sans copie. */
import type { GenProgress, WorldConfig, WorldData } from '../../contracts';
import { generateWorld } from './versions';

export interface DemandeWorker {
  config: WorldConfig;
  genVersion: number;
}

export type MessageWorker =
  | { type: 'progres'; progres: GenProgress }
  | { type: 'fini'; monde: WorldData }
  | { type: 'erreur'; message: string };

const portee = self as unknown as {
  onmessage: ((ev: MessageEvent<DemandeWorker>) => void) | null;
  postMessage(m: MessageWorker, transfer?: Transferable[]): void;
};

portee.onmessage = (ev) => {
  try {
    const monde = generateWorld(
      ev.data.config,
      (progres) => portee.postMessage({ type: 'progres', progres }),
      ev.data.genVersion,
    );
    portee.postMessage({ type: 'fini', monde }, [
      monde.terrain.buffer,
      monde.deposit.buffer,
      monde.variant.buffer,
      monde.siteAt.buffer,
      monde.guardOf.buffer,
      monde.landmass.buffer,
      monde.waterBody.buffer,
    ] as Transferable[]);
  } catch (e) {
    portee.postMessage({ type: 'erreur', message: e instanceof Error ? e.message : String(e) });
  }
};
