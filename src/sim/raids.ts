/**
 * Raids : horloge en TEMPS RÉEL (jamais accélérée), effet en temps de jeu.
 *
 * Interprétations retenues :
 *  - à chaque échéance, un raid ne vient qu'avec une certaine chance : effet 'raidChance',
 *    puis ce qui protège la case visée (garnisons, tours de guet, remparts) ;
 *  - tier = rang + 1, parfois + 1 : les pillards grandissent avec le royaume ;
 *  - sans réponse après `raidAnswerSec`, la garnison règle l'affaire ;
 *  - les pillards peuvent renoncer sans combat : armes en bois libres (flowBonus 'garnison') et tour
 *    de guet, plus `raidUndefendedOdds` si aucun défenseur ne protège la case. Avec des défenseurs,
 *    le combat s'ajoute, et la chance n'est jamais moindre que sans eux : une poignée de
 *    soldats ne dessert pas ;
 *  - un raid « enfoncé » par la garnison ne coûte des soldats que s'il y a eu combat ;
 *  - perdu : production locale réduite de raidMalus × (1 + 'raidDamage') pendant raidDurationSec,
 *    dans un disque de raidRadius ; deux raids au même endroit ne se cumulent pas.
 */
import { MAP_SIZE, TILE_COUNT, Terrain, TileFlag, UNIT_IDS, WALL_UNITS } from '../contracts';
import type { BattleArmy, BattleResult, BattleSetup, FailReason, GameSim, RaidInfo, Report, Result, Troops } from '../contracts';
import { garnison, garnisonsDe, subirPertes, tableCamp } from './armee';
import { fixerMult } from './batiments';
import { defenseRaid, estimer, rapporter, resoudre } from './combats';
import { bonusLibre, majPoids } from './debits';
import { sommeEffets } from './effets';
import { LIBRE } from './etat';
import type { Jeu, RaidActif } from './etat';
import { annoncer, salirCases } from './evenements';
import { SUJET, hasard } from './hasard';
import { blesserHeros, gagnerXp, valide, xpCombat } from './heros';
import { pertesValides, rentrer } from './missions';
import { defenseursEnceinte, protegeEnceinte } from './remparts';
import type { SourceEvenements } from './temps';
import { aucune, compte, moins, plus } from './troupes';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

/** Réglages des raids. Repli provisoire, le temps que ces champs arrivent dans src/data. */
function reglages(jeu: Jeu): { garnison: number; guet: number; fuite: number } {
  const b = jeu.bal;
  return { garnison: b.raidGarrisonAvoid ?? 0.5, guet: b.raidWatchAvoid ?? 0.3, fuite: b.raidWatchRepel ?? 0.25 };
}

const dist2 = (a: number, b: number): number => ((a % MAP_SIZE) - (b % MAP_SIZE)) ** 2 + (((a / MAP_SIZE) | 0) - ((b / MAP_SIZE) | 0)) ** 2;

/** Camps dont le rayon couvre la case. */
function campsAutour(jeu: Jeu, tile: number): number[] {
  return jeu.armee.camps.map((c) => c.id).filter((id) => dist2(jeu.etat.buildings.tile[id], tile) <= tableCamp(jeu, id).protectRadius ** 2);
}
const occupe = (jeu: Jeu, camp: number): boolean => garnisonsDe(jeu, camp).some((g) => g.missionId < 0 && compte(g.troops) > 0);

function guet(jeu: Jeu, tile: number): boolean {
  const b = jeu.etat.buildings;
  for (const d of jeu.data.buildings) {
    if (d.guardRadius <= 0 || d.military === 'camp' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE && b.type[id] === d.type && dist2(b.tile[id], tile) <= d.guardRadius ** 2) return true;
  }
  return false;
}

/** Probabilité qu'un raid prévu sur cette case ait vraiment lieu. */
export function chanceRaid(jeu: Jeu, tile: number): number {
  let p = Math.min(1, Math.max(0.05, 1 + sommeEffets(jeu, 'raidChance')));
  if (campsAutour(jeu, tile).some((c) => occupe(jeu, c))) p *= 1 - reglages(jeu).garnison;
  if (guet(jeu, tile)) p *= 1 - reglages(jeu).guet;
  const e = protegeEnceinte(jeu, tile);
  if (e) p *= 1 - jeu.bal.wallRaidReduction[e.level - 1];
  return p;
}

/** Cases possédées qui touchent une terre ouverte. */
function frontiere(jeu: Jeu): number[] {
  const f = jeu.etat.tileFlags;
  const { terrain } = jeu.monde;
  const l: number[] = [];
  const ouverte = (i: number): boolean => !(f[i] & TileFlag.Owned) && terrain[i] !== Terrain.Mer;
  for (let i = MAP_SIZE; i < TILE_COUNT - MAP_SIZE; i++) {
    if (!(f[i] & TileFlag.Owned)) continue;
    const x = i % MAP_SIZE;
    if (x > 0 && x < MAP_SIZE - 1 && (ouverte(i - 1) || ouverte(i + 1) || ouverte(i - MAP_SIZE) || ouverte(i + MAP_SIZE))) l.push(i);
  }
  return l;
}

function programmer(jeu: Jeu): void {
  const r = jeu.armee.raids;
  const { raidMinIntervalSec: a, raidMaxIntervalSec: b, raidGraceSec } = jeu.bal;
  r.prochain = Math.max(raidGraceSec, jeu.etat.realTime) + a + (b - a) * hasard(jeu, SUJET.raidDate, r.numero);
}

function declencher(jeu: Jeu): void {
  const r = jeu.armee.raids;
  const n = r.numero++;
  programmer(jeu);
  if (jeu.etat.cheat.raidsOff) return;
  const l = frontiere(jeu);
  if (l.length === 0) return;
  const tile = l[Math.floor(hasard(jeu, SUJET.raidCase, n) * l.length)];
  if (hasard(jeu, SUJET.raidVient, n) >= chanceRaid(jeu, tile)) return;
  const tier = Math.min(10, 1 + jeu.etat.rank + (hasard(jeu, SUJET.raidTier, n) < 0.35 ? 1 : 0));
  r.actif = { id: n, tile, tier, limite: jeu.etat.realTime + jeu.bal.raidAnswerSec, engages: null };
  annoncer(jeu, 'raidIncoming', infoRaid(jeu, r.actif));
}

// ── Défense ──

/** Garnisons présentes dont le camp couvre la case, soldats postés sur le rempart qui la protège, renforts arrivés. */
export function defenseursRaid(jeu: Jeu, r: RaidActif): { armees: BattleArmy[]; sources: NonNullable<RaidActif['engages']> } {
  const armees: BattleArmy[] = [];
  const sources: NonNullable<RaidActif['engages']> = [];
  const e = protegeEnceinte(jeu, r.tile);
  const camps = new Set(campsAutour(jeu, r.tile));
  if (e && e.linkedCamp >= 0) camps.add(e.linkedCamp);
  const h = jeu.armee.heros;
  for (const g of jeu.armee.garnisons) {
    const m = jeu.armee.missions.find((x) => x.id === g.missionId);
    const la = m ? m.etat === 'sur-place' && m.cible.kind === 'raid' && m.cible.raidId === r.id : camps.has(g.campId);
    if (la && compte(g.troops) > 0) {
      armees.push({ garrisonId: g.id, campId: g.campId, name: g.nom, troops: [...g.troops], hero: h.garnisonId === g.id && valide(jeu) && (!m || m.heros) });
      sources.push({ garnisonId: g.id, poste: false });
    }
    if (!e) continue;
    const t = jeu.armee.postes.filter((p) => p.garnisonId === g.id && jeu.enceinteDe.get(p.tile) === e.id).reduce((a, p) => plus(a, p.troops), aucune());
    if (compte(t) === 0) continue;
    armees.push({ garrisonId: g.id, campId: g.campId, name: g.nom, troops: t, hero: false });
    sources.push({ garnisonId: g.id, poste: true });
  }
  return { armees, sources };
}

export function preparerRaid(jeu: Jeu, r: RaidActif, armees: BattleArmy[]): BattleSetup {
  const s = defenseRaid(jeu, r.tile, r.tier, armees);
  const e = protegeEnceinte(jeu, r.tile);
  if (!e) return s;
  // Sur le mur : pas plus de soldats que n'en compte l'armée réunie.
  const la = armees.reduce((t, a) => plus(t, a.troops), aucune());
  const onWall = defenseursEnceinte(jeu, e).map((n, u) => (WALL_UNITS.includes(UNIT_IDS[u]) ? Math.min(n, la[u]) : 0));
  return { ...s, rampart: { level: e.level, segments: e.segments, gates: e.gates, towers: e.towers, onWall } };
}

/** Un rempart assez garni repousse d'office les petits raids. */
function murSuffit(jeu: Jeu, r: RaidActif): boolean {
  const e = protegeEnceinte(jeu, r.tile);
  return !!e && r.tier <= jeu.bal.wallAutoTier[e.level - 1] && compte(defenseursEnceinte(jeu, e)) >= jeu.bal.wallAutoMinDefenders;
}

/** Chances de repousser le raid : sans combat (`fuite`), et en tout. */
function chances(jeu: Jeu, r: RaidActif): { fuite: number; total: number } {
  const aide = bonusLibre(jeu, 'garnison') + (guet(jeu, r.tile) ? reglages(jeu).fuite : 0);
  const seule = Math.min(0.9, jeu.bal.raidUndefendedOdds + aide);
  const { armees } = defenseursRaid(jeu, r);
  if (armees.length === 0) return { fuite: seule, total: seule };
  const combat = estimer(jeu, preparerRaid(jeu, r, armees)).winChance;
  const fuite = Math.min(0.9, aide);
  const total = 1 - (1 - combat) * (1 - fuite);
  return total >= seule ? { fuite, total } : { fuite: seule, total: 1 - (1 - combat) * (1 - seule) };
}

function chanceGarnison(jeu: Jeu, r: RaidActif): number {
  return jeu.etat.cheat.autoWin || murSuffit(jeu, r) ? 1 : chances(jeu, r).total;
}

export function infoRaid(jeu: Jeu, r: RaidActif): RaidInfo {
  return {
    id: r.id, tile: r.tile, tier: r.tier, secondsLeft: Math.max(0, r.limite - jeu.etat.realTime), garrisonOdds: chanceGarnison(jeu, r),
    campIds: campsAutour(jeu, r.tile).filter((c) => occupe(jeu, c)), enceinteId: protegeEnceinte(jeu, r.tile)?.id ?? -1,
  };
}

/** Règlement par la garnison seule. */
function reglerSeul(jeu: Jeu, r: RaidActif): Report {
  const fuite = murSuffit(jeu, r) || hasard(jeu, SUJET.raidSort, r.id) < chances(jeu, r).fuite || jeu.etat.cheat.autoWin;
  const { armees, sources } = defenseursRaid(jeu, r);
  r.engages = sources;
  const setup = preparerRaid(jeu, r, armees);
  if (fuite) return appliquerRaid(jeu, setup, { victory: true, playerLosses: [], enemyLosses: aucune(), heroDown: false, durationSec: 0, retreated: false }, false);
  if (armees.length === 0) return appliquerRaid(jeu, setup, { victory: false, playerLosses: [], enemyLosses: aucune(), heroDown: false, durationSec: 0, retreated: false }, false);
  return appliquerRaid(jeu, setup, resoudre(jeu, setup));
}

/** Fin d'un raid, jouée ou automatique. */
export function appliquerRaid(jeu: Jeu, setup: BattleSetup, res: BattleResult, combat = true): Report {
  const r = jeu.armee.raids.actif;
  if (!r) return rapporter(jeu, { kind: 'raid', tile: 0, victory: res.victory, enemyWeaponTier: setup.enemyWeaponTier, read: true });
  jeu.armee.raids.actif = null;
  let sent = aucune();
  let dead = aucune();
  let wounded = aucune();
  let heroXp = 0;
  if (combat) {
    jeu.armee.batailles++;
    jeu.stats[res.victory ? 'bataillesGagnees' : 'bataillesPerdues']++;
    (r.engages ?? []).forEach(({ garnisonId, poste }, k) => {
      const g = garnison(jeu, garnisonId);
      if (!g) return;
      let bilan: { morts: Troops; blesses: Troops };
      if (poste) {
        const l = jeu.armee.postes.filter((p) => p.garnisonId === g.id && jeu.enceinteDe.get(p.tile) === jeu.enceinteDe.get(protegeEnceinte(jeu, r.tile)?.tiles[0] ?? -1));
        const la = l.reduce((t, p) => plus(t, p.troops), aucune());
        const pertes = pertesValides(res.playerLosses[k], la);
        let reste = pertes;
        for (const p of l) {
          const q = p.troops.map((n, u) => Math.min(n, reste[u]));
          p.troops = moins(p.troops, q);
          reste = moins(reste, q);
        }
        sent = plus(sent, la);
        bilan = subirPertes(jeu, g, pertes, res.victory);
      } else {
        const pertes = pertesValides(res.playerLosses[k], g.troops);
        sent = plus(sent, g.troops);
        g.troops = moins(g.troops, pertes);
        bilan = subirPertes(jeu, g, pertes, res.victory);
      }
      dead = plus(dead, bilan.morts);
      wounded = plus(wounded, bilan.blesses);
    });
    jeu.armee.postes = jeu.armee.postes.filter((p) => compte(p.troops) > 0);
    if (setup.player.some((a) => a.hero)) {
      heroXp = gagnerXp(jeu, xpCombat(jeu, 'raid', r.tier, res.victory));
      if (res.heroDown) blesserHeros(jeu);
    }
  }
  for (const m of jeu.armee.missions) if (m.etat === 'sur-place' && m.cible.kind === 'raid') rentrer(jeu, m);
  if (!res.victory) ravager(jeu, r.tile);
  annoncer(jeu, 'raidResolved', { id: r.id, repelled: res.victory, tile: r.tile });
  return rapporter(jeu, {
    kind: 'raid', tile: r.tile, victory: res.victory, garrisons: [...new Set((r.engages ?? []).map((x) => x.garnisonId))], sent, dead, wounded,
    enemyBefore: [...setup.enemy.troops], enemyLost: pertesValides(res.enemyLosses, setup.enemy.troops), enemyWeaponTier: setup.enemyWeaponTier, heroXp,
  });
}

// ── Dégâts ──

/** Vrai si la case est dans un raid en cours de réparation. */
export function ravagee(jeu: Jeu, tile: number): boolean {
  return jeu.armee.raids.malus.some((m) => dist2(m.tile, tile) <= jeu.bal.raidRadius ** 2);
}

/** Part de production perdue sur une case. */
export function partRaid(jeu: Jeu, tile: number): number {
  if (!(jeu.etat.tileFlags[tile] & TileFlag.Raided)) return 0;
  const R2 = jeu.bal.raidRadius ** 2;
  return jeu.armee.raids.malus.reduce((p, m) => (dist2(m.tile, tile) <= R2 ? Math.max(p, m.part) : p), 0);
}

/** Refait les bits Raided et la production autour d'un raid qui commence ou finit. */
function rafraichir(jeu: Jeu, centre: number): void {
  const R = jeu.bal.raidRadius;
  const { tileFlags, buildingAt } = jeu.etat;
  const cx = centre % MAP_SIZE;
  const cy = (centre / MAP_SIZE) | 0;
  for (let y = Math.max(0, cy - R); y <= Math.min(MAP_SIZE - 1, cy + R); y++) {
    for (let x = Math.max(0, cx - R); x <= Math.min(MAP_SIZE - 1, cx + R); x++) {
      const i = y * MAP_SIZE + x;
      if (dist2(i, centre) > R * R) continue;
      const touche = (tileFlags[i] & TileFlag.Owned) !== 0 && ravagee(jeu, i);
      if (touche) tileFlags[i] |= TileFlag.Raided;
      else tileFlags[i] &= ~TileFlag.Raided;
      const id = buildingAt[i];
      if (id < 0) continue;
      fixerMult(jeu, id);
      majPoids(jeu, id);
      jeu.batimentsModifies.add(id);
    }
  }
  salirCases(jeu, Math.max(0, cx - R), Math.max(0, cy - R), Math.min(MAP_SIZE - 1, cx + R), Math.min(MAP_SIZE - 1, cy + R));
}

function ravager(jeu: Jeu, tile: number): void {
  const part = Math.min(0.9, jeu.bal.raidMalus * Math.max(0, 1 + sommeEffets(jeu, 'raidDamage')));
  jeu.armee.raids.malus.push({ tile, fin: jeu.etat.gameTime + jeu.bal.raidDurationSec, part });
  rafraichir(jeu, tile);
}

export const RAIDS: SourceEvenements = {
  horloge: 'reel',
  prochain(jeu) {
    const r = jeu.armee.raids;
    if (r.prochain < 0) programmer(jeu);
    // Une bataille en cours suspend tout : ni délai, ni nouveau raid.
    if (r.actif) return r.actif.engages ? Infinity : r.actif.limite;
    return r.prochain;
  },
  traiter(jeu) {
    const r = jeu.armee.raids;
    if (r.actif) {
      if (r.actif.engages) return;
      reglerSeul(jeu, r.actif);
    } else declencher(jeu);
  },
};

export const ACCALMIES: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => jeu.armee.raids.malus.reduce((d, m) => Math.min(d, m.fin), Infinity),
  traiter(jeu) {
    const t = jeu.etat.gameTime + 1e-9;
    const finis = jeu.armee.raids.malus.filter((m) => m.fin <= t);
    jeu.armee.raids.malus = jeu.armee.raids.malus.filter((m) => m.fin > t);
    for (const m of finis) rafraichir(jeu, m.tile);
  },
};

function repondre(jeu: Jeu, choix: 'garnison' | 'bataille'): Result<{ setup?: BattleSetup }> {
  const r = jeu.armee.raids.actif;
  if (!r) return non('invalide');
  if (choix === 'garnison') {
    reglerSeul(jeu, r);
    return { ok: true };
  }
  const { armees, sources } = defenseursRaid(jeu, r);
  if (armees.length === 0) return non('troupes');
  r.engages = sources;
  return { ok: true, setup: preparerRaid(jeu, r, armees) };
}

export function methodesRaids(jeu: Jeu, tenter: <T extends { ok: boolean }>(a: () => T) => T): Pick<GameSim, 'pendingRaid' | 'answerRaid'> {
  return {
    pendingRaid: () => (jeu.armee.raids.actif ? infoRaid(jeu, jeu.armee.raids.actif) : null),
    answerRaid: (choix) => tenter(() => repondre(jeu, choix)),
  };
}
