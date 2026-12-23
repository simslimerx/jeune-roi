/** Navigation : ports, routes maritimes, colonisation, capacité des îles. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameSim, SaveData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';

// Cette graine a DEUX mers séparées et des îles proches des côtes.
const monde = generateWorld({ seed: 2024, villages: 300, camps: 140, capitals: 20 });
const { terrain, landmass, waterBody } = monde;
const { barque, marchand } = DATA.ships;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const x = (i: number): number => i % MAP_SIZE;
const y = (i: number): number => Math.floor(i / MAP_SIZE);
const distance = (a: number, b: number): number => Math.hypot(x(a) - x(b), y(a) - y(b));
const autour = (i: number, r: number): number[] => {
  const l: number[] = [];
  for (let yy = y(i) - r; yy <= y(i) + r; yy++) for (let xx = x(i) - r; xx <= x(i) + r; xx++) {
    if (xx >= 0 && yy >= 0 && xx < MAP_SIZE && yy < MAP_SIZE) l.push(yy * MAP_SIZE + xx);
  }
  return l;
};
const eaux = (i: number): Set<number> => new Set(autour(i, 1).map((j) => waterBody[j]).filter((w) => w > 0));
const cotes = [...terrain.keys()].filter((i) => terrain[i] === Terrain.Cote && monde.guardOf[i] < 0 && monde.siteAt[i] < 0);

/** Le couple (côte du continent, côte d'une île d'au moins 100 cases) le plus proche, par la même eau. */
function detroit(): { port: number; ile: number; zone: number } {
  const tailles = new Map<number, number>();
  for (const l of landmass) tailles.set(l, (tailles.get(l) ?? 0) + 1);
  let mieux = { port: -1, ile: -1, zone: 0 };
  let d = Infinity;
  const continent = cotes.filter((i) => landmass[i] === 1);
  for (const ile of cotes) {
    if (landmass[ile] < 2 || tailles.get(landmass[ile])! < 1500) continue;
    for (const port of continent) {
      const e = distance(ile, port);
      if (e >= d || ![...eaux(ile)].some((w) => eaux(port).has(w))) continue;
      d = e;
      mieux = { port, ile, zone: landmass[ile] };
    }
  }
  return mieux;
}
const D = detroit();

function donner(s: GameSim, cases: number[]): void {
  const libres = cases.filter((i) => terrain[i] !== Terrain.Mer && monde.guardOf[i] < 0 && !(s.state.tileFlags[i] & TileFlag.Owned));
  prendreCases(noyau(s), [...new Set(libres)]);
  finir(noyau(s));
}
/** Un comptoir au bord du détroit, avec un port. */
function comptoir(tout = true): { s: GameSim; port: number } {
  const s = createGame(monde, DATA);
  s.enableCheats();
  s.cheatAddGold(1e12);
  noyau(s).reservations.fill(-1000);
  if (tout) s.cheatUnlockAll();
  else {
    noyau(s).etat.rank = 1;
    expect(s.buyResearch('com.port').ok).toBe(true);
  }
  donner(s, autour(D.port, 4).filter((i) => landmass[i] === 1));
  const r = s.build(type('port'), D.port);
  if (!r.ok) throw new Error(r.reason);
  return { s, port: r.id };
}

describe('routes maritimes', () => {
  it('ouvre une tête de pont, puis colonise l’île case par case', () => {
    const { s, port } = comptoir();
    expect(s.state.tileFlags[D.ile] & TileFlag.Revealed).toBeTruthy(); // le port explore
    expect(s.canBuyTile(D.ile)).toMatchObject({ ok: false });
    expect(s.portFreeRoutes(port)).toBe(DATA.balance.routesPerPortLevel);
    const q = s.quoteSeaRoute(port, D.ile, 'barque');
    if (!q.ok) throw new Error(q.reason);
    expect(q.length).toBe(q.path.length);
    expect(q.cost).toBe(barque.cost + barque.costPerTile * q.length);
    // Le trajet : de l'eau, d'un seul tenant, d'un bord à l'autre.
    expect([...q.path].every((i) => waterBody[i] > 0)).toBe(true);
    for (let k = 1; k < q.path.length; k++) expect(Math.max(Math.abs(x(q.path[k]) - x(q.path[k - 1])), Math.abs(y(q.path[k]) - y(q.path[k - 1])))).toBe(1);
    expect(distance(q.path[0], D.port)).toBeLessThan(1.5);
    expect(distance(q.path[q.path.length - 1], D.ile)).toBeLessThan(1.5);
    const or = s.goldRate().maritime;
    const r = s.openSeaRoute(port, D.ile, 'barque');
    expect(r).toMatchObject({ ok: true });
    expect(s.goldRate().maritime - or).toBeCloseTo(q.goldPerMin * (1 + s.effectSum('goldMult', 'tout')), 6);
    expect(s.seaRoutes()[0]).toMatchObject({ fromPort: port, toPort: -1, toTile: D.ile, ship: 'barque', level: 1 });
    expect(s.canBuyTile(D.ile).ok).toBe(true);
    expect(s.summary().islands).toBe(0);
    const achat = s.buyTiles(autour(D.ile, 2).filter((i) => landmass[i] === D.zone));
    expect(achat).toMatchObject({ ok: true });
    expect(s.summary().islands).toBe(1);
    expect(recomputeAll(s)).toEqual([]);
    // Fermer la route n'enlève pas les cases ; une tête de pont non achetée se referme.
    if (r.ok) s.closeSeaRoute(r.id);
    expect(s.seaRoutes()).toEqual([]);
    expect(s.state.tileFlags[D.ile] & TileFlag.Owned).toBeTruthy();
    expect(recomputeAll(s)).toEqual([]);
  });

  it('donne le bon motif de refus', () => {
    const { s, port } = comptoir(false);
    const raison = (tile: number, ship: 'barque' | 'marchand' = 'barque', p = port): string => {
      const q = s.quoteSeaRoute(p, tile, ship);
      return q.ok ? 'ok' : q.reason;
    };
    expect(raison(D.ile, 'marchand')).toBe('verrouille');
    expect(raison(D.ile, 'barque', 9999)).toBe('invalide');
    expect(raison(D.port)).toBe('invalide');
    s.cheatRevealMap();
    const eau = [...eaux(D.port)];
    const loin = cotes.find((i) => distance(i, D.port) > 200 && [...eaux(i)].some((w) => eau.includes(w)))!;
    expect(raison(loin)).toBe('portee');
    const autreMer = cotes.find((i) => [...eaux(i)].every((w) => !eau.includes(w)))!;
    expect(raison(autreMer)).toBe('pas-de-trajet');
    expect(raison(autour(D.port, 1).find((i) => terrain[i] === Terrain.Mer)!)).toBe('mer');
    const cache = createGame(monde, DATA);
    expect(cache.quoteSeaRoute(0, D.ile, 'barque')).toEqual({ ok: false, reason: 'invalide' });
    s.openSeaRoute(port, D.ile, 'barque');
    expect(raison(D.ile)).toBe('occupe');
    const voisine = cotes.filter((i) => landmass[i] === D.zone && i !== D.ile).sort((a, b) => distance(a, D.ile) - distance(b, D.ile));
    expect(s.openSeaRoute(port, voisine[0], 'barque')).toMatchObject({ ok: true });
    expect(s.portFreeRoutes(port)).toBe(0);
    expect(raison(voisine[1])).toBe('limite');
  });

  it('améliore et change de bateau, avec un chantier au niveau voulu', () => {
    const { s, port } = comptoir();
    expect(s.unlockedShips()).toEqual(['barque']);
    expect(s.maxShipLevel()).toBe(1);
    const r = s.openSeaRoute(port, D.ile, 'barque');
    if (!r.ok) throw new Error(r.reason);
    expect(s.upgradeSeaRoute(r.id)).toEqual({ ok: false, reason: 'verrouille' });
    const place = autour(D.port, 4).find((i) => s.canBuild(type('chantier'), i).ok)!;
    const c = s.build(type('chantier'), place);
    if (!c.ok) throw new Error(c.reason);
    expect(s.unlockedShips()).toEqual(['barque', 'marchand', 'guerre']);
    s.upgrade(c.id);
    expect(s.maxShipLevel()).toBe(2);
    const [avant] = s.seaRoutes();
    expect(s.upgradeSeaRouteCost(r.id)).toBe(barque.cost * barque.levelCostMult);
    expect(s.upgradeSeaRoute(r.id)).toEqual({ ok: true });
    expect(s.seaRoutes()[0].capacity).toBeCloseTo(avant.capacity * barque.levelMult);
    expect(s.seaRoutes()[0].goldPerMin).toBeCloseTo(avant.goldPerMin * barque.levelMult);
    const or = s.state.gold;
    expect(s.setSeaRouteShip(r.id, 'marchand')).toEqual({ ok: true });
    const l = avant.path.length;
    expect(or - s.state.gold).toBe(marchand.cost * (1 + marchand.levelCostMult) + marchand.costPerTile * l - barque.cost * (1 + barque.levelCostMult) - barque.costPerTile * l);
    expect(s.setSeaRouteShip(r.id, 'barque')).toEqual({ ok: true });
    expect(s.upgradeSeaRoute(999)).toEqual({ ok: false, reason: 'invalide' });
    // Un phare tout proche : portée et capacité.
    const cap = s.seaRoutes()[0].capacity;
    const p = autour(D.port, 4).find((i) => s.canBuild(type('phare'), i).ok)!;
    s.build(type('phare'), p);
    expect(s.seaRoutes()[0].capacity).toBeCloseTo(cap * (1 + DATA.balance.lighthouseCapacityBonus));
    expect(recomputeAll(s)).toEqual([]);
  });

  it('un port démoli ferme ses départs ; une arrivée redevient tête de pont', () => {
    const { s, port } = comptoir();
    s.openSeaRoute(port, D.ile, 'barque');
    s.buyTiles(autour(D.ile, 3).filter((i) => landmass[i] === D.zone));
    const p2 = s.build(type('port'), D.ile);
    if (!p2.ok) throw new Error(p2.reason);
    expect(s.seaRoutes()[0].toPort).toBe(p2.id);
    s.demolish(p2.id);
    expect(s.seaRoutes()[0].toPort).toBe(-1);
    s.demolish(port);
    expect(s.seaRoutes()).toEqual([]);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('îles', () => {
  it('plafonne la production d’une île à la capacité de ses routes', () => {
    const { s, port } = comptoir();
    const r = s.openSeaRoute(port, D.ile, 'barque');
    if (!r.ok) throw new Error(r.reason);
    donner(s, [...landmass.keys()].filter((i) => landmass[i] === D.zone && distance(i, D.ile) < 40));
    const l: number[] = [];
    for (let i = 0; i < TILE_COUNT && l.length < 12; i++) {
      if (landmass[i] !== D.zone || !(s.state.tileFlags[i] & TileFlag.Owned)) continue;
      for (const id of ['ferme', 'bucheron', 'carriere', 'bergerie']) {
        const b = s.build(type(id), i);
        if (b.ok) l.push(b.id);
        if (b.ok) break;
      }
    }
    expect(l.length).toBe(12);
    const [o] = s.overseas();
    expect(o.landmass).toBe(D.zone);
    expect(o.capacity).toBeCloseTo(s.seaRoutes()[0].capacity);
    expect(o.produced).toBeGreaterThan(o.capacity);
    expect(o.ratio).toBeCloseTo(o.capacity / o.produced, 9);
    for (const id of l) expect(s.efficiency(id)).toBeCloseTo(o.ratio, 9);
    const total = [Res.Ble, Res.Bois, Res.Pierre, Res.Laine].reduce((a, x) => a + s.flows()[x].produced, 0);
    expect(total).toBeCloseTo(o.capacity, 4); // rien d'autre ne produit
    expect(recomputeAll(s)).toEqual([]);
    // Un meilleur bateau : moins de saturation. Plus de route : plus rien n'arrive.
    s.build(type('chantier'), autour(D.port, 4).find((i) => s.canBuild(type('chantier'), i).ok)!);
    s.setSeaRouteShip(r.id, 'marchand');
    expect(s.overseas()[0].ratio).toBe(1);
    expect(s.efficiency(l[0])).toBe(1);
    s.closeSeaRoute(r.id);
    expect(s.overseas()[0]).toMatchObject({ capacity: 0, ratio: 0 });
    expect(s.flows()[Res.Ble].produced + s.flows()[Res.Bois].produced + s.flows()[Res.Laine].produced).toBe(0);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('prolonge le réseau routier : un village d’île se relie par la mer', () => {
    const { s, port } = comptoir();
    // Un couloir du château au port, puis l'île.
    const depart = monde.startY * MAP_SIZE + monde.startX;
    donner(s, [...landmass.keys()].filter((i) => landmass[i] === 1));
    s.buildRoad(s.routeRoad(depart, D.port, 1)!.tiles, 1);
    expect(s.state.buildings.linked[port]).toBeGreaterThan(0);
    // Un village sur une île que l'on peut atteindre depuis le port, sinon un village retouché.
    const m = noyau(s).monde;
    const place = autour(D.ile, 6).filter((i) => landmass[i] === D.zone && m.siteAt[i] < 0 && terrain[i] !== Terrain.Lac && terrain[i] !== Terrain.Riviere).sort((a, b) => distance(b, D.ile) - distance(a, D.ile))[0];
    const v = m.sites.find((q) => q.kind === SiteKind.Village && s.state.siteState[q.id] === SiteState.Cache)
      ?? m.sites.filter((q) => q.kind === SiteKind.Village).pop()!;
    const ancienne = { x: v.x, y: v.y };
    const etatV = s.state.siteState[v.id];
    if (etatV < SiteState.Acquis) {
      m.siteAt[v.y * MAP_SIZE + v.x] = -1;
      Object.assign(v, { x: x(place), y: y(place) });
      m.siteAt[place] = v.id;
      const r = s.openSeaRoute(port, D.ile, 'barque');
      donner(s, autour(D.ile, 8).filter((i) => landmass[i] === D.zone));
      expect(s.state.siteState[v.id]).toBe(SiteState.Acquis);
      const t = s.routeRoad(D.ile, place, 1)!;
      s.buildRoad(t.tiles, 1);
      expect(s.state.siteState[v.id]).toBe(SiteState.Relie);
      if (r.ok) s.closeSeaRoute(r.id);
      expect(s.state.siteState[v.id]).toBe(SiteState.Acquis);
      expect(recomputeAll(s)).toEqual([]);
      m.siteAt[place] = -1;
      Object.assign(v, ancienne);
      m.siteAt[v.y * MAP_SIZE + v.x] = v.id;
    } else throw new Error('aucun village libre pour ce test');
  });

  it('se recharge à l’identique, trajets compris', () => {
    const { s, port } = comptoir();
    s.openSeaRoute(port, D.ile, 'barque');
    s.buyTiles(autour(D.ile, 3).filter((i) => landmass[i] === D.zone));
    noyau(s).reservations.fill(0);
    noyau(s).sale.debits = true;
    s.advance(10, 10);
    const t = createGame(monde, DATA, JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData);
    expect(t.seaRoutes()).toEqual(s.seaRoutes());
    expect(t.overseas()).toEqual(s.overseas());
    expect(t.goldRate()).toEqual(s.goldRate());
    expect(Buffer.compare(Buffer.from(t.state.tileFlags), Buffer.from(s.state.tileFlags))).toBe(0);
    s.advance(1, 1);
    t.advance(1, 1);
    expect(t.state.gold).toBe(s.state.gold);
    expect(recomputeAll(t)).toEqual([]);
  });

  it('explore et trace vite', () => {
    const { s, port } = comptoir();
    s.build(type('chantier'), autour(D.port, 4).find((i) => s.canBuild(type('chantier'), i).ok)!);
    const loin = cotes.filter((i, k) => k % 60 === 0 && s.quoteSeaRoute(port, i, 'guerre').ok).slice(-1)[0];
    const t = performance.now();
    for (let k = 0; k < 10; k++) s.quoteSeaRoute(port, loin, 'guerre');
    const ms = (performance.now() - t) / 10;
    console.log(`devis maritime le plus long : ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(60);
  }, 60_000);
});
