/**
 * Résolveur de secours, quand `deps.battle` (src/battle) n'est pas fourni :
 * formule instantanée et déterministe, dans l'esprit de la loi de Lanchester (la force
 * croît comme le carré du nombre). Même contrat que BattleApi.autoResolve et estimate.
 */
import { UNIT_COUNT, UNIT_IDS } from '../contracts';
import type { BattleEstimate, BattleResult, BattleSetup, Effect, GameData, Troops, UnitId } from '../contracts';

/** Pillage : seuls les défenseurs sortis se battent. */
const PART_DEHORS = 0.6;
/** Tirer de loin : dégâts en plus avant le contact. */
const BONUS_TIR = 1.3;

function bonus(effets: Effect[], unit: UnitId, stat: 'pv' | 'attaque' | 'armure'): number {
  let v = 0;
  for (const e of effets) if (e.kind === 'unitStat' && e.stat === stat && (e.unit === '*' || e.unit === unit)) v += e.value;
  return v;
}

const total = (t: Troops): number => t.reduce((a, n) => a + n, 0);

interface Camp { armees: { troops: Troops; effets: Effect[] }[]; tier: number; efficacite: number }

/** Dégâts par seconde et résistance d'un camp face à une composition donnée. */
function mesurer(data: GameData, c: Camp, face: Troops): { degats: number; tenue: number; siege: number } {
  const arme = data.balance.weaponTiers[c.tier - 1];
  const n = Math.max(1, total(face));
  let degats = 0;
  let tenue = 0;
  let siege = 0;
  for (const a of c.armees) {
    for (let u = 0; u < UNIT_COUNT; u++) {
      if (a.troops[u] <= 0) continue;
      const d = data.units[UNIT_IDS[u]];
      let versus = 0;
      for (let v = 0; v < UNIT_COUNT; v++) versus += (face[v] / n) * d.versus[UNIT_IDS[v]];
      const dps = d.attaque * d.cadence * arme.attaque * (1 + bonus(a.effets, d.id, 'attaque')) * c.efficacite;
      degats += a.troops[u] * dps * versus * (d.portee > 5 ? BONUS_TIR : 1);
      siege += a.troops[u] * dps * d.versusMurs;
      tenue += a.troops[u] * d.pv * arme.pv * (1 + bonus(a.effets, d.id, 'pv')) * (1 + (d.armure + arme.armure + bonus(a.effets, d.id, 'armure')) / 12) * c.efficacite;
    }
  }
  return { degats, tenue, siege };
}

/** Rapport des forces : au-dessus de 1, le joueur a l'avantage. */
export function rapport(data: GameData, s: BattleSetup): number {
  const nous: Troops = new Array<number>(UNIT_COUNT).fill(0);
  for (const a of s.player) a.troops.forEach((n, u) => (nous[u] += n));
  if (total(nous) === 0) return 0;
  const eux = s.pillage ? s.enemy.troops.map((n) => n * PART_DEHORS) : s.enemy.troops;
  if (total(eux) === 0) return 100;
  const joueur = mesurer(data, {
    armees: s.player.map((a) => ({ troops: a.troops, effets: a.hero ? [...s.playerEffects, ...s.heroEffects] : s.playerEffects })),
    tier: s.playerWeaponTier, efficacite: s.playerEfficiency,
  }, eux);
  const ennemi = mesurer(data, { armees: [{ troops: eux, effets: [] }], tier: s.enemyWeaponTier, efficacite: 1 }, nous);
  let r = (joueur.degats * joueur.tenue) / (ennemi.degats * ennemi.tenue);
  // Chaque minute passée au pied des murs profite aux défenseurs, jusqu'à les tripler.
  if (s.walls > 0 && !s.pillage) r /= 1 + Math.min(2, s.walls / Math.max(1, joueur.siege) / 60);
  if (s.rampart) r *= 1 + data.balance.wallBattle.protection[s.rampart.level - 1];
  return r;
}

const perteVainqueur = (r: number): number => 0.8 * (1 - Math.sqrt(Math.max(0, 1 - 1 / Math.max(1, r))));
const perteVaincu = (r: number): number => Math.min(0.9, 0.5 + 0.4 * (1 - Math.min(1, r)));

export function estimerSimple(data: GameData, s: BattleSetup): BattleEstimate {
  const r = rapport(data, s);
  const winChance = r <= 0 ? 0 : 1 / (1 + r ** -8);
  return { winChance, lossRatio: winChance * perteVainqueur(r) + (1 - winChance) * perteVaincu(r), precise: true };
}

export function resoudreSimple(data: GameData, s: BattleSetup): BattleResult {
  const de = ((s.seed >>> 0) % 10_007) / 10_007;
  const r = rapport(data, s) * (0.9 + 0.2 * de);
  const victory = r >= 1;
  const nous = victory ? perteVainqueur(r) : perteVaincu(r);
  const eux = victory ? (s.pillage ? PART_DEHORS : 1) : 0.8 * (1 - Math.sqrt(1 - r));
  return {
    victory,
    playerLosses: s.player.map((a) => a.troops.map((n) => Math.min(n, Math.round(n * nous)))),
    enemyLosses: s.enemy.troops.map((n) => Math.round(n * eux)),
    heroDown: !victory && s.player.some((a) => a.hero),
    durationSec: 120,
    retreated: !victory,
  };
}
