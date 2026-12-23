/** Raids (temps réel, défense, dégâts locaux) et Ères d'après le couronnement. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag, UNIT_IDS } from '../src/contracts';
import type { BattleResult, BattleSetup, GameSim, SaveData, SimEvents, Troops, UnitId, WorldData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld, spawnEra } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';
import { chanceRaid } from '../src/sim/raids';

const B = DATA.balance;
const base = generateWorld({ seed: 7, villages: 50, camps: 0, capitals: 1 });
const copier = (): WorldData => ({ ...base, guardOf: base.guardOf.slice(), siteAt: base.siteAt.slice(), sites: base.sites.map((s) => ({ ...s })) });
const depart = base.startY * MAP_SIZE + base.startX;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const distance = (a: number, b = depart): number => Math.hypot((a % MAP_SIZE) - (b % MAP_SIZE), Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));
const de = (o: Partial<Record<UnitId, number>>): Troops => UNIT_IDS.map((u) => o[u] ?? 0);
const compte = (t: Troops): number => t.reduce((a, n) => a + n, 0);
type Deps = NonNullable<Parameters<typeof createGame>[3]>;
const issue = (victory: boolean): Deps => ({
  spawnEra,
  battle: {
    autoResolve: (b: BattleSetup): BattleResult => ({ victory, playerLosses: b.player.map((a) => a.troops.map((n) => Math.round(n / 10))), enemyLosses: [...b.enemy.troops], heroDown: false, durationSec: 1, retreated: false }),
    estimate: () => ({ winChance: victory ? 1 : 0, lossRatio: 0.1, precise: true }),
  },
});

function riche(rayon: number, deps: Deps): GameSim {
  const s = createGame(copier(), DATA, undefined, deps);
  s.enableCheats();
  s.cheatAddGold(1e13);
  noyau(s).etat.rank = 1;
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) if (distance(i) <= rayon && base.terrain[i] !== Terrain.Mer && base.guardOf[i] < 0 && !(s.state.tileFlags[i] & TileFlag.Owned)) l.push(i);
  prendreCases(noyau(s), l);
  noyau(s).reservations.fill(-1e6);
  noyau(s).sale.effets = true;
  finir(noyau(s));
  return s;
}
function donner(s: GameSim, t: Partial<Record<UnitId, number>>): void {
  noyau(s).armee.garnisons[0].troops = de(t);
  noyau(s).sale.armee = true;
  finir(noyau(s));
}
function suivre<K extends keyof SimEvents>(s: GameSim, ev: K): SimEvents[K][] {
  const l: SimEvents[K][] = [];
  s.on(ev, (p) => l.push(p));
  return l;
}
/** Avance en temps réel jusqu'au prochain raid. */
function attendre(s: GameSim, max = 20 * 3600): void {
  for (let t = 0; t < max && !s.pendingRaid(); t += 10) s.advance(10, 10);
  expect(s.pendingRaid()).not.toBeNull();
}

describe('raids', () => {
  it('aucun pendant la première heure réelle, même à x100 ; aucun avec raidsOff', () => {
    const s = riche(8, issue(true));
    const venus = suivre(s, 'raidIncoming');
    for (let t = 0; t < B.raidGraceSec; t += 30) s.advance(3000, 30);
    expect(venus).toEqual([]);
    attendre(s);
    expect(s.state.realTime).toBeGreaterThan(B.raidGraceSec);
    expect(venus).toHaveLength(1);
    const r = s.pendingRaid()!;
    expect(s.state.tileFlags[r.tile] & TileFlag.Owned).toBeTruthy();
    expect(r.tier).toBeGreaterThanOrEqual(1);
    const calme = riche(8, issue(true));
    calme.cheatSet('raidsOff', true);
    const aucun = suivre(calme, 'raidIncoming');
    for (let k = 0; k < 40; k++) calme.advance(1000, 1000);
    expect(aucun).toEqual([]);
  });

  it('arrive aux mêmes dates quel que soit le découpage du temps', () => {
    const jouer = (pas: number): string[] => {
      const s = riche(8, issue(true));
      const l: string[] = [];
      s.on('raidIncoming', (r) => l.push(`${r.tile}@${s.state.realTime.toFixed(6)}`));
      s.on('raidResolved', (r) => l.push(`fin ${r.repelled}@${s.state.realTime.toFixed(6)}`));
      for (let t = 0; t < 14_000; t += pas) s.advance(pas, pas);
      return l;
    };
    const a = jouer(14_000);
    expect(a.length).toBeGreaterThan(3);
    expect(jouer(7)).toEqual(a);
  });

  it('sans défenseur : production locale réduite, puis tout redevient normal', () => {
    const s = riche(8, issue(false));
    for (let i = 0; i < TILE_COUNT; i++) if (s.state.tileFlags[i] & TileFlag.Owned && distance(i) > 5) s.build(type('ferme'), i);
    const avant = s.flows();
    const mult = s.state.buildings.localMult.slice();
    const cases = s.state.ownedCount;
    let perdu: SimEvents['raidResolved'] | null = null;
    s.on('raidResolved', (r) => void (r.repelled || (perdu = r)));
    for (let t = 0; t < 40 * 3600 && !perdu; t += 10) s.advance(10, 10);
    expect(perdu).not.toBeNull();
    const { tile } = perdu! as SimEvents['raidResolved'];
    expect(s.state.tileFlags[tile] & TileFlag.Raided).toBeTruthy();
    const b = s.state.buildings;
    let touches = 0;
    for (let id = 0; id < b.count; id++) {
      const la = distance(b.tile[id], tile) <= B.raidRadius;
      expect(b.localMult[id]).toBeCloseTo(mult[id] * (la ? 1 - B.raidMalus : 1), 5);
      if (la) touches++;
    }
    expect(touches).toBeGreaterThan(0);
    expect(s.flows()).not.toEqual(avant);
    expect(s.state.ownedCount).toBe(cases);
    expect(s.reports()[0]).toMatchObject({ kind: 'raid', victory: false });
    expect(recomputeAll(s)).toEqual([]);
    const t = createGame(copier(), DATA, JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData, issue(false));
    expect(t.state.buildings.localMult.slice(0, b.count)).toEqual(b.localMult.slice(0, b.count));
    s.advance(B.raidDurationSec + 1, 0);
    expect(s.state.tileFlags[tile] & TileFlag.Raided).toBeFalsy();
    expect(s.state.buildings.localMult).toEqual(mult);
    expect(s.flows()).toEqual(avant);
    expect(recomputeAll(s)).toEqual([]);
  }, 30_000);

  it('la garnison se bat, seule ou sous nos ordres ; elle a un délai réel pour répondre', () => {
    const s = riche(8, issue(true));
    donner(s, { lancier: 40 });
    attendre(s);
    const r = s.pendingRaid()!;
    expect(r.campIds).toEqual([s.state.buildingAt[depart]]);
    expect(r.garrisonOdds).toBe(1);
    const p = s.answerRaid('bataille');
    if (!p.ok || !p.setup) throw new Error('bataille attendue');
    expect(p.setup).toMatchObject({ kind: 'raid', siteId: -1, rampart: null, walls: 0 });
    expect(p.setup.player[0].troops).toEqual(de({ lancier: 40 }));
    s.advance(500, 500); // l'écran de bataille est ouvert : le raid attend
    expect(s.pendingRaid()).not.toBeNull();
    const rap = s.applyBattleResult(p.setup, { victory: true, playerLosses: [de({ lancier: 5 })], enemyLosses: p.setup.enemy.troops, heroDown: false, durationSec: 60, retreated: false });
    expect(rap).toMatchObject({ enemyWeaponTier: p.setup.enemyWeaponTier, kind: 'raid', victory: true, garrisons: [1] });
    expect(compte(rap.dead) + compte(rap.wounded)).toBe(5);
    expect(s.pendingRaid()).toBeNull();
    attendre(s);
    const fin = suivre(s, 'raidResolved');
    s.advance(B.raidAnswerSec - 15, B.raidAnswerSec - 15);
    expect(fin).toEqual([]);
    s.advance(20, 20);
    expect(fin).toEqual([expect.objectContaining({ repelled: true })]);
    attendre(s);
    expect(s.answerRaid('garnison')).toEqual({ ok: true });
    expect(s.answerRaid('garnison')).toEqual({ ok: false, reason: 'invalide' });
    expect(recomputeAll(s)).toEqual([]);
  }, 30_000);

  it('garnison, tour de guet et rempart les écartent ; un mur garni règle les petits', () => {
    const s = riche(12, issue(false));
    const bord = depart + 12;
    const nu = chanceRaid(noyau(s), bord);
    donner(s, { archer: 60 });
    const garni = chanceRaid(noyau(s), bord);
    expect(garni).toBeLessThan(nu);
    const guet = s.build(type('guet'), depart + 10);
    expect(guet.ok).toBe(true);
    const avecGuet = chanceRaid(noyau(s), bord);
    expect(avecGuet).toBeLessThan(garni);
    const l: number[] = [];
    for (let k = -4; k <= 4; k++) l.push(bord - 3 + k * MAP_SIZE);
    s.buildWall(l, 1);
    const [e] = s.enceintes();
    const r = s.sendMission('renfort', [1], { kind: 'enceinte', enceinteId: e.id });
    expect(r.ok).toBe(true);
    s.advance(300, 0);
    expect(compte(s.enceintes()[0].defenders)).toBeGreaterThanOrEqual(B.wallAutoMinDefenders);
    expect(chanceRaid(noyau(s), bord)).toBeCloseTo(avecGuet * (1 - B.wallRaidReduction[0]));
    // Un raid de petit tier est repoussé d'office, même avec un combat perdu d'avance.
    noyau(s).armee.raids.actif = { id: 999, tile: bord, tier: B.wallAutoTier[0], limite: 1e9, engages: null };
    expect(s.pendingRaid()).toMatchObject({ garrisonOdds: 1, enceinteId: e.id });
    const p = s.answerRaid('bataille');
    if (!p.ok || !p.setup) throw new Error('bataille attendue');
    expect(p.setup.rampart).toMatchObject({ level: 1, segments: l.length });
    expect(compte(p.setup.rampart!.onWall)).toBeGreaterThan(0);
    // Sans rien ni personne, il reste raidUndefendedOdds ; une poignée de soldats ne dessert jamais.
    const seul = riche(12, issue(false));
    seul.advance(1, 1);
    noyau(seul).reservations.fill(0);
    noyau(seul).sale.debits = true;
    finir(noyau(seul));
    noyau(seul).armee.raids.actif = { id: 998, tile: bord, tier: 5, limite: 1e9, engages: null };
    expect(seul.pendingRaid()!.garrisonOdds).toBeCloseTo(B.raidUndefendedOdds);
    seul.build(type('guet'), depart + 10);
    const aide = seul.pendingRaid()!.garrisonOdds;
    expect(aide).toBeGreaterThan(B.raidUndefendedOdds);
    donner(seul, { lancier: 1 });
    expect(seul.pendingRaid()!.garrisonOdds).toBeGreaterThanOrEqual(aide);
    noyau(s).armee.raids.actif!.engages = null;
    s.answerRaid('garnison');
    expect(s.reports()[0]).toMatchObject({ kind: 'raid', victory: true });
    expect(compte(s.reports()[0].dead)).toBe(0);
  });
});

describe('Ères', () => {
  /** Soumet tout de suite un lieu, comme après un assaut. */
  const prendre = (s: GameSim, id: number): void => {
    const g = noyau(s).armee.garnisons[0];
    if (compte(g.troops) === 0) donner(s, { lancier: 100 });
    const r = s.sendMission('attaque', [g.id], { kind: 'site', siteId: id });
    if (!r.ok) throw new Error(r.reason);
    for (let k = 0; k < 400 && s.missions()[0].state === 'aller'; k++) s.advance(60, 0);
    expect(s.autoAssault({ kind: 'site', siteId: id })).toMatchObject({ ok: true, report: { victory: true } });
    for (let k = 0; k < 400 && s.missions().length; k++) s.advance(60, 0);
  };
  const flotte = (s: GameSim): void => {
    const cotes = [...base.terrain.keys()].filter((i) => base.terrain[i] === Terrain.Cote && s.state.tileFlags[i] & TileFlag.Owned);
    for (let k = 0; k < cotes.length; k += 40) s.build(type('port'), cotes[k]);
    for (let i = 0; i < TILE_COUNT; i++) if (s.state.tileFlags[i] & TileFlag.Owned && s.build(type('chantier'), i).ok) break;
  };

  it('arrivent après le couronnement, se terminent, récompensent, se rechargent', () => {
    const s = riche(190, issue(true));
    s.cheatSet('raidsOff', true);
    s.cheatUnlockAll();
    s.cheatRevealMap();
    flotte(s);
    expect(s.startEra()).toEqual({ ok: false, reason: 'verrouille' });
    expect(s.eraStatus()).toMatchObject({ era: 0, canStart: false });
    const couronne = suivre(s, 'coronation');
    prendre(s, base.sites.find((x) => x.kind === SiteKind.Capitale)!.id);
    expect(couronne).toHaveLength(1);
    expect(s.state).toMatchObject({ crowned: true, capitalsSubdued: 1, activeCapitals: 0 });
    s.setEraMode('paix');
    expect(s.eraStatus().canStart).toBe(false);
    s.setEraMode('manuel');
    expect(s.eraStatus()).toMatchObject({ canStart: true, nextCapitals: DATA.eras[0].capitals });

    const debut = suivre(s, 'eraStarted');
    const fin = suivre(s, 'eraCompleted');
    const n = s.state.world.sites.length;
    const r = s.startEra();
    if (!r.ok) throw new Error(r.reason);
    expect(r.era).toBe(1);
    expect(debut[0].siteIds).toEqual(r.siteIds);
    expect(s.state.world.sites.length).toBe(n + r.siteIds.length);
    const w = s.state.world;
    for (const id of r.siteIds) {
      const x = w.sites[id];
      expect(w.siteAt[x.y * MAP_SIZE + x.x]).toBe(id);
      expect(s.state.siteState[id]).toBe(SiteState.Vu);
      for (let dy = -x.guardRadius; dy <= x.guardRadius; dy++) for (let dx = -x.guardRadius; dx <= x.guardRadius; dx++) {
        const i = (x.y + dy) * MAP_SIZE + x.x + dx;
        if (dx * dx + dy * dy <= x.guardRadius ** 2 && base.terrain[i] !== Terrain.Mer) expect(w.guardOf[i]).toBe(id);
      }
    }
    expect(recomputeAll(s)).toEqual([]);

    const save = JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData;
    const t = createGame(copier(), DATA, save, issue(true));
    expect(t.state.world.sites).toEqual(w.sites);
    expect(Buffer.compare(Buffer.from(t.state.world.guardOf.buffer), Buffer.from(w.guardOf.buffer))).toBe(0);
    expect(t.eraStatus()).toEqual(s.eraStatus());
    expect(t.state.activeCapitals).toBe(DATA.eras[0].capitals);

    const effet = DATA.eras[0].reward.effects[0] as { kind: 'authorityPower'; value: number };
    const avant = s.effectSum(effet.kind);
    const capitales = r.siteIds.filter((id) => w.sites[id].kind === SiteKind.Capitale);
    const d = s.prepareAssault({ kind: 'site', siteId: capitales[0] });
    expect(d.ok).toBe(false);
    for (const id of capitales) prendre(s, id);
    expect(s.reports()[0].enemyWeaponTier).toBe(DATA.eras[0].enemyWeaponTier);
    expect(fin).toEqual([{ era: 1, def: DATA.eras[0] }]);
    expect(s.effectSum(effet.kind)).toBeCloseTo(avant + effet.value);
    expect(s.eraStatus()).toMatchObject({ era: 1, remainingInEra: 0, activeCapitals: 0, canStart: true });
    expect(s.state.capitalsSubdued).toBe(1); // celles des Ères se comptent à part
    expect(s.summary()).toMatchObject({ eras: 1, capitals: 1 + capitales.length });
    expect(recomputeAll(s)).toEqual([]);

    // Mode automatique : la suivante vient seule.
    s.setEraMode('auto');
    s.advance(B.eraAutoDelaySec - 1, 0);
    expect(s.state.era).toBe(1);
    s.advance(2, 0);
    expect(s.state.era).toBe(2);
    expect(s.state.activeCapitals).toBeLessThanOrEqual(20);
  }, 60_000);

  it('Souverain du monde : toute la terre conquérable', () => {
    const s = riche(5, issue(true));
    const victoires = suivre(s, 'worldVictory');
    noyau(s).etat.conquerableCount = s.state.ownedCount + 1;
    noyau(s).etat.crowned = true;
    s.buyTiles([depart + 6]);
    expect(victoires).toHaveLength(1);
    expect(s.state.worldVictory).toBe(true);
    expect(s.eraStatus().canStart).toBe(false);
  });
});
