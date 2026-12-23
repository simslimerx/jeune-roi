/** Règles du cœur de la simulation, sur un seul monde partagé (chaque test crée sa partie). */
import { describe, expect, it } from 'vitest';
import { Deposit, MAP_SIZE, RES_COUNT, Res, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameData, GameSim, SimEvents, TileIndex } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { avancer } from '../src/sim/temps';
import type { SourceEvenements } from '../src/sim/temps';

const monde = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
const depart = monde.startY * MAP_SIZE + monde.startX;
const partie = (data: GameData = DATA): GameSim => createGame(monde, data);
const type = (id: string): number => {
  const t = DATA.buildings.findIndex((d) => d.id === id);
  if (t < 0) throw new Error(id);
  return t;
};
const B = DATA.balance;
const COTE = 2 * B.startRadius + 1;
const def = (id: string): GameData['buildings'][number] => DATA.buildings[type(id)];
/** Débits de niveau 1, lus dans les données. */
const produit = (id: string, res: Res): number => def(id).produces.find((f) => f.res === res)!.perMin;
const reserve = (id: string, res: Res): number => def(id).consumes.find((f) => f.res === res)!.perMin;
const but = (id: string): GameData['objectives'][number] => DATA.objectives.find((o) => o.id === id)!;
const recherche = (id: string): number => (DATA.research.find((x) => x.id === id)!.effects[0] as { value: number }).value;
const carre = (cx: number, cy: number, r: number): number[] => {
  const l: number[] = [];
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) l.push(y * MAP_SIZE + x);
  return l;
};
const autourDuDepart = (r: number): number[] => carre(monde.startX, monde.startY, r);
const distance = (i: number): number => Math.hypot((i % MAP_SIZE) - monde.startX, Math.floor(i / MAP_SIZE) - monde.startY);
const voisines = (i: number): number[] => [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE];

/** Partie riche : or donné par la triche, rien d'autre de changé. */
function riche(rayon = 0, or = 1e9): GameSim {
  const s = partie();
  s.enableCheats();
  s.cheatAddGold(or);
  if (rayon > 0) expect(s.buyTiles(autourDuDepart(rayon)).ok).toBe(true);
  return s;
}
/** Pose n exemplaires sur les premières cases possibles. */
function poser(s: GameSim, id: string, n = 1): number[] {
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT && l.length < n; i++) {
    if (!(s.state.tileFlags[i] & TileFlag.Owned)) continue;
    const r = s.build(type(id), i);
    if (r.ok) l.push(r.id);
  }
  expect(l.length, `place pour ${n} ${id}`).toBe(n);
  return l;
}
function suivre<K extends keyof SimEvents>(s: GameSim, ev: K): SimEvents[K][] {
  const l: SimEvents[K][] = [];
  s.on(ev, (p) => l.push(p));
  return l;
}
/** Le lot est-il connexe, dans l'ordre donné ? */
function ordreValide(s: GameSim, cases: ArrayLike<number>): boolean {
  const pris = new Set<number>();
  for (let k = 0; k < cases.length; k++) {
    const i = cases[k];
    if (!voisines(i).some((j) => pris.has(j) || (s.state.tileFlags[j] & TileFlag.Owned) !== 0)) return false;
    pris.add(i);
  }
  return true;
}

describe('départ', () => {
  it('pose le château, donne le carré, lève le brouillard', () => {
    const s = partie();
    const e = s.state;
    expect(e.ownedCount).toBe(COTE ** 2);
    expect(e.gold).toBe(DATA.balance.startGold);
    expect(e.buildings.type[e.buildingAt[depart]]).toBe(type('chateau'));
    expect(e.population).toBe(Math.floor(def('chateau').population * (1 + B.population.varietyPerType)));
    expect(e.tileCap).toBe(B.population.tilesBase + B.population.tilesPerPop * e.population);
    expect(e.authority[depart]).toBe(100);
    expect(e.tileFlags[depart + B.fogRadius] & TileFlag.Revealed).toBeTruthy();
    expect(e.tileFlags[depart + B.startRadius + B.fogRadius + 4] & TileFlag.Revealed).toBeFalsy();
    expect(s.hasUnlock('s:barque')).toBe(true);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('permet tout de suite une case et un bâtiment', () => {
    const s = partie();
    const i = depart + 2;
    expect(s.canBuyTile(i)).toEqual({ ok: true });
    const prix = s.tilePrice(i);
    expect(s.buyTiles([i])).toEqual({ ok: true, bought: 1, cost: prix });
    expect(s.state.gold).toBe(DATA.balance.startGold - prix + but('premiere-case').rewardGold); // et le premier objectif
    expect(s.build(type('ferme'), depart + 1).ok).toBe(true);
    expect(s.flows()[Res.Ble].produced).toBe(produit('ferme', Res.Ble));
  });
});

describe('cases', () => {
  it('ordonne le lot pour que chaque case touche le territoire ou une précédente', () => {
    const s = riche();
    const melange = autourDuDepart(6).reverse();
    const d = s.quoteTiles(melange);
    expect(d.rejected['deja-possede']).toBe(COTE ** 2);
    expect(d.tiles.length + COTE ** 2 + (d.rejected.mer ?? 0) + (d.rejected.garde ?? 0)).toBe(169);
    expect(ordreValide(s, d.tiles)).toBe(true);
    const total = [...d.tiles].reduce((a, i) => a + s.tilePrice(i), 0);
    expect(d.totalCost).toBe(total);
    const avant = s.state.gold;
    const r = s.buyTiles(melange);
    expect(r).toEqual({ ok: true, bought: d.tiles.length, cost: total });
    expect(s.state.gold).toBeGreaterThanOrEqual(avant - total);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('donne la bonne raison de refus', () => {
    const s = riche();
    s.cheatRevealMap();
    const mer = monde.terrain.indexOf(Terrain.Mer);
    const garde = monde.guardOf.findIndex((g) => g >= 0);
    expect(s.canBuyTile(-1)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.canBuyTile(1.5)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.canBuyTile(depart)).toEqual({ ok: false, reason: 'deja-possede' });
    expect(s.canBuyTile(mer)).toEqual({ ok: false, reason: 'mer' });
    expect(s.canBuyTile(garde)).toEqual({ ok: false, reason: 'garde' });
    expect(s.canBuyTile(depart + 5)).toEqual({ ok: false, reason: 'non-adjacent' });
    const d = s.quoteTiles([mer, garde, depart, depart + 5, depart + 5, -3, depart + 2]);
    expect(d.rejected).toEqual({ mer: 1, garde: 1, 'deja-possede': 1, 'non-adjacent': 1, invalide: 1 });
    expect([...d.tiles]).toEqual([depart + 2]);
    expect(s.buyTiles([mer])).toEqual({ ok: false, reason: 'mer' });
    const pauvre = partie();
    expect(pauvre.quoteTiles(autourDuDepart(10)).affordable).toBe(false);
    expect(pauvre.buyTiles(autourDuDepart(10))).toEqual({ ok: false, reason: 'or' });
  });

  it('achète tout ce que l’or permet, du moins cher au plus cher', () => {
    const s = partie();
    const d = s.quoteTiles(autourDuDepart(8), true);
    expect(d.affordable).toBe(true);
    expect(d.totalCost).toBeLessThanOrEqual(s.state.gold);
    expect(d.rejected.or).toBeGreaterThan(0);
    expect(ordreValide(s, d.tiles)).toBe(true);
    // Plus aucune case au contact n'est à la portée de l'or restant.
    const reste = s.state.gold - d.totalCost;
    const lot = new Set(autourDuDepart(8));
    const pris = new Set(d.tiles);
    for (const i of pris) for (const j of voisines(i)) if (lot.has(j) && !pris.has(j) && s.canBuyTile(j).ok) expect(s.tilePrice(j)).toBeGreaterThan(reste);
    // Première case : la moins chère de toutes celles que l'on touche.
    const touchees = [...lot].filter((i) => s.canBuyTile(i).ok);
    expect(s.tilePrice(d.tiles[0])).toBe(Math.min(...touchees.map((i) => s.tilePrice(i))));
    expect(s.buyTiles(autourDuDepart(8), true)).toEqual({ ok: true, bought: d.tiles.length, cost: d.totalCost });
    expect(s.state.gold).toBeGreaterThanOrEqual(0);
  });

  it('a un prix indépendant du nombre de cases possédées', () => {
    const s = riche();
    const i = depart + 14 * MAP_SIZE + 3;
    const prix = s.tilePrice(i);
    s.buyTiles(autourDuDepart(9));
    expect(s.state.ownedCount).toBeGreaterThan(300);
    expect(s.tilePrice(i)).toBe(prix);
  });

  it('renchérit avec la distance, un gisement, un village ; baisse avec l’Autorité', () => {
    const s = partie();
    const plaines = [...monde.terrain.keys()].filter((i) => monde.terrain[i] === Terrain.Plaine && monde.deposit[i] === 0 && monde.siteAt[i] < 0);
    const pres = plaines.find((i) => Math.round(distance(i)) === 20)!;
    const loin = plaines.find((i) => Math.round(distance(i)) === 100)!;
    expect(s.tilePrice(loin)).toBeGreaterThan(s.tilePrice(pres) * 2);
    const v = monde.sites.find((x) => x.kind === SiteKind.Village && monde.terrain[x.y * MAP_SIZE + x.x] === Terrain.Plaine && monde.deposit[x.y * MAP_SIZE + x.x] === 0)!;
    const iv = v.y * MAP_SIZE + v.x;
    const temoin = B.tileBasePrice[Terrain.Plaine] * (1 + (distance(iv) / B.tileDistScale) ** B.tileDistPow);
    expect(Math.abs(s.tilePrice(iv) - B.villageTileMult * temoin * (1 - (B.authorityMaxDiscount * s.state.authority[iv]) / 100))).toBeLessThan(1);
    expect(s.tilePrice(depart + 2)).toBeLessThan(B.tileBasePrice[monde.terrain[depart + 2]]);
  });

  it('exige les débits libres des régions, sans les consommer', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    // Un couloir vers l'est, jusqu'au premier palier de distance.
    const [palier] = B.regionGates;
    const [besoin] = palier.needs;
    const couloir = Array.from({ length: palier.minDist + 1 }, (_, k) => depart + k);
    expect(s.buyTiles(couloir)).toMatchObject({ ok: true });
    const i = depart + palier.minDist + 1;
    expect(s.state.tileFlags[depart + palier.minDist] & TileFlag.Owned).toBeTruthy();
    expect(s.canBuyTile(i)).toEqual({ ok: false, reason: 'debit' });
    const d = s.quoteTiles([i]);
    expect(d.rejected).toEqual({ debit: 1 });
    expect(d.missingFlows).toEqual([besoin]);
    expect(besoin.res).toBe(Res.Planches);
    poser(s, 'bucheron', 4);
    poser(s, 'scierie', 3);
    const libre = s.flows()[Res.Planches].free;
    expect(libre).toBeGreaterThan(besoin.perMin);
    expect(s.canBuyTile(i)).toEqual({ ok: true });
    s.buyTiles([i]);
    expect(s.flows()[Res.Planches].free).toBe(libre);
  });

  it('respecte le plafond de cases et le dit', () => {
    const s = riche(8);
    const d = s.quoteTiles(autourDuDepart(16));
    expect(d.capLeft).toBe(s.state.tileCap - s.state.ownedCount);
    expect(d.tiles.length).toBe(d.capLeft);
    expect(d.rejected.population).toBeGreaterThan(0);
    s.buyTiles(autourDuDepart(16));
    expect(s.state.ownedCount).toBe(s.state.tileCap);
    const bord = [...monde.terrain.keys()].find((i) => s.canBuyTile(i).ok === false && (s.canBuyTile(i) as { reason: string }).reason === 'population')!;
    expect(s.buyTiles([bord])).toEqual({ ok: false, reason: 'population' });
    // Bâtir relève le plafond ; démolir ne retire aucune case mais bloque les ajouts.
    const [f] = poser(s, 'ferme');
    expect(s.canBuyTile(bord).ok).toBe(true);
    s.buyTiles([bord]);
    const possedees = s.state.ownedCount;
    s.demolish(f);
    expect(s.state.ownedCount).toBe(possedees);
    expect(s.state.tileCap).toBeLessThan(possedees);
    expect(s.quoteTiles(autourDuDepart(20)).capLeft).toBe(0);
    expect(s.quoteTiles(autourDuDepart(20)).tiles.length).toBe(0);
  });

  it('lève le brouillard comme un calcul case par case', () => {
    const s = riche(5);
    const r = B.fogRadius + s.effectSum('fogRadius');
    for (const i of autourDuDepart(16)) {
      let vue = false;
      for (const j of autourDuDepart(5)) {
        if (!(s.state.tileFlags[j] & TileFlag.Owned)) continue;
        if (Math.hypot((i % MAP_SIZE) - (j % MAP_SIZE), Math.floor(i / MAP_SIZE) - Math.floor(j / MAP_SIZE)) <= r) vue = true;
      }
      expect((s.state.tileFlags[i] & TileFlag.Revealed) !== 0).toBe(vue);
    }
  });

  it('annonce les cases changées par un rectangle, et les lieux révélés puis acquis', () => {
    const s = riche();
    const v = monde.sites.filter((x) => x.kind === SiteKind.Village).sort((a, b) => distance(a.y * MAP_SIZE + a.x) - distance(b.y * MAP_SIZE + b.x))[0];
    const rects = suivre(s, 'tilesChanged');
    const lieux = suivre(s, 'siteChanged');
    s.buyTiles([depart + 2]);
    expect(rects).toHaveLength(1);
    expect(rects[0].x1).toBe(monde.startX + 2 + B.fogRadius);
    s.buyTiles(autourDuDepart(17));
    expect(s.state.siteState[v.id]).toBe(SiteState.Vu);
    while (s.state.siteState[v.id] !== SiteState.Acquis) {
      poser(s, 'ferme', 3);
      expect(s.buyTiles(autourDuDepart(17)).ok).toBe(true);
    }
    expect(lieux.filter((x) => x.siteId === v.id).map((x) => x.state)).toEqual([SiteState.Vu, SiteState.Acquis]);
    expect(s.state.villageLevel[v.id]).toBe(1);
    expect(s.canBuild(type('ferme'), v.y * MAP_SIZE + v.x)).toEqual({ ok: false, reason: 'occupe' });
  });

  it('donne l’or des trésors et l’effet des légendes', () => {
    // Un monde retouché : un trésor et une légende à côté du château.
    const m = { ...monde, siteAt: monde.siteAt.slice(), sites: [...monde.sites] };
    const mettre = (kind: SiteKind, x: number, legendId: number): number => {
      const id = m.sites.length;
      m.sites.push({ id, kind, x, y: monde.startY, guardRadius: 0, tier: 2, island: false, realm: -1, legendId });
      m.siteAt[monde.startY * MAP_SIZE + x] = id;
      return id;
    };
    mettre(SiteKind.Tresor, monde.startX + 2, -1);
    const l = mettre(SiteKind.Legende, monde.startX - 2, 0);
    const s = createGame(m, DATA);
    const tresors = suivre(s, 'treasureFound');
    const legendes = suivre(s, 'legendFound');
    s.buyTiles([depart + 2, depart - 2]);
    expect(tresors[0].gold).toBe(B.treasureGold * 2);
    expect(s.state.gold).toBeGreaterThan(B.treasureGold * 2);
    expect(legendes).toEqual([{ siteId: l, legendId: 0 }]);
    const [effet] = DATA.legendEffects[0] as { kind: 'villageGrowth'; value: number }[];
    expect(s.effectSum(effet.kind)).toBeCloseTo(effet.value);
    const s2 = createGame(m, DATA, JSON.parse(JSON.stringify(s.serialize('a', 'a'))));
    expect(s2.effectSum(effet.kind)).toBeCloseTo(effet.value);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('Autorité', () => {
  it('monte à la pose, à l’amélioration, et revient exactement après démolition', () => {
    const s = riche(12);
    const avant = s.state.authority.slice();
    const score = s.state.authorityScore;
    const i = depart + 10;
    const prix = s.tilePrice(depart + 14);
    const t = s.build(type('tour'), i);
    if (!t.ok) throw new Error(t.reason);
    expect(s.state.authorityScore).toBe(score + def('tour').authorityScore);
    expect(s.state.authority[depart + 14]).toBeGreaterThan(avant[depart + 14]);
    expect(s.tilePrice(depart + 14)).toBeLessThan(prix);
    s.upgrade(t.id);
    expect(s.state.authorityScore).toBe(score + 2 * def('tour').authorityScore);
    expect(recomputeAll(s)).toEqual([]);
    s.demolish(t.id);
    expect(s.state.authority).toEqual(avant);
    expect(s.state.authorityScore).toBe(score);
  });

  it('suit la recherche de rayon', () => {
    const s = riche(12);
    const i = depart + 13;
    expect(s.state.authority[i]).toBe(0);
    s.buyResearch('aut.bannieres');
    expect(s.state.authority[i]).toBeGreaterThan(0);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('bâtiments', () => {
  it('refuse avec la bonne raison', () => {
    const s = riche(14);
    const libre = (t: Terrain): TileIndex => autourDuDepart(14).find((i) => monde.terrain[i] === t && s.state.tileFlags[i] & TileFlag.Owned && s.state.buildingAt[i] < 0 && monde.siteAt[i] < 0)!;
    expect(s.canBuild(999, depart)).toEqual({ ok: false, reason: 'invalide' });
    expect(s.canBuild(type('eglise'), libre(Terrain.Plaine))).toEqual({ ok: false, reason: 'verrouille' });
    expect(s.canBuild(type('ferme'), depart + 40)).toEqual({ ok: false, reason: 'non-possede' });
    expect(s.canBuild(type('ferme'), depart)).toEqual({ ok: false, reason: 'occupe' });
    expect(s.canBuild(type('ferme'), libre(Terrain.Prairie))).toEqual({ ok: false, reason: 'terrain' });
    s.cheatUnlockAll();
    expect(s.canBuild(type('chateau'), libre(Terrain.Plaine))).toEqual({ ok: false, reason: 'limite' });
    const sec = autourDuDepart(6).find((i) => s.canBuild(type('ferme'), i).ok)!;
    expect(s.canBuild(type('pecherie'), sec)).toEqual({ ok: false, reason: 'eau' });
    expect(s.canBuild(type('port'), sec)).toEqual({ ok: false, reason: 'navigable' });
    expect(s.canBuild(type('mine-gemmes'), sec)).toEqual({ ok: false, reason: 'gisement' });
    expect(s.demolish(s.state.buildingAt[depart])).toEqual({ ok: false, reason: 'invalide' });
    expect(partie().canBuild(type('scierie'), depart + 1).ok).toBe(true);
    const pauvre = partie();
    pauvre.buyTiles(autourDuDepart(6), true);
    expect(pauvre.canBuild(type('scierie'), depart + 1)).toEqual({ ok: false, reason: 'or' });
  });

  it('renchérit un peu à chaque exemplaire, et rembourse une part de l’or payé', () => {
    const s = riche(6);
    const c0 = s.buildCost(type('ferme'));
    const [a] = poser(s, 'ferme');
    expect(s.buildCost(type('ferme'))).toBe(Math.round(c0 * (1 + def('ferme').countCostStep)));
    const u = s.upgradeCost(a);
    expect(u).toBe(Math.round(def('ferme').cost * def('ferme').levelCostMult));
    s.upgrade(a);
    expect(s.demolish(a)).toEqual({ ok: true, refund: Math.floor((c0 + u) * B.demolishRefund) });
    expect(s.buildCost(type('ferme'))).toBe(c0);
    expect(s.demolish(a)).toEqual({ ok: false, reason: 'invalide' });
  });

  it('plafonne les niveaux, que la recherche relève (sauf niveaux fixes)', () => {
    const s = riche(6);
    const [a] = poser(s, 'ferme');
    const base = def('ferme').maxLevel;
    for (let n = 1; n < base; n++) expect(s.upgrade(a).ok).toBe(true);
    expect(s.upgrade(a)).toEqual({ ok: false, reason: 'niveau-max' });
    expect(s.upgradeCost(a)).toBe(Infinity);
    s.cheatUnlockAll();
    expect(s.maxLevel(type('ferme'))).toBe(base + s.effectSum('buildingMaxLevel'));
    expect(s.maxLevel(type('ferme'))).toBeGreaterThan(base);
    expect(s.maxLevel(type('chateau'))).toBe(def('chateau').maxLevel);
    expect(s.upgrade(a).ok).toBe(true);
  });

  it('suit les niveaux propres aux remparts (levelDefs)', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    const m = partie();
    expect(m.maxLevel(type('rempart'))).toBe(1);
    const [r] = poser(s, 'rempart');
    expect(s.flows()[Res.Planches].used).toBeCloseTo(def('rempart').levelDefs![0].consumes[0].perMin * (1 + s.effectSum('upkeepMult', 'rempart')));
    expect(s.upgradeCost(r)).toBe(Math.round(def('rempart').levelDefs![1].cost * (1 + s.effectSum('costMult', 'ameliorations'))));
    s.upgrade(r);
    expect(s.flows()[Res.Planches].used).toBe(0);
    expect(s.flows()[Res.Pierre].used).toBeGreaterThan(0);
    s.upgrade(r);
    expect(s.flows()[Res.Briques].used).toBeGreaterThan(0);
    expect(s.upgrade(r)).toEqual({ ok: false, reason: 'niveau-max' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('compte le voisinage, plafonné, et prévient les voisins', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    const t = type('etal');
    const place = autourDuDepart(3).find((i) => s.canBuild(t, i).ok && carre(i % MAP_SIZE, Math.floor(i / MAP_SIZE), 1).filter((j) => s.canBuild(type('ferme'), j).ok).length >= def('etal').adjacency!.max + 3)!;
    const e = s.build(t, place);
    if (!e.ok) throw new Error(e.reason);
    const b = s.state.buildings;
    expect(b.localMult[e.id]).toBe(1);
    const cote = carre(place % MAP_SIZE, Math.floor(place / MAP_SIZE), 1).filter((j) => s.canBuild(type('ferme'), j).ok);
    const changes = suivre(s, 'buildingsChanged');
    const f = s.build(type('ferme'), cote[0]);
    const { bonus, max } = def('etal').adjacency!;
    const pas = bonus * (1 + s.effectSum('adjacencyMult'));
    expect(b.localMult[e.id]).toBeCloseTo(1 + pas);
    expect(changes[0].ids).toContain(e.id);
    for (const c of cote.slice(1, max + 3)) s.build(type('ferme'), c);
    expect(b.localMult[e.id]).toBeCloseTo(1 + max * pas);
    if (f.ok) s.demolish(f.id);
    expect(b.localMult[e.id]).toBeCloseTo(1 + max * pas);
    expect(s.previewLocalMult(t, place)).toBeCloseTo(1 + max * pas);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('multiplie la production sur un gisement', () => {
    const s = partie();
    const i = monde.deposit.findIndex((d, k) => d === Deposit.Pierre && monde.terrain[k] === Terrain.Colline);
    expect(s.previewLocalMult(type('carriere'), i)).toBe(1 + def('carriere').depositBonus);
  });

  it('change la recette du joaillier', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    const [j] = poser(s, 'joaillier');
    expect(s.flows()[Res.Gemmes].used).toBeGreaterThan(0);
    expect(s.setBuildingMode(j, 1)).toEqual({ ok: true });
    expect(s.flows()[Res.Gemmes].used).toBe(0);
    expect(s.flows()[Res.Diamants].used).toBeGreaterThan(0);
    expect(s.setBuildingMode(j, 2)).toEqual({ ok: false, reason: 'invalide' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('limite les camps à la Population', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    const max = s.kingdomSize().camps.max;
    poser(s, 'camp', max);
    // Chaque camp apporte de la Population : le maximum a pu monter entre-temps.
    for (let k = s.kingdomSize(); k.camps.used < k.camps.max; k = s.kingdomSize()) poser(s, 'camp');
    const i = autourDuDepart(6).find((x) => s.canBuild(type('ferme'), x).ok)!;
    expect(s.canBuild(type('camp'), i)).toEqual({ ok: false, reason: 'population' });
  });
});

describe('débits', () => {
  it('ralentit en proportion, or compris, et nomme la cause', () => {
    const s = riche(6);
    const [f] = poser(s, 'ferme');
    const etals = poser(s, 'etal', 2);
    const ble = s.flows()[Res.Ble];
    const p = produit('ferme', Res.Ble);
    const u = 2 * reserve('etal', Res.Ble);
    expect(p).toBeLessThan(u);
    expect(ble).toEqual({ res: Res.Ble, produced: p, used: u, free: p - u, ratio: p / u });
    expect(s.shortages()).toEqual([{ res: Res.Ble, ratio: p / u, consumers: [type('etal')] }]);
    expect(s.efficiency(etals[0])).toBe(p / u);
    expect(s.efficiency(f)).toBe(1);
    const b = s.state.buildings;
    const attendu = etals.reduce((a, id) => a + def('etal').goldPerMin * b.localMult[id], 0) * (p / u);
    expect(s.goldRate().marches).toBeCloseTo(attendu, 6);
  });

  it('propage en cascade : bois, planches, armes en bois', () => {
    const s = riche(18);
    s.cheatUnlockAll();
    const somme = (kind: 'prodMult' | 'upkeepMult', id: string): number => 1 + [...new Set(['*', id, ...DATA.buildings[type(id)].tags])].reduce((a, t) => a + s.effectSum(kind, t), 0);
    const prod = (id: string): number => somme('prodMult', id);
    const [b1] = poser(s, 'bucheron');
    const [sc] = poser(s, 'scierie');
    const [at] = poser(s, 'atelier-bois');
    const n = s.maxLevel(type('scierie'));
    for (let k = 1; k < n; k++) for (const id of [sc, at]) expect(s.upgrade(id).ok).toBe(true);
    const lm = s.state.buildings.localMult;
    const bois = produit('bucheron', Res.Bois) * lm[b1] * prod('bucheron');
    const r1 = bois / (reserve('scierie', Res.Bois) * n * somme('upkeepMult', 'scierie'));
    expect(s.efficiency(sc)).toBeCloseTo(r1, 6);
    const planches = produit('scierie', Res.Planches) * n * lm[sc] * prod('scierie') * r1;
    const r2 = Math.min(1, planches / (reserve('atelier-bois', Res.Planches) * n * somme('upkeepMult', 'atelier-bois')));
    expect(s.efficiency(at)).toBeCloseTo(r2, 6);
    expect(s.flows()[Res.ArmesBois].produced).toBeCloseTo(produit('atelier-bois', Res.ArmesBois) * n * lm[at] * prod('atelier-bois') * r2, 4);
    s.demolish(b1);
    expect(s.efficiency(at)).toBe(0);
    expect(s.flows()[Res.ArmesBois].produced).toBe(0);
  });

  it('libère les débits à la démolition', () => {
    const s = riche(6);
    poser(s, 'ferme');
    const avant = s.flows();
    const or = s.goldRate();
    const [e] = poser(s, 'etal');
    expect(s.flows()[Res.Ble].used).toBe(reserve('etal', Res.Ble));
    s.demolish(e);
    expect(s.flows()).toEqual(avant);
    expect(s.goldRate()).toEqual(or);
  });

  it('tire de l’or et de l’Autorité du luxe laissé libre', () => {
    const s = riche(6);
    s.cheatUnlockAll();
    const j = noyau(s);
    const avant = s.goldRate();
    // Bijoux libres simulés par une réservation négative.
    j.reservations[Res.Bijoux] = -10;
    j.sale.debits = true;
    const score = s.state.authorityScore;
    s.advance(1, 1);
    const luxe = 1 + s.effectSum('luxury');
    const bonus = (apply: string): number => {
      const f = B.flowBonuses.find((x) => x.res === Res.Bijoux && x.apply === apply)!;
      return Math.min(f.max, 10 * f.perUnit);
    };
    expect(s.goldRate().luxe).toBeCloseTo(bonus('or') * luxe * (1 + s.effectSum('goldMult', 'tout')));
    expect(avant.luxe).toBe(0);
    expect(s.state.authorityScore - score).toBeCloseTo(bonus('autorite') * luxe * (1 + s.effectSum('authorityPower')));
  });
});

describe('effets et recherches', () => {
  it('applique tout de suite, dans l’ordre des prérequis', () => {
    const s = riche(6);
    poser(s, 'ferme');
    expect(s.canBuyResearch('agri.semences')).toEqual({ ok: false, reason: 'verrouille' });
    expect(s.canBuyResearch('rien')).toEqual({ ok: false, reason: 'invalide' });
    const achats = suivre(s, 'researchBought');
    expect(s.buyResearch('agri.jachere')).toEqual({ ok: true });
    expect(s.flows()[Res.Ble].produced).toBeCloseTo(produit('ferme', Res.Ble) * (1 + recherche('agri.jachere')));
    expect(s.canBuyResearch('agri.jachere')).toEqual({ ok: false, reason: 'niveau-max' });
    expect(achats).toEqual([{ id: 'agri.jachere' }]);
    expect(s.hasResearch('agri.jachere')).toBe(true);
    expect(s.researchCount()).toBe(1);
    s.cheatAddGold(-5);
    const pauvre = partie();
    pauvre.buyTiles(autourDuDepart(8), true);
    expect(pauvre.canBuyResearch('agri.jachere')).toEqual({ ok: false, reason: 'or' });
  });

  it('agrandit le brouillard et baisse les prix', () => {
    const s = riche(3);
    const i = depart + 3 + B.fogRadius + 1;
    expect(s.state.tileFlags[i] & TileFlag.Revealed).toBeFalsy();
    s.buyResearch('aut.vigies');
    expect(s.state.tileFlags[i] & TileFlag.Revealed).toBeTruthy();
    const loin = depart + 30 * MAP_SIZE;
    const p = s.tilePrice(loin);
    s.buyResearch('aut.bornes');
    expect(s.tilePrice(loin)).toBeLessThan(p);
    expect(s.effectSum('costMult', 'cases')).toBeCloseTo(recherche('aut.bornes'));
  });
});

describe('Population, rangs, objectifs', () => {
  it('suit les formules du commanditaire', () => {
    const s = riche(6);
    poser(s, 'ferme', 10);
    const k = s.kingdomSize();
    const base = def('chateau').population + 10 * def('ferme').population;
    const P = B.population;
    expect(k.buildingTypes).toBe(2);
    expect(k.population).toBe(Math.floor(base * (1 + 2 * P.varietyPerType)));
    expect(k.varietyBonus).toBe(k.population - base);
    expect(k.tiles).toEqual({ used: s.state.ownedCount, max: P.tilesBase + P.tilesPerPop * k.population });
    expect(k.soldiers.max).toBe(P.soldiersBase + P.soldiersPerPop * k.population);
    expect(k.camps).toEqual({ used: 0, max: P.campsBase + Math.floor(Math.sqrt(k.population) / P.campsSqrtDiv) });
    expect(s.state.population).toBe(k.population);
    expect(s.state.tileCap).toBe(k.tiles.max);
  });

  it('promeut tout seul, avec événement et effets', () => {
    const s = riche(6);
    const rangs = suivre(s, 'rankUp');
    const n = s.nextRank()!;
    expect(n.def.key).toBe('village');
    expect(n.tiles).toBe(s.state.ownedCount);
    poser(s, 'ferme', 4);
    expect(s.state.rank).toBe(0);
    expect(s.isBuildingUnlocked(type('eglise'))).toBe(false);
    poser(s, 'tour');
    expect(rangs).toEqual([{ rank: 1 }]);
    expect(s.state.rank).toBe(1);
    expect(s.isBuildingUnlocked(type('eglise'))).toBe(true);
    const flat = DATA.ranks[1].effects.reduce((a, e) => (e.kind === 'goldFlat' ? a + e.value : a), 0);
    expect(s.effectSum('goldFlat')).toBe(flat);
    expect(s.nextRank()!.def.needVillages).toBe(DATA.ranks[2].needVillages);
  });

  it('borne les villages exigés à 60 % de ceux de la carte', () => {
    const m = { ...monde, sites: monde.sites.filter((x) => x.kind !== SiteKind.Village || x.id < 45).map((x, id) => ({ ...x, id })), siteAt: new Int16Array(TILE_COUNT).fill(-1), guardOf: new Int16Array(TILE_COUNT).fill(-1) };
    const villages = m.sites.filter((x) => x.kind === SiteKind.Village).length;
    const s = createGame(m, { ...DATA, ranks: DATA.ranks.map((r) => (r.rank === 1 ? { ...r, needVillages: 1000 } : r)) });
    expect(s.nextRank()!.def.needVillages).toBe(Math.floor(villages * 0.6));
  });

  it('affiche 3 objectifs possibles et récompense', () => {
    const s = partie();
    const faits = suivre(s, 'objectiveDone');
    expect(s.objectives().map((o) => o.def.id)).toEqual(['premiere-case', 'premiere-ferme', 'premier-etal']);
    expect(s.objectives()[0]).toMatchObject({ progress: COTE ** 2, target: COTE ** 2 + 1 });
    s.buyTiles([depart + 2]);
    expect(faits).toEqual([{ id: 'premiere-case', rewardGold: but('premiere-case').rewardGold }]);
    expect(s.objectives()).toHaveLength(3);
    expect(s.objectives().map((o) => o.def.id)).not.toContain('premiere-case');
  });

  it('saute les objectifs impossibles et borne les autres', () => {
    const objectif = (id: string, goal: GameData['objectives'][number]['goal']): GameData['objectives'][number] => ({ id, goal, rewardGold: 1 });
    const m = { ...monde, sites: monde.sites.filter((x) => x.kind !== SiteKind.Cratere).map((x, id) => ({ ...x, id })), siteAt: new Int16Array(TILE_COUNT).fill(-1), guardOf: new Int16Array(TILE_COUNT).fill(-1) };
    const s = createGame(m, {
      ...DATA,
      objectives: [
        objectif('a', { kind: 'sites', site: 'cratere', count: 1 }),
        objectif('b', { kind: 'sites', site: 'legende', count: 999 }),
        objectif('c', { kind: 'tiles', count: 10_000_000 }),
        objectif('d', { kind: 'population', count: 100 }),
      ],
    });
    const o = s.objectives();
    expect(o.map((x) => x.def.id)).toEqual(['b', 'c', 'd']);
    expect(o[0].target).toBe(monde.sites.filter((x) => x.kind === SiteKind.Legende).length);
    expect(o[1].target).toBe(s.state.conquerableCount);
  });
});

describe('temps', () => {
  const proche = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

  it('donne le même état en 1 pas de 100 s qu’en 100 pas de 1 s', () => {
    const jouer = (pas: number, n: number): GameSim => {
      const s = partie();
      s.build(type('ferme'), depart + 1);
      s.build(type('etal'), depart - 1);
      for (let k = 0; k < n; k++) s.advance(pas, pas / 5);
      return s;
    };
    const a = jouer(100, 1);
    const b = jouer(1, 100);
    const c = jouer(0.1, 1000);
    for (const x of [b, c]) {
      proche(a.state.gold, x.state.gold);
      proche(a.state.gameTime, x.state.gameTime);
      proche(a.state.realTime, x.state.realTime);
      expect(x.objectives()).toEqual(a.objectives());
    }
    expect(a.state.gold).toBeGreaterThan(0);
    proche(a.state.realTime, 20);
  });

  it('découpe le pas aux événements : ordre, dates et changements de débit', () => {
    const jouer = (pas: number, n: number): { s: GameSim; journal: string[] } => {
      const s = partie();
      s.enableCheats();
      s.cheatAddGold(1000);
      const j = noyau(s);
      const journal: string[] = [];
      let village = 12.5;
      let raid = 4;
      const sources: SourceEvenements[] = [
        {
          horloge: 'jeu',
          prochain: () => village,
          traiter: () => {
            journal.push(`village ${j.etat.gameTime.toFixed(6)}`);
            village = village < 60 ? village + 31.7 : Infinity;
            // Une réservation négative vaut production : l'or des chevaux libres change.
            j.reservations[Res.Chevaux] -= 100;
            j.sale.debits = true;
          },
        },
        {
          horloge: 'reel',
          prochain: () => raid,
          traiter: () => {
            journal.push(`raid ${j.etat.realTime.toFixed(6)}`);
            raid += 7;
          },
        },
      ];
      for (let k = 0; k < n; k++) avancer(j, pas, pas / 5, sources);
      return { s, journal };
    };
    const a = jouer(100, 1);
    const b = jouer(1, 100);
    const c = jouer(0.25, 400);
    expect(a.journal).toEqual(['village 12.500000', 'raid 4.000000', 'village 44.200000', 'raid 11.000000', 'village 75.900000', 'raid 18.000000']);
    expect(b.journal).toEqual(a.journal);
    expect(c.journal).toEqual(a.journal);
    proche(a.s.state.gold, b.s.state.gold);
    proche(a.s.state.gold, c.s.state.gold);
    const sans = partie();
    sans.advance(100, 20);
    expect(a.s.state.gold - 1000).toBeGreaterThan(sans.state.gold);
  });

  it('valide un objectif « amasser de l’or » au moment exact', () => {
    const jouer = (pas: number, n: number): { or: number; reste: number } => {
      const s = partie({ ...DATA, objectives: [{ id: 'or', goal: { kind: 'gold', amount: 300 }, rewardGold: 77 }] });
      for (let k = 0; k < n; k++) s.advance(pas, pas);
      return { or: s.state.gold, reste: s.objectives().length };
    };
    const a = jouer(100, 1);
    const b = jouer(1, 100);
    expect(a.reste).toBe(0);
    proche(a.or, b.or);
  });

  it('ignore les durées absurdes et n’avance pas en pause', () => {
    const s = partie();
    s.advance(0, 0);
    s.advance(-5, NaN);
    expect(s.state.gameTime).toBe(0);
    s.advance(0, 3);
    expect(s.state).toMatchObject({ gameTime: 0, realTime: 3, gold: DATA.balance.startGold });
  });
});

describe('triche', () => {
  it('ne fait rien sans activation', () => {
    const s = partie();
    s.cheatAddGold(1000);
    s.cheatSet('infiniteGold', true);
    s.cheatUnlockAll();
    s.cheatRevealMap();
    expect(s.state.gold).toBe(DATA.balance.startGold);
    expect(s.state.cheat).toEqual({ enabled: false, infiniteGold: false, autoWin: false, raidsOff: false });
    expect(s.state.rank).toBe(0);
    expect(s.state.tileFlags[0]).toBe(0);
  });

  it('or infini : rien n’est débité ni remboursé', () => {
    const s = partie();
    s.enableCheats();
    s.cheatSet('infiniteGold', true);
    const d = s.quoteTiles(autourDuDepart(10), true);
    expect(d.affordable).toBe(true);
    expect(d.rejected.or).toBeUndefined();
    expect(d.tiles.length).toBeGreaterThan(300);
    const or = s.state.gold;
    const gains = suivre(s, 'objectiveDone');
    s.buyTiles(autourDuDepart(10));
    const [f] = poser(s, 'ferme');
    s.demolish(f);
    s.buyResearch('agri.jachere');
    expect(s.state.gold).toBe(or + gains.reduce((a, g) => a + g.rewardGold, 0));
  });

  it('débloque tout et révèle la carte', () => {
    const s = riche();
    const rangs = suivre(s, 'rankUp');
    s.cheatUnlockAll();
    expect(rangs).toEqual([{ rank: 6 }]);
    expect(DATA.buildings.every((d) => s.isBuildingUnlocked(d.type))).toBe(true);
    expect(s.researchCount()).toBe(DATA.research.length);
    expect(s.hasUnlock('armes:7')).toBe(true);
    expect(s.nextRank()).toBeNull();
    s.cheatRevealMap();
    expect(s.state.tileFlags.every((f) => f & TileFlag.Revealed)).toBe(true);
    expect(monde.sites.every((x) => s.state.siteState[x.id] >= SiteState.Vu)).toBe(true);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('événements', () => {
  it('partent une fois l’état cohérent, et un écouteur peut agir', () => {
    const s = riche(6);
    let vu = -1;
    let fait = false;
    const stop = s.on('buildingsChanged', () => {
      vu = s.flows()[Res.Ble].produced;
      if (!fait) {
        fait = true;
        poser(s, 'etal');
      }
    });
    poser(s, 'ferme');
    expect(vu).toBe(produit('ferme', Res.Ble));
    expect(s.flows()[Res.Ble].used).toBe(reserve('etal', Res.Ble));
    stop();
    vu = -1;
    poser(s, 'ferme');
    expect(vu).toBe(-1);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('aucune dérive', () => {
  it('l’incrémental égale le recalcul complet après 2 000 opérations au hasard', () => {
    let g = 12345;
    const hasard = (n: number): number => {
      g = (Math.imul(g, 1664525) + 1013904223) >>> 0;
      return Math.floor((g / 2 ** 32) * n);
    };
    const s = riche(10, 1e12);
    s.cheatUnlockAll();
    const reussies = { cases: 0, pose: 0, niveau: 0, demolition: 0, mode: 0 };
    for (let k = 0; k < 2000; k++) {
      const b = s.state.buildings;
      const possedee = (): number => {
        for (;;) {
          const i = (monde.startY - 40 + hasard(81)) * MAP_SIZE + monde.startX - 40 + hasard(81);
          if (s.state.tileFlags[i] & TileFlag.Owned) return i;
        }
      };
      const id = hasard(b.count);
      const tirage = hasard(100);
      if (tirage < 20) {
        const i = possedee();
        if (s.buyTiles(carre(i % MAP_SIZE, Math.floor(i / MAP_SIZE), hasard(3)), hasard(2) === 0).ok) reussies.cases++;
      } else if (tirage < 60) {
        if (s.build(hasard(DATA.buildings.length), possedee()).ok) reussies.pose++;
      } else if (tirage < 80) {
        if (s.upgrade(id).ok) reussies.niveau++;
      } else if (tirage < 97) {
        if (s.demolish(id).ok) reussies.demolition++;
      } else if (s.setBuildingMode(id, hasard(2)).ok) reussies.mode++;
      if (k % 250 === 0) expect(recomputeAll(s)).toEqual([]);
    }
    expect(Math.min(...Object.values(reussies).slice(0, 4))).toBeGreaterThan(50);
    expect(recomputeAll(s)).toEqual([]);
    for (let r = 0; r < RES_COUNT; r++) expect(Number.isFinite(s.flows()[r].free)).toBe(true);
    console.log('opérations réussies', reussies);
  }, 60_000);
});
