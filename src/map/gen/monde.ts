/** Assemblage du générateur : relief, eaux, biomes, gisements, lieux, vérification. */
import { MAP_SIZE, Terrain, WORLD_CONFIG_LIMITS } from '../../contracts';
import type { GenProgress, WorldConfig, WorldData } from '../../contracts';
import { choisirDepart, construireBiomes, poserPlages } from './biomes';
import { construireEaux } from './eaux';
import { poserGisements } from './gisements';
import { placerLieux } from './lieux';
import { MondeRefuse, N, borner, composantes, creerAlea, melanger } from './outils';
import { construireRelief, construireTerres } from './relief';
import { verifier } from './verification';

const ESSAIS_MAX = 24;

/** Ramène des réglages quelconques dans les limites permises. */
export function normaliserConfig(c: WorldConfig): WorldConfig {
  const n = (v: number, l: { min: number; max: number; def: number }): number =>
    Number.isFinite(v) ? borner(Math.round(v), l.min, l.max) : l.def;
  return {
    seed: c.seed >>> 0,
    villages: n(c.villages, WORLD_CONFIG_LIMITS.villages),
    camps: n(c.camps, WORLD_CONFIG_LIMITS.camps),
    capitals: n(c.capitals, WORLD_CONFIG_LIMITS.capitals),
  };
}

/** Déterministe et pur : même config => mêmes tableaux, octet pour octet. */
export function generateWorld(config: WorldConfig, onProgress?: (p: GenProgress) => void): WorldData {
  const reglages = normaliserConfig(config);
  const raisons: string[] = [];
  let vu = 0; // la barre ne recule jamais, même si l'on recommence
  const dire = (step: string, ratio: number): void => {
    vu = Math.max(vu, ratio);
    onProgress?.({ step, ratio: vu });
  };
  for (let essai = 0; essai < ESSAIS_MAX; essai++) {
    const graine = essai === 0 ? reglages.seed : melanger(reglages.seed, essai * 7919);
    try {
      const monde = tenter(reglages, graine, dire);
      dire('verification', 0.95);
      const defauts = verifier(monde);
      if (defauts.length === 0) {
        dire('verification', 1);
        return monde;
      }
      raisons.push(defauts.join(', '));
    } catch (e) {
      if (!(e instanceof MondeRefuse)) throw e;
      raisons.push(e.message);
    }
  }
  throw new Error(`Monde impossible à générer pour la graine ${reglages.seed} : ${raisons.join(' | ')}`);
}

function tenter(config: WorldConfig, graine: number, dire: (step: string, ratio: number) => void): WorldData {
  // Un flux de hasard par étape : modifier une étape ne bouleverse pas les autres.
  const flux = (k: number) => creerAlea(melanger(graine, 100 + k));

  dire('relief', 0.02);
  const terres = construireTerres(flux(1), graine);
  dire('relief', 0.25);
  const relief = construireRelief(flux(2), graine, terres);
  dire('rivieres', 0.4);
  const eaux = construireEaux(flux(3), graine, terres, relief);
  dire('biomes', 0.6);
  const terrain = construireBiomes(graine, terres, relief, eaux);
  const [startX, startY] = choisirDepart(flux(4), terrain);
  poserPlages(terrain);

  // Masses de terre (4 voisins, tout sauf Mer) et plans d'eau navigables (8 voisins).
  const classe = new Uint8Array(N);
  for (let i = 0; i < N; i++) classe[i] = terrain[i] !== Terrain.Mer ? 1 : 0;
  const masses = composantes(classe, false);
  for (let i = 0; i < N; i++) {
    const t = terrain[i];
    classe[i] = t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve ? 1 : 0;
  }
  const plans = composantes(classe, true);

  dire('gisements', 0.78);
  const deposit = poserGisements(flux(5), terrain, masses.num, masses.tailles, startX, startY);
  dire('lieux', 0.85);
  const lieux = placerLieux(flux(6), config, terrain, deposit, masses.num, masses.tailles, startX, startY);

  const variant = new Uint8Array(N);
  const bruit = flux(7);
  for (let i = 0; i < N; i++) variant[i] = Math.floor(bruit() * 256);
  return {
    config, seed: graine, size: MAP_SIZE, terrain, deposit, variant,
    siteAt: lieux.siteAt, guardOf: lieux.guardOf, landmass: masses.num, waterBody: plans.num,
    sites: lieux.sites, startX, startY,
  };
}
