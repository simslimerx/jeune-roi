// Lieux 's.<kind>.<etat>' (96 × 104, ancrés comme les bâtiments) et marques de gisement 'd.<deposit>'.
import { Deposit } from '../contracts';
import { H, L } from './batiments';
import {
  P, boite, caisse, colombage, corps, cour, creneaux3d, crepi, cristal, drapeau3d, faceX, faceY, fenetre, flamme, fut, maconnerie, meurtriere, ombre, palissade, pavillon, porte, rien, semer, surFace, tente, tourCarree, tourRonde, tuiles, chaume,
} from './kit';
import { VERTS, feuillage, rocher, touffe } from './motifs';
import { C } from './palette';
import { SC, baton, carre, cercle, chemin, contour, doux, eclaire, ellipse, fonce, groupe, hasard, image, n, ombreSol, poly, rect, tache, trait, vertical, type Famille, type Pt } from './outils';

const NEUTRE = '#d9c9a2';

type Couv = string | 'chaume';
/** Petite maison d'un hameau ; `axe` alterne pour varier les silhouettes. */
const logis = (x: number, y: number, t: number, c: Couv, axe: 'x' | 'y', pans = false): string => {
  const dx = (axe === 'x' ? 14 : 11) * t, dy = (axe === 'x' ? 11 : 14) * t, h = 7.5 * t;
  return ombre(x + dx / 2, y + dy / 2, 13 * t) + corps(x, y, dx, dy, h, 8 * t, axe, pans ? colombage(C.blanc) : crepi(C.blanc), c === 'chaume' ? chaume() : tuiles(c), (w, q) => porte(1.6 * t, q, 3.6 * t, 5.6 * t) + (axe === 'x' ? fenetre(w - 5 * t, 2 * t, 2.4 * t, 3 * t) : ''), (w) => fenetre(w / 2 - 1.2, 2 * t, 2.4 * t, 3 * t));
};
const eglise = (x: number, y: number, t: number): string =>
  ombre(x + 9 * t, y + 5 * t, 18 * t) + boite(x - 7 * t, y, 0, 8 * t, 8 * t, 21 * t, maconnerie(C.pierreClair)) + surFace(faceY(x - 7 * t, y + 8 * t, 0, 8 * t, 21 * t), (w) => fenetre(w / 2 - 1.2, 3 * t, 2.4, 4)) + pavillon(x - 7 * t, y, 21 * t, 8 * t, 8 * t, 17 * t, tuiles(C.ardoise)) +
  corps(x + t, y - t, 17 * t, 10 * t, 10 * t, 9 * t, 'x', maconnerie(C.pierreClair), tuiles(C.ardoise), (w) => [0.2, 0.5, 0.8].map((k) => fenetre(w * k - 1, 2.5 * t, 2, 4.5 * t)).join(''), rien);

/** Village abandonné : murs gris, toits crevés, arbre mort, ronces. */
function ruines(): string {
  const r = semer(91);
  const mur = '#a89f8c', c = '#857a66';
  const trou = (x: number, y: number, a: number, b: number): string => chemin(tache(x, y, a, b, r, 8, 0.4), vertical([0, '#1c1418'], [1, '#4a3a2e']), `stroke="${contour(c)}" stroke-width=".9"`) + trait(`M${n(x - a * 0.7)} ${n(y - b * 0.5)}l${n(a * 1.3)} ${n(b * 0.9)}M${n(x - a * 0.2)} ${n(y - b * 0.8)}l${n(a * 0.9)} ${n(b * 0.8)}`, '#6b5236', 1.2);
  const maison = (x: number, y: number, t: number, axe: 'x' | 'y'): string => ombre(x + 7, y + 6, 14 * t) + corps(x, y, 15 * t, 12 * t, 8 * t, 9 * t, axe, crepi(mur), chaume(c), (_w, h) => rect(3, h - 7, 4, 7, '#241a1c', SC), (w) => fenetre(w / 2 - 1.2, 2.5, 2.4, 3.4, false), '#5b4a38');
  const [ax, ay] = P(17, -12);
  return cour(42, 19, '#9d9272') + maison(-20, -20, 1, 'y') + trou(P(-9, -13, 13)[0], P(-9, -13, 13)[1], 4, 4) +
    baton(`M${ax} ${ay}Q${ax - 2} ${ay - 16} ${ax} ${ay - 30}M${ax - 0.6} ${ay - 15}L${ax - 9} ${ay - 26}M${ax} ${ay - 20}L${ax + 9} ${ay - 32}M${ax + 5} ${ay - 27}L${ax + 12} ${ay - 27}M${ax - 6} ${ay - 22}L${ax - 11} ${ay - 21}`, '#6a5747', 1.5) +
    maison(-14, 2, 1.12, 'x') + trou(P(-6, 14, 14)[0] + 2, P(-6, 14, 14)[1] - 1, 5.5, 4) +
    boite(9, 8, 0, 11, 3, 6, maconnerie(mur)) + boite(9, 8, 0, 3, 11, 9, maconnerie(mur)) + rocher(...P(19, 17), 4, mur, r) + rocher(...P(14, 21), 2.6, mur, r) + touffe(...P(3, 21), 7, '#76803e', r) + touffe(...P(20, 0), 8, '#6d7a3a', r) + touffe(...P(-20, 14), 6, '#76803e', r);
}

/** Village rallié, du hameau (1) à la cité (5) : on compte les toits, puis viennent église, murs et tours. */
function village(niv: number): string {
  const r = semer(100 + niv);
  const T = C.tuile, A = C.ardoise, V = '#7c8a4c', O = '#c98a3c';
  const arbre = (x: number, y: number, t: number): string => { const [X, Y] = P(x, y); return ombreSol(X + 1, Y, 7 * t, 2.4 * t, 0.5) + baton(`M${n(X)} ${n(Y)}v${n(-6 * t)}`, '#6d4a2d', 1.3) + feuillage(X, Y - 10 * t, 5 * t, 6 * t, VERTS[Math.round(x + 40) % 4]!, r); };
  if (niv === 1) return cour(33, 15) + arbre(-16, -14, 1.2) + logis(-9, -14, 1.1, 'chaume', 'x') + logis(-9, 5, 1.05, 'chaume', 'y') + arbre(14, 4, 1);
  if (niv === 2) return cour(38, 18) + arbre(-22, -10, 1.1) + logis(-13, -20, 1.1, T, 'x') + logis(6, -14, 1.05, 'chaume', 'y') + logis(-20, 1, 1.05, 'chaume', 'y') + logis(0, 8, 1.15, T, 'x') + arbre(18, 8, 1);
  if (niv === 3) return cour(43, 20) + logis(-24, -14, 1, T, 'y') + eglise(-6, -20, 1.05) + logis(16, -12, 1, O, 'y', true) + logis(-22, 6, 1.05, V, 'x', true) + logis(-3, 4, 1.1, T, 'y') + logis(12, 8, 1.1, A, 'x', true) + arbre(-6, 24, 1);
  const g = niv === 5;
  const mur = C.pierreClair, e = 22, hm = g ? 9 : 7;
  const maisons = ([[-19, -19, T, 'x'], [2, -21, O, 'y'], [13, -17, A, 'x'], [-21, -5, V, 'y'], [9, -4, T, 'y'], [-19, 9, T, 'x'], [-3, 9, A, 'y'], [8, 10, O, 'x']] as [number, number, string, 'x' | 'y'][]);
  return cour(47, 22) + ombre(0, 0, 46, 21) + boite(-e, -e, 0, 2 * e, 2.4, hm, maconnerie(mur)) + boite(-e, -e, 0, 2.4, 2 * e, hm, maconnerie(mur)) + tourRonde(-e, -e, 0, 4, hm + 8, mur, g ? A : T) +
    maisons.slice(0, 4).map(([x, y, c, a]) => logis(x, y, g ? 1.08 : 0.98, c, a, true)).join('') + (g ? eglise(-7, -9, 1.35) : eglise(-8, -7, 1)) + maisons.slice(4).map(([x, y, c, a]) => logis(x, y, g ? 1.08 : 0.98, c, a, true)).join('') +
    tourRonde(e, -e, 0, 4, hm + 7, mur, g ? A : T) + tourRonde(-e, e, 0, 4, hm + 7, mur, g ? A : T) + boite(-e, e - 2.4, 0, 2 * e, 2.4, hm, maconnerie(mur)) + creneaux3d(-e, e - 2.4, hm, 2 * e, 2.4, mur, 2) + surFace(faceY(-e, e, 0, 2 * e, hm), (w, h) => porte(w / 2 - 3, h, 6, hm - 0.8)) + boite(e - 2.4, -e, 0, 2.4, 2 * e, hm, maconnerie(mur)) + creneaux3d(e - 2.4, -e, hm, 2.4, 2 * e, mur, 2) + tourRonde(e, e, 0, 4.4, hm + 8, mur, g ? A : T) +
    (g ? drapeau3d(e, e, hm + 19, 7, C.or, 0.9) + drapeau3d(-e, e, hm + 17, 7, C.or, 0.9) : '');
}

/** Camp de bandits : tentes de peaux, feu, totem au crâne, pieux de travers. */
function campBandits(): string {
  semer(92);
  const [x, y] = P(1, -3), [fx, fy] = P(3, 13);
  const crane = (X: number, Y: number, t: number): string => groupe(chemin('M-4 0Q-5 -6 0 -6.5Q5 -6 4 0L2.6 1V3H-2.6V1Z', '#eee3c8', 'stroke-width=".9"') + trait('M-1.8 -1.6h.1M1.8 -1.6h.1', '#241818', 2.4) + trait('M-1 2.6V1.4M1 2.6V1.4', '#241818', 0.6), `translate(${X} ${Y}) scale(${t})`);
  return cour(41, 19, '#a58a60') + palissade(-21, -20, 6, -22, 9) + palissade(-21, -20, -22, -2, 9) + tente(-17, -13, 15, 14, 16, '#7a5238', null) + tente(5, -17, 15, 15, 15, '#6b4632', null) +
    baton(`M${x} ${y}V${y - 40}M${x - 8} ${y - 32}H${x + 8}`, C.bois, 1.7) + chemin(`M${x - 7} ${y - 31}H${x + 7}V${y - 17}l-3.5 -2.500l-3.5 3l-3.5 -3l-3.5 2.500Z`, '#33292c', 'stroke-width=".9"') + crane(x, y - 24, 1) + crane(x, y - 42, 1.15) +
    tente(-18, 5, 13, 13, 13, '#80563a', null) + ellipse(fx, fy, 7, 3.2, '#5d5650', 'stroke-width=".9"') + trait(`M${fx - 6} ${fy + 1}L${fx + 6} ${fy - 1.5}M${fx - 6} ${fy - 1.5}L${fx + 6} ${fy + 1}`, C.boisSombre, 2.2) + flamme(fx, fy, 1) + caisse(15, 9, 0, 6) + palissade(12, 21, 21, 14, 7);
}

/** Fort : tours carrées, cour, bannière neutre (le rendu ajoute la couleur du royaume). */
function fort(): string {
  semer(93);
  const c = '#a19a8d', e = 20;
  return cour(46, 21, '#a99a78') + ombre(0, 0, 44, 20) + boite(-e, -e, 0, 2 * e, 4, 12, maconnerie(c)) + boite(-e, -e, 0, 4, 2 * e, 12, maconnerie(c)) + tourCarree(-e - 3, -e - 3, 10, 21, c) + tourCarree(e - 7, -e - 3, 10, 20, c) + tourCarree(-e - 3, e - 7, 10, 20, c) +
    corps(-9, -12, 20, 15, 14, 10, 'x', maconnerie('#b5ab98'), tuiles('#6e6156'), (w) => fenetre(4, 4) + fenetre(w - 7, 4), (w) => fenetre(w / 2 - 1.3, 4)) + drapeau3d(-1, 4, 0, 44, NEUTRE, 1.4) +
    boite(-e, e - 4, 0, 2 * e, 4, 12, maconnerie(c)) + creneaux3d(-e, e - 4, 12, 2 * e, 4, c) + surFace(faceY(-e, e, 0, 2 * e, 12), (w, h) => porte(w / 2 - 3.5, h, 7, 9.5) + meurtriere(w * 0.32, 4) + meurtriere(w * 0.66, 4)) + boite(e - 4, -e, 0, 4, 2 * e, 12, maconnerie(c)) + creneaux3d(e - 4, -e, 12, 4, 2 * e, c) + surFace(faceX(e, -e, 0, 2 * e, 12), (w) => meurtriere(w * 0.4, 4) + meurtriere(w * 0.65, 4)) + tourCarree(e - 7, e - 7, 10, 21, c);
}

/** Capitale rivale : cité close, palais à coupole d'or, toits prune. */
function capitale(): string {
  semer(94);
  const mur = '#b9a68c', P1 = '#6d4a63', e = 22;
  return cour(47, 22, '#a8987a') + ombre(0, 0, 47, 22) + tourRonde(-e, -e, 0, 4.6, 20, mur, P1) + boite(-e, -e, 0, 2 * e, 3, 11, maconnerie(mur)) + boite(-e, -e, 0, 3, 2 * e, 11, maconnerie(mur)) +
    logis(-19, -14, 1, P1, 'y') + logis(10, -20, 1.05, '#8a5a50', 'x') + tourRonde(e, -e, 0, 4.6, 18, mur, P1) + tourRonde(-e, e, 0, 4.6, 18, mur, P1) +
    // Palais.
    boite(-11, -11, 0, 22, 20, 26, maconnerie(eclaire(mur, 0.25))) + surFace(faceY(-11, 9, 0, 22, 26), (w) => [0.18, 0.5, 0.82].map((k) => fenetre(w * k - 1.5, 6, 3, 7)).join('')) + surFace(faceX(11, -11, 0, 20, 26), (w) => fenetre(w * 0.3 - 1.5, 6, 3, 7) + fenetre(w * 0.7 - 1.5, 6, 3, 7)) + creneaux3d(-12, -12, 26, 24, 22, eclaire(mur, 0.2)) +
    fut(0, -1, 27, 7, 9, eclaire(mur, 0.3)) + coupole(...P(0, -1, 36), 10.5, 15) + tourRonde(-10, 8, 22, 2.8, 14, mur, C.or, 9) + tourRonde(10, -10, 22, 2.8, 14, mur, C.or, 9) +
    logis(-18, 8, 1, '#8a5a50', 'x') + logis(12, 2, 1, P1, 'y') + logis(1, 12, 0.95, P1, 'x') +
    boite(-e, e - 3, 0, 2 * e, 3, 12, maconnerie(mur)) + creneaux3d(-e, e - 3, 12, 2 * e, 3, mur, 2.3) + boite(e - 3, -e, 0, 3, 2 * e, 12, maconnerie(mur)) + creneaux3d(e - 3, -e, 12, 3, 2 * e, mur, 2.3) +
    boite(-7, e - 4, 0, 14, 5, 17, maconnerie(mur)) + surFace(faceY(-7, e + 1, 0, 14, 17), (w, h) => porte(w / 2 - 4, h, 8, 11)) + creneaux3d(-8, e - 5, 17, 16, 7, mur) + tourRonde(e, e, 0, 5, 19, mur, P1);
}
/** Coupole dorée à côtes, sommée d'une boule. */
const coupole = (x: number, y: number, r: number, h: number): string =>
  chemin(`M${n(x - r)} ${n(y)}Q${n(x - r * 1.1)} ${n(y - h * 0.75)} ${n(x)} ${n(y - h)}Q${n(x + r * 1.1)} ${n(y - h * 0.75)} ${n(x + r)} ${n(y)}A${n(r)} ${n(r * 0.45)} 0 0 1 ${n(x - r)} ${n(y)}Z`, C.or, 'stroke-width="1"') +
  trait(`M${n(x - r * 0.45)} ${n(y + r * 0.36)}Q${n(x - r * 0.6)} ${n(y - h * 0.6)} ${n(x)} ${n(y - h)}Q${n(x + r * 0.6)} ${n(y - h * 0.6)} ${n(x + r * 0.45)} ${n(y + r * 0.36)}`, C.orSombre, 0.9) + trait(`M${n(x - r * 0.72)} ${n(y - 1)}Q${n(x - r * 0.75)} ${n(y - h * 0.55)} ${n(x - r * 0.25)} ${n(y - h * 0.85)}`, '#fff6d0', 1.6, 'stroke-opacity=".8"') + baton(`M${n(x)} ${n(y - h)}v-5`, C.or, 1) + cercle(x, y - h - 6, 1.8, C.orClair, 'stroke-width=".7"');

/** Cratère de météorite : cuvette brûlée, lèvre de roche, éclats lumineux. */
function cratere(): string {
  const r = hasard(95);
  const X = 48, Y = 74;
  return (
    ellipse(X, Y - 4, 48, 34, doux('#7a5cff', 0.85)) + chemin(tache(X, Y + 2, 40, 20, r, 14, 0.12), '#5e5066', SC) + chemin(tache(X, Y, 37, 17.5, r, 13, 0.14), '#776880', 'stroke-width="1"') +
    ellipse(X, Y + 1, 27, 11.5, vertical([0, '#120a26'], [0.6, '#33206e'], [1, '#6a48e0'])) + ellipse(X, Y + 6, 20, 6.5, doux('#b49cff', 0.95)) + trait(`M${X - 26} ${Y + 4}Q${X} ${Y + 17} ${X + 26} ${Y + 4}`, '#a996c4', 1.4) +
    trait(`M${X - 20} ${Y - 2}l7 4l-1 4M${X + 19} ${Y - 1}l-6 3l2 4`, '#9f86ff', 1) +
    [[-31, -4, 5], [-22, -11, 4.5], [20, -12, 5], [31, -5, 5.5]].map(([a, b, t]) => rocher(X + a!, Y + b!, t!, '#6f6078', r)).join('') +
    cristal(X - 11, Y + 6, 24, 5, -5) + cristal(X + 12, Y + 6, 28, 5.5, 5) + cristal(X, Y + 9, 48, 8, 1) + cristal(X - 5, Y + 11, 13, 3.4, -3) + cristal(X + 7, Y + 11, 15, 3.6, 3) +
    [[-28, 11, 5], [-12, 17, 4], [16, 16, 5], [30, 9, 4.4]].map(([a, b, t]) => rocher(X + a!, Y + b!, t!, '#7d6d88', r)).join('') +
    trait(`M${X - 27} ${Y - 38}v6M${X - 30} ${Y - 35}h6M${X + 25} ${Y - 44}v6M${X + 22} ${Y - 41}h6M${X + 34} ${Y - 26}v4M${X + 32} ${Y - 24}h4`, '#efe8ff', 1.1));
}

export const LIEUX: Famille = {
  's.village.0': image(L, H, ruines),
  's.camp.0': image(L, H, campBandits),
  's.fort.0': image(L, H, fort),
  's.capitale.0': image(L, H, capitale),
  's.cratere.0': image(L, H, cratere),
};
for (let i = 1; i <= 5; i++) LIEUX[`s.village.${i}`] = image(L, H, () => village(i));

// ── Gisements ──

/** Tas de minerai : gangue de roche, pépites de la couleur du gisement. */
function tas(c: string, pepite: string, eclat = false): string {
  const r = hasard(Math.round(parseInt(c.slice(1), 16)));
  const p = (x: number, y: number, t: number): string => poly([[x - t, y], [x - t * 0.4, y - t * 0.9], [x + t * 0.6, y - t * 0.7], [x + t, y + t * 0.2], [x, y + t * 0.7]], pepite, 'stroke-width=".8"') + trait(`M${n(x - t * 0.5)} ${n(y - t * 0.3)}L${n(x + t * 0.1)} ${n(y - t * 0.5)}`, '#fff8e0', 0.9, 'stroke-opacity=".85"');
  return ellipse(33, 50, 29, 9, doux('#1c1420', 0.5)) + rocher(33, 32, 13, c, r) + rocher(18, 45, 13, c, r) + rocher(44, 45, 12.5, c, r) + rocher(32, 53, 8, eclaire(c, 0.08), r) + p(15, 38, 3.8) + p(23, 45, 2.8) + p(31, 24, 3.4) + p(42, 38, 4) + p(49, 43, 3) + p(31, 49, 2.8) + (eclat ? etincelle(50, 18, 7) + etincelle(12, 25, 4.5) : '');
}
export function taille(x: number, y: number, t: number, base: string, clair: string, sombre: string): string {
  const forme: Pt[] = [[-8, -10], [8, -10], [15, -2], [0, 14], [-15, -2]];
  return groupe(
    poly(forme, base, `stroke="${contour(sombre)}" stroke-width="${n(1.5 / t)}" stroke-linejoin="round"`) + poly([[-8, -10], [-4, -2], [-15, -2]], clair, SC) + poly([[-15, -2], [-4, -2], [0, 14]], eclaire(base, 0.18), SC) + poly([[8, -10], [15, -2], [4, -2]], base, SC) + poly([[15, -2], [0, 14], [4, -2]], sombre, SC) +
    poly([[-8, -10], [8, -10], [4, -2], [-4, -2]], eclaire(clair, 0.5), SC) + trait('M-14 -2H14M-4 -2L0 13L4 -2M-8 -10L-4 -2L0 -10L4 -2L8 -10', contour(sombre), 0.5 / t, 'stroke-opacity=".6"'),
    `translate(${x} ${y}) scale(${t})`);
}
export function etincelle(x: number, y: number, t: number, c = '#ffffff'): string {
  const p: Pt[] = [];
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = i % 2 ? t * 0.26 : t; p.push([x + Math.cos(a) * l, y + Math.sin(a) * l]); }
  return cercle(x, y, t * 1.1, doux(c, 0.55)) + poly(p, c, 'stroke="#5a5060" stroke-width=".6"');
}
const cube = (x: number, y: number, t: number): string =>
  poly([[x, y - t], [x + t, y - t / 2], [x, y], [x - t, y - t / 2]], '#ffffff', 'stroke="#6f8494" stroke-width=".9"') + poly([[x - t, y - t / 2], [x, y], [x, y + t], [x - t, y + t / 2]], '#dfe9ee', 'stroke="#6f8494" stroke-width=".9"') + poly([[x + t, y - t / 2], [x, y], [x, y + t], [x + t, y + t / 2]], '#9fb6c4', 'stroke="#6f8494" stroke-width=".9"') + trait(`M${n(x - t * 0.6)} ${n(y - t * 0.1)}v${n(t * 0.5)}`, '#ffffff', 1.4);
const ombreTas = (): string => ellipse(33, 51, 28, 8, doux('#1c1420', 0.5));

const MARQUES: Record<number, () => string> = {
  [Deposit.Fer]: () => tas('#7f5140', '#d9743f'),
  [Deposit.Charbon]: () => tas('#3b3942', '#23222a'),
  [Deposit.Argile]: () => {
    const r = hasard(3);
    return ombreTas() + chemin(tache(32, 46, 27, 11, r, 11, 0.16), '#b8683f') + trait('M12 46Q22 52 34 50M36 42Q46 44 54 42', '#8a4526', 1.2) + chemin('M25 12H39V17Q48 22 47 33Q46 43 38 47H26Q18 43 17 33Q16 22 25 17Z', '#cf7d4e') + trait('M18 29Q32 34 46 29M18.5 33Q32 38 45.5 33', '#8f4727', 1.3) + ellipse(32, 11, 8.5, 3, '#8f4727') + trait('M22 22Q20 28 21 34', '#f7c9a2', 2, 'stroke-opacity=".8"');
  },
  [Deposit.Sel]: () => ombreTas() + cube(32, 25, 13) + cube(19, 43, 13) + cube(45, 43, 13),
  [Deposit.Pierre]: () => { semer(8); return ombreTas() + groupe(boite(-13, -13, 0, 17, 11, 9, maconnerie(C.pierreClair, 9), maconnerie(C.pierreClair, 12)) + boite(2, -4, 0, 15, 12, 9, maconnerie(C.pierre, 9), maconnerie(C.pierreClair, 12)) + boite(-13, 3, 0, 15, 12, 9, maconnerie(C.pierre, 9), maconnerie(C.pierreClair, 12)) + boite(-9, -8, 9, 16, 12, 9, maconnerie(C.pierreClair, 9), maconnerie(eclaire(C.pierreClair, 0.3), 12)), 'translate(-16 -36)'); },
  [Deposit.Diamants]: () => ombreTas() + taille(32, 33, 1.55, '#66cfe6', '#c9f6ff', '#2f8fb8') + etincelle(53, 14, 8) + etincelle(11, 46, 5.5),
  [Deposit.Argent]: () => tas('#8d95a0', '#e6edf5', true),
  [Deposit.Celeste]: () => ellipse(32, 36, 31, 27, doux('#8a6cff', 0.95)) + cristal(17, 52, 30, 6, -4) + cristal(48, 52, 34, 6.5, 4) + cristal(32, 56, 50, 9, 1) + etincelle(53, 12, 6, '#efe8ff'),
  [Deposit.Gemmes]: () => ombreTas() + taille(32, 20, 1, '#cf3247', '#ff9aa0', '#861a2f') + taille(18, 43, 1, '#2b9a55', '#90e2a8', '#125e30') + taille(47, 43, 1, '#345fca', '#98b7fb', '#1b368c'),
};

export const GISEMENTS: Famille = {};
for (const [d, dessin] of Object.entries(MARQUES)) GISEMENTS[`d.${d}`] = carre(dessin);
