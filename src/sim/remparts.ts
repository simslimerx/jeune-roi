/**
 * Remparts et enceintes. BOUCHON de la première phase : la pose en ligne et les
 * enceintes viendront ici (un rempart peut déjà se bâtir case par case avec `build`).
 */
import type { GameSim } from '../contracts';
import type { Jeu } from './etat';

export function methodesRemparts(_jeu: Jeu): Pick<
  GameSim, 'quoteWall' | 'buildWall' | 'maxWallLevel' | 'enceintes' | 'enceinteAt' | 'recallEnceinte'
> {
  return {
    quoteWall: () => ({ tiles: new Int32Array(0), gates: 0, totalCost: 0, affordable: false, missingFlows: [] }),
    buildWall: () => ({ ok: false, reason: 'verrouille' }),
    maxWallLevel: () => 0,
    enceintes: () => [],
    enceinteAt: () => -1,
    recallEnceinte: () => ({ ok: false, reason: 'verrouille' }),
  };
}
