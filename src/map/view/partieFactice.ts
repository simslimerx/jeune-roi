/**
 * Fausse partie pour le test de charge : 100 000 cases possédées, 5 000
 * bâtiments, des routes et quelques bateaux. Aucune règle du jeu ici.
 */
import {
  MAP_SIZE, SiteKind, SiteState, Terrain, TILE_COUNT, TileFlag,
  type ArtApi, type GameSim, type GameState, type SeaRoute, type SimEvents, type WorldData,
} from '../../contracts';

const N = MAP_SIZE;
const VOISINS = [-1, 1, -N, N] as const;

export interface PartieFactice {
  sim: GameSim;
  cases: number;
  batiments: number;
  /** Déclenche un événement de simulation (essais). */
  emettre<K extends keyof SimEvents>(ev: K, p: SimEvents[K]): void;
  /** Fait changer un carré de cases, comme un achat en lot. */
  acheter(x: number, y: number, rayon: number): void;
}

export function creerPartieFactice(world: WorldData, art: ArtApi, cases = 100_000, nbBatiments = 5_000): PartieFactice {
  const { terrain, sites } = world;
  let g = world.seed >>> 0;
  const alea = () => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const tileFlags = new Uint8Array(TILE_COUNT);
  const roadLevel = new Uint8Array(TILE_COUNT);
  const depart = world.startY * N + world.startX;

  // Territoire : croissance depuis le château, par distance bosselée (seaux).
  const seaux: number[][] = [];
  const vu = new Uint8Array(TILE_COUNT);
  const cout = (i: number) => {
    const x = i % N, y = Math.floor(i / N);
    const a = Math.atan2(y - world.startY, x - world.startX);
    return Math.floor(Math.hypot(x - world.startX, y - world.startY) * (1 + 0.16 * Math.sin(a * 5) + 0.08 * Math.sin(a * 11 + 1)));
  };
  const pousser = (i: number, min: number) => { vu[i] = 1; (seaux[Math.max(min, cout(i))] ??= []).push(i); };
  const possedees: number[] = [];
  pousser(depart, 0);
  for (let c = 0; c < 4000 && possedees.length < cases; c++) {
    const s = seaux[c];
    if (!s) continue;
    for (let k = 0; k < s.length && possedees.length < cases; k++) {
      const i = s[k]!;
      if (world.guardOf[i]! >= 0 && i !== depart) continue;
      tileFlags[i] = TileFlag.Owned | TileFlag.Revealed;
      possedees.push(i);
      const x = i % N;
      for (const v of VOISINS) {
        const j = i + v;
        if (j < 0 || j >= TILE_COUNT || vu[j] || Math.abs((j % N) - x) > 1 || terrain[j] === Terrain.Mer) continue;
        pousser(j, c);
      }
    }
  }

  const reveler = (liste: ArrayLike<number>, rayon: number) => {
    for (let k = 0; k < liste.length; k++) {
      const i = liste[k]!;
      const x = i % N, y = Math.floor(i / N);
      // Seules les cases de frontière étendent la vue.
      if (x > 0 && x < N - 1 && y > 0 && y < N - 1 && VOISINS.every((v) => tileFlags[i + v]! & 1)) continue;
      for (let dy = -rayon; dy <= rayon; dy++) {
        for (let dx = -rayon; dx <= rayon; dx++) {
          const xx = x + dx, yy = y + dy;
          if (dx * dx + dy * dy <= rayon * rayon + 2 && xx >= 0 && yy >= 0 && xx < N && yy < N) {
            tileFlags[yy * N + xx] = tileFlags[yy * N + xx]! | TileFlag.Revealed;
          }
        }
      }
    }
  };
  reveler(possedees, 9);

  // Lieux découverts et villages ralliés.
  const siteState = new Uint8Array(sites.length + 400);
  const villageLevel = new Uint8Array(sites.length + 400);
  const villages: number[] = [];
  for (const s of sites) {
    const f = tileFlags[s.y * N + s.x]!;
    if (f & TileFlag.Revealed) siteState[s.id] = SiteState.Vu;
    if (f & TileFlag.Owned) {
      siteState[s.id] = SiteState.Acquis;
      if (s.kind === SiteKind.Village) { villageLevel[s.id] = 1 + Math.floor(alea() * 5); villages.push(s.y * N + s.x); }
    }
  }

  // Routes : du château vers les villages les plus proches, en équerre.
  villages.sort((a, b) => cout(a) - cout(b));
  for (const v of villages.slice(0, 40)) {
    let x = world.startX, y = world.startY;
    const vx = v % N, vy = Math.floor(v / N);
    const paver = () => {
      const i = y * N + x;
      if (!(tileFlags[i]! & 1) || i === depart) return;
      const d = Math.hypot(x - world.startX, y - world.startY);
      tileFlags[i] = tileFlags[i]! | TileFlag.Road | (d < 70 ? TileFlag.RoadLinked : 0);
      roadLevel[i] = d < 12 ? 3 : d < 30 ? 2 : 1;
    };
    while (x !== vx) { x += Math.sign(vx - x); paver(); }
    while (y !== vy) { y += Math.sign(vy - y); paver(); }
  }
  // Un petit raid, pour voir la teinte.
  for (let k = 0; k < possedees.length; k++) {
    const i = possedees[k]!;
    if (Math.hypot((i % N) - world.startX - 14, Math.floor(i / N) - world.startY + 9) < 4) tileFlags[i] = tileFlags[i]! | TileFlag.Raided;
  }

  // Bâtiments : types tirés des images disponibles, sinon pastilles.
  const ids = art.keys().filter((k) => /^b\.[^.@]+$/.test(k)).map((k) => k.slice(2));
  if (!ids.length) ids.push('chateau', 'a', 'b', 'c', 'd', 'e', 'f', 'g');
  const chateau = Math.max(0, ids.indexOf('chateau'));
  const type = new Uint8Array(nbBatiments + 64).fill(255);
  const level = new Uint8Array(nbBatiments + 64).fill(1);
  const tile = new Int32Array(nbBatiments + 64);
  const buildingAt = new Int32Array(TILE_COUNT).fill(-1);
  type[0] = chateau;
  tile[0] = depart;
  buildingAt[depart] = 0;
  let count = 1;
  // Une petite enceinte autour du château : murs, tours aux coins, portes sur les routes.
  const [tMur, tPorte, tTour] = [ids.length, ids.length + 1, ids.length + 2];
  const RAYON = 5;
  for (let dy = -RAYON; dy <= RAYON; dy++) {
    for (let dx = -RAYON; dx <= RAYON; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== RAYON) continue;
      const i = depart + dy * N + dx;
      if (!(tileFlags[i]! & 1) || world.siteAt[i]! >= 0) continue;
      const coin = Math.abs(dx) === RAYON && Math.abs(dy) === RAYON;
      type[count] = coin ? tTour : tileFlags[i]! & TileFlag.Road ? tPorte : tMur;
      level[count] = 1 + (dy > 0 ? 1 : 0) + (dx > 0 && dy > 0 ? 1 : 0);
      tile[count] = i;
      buildingAt[i] = count++;
    }
  }
  for (let essais = 0; count < nbBatiments && essais < nbBatiments * 60; essais++) {
    // Un peu plus dense près du château.
    const i = possedees[Math.floor(alea() ** 1.5 * possedees.length)]!;
    if (buildingAt[i]! >= 0 || tileFlags[i]! & TileFlag.Road || world.siteAt[i]! >= 0) continue;
    let t = Math.floor(alea() * ids.length);
    if (t === chateau) t = (t + 1) % ids.length;
    type[count] = t;
    level[count] = 1 + Math.floor(alea() ** 2 * 5);
    tile[count] = i;
    buildingAt[i] = count++;
  }

  // Quelques routes maritimes : promenades au hasard sur l'eau navigable.
  const routes: SeaRoute[] = [];
  const navires = ['barque', 'marchand', 'guerre'] as const;
  for (let essai = 0; essai < 4000 && routes.length < 8; essai++) {
    const a = Math.floor(alea() * TILE_COUNT);
    if (terrain[a] !== Terrain.Mer || !(tileFlags[a]! & 2)) continue;
    const chemin = [a];
    const cap = alea() * Math.PI * 2;
    let x = (a % N) + 0.5, y = Math.floor(a / N) + 0.5;
    for (let k = 0; k < 240; k++) {
      x += Math.cos(cap) * 0.5; y += Math.sin(cap) * 0.5;
      const j = Math.floor(y) * N + Math.floor(x);
      if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1 || terrain[j] !== Terrain.Mer) break;
      if (chemin[chemin.length - 1] !== j) chemin.push(j);
    }
    if (chemin.length < 14) continue;
    routes.push({
      id: routes.length, fromPort: -1, toPort: -1, toTile: a, ship: navires[routes.length % 3]!, level: 1,
      path: Int32Array.from(chemin), capacity: 0, goldPerMin: 0,
    });
  }

  // Une garnison mélangée sur le rempart d'essai.
  const mur = Array.from({ length: count }, (_, i) => i).filter((i) => type[i] === tMur || type[i] === tTour || type[i] === tPorte);
  const enceinte = { id: 0, tiles: Int32Array.from(mur, (i) => tile[i]!), slots: 200, defenders: [40, 20, 40, 0, 0, 0] };
  // Une troupe en marche sur la première route.
  const missions = villages.length
    ? [{ id: 0, state: 'sur-place', viaSea: false, travelSec: 1, remainingSec: 0, path: Int32Array.of(depart, depart + 3 * N + 8) }]
    : [];

  const abonnes = new Map<string, Set<(p: never) => void>>();
  const emettre = <K extends keyof SimEvents>(ev: K, p: SimEvents[K]) => {
    for (const f of abonnes.get(ev) ?? []) f(p as never);
  };
  const state: GameState = {
    world, tileFlags, buildingAt, roadLevel, authority: new Uint8Array(TILE_COUNT),
    buildings: {
      count, type, level, tile, localMult: new Float32Array(type.length).fill(1),
      slots: new Uint8Array(type.length * 4).fill(255), mode: new Uint8Array(type.length),
      linked: new Uint8Array(type.length),
    },
    siteState, villageLevel, gold: 0, gameTime: 0, realTime: 0, rank: 3, ownedCount: possedees.length, population: 0, tileCap: 0,
    authorityScore: 0, capitalsSubdued: 0, capitalsTotal: world.config.capitals, era: 0, eraMode: 'manuel',
    activeCapitals: world.config.capitals, conquerableCount: 0, worldVictory: false, crowned: false,
    cheat: { enabled: false, infiniteGold: false, autoWin: false, raidsOff: false },
  };
  const minimal = {
    state,
    data: {
      buildings: [
        ...ids.map((id, t) => ({ id, type: t, wall: null, category: /forge|boulangerie|brasserie|fonderie|acierie|briqueterie|charbonniere/.test(id) ? 'transformation' : 'recolte' })),
        { id: 'rempart', type: tMur, wall: 'mur' }, { id: 'porte', type: tPorte, wall: 'porte' }, { id: 'tour-rempart', type: tTour, wall: 'tour' },
      ],
    },
    on(ev: string, fn: (p: never) => void) {
      let s = abonnes.get(ev);
      if (!s) abonnes.set(ev, (s = new Set()));
      s.add(fn);
      return () => { s.delete(fn); };
    },
    seaRoutes: () => routes,
    enceintes: () => [enceinte],
    missions: () => missions,
  };

  return {
    sim: minimal as unknown as GameSim,
    cases: possedees.length,
    batiments: count,
    emettre,
    acheter(x, y, rayon) {
      const x0 = Math.max(0, x - rayon), y0 = Math.max(0, y - rayon), x1 = Math.min(N - 1, x + rayon), y1 = Math.min(N - 1, y + rayon);
      const liste: number[] = [];
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const i = yy * N + xx;
          if (terrain[i] === Terrain.Mer || world.guardOf[i]! >= 0) continue;
          tileFlags[i] = tileFlags[i]! | TileFlag.Owned | TileFlag.Revealed;
          liste.push(i);
        }
      }
      reveler(liste, 6);
      emettre('tilesChanged', { x0: Math.max(0, x0 - 6), y0: Math.max(0, y0 - 6), x1: Math.min(N - 1, x1 + 6), y1: Math.min(N - 1, y1 + 6) });
    },
  };
}
