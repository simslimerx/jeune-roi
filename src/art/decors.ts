// Accessoires de décor partagés par les bâtiments : outils, champs, bateaux, animaux, étals.
import { P, boite, maconnerie, pan, plan, planches, poteau, semer } from './kit';
import { epis } from './motifs';
import { C } from './palette';
import { SC, baton, cercle, chemin, contour, doux, eclaire, ellipse, fonce, groupe, n, ombreSol, poly, trait, vertical, type Pt } from './outils';

export const hache = (x: number, y: number, t = 1): string =>
  groupe(baton('M0 0L-13 -17', C.boisClair, 1.8) + chemin('M-1.5 -1.5L-8 -10Q-1 -14 6 -11Q7 -3 2 2.5Z', C.acier, 'stroke-width=".9"') + trait('M5.2 -10Q6 -3.5 2 1.4', '#ffffff', 0.9), `translate(${n(x)} ${n(y)}) scale(${t})`);
export const souche = (x: number, y: number, r: number): string =>
  ombreSol(x + 2, y + r * 0.9, r * 1.4, r * 0.6, 0.55) + chemin(`M${n(x - r)} ${n(y)}L${n(x - r * 1.25)} ${n(y + r)}Q${n(x)} ${n(y + r * 1.7)} ${n(x + r * 1.25)} ${n(y + r)}L${n(x + r)} ${n(y)}Z`, C.bois, 'stroke-width=".9"') + ellipse(x, y, r, r * 0.48, '#d6aa6c', 'stroke-width=".9"') + ellipse(x, y, r * 0.55, r * 0.26, 'none', 'stroke="#a87b45" stroke-width=".7"');

export function champ(x: number, y: number, dx: number, dy: number): string {
  const a = semer(77);
  let s = pan(plan(x, y, 0, dx, dy), (w, h) => {
    let r = '';
    for (let i = 0; i < w; i += 4) r += `M${n(i + 2)} 0V${n(h)}`;
    return `<rect width="${n(w)}" height="${n(h)}" fill="#b98f43"/>` + trait(r, '#8b6428', 1.3);
  }, false, false);
  for (let j = 2; j < dy; j += 5) for (let i = 2; i < dx; i += 5) s += groupe(epis(0, 0, 10, a), `translate(${P(x + i, y + j).map(n).join(' ')}) scale(.62)`);
  return s;
}
export function bateau(x: number, y: number, t: number, voile: string, raie: string | null): string {
  return groupe(
    ellipse(1, 3.5, 15, 3.4, '#143a52', `${SC} fill-opacity=".45"`) + baton('M0 0V-31', C.bois, 1.3) +
    chemin('M1.5 -30Q12 -19 11 -6H1.5Z', voile, 'stroke-width=".9"') + (raie ? chemin('M4 -26.5Q6.5 -17 6 -6H9Q9.5 -16 4 -26.5Z', raie, SC) : '') + chemin('M-1.5 -25Q-9 -14 -9.5 -6H-1.5Z', eclaire(voile, 0.2), 'stroke-width=".9"') +
    chemin('M-13 -4Q-12 4 -7 4.5H8Q13 3 14 -5Q0 -1 -13 -4Z', C.bois, 'stroke-width=".9"') + trait('M-11.5 -1Q0 2 12 -1.5', fonce(C.bois, 0.4), 0.7) + trait('M-12 -3Q0 0 13 -3.8', C.boisClair, 1) + trait('M-15 4Q-10 6 -6 5M7 5.5Q12 6 17 3.5', '#e8f6f8', 1),
    `translate(${n(x)} ${n(y)}) scale(${t})`);
}
/** Bassin au premier plan : eau peinte, liseré d'écume, ondes. */
export const bassin = (k: number): string => {
  const p: Pt[] = [P(-22 * k, 3), P(22 * k, 3), P(25 * k, 22 * k), P(4, 26 * k), P(-24 * k, 22 * k)];
  const d = `M${n(p[0]![0])} ${n(p[0]![1])}L${n(p[1]![0])} ${n(p[1]![1])}Q${n(p[2]![0] + 4)} ${n(p[2]![1] - 6)} ${n(p[2]![0] - 6)} ${n(p[2]![1] - 1)}Q${n(p[3]![0] + 4)} ${n(p[3]![1] + 4)} ${n(p[3]![0] - 12)} ${n(p[3]![1])}Q${n(p[4]![0] - 6)} ${n(p[4]![1])} ${n(p[0]![0])} ${n(p[0]![1])}Z`;
  return chemin(d, vertical([0, '#2f6f94'], [0.6, C.eau], [1, '#6db4c8']), 'stroke="#e9f4ee" stroke-width="1.8" stroke-opacity=".85"') + trait(`M${n(P(-6, 20)[0])} ${n(P(-6, 20)[1])}q4 1.6 8 0t8 0M${n(P(12, 18)[0])} ${n(P(12, 18)[1])}q3 1.3 6 0`, '#d5eef0', 0.9);
};
export const quai = (x: number, y: number, dx: number, dy: number, pierre: boolean): string =>
  boite(x, y, 0, dx, dy, 5, pierre ? maconnerie(C.pierre) : planches(C.bois), pierre ? maconnerie(C.pierreClair, 4) : planches(C.boisClair));
/** Grue de quai : mât, flèche, corde et crochet. */
export function grue(x: number, y: number, h: number): string {
  const [X, Y] = P(x, y, 5);
  return baton(`M${n(X - 4)} ${n(Y)}L${n(X)} ${n(Y - h * 0.5)}M${n(X)} ${n(Y)}V${n(Y - h)}`, C.bois, 1.8) + baton(`M${n(X - 5)} ${n(Y - h * 0.72)}L${n(X + 14)} ${n(Y - h - 4)}`, C.boisClair, 1.6) + trait(`M${n(X + 13)} ${n(Y - h - 3)}V${n(Y - h * 0.45)}`, '#4a3420', 0.8) + poly([[X + 10, Y - h * 0.45], [X + 16, Y - h * 0.45], [X + 16, Y - h * 0.45 + 5], [X + 10, Y - h * 0.45 + 5]], C.boisClair, 'stroke-width=".8"');
}


// ── Animaux ──

export const mouton = (x: number, y: number, t = 1, miroir = false): string =>
  groupe(ombreSol(0, 0, 9, 3, 0.5) + trait('M-4 -3V0M-1 -3V.6M3 -3V.6M5.5 -3V0', '#2e2420', 1.5) +
    `<path d="M-7 -6a3 3 0 0 1 2 -5a3.4 3.4 0 0 1 5 -1.6a3.4 3.4 0 0 1 5.4 1.4a3.2 3.2 0 0 1 1.4 5.4a3 3 0 0 1 -4 3.4a4 4 0 0 1 -6 .3a3 3 0 0 1 -3.8 -3.900z" fill="#e9dfc6" stroke="#7d7060" stroke-width=".8"/>` + trait('M-4 -9q1.4 -1.4 2.8 0M0 -10.5q1.4 -1.4 2.8 0M-2 -6q1.4 -1.4 2.8 0M3 -7q1.4 -1.4 2.8 0', '#fffaf0', 1) +
    ellipse(-8, -8.5, 2.4, 3, '#4a3b34', 'stroke-width=".7"') + trait('M-10 -10l-1.6 .8M-6 -11l1.4 -.6', '#4a3b34', 1.4), `translate(${n(x)} ${n(y)}) scale(${miroir ? -t : t} ${t})`);

/** Quadrupède de profil, tourné vers la gauche : cheval ou boeuf. */
export const bete = (x: number, y: number, t: number, robe: string, espece: 'cheval' | 'boeuf', miroir = false, couverture = ''): string => {
  const cheval = espece === 'cheval';
  const corps = cheval ? 'M-13 -13L-17 -21L-22 -17.5L-24 -19.5L-18 -26L-14 -26.5Q-9 -22 -6 -16H7Q12 -16 12 -9V-7H-10Q-13 -8 -13 -13Z' : 'M-12 -16L-20 -17L-22 -12L-17 -9.5L-12 -9Q-10 -6 -6 -6H8Q13 -7 12 -14Q11 -17 5 -17H-6Q-9 -19 -12 -16Z';
  return groupe(ombreSol(0, 0, 16, 4, 0.5) + trait('M-8 -8L-8.5 0M-5 -8L-4.5 0M7 -8L6.5 0M10 -8L10.5 0', contour(robe), 3.4) + trait('M-8 -8L-8.5 -.6M10 -8L10.5 -.6', robe, 2) + trait('M-5 -8L-4.5 -.6M7 -8L6.5 -.6', fonce(robe, 0.3), 2) +
    trait(cheval ? 'M11.5 -13Q17 -11 15 -3' : 'M12 -13Q14 -9 13 -5', cheval ? '#33221a' : fonce(robe, 0.4), cheval ? 2.6 : 1.2) + chemin(corps, robe, 'stroke-width=".9"') +
    (cheval ? trait('M-14 -26Q-9 -22 -8 -16', '#33221a', 2.6) + cercle(-18, -22, 0.7, '#1d120c', SC) : trait('M-19 -17Q-22 -19 -21 -22M-15 -17.5Q-14 -20 -16 -22', '#efe3c4', 1.5) + cercle(-18.5, -14, 0.7, '#1d120c', SC)) + couverture,
    `translate(${n(x)} ${n(y)}) scale(${miroir ? -t : t} ${t})`);
};

// ── Terre, roche, récolte ──

/** Massif rocheux bas, à flanc de colline ; (x, y) = milieu du pied, écran. */
export const massif = (x: number, y: number, l: number, h: number, c: string): string => {
  const a = semer(Math.round(l * 7 + h));
  const p: Pt[] = [[-1, 0], [-0.88, -0.42], [-0.6, -0.72], [-0.32, -0.8], [-0.1, -1], [0.24, -0.92], [0.5, -0.66], [0.82, -0.5], [1, 0], [0.4, 0.14], [-0.4, 0.14]].map(([u, v]) => [x + u! * l * (0.97 + a() * 0.06), y + v! * h] as const);
  return ombreSol(x + l * 0.05, y, l * 1.02, h * 0.24, 0.55) + poly(p, c, 'stroke-width="1" stroke-linejoin="round"') +
    poly([p[4]!, p[5]!, p[6]!, p[7]!, p[8]!, p[9]!, [x + l * 0.25, y - h * 0.4]], fonce(c, 0.42), `${SC} fill-opacity=".55"`) + poly([p[2]!, p[3]!, p[4]!, [x - l * 0.05, y - h * 0.6], [x - l * 0.4, y - h * 0.45]], eclaire(c, 0.5), `${SC} fill-opacity=".6"`) + poly([p[1]!, p[2]!, [x - l * 0.4, y - h * 0.45], [x - l * 0.7, y - h * 0.1]], eclaire(c, 0.3), `${SC} fill-opacity=".45"`) +
    trait(`M${n(x - l * 0.05)} ${n(y - h * 0.6)}l${n(l * 0.12)} ${n(h * 0.25)}M${n(x + l * 0.5)} ${n(y - h * 0.4)}l${n(l * 0.1)} ${n(h * 0.2)}M${n(x - l * 0.65)} ${n(y - h * 0.3)}l${n(l * 0.08)} ${n(h * 0.16)}`, fonce(c, 0.5), 0.9);
};
/** Bouche de mine étayée ; `pierre` : portail maçonné. */
export const galerie = (x: number, y: number, t: number, pierre: boolean): string =>
  groupe(chemin('M-9 0V-14Q0 -21 9 -14V0Z', vertical([0, '#0f0a12'], [1, '#33241e']), SC) + (pierre
    ? chemin('M-13 0V-14Q-12 -25 0 -25T13 -14V0H8.5V-12Q8 -19 0 -19T-8.5 -12V0Z', C.pierreClair, 'stroke-width="1"') + trait('M-13 -7H-8.5M13 -7H8.5M-12 -15L-8 -13M12 -15L8 -13M-7 -23L-5 -18.5M7 -23L5 -18.5M0 -25V-19', '#6d655a', 0.9)
    : baton('M-9.5 1V-17M9.5 1V-17', C.bois, 2.6) + baton('M-13 -17.500H13', C.boisClair, 3)) , `translate(${n(x)} ${n(y)}) scale(${t})`);
/** Wagonnet rempli d'éclats de la couleur du minerai. */
export const wagonnet = (x: number, y: number, t: number, c: string, clair: string): string =>
  groupe(ombreSol(0, 1, 13, 3.4, 0.5) + trait('M-16 1.500L16 1.5', '#6f665c', 1.2) + [[-7, -11, 3.6], [0, -13, 4.4], [7, -11, 3.8], [-3, -10, 3.6], [4, -9.5, 3.6]].map(([a, b, r]) => poly([[a! - r!, b!], [a! - r! * 0.3, b! - r!], [a! + r! * 0.7, b! - r! * 0.7], [a! + r!, b! + r! * 0.5], [a!, b! + r!]], c, 'stroke-width=".8"') + trait(`M${n(a! - r! * 0.4)} ${n(b! - r! * 0.4)}l${n(r! * 0.7)} ${n(-r! * 0.3)}`, clair, 1.1)).join('') +
    poly([[-11.5, -10], [11.5, -10], [9, -2], [-9, -2]], '#7a6a5a', 'stroke-width=".9"') + trait('M-10.5 -7H10.5', '#4d4238', 1) + cercle(-5, -0.5, 2.4, '#4d4a4a', 'stroke-width=".8"') + cercle(5, -0.5, 2.4, '#4d4a4a', 'stroke-width=".8"'), `translate(${n(x)} ${n(y)}) scale(${t})`);
/** Rang de plantes grimpantes entre deux points de la maquette (vigne ou houblon). */
export const rang = (x1: number, y1: number, x2: number, y2: number, h: number, c: string, fruit: string | null): string => {
  const a = P(x1, y1), b = P(x2, y2);
  const nb = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
  const f = (i: number): Pt => [a[0] + ((b[0] - a[0]) * i) / nb, a[1] + ((b[1] - a[1]) * i) / nb];
  let s = ombreSol((a[0] + b[0]) / 2 + 1, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2 + 3, Math.abs(b[1] - a[1]) / 2 + 2, 0.35), d = '';
  for (let i = 0; i <= nb; i++) d += `M${n(f(i)[0])} ${n(f(i)[1])}v${n(-h)}`;
  s += trait(d, contour(C.bois), 1.9) + trait(d, C.boisClair, 0.9);
  let v = '', v2 = '', g = '';
  for (let i = 0; i <= nb * 2; i++) {
    const [x, y] = f(i / 2);
    for (let k = h * 0.35; k < h; k += 3.4) { v += `M${n(x - 2.6)} ${n(y - k)}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0`; v2 += `M${n(x - 1.8)} ${n(y - k - 0.6)}a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0`; }
    if (fruit && i % 2) g += `M${n(x)} ${n(y - h * 0.45)}h.1M${n(x - 1)} ${n(y - h * 0.62)}h.1M${n(x + 1.1)} ${n(y - h * 0.62)}h.1`;
  }
  return s + `<path d="${v}" fill="${c}" stroke="${contour(c)}" stroke-width=".7"/><path d="${v2}" fill="${eclaire(c, 0.3)}"/>` + (fruit ? trait(g, contour(fruit), 3.4) + trait(g, fruit, 2.3) : '');
};
export const ruche = (x: number, y: number, t = 1): string => {
  let r = '';
  for (let i = 0; i < 5; i++) { const w = [6.4, 7.4, 7.4, 6.2, 3.6][i]!; r += `M${-w} ${-2 - i * 3.2}Q0 ${0.4 - i * 3.2} ${w} ${-2 - i * 3.2}`; }
  return groupe(ombreSol(1, 0, 10, 3, 0.55) + poly([[-8.5, -1], [8.5, -1], [7, 2.5], [-7, 2.5]], C.bois, 'stroke-width=".8"') + chemin('M-7.5 -1Q-8.5 -13 0 -17Q8.5 -13 7.5 -1Q0 1.5 -7.5 -1Z', '#dcaa44', 'stroke-width=".9"') + trait(r, '#94682a', 1) + ellipse(0, -3.6, 2, 1.7, '#241610', SC), `translate(${n(x)} ${n(y)}) scale(${t})`);
};
/** Abeilles en maraude. */
export const abeilles = (p: Pt[]): string => p.map(([x, y]) => ellipse(x + 0.6, y - 1.4, 1.5, 1, '#ffffff', `${SC} fill-opacity=".8"`) + ellipse(x, y, 1.7, 1.2, '#efb52e', 'stroke="#2a1a10" stroke-width=".7"')).join('');

// ── Boutiques et ateliers ──

/** Auvent de toile rayée, face à gauche : devant une façade « y » de coin (x, y, z). */
export function auvent(x: number, y: number, z: number, l: number, p: number, c1: string, c2: string = C.blanc): string {
  const nb = Math.max(3, Math.round(l / 3.4));
  let s = '';
  for (let i = 0; i < nb; i++) {
    const a = P(x + (l * i) / nb, y, z), b = P(x + (l * (i + 1)) / nb, y, z), d = P(x + (l * (i + 1)) / nb, y + p, z - 4), e = P(x + (l * i) / nb, y + p, z - 4);
    const c = i % 2 ? c2 : c1;
    s += chemin(`M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}L${n(d[0])} ${n(d[1])}q${n((e[0] - d[0]) * 0.2)} 3.4 ${n((e[0] - d[0]) / 2)} ${n((e[1] - d[1]) / 2 + 2.6)}T${n(e[0])} ${n(e[1])}Z`, vertical([0, eclaire(c, 0.25)], [1, fonce(c, 0.18)]), `stroke="${contour(c)}" stroke-width=".7"`);
  }
  return s;
}
/** Étal : comptoir de bois, poteaux, auvent rayé ; `denree` dessine la marchandise (repère écran). */
export function echoppe(x: number, y: number, l: number, c1: string, denree: (x: number, y: number) => string, c2: string = C.blanc): string {
  const p = 8;
  const m = P(x + l / 2, y + p / 2, 7);
  return ombreSol(P(x + l / 2, y + p / 2)[0] + 2, P(x + l / 2, y + p / 2)[1], l * 0.9, l * 0.4, 0.5) + poteau(x, y, 20, 1.2) + poteau(x + l, y, 20, 1.2) + boite(x, y + 1, 0, l, p - 1, 6, planches(C.boisClair), planches(eclaire(C.boisClair, 0.2))) + denree(m[0], m[1]) + poteau(x, y + p, 16, 1.2) + poteau(x + l, y + p, 16, 1.2) + auvent(x - 1, y - 2, 21, l + 2, p + 4, c1, c2);
}
/** Tas coloré de fruits, pains ou fioles. */
export const tasRond = (x: number, y: number, c: string, t = 1): string => ([[-4, 0], [0, 1.4], [4, 0.4], [-2, -2.6], [2, -2.2], [0, -4.8]] as Pt[]).map(([a, b]) => cercle(x + a * t, y + b * t, 2.2 * t, c, 'stroke-width=".7"')).join('');
/** Lame circulaire dentée, de face ; angle en degrés. */
export const lame = (x: number, y: number, r: number, angle: number): string => {
  const p: Pt[] = [];
  for (let i = 0; i < 28; i++) { const a = ((i * 360) / 28 + angle) * (Math.PI / 180), q = i % 2 ? r * 0.8 : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
  return poly(p, C.acier, 'stroke-width=".9" stroke-linejoin="round"') + cercle(x, y, r * 0.62, 'none', `stroke="${C.acierSombre}" stroke-width=".8"`) + trait(`M${n(x - r * 0.6)} ${n(y - r * 0.2)}Q${n(x - r * 0.45)} ${n(y - r * 0.6)} ${n(x - r * 0.05)} ${n(y - r * 0.64)}`, '#ffffff', 1.5, 'stroke-opacity=".9"') + cercle(x, y, r * 0.26, '#6b4a30', 'stroke-width=".9"') + cercle(x, y, r * 0.09, '#1d120c', SC);
};
/** Enclume sur son billot. */
export const enclume = (x: number, y: number, t: number, c = '#5d6672'): string =>
  groupe(ombreSol(1, 1, 11, 3.6, 0.55) + chemin('M-6 -7L-7 1Q0 4 7 1L6 -7Z', C.bois, 'stroke-width=".9"') + chemin('M-13 -17H12V-13.500Q6 -13 4.5 -9.500L7 -6H-7L-4.5 -9.500Q-11 -11 -13 -17Z', c, 'stroke-width=".9"') + trait('M-10 -15.6H10', eclaire(c, 0.6), 1), `translate(${n(x)} ${n(y)}) scale(${t})`);
/** Bouche de four rougeoyante, de face. */
export const fournaise = (x: number, y: number, l: number, h: number): string =>
  cercle(x, y - h * 0.4, l * 1.1, doux('#ff9a3c', 0.75)) + chemin(`M${n(x - l / 2)} ${n(y)}V${n(y - h * 0.5)}A${n(l / 2)} ${n(h * 0.5)} 0 0 1 ${n(x + l / 2)} ${n(y - h * 0.5)}V${n(y)}Z`, vertical([0, '#8c2408'], [0.5, '#f0801e'], [1, '#ffe98a']), `stroke="#3a1c10" stroke-width="1.4"`);
/** Cible de tir sur trépied. */
export const cible = (x: number, y: number, r: number): string =>
  ombreSol(x + 1, y, r * 1.1, r * 0.35, 0.55) + baton(`M${n(x - r * 0.7)} ${n(y)}L${n(x)} ${n(y - r * 1.9)}L${n(x + r * 0.7)} ${n(y)}`, C.bois, 1.6) + cercle(x, y - r * 1.15, r, '#e0bd72') + cercle(x, y - r * 1.15, r * 0.78, C.gueules, SC) + cercle(x, y - r * 1.15, r * 0.56, C.blanc, SC) + cercle(x, y - r * 1.15, r * 0.34, C.gueules, SC) + cercle(x, y - r * 1.15, r * 0.13, C.orClair, SC) + trait(`M${n(x + r * 0.1)} ${n(y - r * 1.2)}L${n(x + r * 0.9)} ${n(y - r * 2)}`, '#4a3020', 1.3) + trait(`M${n(x + r * 0.76)} ${n(y - r * 1.88)}l${n(r * 0.28)} ${n(-r * 0.24)}`, C.azurClair, 2.6);
/** Catapulte, tournée vers l'est ; `metal` colore ferrures et projectile, `voile` le fanion. */
export const catapulte = (x: number, y: number, t: number, metal: string, bois: string = C.bois, extra = ''): string => {
  const roue = (a: number): string => cercle(a, -4, 5.5, bois, 'stroke-width=".9"') + cercle(a, -4, 3.6, eclaire(bois, 0.25), 'stroke-width=".6"') + cercle(a, -4, 1.4, metal, 'stroke-width=".7"');
  return groupe(ombreSol(1, 1, 25, 5.5, 0.55) + trait('M-20 -6L-14 -12', contour(bois), 2) + baton('M-2 -9L6 -27M14 -9L7 -27', bois, 2.4) + baton('M10 -14L-16 -35', eclaire(bois, 0.2), 2.6) + chemin('M-21 -37Q-20 -30 -12 -33Q-13 -39 -21 -37Z', bois, 'stroke-width=".9"') + cercle(-17.5, -38, 5, metal, 'stroke-width=".9"') + ellipse(-19, -40, 1.8, 1.2, '#ffffff', `${SC} fill-opacity=".8"`) +
    poly([[-20, -12], [20, -12], [20, -7], [-20, -7]], bois, 'stroke-width=".9"') + trait('M-19 -9.500H19', fonce(bois, 0.4), 0.7) + rect2(-6, -13, 3, 7, metal) + rect2(11, -13, 3, 7, metal) + cercle(7, -27, 2.2, metal, 'stroke-width=".8"') + roue(-13) + roue(13) + extra, `translate(${n(x)} ${n(y)}) scale(${t})`);
};
const rect2 = (x: number, y: number, w: number, h: number, c: string): string => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, 'stroke-width=".7"');
