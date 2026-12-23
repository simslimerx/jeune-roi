/** Routes, connexité, « Relier tout », villages et leur croissance. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameSim, SaveData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';
import { majReseau } from '../src/sim/reseau';

const monde = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
const depart = monde.startY * MAP_SIZE + monde.startX;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const distance = (i: number): number => Math.hypot((i % MAP_SIZE) - monde.startX, Math.floor(i / MAP_SIZE) - monde.startY);
const caseDe = (s: { x: number; y: number }): number => s.y * MAP_SIZE + s.x;
const proches = monde.sites.filter((s) => s.kind === SiteKind.Village).sort((a, b) => distance(caseDe(a)) - distance(caseDe(b)));

/** Partie riche possédant toutes les cases à moins de `rayon` du château. */
function riche(rayon: number, tout = false, data = DATA): GameSim {
  const s = createGame(monde, data);
  s.enableCheats();
  s.cheatAddGold(1e12);
  if (tout) s.cheatUnlockAll();
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    if (distance(i) <= rayon && monde.terrain[i] !== Terrain.Mer && monde.guardOf[i] < 0 && !(s.state.tileFlags[i] & TileFlag.Owned)) l.push(i);
  }
  prendreCases(noyau(s), l);
  finir(noyau(s));
  return s;
}
const meilleur = (n: number, fn: () => void): number =>
  Math.min(...Array.from({ length: n }, () => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  }));
const batir = (s: GameSim, id: string, i: number): number => {
  const r = s.build(type(id), i);
  if (!r.ok) throw new Error(`${id} : ${r.reason}`);
  return r.id;
};

describe('routes', () => {
  it('chiffre, pose et relie ; un bâtiment relié produit plus', () => {
    const s = riche(30);
    const place = [...monde.terrain.keys()].filter((i) => distance(i) > 5 && s.canBuild(type('ferme'), i).ok).sort((x, y) => distance(x) - distance(y))[0];
    const f = batir(s, 'ferme', place);
    const base = s.flows()[Res.Ble].produced;
    const cases = [...s.routeRoad(depart, place, 1)!.tiles];
    const n = cases.length;
    expect(n).toBeGreaterThan(3);
    const d = s.quoteRoad([depart, ...cases, cases[0], place], 1);
    expect([...d.tiles]).toEqual(cases); // ni le château, ni la ferme, ni le doublon
    const prix = cases.reduce((a, i) => a + DATA.balance.roadCost[monde.terrain[i]], 0);
    expect(d).toMatchObject({ totalCost: prix, affordable: true });
    const [premiere, ...suite] = cases;
    expect(s.buildRoad(suite, 1)).toEqual({ ok: true, built: n - 1, cost: prix - DATA.balance.roadCost[monde.terrain[premiere]] });
    expect(s.state.tileFlags[cases[1]] & TileFlag.RoadLinked).toBeFalsy();
    expect(s.state.buildings.linked[f]).toBe(0);
    expect(s.unlinked().buildings).toEqual([f]);
    s.buildRoad([premiere], 1);
    expect(cases.every((i) => s.state.tileFlags[i] & TileFlag.RoadLinked && s.state.roadLevel[i] === 1)).toBe(true);
    expect(s.state.buildings.linked[f]).toBe(1);
    expect(s.flows()[Res.Ble].produced).toBeCloseTo(base * (1 + DATA.balance.roadLevels[0].prodBonus), 5);
    expect(s.goldRate().routes).toBeCloseTo(n * DATA.balance.roadGoldPerMinPerTile);
    expect(s.canBuild(type('ferme'), cases[2])).toEqual({ ok: false, reason: 'occupe' });
    expect(recomputeAll(s)).toEqual([]);
    // Couper au milieu délie tout ce qui suit.
    expect(s.removeRoad([cases[1]])).toEqual({ ok: true });
    expect(s.state.buildings.linked[f]).toBe(0);
    expect(s.flows()[Res.Ble].produced).toBe(base);
    expect(s.removeRoad([cases[1]])).toEqual({ ok: false, reason: 'invalide' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('a trois niveaux ; améliorer coûte la différence', () => {
    const s = riche(12);
    const l = [depart + 1, depart + 2];
    expect(s.maxRoadLevel()).toBe(1);
    expect(s.buildRoad(l, 2)).toEqual({ ok: false, reason: 'verrouille' });
    s.cheatUnlockAll();
    expect(s.maxRoadLevel()).toBe(3);
    const direct = s.quoteRoad(l, 3).totalCost;
    const un = s.quoteRoad(l, 1).totalCost;
    s.buildRoad(l, 1);
    expect(s.quoteRoad(l, 1).tiles.length).toBe(0);
    expect(s.quoteRoad(l, 3).totalCost).toBe(direct - un);
    s.buildRoad(l, 3);
    const f = batir(s, 'scierie', depart + 2 + MAP_SIZE);
    expect(s.state.buildings.linked[f]).toBe(3);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('compte les ponts et refuse la mer, les cases d’autrui et les bâtiments', () => {
    const s = riche(40);
    const riviere = [...monde.terrain.keys()].find((i) => monde.terrain[i] === Terrain.Riviere && s.state.tileFlags[i] & TileFlag.Owned)!;
    expect(s.quoteRoad([riviere], 1)).toMatchObject({ bridges: 1, totalCost: DATA.balance.roadCost[Terrain.Riviere] });
    const f = batir(s, 'ferme', depart + 1);
    expect(s.quoteRoad([s.state.buildings.tile[f], monde.terrain.indexOf(Terrain.Mer), 5, -2], 1).tiles.length).toBe(0);
    expect(s.buildRoad([s.state.buildings.tile[f]], 1)).toEqual({ ok: false, reason: 'occupe' });
    expect(s.buildRoad([depart + 100], 1)).toEqual({ ok: false, reason: 'non-possede' });
  });

  it('trace le chemin le moins cher en réutilisant les routes', () => {
    const s = riche(25);
    const f = batir(s, 'scierie', depart + 6 - 6 * MAP_SIZE);
    const but = s.state.buildings.tile[f];
    const r = s.routeRoad(depart, but, 1)!;
    // Une ferme se dessert par une case voisine : 11 cases entre les deux.
    expect(r.tiles.length).toBe(11);
    for (let k = 1; k < r.tiles.length; k++) expect([1, MAP_SIZE]).toContain(Math.abs(r.tiles[k] - r.tiles[k - 1]));
    s.buildRoad(r.tiles, 1);
    expect(s.state.buildings.linked[f]).toBe(1);
    const encore = s.routeRoad(depart, but, 1)!;
    expect(encore.tiles.length).toBe(0);
    expect(encore.totalCost).toBe(0);
    // Le tracé suivant part du bout de la route existante.
    const g = batir(s, 'scierie', but + 4);
    const suite = s.routeRoad(depart, s.state.buildings.tile[g], 1)!;
    expect(suite.tiles.length).toBeLessThanOrEqual(6);
    s.buildRoad(suite.tiles, 1);
    expect(s.state.buildings.linked[g]).toBe(1);
    expect(s.routeRoad(depart, depart + 300, 1)).toBeNull();
  });

  it('égale un calcul exhaustif du moindre coût', () => {
    const s = riche(30);
    // Terrains variés entre le château et une case de l'est ; Bellman-Ford naïf comme témoin.
    const but = [...monde.terrain.keys()].filter((i) => s.state.tileFlags[i] & TileFlag.Owned && monde.terrain[i] === Terrain.Colline && s.quoteRoad([i], 1).tiles.length).sort((a, b) => distance(b) - distance(a))[0];
    const r = s.routeRoad(depart, but, 1)!;
    const PAS = DATA.balance.roadCost[Terrain.Plaine] / 10;
    const prix = new Map<number, number>();
    for (let i = 0; i < TILE_COUNT; i++) if (s.state.tileFlags[i] & TileFlag.Owned) {
      const q = s.quoteRoad([i], 1);
      if (q.tiles.length) prix.set(i, q.totalCost + PAS); // un petit coût par pas, comme le tracé
    }
    const cout = new Map([[depart, 0]]);
    for (let bouge = true; bouge; ) {
      bouge = false;
      for (const [i, p] of prix) for (const j of [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE]) {
        const c = (cout.get(j) ?? Infinity) + p;
        if (c < (cout.get(i) ?? Infinity) - 1e-9) {
          cout.set(i, c);
          bouge = true;
        }
      }
    }
    expect(r.totalCost + r.tiles.length * PAS).toBeCloseTo(cout.get(but)!, 6);
  }, 20_000);

  it('« Relier tout » relie vraiment tout, au prix annoncé et dans l’ordre', () => {
    const s = riche(30);
    let n = 0;
    for (let i = 0; i < TILE_COUNT && n < 60; i += 37) if (s.state.tileFlags[i] & TileFlag.Owned && s.build(type(n % 2 ? 'ferme' : 'etal'), i).ok) n++;
    s.buildRoad([depart + 5, depart + 6, depart + 7], 1); // un bout de route isolé
    const avant = s.unlinked();
    expect(avant.buildings.length).toBeGreaterThan(20);
    expect(avant.sites.length).toBeGreaterThan(2);
    const p = s.proposeLinks(1);
    expect(p.totalCost).toBe(p.links.reduce((a, l) => a + l.cost, 0));
    expect(p.links.reduce((a, l) => a + l.buildings, 0)).toBe(avant.buildings.length);
    expect(p.links.reduce((a, l) => a + l.sites, 0)).toBe(avant.sites.length);
    for (const l of p.links) {
      const q = s.unlinked();
      expect(s.quoteRoad(l.tiles, 1).totalCost).toBe(l.cost);
      if (l.tiles.length) s.buildRoad(l.tiles, 1);
      const r = s.unlinked();
      expect(q.buildings.length + q.sites.length - r.buildings.length - r.sites.length).toBeGreaterThanOrEqual(l.buildings + l.sites);
    }
    expect(s.unlinked()).toEqual({ buildings: [], sites: [] });
    expect(s.proposeLinks(1)).toEqual({ links: [], totalCost: 0 });
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('villages', () => {
  const relier = (s: GameSim, n: number): void => {
    for (const v of proches.slice(0, n)) {
      const r = s.routeRoad(depart, caseDe(v), 1);
      if (r && r.tiles.length) s.buildRoad(r.tiles, 1);
    }
  };

  it('rapportent une fois reliés, perdent leur lien si la route est coupée', () => {
    const s = riche(30);
    const v = proches[0];
    expect(s.state.siteState[v.id]).toBe(SiteState.Acquis);
    expect(s.connectedVillages()).toBe(0);
    expect(s.goldRate().villages).toBe(0);
    const etats: number[] = [];
    s.on('siteChanged', (e) => void (e.siteId === v.id && etats.push(e.state)));
    relier(s, 1);
    expect(s.connectedVillages()).toBe(1);
    expect(s.goldRate().villages).toBeCloseTo(DATA.balance.villageGold[0]);
    const route = [...monde.terrain.keys()].filter((i) => s.state.tileFlags[i] & TileFlag.Road);
    s.removeRoad([route[Math.floor(route.length / 2)]]);
    expect(s.connectedVillages()).toBe(0);
    expect(etats).toEqual([SiteState.Relie, SiteState.Acquis]);
  });

  it('grandissent en temps relié : 1 pas = 1 000 pas, et la coupure suspend', () => {
    const jouer = (pas: number, n: number): { s: GameSim; journal: string[] } => {
      const s = riche(30);
      const journal: string[] = [];
      s.on('villageGrew', (e) => journal.push(`${e.siteId}:${e.level}@${s.state.gameTime.toFixed(6)}`));
      s.advance(100, 0);
      relier(s, 1);
      s.advance(250, 0);
      relier(s, 3);
      for (let k = 0; k < n; k++) s.advance(pas, pas);
      return { s, journal };
    };
    const [T1] = DATA.balance.villageGrowSec;
    const total = 100 * Math.ceil((T1 + DATA.balance.villageGrowSec[1] + 600) / 100);
    const a = jouer(total, 1);
    const b = jouer(total / 1000, 1000);
    expect(a.journal.length).toBeGreaterThanOrEqual(6);
    expect(a.journal[0]).toBe(`${proches[0].id}:2@${(100 + T1).toFixed(6)}`);
    expect(b.journal).toEqual(a.journal);
    expect(Math.abs(a.s.state.gold - b.s.state.gold) / a.s.state.gold).toBeLessThan(1e-9);
    // Sauvegarder au milieu ne change rien à la suite.
    const c = riche(30);
    relier(c, 3);
    c.advance(400, 400);
    const d = createGame(monde, DATA, JSON.parse(JSON.stringify(c.serialize('a', 'b'))) as SaveData);
    c.advance(5000, 0);
    d.advance(5000, 0);
    expect(d.state.gold).toBe(c.state.gold);
    expect([...d.state.villageLevel]).toEqual([...c.state.villageLevel]);
    expect(recomputeAll(d)).toEqual([]);

    const s = riche(30);
    relier(s, 1);
    const coupure = Math.round(T1 / 2);
    s.advance(coupure, 0);
    s.removeRoad([...monde.terrain.keys()].filter((i) => s.state.tileFlags[i] & TileFlag.Road));
    s.advance(5000, 0);
    expect(s.state.villageLevel[proches[0].id]).toBe(1);
    relier(s, 1);
    s.advance(T1 - coupure - 1, 0);
    expect(s.state.villageLevel[proches[0].id]).toBe(1);
    s.advance(1.01, 0);
    expect(s.state.villageLevel[proches[0].id]).toBe(2);
  });

  it('suivent la recherche de croissance', () => {
    const s = riche(30);
    relier(s, 1);
    s.advance(300, 0);
    s.cheatUnlockAll();
    const v = 1 + s.effectSum('villageGrowth');
    s.advance((DATA.balance.villageGrowSec[0] - 300) / v - 0.5, 0);
    expect(s.state.villageLevel[proches[0].id]).toBe(1);
    s.advance(1, 0);
    expect(s.state.villageLevel[proches[0].id]).toBe(2);
  });
});

describe('performances du réseau', () => {
  it('20 000 cases de route et 5 000 bâtiments', () => {
    const s = riche(200, true);
    const b = (): number => noyau(s).nbBatiments;
    const routes: number[] = [];
    const places: number[] = [];
    for (let i = 0; i < TILE_COUNT; i++) {
      if (!(s.state.tileFlags[i] & TileFlag.Owned)) continue;
      const x = i % MAP_SIZE;
      const y = Math.floor(i / MAP_SIZE);
      if (x === monde.startX || (y - monde.startY) % 4 === 0) routes.push(i);
      else places.push(i);
    }
    expect(s.buildRoad(routes.sort((p, q) => distance(p) - distance(q)).slice(0, 21_000), 1).ok).toBe(true);
    for (let k = 0; b() < 5000 && k < places.length; k++) {
      const i = places[(k * 13) % places.length];
      for (const id of ['ferme', 'bucheron', 'bergerie', 'carriere', 'scierie']) if (s.build(type(id), i).ok) break;
    }
    expect(b()).toBe(5000);
    const j = noyau(s);
    const mesures: Record<string, string> = { routes: String(j.casesRoute.size), reliees: String(j.routesReliees[1]) };
    expect(j.routesReliees[1]).toBeGreaterThan(18_000);
    const noter = (nom: string, v: number): number => {
      mesures[nom] = `${v.toFixed(2)} ms`;
      return v;
    };
    expect(noter('connexité complète', meilleur(15, () => majReseau(j)))).toBeLessThan(40); // visé : 5 ms ; large, d'autres tests tournent en même temps
    const bout = routes.find((i) => s.state.tileFlags[i] & TileFlag.Road && distance(i) > 100)!;
    noter('retirer puis remettre une route', meilleur(5, () => {
      s.removeRoad([bout]);
      s.buildRoad([bout], 1);
    }));
    const loin = places.filter((i) => s.state.buildingAt[i] < 0 && monde.siteAt[i] < 0).sort((p, q) => distance(q) - distance(p))[0];
    expect(noter('tracé à 200 cases', meilleur(3, () => expect(s.routeRoad(depart, loin, 1)).not.toBeNull()))).toBeLessThan(400);
    expect(recomputeAll(s)).toEqual([]);

    // Relier tout, dans un royaume de 5 000 bâtiments sans aucune route.
    s.removeRoad(routes);
    expect(s.unlinked().buildings.length).toBe(4999); // tous sauf le château
    expect(noter('Relier tout (200 propositions)', meilleur(3, () => expect(s.proposeLinks(1).links.length).toBe(200)))).toBeLessThan(100);
    noter('Relier tout (sans limite)', meilleur(1, () => void s.proposeLinks(1, 1e9)));
    console.log(mesures);
  }, 60_000);
});
