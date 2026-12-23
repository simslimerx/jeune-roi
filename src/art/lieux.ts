// Lieux 's.<kind>.<etat>' (96 × 104, ancrés comme les bâtiments) et marques de gisement 'd.<deposit>'.
import { Deposit } from '../contracts';
import { embleme } from './icones';
import {
  P, banniere, boite, caisse, colombage, corps, cour, creneaux3d, crepi, cristal, drapeau, drapeau3d, faceX, faceY, fenetre, flamme, fut, maconnerie, meurtriere, ombre, palissade, pavillon, planches, porte, rien, semer, surFace, tente, tourCarree, tourRonde, tuiles, chaume, type Matiere,
} from './kit';
import { VERTS, feuillage, rocher, touffe } from './motifs';
import { C } from './palette';
import { cube, etincelle, taille, tas } from './pierres';
import { SC, baton, carre, cercle, chemin, contour, doux, eclaire, ellipse, fonce, groupe, hasard, image, n, ombreSol, poly, rect, tache, trait, vertical, type Famille } from './outils';

/** Même format que les bâtiments. */
const L = 96, H = 104;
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

/** Camp de bandits soumis : feu éteint, une tente claire, l'étendard du roi. */
function campSoumis(): string {
  semer(96);
  const [fx, fy] = P(4, 14);
  return cour(40, 18, '#a99a70') + palissade(-21, -20, -6, -21, 7) + tente(-16, -15, 16, 15, 16, '#e6dcc0', C.azur) + corps(4, -16, 14, 13, 8, 9, 'y', planchesClaires(), chaume(), (w, h) => porte(w / 2 - 2.5, h, 5, 7), rien) + drapeau3d(-2, 2, 0, 40, C.azur, 1.5) + ellipse(fx, fy, 6, 2.8, '#5d5650', 'stroke-width=".9"') + trait(`M${fx - 5} ${fy + 1}L${fx + 5} ${fy - 1.2}M${fx - 5} ${fy - 1.2}L${fx + 5} ${fy + 1}`, C.boisSombre, 2) + caisse(-14, 9, 0, 7) + caisse(-8, 11, 0, 6) + embleme('or', ...P(16, 11), 0.32) + touffe(...P(-20, 16), 6, '#6d8a3a', hasard(5));
}
const planchesClaires = (): Matiere => planches(C.boisClair);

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
function fort(anous: boolean): string {
  semer(93);
  const c = anous ? '#c3b9a4' : '#a19a8d', e = 20;
  return cour(46, 21, '#a99a78') + ombre(0, 0, 44, 20) + boite(-e, -e, 0, 2 * e, 4, 12, maconnerie(c)) + boite(-e, -e, 0, 4, 2 * e, 12, maconnerie(c)) + tourCarree(-e - 3, -e - 3, 10, 21, c) + tourCarree(e - 7, -e - 3, 10, 20, c) + tourCarree(-e - 3, e - 7, 10, 20, c) +
    corps(-9, -12, 20, 15, 14, 10, 'x', maconnerie('#b5ab98'), tuiles(anous ? C.ardoise : '#6e6156'), (w) => fenetre(4, 4) + fenetre(w - 7, 4), (w) => fenetre(w / 2 - 1.3, 4)) + drapeau3d(-1, 4, 0, 44, anous ? C.azur : NEUTRE, 1.4) +
    boite(-e, e - 4, 0, 2 * e, 4, 12, maconnerie(c)) + creneaux3d(-e, e - 4, 12, 2 * e, 4, c) + surFace(faceY(-e, e, 0, 2 * e, 12), (w, h) => porte(w / 2 - 3.5, h, 7, 9.5) + (anous ? banniere(w * 0.2, 2, 4, 8, C.azur, C.or) + banniere(w * 0.76, 2, 4, 8, C.azur, C.or) : '') + meurtriere(w * 0.32, 4) + meurtriere(w * 0.66, 4)) + boite(e - 4, -e, 0, 4, 2 * e, 12, maconnerie(c)) + creneaux3d(e - 4, -e, 12, 4, 2 * e, c) + surFace(faceX(e, -e, 0, 2 * e, 12), (w) => meurtriere(w * 0.4, 4) + meurtriere(w * 0.65, 4)) + tourCarree(e - 7, e - 7, 10, 21, c);
}

/** Capitale rivale : cité close, palais à coupole d'or, toits prune. */
function capitale(anous: boolean): string {
  semer(94);
  const mur = anous ? '#d6c9ab' : '#b9a68c', P1 = anous ? '#3a639c' : '#6d4a63', P2 = anous ? C.tuile : '#8a5a50', e = 22;
  return cour(47, 22, '#a8987a') + ombre(0, 0, 47, 22) + tourRonde(-e, -e, 0, 4.6, 20, mur, P1) + boite(-e, -e, 0, 2 * e, 3, 11, maconnerie(mur)) + boite(-e, -e, 0, 3, 2 * e, 11, maconnerie(mur)) +
    logis(-19, -14, 1, P1, 'y') + logis(10, -20, 1.05, P2, 'x') + tourRonde(e, -e, 0, 4.6, 18, mur, P1) + tourRonde(-e, e, 0, 4.6, 18, mur, P1) +
    // Palais.
    boite(-11, -11, 0, 22, 20, 26, maconnerie(eclaire(mur, 0.25))) + surFace(faceY(-11, 9, 0, 22, 26), (w) => [0.18, 0.5, 0.82].map((k) => fenetre(w * k - 1.5, 6, 3, 7)).join('')) + surFace(faceX(11, -11, 0, 20, 26), (w) => fenetre(w * 0.3 - 1.5, 6, 3, 7) + fenetre(w * 0.7 - 1.5, 6, 3, 7)) + creneaux3d(-12, -12, 26, 24, 22, eclaire(mur, 0.2)) +
    fut(0, -1, 27, 7, 9, eclaire(mur, 0.3)) + coupole(...P(0, -1, 36), 10.5, 15) + tourRonde(-10, 8, 22, 2.8, 14, mur, C.or, 9) + tourRonde(10, -10, 22, 2.8, 14, mur, C.or, 9) +
    logis(-18, 8, 1, P2, 'x') + logis(12, 2, 1, P1, 'y') + logis(1, 12, 0.95, P1, 'x') +
    boite(-e, e - 3, 0, 2 * e, 3, 12, maconnerie(mur)) + creneaux3d(-e, e - 3, 12, 2 * e, 3, mur, 2.3) + boite(e - 3, -e, 0, 3, 2 * e, 12, maconnerie(mur)) + creneaux3d(e - 3, -e, 12, 3, 2 * e, mur, 2.3) +
    boite(-7, e - 4, 0, 14, 5, 17, maconnerie(mur)) + surFace(faceY(-7, e + 1, 0, 14, 17), (w, h) => porte(w / 2 - 4, h, 8, 11)) + creneaux3d(-8, e - 5, 17, 16, 7, mur) + tourRonde(e, e, 0, 5, 19, mur, P1) + (anous ? drapeau3d(e, e, 31, 7, C.or, 1) + drapeau3d(-e, e, 29, 7, C.or, 1) : '');
}
/** Coupole dorée à côtes, sommée d'une boule. */
const coupole = (x: number, y: number, r: number, h: number): string =>
  chemin(`M${n(x - r)} ${n(y)}Q${n(x - r * 1.1)} ${n(y - h * 0.75)} ${n(x)} ${n(y - h)}Q${n(x + r * 1.1)} ${n(y - h * 0.75)} ${n(x + r)} ${n(y)}A${n(r)} ${n(r * 0.45)} 0 0 1 ${n(x - r)} ${n(y)}Z`, C.or, 'stroke-width="1"') +
  trait(`M${n(x - r * 0.45)} ${n(y + r * 0.36)}Q${n(x - r * 0.6)} ${n(y - h * 0.6)} ${n(x)} ${n(y - h)}Q${n(x + r * 0.6)} ${n(y - h * 0.6)} ${n(x + r * 0.45)} ${n(y + r * 0.36)}`, C.orSombre, 0.9) + trait(`M${n(x - r * 0.72)} ${n(y - 1)}Q${n(x - r * 0.75)} ${n(y - h * 0.55)} ${n(x - r * 0.25)} ${n(y - h * 0.85)}`, '#fff6d0', 1.6, 'stroke-opacity=".8"') + baton(`M${n(x)} ${n(y - h)}v-5`, C.or, 1) + cercle(x, y - h - 6, 1.8, C.orClair, 'stroke-width=".7"');

/** Cratère de météorite : cuvette brûlée, lèvre de roche, éclats lumineux. */
function cratere(anous: boolean): string {
  const r = hasard(95);
  const X = 48, Y = 74;
  return (
    ellipse(X, Y - 4, 48, 34, doux('#7a5cff', 0.85)) + chemin(tache(X, Y + 2, 40, 20, r, 14, 0.12), '#5e5066', SC) + chemin(tache(X, Y, 37, 17.5, r, 13, 0.14), '#776880', 'stroke-width="1"') +
    ellipse(X, Y + 1, 27, 11.5, vertical([0, '#120a26'], [0.6, '#33206e'], [1, '#6a48e0'])) + ellipse(X, Y + 6, 20, 6.5, doux('#b49cff', 0.95)) + trait(`M${X - 26} ${Y + 4}Q${X} ${Y + 17} ${X + 26} ${Y + 4}`, '#a996c4', 1.4) +
    trait(`M${X - 20} ${Y - 2}l7 4l-1 4M${X + 19} ${Y - 1}l-6 3l2 4`, '#9f86ff', 1) +
    [[-31, -4, 5], [-22, -11, 4.5], [20, -12, 5], [31, -5, 5.5]].map(([a, b, t]) => rocher(X + a!, Y + b!, t!, '#6f6078', r)).join('') +
    cristal(X - 11, Y + 6, 24, 5, -5) + cristal(X + 12, Y + 6, 28, 5.5, 5) + cristal(X, Y + 9, 48, 8, 1) + cristal(X - 5, Y + 11, 13, 3.4, -3) + cristal(X + 7, Y + 11, 15, 3.6, 3) +
    [[-28, 11, 5], [-12, 17, 4], [16, 16, 5], [30, 9, 4.4]].map(([a, b, t]) => rocher(X + a!, Y + b!, t!, '#7d6d88', r)).join('') +
    trait(`M${X - 27} ${Y - 38}v6M${X - 30} ${Y - 35}h6M${X + 25} ${Y - 44}v6M${X + 22} ${Y - 41}h6M${X + 34} ${Y - 26}v4M${X + 32} ${Y - 24}h4`, '#efe8ff', 1.1) + (anous ? baton(`M${X - 24} ${Y + 6}L${X} ${Y - 56}M${X + 26} ${Y + 6}L${X} ${Y - 56}`, C.bois, 2) + baton(`M${X - 13} ${Y - 22}H${X + 14}`, C.boisClair, 1.6) + drapeau(X, Y - 54, 9, C.azur, 1.2) : ''));
}

/** Lieu légendaire : cercle de pierres levées et arche ; il s'éveille une fois à nous. */
function legende(eveille: boolean): string {
  const r = semer(97);
  const pierre = (x: number, y: number, h: number, l: number): string => { const [X, Y] = P(x, y); return ombreSol(X + 2, Y, l * 1.5, l * 0.6, 0.55) + poly([[X - l, Y], [X - l * 0.9, Y - h * 0.9], [X - l * 0.2, Y - h], [X + l * 0.8, Y - h * 0.92], [X + l, Y]], '#8f948c', 'stroke-width="1"') + poly([[X + l * 0.15, Y - h * 0.97], [X + l * 0.8, Y - h * 0.92], [X + l, Y], [X + l * 0.3, Y]], '#4d5258', `${SC} fill-opacity=".45"`) + trait(`M${n(X - l * 0.4)} ${n(Y - h * 0.7)}v${n(h * 0.2)}l${n(l * 0.5)} ${n(h * 0.12)}M${n(X - l * 0.4)} ${n(Y - h * 0.3)}h${n(l * 0.6)}`, eveille ? '#ffe28a' : '#5f665f', 1.1) + trait(`M${n(X - l * 0.9)} ${n(Y - h * 0.2)}q2 -3 4 0`, '#7f9a4a', 1.6); };
  const [X, Y] = [48, 78], or = '#ffd76a';
  return cour(43, 20, '#8f9a62') + (eveille ? ellipse(X, Y - 22, 46, 46, doux(or, 0.8)) : ellipse(X, Y - 18, 34, 32, doux('#c9d6e0', 0.45))) + pierre(-20, -14, 22, 4.6) + pierre(-6, -23, 25, 4.8) + pierre(12, -21, 22, 4.6) + pierre(21, -8, 20, 4.4) +
    // Arche centrale : deux montants, un linteau, un seuil.
    ellipse(X, Y, 19, 8, '#7f857e', 'stroke-width="1"') + ellipse(X, Y - 1, 14, 5.6, eveille ? or : '#69706a', 'stroke-width=".8"') + (eveille ? chemin(`M${X - 9} ${Y - 1}V${Y - 34}H${X + 9}V${Y - 1}Z`, vertical([0, '#fff6cf'], [1, or]), SC) : chemin(`M${X - 9} ${Y - 1}V${Y - 34}H${X + 9}V${Y - 1}Z`, vertical([0, '#2a3038', 0.75], [1, '#2a3038', 0.35]), SC)) + [X - 12, X + 12].map((x) => rect(x - 4, Y - 36, 8, 37, '#9aa098', 'stroke-width="1"') + trait(`M${x - 2} ${Y - 28}h4M${x - 2} ${Y - 20}l4 3M${x - 2} ${Y - 10}h4`, eveille ? '#ffe28a' : '#5f665f', 1.1)).join('') + poly([[X - 20, Y - 36], [X - 18, Y - 45], [X + 17, Y - 46], [X + 20, Y - 36]], '#a6aca3', 'stroke-width="1"') + trait(`M${X - 17} ${Y - 43.6}L${X + 15} ${Y - 44.6}`, '#dfe4d8', 1.2) + trait(`M${X - 16} ${Y - 37}q3 5 6 0q3 4 6 0`, '#7f9a4a', 1.8) +
    pierre(-21, 8, 15, 4.4) + rocher(...P(-8, 21), 4.6, '#8f948c', r) + pierre(20, 11, 13, 4.2) + touffe(...P(4, 24), 7, '#7f9a4a', r) + touffe(...P(-22, -2), 6, '#7f9a4a', r) + (eveille ? etincelle(X, Y - 58, 9, '#fff3c0') + etincelle(X - 27, Y - 40, 5, '#fff3c0') + etincelle(X + 28, Y - 36, 5.5, '#fff3c0') : '');
}

/** Trésor : coffre à demi enfoui, puis ouvert et vidé. */
function tresor(vide: boolean): string {
  const r = semer(98);
  const X = 48, Y = 80, or = C.or;
  const caisson = poly([[X - 20, Y - 15], [X + 12, Y - 11], [X + 12, Y + 5], [X - 20, Y + 1]], C.bois) + poly([[X + 12, Y - 11], [X + 24, Y - 18], [X + 24, Y - 3], [X + 12, Y + 5]], fonce(C.bois, 0.3)) + trait(`M${X - 20} ${Y - 7}L${X + 12} ${Y - 3}L${X + 24} ${Y - 10}`, fonce(C.bois, 0.45), 1) + poly([[X - 15, Y - 14.4], [X - 10, Y - 13.8], [X - 10, Y + 2.2], [X - 15, Y + 1.6]], '#7a746c', 'stroke-width=".9"') + poly([[X + 3, Y - 12], [X + 8, Y - 11.4], [X + 8, Y + 4.4], [X + 3, Y + 3.8]], '#7a746c', 'stroke-width=".9"');
  const dos = vide ? poly([[X - 20, Y - 15], [X - 8, Y - 22], [X + 24, Y - 18], [X + 12, Y - 11]], '#2a1a14', 'stroke-width=".9"') + chemin(`M${X - 8} ${Y - 22}L${X - 9} ${Y - 36}Q${X - 2} ${Y - 44} ${X + 6} ${Y - 40}L${X + 25} ${Y - 37}Q${X + 28} ${Y - 28} ${X + 24} ${Y - 18}Z`, C.boisClair) + trait(`M${X - 1} ${Y - 21}Q${X - 3} ${Y - 32} ${X + 3} ${Y - 40}M${X + 14} ${Y - 19}Q${X + 13} ${Y - 30} ${X + 18} ${Y - 38}`, '#7a746c', 3) : chemin(`M${X - 20} ${Y - 15}Q${X - 20} ${Y - 28} ${X - 10} ${Y - 31}L${X + 14} ${Y - 29}Q${X + 25} ${Y - 29} ${X + 24} ${Y - 18}L${X + 12} ${Y - 11}Z`, C.boisClair) + trait(`M${X + 12} ${Y - 11}Q${X + 11} ${Y - 24} ${X + 14} ${Y - 29}M${X - 12.5} ${Y - 14}Q${X - 13} ${Y - 27} ${X - 4} ${Y - 30.4}M${X + 5.5} ${Y - 12}Q${X + 4} ${Y - 24} ${X + 9} ${Y - 29.4}`, '#7a746c', 3) + trait(`M${X - 18} ${Y - 19}Q${X - 17} ${Y - 26} ${X - 10} ${Y - 28.4}`, '#f0d6a2', 1.3) + rect(X - 7, Y - 17.5, 7.6, 9, or, 'stroke-width=".9"') + cercle(X - 3.2, Y - 13.4, 1.4, '#241610', SC);
  return cour(36, 17, '#c9ac72') + (vide ? '' : ellipse(X, Y - 14, 38, 32, doux('#ffd76a', 0.75))) + ombreSol(X + 5, Y + 3, 30, 8, 0.55) + (vide ? dos + caisson : caisson + dos) + chemin(`M${X - 27} ${Y + 4}Q${X - 12} ${Y - 3} ${X + 6} ${Y + 5}T${X + 30} ${Y - 1}Q${X + 24} ${Y + 12} ${X} ${Y + 12}T${X - 27} ${Y + 4}Z`, '#c9ac72', 'stroke-width=".9"') + (vide ? cercle(X - 14, Y + 9, 2.4, or, 'stroke-width=".8"') + baton(`M${X + 28} ${Y + 6}l7 -24`, C.boisClair, 1.6) + poly([[X + 24, Y + 4], [X + 31, Y + 6], [X + 29, Y + 13], [X + 24, Y + 11]], C.acier, 'stroke-width=".9"') + drapeau(X - 26, Y + 4, 26, C.azur, 1) : [[-14, 8], [-8, 11], [2, 10], [10, 8], [17, 5], [-20, 6]].map(([a, b]) => ellipse(X + a!, Y + b!, 3, 2, or, 'stroke-width=".8"')).join('') + trait(`M${X - 33} ${Y - 20}L${X - 25} ${Y - 12}M${X - 25} ${Y - 20}L${X - 33} ${Y - 12}`, C.gueules, 3) + etincelle(X + 22, Y - 34, 7, '#fff3c0') + etincelle(X - 18, Y - 36, 4.6, '#fff3c0')) + rocher(...P(-21, 10), 4.4, '#9d9788', r) + touffe(...P(24, -4), 6, '#8a9a4a', r);
}

export const LIEUX: Famille = { 's.village.0': image(L, H, ruines) };
/** Lieux à deux états : 0 neutre ou hostile, 1 à nous. */
const LIEUX_A_PRENDRE: Record<string, (anous: boolean) => string> = { camp: (a) => (a ? campSoumis() : campBandits()), fort, capitale, legende, tresor, cratere };
for (const [k, d] of Object.entries(LIEUX_A_PRENDRE)) for (const e of [0, 1]) LIEUX[`s.${k}.${e}`] = image(L, H, () => d(e === 1));
for (let i = 1; i <= 5; i++) LIEUX[`s.village.${i}`] = image(L, H, () => village(i));

// ── Gisements ──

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
