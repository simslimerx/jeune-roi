/**
 * Outils de base du générateur : hasard, bruit, distances, tas, composantes.
 *
 * DÉTERMINISME ENTRE NAVIGATEURS : une partie sauvegardée ne contient que la
 * graine ; le monde doit donc être identique sur Chrome, Safari, Firefox et
 * Node. N'utiliser ici que + - * / Math.sqrt, floor, abs, min, max, imul, qui
 * sont exacts partout. JAMAIS Math.sin, cos, pow, exp, log, hypot, atan2 :
 * leur dernier bit dépend du moteur JavaScript.
 */
import { MAP_SIZE, TILE_COUNT } from '../../../contracts';
import type { Rng } from '../../../contracts';

export const T = MAP_SIZE;
export const N = TILE_COUNT;

/** mulberry32. */
export function creerAlea(graine: number): Rng {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mélange deux entiers en une graine 32 bits. */
export function melanger(a: number, b: number): number {
  let h = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ Math.imul((b + 0x7f4a7c15) >>> 0, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

export const entre = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export const entier = (r: Rng, a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
export const borner = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** Direction unitaire au hasard (par rejet, sans trigonométrie). */
export function direction(r: Rng): [number, number] {
  for (;;) {
    const x = r() * 2 - 1;
    const y = r() * 2 - 1;
    const d = x * x + y * y;
    if (d > 0.05 && d <= 1) {
      const s = Math.sqrt(d);
      return [x / s, y / s];
    }
  }
}

const DIAG = 0.7071067811865476;
const GX = [1, -1, 0, 0, DIAG, -DIAG, DIAG, -DIAG];
const GY = [0, 0, 1, -1, DIAG, DIAG, -DIAG, -DIAG];

/** Bruit de gradient 2D (Perlin), environ -0,7..0,7. */
export class Bruit {
  private p = new Uint8Array(512);
  constructor(graine: number) {
    const r = creerAlea(graine);
    const p = this.p;
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  }
  val(x: number, y: number): number {
    const p = this.p;
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const X = fx & 255;
    const Y = fy & 255;
    const u = x - fx;
    const v = y - fy;
    const su = u * u * u * (u * (u * 6 - 15) + 10);
    const sv = v * v * v * (v * (v * 6 - 15) + 10);
    const a = p[X] + Y;
    const b = p[X + 1] + Y;
    const g00 = p[a] & 7;
    const g10 = p[b] & 7;
    const g01 = p[a + 1] & 7;
    const g11 = p[b + 1] & 7;
    const n00 = GX[g00] * u + GY[g00] * v;
    const n10 = GX[g10] * (u - 1) + GY[g10] * v;
    const n01 = GX[g01] * u + GY[g01] * (v - 1);
    const n11 = GX[g11] * (u - 1) + GY[g11] * (v - 1);
    const h = n00 + su * (n10 - n00);
    const b2 = n01 + su * (n11 - n01);
    return h + sv * (b2 - h);
  }
  /** Bruit fractal, environ -0,6..0,6. */
  fbm(x: number, y: number, octaves: number): number {
    let s = 0;
    let a = 1;
    let n = 0;
    for (let o = 0; o < octaves; o++) {
      s += a * this.val(x, y);
      n += a;
      a *= 0.5;
      x = x * 2 + 17.37;
      y = y * 2 - 9.71;
    }
    return s / n;
  }
}

const INFINI = 1e12;
/** Distance euclidienne exacte de chaque case à la plus proche case où test[i] !== 0. */
export function distanceA(test: Uint8Array): Float32Array {
  const g = new Float32Array(N);
  const v = new Int32Array(T);
  const z = new Float64Array(T + 1);
  const f = new Float64Array(T);
  // Colonnes : distance verticale simple, au carré.
  for (let x = 0; x < T; x++) {
    let d = 1e5;
    for (let y = 0, i = x; y < T; y++, i += T) {
      d = test[i] ? 0 : d + 1;
      g[i] = d;
    }
    d = 1e5;
    for (let y = T - 1, i = (T - 1) * T + x; y >= 0; y--, i -= T) {
      d = test[i] ? 0 : d + 1;
      if (d < g[i]) g[i] = d;
    }
  }
  // Lignes : enveloppe inférieure de paraboles (Felzenszwalb).
  for (let y = 0; y < T; y++) {
    const o = y * T;
    for (let x = 0; x < T; x++) {
      const d = g[o + x];
      f[x] = d >= 9e4 ? INFINI : d * d;
    }
    let k = 0;
    v[0] = 0;
    z[0] = -INFINI;
    z[1] = INFINI;
    for (let q = 1; q < T; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
      while (k > 0 && s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INFINI;
    }
    k = 0;
    for (let x = 0; x < T; x++) {
      while (z[k + 1] < x) k++;
      const dx = x - v[k];
      const d2 = dx * dx + f[v[k]];
      g[o + x] = d2 >= INFINI ? 1e5 : Math.sqrt(d2);
    }
  }
  return g;
}

/** File de priorité minimale (clé flottante, valeur entière) ; égalités départagées par la valeur. */
export class Tas {
  private cles: Float64Array;
  private vals: Int32Array;
  taille = 0;
  constructor(capacite: number) {
    this.cles = new Float64Array(capacite + 1);
    this.vals = new Int32Array(capacite + 1);
  }
  ajouter(cle: number, val: number): void {
    const { cles, vals } = this;
    let i = this.taille++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cles[p] < cle || (cles[p] === cle && vals[p] < val)) break;
      cles[i] = cles[p];
      vals[i] = vals[p];
      i = p;
    }
    cles[i] = cle;
    vals[i] = val;
  }
  retirer(): number {
    const { cles, vals } = this;
    const res = vals[0];
    const n = --this.taille;
    const cle = cles[n];
    const val = vals[n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && (cles[c + 1] < cles[c] || (cles[c + 1] === cles[c] && vals[c + 1] < vals[c]))) c++;
      if (cles[c] > cle || (cles[c] === cle && vals[c] > val)) break;
      cles[i] = cles[c];
      vals[i] = vals[c];
      i = c;
    }
    cles[i] = cle;
    vals[i] = val;
    return res;
  }
}

const pile = /* @__PURE__ */ new Int32Array(N);
export interface Composantes {
  /** 0 = hors classe, sinon numéro 1.. par taille décroissante. */
  num: Uint16Array;
  /** tailles[numero] ; tailles[0] = 0. */
  tailles: number[];
}
/** Composantes connexes des cases où classe[i] !== 0. */
export function composantes(classe: Uint8Array, huit: boolean): Composantes {
  const brut = new Int32Array(N);
  const tailles: number[] = [0];
  for (let s = 0; s < N; s++) {
    if (!classe[s] || brut[s]) continue;
    const id = tailles.length;
    let n = 0;
    let h = 0;
    pile[h++] = s;
    brut[s] = id;
    while (h > 0) {
      const c = pile[--h];
      n++;
      const x = c % T;
      const y = (c - x) / T;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= T) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || (!huit && dx !== 0 && dy !== 0)) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= T) continue;
          const j = yy * T + xx;
          if (classe[j] && !brut[j]) {
            brut[j] = id;
            pile[h++] = j;
          }
        }
      }
    }
    tailles.push(n);
  }
  const ordre = tailles.map((_, i) => i).slice(1);
  ordre.sort((a, b) => tailles[b] - tailles[a] || a - b);
  const nouveau = new Int32Array(tailles.length);
  ordre.forEach((a, r) => (nouveau[a] = r + 1));
  const num = new Uint16Array(N);
  for (let i = 0; i < N; i++) num[i] = nouveau[brut[i]];
  return { num, tailles: [0, ...ordre.map((a) => tailles[a])] };
}

/** Seuil au-dessus duquel se trouve la part `part` (0..1) des valeurs retenues. */
export function seuilHaut(val: Float32Array, retenu: (i: number) => boolean, part: number): number {
  const ech: number[] = [];
  for (let i = 0; i < N; i += 5) if (retenu(i)) ech.push(val[i]);
  if (ech.length === 0) return Infinity;
  const t = Float32Array.from(ech).sort();
  return t[borner(Math.floor(t.length * (1 - part)), 0, t.length - 1)];
}

/** Échec d'une contrainte du générateur : on recommence avec une graine dérivée. */
export class MondeRefuse extends Error {}
