/**
 * Lieux gardés : soumission contre de l'or. BOUCHON de la première phase (le
 * prix est déjà juste, la soumission viendra avec l'armée). Les villages,
 * trésors, légendes et cratères s'acquièrent en achetant leur case : voir cases.ts.
 */
import { SiteKind } from '../contracts';
import type { GameSim } from '../contracts';
import { multCout } from './effets';
import type { Jeu } from './etat';
import { villagesRelies } from './progression';

export function methodesLieux(jeu: Jeu): Pick<GameSim, 'reachSite' | 'bribeCost' | 'bribeSite' | 'siteIntel' | 'connectedVillages'> {
  return {
    reachSite: () => ({ via: null }),
    bribeCost(siteId) {
      const s = jeu.monde.sites[siteId];
      const p = jeu.bal.bribeCost;
      const base = s?.kind === SiteKind.Camp ? p.camp : s?.kind === SiteKind.Fort ? p.fort : s?.kind === SiteKind.Capitale ? p.capitale : Infinity;
      return Math.round(base * (s?.tier ?? 1) ** jeu.bal.bribeTierPow * multCout(jeu, 'soumission'));
    },
    bribeSite: () => ({ ok: false, reason: 'verrouille' }),
    siteIntel: () => null,
    connectedVillages: () => villagesRelies(jeu),
  };
}
