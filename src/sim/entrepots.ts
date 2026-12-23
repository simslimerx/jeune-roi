/**
 * Entrepôts et recettes. BOUCHON de la première phase.
 * À venir : ressources assignées (BuildingStore.slots, réservées dans
 * jeu.reservations), recettes de rayon (multiplicateur local) et de royaume
 * (effets.rassembler), livre des découvertes.
 */
import type { GameSim } from '../contracts';
import { sommeEffets } from './effets';
import type { Jeu } from './etat';

export function methodesEntrepots(jeu: Jeu): Pick<GameSim, 'setWarehouse' | 'activeRecipes' | 'discoveredRecipes' | 'warehouseSlots'> {
  return {
    setWarehouse: () => ({ ok: false, reason: 'verrouille' }),
    activeRecipes: () => [],
    discoveredRecipes: () => [],
    warehouseSlots: () => Math.min(4, 2 + sommeEffets(jeu, 'warehouseSlots')),
  };
}
