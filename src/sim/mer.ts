/**
 * Navigation. BOUCHON de la première phase : aucune route maritime.
 * À venir : routes et têtes de pont (jeu.tetesDePont), capacité des îles
 * (debits.ratioZone), or du commerce.
 */
import { SHIP_IDS } from '../contracts';
import type { GameSim } from '../contracts';
import type { Jeu } from './etat';

export function methodesMer(jeu: Jeu): Pick<
  GameSim,
  | 'seaRoutes' | 'unlockedShips' | 'maxShipLevel' | 'quoteSeaRoute' | 'openSeaRoute' | 'upgradeSeaRouteCost' | 'upgradeSeaRoute'
  | 'setSeaRouteShip' | 'closeSeaRoute' | 'portFreeRoutes' | 'overseas'
> {
  return {
    seaRoutes: () => [],
    unlockedShips: () => SHIP_IDS.filter((s) => jeu.deblocages.has(`s:${s}`)),
    maxShipLevel: () => (jeu.deblocages.has('sl:3') ? 3 : jeu.deblocages.has('sl:2') ? 2 : 1),
    quoteSeaRoute: () => ({ ok: false, reason: 'verrouille' }),
    openSeaRoute: () => ({ ok: false, reason: 'verrouille' }),
    upgradeSeaRouteCost: () => Infinity,
    upgradeSeaRoute: () => ({ ok: false, reason: 'verrouille' }),
    setSeaRouteShip: () => ({ ok: false, reason: 'verrouille' }),
    closeSeaRoute: () => ({ ok: false, reason: 'verrouille' }),
    portFreeRoutes: () => 0,
    overseas: () => [],
  };
}
