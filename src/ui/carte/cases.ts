/** Lecture de la carte pour les outils : zone visible, frontière, chemins. */
import { Deposit, MAP_SIZE, Terrain, TileFlag } from '../../contracts';
import type { Contexte } from '../contexte';

const N = MAP_SIZE;
export const xDe = (i: number): number => i % N;
export const yDe = (i: number): number => (i / N) | 0;
export const caseDe = (x: number, y: number): number => y * N + x;

export const possedee = (c: Contexte, i: number): boolean => (c.sim.state.tileFlags[i]! & TileFlag.Owned) !== 0;
export const revelee = (c: Contexte, i: number): boolean => (c.sim.state.tileFlags[i]! & TileFlag.Revealed) !== 0;

/** Rectangle de cases à l'écran, avec une marge. */
export function rectVisible(c: Contexte, marge = 2): { x0: number; y0: number; x1: number; y1: number } {
  const { x, y, zoom } = c.vue.camera;
  const l = c.conteneur.clientWidth / zoom / 2 + marge;
  const h = c.conteneur.clientHeight / zoom / 2 + marge;
  return {
    x0: Math.max(0, Math.floor(x - l)), x1: Math.min(N - 1, Math.ceil(x + l)),
    y0: Math.max(0, Math.floor(y - h)), y1: Math.min(N - 1, Math.ceil(y + h)),
  };
}

/** En dessous de ce zoom, surligner case par case n'a plus de sens. */
export const ZOOM_DETAIL = 5;

function parcourir(c: Contexte, fn: (i: number, f: number) => void): void {
  if (c.vue.camera.zoom < ZOOM_DETAIL) return;
  const r = rectVisible(c);
  const f = c.sim.state.tileFlags;
  for (let y = r.y0; y <= r.y1; y++) for (let i = y * N + r.x0; i <= y * N + r.x1; i++) fn(i, f[i]!);
}

function touche(f: Uint8Array, i: number): boolean {
  const x = i % N;
  const O = TileFlag.Owned;
  return ((x > 0 ? f[i - 1]! : 0) | (x < N - 1 ? f[i + 1]! : 0) | (f[i - N] ?? 0) | (f[i + N] ?? 0) & O) & O ? true : false;
}

/** Cases achetables à l'écran, et celles qui ne manquent que d'or. */
export function frontiere(c: Contexte): { achetables: number[]; cheres: number[] } {
  const achetables: number[] = [], cheres: number[] = [];
  const flags = c.sim.state.tileFlags;
  parcourir(c, (i, f) => {
    if (f & TileFlag.Owned || !(f & TileFlag.Revealed) || !touche(flags, i)) return;
    const r = c.sim.canBuyTile(i);
    if (r.ok) achetables.push(i);
    else if (r.reason === 'or') cheres.push(i);
  });
  return { achetables, cheres };
}

/** Cases à l'écran où ce bâtiment peut se poser (l'or ne compte pas : le bandeau le dit). */
export function emplacements(c: Contexte, type: number): number[] {
  const l: number[] = [];
  parcourir(c, (i, f) => {
    if (!(f & TileFlag.Owned)) return;
    const r = c.sim.canBuild(type, i);
    if (r.ok || r.reason === 'or') l.push(i);
  });
  return l;
}

/** Le terrain, le gisement et l'eau de cette case conviennent-ils, qu'elle soit à nous ou non ? */
export function convient(c: Contexte, type: number, i: number): boolean {
  const d = c.sim.data.buildings[type]!;
  const { terrain, deposit, siteAt, guardOf } = c.monde;
  if (!d.terrains.includes(terrain[i]!)) return false;
  if (d.deposit !== Deposit.Aucun && !d.depositOptional && deposit[i] !== d.deposit) return false;
  if (siteAt[i]! >= 0 || guardOf[i]! >= 0) return false;
  if (!d.needsWater && !d.needsNavigable) return true;
  const x = xDe(i), y = yDe(i);
  for (let b = Math.max(0, y - 1); b <= Math.min(N - 1, y + 1); b++) {
    for (let a = Math.max(0, x - 1); a <= Math.min(N - 1, x + 1); a++) {
      const t = terrain[caseDe(a, b)]!;
      if (t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve || (d.needsWater && !d.needsNavigable && t === Terrain.Riviere)) return true;
    }
  }
  return false;
}

/** Cases dévoilées à l'écran, pas encore à nous, qui conviendraient à ce bâtiment. */
export function emplacementsAAcheter(c: Contexte, type: number): number[] {
  const l: number[] = [];
  parcourir(c, (i, f) => {
    if (!(f & TileFlag.Owned) && f & TileFlag.Revealed && convient(c, type, i)) l.push(i);
  });
  return l;
}

/** Case qui conviendrait à ce bâtiment, la plus proche du château, vue ou encore sous le brouillard. */
export function plusProche(c: Contexte, type: number, rayon = 60): { tile: number; vue: boolean } | null {
  const { startX: cx, startY: cy } = c.monde;
  const mieux = { vue: -1, cachee: -1 };
  let dv = Infinity, dc = Infinity;
  for (let y = Math.max(0, cy - rayon); y <= Math.min(N - 1, cy + rayon); y++) {
    for (let x = Math.max(0, cx - rayon); x <= Math.min(N - 1, cx + rayon); x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      const i = caseDe(x, y);
      const vue = revelee(c, i);
      if (d >= (vue ? dv : dc) || c.sim.state.buildingAt[i]! >= 0 || !convient(c, type, i)) continue;
      if (vue) { dv = d; mieux.vue = i; } else { dc = d; mieux.cachee = i; }
    }
  }
  return mieux.vue >= 0 ? { tile: mieux.vue, vue: true } : mieux.cachee >= 0 ? { tile: mieux.cachee, vue: false } : null;
}

/** Direction depuis le château : 0 = est, puis dans le sens des aiguilles d'une montre par huitièmes de tour. */
export function secteur(c: Contexte, i: number): number {
  return (Math.round(Math.atan2(yDe(i) - c.monde.startY, xDe(i) - c.monde.startX) / (Math.PI / 4)) + 8) % 8;
}

/** Cases dévoilées à acheter pour rejoindre `cible` depuis le domaine (la plus courte suite), ou null. */
export function cheminVers(c: Contexte, cible: number, max = 40): number[] | null {
  const f = c.sim.state.tileFlags;
  const { terrain, guardOf } = c.monde;
  const libre = (i: number): boolean =>
    (f[i]! & TileFlag.Revealed) !== 0 && terrain[i] !== Terrain.Mer && !(guardOf[i]! >= 0 && c.sim.state.siteState[guardOf[i]!]! < 2);
  if (f[cible]! & TileFlag.Owned || !libre(cible)) return null;
  const vient = new Map<number, number>([[cible, -1]]);
  let bord = [cible];
  for (let d = 0; d < max && bord.length; d++) {
    const suite: number[] = [];
    for (const i of bord) {
      if (touche(f, i)) {
        const l: number[] = [];
        for (let k = i; k >= 0; k = vient.get(k)!) l.push(k);
        return l;
      }
      const x = i % N;
      for (const v of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
        if (v < 0 || v >= N * N || vient.has(v) || !libre(v)) continue;
        vient.set(v, i);
        suite.push(v);
      }
    }
    bord = suite;
  }
  return null;
}
