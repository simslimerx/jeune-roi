/** Point d'entrée des données du jeu. */
import type { GameData } from '../contracts';
import { BATEAUX } from './bateaux';
import { BATIMENTS } from './batiments';
import { EQUILIBRAGE } from './balance';
import { ERES } from './eres';
import { OBJETS_HEROS } from './heros';
import { LEGENDES } from './legendes';
import { OBJECTIFS } from './objectifs';
import { RANGS } from './rangs';
import { RECETTES } from './recettes';
import { RECHERCHES } from './recherches';
import { RESSOURCES } from './ressources';
import { UNITES } from './unites';

export const DATA: GameData = {
  resources: RESSOURCES,
  buildings: BATIMENTS,
  recipes: RECETTES,
  research: RECHERCHES,
  ranks: RANGS,
  units: UNITES,
  heroItems: OBJETS_HEROS,
  ships: BATEAUX,
  balance: EQUILIBRAGE,
  objectives: OBJECTIFS,
  legendEffects: LEGENDES,
  eras: ERES,
};

export * from './textes.fr';
