/**
 * Missions : une garnison entière part, agit, rentre.
 *
 * Interprétations retenues :
 *  - la route d'un camp relié (`marchBonus` de son niveau) accélère tout le trajet à pied ;
 *  - une garnison par navire : ses places doivent tenir à bord ('transport') ;
 *  - `prepareAssault` réunit toutes les garnisons sur place ; il suffit que l'une soit venue
 *    attaquer pour que ce soit un assaut, sinon c'est un pillage ;
 *  - l'or d'un pillage voyage avec la troupe (plafonné par le portage des survivants) ;
 *    celui d'un lieu soumis est versé tout de suite ;
 *  - espionnage : chance = E / (E + 2 + 2 × tier + éclaireurs ennemis), E = éclaireurs × `espion`
 *    × effets, bornée par `spy.minOdds` et `spy.maxOdds` ;
 *  - si la cible n'existe plus à l'arrivée (lieu déjà soumis, raid réglé, camp démoli), la troupe rentre ;
 *  - renfort : ce qui ne tient pas dans le camp ou sur le rempart rentre. Sur un rempart, seuls
 *    lanciers, archers et épéistes restent.
 */
import { MAP_SIZE, SiteState, UNIT_IDS, WALL_UNITS } from '../contracts';
import type {
  BattleArmy, BattleEstimate, BattleResult, BattleSetup, FailReason, GameSim, Mission, MissionKind, MissionQuote, MissionTarget, Report, Result, Troops,
} from '../contracts';
import { estCamp, garnison, garnisonsDe, placesLibres, subirPertes } from './armee';
import { assautLieu, butinPillage, defense, estimer, genreGarde, rapporter, resoudre, tierDe } from './combats';
import { sommeEffets } from './effets';
import { gagner } from './etat';
import type { Garnison, Jeu, MissionInterne } from './etat';
import { annoncer } from './evenements';
import { SUJET, hasard } from './hasard';
import { blesserHeros, gagnerXp, trouverObjet, valide, xpCombat } from './heros';
import { caseLieu, gardeActif, soumettre } from './lieux';
import { bateaux } from './mer';
import { appliquerRaid, defenseursRaid, preparerRaid } from './raids';
import { placesEnceinte } from './remparts';
import type { SourceEvenements } from './temps';
import { trajet } from './trajets';
import type { Trajet } from './trajets';
import { aucune, compte, limiter, moins, places, plus } from './troupes';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });
const SUR_MUR = WALL_UNITS.map((u) => UNIT_IDS.indexOf(u));
/** Archers d'abord : ce sont eux qui gagnent le plus à être sur le mur. */
const ORDRE_MUR = [UNIT_IDS.indexOf('archer'), UNIT_IDS.indexOf('lancier'), UNIT_IDS.indexOf('epeiste')];

const memeCible = (a: MissionTarget, b: MissionTarget): boolean => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Case visée, ou le motif du refus. */
function viser(jeu: Jeu, genre: MissionKind, cible: MissionTarget, de: number): number | FailReason {
  switch (cible?.kind) {
    case 'site': {
      const s = genre === 'renfort' ? null : gardeActif(jeu, cible.siteId);
      return s ? caseLieu(s) : 'invalide';
    }
    case 'camp':
      if (genre !== 'renfort' || !estCamp(jeu, cible.campId)) return 'invalide';
      return garnisonsDe(jeu, cible.campId).some((g) => placesLibres(jeu, g) > 0) ? jeu.etat.buildings.tile[cible.campId] : 'capacite';
    case 'enceinte': {
      const e = jeu.enceintes.find((x) => x.id === cible.enceinteId);
      if (genre !== 'renfort' || !e) return 'invalide';
      if (placesEnceinte(jeu, e) <= 0) return 'capacite';
      const d = (i: number): number => ((i % MAP_SIZE) - (de % MAP_SIZE)) ** 2 + (((i / MAP_SIZE) | 0) - ((de / MAP_SIZE) | 0)) ** 2;
      return e.tiles.reduce((m, i) => (d(i) < d(m) ? i : m), e.tiles[0]);
    }
    case 'raid':
      return genre === 'renfort' && jeu.armee.raids.actif?.id === cible.raidId ? jeu.armee.raids.actif.tile : 'invalide';
    default:
      return 'invalide';
  }
}

function dureeTrajet(jeu: Jeu, g: Garnison, t: Trajet): number {
  const marche = Math.min(...UNIT_IDS.filter((_, u) => g.troops[u] > 0).map((u) => jeu.data.units[u].marche));
  const lien = jeu.etat.buildings.linked[g.campId];
  const route = lien > 0 ? jeu.bal.roadLevels[lien - 1].marchBonus : 0;
  return (t.terre / (marche * Math.max(0.1, 1 + route + sommeEffets(jeu, 'marchSpeed'))) + t.mer / jeu.bal.seaSpeed) * 60;
}

const avecHeros = (jeu: Jeu, g: Garnison): boolean => jeu.armee.heros.garnisonId === g.id && valide(jeu);

function armeeDe(jeu: Jeu, g: Garnison, heros: boolean): BattleArmy {
  return { garrisonId: g.id, campId: g.campId, name: g.nom, troops: [...g.troops], hero: heros };
}

interface Plan { g: Garnison; t: Trajet; duree: number }

function planifier(jeu: Jeu, genre: MissionKind, ids: number[], cible: MissionTarget): Result<{ plans: Plan[] }> {
  if (!Array.isArray(ids) || ids.length === 0 || new Set(ids).size !== ids.length || !['attaque', 'pillage', 'espionnage', 'renfort'].includes(genre)) return non('invalide');
  const plans: Plan[] = [];
  const navire = bateaux(jeu).includes('guerre') ? 'guerre' : null;
  for (const id of ids) {
    const g = garnison(jeu, id);
    if (!g) return non('invalide');
    if (g.missionId >= 0) return non('occupe-mission');
    if (compte(g.troops) === 0) return non('troupes');
    if (genre === 'espionnage' && !UNIT_IDS.some((u, k) => g.troops[k] > 0 && jeu.data.units[u].espion > 0)) return non('troupes');
    if (cible?.kind === 'enceinte' && !SUR_MUR.some((u) => g.troops[u] > 0)) return non('troupes');
    if (cible?.kind === 'camp' && cible.campId === g.campId) return non('invalide');
    const de = jeu.etat.buildings.tile[g.campId];
    const vers = viser(jeu, genre, cible, de);
    if (typeof vers === 'string') return non(vers);
    const t = trajet(jeu, de, vers, navire);
    if (typeof t === 'string') return non(t);
    if (places(jeu, g.troops) > t.bord) return non('transport');
    plans.push({ g, t, duree: dureeTrajet(jeu, g, t) });
  }
  return { ok: true, plans };
}

const combattante = (g: MissionKind): boolean => g === 'attaque' || g === 'pillage';

export function estimerCible(jeu: Jeu, cible: MissionTarget, armees: BattleArmy[], pillage: boolean): BattleEstimate | null {
  if (cible.kind === 'site') {
    const s = gardeActif(jeu, cible.siteId);
    return s && estimer(jeu, assautLieu(jeu, s, armees, pillage, false));
  }
  const r = jeu.armee.raids.actif;
  return cible.kind === 'raid' && r?.id === cible.raidId ? estimer(jeu, preparerRaid(jeu, r, armees)) : null;
}

function devisMission(jeu: Jeu, genre: MissionKind, ids: number[], cible: MissionTarget): Result<{ quotes: MissionQuote[]; estimate: BattleEstimate | null }> {
  const p = planifier(jeu, genre, ids, cible);
  if (!p.ok) return p;
  const est = (l: Plan[]): BattleEstimate | null => (combattante(genre) ? estimerCible(jeu, cible, l.map(({ g }) => armeeDe(jeu, g, avecHeros(jeu, g))), genre === 'pillage') : null);
  return {
    ok: true,
    quotes: p.plans.map((x) => ({
      travelSec: x.duree, viaSea: x.t.mer > 0, shipCapacity: Number.isFinite(x.t.bord) ? x.t.bord : 0, path: Int32Array.from(x.t.cases), estimate: est([x]),
    })),
    estimate: est(p.plans),
  };
}

function partir(jeu: Jeu, genre: MissionKind, ids: number[], cible: MissionTarget): Result<{ ids: number[] }> {
  const p = planifier(jeu, genre, ids, cible);
  if (!p.ok) return p;
  const t0 = jeu.etat.gameTime;
  const l = p.plans.map(({ g, t, duree }) => {
    const id = jeu.armee.prochaineMission++;
    g.missionId = id;
    jeu.armee.missions.push({
      id, genre, garnisonId: g.id, campId: g.campId, cible: { ...cible }, etat: 'aller', heros: avecHeros(jeu, g),
      trajet: t.cases, parMer: t.mer > 0, duree, debut: t0, fin: t0 + duree, butin: 0,
    });
    return id;
  });
  jeu.sale.armee = true;
  annoncer(jeu, 'missionsChanged', {});
  return { ok: true, ids: l };
}

/** Demi-tour : le retour dure ce que l'aller a déjà pris. */
export function rentrer(jeu: Jeu, m: MissionInterne): void {
  if (m.etat === 'retour') return;
  const t = jeu.etat.gameTime;
  const parcouru = m.etat === 'aller' ? t - m.debut : m.duree;
  m.etat = 'retour';
  m.debut = t;
  m.fin = t + parcouru;
  annoncer(jeu, 'missionsChanged', {});
}

/** La troupe est de retour (ou n'a plus lieu d'exister) : renforts et butin la rejoignent. */
function terminer(jeu: Jeu, m: MissionInterne): void {
  const g = garnison(jeu, m.garnisonId)!;
  jeu.armee.missions = jeu.armee.missions.filter((x) => x !== m);
  g.missionId = -1;
  g.troops = plus(g.troops, g.renforts);
  g.renforts = aucune();
  if (m.butin > 0) gagner(jeu, m.butin);
  jeu.sale.armee = true;
  annoncer(jeu, 'missionsChanged', {});
  annoncer(jeu, 'missionReturned', { missionId: m.id, loot: m.butin });
}

// ── Arrivée ──

function arriver(jeu: Jeu, m: MissionInterne): void {
  const g = garnison(jeu, m.garnisonId)!;
  const c = m.cible;
  if (c.kind === 'camp') renforcerCamp(jeu, m, g, c.campId);
  else if (c.kind === 'enceinte') garnirEnceinte(jeu, m, g, c.enceinteId);
  else if (c.kind === 'raid') {
    if (jeu.armee.raids.actif?.id !== c.raidId) return rentrer(jeu, m);
    m.etat = 'sur-place';
    jeu.armee.missionsReussies.renfort++;
    annoncer(jeu, 'missionArrived', { missionId: m.id, target: { ...c } });
  } else if (!gardeActif(jeu, c.siteId)) return rentrer(jeu, m);
  else if (m.genre === 'espionnage') espionner(jeu, m, g, c.siteId);
  else {
    m.etat = 'sur-place';
    annoncer(jeu, 'missionArrived', { missionId: m.id, target: { ...c } });
  }
  annoncer(jeu, 'missionsChanged', {});
}

function renforcerCamp(jeu: Jeu, m: MissionInterne, g: Garnison, campId: number): void {
  let premiere = -1;
  for (const h of garnisonsDe(jeu, campId)) {
    if (h.missionId >= 0) continue;
    const t = limiter(jeu, g.troops, placesLibres(jeu, h));
    if (compte(t) === 0) continue;
    g.troops = moins(g.troops, t);
    h.troops = plus(h.troops, t);
    if (premiere < 0) premiere = h.id;
  }
  jeu.sale.armee = true;
  if (premiere >= 0) {
    jeu.armee.missionsReussies.renfort++;
    if (m.heros) {
      m.heros = false;
      jeu.armee.heros.garnisonId = premiere;
      annoncer(jeu, 'heroChanged', {});
    }
  }
  if (compte(g.troops) === 0) terminer(jeu, m);
  else rentrer(jeu, m);
}

function garnirEnceinte(jeu: Jeu, m: MissionInterne, g: Garnison, id: number): void {
  const e = jeu.enceintes.find((x) => x.id === id);
  const t = e ? limiter(jeu, g.troops, placesEnceinte(jeu, e), ORDRE_MUR) : aucune();
  if (e && compte(t) > 0) {
    g.troops = moins(g.troops, t);
    const p = jeu.armee.postes.find((x) => x.garnisonId === g.id && jeu.enceinteDe.get(x.tile) === id);
    if (p) p.troops = plus(p.troops, t);
    else jeu.armee.postes.push({ garnisonId: g.id, tile: e.tiles[0], troops: t });
    jeu.armee.missionsReussies.renfort++;
    jeu.sale.armee = true;
    annoncer(jeu, 'enceintesChanged', {});
  }
  if (compte(g.troops) === 0) terminer(jeu, m);
  else rentrer(jeu, m);
}

function espionner(jeu: Jeu, m: MissionInterne, g: Garnison, siteId: number): void {
  const s = jeu.monde.sites[siteId];
  const d = defense(jeu, s);
  const force = (t: Troops): number => t.reduce((a, n, u) => a + n * jeu.data.units[UNIT_IDS[u]].espion, 0);
  const nous = force(g.troops) * Math.max(0, 1 + sommeEffets(jeu, 'spyPower'));
  const chance = Math.min(jeu.bal.spy.maxOdds, Math.max(jeu.bal.spy.minOdds, nous / (nous + 2 + 2 * tierDe(jeu, s) + force(d.troops))));
  const reussi = jeu.etat.cheat.autoWin || hasard(jeu, SUJET.espion, m.id) < chance;
  const sent = [...g.troops];
  let morts = aucune();
  let blesses = aucune();
  if (reussi) {
    jeu.armee.renseignements[siteId] = { siteId, at: jeu.etat.gameTime, troops: d.troops, walls: d.walls, weaponTier: d.weaponTier, loot: d.loot };
    jeu.armee.missionsReussies.espionnage++;
  } else {
    const pertes = g.troops.map((n, u) => (jeu.data.units[UNIT_IDS[u]].espion > 0 ? Math.ceil(n * jeu.bal.spy.lossShare) : 0));
    g.troops = moins(g.troops, pertes);
    ({ morts, blesses } = subirPertes(jeu, g, pertes, false));
  }
  rapporter(jeu, {
    kind: 'espionnage', siteId, tile: caseLieu(s), victory: reussi, garrisons: [g.id], sent, dead: morts, wounded: blesses,
    // Éclaireurs repérés : le rapport ne révèle rien de la défense.
    enemyBefore: reussi ? d.troops : aucune(), ...(reussi ? { enemyWeaponTier: d.weaponTier } : {}), intel: jeu.armee.renseignements[siteId] && reussi ? { ...jeu.armee.renseignements[siteId] } : null,
  });
  rentrer(jeu, m);
}

export const MARCHES: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => jeu.armee.missions.reduce((d, m) => (m.etat === 'sur-place' ? d : Math.min(d, m.fin)), Infinity),
  traiter(jeu) {
    const t = jeu.etat.gameTime + 1e-9;
    for (const m of [...jeu.armee.missions]) {
      if (m.etat === 'sur-place' || m.fin > t) continue;
      if (m.etat === 'retour') terminer(jeu, m);
      else arriver(jeu, m);
    }
  },
};

// ── Assaut ──

function surPlace(jeu: Jeu, cible: MissionTarget): MissionInterne[] {
  return jeu.armee.missions.filter((m) => m.etat === 'sur-place' && memeCible(m.cible, cible));
}

function preparerAssaut(jeu: Jeu, cible: MissionTarget): Result<{ setup: BattleSetup }> {
  if (cible?.kind === 'raid') {
    const r = jeu.armee.raids.actif;
    if (!r || r.id !== cible.raidId) return non('invalide');
    const { armees, sources } = defenseursRaid(jeu, r);
    if (armees.length === 0) return non('troupes');
    r.engages = sources;
    return { ok: true, setup: preparerRaid(jeu, r, armees) };
  }
  if (cible?.kind !== 'site') return non('invalide');
  const s = gardeActif(jeu, cible.siteId);
  if (!s) return non('invalide');
  const l = surPlace(jeu, cible);
  if (l.length === 0) return non('troupes');
  const armees = l.map((m) => armeeDe(jeu, garnison(jeu, m.garnisonId)!, m.heros && valide(jeu)));
  return { ok: true, setup: assautLieu(jeu, s, armees, l.every((m) => m.genre === 'pillage'), l.every((m) => m.parMer)) };
}

export const pertesValides = (pertes: Troops | undefined, t: Troops): Troops => t.map((n, u) => Math.min(n, Math.max(0, Math.round(pertes?.[u] ?? 0))));

/** Applique un assaut contre un lieu : pertes, blessés, butin, soumission, retour. */
function appliquerAssaut(jeu: Jeu, setup: BattleSetup, r: BattleResult): Report {
  const s = jeu.monde.sites[setup.siteId];
  const genre = genreGarde(s)!;
  const tier = tierDe(jeu, s);
  jeu.armee.batailles++;
  // Seules les garnisons encore sur place comptent (l'écran de bataille a pu durer).
  const l = surPlace(jeu, { kind: 'site', siteId: s.id }).filter((m) => setup.player.some((a) => a.garrisonId === m.garnisonId));
  const encore = jeu.etat.siteState[s.id] < SiteState.Acquis;
  const victoire = r.victory && encore && l.length > 0;
  jeu.stats[victoire ? 'bataillesGagnees' : 'bataillesPerdues']++;

  let sent = aucune();
  let dead = aucune();
  let wounded = aucune();
  for (const m of l) {
    const g = garnison(jeu, m.garnisonId)!;
    const pertes = pertesValides(r.playerLosses[setup.player.findIndex((a) => a.garrisonId === g.id)], g.troops);
    sent = plus(sent, g.troops);
    g.troops = moins(g.troops, pertes);
    const bilan = subirPertes(jeu, g, pertes, victoire);
    dead = plus(dead, bilan.morts);
    wounded = plus(wounded, bilan.blesses);
  }
  const enemyLost = pertesValides(r.enemyLosses, setup.enemy.troops);
  const heros = l.find((m) => m.heros);
  const kind = setup.pillage ? 'pillage' : 'attaque';
  const base = xpCombat(jeu, genre, tier, victoire) * (setup.pillage ? 0.5 : 1);
  const heroXp = heros ? gagnerXp(jeu, base) : 0;
  let itemId: string | null = null;
  let loot = 0;
  if (victoire) {
    jeu.armee.missionsReussies[kind]++;
    if (setup.pillage) {
      const portage = (t: Troops): number => t.reduce((a, n, u) => a + n * jeu.data.units[UNIT_IDS[u]].portage, 0);
      const forces = l.map((m) => portage(garnison(jeu, m.garnisonId)!.troops));
      const total = forces.reduce((a, n) => a + n, 0);
      loot = Math.min(total, Math.floor(butinPillage(jeu, s) * (1 + sommeEffets(jeu, 'lootMult'))));
      let reste = loot;
      l.forEach((m, k) => {
        const part = k === l.length - 1 ? reste : Math.floor((loot * forces[k]) / Math.max(1, total));
        m.butin += part;
        reste -= part;
      });
      jeu.armee.pillages[s.id] = jeu.etat.gameTime;
    } else {
      if (heros) itemId = trouverObjet(jeu, genre, tier, s.id);
      loot = soumettre(jeu, s);
    }
  }
  if (encore && (setup.pillage || !victoire)) {
    const plein = defense(jeu, s).troops;
    const deja = jeu.armee.pertesLieux[s.id];
    const reste = deja ? Math.max(0, 1 - (jeu.etat.gameTime - deja.date) / jeu.bal.pillageRegenSec) : 0;
    jeu.armee.pertesLieux[s.id] = {
      troops: enemyLost.map((n, u) => Math.min(n, plein[u]) + (deja ? Math.round(deja.troops[u] * reste) : 0)), date: jeu.etat.gameTime,
    };
  }
  if (heros && r.heroDown) blesserHeros(jeu);
  for (const m of l) rentrer(jeu, m);
  return rapporter(jeu, {
    kind, siteId: s.id, tile: caseLieu(s), victory: victoire, garrisons: l.map((m) => m.garnisonId), sent, dead, wounded,
    enemyBefore: [...setup.enemy.troops], enemyLost, enemyWeaponTier: setup.enemyWeaponTier, loot, heroXp, itemId,
  });
}

function assautAuto(jeu: Jeu, cible: MissionTarget): Result<{ report: Report }> {
  const p = preparerAssaut(jeu, cible);
  if (!p.ok) return p;
  const r = resoudre(jeu, p.setup);
  return { ok: true, report: p.setup.siteId < 0 ? appliquerRaid(jeu, p.setup, r) : appliquerAssaut(jeu, p.setup, r) };
}

function versMission(jeu: Jeu, m: MissionInterne): Mission {
  return {
    id: m.id, kind: m.genre, garrisonId: m.garnisonId, fromCamp: m.campId, target: { ...m.cible }, troops: [...garnison(jeu, m.garnisonId)!.troops],
    hero: m.heros, state: m.etat, path: Int32Array.from(m.trajet), viaSea: m.parMer,
    travelSec: m.fin - m.debut, remainingSec: m.etat === 'sur-place' ? 0 : Math.max(0, m.fin - jeu.etat.gameTime), loot: m.butin,
  };
}

export function methodesMissions(jeu: Jeu, tenter: <T extends { ok: boolean }>(a: () => T) => T, agir: <T>(a: () => T) => T): Pick<
  GameSim,
  | 'missions' | 'quoteMission' | 'sendMission' | 'recallMission' | 'pendingAssaults' | 'prepareAssault' | 'applyBattleResult' | 'autoAssault'
  | 'estimateBattle' | 'reports' | 'markReportRead'
> {
  return {
    missions: () => jeu.armee.missions.map((m) => versMission(jeu, m)),
    quoteMission: (kind, ids, target) => devisMission(jeu, kind, ids, target),
    sendMission: (kind, ids, target) => tenter(() => partir(jeu, kind, ids, target)),
    recallMission: (id) => tenter(() => {
      const m = jeu.armee.missions.find((x) => x.id === id);
      if (!m || m.etat === 'retour') return non('invalide');
      rentrer(jeu, m);
      return { ok: true };
    }),
    pendingAssaults() {
      const l: ReturnType<GameSim['pendingAssaults']> = [];
      const vues = new Set<number>();
      for (const m of jeu.armee.missions) {
        if (m.etat !== 'sur-place' || m.cible.kind !== 'site' || vues.has(m.cible.siteId)) continue;
        vues.add(m.cible.siteId);
        const p = preparerAssaut(jeu, m.cible);
        if (!p.ok) continue;
        l.push({ target: { ...m.cible }, kind: p.setup.pillage ? 'pillage' : 'attaque', missionIds: surPlace(jeu, m.cible).map((x) => x.id), estimate: estimer(jeu, p.setup) });
      }
      return l;
    },
    prepareAssault: (target) => preparerAssaut(jeu, target),
    applyBattleResult: (setup, r) => agir(() => (setup.siteId < 0 ? appliquerRaid(jeu, setup, r) : appliquerAssaut(jeu, setup, r))),
    autoAssault: (target) => tenter(() => assautAuto(jeu, target)),
    estimateBattle: (target, armies, pillage) => estimerCible(jeu, target, armies, pillage),
    reports: () => [...jeu.armee.rapports],
    markReportRead(id) {
      const r = jeu.armee.rapports.find((x) => x.id === id);
      if (r) r.read = true;
    },
  };
}
