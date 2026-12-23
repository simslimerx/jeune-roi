import { describe, expect, it } from 'vitest';
import { DEPOSIT_COUNT, Deposit, MAP_SIZE, SiteKind, TERRAIN_COUNT, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GenProgress, Site, WorldConfig, WorldData } from '../src/contracts';
import { MAP_GEN, generateWorld, generateWorldAsync, spawnEra } from '../src/map/gen/index';

const T = MAP_SIZE;
const DEFAUT = { villages: 400, camps: 60, capitals: 8 };
const estMer = (w: WorldData, i: number): boolean => w.terrain[i] === Terrain.Mer;
const estEauDouce = (t: number): boolean => t === Terrain.Lac || t === Terrain.Riviere || t === Terrain.Fleuve;
const navigable = (t: number): boolean => t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve;
const du = (w: { sites: Site[] }, k: SiteKind): Site[] => w.sites.filter((s) => s.kind === k);
const ecart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Inondation indépendante du générateur. */
function inonder(depart: number, dedans: (i: number) => boolean, huit: boolean): Uint8Array {
  const vu = new Uint8Array(TILE_COUNT);
  const pile = [depart];
  vu[depart] = 1;
  while (pile.length) {
    const c = pile.pop()!;
    const x = c % T;
    const y = (c - x) / T;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!huit && dx && dy)) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= T || yy >= T) continue;
        const j = yy * T + xx;
        if (!vu[j] && dedans(j)) {
          vu[j] = 1;
          pile.push(j);
        }
      }
  }
  return vu;
}

/** Cases atteignables depuis le départ : par terre, ou par l'océan que touche le continent. */
function accessibles(w: WorldData): Uint8Array {
  const terre = inonder(w.startY * T + w.startX, (i) => !estMer(w, i), false);
  let plage = -1;
  for (let i = T + 1; i < TILE_COUNT - T - 1 && plage < 0; i++) if (terre[i]) for (const j of [i - 1, i + 1, i - T, i + T]) if (estMer(w, j)) plage = j;
  expect(plage).toBeGreaterThanOrEqual(0);
  const ocean = inonder(plage, (i) => navigable(w.terrain[i]), true);
  // Toute terre dont une case touche cet océan, avec ce qui y tient.
  const res = new Uint8Array(terre);
  for (let i = T + 1; i < TILE_COUNT - T - 1; i++) {
    if (res[i] || estMer(w, i)) continue;
    if (![i - 1, i + 1, i - T, i + T].some((j) => ocean[j] && estMer(w, j))) continue;
    const pile = [i];
    res[i] = 1;
    while (pile.length) {
      const c = pile.pop()!;
      for (const j of [c - 1, c + 1, c - T, c + T])
        if (!res[j] && !estMer(w, j)) {
          res[j] = 1;
          pile.push(j);
        }
    }
  }
  return res;
}

function controler(w: WorldData, c: WorldConfig): void {
  // Nombres demandés.
  expect(w.config).toEqual(c);
  expect(du(w, SiteKind.Village).length).toBe(c.villages);
  expect(du(w, SiteKind.Camp).length).toBe(c.camps);
  const caps = du(w, SiteKind.Capitale);
  expect(caps.length).toBe(c.capitals);
  expect(caps.map((s) => s.realm)).toEqual(caps.map((_, k) => k));
  const forts = du(w, SiteKind.Fort);
  expect(forts.length).toBeGreaterThanOrEqual(6);
  expect(forts.length).toBeLessThanOrEqual(45);
  if (c.capitals >= 2 && c.capitals <= 11) {
    expect(forts.length / c.capitals).toBeGreaterThanOrEqual(3);
    expect(forts.length / c.capitals).toBeLessThanOrEqual(4);
  }
  expect(du(w, SiteKind.Legende).map((s) => s.legendId)).toEqual([...Array(20).keys()]);
  const tresors = du(w, SiteKind.Tresor);
  expect(tresors.length).toBeGreaterThanOrEqual(13);
  expect(tresors.filter((s) => s.island).length).toBeGreaterThan(tresors.length / 2);

  // Terrains, gisements, proportions.
  const nt = new Array(TERRAIN_COUNT).fill(0);
  const nd = new Array(DEPOSIT_COUNT).fill(0);
  let continent = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    nt[w.terrain[i]]++;
    nd[w.deposit[i]]++;
    if (w.landmass[i] === 1) continent++;
  }
  nt.forEach((n) => expect(n).toBeGreaterThan(300));
  nd.forEach((n, d) => expect(n).toBeGreaterThan(d === Deposit.Celeste ? 4 : 15));
  expect(continent / TILE_COUNT).toBeGreaterThanOrEqual(0.55);
  const terre = 1 - nt[Terrain.Mer] / TILE_COUNT;
  expect(terre).toBeGreaterThanOrEqual(0.6);
  expect(terre).toBeLessThanOrEqual(0.75);

  // Départ.
  const s0 = w.startY * T + w.startX;
  const depart = { x: w.startX, y: w.startY };
  expect(ecart(depart, { x: 350, y: 350 })).toBeLessThan(80);
  expect(w.terrain[s0]).toBe(Terrain.Plaine);
  const pres = new Array(TERRAIN_COUNT).fill(0);
  let montagne = false;
  let gardePres = 0;
  for (let y = w.startY - 60; y <= w.startY + 60; y++)
    for (let x = w.startX - 60; x <= w.startX + 60; x++) {
      const d = Math.hypot(x - w.startX, y - w.startY);
      const t = w.terrain[y * T + x];
      if (d <= 25) pres[t]++;
      if (d < 60 && t === Terrain.Montagne) montagne = true;
      if (d <= 30 && w.guardOf[y * T + x] !== -1) gardePres++;
    }
  for (const t of [Terrain.Foret, Terrain.Plaine, Terrain.Prairie, Terrain.Colline]) expect(pres[t]).toBeGreaterThan(19);
  expect(pres[Terrain.Lac] + pres[Terrain.Riviere] + pres[Terrain.Fleuve] + pres[Terrain.Mer]).toBeGreaterThan(4);
  expect(gardePres).toBe(0);
  expect(montagne).toBe(true);
  if (c.camps > 0) {
    const premier = du(w, SiteKind.Camp).filter((s) => ecart(s, depart) >= 35 && ecart(s, depart) <= 55);
    expect(premier.some((s) => s.tier === 1)).toBe(true);
  }

  // Lieux et zones gardées.
  const gardes = w.sites.filter((s) => s.guardRadius > 0);
  const vus = new Set<number>();
  w.sites.forEach((s, k) => {
    const i = s.y * T + s.x;
    expect(s.id).toBe(k);
    expect(w.siteAt[i]).toBe(k);
    expect(vus.has(i)).toBe(false);
    vus.add(i);
    expect(estMer(w, i) || estEauDouce(w.terrain[i])).toBe(false);
    expect(s.island).toBe(w.landmass[i] >= 2);
    expect(s.tier).toBeGreaterThanOrEqual(1);
    expect(s.tier).toBeLessThanOrEqual(10);
    if (s.kind === SiteKind.Village) {
      expect(w.guardOf[i]).toBe(-1);
      expect(w.terrain[i]).not.toBe(Terrain.Montagne);
    }
    if (s.kind === SiteKind.Fort) {
      const proche = Math.min(...caps.map((cap) => ecart(cap, s)));
      expect(ecart(caps[s.realm], s)).toBeCloseTo(proche, 6);
    }
  });
  let nbGarde = 0;
  gardes.forEach((a, k) => {
    expect(ecart(a, depart) - a.guardRadius).toBeGreaterThanOrEqual(30);
    expect(Math.min(...gardes.slice(k + 1).map((b) => ecart(a, b) - a.guardRadius - b.guardRadius))).toBeGreaterThan(0);
    for (let y = a.y - a.guardRadius; y <= a.y + a.guardRadius; y++)
      for (let x = a.x - a.guardRadius; x <= a.x + a.guardRadius; x++) {
        if (x < 0 || y < 0 || x >= T || y >= T || (x - a.x) ** 2 + (y - a.y) ** 2 > a.guardRadius ** 2 || estMer(w, y * T + x)) continue;
        if (w.guardOf[y * T + x] !== a.id) throw new Error('case de zone non marquée');
        nbGarde++;
      }
  });
  expect(w.guardOf.reduce((n, g) => n + (g !== -1 ? 1 : 0), 0)).toBe(nbGarde);

  // Accessibilité.
  const acces = accessibles(w);
  caps.forEach((s) => expect(acces[s.y * T + s.x]).toBe(1));
  const crateres = du(w, SiteKind.Cratere);
  expect(crateres.length).toBeGreaterThanOrEqual(5);
  expect(crateres.length).toBeLessThanOrEqual(8);
  expect(crateres.filter((s) => acces[s.y * T + s.x]).length).toBeGreaterThanOrEqual(3);
  expect(nd[Deposit.Celeste]).toBe(crateres.length);
  crateres.forEach((s, k) => {
    const i = s.y * T + s.x;
    expect(s.legendId).toBe(k);
    expect(w.deposit[i]).toBe(Deposit.Celeste);
    expect(s.island || w.guardOf[i] !== -1).toBe(true);
    expect(ecart(s, depart)).toBeGreaterThan(100);
  });
  const surIle = caps.filter((s) => s.island).length;
  if (c.capitals === 1) expect(surIle).toBe(0);
  else {
    expect(surIle).toBeGreaterThanOrEqual(1);
    expect(surIle).toBeLessThanOrEqual(Math.max(1, Math.floor(c.capitals / 5)));
  }
}

/** Plages, masses de terre, plans d'eau, cours d'eau. */
function controlerGeographie(w: WorldData): void {
  let fautes = 0;
  const masse = inonder(w.startY * T + w.startX, (i) => !estMer(w, i), false);
  const ocean = inonder(0, (i) => navigable(w.terrain[i]), true);
  const tailles = new Map<number, number>();
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      const t = w.terrain[i];
      if ((w.landmass[i] === 0) !== (t === Terrain.Mer)) fautes++;
      if ((w.landmass[i] === 1) !== (masse[i] === 1)) fautes++;
      if ((w.waterBody[i] !== 0) !== navigable(t)) fautes++;
      if ((w.waterBody[i] === 1) !== (ocean[i] === 1)) fautes++;
      if (w.landmass[i] > 1) tailles.set(w.landmass[i], (tailles.get(w.landmass[i]) ?? 0) + 1);
      if (x === 0 || y === 0 || x === T - 1 || y === T - 1) {
        if (t !== Terrain.Mer) fautes++;
        continue;
      }
      let mer = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (estMer(w, i + dy * T + dx)) mer = true;
      if ((t === Terrain.Cote) !== (mer && t !== Terrain.Mer && !estEauDouce(t))) fautes++;
    }
  expect(fautes).toBe(0);
  const tri = [...tailles].sort((a, b) => a[0] - b[0]).map(([, n]) => n);
  for (let k = 1; k < tri.length; k++) expect(tri[k]).toBeLessThanOrEqual(tri[k - 1]);
  expect(tri.filter((n) => n >= 500).length).toBeGreaterThanOrEqual(8);
  expect(tri.filter((n) => n >= 3500).length).toBeGreaterThanOrEqual(2);

  // Toute eau douce courante est reliée à la mer (rivières, fleuves et lacs traversés).
  const reseau = inonder(0, (i) => estMer(w, i) || estEauDouce(w.terrain[i]), true);
  let perdues = 0;
  let fleuveEnMer = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    if ((w.terrain[i] === Terrain.Riviere || w.terrain[i] === Terrain.Fleuve) && !reseau[i]) perdues++;
    if (w.terrain[i] === Terrain.Fleuve && w.waterBody[i] === 1) fleuveEnMer++;
  }
  expect(perdues).toBe(0);
  expect(fleuveEnMer).toBeGreaterThan(600);
}

const cache = new Map<string, WorldData>();
function monde(seed: number, reste = DEFAUT): WorldData {
  const cle = JSON.stringify([seed, reste]);
  let w = cache.get(cle);
  if (!w) cache.set(cle, (w = generateWorld({ seed, ...reste })));
  return w;
}

describe('générateur de monde', () => {
  it('est déterministe et sépare les graines', () => {
    const a = generateWorld({ seed: 2024, ...DEFAUT });
    const b = generateWorld({ seed: 2024, ...DEFAUT });
    expect(a.sites).toEqual(b.sites);
    for (const k of ['terrain', 'deposit', 'variant', 'siteAt', 'guardOf', 'landmass', 'waterBody'] as const) {
      expect(Buffer.compare(Buffer.from(a[k].buffer), Buffer.from(b[k].buffer))).toBe(0);
    }
    expect(Buffer.compare(Buffer.from(a.terrain), Buffer.from(monde(1).terrain))).not.toBe(0);
  }, 30000);

  const graines = [1, 2, 3, 4, 5, 6, 7, 99, 123456, 0, 4294967295, 987654321];
  it.each(graines)('config par défaut, graine %i', (seed) => {
    const t0 = performance.now();
    const w = monde(seed);
    expect(performance.now() - t0).toBeLessThan(5000);
    controler(w, { seed, ...DEFAUT });
    controlerGeographie(w);
  }, 30000);

  const extremes: [number, number, number][] = [];
  for (const v of [50, 800]) for (const c of [0, 200]) for (const k of [1, 20]) extremes.push([v, c, k]);
  extremes.push([600, 20, 4], [300, 140, 14], [400, 60, 2]);
  it.each(extremes)('villages %i, camps %i, capitales %i', (villages, camps, capitals) => {
    for (const seed of [11, 12]) controler(monde(seed, { villages, camps, capitals }), { seed, villages, camps, capitals });
  }, 60000);

  it('annonce sa progression et marche sans Worker', async () => {
    const p: GenProgress[] = [];
    const w = await generateWorldAsync({ seed: 5, ...DEFAUT }, (q) => p.push(q));
    expect(w.terrain).toEqual(monde(5).terrain);
    expect([...new Set(p.map((q) => q.step))]).toEqual(['relief', 'rivieres', 'biomes', 'gisements', 'lieux', 'verification']);
    for (let k = 1; k < p.length; k++) expect(p[k].ratio).toBeGreaterThanOrEqual(p[k - 1].ratio);
    expect(p[p.length - 1].ratio).toBe(1);
    expect(MAP_GEN.generateWorld).toBe(generateWorld);
    expect(MAP_GEN.spawnEra).toBe(spawnEra);
  }, 30000);
});

describe('Ères', () => {
  /** Monde d'après la victoire : toutes les zones soumises. */
  const vaincu = (seed: number): WorldData => ({ ...monde(seed), guardOf: new Int16Array(TILE_COUNT).fill(-1) });

  function controlerEre(w: WorldData, flags: Uint8Array, era: number, neufs: Site[]): void {
    const acces = accessibles(w);
    const possedees: number[] = [];
    for (let i = 0; i < TILE_COUNT; i++) if (flags[i] & TileFlag.Owned) possedees.push(i);
    const caps = neufs.filter((s) => s.kind === SiteKind.Capitale);
    neufs.forEach((s, k) => {
      const i = s.y * T + s.x;
      expect(s.id).toBe(w.sites.length + k);
      expect(s.era).toBe(era);
      expect(w.siteAt[i]).toBe(-1);
      expect(acces[i]).toBe(1);
      expect(s.guardRadius).toBeGreaterThan(0);
      let proche = Infinity;
      for (const p of possedees) {
        const x = p % T;
        const d = (x - s.x) ** 2 + ((p - x) / T - s.y) ** 2;
        if (d < proche) proche = d;
      }
      expect(Math.sqrt(proche)).toBeGreaterThanOrEqual(s.guardRadius + 12);
      for (const o of neufs) if (o !== s) expect(ecart(o, s)).toBeGreaterThan(o.guardRadius + s.guardRadius);
      for (const o of w.sites)
        if (o.guardRadius && w.guardOf[o.y * T + o.x] === o.id) expect(ecart(o, s)).toBeGreaterThan(o.guardRadius + s.guardRadius);
    });
    const base = Math.max(...w.sites.map((s) => s.realm)) + 1;
    expect(caps.map((s) => s.realm)).toEqual(caps.map((_, k) => base + k));
    for (const f of neufs.filter((s) => s.kind === SiteKind.Fort)) expect(caps.some((s) => s.realm === f.realm)).toBe(true);
  }
  const moitie = (w: WorldData): Uint8Array => {
    const f = new Uint8Array(TILE_COUNT);
    for (let i = 0; i < TILE_COUNT; i++) if (!estMer(w, i) && i % T < 350) f[i] = TileFlag.Owned | TileFlag.Revealed;
    return f;
  };

  it('carte vierge, zones encore gardées : rien ne se chevauche', () => {
    const w = monde(1);
    const f = new Uint8Array(TILE_COUNT);
    const neufs = spawnEra(w, f, 1, 3);
    expect(neufs.filter((s) => s.kind === SiteKind.Capitale).length).toBe(3);
    controlerEre(w, f, 1, neufs);
  });

  it('carte à moitié possédée, trois Ères de suite', () => {
    for (const seed of [2, 3]) {
      const w = vaincu(seed);
      const f = moitie(w);
      for (const era of [1, 2, 3]) {
        const neufs = spawnEra(w, f, era, 5);
        expect(neufs.filter((s) => s.kind === SiteKind.Capitale).length).toBe(5);
        expect(neufs.some((s) => s.kind === SiteKind.Fort)).toBe(true);
        controlerEre(w, f, era, neufs);
      }
    }
  });

  it("les envahisseurs venus de la mer s'installent près de l'océan", () => {
    const w = vaincu(4);
    for (const s of spawnEra(w, moitie(w), 2, 5).filter((q) => q.kind === SiteKind.Capitale)) {
      let mer = s.island;
      for (let dy = -16; dy <= 16; dy++) for (let dx = -16; dx <= 16; dx++) if (estMer(w, (s.y + dy) * T + s.x + dx)) mer = true;
      expect(mer).toBe(true);
    }
  });

  it('presque tout possédé : aucune nouvelle capitale', () => {
    const w = vaincu(1);
    const f = new Uint8Array(TILE_COUNT);
    for (let i = 0; i < TILE_COUNT; i++) if (!estMer(w, i) && i % 97 !== 0) f[i] = TileFlag.Owned;
    expect(spawnEra(w, f, 4, 5)).toEqual([]);
  });

  it('respecte le maximum de 20 capitales actives', () => {
    const w = monde(11, { villages: 50, camps: 0, capitals: 20 });
    expect(spawnEra(w, new Uint8Array(TILE_COUNT), 1, 5)).toEqual([]);
  });

  it('déterministe, sans effet de bord, rapide avec 300 000 cases possédées', () => {
    const w = vaincu(3);
    const f = new Uint8Array(TILE_COUNT);
    let n = 0;
    for (let i = 0; i < TILE_COUNT && n < 300000; i++) if (!estMer(w, i)) (f[i] = TileFlag.Owned), n++;
    const avant = JSON.stringify(w.sites);
    spawnEra(w, f, 1, 5); // chauffe
    const t0 = performance.now();
    const a = spawnEra(w, f, 5, 5);
    const ms = performance.now() - t0;
    console.log(`spawnEra : ${ms.toFixed(0)} ms, ${a.length} lieux`);
    expect(ms).toBeLessThan(200);
    expect(spawnEra(w, f, 5, 5)).toEqual(a);
    expect(JSON.stringify(w.sites)).toBe(avant);
    controlerEre(w, f, 5, a);
  });
});
