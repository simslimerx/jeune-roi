/**
 * Routes terrestres. BOUCHON de la première phase : aucune route ne se pose.
 * À venir : pose, tracé automatique, connexité depuis le château
 * (TileFlag.RoadLinked, BuildingStore.linked puis debits.majPoids), villages
 * reliés (jeu.villagesParNiveau) et leur croissance (une source dans temps.ts), péage.
 */
import type { GameSim } from '../contracts';
import type { Jeu } from './etat';

export function methodesRoutes(jeu: Jeu): Pick<
  GameSim, 'maxRoadLevel' | 'quoteRoad' | 'buildRoad' | 'removeRoad' | 'routeRoad' | 'unlinked' | 'proposeLinks'
> {
  return {
    maxRoadLevel() {
      let n = 1;
      for (const r of jeu.bal.roadLevels.slice(1)) {
        if (r.unlock && !jeu.deblocages.has(r.unlock)) break;
        n++;
      }
      return n;
    },
    quoteRoad: () => ({ tiles: new Int32Array(0), bridges: 0, totalCost: 0, affordable: false }),
    buildRoad: () => ({ ok: false, reason: 'verrouille' }),
    removeRoad: () => ({ ok: false, reason: 'verrouille' }),
    routeRoad: () => null,
    unlinked: () => ({ buildings: [], sites: [] }),
    proposeLinks: () => ({ links: [], totalCost: 0 }),
  };
}
