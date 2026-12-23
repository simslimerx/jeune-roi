/** Le catalogue illustré, dans le jeu. */
import { mountCatalogue } from '../../catalogue';
import type { GameSim } from '../../contracts';
import { h } from '../dom';
import type { Panneau } from '../feuille';
import { T } from '../textes.fr';

export function panneauCatalogue(sim: GameSim | null): Panneau {
  const corps = h('div', 'hote-catalogue');
  const demonter = mountCatalogue(corps, { embedded: true, discoveredRecipes: sim?.discoveredRecipes() ?? [], ...(sim ? { rank: sim.state.rank } : {}) });
  return { cle: 'catalogue', titre: T.catalogue, icone: 'catalogue', taille: 'plein', corps, fermer: demonter };
}
