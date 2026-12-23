// Transformation et commerce : la bâtisse porte la couleur du métier, l'emblème montre ce qui en sort.
import { embleme, piece } from './icones';
import { C } from './palette';
import { SC, baton, cercle, chemin, contour, doux, ellipse, groupe, n, ombreSol, poly, rect, trait, type Pt } from './outils';
import { bassin, bateau, echoppe, enclume, fournaise, grue, lame, quai, tasRond } from './decors';
import {
  P, banniere, boite, caisse, chariot, colombage, corps, cone, cristal, drapeau3d, faceX, faceY, fenetre, fumee, fut, maconnerie, ombre, pavillon, pile, planches, porte, poteau, rien, semer, surFace, toit, tonneau, tourRonde, tuiles,
} from './kit';
import { annexe, batisse, chaumeTeinte, enseigne, maison, metier, par, terrainBati, type Plan, type Stade } from './modeles';

const depuis = (s: Stade, min: number, d: () => string): string => (s >= min ? d() : '');

// ── Bois ──

/** Scierie : halle ouverte, grande lame ; `angle` anime la lame. */
export function scierie(s: Stade, angle = 0): string {
  semer(401 + s);
  const T = '#8f6a3c';
  const r = par(s, 11, 13, 15, 16.5, 18), [x, y] = P(3, 12);
  const etabli = boite(-13, 9, 0, 32, 6, 6, planches(C.bois, true), planches(C.boisClair));
  const pilePl = (X: number, Y: number, h: number): string => boite(X, Y, 0, 15, 8, h, planches('#d9b077', true), planches('#ecca94', true));
  const halle = s === 1 ? '' : s === 2 ? batisse(1, -20, -24, 32, 22, { toit: T, axe: 'x' }) : batisse(s, -23, -26, 30, 20, { toit: T, axe: 'x' });
  return terrainBati(s, '#c2a26c') + depuis(s, 4, () => annexe(s, 9, -22, 13, 15, 'y', T)) + halle + depuis(s, 1, () => pile(...P(par(s, -16, -22, -25, -26, -26), par(s, -6, 2, 2, 3, 3)), par(s, 2, 2, 2, 3, 3), 3, 11)) + ombreSol(x + 3, y + 6, 24, 7, 0.45) +
    lame(x, y - 8, r, angle) + etabli + groupe(poly([[0, -5], [18, 4], [18, 9], [0, 0]], C.bois, 'stroke-width=".9"') + ellipse(18, 6.5, 2, 2.8, '#d6aa6c', 'stroke-width=".8"'), `translate(${n(x + 2)} ${n(y - 5)})`) + depuis(s, 2, () => pilePl(6, 20, par(s, 0, 5, 7, 9, 10))) + depuis(s, 4, () => pilePl(-12, 19, 6)) + depuis(s, 5, () => chariot(...P(21, 5), 0.8, rect(-10, -9, 20, 5, '#d9b077', 'stroke-width=".8"')));
}

const atelierBois = metier({ toit: '#6f8f4a', axe: 'y', graine: 41 }, 'armesbois', (s) => depuis(s, 2, () => { const [x, y] = P(19, 3); return ombreSol(x, y, 9, 3, 0.5) + baton(`M${n(x - 5)} ${n(y)}L${n(x - 1)} ${n(y - 26)}M${n(x)} ${n(y + 1)}V${n(y - 28)}M${n(x + 5)} ${n(y)}L${n(x + 1)} ${n(y - 26)}`, C.boisClair, 1.2) + baton(`M${n(x - 7)} ${n(y - 13)}H${n(x + 7)}`, C.bois, 1.4); }) + depuis(s, 4, () => pile(...P(-24, 12), 2, 2.6, 10)));

const boulangerie = metier({ toit: '#cf8238', axe: 'x', graine: 42, fume: true }, 'pain', (s) => {
  // Four à pain bombé, à côté de la maison.
  const [x, y] = P(par(s, 16, 18, 20, 21, 21), par(s, 2, 2, 4, 5, 5)), t = par(s, 0.9, 1, 1, 1.05, 1.15);
  return ombreSol(x + 2, y, 13 * t, 4.5 * t, 0.5) + chemin(`M${n(x - 11 * t)} ${n(y)}Q${n(x - 11 * t)} ${n(y - 15 * t)} ${n(x)} ${n(y - 15 * t)}T${n(x + 11 * t)} ${n(y)}Q${n(x)} ${n(y + 5 * t)} ${n(x - 11 * t)} ${n(y)}Z`, '#c98f62', 'stroke-width="1"') + trait(`M${n(x - 9 * t)} ${n(y - 6 * t)}Q${n(x)} ${n(y - 2 * t)} ${n(x + 10 * t)} ${n(y - 6 * t)}M${n(x - 7 * t)} ${n(y - 11 * t)}Q${n(x)} ${n(y - 8 * t)} ${n(x + 8 * t)} ${n(y - 11 * t)}`, '#8a5434', 0.8) + fournaise(x - 2, y + 1.5, 7 * t, 7 * t) + fumee(x + 3, y - 17 * t, 0.6) + depuis(s, 4, () => embleme('farine', ...P(-20, 11), 0.27));
}, 4, 19);

const briqueterie: Plan = (s) => {
  semer(431 + s);
  const T = '#b04a32';
  // Four en ruche, chaque stade plus gros ; batterie de deux au stade 4.
  const four = (x: number, y: number, r: number, h: number): string => {
    const [cx, cy] = P(x, y);
    return ombre(x, y, r * 1.8) + fut(x, y, 0, r, h, '#b8583c', r * 0.92) + chemin(`M${n(cx - r * 1.2)} ${n(cy - h)}Q${n(cx - r * 1.1)} ${n(cy - h - r * 1.5)} ${n(cx)} ${n(cy - h - r * 1.6)}T${n(cx + r * 1.2)} ${n(cy - h)}A${n(r * 1.2)} ${n(r * 0.55)} 0 0 1 ${n(cx - r * 1.2)} ${n(cy - h)}Z`, '#c4654a', 'stroke-width=".9"') + trait(`M${n(cx - r * 1.05)} ${n(cy - h - r * 0.6)}Q${n(cx)} ${n(cy - h - r * 0.1)} ${n(cx + r * 1.05)} ${n(cy - h - r * 0.6)}M${n(cx - r * 0.75)} ${n(cy - h - r * 1.15)}Q${n(cx)} ${n(cy - h - r * 0.75)} ${n(cx + r * 0.75)} ${n(cy - h - r * 1.15)}`, '#7c2f1e', 0.8) + rect(cx - 2.6, cy - h - r * 1.6 - 5, 5.2, 7, '#8a4a38', 'stroke-width=".9"') + fumee(cx, cy - h - r * 1.6 - 7, 0.8, '#d9cfc4') + fournaise(cx - r * 0.35, cy + r * 0.52, r * 0.85, r * 0.95);
  };
  return terrainBati(s, '#bd8a62') + depuis(s, 3, () => batisse(s, -25, -28, 25, 17, { toit: T, axe: 'x', sansTour: s < 5 })) + depuis(s, 4, () => four(18, -14, 7, 12)) + four(par(s, -2, -4, 10, 6, 6), par(s, -8, -8, -5, -2, -2), par(s, 9, 11, 10, 10, 11), par(s, 10, 14, 15, 16, 18)) + depuis(s, 2, () => embleme('briques', ...P(-15, 15), 0.34)) + enseigne('briques', s, 12, 17);
};

const charbonniere: Plan = (s) => {
  semer(441 + s);
  const butte = (x: number, y: number, t: number): string => {
    const [X, Y] = P(x, y);
    return ombreSol(X + 3, Y, 21 * t, 7 * t, 0.55) + chemin(`M${n(X - 19 * t)} ${n(Y)}Q${n(X - 14 * t)} ${n(Y - 21 * t)} ${n(X)} ${n(Y - 25 * t)}Q${n(X + 14 * t)} ${n(Y - 21 * t)} ${n(X + 19 * t)} ${n(Y)}Q${n(X)} ${n(Y + 9 * t)} ${n(X - 19 * t)} ${n(Y)}Z`, '#54483f', 'stroke-width="1"') + trait(`M${n(X - 12 * t)} ${n(Y - 9 * t)}l${n(3 * t)} ${n(-6 * t)}M${n(X - 4 * t)} ${n(Y - 4 * t)}l${n(1 * t)} ${n(-9 * t)}M${n(X + 6 * t)} ${n(Y - 5 * t)}l${n(-1 * t)} ${n(-9 * t)}M${n(X + 13 * t)} ${n(Y - 6 * t)}l${n(-3 * t)} ${n(-7 * t)}`, '#7f7164', 1.2) + [[-7, 1, 2.2], [3, 3, 2.6], [11, 0, 2]].map(([a, b, r]) => cercle(X + a! * t, Y + b! * t, r! * 2.6 * t, doux('#ff8a30', 0.9)) + ellipse(X + a! * t, Y + b! * t, r! * t, r! * 0.8 * t, '#ffc060', 'stroke="#5a1c08" stroke-width=".8"')).join('') + fumee(X, Y - 27 * t, 1.15 * t, '#cfc8c0');
  };
  return terrainBati(s, '#8d7a62') + depuis(s, 3, () => batisse(s, -24, -30, 26, 17, { toit: '#5a544e', axe: 'x', sansTour: s < 5 })) + depuis(s, 4, () => butte(19, -11, 0.72)) + pile(...P(par(s, 15, 16, 19, 23, 23), par(s, -4, -3, 1, 8, 8)), par(s, 2, 3, 3, 2, 3), 2.8, 9) + butte(par(s, -4, -5, -4, -3, -3), par(s, 0, 0, 3, 5, 5), par(s, 0.85, 1.05, 1.05, 1.1, 1.18)) + enseigne('charbon', s, 13, 20, 0.95);
};

const brasserie: Plan = (s) => maison(s, { toit: '#8f9a3a', axe: 'x', graine: 45, fume: true }) + depuis(s, 3, () => tonneau(...P(22, -1), 1.05)) + tonneau(...P(19, 6), par(s, 1.2, 1.35, 1.5, 1.6, 1.7)) + depuis(s, 2, () => tonneau(...P(11, 12), 1.2)) + depuis(s, 4, () => tonneau(...P(-22, 11), 1.1)) + embleme('houblon', ...P(1, 20), par(s, 0.42, 0.44, 0.47, 0.5, 0.53));

const tisserand = metier({ toit: '#a5477a', axe: 'y', graine: 46 }, 'etoffe', (s) => depuis(s, 2, () => {
  // Fil à sécher : draps teints.
  const a = P(15, -6), b = P(15, 16);
  return baton(`M${n(a[0])} ${n(a[1])}v-19M${n(b[0])} ${n(b[1])}v-19`, C.bois, 1.4) + trait(`M${n(a[0])} ${n(a[1] - 18)}L${n(b[0])} ${n(b[1] - 18)}`, '#4a3420', 0.8) + ['#c9a13a', C.azurClair, '#c25a90'].slice(0, par(s, 0, 1, 2, 3, 3)).map((c, i) => { const f = (q: number): Pt => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - 18]; const p = f(0.08 + i * 0.3), q = f(0.32 + i * 0.3); return poly([p, q, [q[0], q[1] + 13], [p[0], p[1] + 13]], c, 'stroke-width=".8"'); }).join('');
}), 1, 19);

const saloir = metier({ toit: '#5f86a0', axe: 'x', graine: 47 }, 'vivres', (s) => depuis(s, 2, () => embleme('sel', ...P(20, 8), par(s, 0, 0.28, 0.3, 0.33, 0.36))) + depuis(s, 3, () => embleme('poisson', ...P(-15, 13), 0.36)) + depuis(s, 5, () => tonneau(...P(23, 0), 1)));

// ── Métal : fourneaux et forges ──

/** Haut fourneau tronconique en pierre, gueule rougeoyante. */
const fourneau = (x: number, y: number, r: number, h: number, c: string): string => {
  const [cx, cy] = P(x, y);
  return ombre(x, y, r * 1.8) + fut(x, y, 0, r, h, c, r * 0.62) + ellipse(cx, cy - h, r * 0.79, r * 0.39, '#2a1a18', 'stroke-width=".9"') + ellipse(cx, cy - h, r * 0.6, r * 0.27, '#ff9a3c', SC) + cercle(cx, cy - h - 2, r * 1.1, doux('#ff9a3c', 0.7)) + trait(`M${n(cx - r * 1.12)} ${n(cy - h * 0.3)}A${n(r * 1.12)} ${n(r * 0.54)} 0 0 0 ${n(cx + r * 1.12)} ${n(cy - h * 0.3)}M${n(cx - r * 0.93)} ${n(cy - h * 0.68)}A${n(r * 0.93)} ${n(r * 0.45)} 0 0 0 ${n(cx + r * 0.93)} ${n(cy - h * 0.68)}`, '#4d4a4a', 1.8) + fournaise(cx - r * 0.3, cy + r * 0.55, r * 0.95, r) + fumee(cx + 1, cy - h - 5, 0.95, '#c9c0b8');
};
const fonderie: Plan = (s) => {
  semer(481 + s);
  return terrainBati(s, '#a08c78') + depuis(s, 2, () => batisse(s, -25, -27, 24, 18, { toit: '#7a4a3a', axe: 'x', sansTour: true })) + depuis(s, 4, () => fourneau(17, -17, 7, par(s, 0, 0, 0, 27, 33), '#8a7f78')) + fourneau(par(s, -2, 11, 10, 8, 8), par(s, -5, -6, -5, -2, -2), par(s, 8, 9, 10.5, 11, 12), par(s, 20, 26, 32, 38, 44), '#978a80') + depuis(s, 2, () => embleme('minerai', ...P(-17, 12), par(s, 0, 0.26, 0.3, 0.33, 0.35))) + enseigne('fer', s, 11, 18);
};
const forgeOutils = metier({ toit: '#4f5f70', axe: 'y', graine: 49, fume: true }, 'outils', (s) => { const [x, y] = P(18, 6); return enclume(x, y, par(s, 0.95, 1, 1.05, 1.1, 1.15)) + depuis(s, 3, () => { const [a, b] = P(-20, 9); return fournaise(a, b, 8, 9); }) + depuis(s, 4, () => caisse(22, -5, 0, 6)); }, 2, 20);
const armurerie = metier({ toit: '#8c2f2a', axe: 'x', graine: 50, fume: true }, 'armes', (s) => depuis(s, 2, () => { const [x, y] = P(19, 5); return ombreSol(x, y, 9, 3, 0.5) + baton(`M${n(x - 7)} ${n(y)}v-17M${n(x + 7)} ${n(y)}v-17M${n(x - 8)} ${n(y - 15)}h16`, C.bois, 1.5) + [-4, 1, 6].map((k) => trait(`M${n(x + k - 1)} ${n(y - 1)}v-21`, contour(C.acier), 2.6) + trait(`M${n(x + k - 1)} ${n(y - 1)}v-21`, C.acier, 1.3) + trait(`M${n(x + k - 3)} ${n(y - 6)}h4`, C.or, 1.4)).join(''); }) + depuis(s, 3, () => groupe(ecuMur(), `translate(${P(-16, 13).map(n).join(' ')}) scale(.9)`)), 5, 20);
const ecuMur = (): string => ombreSol(0, 0, 9, 3, 0.5) + chemin('M-8 -20H8V-9Q7 -2 0 1Q-7 -2 -8 -9Z', C.gueules, 'stroke-width="1"') + chemin('M0 -20H8V-9Q7 -2 0 1Z', C.or, 'stroke-width=".6"') + trait('M-8 -20H8V-9Q7 -2 0 1Q-7 -2 -8 -9Z', '#8a9099', 1.4);
const acierie: Plan = (s) => {
  semer(511 + s);
  const tuyau = (x: number, y: number, h: number): string => tourRonde(x, y, 0, 3.6, h, '#8d95a3', null) + fumee(...P(x, y, h + 6), 0.9, '#bfc6d0');
  return terrainBati(s, '#97958f') + depuis(s, 2, () => tuyau(par(s, 0, -12, -16, -18, -19), -20, par(s, 0, 30, 38, 42, 47))) + depuis(s, 4, () => tuyau(-6, -25, par(s, 0, 0, 0, 37, 42))) + batisse(s, -20, -24, 30, 20, { toit: '#3f6796', axe: 'x', sansTour: true, mur: '#d5d9de' }) + depuis(s, 3, () => annexe(s, 11, -18, 12, 14, 'y', '#3f6796')) + depuis(s, 1, () => { const [x, y] = P(-14, 11); return fournaise(x, y, par(s, 7, 9, 10, 11, 12), par(s, 8, 10, 11, 12, 13)); }) + enseigne('acier', s, 10, 18);
};
const joaillier = metier({ toit: '#c0588e', axe: 'y', graine: 52, meuble: '#ffc0de' }, 'bijoux', (s) => depuis(s, 2, () => embleme('gemmes', ...P(19, 7), par(s, 0, 0.26, 0.29, 0.32, 0.35))) + depuis(s, 4, () => embleme('diamants', ...P(-19, 11), 0.32)), 3, 20);
const forgeRoyale: Plan = (s) => maison(s, { toit: '#5e3f86', axe: 'y', graine: 53, fume: true, meuble: C.or }) + enclume(...P(19, 6), par(s, 1, 1.05, 1.1, 1.15, 1.2), '#59606e') + depuis(s, 3, () => fournaise(...P(-20, 9), 9, 11)) + depuis(s, 4, () => embleme('autorite', ...P(22, -4), 0.3)) + enseigne('damas', s, 3, 20, 1.08);

/** Forge céleste, bâtiment unique : rotonde sombre, veines lumineuses, anneau d'éclats. */
const forgeCeleste: Plan = () => {
  semer(541);
  const nuit = '#5b5470', N2 = '#3d3560';
  const [x, y] = P(-2, -6);
  return ellipse(48, 74, 47, 34, doux('#7a5cff', 0.8)) + terrainBati(5, '#7d748c') + ombre(0, -4, 38, 17) + cristal(...P(20, -22), 26, 5, 3) + cristal(...P(-22, -10), 24, 5, -3) + tourRonde(-17, -20, 0, 5.4, 46, nuit, N2, 18) + tourRonde(16, -20, 0, 5.4, 42, nuit, N2, 18) +
    fut(-2, -6, 0, 17, 26, nuit) + trait(`M${n(x - 21)} ${n(y - 18)}A21.6 10.5 0 0 0 ${n(x + 21)} ${n(y - 18)}`, '#a48cf5', 1.8) + trait(`M${n(x - 21)} ${n(y - 6)}A21.6 10.5 0 0 0 ${n(x + 21)} ${n(y - 6)}`, '#a48cf5', 1.2) + cone(x, y - 26, 24, 11.5, 17, N2) + fut(-2, -6, 34, 6, 9, nuit) + cercle(x, y - 48, 13, doux('#cbbcff', 0.95)) + cristal(x, y - 41, 27, 5.4, 0) +
    chemin(`M${n(x - 12)} ${n(y + 8)}v-12a6 6 0 0 1 12 0v14z`, '#8d7bd8', `stroke="${C.or}" stroke-width="1.6"`) + cercle(x - 6, y - 1, 12, doux('#d9ccff', 0.9)) + cristal(...P(-20, 14), 17, 4, -2) + cristal(...P(24, 4), 20, 4.4, 3) + enclume(...P(6, 20), 1.35, '#7566b8') + cercle(P(6, 20)[0], P(6, 20)[1] - 26, 11, doux('#efe8ff', 0.95)) + cristal(P(6, 20)[0], P(6, 20)[1] - 22, 12, 3, 0);
};

// ── Commerce ──

const denrees = (nom: string, t: number) => (x: number, y: number): string => embleme(nom, x, y + 2, t, false);
const etal: Plan = (s) => {
  semer(601 + s);
  const V = '#4f8a45';
  return terrainBati(s) + depuis(s, 4, () => batisse(s === 5 ? 4 : 3, -23, -29, 27, 18, { toit: V, axe: 'x' })) + depuis(s, 3, () => echoppe(par(s, 0, 0, 6, 9, 9), par(s, 0, 0, -16, -14, -14), 15, C.or, (x, y) => tasRond(x, y, '#c4502f'))) + echoppe(par(s, -10, -11, -17, -17, -18), par(s, -4, -4, 0, 2, 3), par(s, 15, 19, 20, 21, 22), V, denrees('ble', 0.27)) + depuis(s, 2, () => embleme('farine', ...P(16, 8), 0.28) + embleme('farine', ...P(21, 4), 0.24)) + depuis(s, 5, () => caisse(-24, 16, 0, 6) + drapeau3d(-22, -10, 0, 44, V, 1)) + embleme('ble', ...P(9, 19), par(s, 0.38, 0.4, 0.43, 0.46, 0.5));
};
const marche: Plan = (s) => {
  semer(611 + s);
  const R = C.gueules;
  const lots: [number, number, string, string][] = [[-20, 1, R, '#d9b077'], [3, 3, '#d9a02e', '#e9dfc6'], [-20, -19, C.azur, '#c4502f'], [3, -18, '#5f8f45', '#e0a030']];
  const choix = par(s, [1], [0, 1], [3, 0, 1], [2, 3, 0, 1], [2, 3, 0, 1]);
  return terrainBati(s) + (s === 5 ? ombre(-8, -30, 24) + corps(-22, -38, 26, 13, 20, 12, 'x', maconnerie(C.pierreClair), tuiles(R), (w) => fenetre(4, 5) + fenetre(w - 7, 5) + banniere(w / 2 - 2, 3, 4, 9, R, C.or), rien, C.or) : s === 4 ? annexe(4, -12, -38, 22, 13, 'x', R) : '') + choix.map((i) => { const [x, y, c, d] = lots[i]!; return echoppe(x - (s === 1 ? 12 : 0), y - (s === 1 ? 6 : 0), 17, c, (a, b) => tasRond(a, b, d, 1.1)); }).join('') + depuis(s, 2, () => caisse(-3, 17, 0, 5)) + depuis(s, 3, () => embleme('laine', ...P(-13, 20), 0.28)) + enseigne('or', s, 12, 21, 0.85);
};
const taverne = metier({ toit: '#a8702c', axe: 'x', graine: 62, fume: true }, 'biere', (s) => {
  const table = (x: number, y: number): string => { const [X, Y] = P(x, y); return ombreSol(X, Y, 8, 3, 0.5) + baton(`M${n(X)} ${n(Y)}v-6`, C.bois, 1.8) + ellipse(X, Y - 7, 7, 3.2, C.boisClair, 'stroke-width=".9"') + rect(X - 3, Y - 11, 2.6, 3.6, '#e0a040', 'stroke-width=".6"') + rect(X + 1, Y - 10.6, 2.6, 3.6, '#e0a040', 'stroke-width=".6"'); };
  return depuis(s, 2, () => table(19, 6)) + depuis(s, 3, () => table(-16, 13)) + depuis(s, 4, () => tonneau(...P(23, -3), 1.1));
}, 5, 20);
const halle: Plan = (s) => {
  semer(631 + s);
  // Halle ouverte sur piliers : le toit orange grandit, puis un beffroi le coiffe.
  const T = '#c8682a', l = par(s, 24, 28, 34, 38, 40), p = par(s, 16, 19, 22, 24, 25), h = par(s, 13, 14, 15, 17, 18), x = -l / 2 - 2, y = -p + 3;
  const pil = (a: number, b: number): string => (s >= 4 ? boite(a - 1.4, b - 1.4, 0, 2.8, 2.8, h, maconnerie(C.pierreClair)) : poteau(a, b, h, 2));
  const xs = [0, 0.33, 0.67, 1].map((k) => x + 1.4 + (l - 2.8) * k);
  const faitage = p * 0.62;
  return terrainBati(s, s >= 4 ? '#bba98a' : '#b79666') + ombre(x + l / 2, y + p / 2, l * 1.05) + xs.map((a) => pil(a, y + 1.4)).join('') + embleme('etoffe', ...P(x + l * 0.24, y + p * 0.6), 0.27) + embleme('outils', ...P(x + l * 0.52, y + p * 0.6), 0.27) + embleme('cuir', ...P(x + l * 0.8, y + p * 0.6), 0.27) + xs.map((a) => pil(a, y + p - 1.4)).join('') +
    toit(x, y, h, l, p, faitage, 'x', s === 1 ? chaumeTeinte(T) : tuiles(T), s >= 4 ? maconnerie(C.pierreClair) : planches(C.boisClair), s === 5 ? C.or : C.boisSombre, 2) + depuis(s, 3, () => boite(x + l / 2 - 4, y + p / 2 - 4, h + faitage - 4, 8, 8, par(s, 0, 0, 8, 12, 17), s >= 4 ? maconnerie(C.pierreClair) : planches(C.boisClair)) + pavillon(x + l / 2 - 4, y + p / 2 - 4, h + faitage - 4 + par(s, 0, 0, 8, 12, 17), 8, 8, 9, tuiles(T))) + depuis(s, 5, () => drapeau3d(x + l / 2, y + p / 2, h + faitage + 22, 7, C.or, 1)) + enseigne('commerce', s, 10, 21, 0.95);
};
const ancre = (x: number, y: number, t: number): string => ombreSol(x, y, 13 * t, 4 * t, 0.5) + groupe(trait('M0 -27V-3M-7 -22H7M-13 -10Q-11 0 0 0T13 -10', '#23303c', 6) + trait('M0 -27V-3M-7 -22H7M-13 -10Q-11 0 0 0T13 -10', '#7d93a6', 3.4) + trait('M-.8 -26V-5', '#dbe7ef', 1) + cercle(0, -30, 3.4, 'none', 'stroke="#23303c" stroke-width="4.4"') + cercle(0, -30, 3.4, 'none', 'stroke="#7d93a6" stroke-width="2"') + poly([[-16, -8], [-12, -15], [-8, -9]], '#7d93a6', 'stroke-width=".9"') + poly([[16, -8], [12, -15], [8, -9]], '#7d93a6', 'stroke-width=".9"'), `translate(${n(x)} ${n(y)}) scale(${t})`);
const comptoir: Plan = (s) => {
  semer(641 + s);
  const T = '#2f8f86';
  return terrainBati(s, '#c9b07c') + bassin(par(s, 0.86, 0.92, 1, 1.05, 1.08)) + quai(-24, -5, par(s, 26, 34, 40, 46, 48), 9, s >= 3) + depuis(s, 4, () => annexe(s, 9, -21, 14, 14, 'y', T)) + batisse(s, -23, -26, 29, 19, { toit: T, axe: 'x' }) + depuis(s, 3, () => grue(13, -8, par(s, 0, 0, 25, 28, 31))) + bateau(...P(17, 15), par(s, 0.8, 0.95, 1.05, 1.15, 1.25), C.blanc, T) + caisse(-20, -3, 5, 6) + depuis(s, 2, () => caisse(-12, -2, 5, 5) + caisse(-19, -2.5, 11, 4.5)) + depuis(s, 4, () => tonneau(...P(3, -1, 5), 0.85)) + ancre(...P(-10, 20), par(s, 0.8, 0.85, 0.9, 0.95, 1));
};
const hotelMonnaie: Plan = (s) => {
  semer(651 + s);
  if (s <= 2) return maison(s, { toit: '#6b7f8c', axe: 'y', graine: 65, mur: '#e6dfcb' }) + depuis(s, 2, () => embleme('argent', ...P(19, 7), 0.28)) + enseigne('or', s, 4, 20, 1.05);
  // Fronton et colonnes de pierre blanche, coupole dorée au stade 5.
  const m = '#ddd3bb', l = par(s, 0, 0, 26, 32, 34), p = par(s, 0, 0, 22, 25, 26), h = par(s, 0, 0, 17, 21, 23), x = -l / 2 - 1, y = -p + 1;
  let col = '';
  const nb = par(s, 0, 0, 4, 5, 6);
  for (let i = 0; i < nb; i++) col += fut(x + 2 + ((l - 4) * i) / (nb - 1), y + p + 3, 2, 1.3, h - 3, '#f0e8d4', 1.2, 0);
  const [cx, cy] = P(x + l / 2, y + p / 2, h + 9);
  return terrainBati(s, '#bba98a') + ombre(0, -8, l * 1.1) + boite(x - 2, y - 2, 0, l + 4, p + 9, 2, maconnerie(m, 2), maconnerie(m, 5)) + boite(x, y, 2, l, p, h, maconnerie(m, 4)) + surFace(faceY(x, y + p, 2, l, h), (w, q) => porte(w / 2 - 3.4, q, 6.8, 11)) + surFace(faceX(x + l, y, 2, p, h), (w) => fenetre(w * 0.25, 5, 3, 6) + fenetre(w * 0.62, 5, 3, 6)) + col +
    boite(x - 1, y + p, h, l + 2, 5.5, 3, maconnerie(m, 3)) + toit(x - 1, y - 1, h + 3, l + 2, p + 6.5, 9, 'y', tuiles('#6b7f8c'), maconnerie(m, 3), s === 5 ? C.or : m, 1) + piece(...P(x + l / 2, y + p + 5.5, h + 6.5), 3.4) + (s === 5 ? fut(x + l / 2, y + p / 2, h + 5, 8, 9, m, 8, 0) + chemin(`M${n(cx - 12)} ${n(cy - 5)}Q${n(cx - 11.5)} ${n(cy - 17)} ${n(cx)} ${n(cy - 19)}Q${n(cx + 11.5)} ${n(cy - 17)} ${n(cx + 12)} ${n(cy - 5)}A12 5.4 0 0 1 ${n(cx - 12)} ${n(cy - 5)}Z`, C.or, 'stroke-width=".9"') + cercle(cx, cy - 21, 1.8, C.orClair, 'stroke-width=".7"') : '') + embleme('argent', ...P(-19, 14), 0.32) + enseigne('or', s, 9, 21, 1.05);
};
const guilde: Plan = (s) => {
  semer(661 + s);
  const T = '#5a3a86';
  if (s <= 2) return maison(s, { toit: T, axe: 'y', graine: 66, meuble: C.or }) + enseigne('commerce', s, 4, 20, 1.02);
  // Rangée de hautes maisons à pignon, comme sur une grand-place.
  const m = (x: number, y: number, h: number, mur: string, t: string): string => ombre(x + 6, y + 10, 16) + corps(x, y, 13, 22, h, 11, 'y', s >= 5 ? maconnerie(mur) : colombage(mur), tuiles(t), (w, q) => porte(w / 2 - 2.4, q, 4.8, 8) + [3, 10].filter((z) => z < q - 11).map((z) => fenetre(2, z) + fenetre(w - 4.6, z)).join('') + fenetre(w / 2 - 1.3, -5), (w, q) => [3, 10].filter((z) => z < q - 5).map((z) => fenetre(5, z) + fenetre(w - 8, z)).join(''), s === 5 ? C.or : C.boisSombre);
  return terrainBati(s, '#bba98a') + m(-22, -24, par(s, 0, 0, 20, 25, 29), '#ecd9ac', T) + (s >= 4 ? tourRonde(-3, -26, 0, 4.6, par(s, 0, 0, 0, 40, 46), C.pierreClair, C.or, 14) : '') + m(-8, -21, par(s, 0, 0, 24, 30, 35), '#d9b8a0', '#7c4a9c') + m(6, -18, par(s, 0, 0, 18, 22, 26), '#dfe0c8', T) + (s === 5 ? drapeau3d(-15, -2, 40, 6, C.or, 0.9) : '') + depuis(s, 4, () => embleme('bijoux', ...P(-18, 14), 0.32) + embleme('vin', ...P(22, 12), 0.3)) + enseigne('commerce', s, 8, 21, 1.02);
};

export const ATELIERS: Record<string, Plan> = {
  scierie: (s) => scierie(s), 'atelier-bois': atelierBois, boulangerie, briqueterie, charbonniere, brasserie, tisserand, saloir, fonderie, 'forge-outils': forgeOutils, armurerie, acierie, joaillier, 'forge-royale': forgeRoyale, 'forge-celeste': forgeCeleste,
  etal, marche, taverne, halle, comptoir, 'hotel-monnaie': hotelMonnaie, guilde,
};
