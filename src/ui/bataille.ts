/** L'écran de bataille par-dessus le jeu, qui s'arrête le temps du combat. */
import type { BattleResult, BattleSetup } from '../contracts';
import { BATTLE, OPTIONS_BATAILLE } from '../battle';
import type { Contexte } from './contexte';
import { h } from './dom';
import { reglages } from './reglages';
import { ambiance, ambianceBataille, jouerSon } from './sons';

let enCours = false;
export const batailleOuverte = (): boolean => enCours;

export function livrerBataille(c: Contexte, setup: BattleSetup, fin: (r: BattleResult) => void): void {
  if (enCours) return;
  enCours = true;
  c.prendreOutil(null);
  OPTIONS_BATAILLE.onSon = jouerSon;
  const arene = h('div', 'arene');
  document.body.append(arene);
  c.vue.setAnimations(false); // la carte, cachée, ne prend rien au combat
  ambianceBataille();
  // Les raccourcis du jeu et de la carte écoutent la fenêtre : ils ne reçoivent rien pendant le combat.
  const taire = (e: Event): void => e.stopPropagation();
  document.addEventListener('keydown', taire);
  BATTLE.open(arene, setup, (r) => {
    enCours = false;
    document.removeEventListener('keydown', taire);
    arene.remove();
    c.vue.setAnimations(reglages.animations);
    // On revient toujours à la vitesse normale.
    if (c.vitesse > 1) c.changerVitesse(1);
    ambiance(c.sim.state.rank);
    fin(r);
  });
}
