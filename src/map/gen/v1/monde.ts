/** Assemblage du générateur, version 1 (FIGÉE, voir ../versions.ts) : relief, eaux, biomes, gisements, lieux, vérification. */
import { MAP_SIZE, Terrain, WORLD_CONFIG_LIMITS } from '../../../contracts';
import type { GenProgress, WorldConfig, WorldData } from '../../../contracts';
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

/** Appelé au fil d'une étape avec la part faite de cette étape (0..1). */
export type Avance = (part: number) => void;
type Dire = (step: string, ratio: number) => void;

/** Tout ce qui ne dépend que de la graine (pas des nombres de lieux). */
export interface Geographie {
  graine: number;
  terrain: Uint8Array;
  deposit: Uint8Array;
  variant: Uint8Array;
  landmass: Uint16Array;
  waterBody: Uint16Array;
  tailles: number[];
  startX: number;
  startY: number;
}

/**
 * Version 1 du générateur. `geographie` ne sert qu'aux tests, pour réutiliser
 * une géographie déjà calculée d'une config à l'autre.
 */
export function genererV1(
  config: WorldConfig,
  onProgress?: (p: GenProgress) => void,
  geographie: (graine: number, dire: Dire) => Geographie = construireGeographie,
): WorldData {
  const reglages = normaliserConfig(config);
  const raisons: string[] = [];
  let vu = 0; // la barre ne recule jamais, même si l'on recommence
  const dire: Dire = (step, ratio) => {
    vu = Math.max(vu, ratio);
    onProgress?.({ step, ratio: vu });
  };
  for (let essai = 0; essai < ESSAIS_MAX; essai++) {
    const graine = essai === 0 ? reglages.seed : melanger(reglages.seed, essai * 7919);
    try {
      const monde = peupler(reglages, geographie(graine, dire), dire);
      dire('verification', 0.96);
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

/** Un flux de hasard par étape : modifier une étape ne bouleverse pas les autres. */
const flux = (graine: number, k: number) => creerAlea(melanger(graine, 100 + k));

export function construireGeographie(graine: number, dire: Dire): Geographie {
  /** Étape qui occupe la tranche a..b de la barre. */
  const tranche = (step: string, a: number, b: number): Avance => (part) => dire(step, a + (b - a) * part);

  dire('relief', 0.01);
  const terres = construireTerres(flux(graine, 1), graine, tranche('relief', 0.01, 0.26));
  const relief = construireRelief(flux(graine, 2), graine, terres, tranche('relief', 0.26, 0.4));
  dire('rivieres', 0.4);
  const eaux = construireEaux(flux(graine, 3), graine, terres, relief, tranche('rivieres', 0.4, 0.56));
  dire('biomes', 0.56);
  const terrain = construireBiomes(graine, terres, relief, eaux, tranche('biomes', 0.56, 0.78));
  const [startX, startY] = choisirDepart(flux(graine, 4), terrain);
  poserPlages(terrain);
  dire('biomes', 0.81);

  // Masses de terre (4 voisins, tout sauf Mer) et plans d'eau navigables (8 voisins).
  const classe = new Uint8Array(N);
  for (let i = 0; i < N; i++) classe[i] = terrain[i] !== Terrain.Mer ? 1 : 0;
  const masses = composantes(classe, false);
  for (let i = 0; i < N; i++) {
    const t = terrain[i];
    classe[i] = t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve ? 1 : 0;
  }
  const plans = composantes(classe, true);

  dire('gisements', 0.84);
  const deposit = poserGisements(flux(graine, 5), terrain, masses.num, masses.tailles, startX, startY);
  const variant = new Uint8Array(N);
  const bruit = flux(graine, 7);
  for (let i = 0; i < N; i++) variant[i] = Math.floor(bruit() * 256);
  return {
    graine, terrain, deposit, variant, landmass: masses.num, waterBody: plans.num, tailles: masses.tailles, startX, startY,
  };
}

/** Pose les lieux demandés. Ne modifie pas la géographie reçue. */
function peupler(config: WorldConfig, g: Geographie, dire: Dire): WorldData {
  dire('lieux', 0.88);
  const deposit = g.deposit.slice(); // les lieux effacent ou posent quelques gisements
  const lieux = placerLieux(flux(g.graine, 6), config, g.terrain, deposit, g.landmass, g.tailles, g.startX, g.startY);
  return {
    config, genVersion: 1, seed: g.graine, size: MAP_SIZE, terrain: g.terrain, deposit, variant: g.variant,
    siteAt: lieux.siteAt, guardOf: lieux.guardOf, landmass: g.landmass, waterBody: g.waterBody,
    sites: lieux.sites, startX: g.startX, startY: g.startY,
  };
}
