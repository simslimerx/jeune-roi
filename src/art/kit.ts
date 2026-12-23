// Maquette en volume : murs, toits, tours et accessoires projetés de trois quarts haut.
//
// Repère au sol : x vers la droite et le bas de l'écran, y vers la gauche et le bas, z vers
// le haut. La face « y » (à gauche) est éclairée, la face « x » (à droite) est à l'ombre.
// L'origine tombe au point CENTRE ; dessiner de l'arrière vers l'avant.
import { C } from './palette';
import { SC, baton, cercle, chaine, chemin, contour, decoupe, doux, eclaire, ellipse, fonce, groupe, hasard, horizontal, lineaire, mel, n, ombreSol, poly, rect, tache, trait, vertical, type Pt, type Rng } from './outils';

const CX = 0.9, CY = 0.45;
export const CENTRE: Pt = [48, 80];
/** Projection d'un point de la maquette. */
export const P = (x: number, y: number, z = 0): Pt => [CENTRE[0] + (x - y) * CX, CENTRE[1] + (x + y) * CY - z];
const moins = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

let alea: Rng = hasard(1);
/** À appeler au début d'un dessin : le rend indépendant de l'ordre des appels. */
export const semer = (g: number): Rng => (alea = hasard(g));

// ── Matières : remplissent un rectangle local w × h ──

export type Matiere = (w: number, h: number, ombre: boolean) => string;
const teinte = (c: string, ombre: boolean): string => (ombre ? mel(fonce(c, 0.34), '#3a3a66', 0.08) : c);

/** Regroupe des petits morceaux par ton : un seul chemin par couleur. */
class Tons {
  private readonly c: string[];
  private readonly d: string[];
  constructor(c: string[]) { this.c = c; this.d = c.map(() => ''); }
  met(morceau: string): void { this.d[Math.floor(alea() * this.d.length)] += morceau; }
  pleins(): string { return this.d.map((d, i) => (d ? `<path d="${d}" fill="${this.c[i]}"/>` : '')).join(''); }
  traits(ep: number): string { return this.d.map((d, i) => (d ? trait(d, this.c[i]!, ep) : '')).join(''); }
}
const fond = (w: number, h: number, c: string): string => `<rect width="${n(w)}" height="${n(h)}" fill="${c}"/>`;

export const maconnerie = (c: string, rang = 3): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  const t = new Tons([b, eclaire(b, 0.16), fonce(b, 0.1), mel(b, '#b08a60', 0.18)]);
  for (let y = 0, k = 0; y < h; y += rang, k++)
    for (let x = k % 2 ? -2 : 0; x < w; ) {
      const l = 3.6 + alea() * 2.6;
      const x0 = Math.max(0, x) + 0.25, x1 = Math.min(w, x + l) - 0.2, y1 = Math.min(h, y + rang) - 0.35;
      if (x1 > x0 + 0.3 && y1 > y) t.met(`M${n(x0)} ${n(y)}H${n(x1)}V${n(y1)}H${n(x0)}Z`);
      x += l;
    }
  return fond(w, h, fonce(b, 0.4)) + t.pleins();
};
export const crepi = (c: string): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  let s = fond(w, h, b);
  for (let i = 0; i < 4; i++) s += ellipse(alea() * w, alea() * h, 2 + alea() * 3, 1.5 + alea() * 2, doux(i % 2 ? fonce(b, 0.25) : eclaire(b, 0.4), 0.6));
  const t = new Tons([fonce(b, 0.22), mel(b, '#a08c70', 0.5)]);
  for (let i = 0; i < 3; i++) t.met(`M${n(alea() * Math.max(0, w - 3))} ${n(h - 1.6 - alea() * 2)}h2.4v1.3h-2.4z`);
  return s + t.pleins();
};
export const colombage = (c: string, bois: string = C.boisSombre): Matiere => (w, h, o) => {
  const nb = Math.max(1, Math.round(w / 6));
  let d = `M0 .8H${n(w)}M0 ${n(h - 0.8)}H${n(w)}`;
  for (let i = 0; i <= nb; i++) d += `M${n((i * w) / nb)} 0V${n(h)}`;
  if (h > 9) d += `M0 ${n(h * 0.5)}H${n(w)}`;
  d += `M0 ${n(h)}L${n(w / nb)} 0M${n(w)} ${n(h)}L${n(w - w / nb)} 0`;
  return crepi(c)(w, h, o) + `<path d="${d}" fill="none" stroke="${teinte(bois, o)}" stroke-width="1.3"/>`;
};
export const planches = (c: string, couche = false): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  const t = new Tons([b, eclaire(b, 0.14), fonce(b, 0.12), mel(b, '#8a8070', 0.18)]);
  const g = new Tons([fonce(b, 0.35)]);
  const [L, H] = couche ? [h, w] : [w, h];
  const pas = L / Math.max(1, Math.round(L / 2.8));
  for (let x = 0; x < L - 0.1; x += pas) {
    t.met(couche ? `M0 ${n(x)}H${n(w)}V${n(x + pas - 0.4)}H0Z` : `M${n(x)} 0H${n(x + pas - 0.4)}V${n(h)}H${n(x)}Z`);
    const q = alea() * H * 0.6, r = x + pas * (0.3 + alea() * 0.3);
    g.met(couche ? `M${n(q)} ${n(r)}h${n(H * 0.25)}` : `M${n(r)} ${n(q)}v${n(H * 0.25)}`);
  }
  return fond(w, h, fonce(b, 0.5)) + t.pleins() + g.traits(0.4);
};
/** Rondins empilés à l'horizontale. */
export const fustes = (c: string): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  const nb = Math.max(1, Math.round(h / 3.2)), p = h / nb;
  let s = fond(w, h, fonce(b, 0.55));
  for (let i = 0; i < nb; i++) s += `<rect x="0" y="${n(i * p)}" width="${n(w)}" height="${n(p - 0.3)}" rx="1" fill="${vertical([0, eclaire(b, 0.3)], [0.4, b], [1, fonce(b, 0.4)])}"/>`;
  return s;
};
/** Tuiles ou ardoises : rangs d'écailles, quelques-unes plus claires ou plus sombres. */
export const tuiles = (c: string, pas = 3): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  const t = new Tons([eclaire(b, 0.16), eclaire(b, 0.07), fonce(b, 0.16), mel(b, '#7a7a50', 0.2)]);
  let ecailles = '', lum = '';
  const nr = Math.max(2, Math.round(h / 2.7)), hr = h / nr, nc = Math.max(1, Math.round(w / pas)), lc = w / nc;
  for (let j = 0; j < nr; j++) {
    const y = j * hr, dx = j % 2 ? lc / 2 : 0;
    for (let i = 0; i < nc - (dx ? 1 : 0); i++) {
      const x = dx + i * lc;
      ecailles += `M${n(x)} ${n(y + hr * 0.6)}q${n(lc / 2)} ${n(hr * 0.75)} ${n(lc)} 0`;
      if (alea() < 0.45) t.met(`M${n(x + 0.2)} ${n(y)}h${n(lc - 0.4)}v${n(hr * 0.65)}q${n(-lc / 2 + 0.2)} ${n(hr * 0.6)} ${n(-lc + 0.4)} 0z`);
    }
    lum += `M0 ${n(y + 0.3)}H${n(w)}`;
  }
  return fond(w, h, b) + t.pleins() + trait(lum, eclaire(b, 0.3), 0.35, 'stroke-opacity=".5"') + trait(ecailles, fonce(b, 0.48), 0.7);
};
export const chaume = (c: string = C.chaume): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  const t = new Tons([eclaire(b, 0.3), eclaire(b, 0.12), fonce(b, 0.2), fonce(b, 0.36)]);
  for (let i = 0; i < (w * h) / 7; i++) {
    const y = alea() * h * 0.92;
    t.met(`M${n(0.3 + alea() * (w - 0.6))} ${n(y)}v${n(Math.min(h - y, 2 + alea() * 3))}`);
  }
  return fond(w, h, b) + t.traits(0.7) + trait(`M0 ${n(h * 0.2)}H${n(w)}`, fonce(b, 0.45), 0.7, 'stroke-dasharray="1.5 1"');
};
export const toile = (c: string, raie: string | null = null): Matiere => (w, h, o) => {
  const b = teinte(c, o);
  let s = fond(w, h, b);
  if (raie) for (let x = 1.5; x < w - 1; x += 6) s += `<rect x="${n(x)}" width="${n(Math.min(2.6, w - x))}" height="${n(h)}" fill="${teinte(raie, o)}"/>`;
  return s + trait(`M${n(w * 0.3)} 0Q${n(w * 0.36)} ${n(h * 0.6)} ${n(w * 0.3)} ${n(h)}M${n(w * 0.7)} 0Q${n(w * 0.66)} ${n(h * 0.5)} ${n(w * 0.72)} ${n(h)}`, fonce(b, 0.25), 0.8);
};
export const uni = (c: string): Matiere => (w, h, o) => fond(w, h, teinte(c, o));

// ── Faces ──

/** Repère d'une face : coin haut gauche, vecteurs largeur et hauteur à l'écran. */
export interface Face { o: Pt; u: Pt; v: Pt }
/** Dessine dans le repère d'une face (fenêtres, portes) : (0, 0) = coin haut gauche. */
export function surFace({ o, u, v }: Face, dessin: (w: number, h: number) => string): string {
  const w = Math.hypot(...u), h = Math.hypot(...v);
  // stroke="none" : une matière n'hérite jamais du contour d'un groupe `encre`.
  return `<g stroke="none" transform="matrix(${[u[0] / w, u[1] / w, v[0] / h, v[1] / h].map((q) => q.toFixed(3)).join(' ')} ${n(o[0])} ${n(o[1])})">${dessin(w, h)}</g>`;
}
const coins = ({ o, u, v }: Face): Pt[] => [o, [o[0] + u[0], o[1] + u[1]], [o[0] + u[0] + v[0], o[1] + u[1] + v[1]], [o[0] + v[0], o[1] + v[1]]];
const FILET = 'stroke="#3b2618" stroke-width=".8" stroke-linejoin="round"';

/** Panneau de matière ; un mur a l'ombre de l'auvent en haut et un pied assombri. */
export function pan(f: Face, m: Matiere, ombre: boolean, mur = true): string {
  const voile = mur ? vertical([0, '#1a1020', 0.34], [0.22, '#1a1020', 0], [0.6, '#1a1020', 0], [1, '#1a1020', 0.3]) : lineaire(0, 0, 0.3, 1, [0, '#fff6d8', ombre ? 0.05 : 0.32], [0.5, '#fff6d8', 0], [1, '#1a1020', 0.24]);
  return surFace(f, (w, h) => m(w, h, ombre) + fond(w, h, voile)) + poly(coins(f), 'none', FILET);
}
export const faceY = (x: number, y: number, z: number, dx: number, dz: number): Face => ({ o: P(x, y, z + dz), u: [dx * CX, dx * CY], v: [0, dz] });
export const faceX = (x: number, y: number, z: number, dy: number, dz: number): Face => ({ o: P(x, y + dy, z + dz), u: [dy * CX, -dy * CY], v: [0, dz] });
/** Plan horizontal (cour, plate-forme, champ). */
export const plan = (x: number, y: number, z: number, dx: number, dy: number): Face => ({ o: P(x, y, z), u: [dx * CX, dx * CY], v: [-dy * CX, dy * CY] });

/** Boîte : coin (x, y, z), dimensions. Les deux faces visibles, et le dessus si `haut`. */
export const boite = (x: number, y: number, z: number, dx: number, dy: number, dz: number, m: Matiere, haut: Matiere | null = null): string =>
  (haut ? pan(plan(x, y, z + dz, dx, dy), haut, false, false) : '') + pan(faceY(x, y + dy, z, dx, dz), m, false) + pan(faceX(x + dx, y, z, dy, dz), m, true);

const filet = (a: Pt, b: Pt, c: string, ep: number): string => trait(`M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`, c, ep);

/** Toit à deux pans posé sur une boîte ; faîtage selon `axe`, débord `d`. */
export function toit(x: number, y: number, z: number, dx: number, dy: number, h: number, axe: 'x' | 'y', m: Matiere, mur: Matiere, rive: string = C.boisSombre, d = 1.5): string {
  const enX = axe === 'x';
  const S = enX ? P(x + dx, y + dy / 2, z + h) : P(x + dx / 2, y + dy, z + h);
  const f = enX ? faceX(x + dx, y, z, dy, h) : faceY(x, y + dy, z, dx, h);
  const G = enX ? P(x + dx, y + dy, z) : P(x, y + dy, z), D = enX ? P(x + dx, y, z) : P(x + dx, y + dy, z);
  const pignon = decoupe(chaine([G, S, D]), pan(f, mur, enX)) + poly([G, S, D], 'none', FILET);
  const k = (h * d) / ((enX ? dy : dx) / 2); // descente du débord
  const o = enX ? P(x - d, y + dy / 2, z + h) : P(x + dx / 2, y + dy + d, z + h);
  const face: Face = enX
    ? { o, u: [(dx + 2 * d) * CX, (dx + 2 * d) * CY], v: moins(P(x - d, y + dy + d, z - k), o) }
    : { o, u: [(dy + 2 * d) * CX, -(dy + 2 * d) * CY], v: moins(P(x + dx + d, y + dy + d, z - k), o) };
  // Rives : planches de bord du pignon, de part et d'autre du faîte.
  const A = enX ? P(x + dx + d, y + dy + d, z - k) : P(x - d, y + dy + d, z - k);
  const B = enX ? P(x + dx + d, y - d, z - k) : P(x + dx + d, y + dy + d, z - k);
  const T = enX ? P(x + dx + d, y + dy / 2, z + h) : o;
  const bout: Pt = [o[0] + face.u[0], o[1] + face.u[1]];
  return pignon + pan(face, m, !enX, false) + filet(T, A, contour(rive), 2.4) + filet(T, B, contour(rive), 2.4) + filet(T, A, rive, 1.3) + filet(T, B, fonce(rive, 0.2), 1.3) + filet(o, bout, '#3b2618', 1.9) + filet(o, bout, '#fff0c8', 0.7);
}

/** Toit en pavillon (pyramide). */
export function pavillon(x: number, y: number, z: number, dx: number, dy: number, h: number, m: Matiere, d = 1.5): string {
  const S = P(x + dx / 2, y + dy / 2, z + h);
  const a = P(x - d, y + dy + d, z), b = P(x + dx + d, y + dy + d, z), c = P(x + dx + d, y - d, z);
  const cote = (g: Pt, r: Pt, o: boolean): string => {
    const v: Pt = [(g[0] + r[0]) / 2 - S[0], (g[1] + r[1]) / 2 - S[1]];
    return decoupe(chaine([g, S, r]), pan({ o: [g[0] - v[0], g[1] - v[1]], u: moins(r, g), v }, m, o, false)) + poly([g, S, r], 'none', FILET);
  };
  return cote(a, b, false) + cote(b, c, true) + filet(S, b, '#fff0c8', 0.6);
}

const cylindre = (c: string): string => horizontal([0, fonce(c, 0.1)], [0.22, eclaire(c, 0.32)], [0.55, c], [1, fonce(c, 0.46)]);

/** Cône ou coiffe ronde, base centrée en (cx, T) à l'écran. */
export function cone(cx: number, T: number, R: number, q: number, ht: number, c: string): string {
  const d = `M${n(cx - R)} ${n(T)}L${n(cx)} ${n(T - ht)}L${n(cx + R)} ${n(T)}A${n(R)} ${n(q)} 0 0 1 ${n(cx - R)} ${n(T)}Z`;
  let rangs = '';
  for (let i = 1; i < ht / 2.6; i++) {
    const f = (i * 2.6) / ht;
    rangs += `M${n(cx - R * f)} ${n(T - ht + ht * f)}A${n(R * f)} ${n(q * f)} 0 0 0 ${n(cx + R * f)} ${n(T - ht + ht * f)}`;
  }
  return decoupe(d, chemin(d, cylindre(c), SC) + trait(rangs, fonce(c, 0.42), 0.6) + trait(`M${n(cx - 1)} ${n(T - ht + 3)}L${n(cx - R * 0.5)} ${n(T + 1)}`, '#fff3cf', 1.2, 'stroke-opacity=".45"')) + chemin(d, 'none', `stroke="${contour(c)}" stroke-width=".9" stroke-linejoin="round"`);
}

/** Fût rond en pierre ; `r2` = rayon au sommet (tour tronconique des moulins). */
export function fut(x: number, y: number, z: number, r: number, h: number, mur: string, r2 = r, joint = 0.75): string {
  const [cx, cy] = P(x, y, z);
  const rx = r * 1.27, ry = r * 0.62, sx = r2 * 1.27, sy = r2 * 0.62;
  const corps = `M${n(cx - sx)} ${n(cy - h)}L${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 0 0 ${n(cx + rx)} ${n(cy)}L${n(cx + sx)} ${n(cy - h)}A${n(sx)} ${n(sy)} 0 0 0 ${n(cx - sx)} ${n(cy - h)}Z`;
  let joints = '';
  for (let q = 0, k = 0; q < h + ry; q += 3, k++) {
    joints += `M${n(cx - rx)} ${n(cy - h + q)}A${n(rx)} ${n(ry)} 0 0 0 ${n(cx + rx)} ${n(cy - h + q)}`;
    for (let i = k % 2 ? 0.16 : 0.34; i < 1; i += 0.34) joints += `M${n(cx - Math.cos(Math.PI * i) * rx)} ${n(cy - h + q + Math.sin(Math.PI * i) * ry)}v3`;
  }
  return decoupe(corps, chemin(corps, cylindre(mur), SC) + (joint ? trait(joints, fonce(mur, 0.42), 0.6, `stroke-opacity="${joint}"`) : '')) + chemin(corps, 'none', `stroke="${contour(mur)}" stroke-width=".9"`);
}

/** Tour ronde ; toit conique si `toitC`, sinon plate-forme crénelée. */
export function tourRonde(x: number, y: number, z: number, r: number, h: number, mur: string, toitC: string | null, ht = r * 2.6): string {
  const [cx, cy] = P(x, y, z);
  const rx = r * 1.27, ry = r * 0.62, T = cy - h;
  let s = fut(x, y, z, r, h, mur);
  if (toitC) return s + ellipse(cx, T + 1.6, rx, ry, doux('#1a1020', 0.5)) + cone(cx, T, rx + 1.8, ry + 0.8, ht, toitC) + cercle(cx, T - ht, 1.1, C.or, 'stroke-width=".6"');
  const R = rx + 1.4, q = ry + 0.7;
  s += chemin(`M${n(cx - R)} ${n(T - 3)}V${n(T + 1)}A${n(R)} ${n(q)} 0 0 0 ${n(cx + R)} ${n(T + 1)}V${n(T - 3)}Z`, cylindre(eclaire(mur, 0.1)), `stroke="${contour(mur)}" stroke-width=".9"`) + ellipse(cx, T - 3, R, q, fonce(mur, 0.38), 'stroke-width=".9"');
  for (const a of [200, 250, 290, 340, 20, 60, 90, 120, 160]) {
    const t = (a * Math.PI) / 180;
    s += rect(cx + Math.cos(t) * (R - 0.8) - 1.4, T - 6.2 + Math.sin(t) * (q - 0.4), 2.8, 3.8, a > 60 && a < 270 ? eclaire(mur, 0.16) : fonce(mur, 0.14), 'stroke-width=".7"');
  }
  return s;
}

/** Chemin de ronde crénelé au sommet d'une boîte de pierre. */
export function creneaux3d(x: number, y: number, z: number, dx: number, dy: number, c: string, t = 2.6): string {
  const cote = teinte(c, true), dessus = eclaire(c, 0.3);
  const merlon = (X: number, Y: number): string => {
    const q = 3.4, a = P(X, Y + t, z), b = P(X + t, Y + t, z), d = P(X + t, Y, z), e = P(X, Y, z);
    const h = ([x1, y1]: Pt): Pt => [x1, y1 - q];
    return `<path d="${chaine([h(e), h(d), d, b, a, h(a)])}" fill="${c}" ${FILET}/>` + poly([h(b), h(d), d, b], cote, SC) + poly([h(e), h(d), h(b), h(a)], dessus, SC);
  };
  const pos = (l: number): number[] => {
    const nb = Math.max(2, Math.round(l / (t * 1.95)));
    return Array.from({ length: nb }, (_, i) => (i * (l - t)) / (nb - 1));
  };
  let s = pan(plan(x, y, z, dx, dy), maconnerie(c, 4), true, false);
  for (const a of pos(dx)) s += merlon(x + a, y);
  for (const a of pos(dy).slice(1)) s += merlon(x, y + a);
  for (const a of pos(dy).slice(1)) s += merlon(x + dx - t, y + a);
  for (const a of pos(dx).slice(1, -1)) s += merlon(x + a, y + dy - t);
  return s;
}
export const tourCarree = (x: number, y: number, l: number, h: number, c: string): string => boite(x, y, 0, l, l, h, maconnerie(c)) + creneaux3d(x - 0.7, y - 0.7, h, l + 1.4, l + 1.4, eclaire(c, 0.06));

/** Corps de bâtiment complet : murs, ouvertures, toit à deux pans. */
export function corps(x: number, y: number, dx: number, dy: number, h: number, ht: number, axe: 'x' | 'y', mur: Matiere, couv: Matiere, y1: (w: number, h: number) => string, x1: (w: number, h: number) => string, rive: string = C.boisSombre, z = 0): string {
  return boite(x, y, z, dx, dy, h, mur) + surFace(faceY(x, y + dy, z, dx, h), y1) + surFace(faceX(x + dx, y, z, dy, h), x1) + toit(x, y, z + h, dx, dy, ht, axe, couv, mur, rive);
}
export const rien = (): string => '';

// ── Ouvertures (repère d'une face) ──

export const fenetre = (x: number, y: number, l = 2.6, h = 3.6, lueur = true): string =>
  rect(x - 0.5, y - 0.5, l + 1, h + 1, C.boisSombre, SC) + rect(x, y, l, h, lueur ? vertical([0, '#ffe9a0'], [1, '#e39a3a']) : '#33283a', SC) + trait(`M${n(x + l / 2)} ${n(y)}v${n(h)}M${n(x)} ${n(y + h / 2)}h${n(l)}`, '#4a2f1b', 0.5);
export const porte = (x: number, bas: number, l: number, h: number, c: string = C.bois): string => {
  const d = `M${n(x)} ${n(bas)}V${n(bas - h + l / 2)}a${n(l / 2)} ${n(l / 2)} 0 0 1 ${n(l)} 0V${n(bas)}Z`;
  return chemin(d, c, `stroke="${mel(C.pierreClair, '#5a4a3a', 0.3)}" stroke-width="1.6"`) + chemin(d, vertical([0, fonce(c, 0.7)], [1, fonce(c, 0.25)]), SC) + trait(`M${n(x + l * 0.33)} ${n(bas)}V${n(bas - h * 0.8)}M${n(x + l * 0.66)} ${n(bas)}V${n(bas - h * 0.8)}`, fonce(c, 0.65), 0.4);
};
export const meurtriere = (x: number, y: number): string => rect(x, y, 1.2, 4, '#241a26', SC) + trait(`M${n(x - 0.3)} ${n(y)}v4`, '#fff3cf', 0.35, 'stroke-opacity=".6"');
/** Bannière tombante, sur une face. */
export const banniere = (x: number, y: number, l: number, h: number, c: string, meuble: string): string =>
  chemin(`M${n(x)} ${n(y)}h${n(l)}v${n(h)}l${n(-l / 2)} -1.6l${n(-l / 2)} 1.6z`, c, 'stroke-width=".7"') + cercle(x + l / 2, y + h * 0.42, l * 0.24, meuble, SC);

// ── Accessoires ──

export function drapeau(x: number, y: number, h: number, c: string, t = 1): string {
  const Y = y - h;
  const d = `M${n(x)} ${n(Y)}q${n(3 * t)} ${n(-2 * t)} ${n(6 * t)} 0t${n(6 * t)} ${n(-0.4 * t)}l${n(-1.8 * t)} ${n(3.2 * t)}l${n(2 * t)} ${n(3 * t)}q${n(-3 * t)} ${n(1.6 * t)} ${n(-6 * t)} ${n(0.4 * t)}t${n(-6.2 * t)} 0z`;
  return trait(`M${n(x)} ${n(y)}V${n(Y - 1)}`, '#3a2416', 1.9) + trait(`M${n(x - 0.2)} ${n(y)}V${n(Y - 1)}`, '#b98f5c', 0.8) + chemin(d, horizontal([0, eclaire(c, 0.2)], [0.3, fonce(c, 0.2)], [0.6, eclaire(c, 0.25)], [1, fonce(c, 0.15)]), `stroke="${contour(c)}" stroke-width=".9" stroke-linejoin="round"`);
}
/** Drapeau planté en un point de la maquette. */
export const drapeau3d = (x: number, y: number, z: number, h: number, c: string, t = 1): string => drapeau(...P(x, y, z), h, c, t);

export const flamme = (x: number, y: number, t = 1): string =>
  cercle(x, y - 5 * t, 13 * t, doux('#ffb347', 0.55)) +
  groupe(chemin('M0 -16Q7 -9 5.5 -3Q4 1 0 1T-5.5 -3Q-6 -7 -2.5 -10Q-1 -12 0 -16Z', vertical([0, '#e2571e'], [0.6, '#f7a02c'], [1, '#ffe07a']), 'stroke="#8c2f12" stroke-width=".8"') + chemin('M0 -8Q3 -4 0 0Q-3 -4 0 -8Z', '#fff2b0', SC), `translate(${n(x)} ${n(y)}) scale(${t})`);
export const fumee = (x: number, y: number, t = 1, c = '#efe8dc'): string =>
  ([[0, 0, 3], [3, -5, 4.2], [8, -10, 5.4], [15, -14, 5]] as const).map(([a, b, r], i) => cercle(x + a * t, y + b * t, r * t, doux(c, 0.95 - i * 0.18))).join('');
/** Cheminée sur un toit, fumante ou non ; (x, y, z) maquette du pied. */
export const cheminee = (x: number, y: number, z: number, h: number, fume = true, c: string = C.pierreSombre, l = 3.4): string => {
  const [X, Y] = P(x + l / 2, y + l / 2, z + h + 2);
  return boite(x, y, z, l, l, h, maconnerie(c, 2.4)) + boite(x - 0.5, y - 0.5, z + h, l + 1, l + 1, 1.4, uni(eclaire(c, 0.1)), uni('#2a2028')) + (fume ? fumee(X, Y - 2, 0.75) : '');
};

/** Rondin vu en bout, avec son fût qui fuit vers la droite. */
export const rondin = (x: number, y: number, r: number, l = 10): string =>
  chemin(`M${n(x)} ${n(y - r)}l${n(l)} ${n(-l * 0.5)}a${n(r)} ${n(r)} 0 0 1 0 ${n(2 * r)}l${n(-l)} ${n(l * 0.5)}z`, vertical([0, eclaire(C.bois, 0.25)], [0.5, C.bois], [1, fonce(C.bois, 0.45)]), `stroke="${contour(C.bois)}" stroke-width=".8"`) +
  cercle(x, y, r, '#d6aa6c', 'stroke-width=".8"') + cercle(x, y, r * 0.55, 'none', 'stroke="#a87b45" stroke-width=".7"') + cercle(x, y, r * 0.2, '#a87b45', SC);
/** Pile de rondins : `base` rondins au premier rang ; (x, y) écran = bout du premier. */
export function pile(x: number, y: number, base: number, r: number, l: number): string {
  let s = ombreSol(x + base * r + l * 0.5, y + r * 0.4, base * r + l * 0.6, r * 1.3, 0.5);
  for (let j = 0; j < base; j++) for (let i = base - j - 1; i >= 0; i--) s += rondin(x + i * r * 1.95 + j * r * 0.97, y - j * r * 1.7 + i * r * 0.5, r, l);
  return s;
}
export const tonneau = (x: number, y: number, t = 1): string =>
  groupe(ombreSol(1.5, 6.5, 6, 2, 0.5) + chemin('M-4 -5Q-6 0 -4 6Q0 7.8 4 6Q6 0 4 -5Z', horizontal([0, C.bois], [0.3, C.boisClair], [1, fonce(C.bois, 0.45)]), `stroke="${contour(C.bois)}" stroke-width=".9"`) + ellipse(0, -5, 4, 1.5, C.boisClair, 'stroke-width=".7"') + trait('M-5 -2Q0 -.2 5 -2M-5 3Q0 4.8 5 3', '#4d4a4a', 1), `translate(${n(x)} ${n(y)}) scale(${t})`);
export const caisse = (x: number, y: number, z: number, t: number): string => boite(x, y, z, t, t, t, planches(C.boisClair, true), planches(eclaire(C.boisClair, 0.15)));
/** Meule de foin. */
export const meule = (x: number, y: number, t = 1): string => {
  const d = `M${n(x - 7 * t)} ${n(y)}Q${n(x - 6 * t)} ${n(y - 9 * t)} ${n(x)} ${n(y - 12 * t)}Q${n(x + 6 * t)} ${n(y - 9 * t)} ${n(x + 7 * t)} ${n(y)}Q${n(x)} ${n(y + 3 * t)} ${n(x - 7 * t)} ${n(y)}Z`;
  let brins = '';
  for (let i = 0; i < 16; i++) { const u = (alea() * 2 - 1) * 5.5 * t; brins += `M${n(x + u)} ${n(y - alea() * 7 * t)}l${n(u * 0.12)} ${n(2.5 * t)}`; }
  return ombreSol(x + 2, y, 9 * t, 3 * t, 0.5) + chemin(d, '#dcb551', 'stroke-width=".9"') + trait(brins, '#a67c28', 0.7) + trait(`M${n(x - 5 * t)} ${n(y - 5 * t)}Q${n(x)} ${n(y - 3 * t)} ${n(x + 5 * t)} ${n(y - 5 * t)}`, '#8a6424', 0.8);
};
/** Roue à rayons, de face. */
export const roue = (x: number, y: number, r: number): string => {
  let d = '';
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; d += `M${n(x - Math.cos(a) * r)} ${n(y - Math.sin(a) * r)}L${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}`; }
  return trait(d, C.boisSombre, 1.2) + cercle(x, y, r, 'none', `stroke="${contour(C.bois)}" stroke-width="2.6"`) + cercle(x, y, r, 'none', `stroke="${C.boisClair}" stroke-width="1.2"`) + cercle(x, y, r * 0.22, C.bois, 'stroke-width=".7"');
};
/** Chariot bas, attelage à gauche ; `charge` dessinée dedans. */
export const chariot = (x: number, y: number, t: number, charge: string): string =>
  groupe(ombreSol(1, 6, 15, 3.5, 0.5) + baton('M-11 1L-19 4', C.bois, 1.4) + charge + poly([[-12, -4], [12, -4], [10, 3], [-10, 3]], C.boisClair, 'stroke-width=".9"') + trait('M-11 -.6H11', fonce(C.boisClair, 0.4), 0.6) + roue(-6, 4, 4) + roue(7, 4, 4), `translate(${n(x)} ${n(y)}) scale(${t})`);

// ── Sol, clôtures, tentes ──

/** Cour de terre battue aux bords fondus, piquée de cailloux et d'herbes. */
export function cour(rx = 37, ry = 18, c = '#b79666'): string {
  const [x, y] = CENTRE;
  let s = chemin(tache(x, y + 1, rx, ry, alea, 12, 0.1), c, `${SC} fill-opacity=".4"`) + chemin(tache(x, y, rx * 0.92, ry * 0.9, alea, 12, 0.12), c, `${SC} fill-opacity=".75"`) + ellipse(x - rx * 0.2, y - ry * 0.1, rx * 0.6, ry * 0.6, doux(eclaire(c, 0.4), 0.7));
  let pierres = '', herbes = '';
  for (let i = 0; i < 12; i++) {
    const a = alea() * 6.28, k = 0.6 + alea() * 0.32;
    const X = x + Math.cos(a) * rx * k, Y = y + Math.sin(a) * ry * k;
    if (i % 2) pierres += `M${n(X)} ${n(Y)}h1.2`; else herbes += `M${n(X)} ${n(Y)}l-.9 -2.2M${n(X + 0.7)} ${n(Y)}l.7 -2.6`;
  }
  return s + trait(pierres, fonce(c, 0.3), 1.3) + trait(herbes, '#6d8a3c', 0.9);
}

/** Ombre au pied d'une construction centrée en (x, y) maquette. */
export const ombre = (x: number, y: number, rx: number, ry = rx * 0.45, o = 0.6): string => {
  const [X, Y] = P(x, y);
  const c = X + rx * 0.1;
  return ombreSol(c, Y, Math.min(rx, (2 * CENTRE[0] - 1 - c) / 1.16), ry, o); // ne dépasse jamais l'image
};

/** Pieux jointifs entre deux points de la maquette. */
export function palissade(x1: number, y1: number, x2: number, y2: number, h = 9): string {
  const [ax, ay] = P(x1, y1), [bx, by] = P(x2, y2);
  const nb = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 2.9));
  let s = '';
  for (let i = 0; i <= nb; i++) {
    const f = by >= ay ? i / nb : 1 - i / nb;
    const x = ax + (bx - ax) * f, y = ay + (by - ay) * f, H = h + (alea() - 0.5) * 1.4;
    const c = [C.bois, eclaire(C.bois, 0.12), fonce(C.bois, 0.12)][Math.floor(alea() * 3)]!;
    s += poly([[x - 1.6, y], [x - 1.6, y - H + 2], [x, y - H - 0.8], [x + 1.6, y - H + 2], [x + 1.6, y]], horizontal([0, eclaire(c, 0.3)], [0.5, c], [1, fonce(c, 0.45)]), `stroke="${contour(c)}" stroke-width=".7"`);
  }
  return s + filet([ax, ay - h * 0.45], [bx, by - h * 0.45], '#40281a', 1.4) + filet([ax, ay - h * 0.5], [bx, by - h * 0.5], '#b98f5c', 0.7);
}
/** Clôture légère : poteaux et deux lisses. */
export function cloture(x1: number, y1: number, x2: number, y2: number, h = 5): string {
  const [ax, ay] = P(x1, y1), [bx, by] = P(x2, y2);
  const nb = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7));
  let d = '';
  for (let i = 0; i <= nb; i++) d += `M${n(ax + ((bx - ax) * i) / nb)} ${n(ay + ((by - ay) * i) / nb)}v${-h}`;
  for (const k of [0.4, 0.8]) d += `M${n(ax)} ${n(ay - h * k)}L${n(bx)} ${n(by - h * k)}`;
  return trait(d, contour(C.bois), 1.9) + trait(d, C.boisClair, 0.9);
}

/** Tente à deux pans, posée au sol, ouverte vers la gauche. */
export function tente(x: number, y: number, l: number, p: number, h: number, c: string, raie: string | null): string {
  const g = P(x + l * 0.3, y + p), d = P(x + l * 0.7, y + p), s = P(x + l / 2, y + p, h * 0.72);
  return ombre(x + l / 2, y + p / 2, (l + p) * 0.6) + toit(x, y, 0, l, p, h, 'y', toile(c, raie), toile(c), mel(c, '#5a3a22', 0.4), 0.6) + poly([g, s, d], vertical([0, '#2a1a18'], [1, '#54382a']), 'stroke="#2a1810" stroke-width=".7"');
}
/** Poteau de charpente en un point de la maquette. */
export const poteau = (x: number, y: number, h: number, ep = 1.6): string => { const [X, Y] = P(x, y); return baton(`M${n(X)} ${n(Y)}V${n(Y - h)}`, C.bois, ep); };

export const cristal = (x: number, y: number, h: number, l: number, penche = 0): string => {
  const S: Pt = [x + penche, y - h], g: Pt = [x - l, y - h * 0.55 + penche * 0.1], d: Pt = [x + l, y - h * 0.62], bg: Pt = [x - l * 0.6, y], bd: Pt = [x + l * 0.6, y];
  return poly([S, d, bd, [x, y + 1], bg, g], vertical([0, '#efe8ff'], [0.4, C.celeste], [1, '#4b31a8']), 'stroke="#2c1a66" stroke-width="1"') + poly([S, [x - l * 0.1, y - h * 0.5], [x, y + 1], bg, g], '#e6dcff', `${SC} fill-opacity=".55"`) + trait(`M${n(S[0])} ${n(S[1])}L${n(x - l * 0.1)} ${n(y - h * 0.5)}L${n(x)} ${n(y)}`, '#ffffff', 0.6, 'stroke-opacity=".7"');
};

/** Bouclier rond à umbo, centré en (x, y). */
export const bouclierRond = (x: number, y: number, r: number, c: string, metal: string): string =>
  cercle(x, y, r, c) + decoupe(`M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`, rect(x - r * 0.22, y - r, r * 0.44, 2 * r, metal, SC) + rect(x - r, y - r * 0.22, 2 * r, r * 0.44, metal, SC)) + cercle(x, y, r * 0.94, 'none', `stroke="${contour(metal)}" stroke-width="${n(r * 0.2)}"`) + cercle(x, y, r * 0.94, 'none', `stroke="${metal}" stroke-width="${n(r * 0.12)}"`) + cercle(x, y, r * 0.3, C.acier, 'stroke-width=".9"') + ellipse(x - r * 0.08, y - r * 0.1, r * 0.1, r * 0.07, '#ffffff', SC);
