/**
 * Combats : défense des lieux gardés, préparation, résolution, rapports.
 *
 * Interprétations retenues :
 *  - la garnison d'un lieu découle de son tier, sans hasard : ce que l'on espionne est
 *    ce que l'on affrontera ;
 *  - un assaut manqué ou un pillage laisse des vides, comblés peu à peu en
 *    `pillageRegenSec` : deux attaques rapprochées valent mieux qu'une ;
 *  - sans espionnage, l'estimation est ramenée vers 50 % (precise = false).
 */
import { MAP_SIZE, SiteKind, Terrain } from '../contracts';
import type { BattleArmy, BattleEstimate, BattleKind, BattleOrder, BattleResult, BattleSetup, Effect, EraDef, Report, Site, Troops, WeaponTier } from '../contracts';
import { efficaciteArmee } from './armee';
import { estimerSimple, resoudreSimple } from './combatSimple';
import { sommeEffets } from './effets';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import { SUJET, graine } from './hasard';
import { effetsHeros } from './heros';
import { aucune, moins } from './troupes';

/** Définition d'une Ère (1..). Après la dernière, elle se répète avec 3 tiers de plus à chaque fois. */
export function defEre(jeu: Jeu, n: number): EraDef {
  const l = jeu.data.eras;
  const d = l[Math.min(n, l.length) - 1];
  return n > l.length ? { ...d, tierBonus: d.tierBonus + 3 * (n - l.length) } : d;
}

export function tierDe(jeu: Jeu, s: Site): number {
  return s.tier + (s.era ? defEre(jeu, s.era).tierBonus : 0);
}

export type GenreGarde = 'camp' | 'fort' | 'capitale';
export function genreGarde(s: Site | undefined): GenreGarde | null {
  if (!s) return null;
  return s.kind === SiteKind.Camp ? 'camp' : s.kind === SiteKind.Fort ? 'fort' : s.kind === SiteKind.Capitale ? 'capitale' : null;
}

export function effectif(jeu: Jeu, genre: GenreGarde | 'raid', tier: number): Troops {
  const d = jeu.bal.siteGarrison[genre];
  const n = d.base * tier ** d.pow;
  return d.mix.map((part) => Math.round(n * part));
}

export interface Defense { troops: Troops; walls: number; weaponTier: WeaponTier; loot: number }

/** Butin d'un pillage : plein, puis refait peu à peu après le dernier. */
export function butinPillage(jeu: Jeu, s: Site): number {
  const dernier = jeu.armee.pillages[s.id];
  const part = dernier === undefined ? 1 : Math.min(1, (jeu.etat.gameTime - dernier) / jeu.bal.pillageRegenSec);
  return Math.floor(jeu.bal.lootGold[genreGarde(s)!] * tierDe(jeu, s) * jeu.bal.pillageShare * part);
}

export function defense(jeu: Jeu, s: Site): Defense {
  const genre = genreGarde(s)!;
  const tier = tierDe(jeu, s);
  let troops = effectif(jeu, genre, tier);
  const p = jeu.armee.pertesLieux[s.id];
  if (p) {
    const reste = Math.max(0, 1 - (jeu.etat.gameTime - p.date) / jeu.bal.pillageRegenSec);
    troops = moins(troops, p.troops.map((n, u) => Math.min(troops[u], Math.round(n * reste))));
  }
  return {
    troops,
    walls: Math.round(jeu.bal.siteGarrison[genre].walls * tier ** jeu.bal.siteWallsTierPow),
    weaponTier: s.era ? defEre(jeu, s.era).enemyWeaponTier : jeu.bal.siteWeaponTier[Math.min(tier, jeu.bal.siteWeaponTier.length) - 1],
    loot: Math.floor(jeu.bal.lootGold[genre] * tier * (1 + sommeEffets(jeu, 'lootMult'))),
  };
}

const effetsBataille = (jeu: Jeu): Effect[] => jeu.effets.filter((e) => e.kind === 'unitStat' || e.kind === 'wallHp');

/** Mur à dessiner : un fort passe à la pierre au tier 4, une capitale à la muraille au tier 7. */
function niveauMur(kind: BattleKind, tier: number, walls: number): number {
  if (walls <= 0) return 0;
  return kind === 'capitale' ? (tier >= 7 ? 3 : 2) : tier >= 4 ? 2 : 1;
}

function preparer(jeu: Jeu, kind: BattleKind, tier: number, tile: number, player: BattleArmy[], ennemi: Defense): BattleSetup {
  const t = jeu.monde.terrain[tile];
  return {
    kind,
    seed: graine(jeu, SUJET.bataille, jeu.armee.batailles),
    // On ne se bat pas dans l'eau : un gué se joue en plaine.
    terrain: t === Terrain.Lac || t === Terrain.Riviere || t === Terrain.Fleuve || t === Terrain.Mer ? Terrain.Plaine : t,
    tier, player,
    enemy: { garrisonId: -1, campId: -1, name: '', troops: ennemi.troops, hero: false },
    walls: ennemi.walls,
    playerWeaponTier: jeu.armee.armes,
    enemyWeaponTier: ennemi.weaponTier,
    playerEfficiency: efficaciteArmee(jeu),
    landing: false,
    playerEffects: effetsBataille(jeu),
    heroEffects: player.some((a) => a.hero) ? effetsHeros(jeu).filter((e) => e.kind === 'unitStat') : [],
    orders: (['charge', 'volee', 'repli'] as BattleOrder[]).filter((o) => jeu.deblocages.has(`o:${o}`)),
    pillage: false,
    autoWin: jeu.etat.cheat.autoWin,
    siteId: -1,
    intel: true,
    wallLevel: niveauMur(kind, tier, ennemi.walls),
    rampart: null,
  };
}

export function assautLieu(jeu: Jeu, s: Site, player: BattleArmy[], pillage: boolean, landing: boolean): BattleSetup {
  return { ...preparer(jeu, genreGarde(s)!, tierDe(jeu, s), s.y * MAP_SIZE + s.x, player, defense(jeu, s)), siteId: s.id, pillage, landing, intel: !!jeu.armee.renseignements[s.id] };
}

export function defenseRaid(jeu: Jeu, tile: number, tier: number, player: BattleArmy[]): BattleSetup {
  const weaponTier = jeu.bal.siteWeaponTier[Math.min(tier, jeu.bal.siteWeaponTier.length) - 1];
  return preparer(jeu, 'raid', tier, tile, player, { troops: effectif(jeu, 'raid', tier), walls: 0, weaponTier, loot: 0 });
}

export function estimer(jeu: Jeu, s: BattleSetup): BattleEstimate {
  if (s.player.every((a) => a.troops.every((n) => n === 0))) return { winChance: 0, lossRatio: 1, precise: true };
  // Le vrai moteur rejoue plusieurs batailles : une même question ne se calcule qu'une fois.
  const cle = JSON.stringify(s);
  let e = jeu.estimations.get(cle);
  if (!e) {
    e = jeu.deps.battle ? jeu.deps.battle.estimate(s) : estimerSimple(jeu.data, s);
    if (jeu.estimations.size >= 100) jeu.estimations.clear();
    jeu.estimations.set(cle, e);
  }
  if (s.intel) return { ...e, precise: true };
  return { winChance: 0.5 + (e.winChance - 0.5) * 0.7, lossRatio: e.lossRatio, precise: false };
}

export function resoudre(jeu: Jeu, s: BattleSetup): BattleResult {
  if (jeu.etat.cheat.autoWin) {
    return { victory: true, playerLosses: s.player.map(() => aucune()), enemyLosses: [...s.enemy.troops], heroDown: false, durationSec: 0, retreated: false };
  }
  return jeu.deps.battle ? jeu.deps.battle.autoResolve(s) : resoudreSimple(jeu.data, s);
}

// ── Rapports ──

const GARDES = 60;

export function rapporter(jeu: Jeu, r: Partial<Report> & Pick<Report, 'kind' | 'tile' | 'victory'>): Report {
  const report: Report = {
    id: jeu.armee.prochainRapport++, at: jeu.etat.gameTime, siteId: -1, garrisons: [], sent: aucune(), dead: aucune(), wounded: aucune(),
    enemyBefore: aucune(), enemyLost: aucune(), loot: 0, heroXp: 0, itemId: null, intel: null, read: false, ...r,
  };
  jeu.armee.rapports.unshift(report);
  jeu.armee.rapports.length = Math.min(GARDES, jeu.armee.rapports.length);
  annoncer(jeu, 'report', { report });
  return report;
}
