/**
 * Équilibrage général.
 *
 * COURBE PRÉVUE (vitesse x1, réglages par défaut, joueur humain actif)
 *
 *   temps    revenu (or/min)   prix moyen d'une case   cases possédées   rang
 *   0 min           60                  12                      9        Hameau
 *   10 min         160                  12                     50        Village
 *   1 h          1 400                  15                    800        Village ou Bourg
 *   5 h         27 000                  52                 13 000        Duché
 *   15 h     1 000 000                 330                230 000        Couronne
 *
 * D'où viennent ces chiffres : un petit modèle glouton hors dépôt (sans
 * géographie ni armée, voisinage moyen +20 %, aucun temps perdu à cliquer) donne
 * 157 à 10 min, 1 500 à 1 h, 139 000 à 5 h, 8 600 000 à 15 h. Un joueur humain
 * est supposé avancer à ~60 % de ce rythme après la première heure : c'est une
 * HYPOTHÈSE, à confirmer avec le robot joueur sur la vraie simulation. Dans ce
 * modèle, le plafond de cases de la Population n'est jamais atteint, avec 400
 * comme avec 50 villages.
 *
 * Leviers, si la partie va trop vite ou trop lentement :
 *   - countCostStep et levelCostMult des commerces (levier principal) ;
 *   - tileDistScale (prix des cases lointaines) ;
 *   - villageGold et villageGrowSec (~1/4 du revenu quand toute la terre est possédée).
 *
 * Prix d'une case : base × (1 + (dist / 38)^1,7) × (1 − rabais d'Autorité).
 *   Plaine (base 10) : 14 à 22 cases du château, 26 à 50, 62 à 100, 178 à 200, 345 à 300.
 */
import { Res } from '../contracts';
import type { BalanceConfig } from '../contracts';

export const EQUILIBRAGE: BalanceConfig = {
  startGold: 250,
  startRadius: 1,

  //              Mer       Côte Lac Riv. Plaine Prairie Forêt Colline Mont. Marais Fleuve
  tileBasePrice: [Infinity, 13, 16, 14, 10, 10, 12, 15, 22, 18, 24],
  tileDistScale: 38,
  tileDistPow: 2,
  authorityMaxDiscount: 0.5,
  villageTileMult: 12,
  depositTileMult: 2.5,
  // Débits LIBRES exigés, jamais consommés. Chaque palier demande une chaîne
  // déjà connue au rang où l'on arrive à cette distance.
  regionGates: [
    { minDist: 45, needs: [{ res: Res.Planches, perMin: 20 }] },
    { minDist: 85, needs: [{ res: Res.Planches, perMin: 40 }, { res: Res.Pain, perMin: 30 }] },
    { minDist: 130, needs: [{ res: Res.Briques, perMin: 80 }, { res: Res.Outils, perMin: 50 }] },
    { minDist: 180, needs: [{ res: Res.Vivres, perMin: 120 }, { res: Res.Etoffe, perMin: 120 }] },
    { minDist: 235, needs: [{ res: Res.Acier, perMin: 150 }, { res: Res.Chevaux, perMin: 100 }] },
    { minDist: 290, needs: [{ res: Res.Acier, perMin: 300 }, { res: Res.Vin, perMin: 200 }] },
  ],
  tileTaxPerMin: [0, 0.1, 0.07, 0.06, 0.12, 0.12, 0.1, 0.08, 0.06, 0.04, 0.1],
  fogRadius: 7,
  brushBase: 3,

  //          Mer Côte Lac Riv. Plaine Prairie Forêt Colline Mont. Marais Fleuve
  roadCost: [Infinity, 12, 90, 50, 10, 10, 14, 20, 45, 30, 160],
  // Péage symbolique : une route vaut par ce qu'elle relie, paver tout le royaume ne rapporte rien.
  roadGoldPerMinPerTile: 0.01,
  roadLevels: [
    { key: 'chemin', costMult: 1, prodBonus: 0.1, marchBonus: 0.25, goldMult: 1, unlock: null },
    { key: 'pierre', costMult: 4, prodBonus: 0.2, marchBonus: 0.6, goldMult: 2, unlock: 'f:route-pierre' },
    { key: 'royale', costMult: 15, prodBonus: 0.35, marchBonus: 1, goldMult: 4, unlock: 'f:voie-royale' },
  ],

  villageGold: [20, 35, 60, 95, 150],
  villageGrowSec: [1200, 5400, 14_400, 28_800],

  demolishRefund: 0.6,

  // 6/min par case : reste à la portée du fer céleste (un extracteur de niveau 3 en donne 6).
  warehouseFlowPerSlot: 6,
  warehouseRadius: 10,
  warehouseGenericEffect: { kind: 'prodMult', target: '*', value: 0.04 },

  // Formules de départ du commanditaire. 5 niveaux de bâtiment :
  // 3 de base + 2 par la recherche. Repères sans effet : P = 100 donne 1 200
  // cases, 300 soldats, 4 camps ; P = 50 000 donne 400 400 cases. Dans la première
  // heure (~50 bâtiments, P ~ 550) : 4 800 cases permises pour ~800 possédées.
  population: {
    populationLevelMult: [1, 1.6, 2.3, 3.1, 4],
    varietyPerType: 0.004,
    varietyMax: 0.25,
    tilesBase: 400,
    tilesPerPop: 8,
    soldiersBase: 100,
    soldiersPerPop: 2,
    campsBase: 1,
    campsSqrtDiv: 3,
  },
  // Campement, camp fortifié, forteresse. `authority` REMPLACE BuildingDef.authorityScore × niveau.
  campLevels: [
    { garrisons: 1, capacity: 100, protectRadius: 10, authority: 10, walls: 1500 },
    { garrisons: 1, capacity: 220, protectRadius: 16, authority: 30, walls: 5000 },
    { garrisons: 3, capacity: 300, protectRadius: 24, authority: 120, walls: 14_000 },
  ],
  castleLevels: [
    { garrisons: 1, capacity: 100, protectRadius: 12, authority: 20, walls: 3000 },
    { garrisons: 1, capacity: 300, protectRadius: 20, authority: 60, walls: 8000 },
    { garrisons: 3, capacity: 400, protectRadius: 30, authority: 250, walls: 20_000 },
  ],
  armyMinEfficiency: 0.5,
  woundedShare: { victoire: 0.6, defaite: 0.4 },
  infirmaryBeds: 50,
  infirmaryHealPerMin: 8,
  baseHealPerMin: 2,
  seaSpeed: 30,
  pillageShare: 0.3,
  pillageRegenSec: 1800,
  trainBatchMax: 200,
  heroXpBase: 100,
  heroXpPow: 1.6,
  heroPerLevel: [{ kind: 'unitStat', unit: '*', stat: 'attaque', value: 0.02 }, { kind: 'unitStat', unit: '*', stat: 'pv', value: 0.02 }],
  heroWoundSec: 600,
  // Base × (1 + 4 × tier) : camp de tier 1, 40 ; fort de tier 5, 420 ; capitale de tier 10, 2 050.
  heroXp: { camp: 8, fort: 20, capitale: 50, raid: 5, perTier: 4, defeatShare: 0.25 },
  // Une capitale soumise vaut un village de niveau 5 ; l'Autorité suit nos campement, camp fortifié et château royal.
  subdued: { camp: { goldPerMin: 0, authority: 10 }, fort: { goldPerMin: 0, authority: 30 }, capitale: { goldPerMin: 150, authority: 250 }, goldPerTier: 0 },
  raidAnswerSec: 120,
  raidUndefendedOdds: 0.25,
  noBedDeathShare: 0.5,
  castleBeds: 50,
  eraAutoDelaySec: 600,
  spy: { minOdds: 0.05, maxOdds: 0.95, lossShare: 0.3 },
  heroItemChance: { camp: 0.15, fort: 0.45, capitale: 1 },
  // mix : lancier, épéiste, archer, éclaireur, cavalier, siège.
  //   camp     tier 1 : 14 soldats (30 miliciens suffisent) ; tier 3 : 90 ; tier 6 : 295
  //   fort     tier 3 : 260 ; tier 8 : 1 370
  //   capitale tier 5 : 1 235 ; tier 8 : 2 740 ; tier 10 : 4 010
  //   raid     tier 1 : 8 ; tier 3 : 29 (40 miliciens sans rempart gagnent 8 fois sur 10 ou mieux) ; tier 7 : 82
  siteGarrison: {
    camp: { base: 14, pow: 1.7, mix: [0.55, 0.1, 0.35, 0, 0, 0], walls: 0 },
    fort: { base: 40, pow: 1.7, mix: [0.35, 0.25, 0.3, 0, 0.1, 0], walls: 3000 },
    capitale: { base: 110, pow: 1.7, mix: [0.3, 0.28, 0.25, 0.02, 0.13, 0.02], walls: 9000 },
    raid: { base: 8, pow: 1.2, mix: [0.45, 0.1, 0.3, 0, 0.15, 0], walls: 0 },
  },

  // Bois aux tiers 1-2, fer 3-4, cuir 5-6, acier 7-8, argent 9, Damas 10. Jamais céleste.
  siteWeaponTier: [1, 1, 2, 2, 3, 3, 4, 4, 5, 6],
  // Murs : fort de tier 8, 15 800 PV ; capitale de tier 10, 56 800 (~40 s pour 20 engins).
  siteWallsTierPow: 0.8,

  // Coût = base × tier ^ bribeTierPow, soit 3 à 5 fois l'or de formation (trainCostMult
  // compris) de la plus petite armée qui gagne 9 fois sur 10 à armes égales, mesuré
  // avec le moteur de bataille. Plus aux tiers 1-2 des forts, où des armes en bois suffisent.
  //   camp     tier 1 :     520 (armée  130) ; tier 5 :  34 000 (armée  6 800) ; tier 10 :   207 000 (armée  68 000)
  //   fort     tier 3 :  47 000 (armée 12 000) ; tier 5 : 176 000 (armée 37 000) ; tier 10 : 1 070 000 (armée 355 000)
  //   capitale tier 5 : 427 000 (armée 85 000) ; tier 10 : 2 590 000 (armée 786 000)
  bribeCost: { camp: 520, fort: 2680, capitale: 11_500 },
  bribeTierPow: 2.6,

  // trainCostMult multiplie l'or de formation. Équipement et vivres réservés PAR 100 SOLDATS. Repère de force : le fer vaut 1.
  // 100 miliciens = 10 pains + 8 armes en bois : une boulangerie et un atelier.
  weaponTiers: [
    { tier: 1, key: 'bois', trainCostMult: 1, upkeep: [{ res: Res.ArmesBois, perMin: 8 }], vivresPer100: 0, units: ['lancier', 'archer', 'eclaireur'], unlock: null, building: null, special: null, attaque: 0.85, pv: 0.9, armure: 0 },
    { tier: 2, key: 'fer', trainCostMult: 1.5, upkeep: [{ res: Res.Armes, perMin: 8 }], vivresPer100: 5, units: null, unlock: 'armes:2', building: null, special: null, attaque: 1, pv: 1, armure: 0 },
    { tier: 3, key: 'cuir', trainCostMult: 2, upkeep: [{ res: Res.Armes, perMin: 8 }, { res: Res.Cuir, perMin: 5 }], vivresPer100: 5, units: null, unlock: 'armes:3', building: null, special: null, attaque: 1.1, pv: 1.15, armure: 1 },
    { tier: 4, key: 'acier', trainCostMult: 3, upkeep: [{ res: Res.Armes, perMin: 8 }, { res: Res.Acier, perMin: 6 }], vivresPer100: 6, units: null, unlock: 'armes:4', building: null, special: null, attaque: 1.25, pv: 1.25, armure: 2 },
    { tier: 5, key: 'argent', trainCostMult: 4.5, upkeep: [{ res: Res.Armes, perMin: 8 }, { res: Res.Argent, perMin: 5 }], vivresPer100: 6, units: null, unlock: 'armes:5', building: null, special: null, attaque: 1.45, pv: 1.4, armure: 3 },
    { tier: 6, key: 'damas', trainCostMult: 6, upkeep: [{ res: Res.Armes, perMin: 8 }, { res: Res.Damas, perMin: 5 }], vivresPer100: 7, units: null, unlock: 'armes:6', building: null, special: null, attaque: 1.7, pv: 1.55, armure: 4 },
    { tier: 7, key: 'celeste', trainCostMult: 8, upkeep: [{ res: Res.Armes, perMin: 8 }, { res: Res.Damas, perMin: 5 }, { res: Res.Celeste, perMin: 0.2 }], vivresPer100: 7, units: null, unlock: 'armes:7', building: 'forge-celeste', special: 'eclat-celeste', attaque: 2, pv: 1.75, armure: 5 },
  ],

  flowBonuses: [
    { res: Res.Bijoux, apply: 'or', perUnit: 150, max: 45_000 },
    { res: Res.Bijoux, apply: 'autorite', perUnit: 5, max: 1500 },
    { res: Res.Vin, apply: 'villes', perUnit: 0.004, max: 0.5 },
    { res: Res.Chevaux, apply: 'routes', perUnit: 0.01, max: 1 },
    { res: Res.Chevaux, apply: 'or', perUnit: 5, max: 3000 }, // roulage : le péage seul ne suffirait pas
    { res: Res.ArmesBois, apply: 'garnison', perUnit: 0.01, max: 0.35 },
  ],

  treasureGold: 5000,

  lighthouseRadius: 12,
  lighthouseRangeBonus: 0.3,
  lighthouseCapacityBonus: 0.25,
  routesPerPortLevel: 2,

  // Toujours moins que bribeCost au même tier ; dès le tier 3, même avec tous les rabais et bonus de butin.
  lootGold: { camp: 400, fort: 2000, capitale: 6000 },

  // Index 0 = palissade, 1 = mur de pierre, 2 = muraille.
  wallSlotsLevelMult: [1, 1.5, 2],
  wallProtectRadius: 6,
  wallRaidReduction: [0.3, 0.5, 0.7],
  wallAutoMinDefenders: 10,
  wallAutoTier: [1, 3, 5],
  wallAuthority: { chateau: [15, 50, 200], village: [4, 12, 40] },
  // Repère : un engin retire ~70 PV/s à un mur, un lancier ~2,4 ; 100 lanciers percent une palissade en ~8 s.
  wallBattle: { pv: [2000, 6000, 16_000], porteeArchers: [0.15, 0.25, 0.4], protection: [0.2, 0.35, 0.5] },

  raidGraceSec: 3600,
  raidMinIntervalSec: 900,
  raidMaxIntervalSec: 1800,
  raidMalus: 0.4,
  raidRadius: 6,
  raidDurationSec: 180,
};
