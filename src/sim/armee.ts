/**
 * Armée, missions, rapports, héros, raids. BOUCHON de la première phase.
 * À venir : entretien dans jeu.reservations ; formations, trajets, guérison et
 * raids comme sources d'événements dans temps.ts.
 */
import { UNIT_COUNT } from '../contracts';
import type { FailReason, GameSim, Troops } from '../contracts';
import type { Jeu } from './etat';

const aucune = (): Troops => new Array<number>(UNIT_COUNT).fill(0);
const verrouille = (): { ok: false; reason: FailReason } => ({ ok: false, reason: 'verrouille' });

export function methodesArmee(jeu: Jeu): Pick<
  GameSim,
  | 'camps' | 'garrisons' | 'renameGarrison' | 'moveTroops' | 'unlockedUnits' | 'trainable' | 'trainCost' | 'train' | 'trainQueue'
  | 'cancelTrain' | 'dismiss' | 'armyStatus' | 'weaponTier' | 'setWeaponTier' | 'missions' | 'quoteMission' | 'sendMission'
  | 'recallMission' | 'pendingAssaults' | 'prepareAssault' | 'applyBattleResult' | 'autoAssault' | 'estimateBattle' | 'reports'
  | 'markReportRead' | 'hero' | 'setHeroGarrison' | 'equipItem' | 'pendingRaid' | 'answerRaid'
> {
  return {
    camps: () => [],
    garrisons: () => [],
    renameGarrison: verrouille,
    moveTroops: verrouille,
    unlockedUnits: () => [],
    trainable: () => [],
    trainCost: () => ({ gold: 0, sec: 0, upkeep: [] }),
    train: verrouille,
    trainQueue: () => [],
    cancelTrain: verrouille,
    dismiss: verrouille,
    armyStatus: () => ({
      total: aucune(), ready: aucune(), wounded: aucune(), away: aucune(),
      capacity: 0, used: 0, upkeep: [], efficiency: 1, missing: [], infirmaryBeds: 0, healPerMin: 0,
    }),
    weaponTier: () => ({
      tier: 1,
      tiers: jeu.bal.weaponTiers.map((def) => ({ def, unlocked: !def.unlock || jeu.deblocages.has(def.unlock) })),
    }),
    setWeaponTier: verrouille,
    missions: () => [],
    quoteMission: verrouille,
    sendMission: verrouille,
    recallMission: verrouille,
    pendingAssaults: () => [],
    prepareAssault: verrouille,
    applyBattleResult: (setup, result) => ({
      id: -1, at: jeu.etat.gameTime, kind: 'attaque', siteId: setup.siteId, tile: 0, victory: result.victory, garrisons: [],
      sent: aucune(), dead: aucune(), wounded: aucune(), enemyBefore: aucune(), enemyLost: aucune(),
      loot: 0, heroXp: 0, itemId: null, intel: null, read: true,
    }),
    autoAssault: verrouille,
    estimateBattle: () => null,
    reports: () => [],
    markReportRead: () => {},
    hero: () => ({
      level: 1, xp: 0, xpNext: jeu.bal.heroXpBase, garrisonId: -1, missionId: -1, woundedSec: 0, items: [], equipped: {}, effects: [],
    }),
    setHeroGarrison: verrouille,
    equipItem: verrouille,
    pendingRaid: () => null,
    answerRaid: verrouille,
  };
}
