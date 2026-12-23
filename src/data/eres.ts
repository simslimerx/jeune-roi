/**
 * Les Ères d'après le couronnement (index = numéro d'Ère − 1). Difficulté
 * croissante ; au-delà de la dernière, le moteur la répète en plus dur.
 */
import type { Effect, EraDef, WeaponTier } from '../contracts';

function ere(key: string, origin: EraDef['origin'], capitals: number, tierBonus: number, enemyWeaponTier: WeaponTier, kind: EraDef['reward']['kind'], ...effects: Effect[]): EraDef {
  return { key, origin, capitals, tierBonus, enemyWeaponTier, reward: { kind, effects } };
}

export const ERES: EraDef[] = [
  ere('barons-parjures', 'rebelles', 1, 1, 4, 'titre', { kind: 'authorityPower', value: 0.15 }),
  ere('voiles-grises', 'mer', 2, 2, 4, 'relique', { kind: 'shipGold', value: 0.3 }, { kind: 'shipRange', value: 0.15 }),
  ere('marches-du-levant', 'lointains', 2, 3, 5, 'bonus', { kind: 'goldMult', source: 'routes', value: 0.5 }, { kind: 'goldMult', source: 'marches', value: 0.1 }),
  ere('ligue-des-cendres', 'rebelles', 3, 4, 5, 'relique', { kind: 'prodMult', target: 'forge', value: 0.25 }),
  ere('rois-des-recifs', 'mer', 3, 5, 5, 'titre', { kind: 'shipCapacity', value: 0.5 }, { kind: 'shipTroops', value: 0.5 }),
  ere('couronnes-jumelles', 'lointains', 2, 7, 6, 'bonus', { kind: 'costMult', target: 'batiments', value: -0.1 }, { kind: 'costMult', target: 'ameliorations', value: -0.1 }),
  ere('nuit-des-serments', 'rebelles', 4, 8, 6, 'relique', { kind: 'villageGrowth', value: 0.5 }, { kind: 'goldMult', source: 'villages', value: 0.15 }),
  ere('grande-maree', 'mer', 4, 9, 6, 'bonus', { kind: 'costMult', target: 'cases', value: -0.12 }),
  ere('trone-du-givre', 'lointains', 4, 11, 7, 'titre', { kind: 'unitStat', unit: '*', stat: 'pv', value: 0.2 }, { kind: 'raidChance', value: -0.3 }),
  ere('dernier-conclave', 'lointains', 5, 13, 7, 'relique', { kind: 'goldMult', source: 'tout', value: 0.2 }, { kind: 'prodMult', target: '*', value: 0.15 }),
];
