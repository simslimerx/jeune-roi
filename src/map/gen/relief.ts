/** Forme des terres (continent, îles) et altitude (chaînes de montagnes, piémonts). */
import type { Rng } from '../../contracts';
import { Bruit, MondeRefuse, N, T, borner, composantes, direction, distanceA, entier, entre, melanger } from './outils';

/** Part visée de la carte pour le continent du départ (règle : au moins 55 %). */
const PART_CONTINENT = 0.572;
const PART_CONTINENT_MAX = 0.635;

export interface Terres {
  /** 0 mer, 1 continent, 2 île. */
  terre: Uint8Array;
  /** Distance à la mer (0 en mer). */
  dMer: Float32Array;
  /** Îles posées volontairement : centre et rayon. */
  iles: { x: number; y: number; r: number }[];
}

const bord = (x: number, y: number): number => Math.min(x, y, T - 1 - x, T - 1 - y);

export function construireTerres(alea: Rng, graine: number): Terres {
  const forme = champContinent(alea, graine);
  const terre = seuilContinent(forme);
  const iles = poserIles(alea, graine, terre);

  // Mers fermées : comblées (la mer reste d'un seul tenant, ouverte sur le bord de la carte).
  const mer = new Uint8Array(N);
  for (let i = 0; i < N; i++) mer[i] = terre[i] ? 0 : 1;
  const cm = composantes(mer, false);
  const ocean = cm.num[0];
  for (let i = 0; i < N; i++) if (mer[i] && cm.num[i] !== ocean) terre[i] = 3;
  // Poussières de terre retirées, puis étiquetage définitif.
  const ct = composantes(terre, false);
  for (let i = 0; i < N; i++) {
    const c = ct.num[i];
    terre[i] = c === 0 || ct.tailles[c] < 14 ? 0 : c === 1 ? 1 : 2;
  }
  for (let i = 0; i < N; i++) mer[i] = terre[i] ? 0 : 1;
  return { terre, dMer: distanceA(mer), iles };
}

/** Champ « éloignement du cœur du continent » : petit = terre. */
function champContinent(alea: Rng, graine: number): Float32Array {
  const b1 = new Bruit(melanger(graine, 11));
  const b2 = new Bruit(melanger(graine, 12));
  const b3 = new Bruit(melanger(graine, 13));
  const f = new Float32Array(N);
  const cx = T / 2 + entre(alea, -14, 14);
  const cy = T / 2 + entre(alea, -14, 14);
  const [ux, uy] = direction(alea);
  const etire = entre(alea, 1.02, 1.2);
  const vx = 0.8; // rotation 3-4-5
  const vy = 0.6;

  // Golfes : entailles sinueuses du large vers l'intérieur.
  const golfe = new Float32Array(N);
  const nb = entier(alea, 3, 4);
  const dirs: [number, number][] = [];
  for (let essai = 0; dirs.length < nb && essai < 60; essai++) {
    const d = direction(alea);
    if (dirs.every((e) => e[0] * d[0] + e[1] * d[1] < 0.35)) dirs.push(d);
  }
  for (const [dx0, dy0] of dirs) {
    let x = cx + dx0 * 360;
    let y = cy + dy0 * 360;
    let dx = -dx0;
    let dy = -dy0;
    const longueur = entre(alea, 130, 215);
    const large = entre(alea, 26, 44);
    let courbe = entre(alea, -0.02, 0.02);
    for (let s = 0; s < longueur; s += 5) {
      courbe = borner(courbe + entre(alea, -0.02, 0.02), -0.06, 0.06);
      const nx = dx - dy * courbe;
      const ny = dy + dx * courbe;
      const n = Math.sqrt(nx * nx + ny * ny);
      dx = nx / n;
      dy = ny / n;
      x += dx * 5;
      y += dy * 5;
      const w = large * (1 - 0.6 * (s / longueur));
      tamponner(golfe, x, y, w * 1.7, (d) => 0.75 * (1 - d / (w * 1.7)));
    }
  }

  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      const wx = x + 46 * b2.fbm(x / 95, y / 95, 3);
      const wy = y + 46 * b2.fbm(x / 95 + 50, y / 95 + 50, 3);
      const px = wx - cx;
      const py = wy - cy;
      const u = (px * ux + py * uy) / etire;
      const v = (-px * uy + py * ux) * etire;
      const rond = Math.sqrt(u * u + v * v);
      const carre = Math.max(Math.abs(px), Math.abs(py));
      const gx = borner(Math.round(wx), 0, T - 1);
      const gy = borner(Math.round(wy), 0, T - 1);
      let q = (0.72 * rond + 0.28 * carre) / 300;
      // Bruits lus dans un repère tourné : pas de côtes alignées sur la grille.
      const rx = x * vx + y * vy;
      const ry = -x * vy + y * vx;
      q += 0.6 * b1.fbm(rx / 190, ry / 190, 3) + 0.3 * b3.fbm(rx / 58, ry / 58, 5);
      q += golfe[gy * T + gx];
      // Le cadre repousse la terre, à une distance qui ondule : aucune côte rectiligne.
      const b = bord(x, y);
      const marge = 58 + 75 * b2.fbm(x / 62 + 90, y / 62 - 30, 3);
      if (b < marge) q += ((marge - b) / 45) * ((marge - b) / 45) * 0.9;
      f[i] = b < 9 ? 1e6 : q;
    }
  }
  return f;
}

/** Ajoute (par maximum) un disque de profil g(distance) autour d'un point. */
function tamponner(champ: Float32Array, cx: number, cy: number, rayon: number, g: (d: number) => number): void {
  const x0 = Math.max(0, Math.ceil(cx - rayon));
  const x1 = Math.min(T - 1, Math.floor(cx + rayon));
  const y0 = Math.max(0, Math.ceil(cy - rayon));
  const y1 = Math.min(T - 1, Math.floor(cy + rayon));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 > rayon * rayon) continue;
      const v = g(Math.sqrt(d2));
      const i = y * T + x;
      if (v > champ[i]) champ[i] = v;
    }
  }
}

/** Cherche le niveau de la mer qui donne au continent central la superficie voulue. */
function seuilContinent(f: Float32Array): Uint8Array {
  const masque = new Uint8Array(N);
  const file = new Int32Array(N);
  const centre = (T >> 1) * T + (T >> 1);
  const aire = (seuil: number): number => {
    masque.fill(0);
    if (f[centre] >= seuil) return 0;
    let h = 0;
    let n = 0;
    file[h++] = centre;
    masque[centre] = 1;
    while (n < h) {
      const c = file[n++];
      // Le bord de la carte est toujours en mer : pas de test de débordement.
      for (let k = 0; k < 4; k++) {
        const j = k === 0 ? c - 1 : k === 1 ? c + 1 : k === 2 ? c - T : c + T;
        if (!masque[j] && f[j] < seuil) {
          masque[j] = 1;
          file[h++] = j;
        }
      }
    }
    return n;
  };
  let bas = f[centre];
  let haut = 3;
  for (let k = 0; k < 16; k++) {
    const m = (bas + haut) / 2;
    if (aire(m) >= PART_CONTINENT * N) haut = m;
    else bas = m;
  }
  if (aire(haut) > PART_CONTINENT_MAX * N) throw new MondeRefuse('continent trop grand');
  // Les morceaux détachés au même niveau forment des îles naturelles près des côtes.
  for (let i = 0; i < N; i++) if (!masque[i] && f[i] < haut) masque[i] = 2;
  return masque;
}

function poserIles(alea: Rng, graine: number, terre: Uint8Array): { x: number; y: number; r: number }[] {
  const b = new Bruit(melanger(graine, 21));
  const d = distanceA(terre);
  const pris = new Uint8Array(N); // cases à moins de 5 cases d'une île déjà posée
  const iles: { x: number; y: number; r: number }[] = [];
  const tailles: number[] = [];
  for (let k = 0; k < 3; k++) tailles.push(entre(alea, 46, 58));
  for (let k = 0; k < 9; k++) tailles.push(entre(alea, 16, 29));
  for (let k = 0; k < 16; k++) tailles.push(entre(alea, 4, 8));

  for (const voulu of tailles) {
    let r = voulu;
    let place: [number, number] | null = null;
    for (let essai = 0; essai < 900; essai++) {
      if (essai % 60 === 59) r *= 0.95;
      const x = entier(alea, 12, T - 13);
      const y = entier(alea, 12, T - 13);
      const g = r > 30;
      if (d[y * T + x] < r * (g ? 0.62 : 0.8) + 6 || bord(x, y) < r * 0.72 + 9) continue;
      const libre = iles.every((o) => {
        const e = Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y));
        return e > (o.r + r) * (o.r > 30 && g ? 2.2 : 1.05) + 4;
      });
      if (libre) {
        place = [x, y];
        break;
      }
    }
    if (!place) continue;
    const [cx, cy] = place;
    const [ux, uy] = direction(alea);
    const etire = entre(alea, 1, 1.4);
    const dec = entre(alea, 0, 200);
    const ech = Math.max(6, r * 0.95);
    const cases: number[] = [];
    const R = Math.ceil(r * 2);
    for (let y = Math.max(8, cy - R); y <= Math.min(T - 9, cy + R); y++) {
      for (let x = Math.max(8, cx - R); x <= Math.min(T - 9, cx + R); x++) {
        const i = y * T + x;
        if (d[i] < 6 || pris[i] || terre[i]) continue;
        const u = ((x - cx) * ux + (y - cy) * uy) / etire;
        const v = (-(x - cx) * uy + (y - cy) * ux) * etire;
        let q = Math.sqrt(u * u + v * v) / r + 1.15 * b.fbm(u / ech + dec, v / ech - dec, 5);
        const bb = bord(x, y);
        if (bb < 18) q += (18 - bb) * 0.06;
        if (q < 0.95) cases.push(i);
      }
    }
    for (const i of cases) terre[i] = 2;
    for (const i of cases) {
      const x = i % T;
      const y = (i - x) / T;
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) pris[(y + dy) * T + x + dx] = 1;
    }
    iles.push({ x: cx, y: cy, r });
  }
  return iles;
}

export interface Relief {
  /** Altitude (mer = 0). */
  alt: Float32Array;
  /** Force montagneuse, environ 0..1,3. */
  mont: Float32Array;
}

/** Trace les chaînes de montagnes puis en déduit l'altitude. */
export function construireRelief(alea: Rng, graine: number, t: Terres): Relief {
  const { terre, dMer } = t;
  const crete = new Float32Array(N);
  const reperes: [number, number][] = []; // points des lignes de crête déjà tracées
  const dec = (x: number, y: number): number => Math.round(y) * T + Math.round(x);
  const enTerre = (x: number, y: number, marge: number): boolean =>
    x > 5 && y > 5 && x < T - 6 && y < T - 6 && dMer[dec(x, y)] > marge;

  const tracer = (
    x: number, y: number, dx: number, dy: number,
    longueur: number, large: number, force: number, marge: number, contreforts: boolean, ecart: number, avant: number,
  ): number => {
    let courbe = 0;
    let depuis = entre(alea, 8, 20);
    let s = 0;
    for (; s < longueur; s += 3) {
      if (!enTerre(x, y, marge)) break;
      if (ecart > 0) {
        let proche = false;
        for (let k = 0; k < avant; k++) {
          const e = (reperes[k][0] - x) * (reperes[k][0] - x) + (reperes[k][1] - y) * (reperes[k][1] - y);
          if (e < ecart * ecart) proche = true;
        }
        if (proche) break;
      }
      const fin = Math.min(1, (longueur - s) / (longueur * 0.45) + 0.25);
      const w = large * (0.65 + 0.35 * fin) * entre(alea, 0.82, 1.18);
      const f = force * (0.6 + 0.4 * fin) * entre(alea, 0.9, 1.06);
      tamponner(crete, x, y, w * 5, (d) => {
        const q = d / w;
        return f * (1 / (1 + q * q) - 0.0385);
      });
      if (contreforts) {
        reperes.push([x, y]);
        depuis -= 3;
        if (depuis <= 0) {
          depuis = entre(alea, 14, 30);
          const cote = alea() < 0.5 ? 1 : -1;
          const k = entre(alea, 0.25, 0.8);
          const vx = -dy * cote + dx * k;
          const vy = dx * cote + dy * k;
          const n = Math.sqrt(vx * vx + vy * vy);
          tracer(x, y, vx / n, vy / n, entre(alea, 18, 48), large * 0.55, force * 0.86, 5, false, 0, 0);
        }
      }
      courbe = borner(courbe * 0.94 + entre(alea, -0.022, 0.022), -0.09, 0.09);
      const nx = dx - dy * courbe;
      const ny = dy + dx * courbe;
      const n = Math.sqrt(nx * nx + ny * ny);
      dx = nx / n;
      dy = ny / n;
      x += dx * 3;
      y += dy * 3;
    }
    return s;
  };

  /** Chaîne complète : deux demi-tracés à partir d'un point. */
  const chaine = (x: number, y: number, dx: number, dy: number, longueur: number, large: number, force: number, marge: number, ecart: number): void => {
    const avant = reperes.length;
    const part = entre(alea, 0.4, 0.6);
    tracer(x, y, dx, dy, longueur * part, large, force, marge, true, ecart, avant);
    tracer(x, y, -dx, -dy, longueur * (1 - part), large, force, marge, true, ecart, avant);
  };

  // 1. Une chaîne passe à portée du départ (centre de la carte).
  {
    const [ox, oy] = direction(alea);
    const e = entre(alea, 56, 72);
    const s = alea() < 0.5 ? 1 : -1;
    chaine(T / 2 + ox * e, T / 2 + oy * e, -oy * s, ox * s, entre(alea, 190, 270), entre(alea, 9, 11), 1, 26, 0);
  }
  // 2. Les autres chaînes du continent, loin les unes des autres.
  const nbChaines = entier(alea, 5, 6);
  for (let k = 0; k < nbChaines; k++) {
    for (let essai = 0; essai < 400; essai++) {
      const x = entier(alea, 40, T - 41);
      const y = entier(alea, 40, T - 41);
      if (terre[y * T + x] !== 1 || dMer[y * T + x] < 30) continue;
      const mini = essai < 200 ? 105 : 80;
      const pc = (x - T / 2) * (x - T / 2) + (y - T / 2) * (y - T / 2);
      if (pc < 100 * 100) continue;
      if (!reperes.every((p) => (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y) > mini * mini)) continue;
      const [dx, dy] = direction(alea);
      chaine(x, y, dx, dy, entre(alea, 110, 260), entre(alea, 8, 12), entre(alea, 0.9, 1.05), 20, 52);
      break;
    }
  }
  // 3. Îles : une arête centrale sur les grandes, un sommet sur certaines moyennes.
  for (const ile of t.iles) {
    if (ile.r < 14) continue;
    const grande = ile.r > 30;
    if (!grande && alea() < 0.3) continue;
    // Point le plus à l'intérieur de l'île.
    let bx = ile.x;
    let by = ile.y;
    let bd = 0;
    const R = Math.ceil(ile.r);
    for (let y = Math.max(0, ile.y - R); y <= Math.min(T - 1, ile.y + R); y++) {
      for (let x = Math.max(0, ile.x - R); x <= Math.min(T - 1, ile.x + R); x++) {
        if (terre[y * T + x] === 2 && dMer[y * T + x] > bd) {
          bd = dMer[y * T + x];
          bx = x;
          by = y;
        }
      }
    }
    if (bd < 6) continue;
    const [dx, dy] = direction(alea);
    chaine(bx, by, dx, dy, ile.r * (grande ? 1.7 : 1.2), grande ? entre(alea, 6, 8) : entre(alea, 3.5, 5), grande ? 1 : 0.95, grande ? 9 : 4, 0);
  }

  const bw = new Bruit(melanger(graine, 31));
  const br = new Bruit(melanger(graine, 32));
  const be = new Bruit(melanger(graine, 33));
  const alt = new Float32Array(N);
  const mont = new Float32Array(N);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      if (!terre[i]) continue;
      const sx = borner(x + 15 * bw.fbm(x / 24, y / 24, 3), 0, T - 1);
      const sy = borner(y + 15 * bw.fbm(x / 24 + 40, y / 24 + 40, 3), 0, T - 1);
      const c = crete[Math.round(sy) * T + Math.round(sx)];
      const arete = 1 - 2 * Math.abs(br.fbm(x / 26, y / 26, 3)); // bruit en crêtes
      const m = c * (0.5 + 0.55 * arete + 0.35 * be.fbm(x / 13, y / 13, 2));
      mont[i] = m;
      const dm = dMer[i];
      alt[i] = 0.02 + 0.3 * (dm / (dm + 70)) + 0.95 * m + 0.11 * be.fbm(x / 60, y / 60, 5) + 0.012 * br.val(x / 6.3, y / 6.3);
      if (alt[i] < 0.004) alt[i] = 0.004;
    }
  }
  return { alt, mont };
}
