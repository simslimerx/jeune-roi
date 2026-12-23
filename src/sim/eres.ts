/**
 * Ères d'après le couronnement. BOUCHON de la première phase : seul le mode
 * choisi est retenu. Le bilan de la partie, lui, est complet.
 */
import { SiteKind } from '../contracts';
import type { GameSim } from '../contracts';
import type { Jeu } from './etat';
import { ilesPossedees } from './progression';

export function methodesEres(jeu: Jeu): Pick<GameSim, 'eraStatus' | 'startEra' | 'setEraMode' | 'summary'> {
  const { etat, stats } = jeu;
  return {
    eraStatus: () => ({
      era: etat.era, mode: etat.eraMode, canStart: false, nextCapitals: 0, activeCapitals: etat.activeCapitals, remainingInEra: 0,
    }),
    startEra: () => ({ ok: false, reason: 'verrouille' }),
    setEraMode(mode) {
      etat.eraMode = mode;
    },
    summary: () => ({
      gameTime: etat.gameTime,
      realTime: etat.realTime,
      tiles: etat.ownedCount,
      buildings: jeu.nbBatiments,
      goldEarned: stats.orGagne,
      goldSpent: stats.orDepense,
      villages: jeu.lieuxAcquis[SiteKind.Village],
      capitals: etat.capitalsSubdued,
      battlesWon: stats.bataillesGagnees,
      battlesLost: stats.bataillesPerdues,
      sitesBribed: stats.lieuxSoudoyes,
      recipes: jeu.recettesFaites.size,
      research: jeu.recherches.size,
      islands: ilesPossedees(jeu),
      eras: etat.era,
      cheated: etat.cheat.enabled,
    }),
  };
}
