import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker as Fil } from 'node:worker_threads';
import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEPOSIT_COUNT, Deposit, MAP_SIZE, SiteKind, TERRAIN_COUNT, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GenProgress, Site, WorldConfig, WorldData } from '../src/contracts';
import { GEN_VERSION, MAP_GEN, generateWorld, generateWorldAsync, spawnEra } from '../src/map/gen/index';
import { construireGeographie, genererV1 } from '../src/map/gen/v1/monde';
import type { Geographie } from '../src/map/gen/v1/monde';

const T = MAP_SIZE;
const DEFAUT = { villages: 400, camps: 60, capitals: 8 };
const estMer = (w: WorldData, i: number): boolean => w.terrain[i] === Terrain.Mer;
const estEauDouce = (t: number): boolean => t === Terrain.Lac || t === Terrain.Riviere || t === Terrain.Fleuve;
const navigable = (t: number): boolean => t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve;
const du = (w: { sites: Site[] }, k: SiteKind): Site[] => w.sites.filter((s) => s.kind === k);
const ecart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

const voisins4 = (i: number): number[] => {
  const x = i % T;
  const v: number[] = [];
  if (x > 0) v.push(i - 1);
  if (x < T - 1) v.push(i + 1);
  if (i >= T) v.push(i - T);
  if (i < TILE_COUNT - T) v.push(i + T);
  return v;
};

/** Inondation indépendante du générateur. */
function inonder(departs: number[], dedans: (i: number) => boolean, huit: boolean): Uint8Array {
  const vu = new Uint8Array(TILE_COUNT);
  const pile = [...departs];
  for (const d of departs) vu[d] = 1;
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

/** Cases atteignables depuis le départ : par terre, ou par les mers que touche le continent. */
const accesConnus = new WeakMap<Uint8Array, Uint8Array>();
function accessibles(w: WorldData): Uint8Array {
  const connu = accesConnus.get(w.terrain);
  if (connu) return connu;
  const terre = inonder([w.startY * T + w.startX], (i) => !estMer(w, i), false);
  const plages: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) if (estMer(w, i) && voisins4(i).some((j) => terre[j])) plages.push(i);
  expect(plages.length).toBeGreaterThan(0);
  const ocean = inonder(plages, (i) => navigable(w.terrain[i]), true);
  // Toute terre dont une case touche ces mers, avec ce qui y tient.
  const cotes: number[] = [w.startY * T + w.startX];
  for (let i = 0; i < TILE_COUNT; i++) if (!estMer(w, i) && voisins4(i).some((j) => ocean[j] && estMer(w, j))) cotes.push(i);
  const res = inonder(cotes, (i) => !estMer(w, i), false);
  accesConnus.set(w.terrain, res);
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
  expect(terre).toBeGreaterThanOrEqual(0.62);
  expect(terre).toBeLessThanOrEqual(0.8);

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
  // Ressources de base et premiers voisins.
  const plusPres = new Array(DEPOSIT_COUNT).fill(Infinity);
  for (let i = 0; i < TILE_COUNT; i++) {
    const g = w.deposit[i];
    if (g) plusPres[g] = Math.min(plusPres[g], Math.hypot((i % T) - w.startX, Math.floor(i / T) - w.startY));
  }
  for (const g of [Deposit.Pierre, Deposit.Argile, Deposit.Charbon, Deposit.Fer, Deposit.Sel]) expect(plusPres[g]).toBeLessThan(80);
  expect(du(w, SiteKind.Village).filter((s) => ecart(s, depart) < 40).length).toBeGreaterThanOrEqual(3);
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
  const masse = inonder([w.startY * T + w.startX], (i) => !estMer(w, i), false);
  const large = w.waterBody.indexOf(1);
  expect(estMer(w, large) || w.terrain[large] === Terrain.Fleuve).toBe(true);
  const ocean = inonder([large], (i) => navigable(w.terrain[i]), true);
  let grandLarge = 0;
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
      if (ocean[i] && t === Terrain.Mer) grandLarge++;
      let mer = false;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(T - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(T - 1, x + 1); xx++) if (estMer(w, yy * T + xx)) mer = true;
      if ((t === Terrain.Cote) !== (mer && t !== Terrain.Mer && !estEauDouce(t))) fautes++;
    }
  expect(fautes).toBe(0);
  expect(grandLarge).toBeGreaterThan(30000);
  const tri = [...tailles].sort((a, b) => a[0] - b[0]).map(([, n]) => n);
  for (let k = 1; k < tri.length; k++) expect(tri[k]).toBeLessThanOrEqual(tri[k - 1]);
  expect(tri.filter((n) => n >= 500).length).toBeGreaterThanOrEqual(6);
  expect(tri.filter((n) => n >= 3000).length).toBeGreaterThanOrEqual(2);

  // Bords de la carte : au moins un côté terrestre, au moins un côté maritime.
  const parts = [0, 0, 0, 0];
  for (let k = 0; k < T; k++) [k * T, k * T + T - 1, k, (T - 1) * T + k].forEach((i, c) => (parts[c] += estMer(w, i) ? 0 : 1 / T));
  expect(Math.max(...parts)).toBeGreaterThan(0.5);
  expect(Math.min(...parts)).toBeLessThan(0.3);

  // Toute eau courante est reliée à la mer, ou sort par un bord terrestre.
  const issues: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    const x = i % T;
    const cadre = x === 0 || x === T - 1 || i < T || i >= TILE_COUNT - T;
    if (estMer(w, i) || (cadre && estEauDouce(w.terrain[i]))) issues.push(i);
  }
  const reseau = inonder(issues, (i) => estMer(w, i) || estEauDouce(w.terrain[i]), true);
  const enMer = new Set<number>();
  for (let i = 0; i < TILE_COUNT; i++) if (estMer(w, i)) enMer.add(w.waterBody[i]);
  let perdues = 0;
  let fleuveEnMer = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    if ((w.terrain[i] === Terrain.Riviere || w.terrain[i] === Terrain.Fleuve) && !reseau[i]) perdues++;
    if (w.terrain[i] === Terrain.Fleuve && enMer.has(w.waterBody[i])) fleuveEnMer++;
  }
  expect(perdues).toBe(0);
  expect(fleuveEnMer).toBeGreaterThan(600);
}

const GRAINES = [1, 2, 3, 4, 5, 6, 7, 99, 123456, 0, 4294967295, 987654321];
// Mondes et géographies partagés entre les tests : la génération est ce qui coûte.
const geographies = new Map<number, Geographie>();
const cache = new Map<string, WorldData>();
function monde(seed: number, reste = DEFAUT): WorldData {
  const cle = JSON.stringify([seed, reste]);
  let w = cache.get(cle);
  if (!w) {
    w = genererV1({ seed, ...reste }, undefined, (graine, dire) => {
      let g = geographies.get(graine);
      if (!g) geographies.set(graine, (g = construireGeographie(graine, dire)));
      return g;
    });
    cache.set(cle, w);
  }
  return w;
}

/**
 * Géographies calculées d'avance, en parallèle, par le générateur empaqueté (deux
 * fois plus rapide que sous vitest). Une graine absente est calculée à la demande.
 */
beforeAll(async () => {
  const sortie = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, target: 'es2022', ssr: fileURLToPath(new URL('../src/map/gen/v1/monde.ts', import.meta.url)) },
  });
  if (!('output' in sortie)) throw new Error('empaquetage inattendu');
  const code = `${sortie.output[0].code}
import { parentPort } from 'node:worker_threads';
parentPort.on('message', (graine) => {
  try { parentPort.postMessage([graine, construireGeographie(graine, () => {})]); }
  catch { parentPort.postMessage([graine, null]); } // graine refusée : le test refera l'essai
});`;
  const file = [...GRAINES, 11];
  await Promise.all(
    Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
      const fil = new Fil(new URL(`data:text/javascript,${encodeURIComponent(code)}`));
      for (let graine = file.shift(); graine !== undefined; graine = file.shift()) {
        const [, g] = await new Promise<[number, Geographie | null]>((ok, ko) => {
          fil.once('message', ok);
          fil.once('error', ko);
          fil.postMessage(graine);
        });
        fil.removeAllListeners('error');
        if (g) geographies.set(graine, g);
      }
      await fil.terminate();
    }),
  );
  expect(geographies.size).toBeGreaterThan(GRAINES.length / 2);
}, 120000);

const TABLEAUX = ['terrain', 'deposit', 'variant', 'siteAt', 'guardOf', 'landmass', 'waterBody'] as const;
function empreinte(w: WorldData): string {
  const h = createHash('sha256');
  for (const k of TABLEAUX) h.update(new Uint8Array(w[k].buffer));
  h.update(JSON.stringify([w.seed, w.startX, w.startY, w.sites]));
  return h.digest('hex').slice(0, 16);
}

/** Mondes de la version 1. NE JAMAIS MODIFIER : des sauvegardes en dépendent (voir src/map/gen/versions.ts). */
const EMPREINTES_V1: [WorldConfig, string][] = [
  [{ seed: 1, ...DEFAUT }, '0eaf38e5188ca4aa'],
  [{ seed: 2, ...DEFAUT }, 'c1bc6d9a110a1407'],
  [{ seed: 3, ...DEFAUT }, '23118a5d2e3fc7d8'],
  [{ seed: 4294967295, ...DEFAUT }, 'ee45b61805ef7f2b'],
  [{ seed: 11, villages: 800, camps: 200, capitals: 20 }, 'ff9695d884bd3df2'],
  [{ seed: 11, villages: 50, camps: 0, capitals: 1 }, 'ed4b50decb5a80a8'],
];

describe('générateur de monde', () => {
  it('les mondes publiés ne changent jamais (version 1)', () => {
    for (const [c, attendu] of EMPREINTES_V1) {
      const { seed, ...reste } = c;
      expect(empreinte(monde(seed, reste))).toBe(attendu);
    }
  }, 60000);

  it('refuse une version de générateur inconnue', async () => {
    const c = { seed: 1, ...DEFAUT };
    expect(MAP_GEN.GEN_VERSION).toBe(GEN_VERSION);
    expect(() => generateWorld(c, undefined, 999)).toThrow(/999.*inconnue/);
    await expect(generateWorldAsync(c, undefined, 999)).rejects.toThrow(/inconnue/);
  });

  it.each(GRAINES)('config par défaut, graine %i', (seed) => {
    const w = monde(seed);
    controler(w, { seed, ...DEFAUT });
    controlerGeographie(w);
  }, 30000);

  const extremes: [number, number, number][] = [];
  for (const v of [50, 800]) for (const c of [0, 200]) for (const k of [1, 20]) extremes.push([v, c, k]);
  extremes.push([600, 20, 4], [300, 140, 14], [400, 60, 2]);
  it.each(extremes)('villages %i, camps %i, capitales %i', (villages, camps, capitals) => {
    // Une seule géographie pour toutes les configs : seul le peuplement change.
    controler(monde(11, { villages, camps, capitals }), { seed: 11, villages, camps, capitals });
  }, 60000);

  it('déterminisme par l\'API publique, progression fine, sans Worker', async () => {
    const p: GenProgress[] = [];
    const c = { seed: 5, ...DEFAUT };
    // Recalcul complet, comparé au monde des autres tests.
    const t0 = performance.now();
    const w = await generateWorldAsync(c, (q) => p.push(q));
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(empreinte(w)).toBe(empreinte(monde(5)));
    expect(empreinte(w)).not.toBe(empreinte(monde(6)));
    expect(w.genVersion).toBe(1);
    expect([...new Set(p.map((q) => q.step))]).toEqual(['relief', 'rivieres', 'biomes', 'gisements', 'lieux', 'verification']);
    expect(p.length).toBeGreaterThanOrEqual(18);
    for (let k = 1; k < p.length; k++) {
      expect(p[k].ratio).toBeGreaterThanOrEqual(p[k - 1].ratio);
      expect(p[k].ratio - p[k - 1].ratio).toBeLessThan(0.12);
    }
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
    for (const s of spawnEra(w, moitie(w), 1, 5, 'mer').filter((q) => q.kind === SiteKind.Capitale)) {
      let mer = s.island;
      for (let dy = -16; dy <= 16; dy++) for (let dx = -16; dx <= 16; dx++) {
        const x = s.x + dx;
        const y = s.y + dy;
        if (x >= 0 && y >= 0 && x < T && y < T && estMer(w, y * T + x)) mer = true;
      }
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
