/** Batailles : moteur pur, calcul automatique, estimation et écran de jeu. */
import type { BattleApi } from '../contracts';
import { ouvrirBataille } from './ecran';
import type { OptionsBataille } from './ecran';
import { autoResolve, estimate } from './resolution';

/** Crochets facultatifs, à remplir une fois au démarrage : `OPTIONS_BATAILLE.onSon = (nom) => AUDIO.sfx(nom)`. */
export const OPTIONS_BATAILLE: OptionsBataille = {};

export const BATTLE: BattleApi = {
  autoResolve,
  estimate,
  open: (container, setup, onEnd) => ouvrirBataille(container, setup, onEnd, OPTIONS_BATAILLE),
};
export type { OptionsBataille, SonBataille } from './ecran';
