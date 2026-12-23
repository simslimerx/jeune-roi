/** Gisements en grappes, sur les terrains qui leur conviennent. */
import { Deposit, Terrain } from '../../../contracts';
import type { Rng } from '../../../contracts';
import { N, T, entier } from './outils';

interface Regle {
  dep: Deposit;
  /** Grappes sur l'ensemble de la carte, taille mini et maxi, écart minimal entre grappes du même type. */
  nb: number;
  min: number;
  max: number;
  ecart: number;
  terrains: Terrain[];
}

const M = Terrain.Montagne;
const C = Terrain.Colline;
const REGLES: Regle[] = [
  { dep: Deposit.Fer, nb: 85, min: 7, max: 16, ecart: 17, terrains: [M, C] },
  { dep: Deposit.Charbon, nb: 85, min: 7, max: 16, ecart: 17, terrains: [M, C] },
  { dep: Deposit.Pierre, nb: 95, min: 7, max: 15, ecart: 18, terrains: [C, M] },
  { dep: Deposit.Argile, nb: 85, min: 6, max: 14, ecart: 18, terrains: [Terrain.Plaine, Terrain.Prairie, Terrain.Marais] },
  { dep: Deposit.Sel, nb: 60, min: 6, max: 12, ecart: 24, terrains: [Terrain.Cote] },
  { dep: Deposit.Sel, nb: 28, min: 5, max: 10, ecart: 40, terrains: [C, Terrain.Plaine] },
  { dep: Deposit.Argent, nb: 32, min: 5, max: 9, ecart: 28, terrains: [M] },
  { dep: Deposit.Gemmes, nb: 26, min: 4, max: 8, ecart: 34, terrains: [M, C] },
  { dep: Deposit.Diamants, nb: 9, min: 3, max: 5, ecart: 70, terrains: [M] },
];

/** Rayon autour du départ laissé sans gisement (place du château et des premières cases). */
const CLAIRIERE = 3;

export function poserGisements(
  alea: Rng, terrain: Uint8Array, landmass: Uint16Array, tailles: number[], sx: number, sy: number,
): Uint8Array {
  const depot = new Uint8Array(N);
  const libre = (i: number, terrains: Terrain[]): boolean => {
    if (depot[i] !== 0 || !terrains.includes(terrain[i])) return false;
    const x = i % T;
    const y = (i - x) / T;
    return (x - sx) * (x - sx) + (y - sy) * (y - sy) > CLAIRIERE * CLAIRIERE;
  };
  /** Fait pousser une grappe compacte ; retourne sa taille. */
  const grappe = (dep: Deposit, centre: number, taille: number, terrains: Terrain[]): number => {
    if (!libre(centre, terrains)) return 0;
    const front = [centre];
    let n = 0;
    while (n < taille && front.length > 0) {
      // Pioche plutôt parmi les plus anciennes cases du front : la grappe reste ramassée.
      const k = Math.floor(alea() * alea() * front.length);
      const c = front[k];
      front[k] = front[front.length - 1];
      front.pop();
      if (!libre(c, terrains)) continue;
      depot[c] = dep;
      n++;
      const x = c % T;
      for (const j of [c - 1, c + 1, c - T, c + T, c - T - 1, c - T + 1, c + T - 1, c + T + 1]) {
        if (Math.abs((j % T) - x) <= 1 && j >= 0 && j < N && libre(j, terrains)) front.push(j);
      }
    }
    return n;
  };

  // Cases par terrain, pour tirer directement au bon endroit.
  const par: number[][] = [];
  for (let k = 0; k < 16; k++) par.push([]);
  const parIle = new Map<number, number[]>();
  for (let i = 0; i < N; i++) {
    const te = terrain[i];
    if (te === Terrain.Mer) continue;
    par[te].push(i);
    const lm = landmass[i];
    if (lm > 1 && tailles[lm] >= 120 && te !== Terrain.Lac && te !== Terrain.Riviere && te !== Terrain.Fleuve) {
      let l = parIle.get(lm);
      if (!l) parIle.set(lm, (l = []));
      l.push(i);
    }
  }

  // 1. Autour du départ : chaque ressource minière de base à distance raisonnable.
  const pres: [Deposit, number, number, Terrain[]][] = [
    [Deposit.Pierre, 26, 9, [C, M]],
    [Deposit.Argile, 34, 9, [Terrain.Plaine, Terrain.Prairie, Terrain.Marais]],
    [Deposit.Charbon, 64, 11, [M, C]],
    [Deposit.Fer, 64, 11, [M, C]],
    [Deposit.Sel, 75, 8, [C, Terrain.Plaine]],
  ];
  for (const [dep, dmax, taille, terrains] of pres) {
    for (let essai = 0; essai < 4000; essai++) {
      const x = entier(alea, sx - dmax, sx + dmax);
      const y = entier(alea, sy - dmax, sy + dmax);
      const d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      const dmin = dmax * 0.35;
      if (d2 > (dmax - 3) * (dmax - 3) || d2 < dmin * dmin) continue;
      if (grappe(dep, y * T + x, taille, terrains) > 0) break;
    }
  }

  // 2. Sur toute la carte.
  for (const r of REGLES) {
    const centres: number[] = [];
    let total = 0;
    for (const te of r.terrains) total += par[te].length;
    if (total === 0) continue;
    for (let essai = 0; essai < r.nb * 40 && centres.length < r.nb; essai++) {
      let k = Math.floor(alea() * total);
      let c = -1;
      for (const te of r.terrains) {
        if (k < par[te].length) {
          c = par[te][k];
          break;
        }
        k -= par[te].length;
      }
      const x = c % T;
      const y = (c - x) / T;
      const e2 = r.ecart * r.ecart;
      if (!centres.every((o) => ((o % T) - x) * ((o % T) - x) + (Math.floor(o / T) - y) * (Math.floor(o / T) - y) >= e2)) continue;
      if (grappe(r.dep, c, entier(alea, r.min, r.max), r.terrains) > 0) centres.push(c);
    }
  }

  // 3. Les îles valent le voyage : chacune a au moins deux sortes de gisements.
  const ilesTriees = [...parIle.keys()].sort((a, b) => a - b);
  let diamants = 0;
  for (const lm of ilesTriees) {
    const cases = parIle.get(lm)!;
    const relief = cases.filter((i) => terrain[i] === M || terrain[i] === C);
    const presents = new Set<number>();
    for (const i of cases) if (depot[i]) presents.add(depot[i]);
    const menu: [Deposit, Terrain[]][] = [
      [Deposit.Gemmes, [M, C]],
      [Deposit.Fer, [M, C]],
      [Deposit.Charbon, [M, C]],
      [Deposit.Argent, [M]],
      [Deposit.Pierre, [C, M]],
      [Deposit.Argile, [Terrain.Plaine, Terrain.Prairie, Terrain.Marais, Terrain.Foret]],
      [Deposit.Sel, [Terrain.Cote]],
    ];
    const but = cases.length > 2500 ? 5 : cases.length > 600 ? 3 : 2;
    for (let essai = 0; essai < 60 && presents.size < but; essai++) {
      const [dep, terrains] = menu[Math.floor(alea() * menu.length)];
      if (presents.has(dep)) continue;
      const c = cases[Math.floor(alea() * cases.length)];
      if (grappe(dep, c, entier(alea, 4, 9), terrains) > 0) presents.add(dep);
    }
    // Diamants sur quatre îles au plus.
    if (diamants < 4 && !presents.has(Deposit.Diamants) && (alea() < 0.45 || ilesTriees.length < 6)) {
      const ou = relief.length > 8 ? relief : cases;
      const tous = [M, C, Terrain.Plaine, Terrain.Prairie, Terrain.Foret];
      for (let essai = 0; essai < 40; essai++) {
        if (grappe(Deposit.Diamants, ou[Math.floor(alea() * ou.length)], entier(alea, 3, 5), tous) > 0) {
          diamants++;
          break;
        }
      }
    }
  }
  return depot;
}
