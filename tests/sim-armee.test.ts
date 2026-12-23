/** Camps, formation, entretien, missions, blessés, héros, espionnage, pillage, soumission, soldats sur les remparts. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag, UNIT_IDS } from '../src/contracts';
import type { BattleResult, BattleSetup, GameSim, SaveData, SimEvents, Site, Troops, UnitId, WorldData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';

const B = DATA.balance;
const base = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
const copier = (): WorldData => ({ ...base, guardOf: base.guardOf.slice(), siteAt: base.siteAt.slice(), sites: base.sites.map((s) => ({ ...s })) });
const depart = base.startY * MAP_SIZE + base.startX;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const caseDe = (s: { x: number; y: number }): number => s.y * MAP_SIZE + s.x;
const distance = (a: number, b = depart): number => Math.hypot((a % MAP_SIZE) - (b % MAP_SIZE), Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));
const compte = (t: Troops): number => t.reduce((a, n) => a + n, 0);
const de = (o: Partial<Record<UnitId, number>>): Troops => UNIT_IDS.map((u) => o[u] ?? 0);
const lieu = (kind: SiteKind, choix: (a: Site, b: Site) => number = (a, b) => distance(caseDe(a)) - distance(caseDe(b))): Site =>
  base.sites.filter((s) => s.kind === kind && !s.island).sort(choix)[0];
const campFacile = lieu(SiteKind.Camp, (a, b) => a.tier - b.tier || distance(caseDe(a)) - distance(caseDe(b)));

interface Options { rayon?: number; tout?: boolean; rang?: number; deps?: Parameters<typeof createGame>[3] }
/** Partie riche où tout abonde (débits simulés par une réservation négative). */
function riche({ rayon = 14, tout = false, rang = 3, deps }: Options = {}): GameSim {
  const s = createGame(copier(), DATA, undefined, deps);
  s.enableCheats();
  s.cheatSet('raidsOff', true);
  s.cheatAddGold(1e12);
  if (tout) s.cheatUnlockAll();
  else noyau(s).etat.rank = rang as 3;
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    if (distance(i) <= rayon && base.terrain[i] !== Terrain.Mer && base.guardOf[i] < 0 && !(s.state.tileFlags[i] & TileFlag.Owned)) l.push(i);
  }
  prendreCases(noyau(s), l);
  noyau(s).reservations.fill(-1e6);
  noyau(s).sale.effets = true;
  finir(noyau(s));
  s.cheatRevealMap();
  return s;
}
function poser(s: GameSim, id: string, min = 0): number {
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) if (s.state.tileFlags[i] & TileFlag.Owned && distance(i) >= min) l.push(i);
  l.sort((a, b) => distance(a) - distance(b));
  for (const i of l) {
    const r = s.build(type(id), i);
    if (r.ok) return r.id;
  }
  throw new Error(`pas de place pour ${id}`);
}
/** Donne des soldats d'office. */
function donner(s: GameSim, garnison: number, t: Partial<Record<UnitId, number>>): void {
  const g = noyau(s).armee.garnisons.find((x) => x.id === garnison)!;
  g.troops = de(t);
  noyau(s).sale.armee = true;
  finir(noyau(s));
}
function suivre<K extends keyof SimEvents>(s: GameSim, ev: K): SimEvents[K][] {
  const l: SimEvents[K][] = [];
  s.on(ev, (p) => l.push(p));
  return l;
}
const site = (s: Site): { kind: 'site'; siteId: number } => ({ kind: 'site', siteId: s.id });
/** Issue imposée d'une bataille. */
const issue = (victory: boolean, part: number, heroDown = false): NonNullable<Options['deps']> => ({
  battle: {
    autoResolve: (b: BattleSetup): BattleResult => ({
      victory, playerLosses: b.player.map((a) => a.troops.map((n) => Math.round(n * part))), enemyLosses: victory ? [...b.enemy.troops] : b.enemy.troops.map((n) => Math.floor(n / 2)),
      heroDown, durationSec: 60, retreated: false,
    }),
    estimate: () => ({ winChance: victory ? 0.9 : 0.1, lossRatio: part, precise: true }),
  },
});
/** Envoie la garnison et attend son arrivée. */
function envoyer(s: GameSim, genre: 'attaque' | 'pillage' | 'espionnage' | 'renfort', ids: number[], cible: Parameters<GameSim['sendMission']>[2]): number[] {
  const r = s.sendMission(genre, ids, cible);
  if (!r.ok) throw new Error(r.reason);
  s.advance(Math.max(...s.missions().map((m) => m.remainingSec)), 0);
  return r.ids;
}

describe('camps et garnisons', () => {
  it('le château loge une garnison, puis trois ; un camp aussi', () => {
    const s = riche({ tout: true });
    const chateau = s.state.buildingAt[depart];
    expect(s.camps()).toEqual([expect.objectContaining({ id: chateau, isCastle: true, level: 1, garrisons: [1], protectRadius: B.castleLevels[0].protectRadius })]);
    expect(s.garrisons()[0]).toMatchObject({ id: 1, campId: chateau, name: '1re garnison', hero: true, missionId: -1 });
    expect(s.garrisons()[0].capacity).toBe(Math.floor(B.castleLevels[0].capacity * (1 + s.effectSum('campCapacity')) + 1e-9));
    const score = s.state.authorityScore;
    s.upgrade(chateau);
    expect(s.garrisons()).toHaveLength(B.castleLevels[1].garrisons);
    expect(s.state.authorityScore - score).toBeCloseTo((B.castleLevels[1].authority - B.castleLevels[0].authority) * (1 + s.effectSum('authorityPower')));
    s.upgrade(chateau);
    expect(s.garrisons()).toHaveLength(B.castleLevels[2].garrisons);
    const camp = poser(s, 'camp', 6);
    expect(s.camps().map((c) => c.name)).toEqual(['Château', 'Camp 1']);
    expect(s.garrisons()).toHaveLength(4);
    expect(s.kingdomSize().camps.used).toBe(1);
    expect(s.renameGarrison(4, '  Les Renards ')).toEqual({ ok: true });
    expect(s.garrisons()[3]).toMatchObject({ name: 'Les Renards', campId: camp });
    expect(s.renameGarrison(4, ' ')).toEqual({ ok: false, reason: 'invalide' });
    // Un camp occupé ne se démolit pas.
    donner(s, 4, { lancier: 3 });
    expect(s.demolish(camp)).toEqual({ ok: false, reason: 'occupe' });
    expect(s.dismiss(4, de({ lancier: 3 }))).toEqual({ ok: true });
    expect(s.demolish(camp)).toMatchObject({ ok: true });
    expect(s.garrisons()).toHaveLength(3);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('déplace des soldats entre garnisons du même camp', () => {
    const s = riche({ tout: true });
    const chateau = s.state.buildingAt[depart];
    s.upgrade(chateau);
    s.upgrade(chateau);
    donner(s, 1, { lancier: 50, archer: 10 });
    expect(s.moveTroops(1, 2, de({ lancier: 20 }))).toEqual({ ok: true });
    expect(s.garrisons().slice(0, 2).map((g) => g.troops)).toEqual([de({ lancier: 30, archer: 10 }), de({ lancier: 20 })]);
    expect(s.moveTroops(1, 2, de({ lancier: 31 }))).toEqual({ ok: false, reason: 'troupes' });
    expect(s.moveTroops(1, 1, de({ lancier: 1 }))).toEqual({ ok: false, reason: 'invalide' });
    donner(s, 2, { lancier: s.garrisons()[1].capacity });
    expect(s.moveTroops(1, 2, de({ lancier: 1 }))).toEqual({ ok: false, reason: 'capacite' });
  });
});

describe('formation et entretien', () => {
  it('forme un soldat à la fois, contre de l’or, dans les limites', () => {
    const s = riche();
    const caserne = poser(s, 'caserne');
    expect(s.trainable(caserne)).toEqual(['lancier']);
    const or = s.state.gold;
    const fin = suivre(s, 'trainingDone');
    const cout = s.trainCost('lancier', 10);
    expect(cout).toMatchObject({ gold: 10 * DATA.units.lancier.trainGold, sec: 10 * DATA.units.lancier.trainSec });
    const r = s.train(caserne, 'lancier', 10, 1);
    expect(r).toEqual({ ok: true, id: 1 });
    expect(or - s.state.gold).toBe(cout.gold);
    expect(s.garrisons()[0].used).toBe(10);
    s.advance(3.5 * DATA.units.lancier.trainSec, 0);
    expect(s.garrisons()[0].troops[0]).toBe(3);
    expect(s.trainQueue()[0]).toMatchObject({ done: 3, count: 10, garrisonId: 1 });
    expect(s.trainQueue()[0].nextSec).toBeCloseTo(0.5 * DATA.units.lancier.trainSec);
    expect(s.trainQueue()[0].totalSec).toBeCloseTo(6.5 * DATA.units.lancier.trainSec);
    s.advance(100, 0);
    expect(s.garrisons()[0].troops[0]).toBe(10);
    expect(fin).toEqual([{ orderId: 1, unit: 'lancier', count: 10, garrisonId: 1 }]);
    expect(s.train(caserne, 'archer', 1, 1)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.train(caserne, 'epeiste', 1, 1)).toEqual({ ok: false, reason: 'verrouille' });
    expect(s.train(caserne, 'lancier', B.trainBatchMax + 1, 1)).toEqual({ ok: false, reason: 'limite' });
    expect(s.train(caserne, 'lancier', s.garrisons()[0].capacity, 1)).toEqual({ ok: false, reason: 'capacite' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('file d’attente : autant de lots que le niveau, annulation remboursée', () => {
    const s = riche();
    const caserne = poser(s, 'caserne');
    for (let k = 0; k < 3; k++) s.train(caserne, 'lancier', 10, 1);
    const T = DATA.units.lancier.trainSec;
    s.advance(5 * T, 0);
    expect(s.trainQueue().map((o) => o.done)).toEqual([5, 0, 0]);
    expect(s.trainQueue().map((o) => Math.round(o.totalSec / T))).toEqual([5, 15, 25]);
    s.upgrade(caserne);
    s.advance(5 * T, 0);
    expect(s.trainQueue().map((o) => o.done)).toEqual([5, 0]);
    const or = s.state.gold;
    expect(s.cancelTrain(2)).toEqual({ ok: true, refund: 5 * DATA.units.lancier.trainGold });
    expect(s.state.gold - or).toBe(5 * DATA.units.lancier.trainGold);
    s.demolish(caserne);
    expect(s.trainQueue()).toEqual([]);
    expect(s.garrisons()[0].used).toBe(15);
  });

  it('respecte le plafond de soldats de la Population', () => {
    const s = riche();
    const caserne = poser(s, 'caserne');
    const camp = poser(s, 'camp', 5);
    s.upgrade(camp);
    s.upgrade(camp);
    const max = s.kingdomSize().soldiers.max;
    donner(s, 1, { lancier: 90 });
    donner(s, 2, { lancier: Math.min(max - 95, 290) });
    const reste = max - s.kingdomSize().soldiers.used;
    if (reste < 200) expect(s.train(caserne, 'lancier', reste + 1, 3)).toEqual({ ok: false, reason: 'population' });
    expect(s.kingdomSize().soldiers.used).toBeLessThanOrEqual(max);
  });

  it('1 pas de 1 000 s = 1 000 pas, avec formation, blessés et missions', () => {
    const jouer = (n: number): GameSim => {
      const s = riche({ deps: issue(false, 0.5) });
      const c = poser(s, 'caserne');
      const t = poser(s, 'camp-de-tir');
      donner(s, 1, { lancier: 20 });
      poser(s, 'infirmerie');
      noyau(s).armee.garnisons[0].blesses = de({ lancier: 25 });
      s.train(c, 'lancier', 12, 1);
      s.train(t, 'archer', 9, 1);
      s.sendMission('espionnage', [1], site(campFacile));
      s.sendMission('attaque', [1], site(campFacile));
      for (let k = 0; k < n; k++) s.advance(1000 / n, 0);
      return s;
    };
    const a = jouer(1);
    const b = jouer(1000);
    const c = jouer(4000);
    for (const x of [b, c]) {
      expect(x.garrisons()).toEqual(a.garrisons());
      expect(Math.abs(x.state.gold - a.state.gold) / a.state.gold).toBeLessThan(1e-9);
      expect(x.missions().map((m) => m.state)).toEqual(a.missions().map((m) => m.state));
    }
    expect(compte(a.garrisons()[0].wounded)).toBeLessThan(25);
  });

  it('réserve l’entretien ; la pénurie affaiblit sans faire déserter', () => {
    const s = riche();
    donner(s, 1, { lancier: 60, archer: 40 });
    const pain = 0.6 * DATA.units.lancier.upkeep[0].perMin + 0.4 * DATA.units.archer.upkeep[0].perMin;
    const [bois] = B.weaponTiers[0].upkeep;
    expect(s.armyStatus().upkeep).toEqual([{ res: Res.Pain, perMin: pain }, { res: Res.ArmesBois, perMin: bois.perMin }]);
    expect(s.armyStatus()).toMatchObject({ efficiency: 1, missing: [], total: de({ lancier: 60, archer: 40 }) });
    const j = noyau(s);
    j.reservations[Res.Pain] = 0;
    j.sale.debits = true;
    finir(j);
    expect(s.flows()[Res.Pain]).toMatchObject({ produced: 0, used: pain, ratio: 0 });
    expect(s.armyStatus()).toMatchObject({ efficiency: B.armyMinEfficiency, missing: [Res.Pain] });
    expect(s.shortages().map((x) => x.res)).toEqual([Res.Pain]);
    s.advance(5000, 0);
    expect(compte(s.garrisons()[0].troops)).toBe(100);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('monter de niveau d’armes coûte la différence, lots en cours compris ; descendre est gratuit', () => {
    const s = riche({ tout: true });
    const caserne = poser(s, 'caserne');
    donner(s, 1, { lancier: 50 });
    const lot = s.train(caserne, 'lancier', 10, 1);
    const prix = (k: number, tier: number): number => k * DATA.units.lancier.trainGold * B.weaponTiers[tier - 1].trainCostMult * (1 + s.effectSum('trainCost'));
    const cout = s.weaponTierCost(4);
    expect(Math.abs(cout - (prix(60, 4) - prix(60, 1)))).toBeLessThan(1);
    const or = s.state.gold;
    noyau(s).etat.gold = cout - 1;
    expect(s.setWeaponTier(4)).toEqual({ ok: false, reason: 'or' });
    noyau(s).etat.gold = or;
    expect(s.setWeaponTier(4)).toEqual({ ok: true });
    expect(or - s.state.gold).toBe(cout);
    if (!lot.ok) throw new Error(lot.reason);
    const r = s.cancelTrain(lot.id);
    expect(r.ok && Math.abs(r.refund - prix(10, 4))).toBeLessThan(2);
    const avant = s.state.gold;
    expect(s.weaponTierCost(1)).toBe(0);
    expect(s.setWeaponTier(1)).toEqual({ ok: true });
    expect(s.state.gold).toBe(avant);
  });

  it('change de niveau d’armes : déblocage, bâtiment exigé, unités permises', () => {
    const s = riche();
    expect(s.setWeaponTier(2)).toEqual({ ok: false, reason: 'verrouille' });
    const caserne = poser(s, 'caserne');
    s.cheatUnlockAll();
    expect(s.unlockedUnits()).toEqual(UNIT_IDS);
    expect(s.trainable(caserne)).toEqual(['lancier']);
    donner(s, 1, { lancier: 100 });
    expect(s.setWeaponTier(4)).toEqual({ ok: true });
    expect(s.trainable(caserne)).toEqual(['lancier', 'epeiste']);
    expect(s.trainCost('lancier', 100).gold).toBe(Math.ceil(100 * DATA.units.lancier.trainGold * B.weaponTiers[3].trainCostMult * (1 + s.effectSum('trainCost')) - 1e-9));
    const d = B.weaponTiers[3];
    const f = Math.max(0.1, 1 + s.effectSum('armyUpkeep'));
    const u = s.armyStatus().upkeep;
    for (const x of d.upkeep) expect(u.find((y) => y.res === x.res)!.perMin).toBeCloseTo(x.perMin * f);
    expect(u.find((y) => y.res === Res.Vivres)!.perMin).toBeCloseTo(d.vivresPer100 * f);
    expect(s.setWeaponTier(7)).toEqual({ ok: false, reason: 'verrouille' });
    const forge = poser(s, 'forge-celeste');
    expect(s.setWeaponTier(7)).toEqual({ ok: true });
    s.demolish(forge);
    expect(s.weaponTier().tier).toBe(6);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('missions', () => {
  it('chiffre le trajet : troupe la plus lente, route du camp', () => {
    const s = riche();
    donner(s, 1, { eclaireur: 10 });
    const cible = site(campFacile);
    const d = distance(caseDe(campFacile));
    const q = s.quoteMission('attaque', [1], cible);
    if (!q.ok) throw new Error(q.reason);
    expect(q.quotes[0]).toMatchObject({ viaSea: false, shipCapacity: 0 });
    // Tout droit, ou un peu plus s'il faut contourner la mer.
    const direct = (d / DATA.units.eclaireur.marche) * 60;
    expect(q.quotes[0].travelSec).toBeGreaterThanOrEqual(direct - 1e-6);
    expect(q.quotes[0].travelSec).toBeLessThan(direct * 1.6);
    donner(s, 1, { eclaireur: 10, lancier: 10 });
    const q2 = s.quoteMission('attaque', [1], cible);
    if (!q2.ok) throw new Error(q2.reason);
    expect(q2.quotes[0].travelSec / q.quotes[0].travelSec).toBeCloseTo(DATA.units.eclaireur.marche / DATA.units.lancier.marche);
    s.buildRoad([depart + 1], 1);
    const q3 = s.quoteMission('attaque', [1], cible);
    if (!q3.ok) throw new Error(q3.reason);
    expect(q2.quotes[0].travelSec / q3.quotes[0].travelSec).toBeCloseTo(1 + B.roadLevels[0].marchBonus);
    expect(q3.estimate).toMatchObject({ precise: false });
    expect(s.quoteMission('attaque', [99], cible)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.quoteMission('renfort', [1], cible)).toEqual({ ok: false, reason: 'invalide' });
    donner(s, 1, {});
    expect(s.quoteMission('attaque', [1], cible)).toEqual({ ok: false, reason: 'troupes' });
    donner(s, 1, { lancier: 5 });
    expect(s.quoteMission('espionnage', [1], cible)).toEqual({ ok: false, reason: 'troupes' });
  });

  it('part, se rappelle à mi-chemin, rentre dans le même temps', () => {
    const s = riche();
    donner(s, 1, { lancier: 10 });
    const r = s.sendMission('attaque', [1], site(campFacile));
    if (!r.ok) throw new Error(r.reason);
    expect(s.sendMission('attaque', [1], site(campFacile))).toEqual({ ok: false, reason: 'occupe-mission' });
    expect(s.dismiss(1, de({ lancier: 1 }))).toEqual({ ok: false, reason: 'occupe-mission' });
    s.advance(40, 0);
    expect(s.recallMission(r.ids[0])).toEqual({ ok: true });
    expect(s.missions()[0]).toMatchObject({ state: 'retour' });
    expect(s.missions()[0].remainingSec).toBeCloseTo(40);
    s.advance(39, 0);
    expect(s.missions()).toHaveLength(1);
    s.advance(2, 0);
    expect(s.missions()).toEqual([]);
    expect(s.garrisons()[0]).toMatchObject({ missionId: -1, troops: de({ lancier: 10 }) });
  });

  it('assaut réussi à deux garnisons : pertes, blessés, butin, zone libérée, retour', () => {
    const s = riche({ deps: issue(true, 0.2) });
    const camp = poser(s, 'camp', 6);
    donner(s, 1, { lancier: 50 });
    donner(s, 2, { archer: 50 });
    const arrivees = suivre(s, 'missionArrived');
    const ids = envoyer(s, 'attaque', [1, 2], site(campFacile));
    expect(arrivees).toHaveLength(2);
    expect(s.pendingAssaults()).toEqual([expect.objectContaining({ kind: 'attaque', missionIds: ids, target: site(campFacile) })]);
    const p = s.prepareAssault(site(campFacile));
    if (!p.ok) throw new Error(p.reason);
    expect(p.setup.player.map((a) => a.garrisonId)).toEqual([1, 2]);
    expect(p.setup).toMatchObject({ kind: 'camp', siteId: campFacile.id, pillage: false, landing: false, intel: false, wallLevel: 0, playerWeaponTier: 1, enemyWeaponTier: B.siteWeaponTier[campFacile.tier - 1] });
    const or = s.state.gold;
    const r = s.autoAssault(site(campFacile));
    if (!r.ok) throw new Error(r.reason);
    const w = Math.round(10 * B.woundedShare.victoire);
    expect(r.report).toMatchObject({ kind: 'attaque', victory: true, enemyWeaponTier: B.siteWeaponTier[campFacile.tier - 1], garrisons: [1, 2], dead: de({ lancier: 10 - w, archer: 10 - w }), wounded: de({ lancier: w, archer: w }), loot: B.lootGold.camp * campFacile.tier });
    expect(r.report.heroXp).toBeGreaterThan(0);
    expect(s.state.gold - or).toBeGreaterThanOrEqual(r.report.loot);
    expect(s.state.siteState[campFacile.id]).toBe(SiteState.Acquis);
    expect(s.state.world.guardOf.includes(campFacile.id)).toBe(false);
    expect(s.state.tileFlags[caseDe(campFacile)] & TileFlag.Owned).toBeTruthy();
    expect(s.state.authority[caseDe(campFacile)]).toBe(100);
    expect(s.missions().every((m) => m.state === 'retour')).toBe(true);
    expect(recomputeAll(s)).toEqual([]);
    s.advance(2000, 0);
    expect(s.missions()).toEqual([]);
    // Les blessés ont guéri et retrouvé leur garnison.
    expect(s.garrisons().map((g) => compte(g.troops))).toEqual([40 + w, 40 + w]);
    expect(s.garrisons().map((g) => g.campId)).toEqual([s.state.buildingAt[depart], camp]);
    expect(s.summary()).toMatchObject({ battlesWon: 1, battlesLost: 0 });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('assaut manqué : le lieu tient, ses pertes se comblent, le héros est blessé puis guérit', () => {
    const s = riche({ deps: issue(false, 0.5, true) });
    donner(s, 1, { lancier: 60 });
    envoyer(s, 'attaque', [1], site(campFacile));
    const p = s.prepareAssault(site(campFacile));
    if (!p.ok) throw new Error(p.reason);
    const plein = compte(p.setup.enemy.troops);
    const r = s.autoAssault(site(campFacile));
    expect(r).toMatchObject({ ok: true, report: { victory: false, loot: 0 } });
    expect(s.state.siteState[campFacile.id]).toBe(SiteState.Vu);
    expect(s.hero().woundedSec).toBeCloseTo(B.heroWoundSec);
    expect(s.setHeroGarrison(1)).toEqual({ ok: false, reason: 'heros' });
    expect(noyau(s).armee.pertesLieux[campFacile.id].troops.some((n) => n > 0)).toBe(true);
    s.advance(B.heroWoundSec + 1, 0);
    expect(s.hero().woundedSec).toBe(0);
    s.advance(B.pillageRegenSec, 0);
    envoyer(s, 'attaque', [1], site(campFacile));
    const q = s.prepareAssault(site(campFacile));
    if (!q.ok) throw new Error(q.reason);
    expect(compte(q.setup.enemy.troops)).toBe(plein);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('pillage : butin limité par le portage, rapporté au camp, refait avec le temps', () => {
    const s = riche({ deps: issue(true, 0) });
    donner(s, 1, { lancier: 3 });
    envoyer(s, 'pillage', [1], site(campFacile));
    const petit = s.autoAssault(site(campFacile));
    expect(petit).toMatchObject({ ok: true, report: { kind: 'pillage', loot: 3 * DATA.units.lancier.portage } });
    expect(s.state.siteState[campFacile.id]).toBe(SiteState.Vu);
    const retours = suivre(s, 'missionReturned');
    s.advance(2000, 0);
    expect(retours[0].loot).toBe(3 * DATA.units.lancier.portage);
    donner(s, 1, { lancier: 90 });
    const plein = Math.floor(B.lootGold.camp * campFacile.tier * B.pillageShare);
    envoyer(s, 'pillage', [1], site(campFacile));
    expect(s.autoAssault(site(campFacile))).toMatchObject({ ok: true, report: { loot: plein } });
    envoyer(s, 'pillage', [1].filter(() => (s.advance(B.pillageRegenSec / 3, 0), true)), site(campFacile));
    const encore = s.autoAssault(site(campFacile));
    if (!encore.ok) throw new Error(encore.reason);
    expect(encore.report.loot).toBeLessThan(plein);
    expect(encore.report.loot).toBeGreaterThan(0);
  });

  it('espionne : renseignement précis, ou éclaireurs repérés', () => {
    const s = riche();
    donner(s, 1, { eclaireur: 90 });
    let vus = 0;
    for (let k = 0; k < 6; k++) {
      envoyer(s, 'espionnage', [1], site(campFacile));
      const [r] = s.reports();
      expect(r.kind).toBe('espionnage');
      expect(r.enemyWeaponTier).toBe(r.victory ? B.siteWeaponTier[campFacile.tier - 1] : undefined);
      if (r.victory) {
        vus++;
        expect(r.intel).toMatchObject({ siteId: campFacile.id, loot: B.lootGold.camp * campFacile.tier, weaponTier: B.siteWeaponTier[campFacile.tier - 1] });
      } else expect(compte(r.dead) + compte(r.wounded)).toBeGreaterThan(0);
      s.advance(3000, 0);
    }
    expect(vus).toBeGreaterThan(3);
    expect(s.siteIntel(campFacile.id)).not.toBeNull();
    expect(s.quoteMission('attaque', [1], site(campFacile))).toMatchObject({ ok: true, estimate: { precise: true } });
    envoyer(s, 'attaque', [1], site(campFacile));
    expect(s.prepareAssault(site(campFacile))).toMatchObject({ ok: true, setup: { intel: true } });
    s.markReportRead(s.reports()[0].id);
    expect(s.reports()[0].read).toBe(true);
  });

  it('renforce un autre camp : fusion, le surplus rentre, le héros suit', () => {
    const s = riche();
    const camp = poser(s, 'camp', 6);
    donner(s, 1, { lancier: 80 });
    donner(s, 2, { lancier: 50 });
    const libre = s.garrisons()[1].capacity - 50;
    envoyer(s, 'renfort', [1], { kind: 'camp', campId: camp });
    expect(s.garrisons()[1].troops[0]).toBe(50 + libre);
    expect(s.hero().garrisonId).toBe(2);
    expect(s.missions()[0]).toMatchObject({ state: 'retour', troops: de({ lancier: 80 - libre }) });
    s.advance(500, 0);
    expect(s.garrisons()[0].troops[0]).toBe(80 - libre);
    expect(s.quoteMission('renfort', [1], { kind: 'camp', campId: camp })).toEqual({ ok: false, reason: 'capacite' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('poste des soldats sur un rempart, les rappelle, les rapatrie si le mur tombe', () => {
    const s = riche({ rayon: 25 });
    const mur = [0, 1, 2, 3].map((k) => depart + 12 + k * MAP_SIZE);
    expect(s.buildWall(mur, 1)).toMatchObject({ ok: true, built: 4 });
    const [e] = s.enceintes();
    expect(e.linkedCamp).toBe(-1);
    donner(s, 1, { lancier: 30, eclaireur: 5 });
    envoyer(s, 'renfort', [1], { kind: 'enceinte', enceinteId: e.id });
    const places = 4 * DATA.buildings[type('rempart')].garrisonSlots;
    expect(s.enceintes()[0]).toMatchObject({ slots: places, posted: de({ lancier: places }), defenders: de({ lancier: places }), postedFrom: s.state.buildingAt[depart] });
    s.advance(500, 0);
    expect(s.garrisons()[0]).toMatchObject({ troops: de({ lancier: 30 - places, eclaireur: 5 }), used: 35 });
    expect(compte(s.armyStatus().total)).toBe(35);
    s.demolish(s.state.buildingAt[mur[3]]);
    expect(compte(s.enceintes()[0].posted)).toBe(0); // plus assez de places : ils rentrent
    envoyer(s, 'renfort', [1], { kind: 'enceinte', enceinteId: e.id });
    s.advance(500, 0);
    expect(compte(s.enceintes()[0].posted)).toBe(15);
    expect(recomputeAll(s)).toEqual([]);
    expect(s.recallEnceinte(e.id)).toEqual({ ok: true });
    expect(s.garrisons()[0].troops).toEqual(de({ lancier: 30, eclaireur: 5 }));
    expect(s.recallEnceinte(e.id)).toEqual({ ok: false, reason: 'troupes' });
    // Tout près du château, le rempart prend sa garnison d'office.
    s.buildWall([depart + 2, depart + 2 + MAP_SIZE], 1);
    const proche = s.enceintes().find((x) => x.linkedCamp >= 0)!;
    expect(proche.defenders).toEqual(de({ lancier: 2 * DATA.buildings[type('rempart')].garrisonSlots }));
    expect(s.camps()[0].enceintes).toEqual([proche.id]);
  });

  it('traverse la mer avec un navire de guerre, si la garnison tient à bord', () => {
    const s = riche({ rayon: 260, tout: true });
    const ile = base.sites.find((x) => x.kind === SiteKind.Capitale && x.island)!;
    donner(s, 1, { lancier: 20 });
    expect(s.quoteMission('attaque', [1], site(ile))).toEqual({ ok: false, reason: 'transport' });
    const cotes = [...base.terrain.keys()].filter((i) => base.terrain[i] === Terrain.Cote && s.state.tileFlags[i] & TileFlag.Owned).sort((a, b) => distance(a, caseDe(ile)) - distance(b, caseDe(ile)));
    let port = -1;
    for (const i of cotes) {
      const r = s.build(type('port'), i);
      if (r.ok) {
        port = r.id;
        break;
      }
    }
    expect(port).toBeGreaterThan(0);
    poser(s, 'chantier');
    const q = s.quoteMission('attaque', [1], site(ile));
    if (!q.ok) throw new Error(q.reason);
    expect(q.quotes[0].viaSea).toBe(true);
    expect(q.quotes[0].shipCapacity).toBe(Math.floor(DATA.ships.guerre.troops * (1 + s.effectSum('shipTroops')) + 1e-9));
    donner(s, 1, { siege: Math.ceil((q.quotes[0].shipCapacity + 1) / DATA.units.siege.size) });
    expect(s.quoteMission('attaque', [1], site(ile))).toEqual({ ok: false, reason: 'transport' });
    donner(s, 1, { lancier: 20 });
    envoyer(s, 'attaque', [1], site(ile));
    expect(s.prepareAssault(site(ile))).toMatchObject({ ok: true, setup: { landing: true, kind: 'capitale' } });
    expect(s.reachSite(ile.id)).toEqual({ via: 'mer' });
  });
});

describe('BattleSetup', () => {
  it('porte le niveau des murs et les effets de remparts', () => {
    const s = riche({ tout: true });
    donner(s, 1, { lancier: 10 });
    const f = lieu(SiteKind.Fort);
    envoyer(s, 'attaque', [1], site(f));
    const p = s.prepareAssault(site(f));
    if (!p.ok) throw new Error(p.reason);
    expect(p.setup.walls).toBeGreaterThan(0);
    expect([1, 2, 3]).toContain(p.setup.wallLevel);
    expect(p.setup.intel).toBe(false);
    expect(p.setup.playerEffects.reduce((a, e) => (e.kind === 'wallHp' ? a + e.value : a), 0)).toBeCloseTo(s.effectSum('wallHp'));
    expect(s.effectSum('wallHp')).toBeGreaterThan(0);
  });
});

describe('blessés, héros', () => {
  it('au-delà des lits, une part des blessés succombe', () => {
    const s = riche({ tout: true, deps: issue(true, 1) });
    s.upgrade(s.state.buildingAt[depart]);
    donner(s, 1, { lancier: 300 });
    envoyer(s, 'attaque', [1], site(campFacile));
    const r = s.autoAssault(site(campFacile));
    if (!r.ok) throw new Error(r.reason);
    const part = B.woundedShare.victoire + s.effectSum('woundedShare');
    const lits = s.armyStatus().infirmaryBeds;
    expect(lits).toBe(B.castleBeds);
    const touches = Math.round(300 * part);
    expect(Math.abs(compte(r.report.wounded) - (lits + (touches - lits) * (1 - B.noBedDeathShare)))).toBeLessThanOrEqual(2);
    expect(compte(r.report.wounded) + compte(r.report.dead)).toBe(300);
    const avant = s.armyStatus().healPerMin;
    poser(s, 'infirmerie');
    expect(s.armyStatus().infirmaryBeds).toBe(B.castleBeds + B.infirmaryBeds);
    expect(s.armyStatus().healPerMin).toBeGreaterThan(avant);
  });

  it('gagne des niveaux, trouve et porte des objets', () => {
    const s = riche({ deps: issue(true, 0) });
    donner(s, 1, { lancier: 20 });
    const niveaux = suivre(s, 'heroLevelUp');
    const objets = suivre(s, 'heroItemFound');
    for (const c of base.sites.filter((x) => x.kind === SiteKind.Camp && !x.island).slice(0, 25)) {
      envoyer(s, 'attaque', [1], site(c));
      s.autoAssault(site(c));
      s.advance(5000, 0);
    }
    expect(niveaux.length).toBeGreaterThan(2);
    const h = s.hero();
    expect(h.level).toBe(1 + niveaux.length);
    expect(h.xpNext).toBe(Math.round(B.heroXpBase * h.level ** B.heroXpPow));
    expect(h.xp).toBeLessThan(h.xpNext);
    expect(objets.length).toBeGreaterThan(0);
    expect(new Set(h.items).size).toBe(objets.length);
    const o = DATA.heroItems.find((x) => x.id === h.items[0])!;
    expect(s.equipItem(o.id, o.slot)).toEqual({ ok: true });
    expect(s.equipItem('rien', o.slot)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.hero().equipped[o.slot]).toBe(o.id);
    expect(s.hero().effects.length).toBe(B.heroPerLevel.length + o.effects.length);
    const global = o.effects.find((e) => e.kind !== 'unitStat' && e.kind !== 'unlock') as { kind: 'lootMult'; value: number } | undefined;
    if (global) expect(s.effectSum(global.kind)).toBeGreaterThanOrEqual(global.value);
    expect(s.equipItem(null, o.slot)).toEqual({ ok: true });
    expect(s.reports().length).toBeLessThanOrEqual(60);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('soumission contre de l’or', () => {
  it('exige de toucher la zone, puis donne tout ce qu’une victoire donne', () => {
    const s = riche();
    expect(s.reachSite(campFacile.id)).toEqual({ via: null });
    expect(s.bribeSite(campFacile.id)).toEqual({ ok: false, reason: 'non-adjacent' });
    const bord = [...base.terrain.keys()].find((i) => base.guardOf[i] < 0 && base.terrain[i] !== Terrain.Mer && [i - 1, i + 1].some((k) => base.guardOf[k] === campFacile.id))!;
    prendreCases(noyau(s), [bord]);
    finir(noyau(s));
    expect(s.reachSite(campFacile.id)).toEqual({ via: 'terre' });
    const prix = s.bribeCost(campFacile.id);
    expect(prix).toBe(Math.round(B.bribeCost.camp * campFacile.tier ** B.bribeTierPow));
    const or = s.state.gold;
    const gains = suivre(s, 'objectiveDone');
    expect(s.bribeSite(campFacile.id)).toEqual({ ok: true });
    expect(or - s.state.gold).toBe(prix - B.lootGold.camp * campFacile.tier - gains.reduce((a, g) => a + g.rewardGold, 0));
    expect(s.reports()[0]).toMatchObject({ kind: 'soumission', enemyWeaponTier: B.siteWeaponTier[campFacile.tier - 1], siteId: campFacile.id, victory: true });
    expect(s.state.siteState[campFacile.id]).toBe(SiteState.Acquis);
    expect(s.summary().sitesBribed).toBe(1);
    expect(s.bribeSite(campFacile.id)).toEqual({ ok: false, reason: 'invalide' });
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('sauvegarde', () => {
  it('rend l’armée à l’identique et la suite est la même', () => {
    const s = riche({ deps: issue(true, 0.4) });
    const c = poser(s, 'caserne');
    poser(s, 'camp', 6);
    donner(s, 1, { lancier: 50, eclaireur: 5 });
    donner(s, 2, { archer: 40 });
    s.train(c, 'lancier', 20, 1);
    envoyer(s, 'attaque', [1], site(campFacile));
    s.autoAssault(site(campFacile));
    s.sendMission('attaque', [2], site(lieu(SiteKind.Fort)));
    s.advance(33.3, 5);
    const save = JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData;
    const t = createGame(copier(), DATA, save, issue(true, 0.4));
    noyau(t).reservations.set(noyau(s).reservations);
    noyau(t).sale.debits = true;
    finir(noyau(t));
    const vue = (x: GameSim): unknown => [x.garrisons(), x.missions(), x.trainQueue(), x.hero(), x.reports(), x.camps(), x.armyStatus(), x.objectives(), x.summary()];
    expect(vue(t)).toEqual(vue(s));
    expect(recomputeAll(t)).toEqual([]);
    for (const x of [s, t]) x.advance(700, 700);
    expect(vue(t)).toEqual(vue(s));
    expect(t.state.gold).toBe(s.state.gold);
    expect(Buffer.compare(Buffer.from(t.state.world.guardOf.buffer), Buffer.from(s.state.world.guardOf.buffer))).toBe(0);
  });

  it('un monde déjà joué redevient neuf pour la partie suivante', () => {
    const m = copier();
    const s = createGame(m, DATA);
    s.enableCheats();
    s.cheatRevealMap();
    for (const k of [SiteKind.Camp, SiteKind.Fort, SiteKind.Capitale]) for (const x of m.sites.filter((q) => q.kind === k).slice(0, 3)) {
      noyau(s).etat.siteState[x.id] = SiteState.Acquis;
      m.guardOf.forEach((g, i) => g === x.id && (m.guardOf[i] = -1));
    }
    createGame(m, DATA);
    expect(Buffer.compare(Buffer.from(m.guardOf.buffer), Buffer.from(base.guardOf.buffer))).toBe(0);
  });
});
