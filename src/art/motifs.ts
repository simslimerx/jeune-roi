// Motifs 'm.<terrain>.<v>' : objets du paysage sur fond transparent, plus grands que la
// case, ancrés au sol en bas au centre, semés par le rendu avec un décalage.
import { Terrain } from '../contracts';
import { SC, cercle, chemin, contour, doux, eclaire, ellipse, fonce, hasard, horizontal, image, lineaire, mel, n, ombreSol, poly, rond, tache, trait, vertical, type Famille, type Pt, type Rng } from './outils';

// ── Végétation ──

const TRONC = '#6d4a2d';

const tronc = (x: number, y: number, h: number, l: number): string =>
  chemin(`M${n(x - l)} ${n(y)}Q${n(x - l * 0.45)} ${n(y - h * 0.3)} ${n(x - l * 0.4)} ${n(y - h)}H${n(x + l * 0.4)}Q${n(x + l * 0.45)} ${n(y - h * 0.3)} ${n(x + l)} ${n(y)}Q${n(x)} ${n(y + l * 0.5)} ${n(x - l)} ${n(y)}Z`,
    horizontal([0, eclaire(TRONC, 0.25)], [0.45, TRONC], [1, fonce(TRONC, 0.45)]), `stroke="${contour(TRONC)}" stroke-width=".8"`);

/** Masse de feuillage en touffes : ombre, corps, lumière, puis quelques feuilles. */
export function feuillage(x: number, y: number, rx: number, ry: number, c: string, r: Rng): string {
  const m = Math.min(rx, ry);
  const nuage = (nb: number, dist: number, t: number, dx: number, dy: number): string => {
    let d = '';
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * 2 * Math.PI + r() * 0.5;
      const k = dist * (0.75 + r() * 0.4);
      d += rond(x + dx * rx + Math.cos(a) * rx * k, y + dy * ry + Math.sin(a) * ry * k, m * t * (0.8 + r() * 0.45));
    }
    return d;
  };
  const bord = nuage(10, 0.66, 0.36, 0, 0) + rond(x, y, m * 0.75);
  let s =
    `<path d="${bord}" fill="${contour(c)}" stroke="${contour(c)}" stroke-width="1.5"/><path d="${bord}" fill="${fonce(c, 0.3)}"/>` +
    `<path d="${nuage(9, 0.52, 0.34, -0.08, -0.12) + rond(x - rx * 0.1, y - ry * 0.12, m * 0.5)}" fill="${c}"/>` +
    `<path d="${nuage(7, 0.4, 0.24, -0.24, -0.32)}" fill="${eclaire(c, 0.17)}"/><path d="${nuage(5, 0.28, 0.14, -0.34, -0.46)}" fill="${eclaire(c, 0.36)}"/>`;
  let clair = '', sombre = '';
  for (let i = 0; i < 12; i++) {
    const a = r() * 2 * Math.PI, k = 0.3 + r() * 0.5;
    const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k;
    const q = `M${n(x + px)} ${n(y + py)}q1 -1.4 2.2 -.2`;
    if (px + py < 0) clair += q; else sombre += q;
  }
  return s + trait(clair, eclaire(c, 0.42), 0.8) + trait(sombre, fonce(c, 0.5), 0.8);
}

export const feuillu = (x: number, y: number, h: number, c: string, r: Rng): string =>
  ombreSol(x + 3, y, h * 0.36, h * 0.1, 0.55) + tronc(x, y, h * 0.5, h * 0.055 + 0.6) + feuillage(x, y - h * 0.64, h * 0.29, h * 0.34, c, r);

export function sapin(x: number, y: number, h: number, c: string, r: Rng): string {
  let s = ombreSol(x + 3, y, h * 0.3, h * 0.09, 0.55) + tronc(x, y, h * 0.25, h * 0.04 + 0.6);
  const nb = 5;
  for (let i = 0; i < nb; i++) {
    const f = i / (nb - 1);
    const bas = y - h * 0.13 - f * h * 0.6;
    const l = h * (0.25 - f * 0.155);
    // Bord inférieur en branches tombantes.
    const p: Pt[] = [[x, bas - h * (0.3 - f * 0.04)]];
    for (let k = 0; k <= 6; k++) {
      const u = -1 + k / 3;
      p.push([x + u * l * (0.95 + r() * 0.1), bas + (k % 2 ? -h * 0.03 : h * 0.012) + Math.abs(u) * h * 0.02 + (r() - 0.5) * 0.8]);
    }
    s += poly(p, horizontal([0, eclaire(c, 0.22)], [0.42, c], [1, fonce(c, 0.45)]), `stroke="${contour(c)}" stroke-width=".8" stroke-linejoin="round"`);
    s += trait(`M${n(x - l * 0.2)} ${n(bas - h * 0.13)}l${n(-l * 0.4)} ${n(h * 0.09)}M${n(x - l * 0.05)} ${n(bas - h * 0.09)}l${n(-l * 0.25)} ${n(h * 0.065)}`, eclaire(c, 0.36), 0.9);
  }
  return s;
}

export const VERTS = ['#4f8a3e', '#5f9444', '#467f42', '#77994a'] as const;
export const SAPINS = ['#2f6148', '#386b45', '#2b5840'] as const;
const VUES_FORET: ((r: Rng) => string)[] = [
  (r) => sapin(22, 74, 54, SAPINS[0], r) + sapin(52, 78, 62, SAPINS[1], r) + sapin(35, 87, 50, SAPINS[2], r),
  (r) => feuillu(24, 72, 52, VERTS[0], r) + feuillu(50, 84, 60, VERTS[1], r),
  (r) => sapin(50, 73, 58, SAPINS[2], r) + feuillu(25, 81, 54, VERTS[2], r) + feuillage(47, 83, 8, 5, VERTS[1], r),
  (r) => sapin(37, 85, 74, SAPINS[1], r) + sapin(18, 87, 42, SAPINS[0], r),
  (r) => feuillu(36, 86, 72, VERTS[2], r) + feuillage(57, 84, 8, 5.5, VERTS[3], r),
  (r) => feuillu(20, 72, 46, VERTS[3], r) + sapin(39, 77, 60, SAPINS[0], r) + feuillu(54, 87, 48, VERTS[0], r),
];

// ── Reliefs : le pied se fond dans le sol, sans contour en bas ──

function butte(x: number, y: number, l: number, h: number, r: Rng): string {
  const c = '#ac9458';
  const vert = '#8d9a4e';
  const sx = x - l * (0.12 + r() * 0.2), Y = y - h;
  const ep = l * (0.35 + r() * 0.15); // épaulement à droite
  const gauche = `M${n(x - l)} ${n(y)}C${n(x - l * 0.8)} ${n(y - h * 0.18)} ${n(sx - l * 0.42)} ${n(Y + h * 0.06)} ${n(sx)} ${n(Y)}`;
  const flanc = `C${n(sx + l * 0.3)} ${n(Y - h * 0.02)} ${n(x + ep * 0.7)} ${n(y - h * 0.62)} ${n(x + ep)} ${n(y - h * 0.5)}S${n(x + l * 0.8)} ${n(y - h * 0.1)} ${n(x + l)} ${n(y)}`;
  const dome = `${gauche}${flanc}Q${n(x)} ${n(y + h * 0.22)} ${n(x - l)} ${n(y)}Z`;
  // Hachures de pente, qui suivent le relief : serrées à l'ombre, rares au soleil.
  let sombres = '', clairs = '', herbe = '';
  for (let i = 0; i < 13; i++) {
    const u = 0.02 + (i / 12) * 0.86;
    const top = Y + h * (0.1 + u * u * 0.75);
    sombres += `M${n(sx + (x + l - sx) * u * 0.8)} ${n(top + r() * 2)}q${n(l * 0.07)} ${n(h * 0.12)} ${n(l * 0.09)} ${n(h * (0.2 + r() * 0.16) * (1.1 - u * 0.6))}`;
    if (i < 6) clairs += `M${n(sx - l * (0.08 + i * 0.1))} ${n(Y + h * (0.14 + i * 0.1) + r() * 2)}q${n(-l * 0.05)} ${n(h * 0.08)} ${n(-l * 0.1)} ${n(h * 0.2)}`;
    herbe += `M${n(x + (r() * 1.3 - 0.75) * l)} ${n(y - h * (0.02 + r() * 0.3))}l${n(r() - 0.5)} -2.6`;
  }
  return (
    ombreSol(x + l * 0.32, y, Math.min(l * 1.02, (79 - x - l * 0.32) / 1.16), h * 0.36, 0.45) +
    chemin(dome, vertical([0, eclaire(mel(c, vert, 0.55), 0.34)], [0.4, mel(c, vert, 0.35)], [0.8, c, 0.95], [1, c, 0]), SC) +
    chemin(`M${n(sx)} ${n(Y)}${flanc}Q${n(x + l * 0.4)} ${n(y + h * 0.16)} ${n(x - l * 0.05)} ${n(y + h * 0.1)}C${n(x + l * 0.05)} ${n(y - h * 0.3)} ${n(sx + l * 0.22)} ${n(Y + h * 0.4)} ${n(sx)} ${n(Y)}Z`, lineaire(0, 0, 0.9, 0.7, [0, fonce(c, 0.3), 0], [0.4, fonce(c, 0.42), 0.55], [0.8, fonce(c, 0.55), 0.75], [1, fonce(c, 0.4), 0]), SC) +
    trait(sombres, fonce(c, 0.55), 0.9, 'stroke-opacity=".6"') + trait(clairs, eclaire(c, 0.6), 1, 'stroke-opacity=".7"') +
    trait(`${gauche}${flanc}`, contour(c), 0.9, 'stroke-opacity=".8"') + trait(herbe, '#6f8238', 0.9)
  );
}

/** Pic : arêtes brisées, versant clair à gauche, versant bleuté à droite, névé, pied fondu. */
function pic(x: number, y: number, l: number, h: number, r: Rng, neige = 0.36, W = 88): string {
  const roche = '#a5a096', ombre = '#5d5c6c';
  const sx = x + l * (r() - 0.5) * 0.3;
  const pente = (sens: number): Pt[] => {
    const p: Pt[] = [];
    for (let i = 1; i <= 7; i++) {
      const f = i / 7;
      p.push([sx + (x + sens * l - sx) * Math.pow(f, 1.12) + (i < 7 ? (r() - 0.5) * l * 0.1 : 0), y - h + h * f + (i < 7 ? (r() - 0.5) * h * 0.05 : 0)]);
    }
    return p;
  };
  const g = pente(-1), d = pente(1);
  const a: Pt[] = []; // arête centrale en zigzag
  for (let i = 1; i <= 6; i++) a.push([sx + (i % 2 ? 1 : -0.35) * l * 0.1 + (x + l * 0.14 - sx) * (i / 6), y - h + h * (i / 6)]);
  const S: Pt = [sx, y - h];
  const retour = [...a].reverse();
  const fondu = (c1: string, c2: string): string => vertical([0, c1], [0.72, c2], [0.9, c2, 0.75], [1, c2, 0]);
  let s = ombreSol(x + l * 0.3, y - 1, Math.min(l * 1.05, (W - 1 - x - l * 0.3) / 1.16), h * 0.1, 0.5) + poly([S, ...g, ...retour], fondu(eclaire(roche, 0.38), roche), SC) + poly([S, ...d, ...retour], fondu(mel(ombre, roche, 0.15), ombre), SC);
  // Facettes : contreforts sombres à gauche, clairs à droite.
  for (let i = 0; i < 3; i++) {
    const f = 0.42 + i * 0.16, Y = y - h + h * f;
    const gx = sx + (x - l - sx) * f * 0.55, dx = sx + (x + l - sx) * f * 0.6;
    s += poly([[gx, Y], [gx + l * 0.13, Y + h * 0.24], [gx - l * 0.06, Y + h * 0.27]], fonce(roche, 0.3), `${SC} fill-opacity=".3"`);
    s += poly([[dx, Y], [dx + l * 0.05, Y + h * 0.22], [dx - l * 0.1, Y + h * 0.25]], eclaire(ombre, 0.34), `${SC} fill-opacity=".45"`);
  }
  if (neige > 0) {
    // Névé en dents.
    const k = Math.max(2, Math.round(neige * 7));
    const G = g.slice(0, k), D = d.slice(0, k), c = a[1]!;
    const gb = G[k - 1]!, db = D[k - 1]!;
    const creux: Pt = [c[0], c[1] + h * 0.12];
    s += poly([S, ...G, [gb[0] + (c[0] - gb[0]) * 0.3, gb[1] - h * 0.07], [gb[0] + (c[0] - gb[0]) * 0.5, gb[1] + h * 0.09], [gb[0] + (c[0] - gb[0]) * 0.75, gb[1] - h * 0.04], creux, a[0]!], vertical([0, '#ffffff'], [1, '#e9ecec']), SC);
    s += poly([S, ...D, [db[0] + (c[0] - db[0]) * 0.4, db[1] - h * 0.06], [db[0] + (c[0] - db[0]) * 0.62, db[1] + h * 0.07], creux, a[0]!], vertical([0, '#c9d6e6'], [1, '#93a5c0']), SC);
  }
  const ligne = (c: Pt[]): string => 'M' + c.map(([X, Y]) => `${n(X)} ${n(Y)}`).join('L');
  let stries = '';
  for (let i = 0; i < 6; i++) {
    const f = 0.5 + r() * 0.36;
    stries += `M${n(sx + (x - l - sx) * f * (0.2 + r() * 0.6))} ${n(y - h + h * f)}l${n(l * 0.09)} ${n(h * 0.05)}`;
  }
  return s + trait(ligne([S, ...g.slice(0, 6)]), '#5b554f', 1.1) + trait(ligne([S, ...d.slice(0, 6)]), '#38384a', 1.2) + trait(ligne(a.slice(1, 5)), '#4a4856', 0.8, 'stroke-opacity=".7"') + trait(stries, '#7b766d', 0.9);
}

const VUES_MONTAGNE: [number, number, (r: Rng) => string][] = [
  [88, 84, (r) => pic(56, 76, 28, 52, r) + pic(32, 83, 29, 64, r)],
  [88, 84, (r) => pic(30, 75, 26, 48, r) + pic(54, 83, 31, 70, r)],
  [88, 76, (r) => pic(42, 66, 32, 54, r) + pic(24, 75, 20, 32, r, 0) + pic(66, 75, 20, 36, r, 0.3)],
  [96, 112, (r) => pic(68, 104, 26, 56, r, 0.36, 96) + pic(46, 111, 42, 104, r, 0.42, 96)],
  [96, 104, (r) => pic(26, 94, 24, 50, r, 0.3) + pic(54, 102, 40, 94, r, 0.42, 96) + pic(28, 103, 17, 26, r, 0)],
  [80, 68, (r) => pic(26, 60, 21, 38, r, 0.3, 80) + pic(50, 67, 25, 50, r, 0.36, 80)],
];

// ── Petits motifs ──

const POUSSE = '#5c8a36';
export function touffe(x: number, y: number, t: number, c: string, r: Rng): string {
  let d1 = '', d2 = '';
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 1.7;
    const q = `M${n(x + a * 2)} ${n(y)}q${n(a * t * 0.25)} ${n(-t * 0.6)} ${n(a * t * 0.75)} ${n(-t * (1 - Math.abs(a) * 0.45) * (0.85 + r() * 0.3))}`;
    if (i % 2) d1 += q; else d2 += q;
  }
  return ellipse(x + 1.5, y + 0.3, t * 0.75, t * 0.2, doux('#1c2010', 0.4)) + trait(d1, fonce(c, 0.32), 1.5) + trait(d2, eclaire(c, 0.18), 1.1);
}
const fleur = (x: number, y: number, c: string): string =>
  trait(`M${n(x)} ${n(y)}v3.5`, fonce(POUSSE, 0.2), 0.9) + chemin(rond(x - 1.2, y, 1.1) + rond(x + 1.2, y, 1.1) + rond(x, y - 1.2, 1.1) + rond(x, y + 1.1, 1.1), c, SC) + cercle(x, y, 0.8, '#e0a030', SC);
const FLEURS = ['#f8f1dd', '#efc94c', '#dd8fa6', '#9db4e0'];

function prairie(r: Rng, v: number): string {
  let s = '';
  for (const [x, y] of ([[14, 15], [38, 20], [24, 29]] as Pt[]).slice(0, v % 3 === 2 ? 2 : 3)) s += touffe(x + (r() - 0.5) * 8, y + (r() - 0.5) * 3, 7 + r() * 3, POUSSE, r);
  for (let i = 0; i < 4 + (v % 3); i++) s += fleur(6 + r() * 44, 7 + r() * 20, FLEURS[(v + (i % 2)) % 4]!);
  return s;
}

export function epis(x: number, y: number, t: number, r: Rng): string {
  let tiges = '', grains = '';
  for (let i = 0; i < 8; i++) {
    const a = (i / 7 - 0.5) * 1.5 + (r() - 0.5) * 0.15, h = t * (1 - Math.abs(a) * 0.3) * (0.85 + r() * 0.25);
    const X = x + a * t * 0.7, Y = y - h;
    tiges += `M${n(x + a * 3)} ${n(y)}Q${n(x + a * t * 0.35)} ${n(y - h * 0.5)} ${n(X)} ${n(Y)}`;
    grains += ellipse(X, Y, 1.5, 3.1, i % 2 ? '#d9a63c' : '#efc866', `stroke="#8a611c" stroke-width=".6" transform="rotate(${n(a * 34)} ${n(X)} ${n(Y)})"`);
  }
  return ellipse(x + 2, y, t * 0.8, t * 0.2, doux('#2a2008', 0.45)) + trait(tiges, '#8d7a2a', 1.1) + grains;
}
const plaine = (r: Rng, v: number): string =>
  ([[17, 22], [40, 27], [26, 37]] as Pt[]).slice(0, v % 3 === 1 ? 2 : 3).map(([x, y]) => epis(x + (r() - 0.5) * 7, y + (r() - 0.5) * 3, 12 + r() * 3, r)).join('');

function marais(r: Rng, v: number): string {
  const X = 32 + (r() - 0.5) * 6, Y = 35;
  const mare = (x: number, y: number, a: number, b: number): string => {
    const d = tache(x, y, a, b, r, 10, 0.16);
    return chemin(d, '#454f38', `${SC} transform="translate(0 1)"`) + chemin(d, vertical([0, '#3d5a5c'], [0.6, '#587a78'], [1, '#83a39a']), 'stroke="#39442e" stroke-width="1"') + trait(`M${n(x - a * 0.45)} ${n(y + b * 0.15)}h${n(a * 0.6)}M${n(x)} ${n(y + b * 0.5)}h${n(a * 0.4)}`, '#b9d0c4', 1, 'stroke-opacity=".8"');
  };
  const roseaux = (x: number, y: number, nb: number): string => {
    let t = '', m = '', e = '';
    for (let i = 0; i < nb; i++) {
      const a = (i - (nb - 1) / 2) * 3 + (r() - 0.5), h = 15 + r() * 9;
      t += `M${n(x + a * 0.6)} ${n(y)}Q${n(x + a * 0.7)} ${n(y - h * 0.6)} ${n(x + a * 1.2)} ${n(y - h)}`;
      if (i % 2 === 0) m += `M${n(x + a * 1.2)} ${n(y - h)}v5`; else e += `M${n(x + a * 0.6)} ${n(y)}q${n(a * 0.6)} -7 ${n(a * 1.6 + 2)} -11`;
    }
    return trait(t, '#4b5a2c', 1.4) + trait(e, '#8a9a52', 1.3) + trait(m, '#3b2210', 3.6) + trait(m, '#7a4a26', 2.2);
  };
  return mare(X, Y, 20, 8) + (v % 2 ? mare(X - 14, Y - 11, 10, 4) : '') + roseaux(X + (v % 3 ? 14 : -15), Y + 3, 5) + (v % 3 === 0 ? roseaux(X + 10, Y - 4, 3) : '') + (v === 4 ? touffe(X - 4, Y + 9, 7, '#6f7d42', r) : '');
}

export function rocher(x: number, y: number, t: number, c: string, r: Rng): string {
  const p = ([[-1, 0.1], [-0.8, -0.55], [-0.25, -0.95], [0.4, -0.8], [0.9, -0.3], [1, 0.15], [0, 0.35]] as Pt[]).map(([a, b]): Pt => [x + a * t * (0.92 + r() * 0.16), y + b * t * 0.85]);
  return ombreSol(x + t * 0.3, y + t * 0.12, t * 1.3, t * 0.4, 0.5) + poly(p, c, 'stroke-width="1"') + poly([p[2]!, p[3]!, p[4]!, p[5]!, [x + t * 0.3, y - t * 0.1]], fonce(c, 0.4), `${SC} fill-opacity=".5"`) + poly([p[1]!, p[2]!, [x + t * 0.1, y - t * 0.35], [x - t * 0.5, y - t * 0.2]], eclaire(c, 0.55), `${SC} fill-opacity=".7"`);
}

const coquille = (x: number, y: number): string => chemin(`M${x - 4.5} ${y - 2}a4.5 4.5 0 0 1 9 0l-4.5 4.5z`, '#efd3bd', 'stroke-width=".9"') + trait(`M${x} ${y + 1}v-6M${x} ${y + 1}l-2.6 -5M${x} ${y + 1}l2.6 -5`, '#bb8468', 0.8);
function etoile(x: number, y: number, t: number): string {
  const p: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - 1.2, k = i % 2 ? t * 0.42 : t;
    p.push([x + Math.cos(a) * k, y + Math.sin(a) * k * 0.85]);
  }
  return ellipse(x + 1, y + 1.5, t, t * 0.6, doux('#4a2c10', 0.45)) + poly(p, '#d9774a', 'stroke-width=".9" stroke-linejoin="round"');
}
const VUES_COTE: ((r: Rng) => string)[] = [
  () => coquille(20, 17),
  (r) => rocher(16, 19, 8, '#9d9788', r) + rocher(28, 22, 5, '#b0a896', r),
  () => etoile(20, 15, 6),
  (r) => trait('M8 20Q18 13 32 15', '#5d452c', 4.4) + trait('M8 20Q18 13 32 15', '#b19a77', 2.8) + trait('M22 14l5 -6', '#8f7a5a', 2) + touffe(12, 23, 7, '#9aa254', r),
  (r) => touffe(14, 20, 9, '#98a052', r) + touffe(27, 23, 7, '#a8ab5c', r),
  (r) => rocher(20, 20, 6.5, '#8f8b80', r) + coquille(31, 20),
];

/** Vaguelette : festons d'écume, creux sombre dessous. */
function onde(x: number, y: number, l: number, clair: string, sombre: string, o: number): string {
  const f = (k: number, dy: number): string => `M${n(x - l * k)} ${n(y + dy)}q${n(l * k * 0.32)} ${n(l * 0.26)} ${n(l * k * 0.64)} 0q${n(l * k * 0.36)} ${n(l * 0.32)} ${n(l * k * 0.74)} 0q${n(l * k * 0.3)} ${n(l * 0.22)} ${n(l * k * 0.6)} 0`;
  return trait(f(1, 1.6), sombre, 2, `stroke-opacity="${n(o * 0.6)}"`) + trait(f(1, 0), clair, 1.3, `stroke-opacity="${n(o)}"`) + trait(f(0.55, 4.6), clair, 0.9, `stroke-opacity="${n(o * 0.6)}"`);
}
const eau = (clair: string, sombre: string, o: number) => (r: Rng, v: number): string =>
  onde(24 + (r() - 0.5) * 4, 8, 10 + r() * 3, clair, sombre, o) + (v % 2 ? onde(16 + r() * 16, 17, 6, clair, sombre, o * 0.8) : '');

export const MOTIFS: Famille = {};
const ajoute = (t: number, w: number, h: number, f: (r: Rng, v: number) => string): void => {
  for (let v = 0; v < 6; v++) MOTIFS[`m.${t}.${v}`] = image(w, h, () => f(hasard(300 + t * 57 + v * 7), v));
};
const BUTTES: [number, number, number, number][][] = [
  [[56, 32, 23, 18], [30, 42, 28, 25]], [[27, 32, 24, 18], [50, 42, 28, 26]], [[40, 42, 38, 31]], [[42, 28, 24, 17], [22, 41, 20, 16], [57, 43, 21, 18]], [[39, 42, 35, 35]], [[52, 34, 26, 23], [24, 42, 22, 16]],
];
ajoute(Terrain.Foret, 72, 92, (r, v) => VUES_FORET[v]!(r));
ajoute(Terrain.Colline, 80, 48, (r, v) => BUTTES[v]!.map(([x, y, l, h]) => butte(x, y, l, h, r)).join(''));
VUES_MONTAGNE.forEach(([w, h, f], v) => (MOTIFS[`m.${Terrain.Montagne}.${v}`] = image(w, h, () => f(hasard(77 + v * 5)))));
ajoute(Terrain.Marais, 64, 48, marais);
ajoute(Terrain.Prairie, 56, 34, prairie);
ajoute(Terrain.Plaine, 56, 40, plaine);
ajoute(Terrain.Cote, 40, 28, (r, v) => VUES_COTE[v]!(r));
ajoute(Terrain.Mer, 48, 24, eau('#7fb0d2', '#173c60', 0.8));
ajoute(Terrain.Lac, 48, 24, eau('#b5e0e0', '#226c7c', 0.8));
ajoute(Terrain.Riviere, 48, 24, eau('#f2fcff', '#4f97bd', 0.9));
ajoute(Terrain.Fleuve, 48, 24, eau('#b4d8f2', '#2a619a', 0.8));
