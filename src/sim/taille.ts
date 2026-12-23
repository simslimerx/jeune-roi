/**
 * Taille du royaume : la Population et ce qu'elle permet.
 * La Population est arrondie à l'entier inférieur (les plafonds aussi). Si elle
 * baisse, rien n'est retiré : seuls les ajouts sont refusés au-dessus du maximum.
 */
import type { KingdomSize } from '../contracts';
import { sommeEffets } from './effets';
import type { Jeu } from './etat';

export interface Population { total: number; variete: number; types: number }

export function calculerPopulation(jeu: Jeu): Population {
  const p = jeu.bal.population;
  let base = 0;
  let types = 0;
  for (const def of jeu.data.buildings) {
    if (jeu.nbParType[def.type] === 0) continue;
    types++;
    for (let n = 1; n < 16; n++) {
      const k = jeu.nbParNiveau[def.type * 16 + n];
      if (k > 0) base += k * def.population * p.populationLevelMult[Math.min(n, p.populationLevelMult.length) - 1];
    }
  }
  const total = Math.floor(base * (1 + Math.min(p.varietyMax, p.varietyPerType * types)) + 1e-6);
  return { total, variete: total - Math.floor(base + 1e-6), types };
}

export function majTaille(jeu: Jeu): void {
  const { total } = calculerPopulation(jeu);
  jeu.etat.population = total;
  jeu.etat.tileCap = Math.floor(jeu.bal.population.tilesBase + jeu.bal.population.tilesPerPop * total);
  jeu.sale.taille = false;
}

export function campsBatis(jeu: Jeu): number {
  let n = 0;
  for (const d of jeu.data.buildings) if (d.military === 'camp' && d.id !== 'chateau') n += jeu.nbParType[d.type];
  return n;
}

export function campsMax(jeu: Jeu): number {
  const p = jeu.bal.population;
  return p.campsBase + Math.floor(Math.sqrt(jeu.etat.population) / p.campsSqrtDiv) + sommeEffets(jeu, 'campCount');
}

export function tailleRoyaume(jeu: Jeu): KingdomSize {
  const p = jeu.bal.population;
  const pop = calculerPopulation(jeu);
  return {
    population: pop.total,
    varietyBonus: pop.variete,
    buildingTypes: pop.types,
    tiles: { used: jeu.etat.ownedCount, max: jeu.etat.tileCap },
    // Les soldats arrivent avec l'armée.
    soldiers: { used: 0, max: Math.floor(p.soldiersBase + p.soldiersPerPop * pop.total) },
    camps: { used: campsBatis(jeu), max: campsMax(jeu) },
  };
}
