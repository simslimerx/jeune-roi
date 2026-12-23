/**
 * Recettes d'entrepôt. Un ensemble de ressources = une recette au plus.
 *
 * Convention de portée : une recette 'rayon' n'emploie que des effets qui ont
 * un sens autour d'un point (prodMult, upkeepMult, goldMult villages/marches/
 * impots, villageGrowth). Tous les autres effets sont de portée 'royaume'.
 */
import { Res as R } from '../contracts';
import type { Effect, Rank, RecipeDef, Res } from '../contracts';

const CONNUE = true;
const CACHEE = false;

function rec(id: string, rank: Rank, known: boolean, scope: RecipeDef['scope'], resources: Res[], ...effects: Effect[]): RecipeDef {
  return { id, resources, scope, effects, known, rank };
}
const prod = (target: string, value: number): Effect => ({ kind: 'prodMult', target, value });
const entretien = (target: string, value: number): Effect => ({ kind: 'upkeepMult', target, value });
const or = (source: 'villages' | 'routes' | 'impots' | 'marches' | 'tout', value: number): Effect => ({ kind: 'goldMult', source, value });
const cout = (target: 'cases' | 'batiments' | 'routes' | 'recherches' | 'soumission' | 'ameliorations', value: number): Effect => ({ kind: 'costMult', target, value });

export const RECETTES: RecipeDef[] = [
  // ── Imposées par le mandat ──
  rec('festin', 2, CONNUE, 'rayon', [R.Pain, R.Biere], or('villages', 0.15)),
  rec('grand-chantier', 3, CONNUE, 'royaume', [R.Planches, R.Pierre, R.Outils], cout('batiments', -0.2)),
  rec('campagne-militaire', 3, CONNUE, 'royaume', [R.Armes, R.Vivres, R.Etoffe], { kind: 'campCount', value: 2 }, { kind: 'armyUpkeep', value: -0.1 }),
  rec('foire', 3, CONNUE, 'royaume', [R.Laine, R.Sel], or('routes', 0.5), or('marches', 0.08)),
  rec('haut-fourneau', 3, CONNUE, 'rayon', [R.Briques, R.Fer, R.Charbon], prod('forge', 0.25)),
  rec('banquet-royal', 4, CONNUE, 'royaume', [R.Vin, R.Miel, R.Pain], or('villages', 0.12), { kind: 'authorityPower', value: 0.1 }),
  rec('chevalerie', 3, CONNUE, 'royaume', [R.Chevaux, R.Cuir, R.Armes],
    { kind: 'unitStat', unit: 'cavalier', stat: 'attaque', value: 0.25 }, { kind: 'unitStat', unit: 'cavalier', stat: 'vitesse', value: 0.15 }),
  rec('milice', 1, CONNUE, 'royaume', [R.ArmesBois, R.Pain, R.Laine], { kind: 'trainSpeed', value: 0.3 }, { kind: 'raidChance', value: -0.1 }),

  // ── Village ──
  rec('palissades', 1, CONNUE, 'royaume', [R.Bois, R.Pierre], cout('routes', -0.15)),
  rec('soupe-du-pecheur', 1, CONNUE, 'rayon', [R.Poisson, R.Ble], { kind: 'villageGrowth', value: 0.3 }),
  rec('semailles', 1, CONNUE, 'rayon', [R.Ble, R.Miel], prod('champ', 0.2)),
  rec('charrettes', 1, CONNUE, 'royaume', [R.Planches, R.Laine], or('marches', 0.08)),
  rec('bornage', 1, CONNUE, 'royaume', [R.Bois, R.Planches, R.Pierre], cout('cases', -0.08)),
  rec('pain-epices', 1, CACHEE, 'rayon', [R.Farine, R.Miel], or('villages', 0.1), or('marches', 0.1)),
  rec('veillees', 1, CACHEE, 'rayon', [R.Bois, R.Laine], { kind: 'villageGrowth', value: 0.2 }, or('impots', 0.2)),
  rec('grands-filets', 1, CACHEE, 'rayon', [R.Poisson, R.Laine, R.Planches], prod('peche', 0.35)),

  // ── Bourg ──
  rec('four-banal', 2, CONNUE, 'rayon', [R.Briques, R.Farine], prod('vivres', 0.2)),
  rec('scriptorium', 2, CONNUE, 'royaume', [R.Cuir, R.Etoffe], cout('recherches', -0.1)),
  rec('joutes', 2, CACHEE, 'rayon', [R.ArmesBois, R.Biere], or('villages', 0.12)),
  rec('rabatteurs', 2, CACHEE, 'rayon', [R.ArmesBois, R.Cuir], prod('elevage', 0.25)),
  rec('hydromel', 2, CACHEE, 'rayon', [R.Miel, R.Houblon], or('marches', 0.2)),
  rec('poterie', 2, CACHEE, 'royaume', [R.Argile, R.Bois], or('marches', 0.07)),
  rec('pavage', 2, CACHEE, 'royaume', [R.Pierre, R.Briques], cout('routes', -0.15), { kind: 'marchSpeed', value: 0.1 }),
  rec('echafaudages', 2, CACHEE, 'royaume', [R.Bois, R.Argile, R.Cuir], cout('ameliorations', -0.12)),
  rec('veilleurs', 2, CACHEE, 'royaume', [R.Charbon, R.Cuir], { kind: 'raidChance', value: -0.25 }),
  rec('moisson', 2, CACHEE, 'rayon', [R.Ble, R.Biere, R.Pain], prod('agricole', 0.25)),
  rec('bottes-fourrees', 2, CACHEE, 'royaume', [R.Cuir, R.Laine], { kind: 'marchSpeed', value: 0.2 }),
  rec('fours-couverts', 2, CACHEE, 'rayon', [R.Charbon, R.Briques], entretien('forge', -0.15), entretien('four', -0.15)),
  rec('voilure', 2, CACHEE, 'royaume', [R.Etoffe, R.Bois], { kind: 'shipGold', value: 0.25 }),
  rec('onguents', 2, CACHEE, 'royaume', [R.Miel, R.Etoffe], { kind: 'healSpeed', value: 0.4 }),

  // ── Comté ──
  rec('chansons-de-geste', 3, CACHEE, 'royaume', [R.Biere, R.Armes], { kind: 'heroXp', value: 0.25 }),
  rec('fourgons', 3, CACHEE, 'royaume', [R.Chevaux, R.Planches], { kind: 'lootMult', value: 0.25 }),
  rec('calfatage', 2, CONNUE, 'royaume', [R.Planches, R.Charbon, R.Etoffe], { kind: 'shipCapacity', value: 0.25 }),
  rec('galeries', 3, CONNUE, 'rayon', [R.Outils, R.Bois], prod('mine', 0.25)),
  rec('prospection', 3, CACHEE, 'rayon', [R.Minerai, R.Pierre], prod('mine', 0.12), prod('pierre', 0.25)),
  rec('eclaireurs', 3, CACHEE, 'royaume', [R.Cuir, R.Vivres], { kind: 'fogRadius', value: 2 }),
  rec('provisions-de-bord', 3, CACHEE, 'royaume', [R.Vivres, R.Biere], { kind: 'shipRange', value: 0.25 }),
  rec('harnais', 3, CACHEE, 'royaume', [R.Chevaux, R.Cuir], { kind: 'marchSpeed', value: 0.15 }, or('marches', 0.05)),
  rec('grand-labour', 3, CACHEE, 'rayon', [R.Chevaux, R.Outils, R.Ble], prod('ferme', 0.4)),
  rec('machines-de-siege', 3, CACHEE, 'royaume', [R.Fer, R.Planches, R.Cuir], { kind: 'unitStat', unit: 'siege', stat: 'attaque', value: 0.3 }),
  rec('remparts', 3, CACHEE, 'royaume', [R.Pierre, R.Armes], { kind: 'raidDamage', value: -0.4 }, { kind: 'wallHp', value: 0.25 }),
  rec('garde-manger', 3, CACHEE, 'rayon', [R.Sel, R.Poisson, R.Farine], entretien('vivres', -0.2)),
  rec('rue-des-metiers', 3, CACHEE, 'royaume', [R.Etoffe, R.Cuir, R.Outils, R.Biere], or('marches', 0.15)),

  // ── Duché ──
  rec('foire-aux-vins', 4, CONNUE, 'royaume', [R.Vin, R.Etoffe], { kind: 'luxury', value: 0.15 }),
  rec('frappe-royale', 4, CONNUE, 'royaume', [R.Argent, R.Charbon], or('tout', 0.05)),
  rec('trempe', 4, CACHEE, 'royaume', [R.Acier, R.Charbon], { kind: 'unitStat', unit: '*', stat: 'armure', value: 1 }),
  rec('socs-acier', 4, CACHEE, 'rayon', [R.Acier, R.Chevaux], prod('champ', 0.35)),
  rec('cellier', 4, CACHEE, 'rayon', [R.Vin, R.Biere, R.Vivres], or('villages', 0.25)),
  rec('vitraux', 4, CACHEE, 'royaume', [R.Gemmes, R.Briques], { kind: 'authorityPower', value: 0.15 }),
  rec('feux-miroirs', 4, CACHEE, 'royaume', [R.Argent, R.Etoffe], { kind: 'fogRadius', value: 1 }, { kind: 'authorityRadius', value: 2 }),
  rec('sceaux-de-cire', 4, CACHEE, 'royaume', [R.Argent, R.Miel], cout('soumission', -0.15)),
  rec('tailleurs-de-pierres', 4, CACHEE, 'rayon', [R.Gemmes, R.Outils], prod('luxe', 0.3)),
  rec('parade', 4, CACHEE, 'royaume', [R.Chevaux, R.Argent], or('impots', 0.15)),
  rec('jour-de-liesse', 4, CACHEE, 'royaume', [R.Pain, R.Biere, R.Miel, R.Vin], { kind: 'villageGrowth', value: 0.5 }),
  rec('langues-deliees', 4, CACHEE, 'royaume', [R.Vin, R.Cuir], { kind: 'spyPower', value: 0.4 }),

  // ── Royaume ──
  rec('dot-royale', 5, CONNUE, 'royaume', [R.Bijoux, R.Vin], { kind: 'authorityPower', value: 0.15 }, or('villages', 0.1)),
  rec('loupes', 5, CACHEE, 'royaume', [R.Diamants, R.Outils], { kind: 'adjacencyMult', value: 0.25 }),
  rec('pointes-de-diamant', 5, CACHEE, 'royaume', [R.Diamants, R.Acier], prod('mine', 0.2)),
  rec('ambassade', 5, CACHEE, 'royaume', [R.Bijoux, R.Etoffe, R.Chevaux], cout('soumission', -0.2)),
  rec('lames-ondees', 5, CACHEE, 'royaume', [R.Damas, R.Cuir], { kind: 'unitStat', unit: 'epeiste', stat: 'attaque', value: 0.25 }),
  rec('garde-du-roi', 5, CACHEE, 'royaume', [R.Damas, R.Bijoux, R.Vivres], { kind: 'campCapacity', value: 0.15 }, { kind: 'unitStat', unit: '*', stat: 'pv', value: 0.1 }),
  rec('flotte-royale', 5, CACHEE, 'royaume', [R.Damas, R.Planches, R.Etoffe], { kind: 'shipTroops', value: 0.4 }, { kind: 'shipCapacity', value: 0.2 }),

  // ── Couronne ──
  rec('aiguille-du-nord', 6, CACHEE, 'royaume', [R.Celeste, R.Argent], { kind: 'shipRange', value: 0.5 }, { kind: 'shipGold', value: 0.3 }),
  rec('braise-etoilee', 6, CACHEE, 'royaume', [R.Celeste, R.Damas, R.Charbon], prod('forge', 0.25)),
  rec('carte-du-ciel', 6, CACHEE, 'royaume', [R.Celeste, R.Diamants, R.Argent], cout('cases', -0.12)),
  rec('couronne-etoilee', 6, CACHEE, 'royaume', [R.Celeste, R.Bijoux, R.Gemmes, R.Vin], or('tout', 0.1), { kind: 'authorityPower', value: 0.2 }),
];
