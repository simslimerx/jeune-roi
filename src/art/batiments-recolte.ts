// Récolte et extraction : chaque lieu montre sa ressource à l'état brut.
import { VERTS, feuillage, rocher } from './motifs';
import { embleme } from './icones';
import { C } from './palette';
import { etincelle } from './pierres';
import { SC, baton, cercle, chemin, contour, doux, eclaire, ellipse, fonce, groupe, mel, n, ombreSol, poly, trait, vertical, type Pt } from './outils';
import { abeilles, bassin, bateau, bete, galerie, grue, massif, mouton, quai, rang, ruche, wagonnet } from './decors';
import { P, boite, caisse, chariot, cloture, cour, cristal, drapeau3d, maconnerie, meule, pan, plan, semer, tonneau, tourRonde } from './kit';
import { annexe, batisse, enseigne, maison, par, terrainBati, type Plan } from './modeles';

/** Bloc de pierre taillée. */
const bloc = (x: number, y: number, z: number, l: number, p: number, h: number, c: string = C.pierreClair): string => boite(x, y, z, l, p, h, maconnerie(c, 12), maconnerie(eclaire(c, 0.25), 14));

const carriere: Plan = (s) => {
  const r = semer(201 + s);
  let o = terrainBati(s, '#b5a988') + massif(par(s, 44, 44, 40, 38, 36), 72, par(s, 22, 28, 34, 36, 37), par(s, 16, 26, 38, 48, 56), '#a59d8e');
  if (s >= 3) o += bloc(-24, -5, 0, 13, 10, par(s, 0, 0, 11, 16, 20), C.pierre);
  if (s >= 4) o += batisse(s === 5 ? 5 : 3, 3, -23, 19, 15, { toit: '#6e6a72', axe: 'x' });
  if (s >= 3) o += grue(par(s, 0, 0, -3, -5, -6), -3, par(s, 0, 0, 30, 36, 42));
  o += bloc(2, 4, 0, 11, 9, 7);
  if (s >= 2) o += bloc(-12, 12, 0, 11, 9, 7, C.pierre) + bloc(4, 5, 7, 8, 7, 6);
  if (s >= 3) o += bloc(4, 15, 0, 11, 8, 6);
  if (s >= 4) o += bloc(-10, 13, 7, 8, 7, 6) + chariot(...P(19, 13), 0.9, poly([[-8, -4], [-8, -11], [4, -11], [4, -4]], C.pierreClair, 'stroke-width=".9"') + poly([[4, -4], [4, -11], [9, -13], [9, -5]], C.pierreSombre, 'stroke-width=".9"'));
  return o + rocher(...P(par(s, 16, 18, 21, -22, -22), par(s, 4, 6, 5, 9, 9)), 4.6, C.pierre, r);
};

const SARCELLE = '#3e8583';
const pecherie: Plan = (s) => {
  semer(211 + s);
  const sechoir = (x: number, y: number, nb: number): string => {
    const [a, b] = [P(x, y), P(x + nb * 5, y)];
    let t = '';
    for (let i = 0; i < nb; i++) { const u = (i + 0.5) / nb; t += groupe(chemin('M0 0Q-3.4 5 0 11Q3.4 5 0 0ZM0 10L-2.6 14H2.6Z', '#7fb0c4', 'stroke-width=".7"'), `translate(${n(a[0] + (b[0] - a[0]) * u)} ${n(a[1] + (b[1] - a[1]) * u - 18)})`); }
    return baton(`M${n(a[0])} ${n(a[1])}v-19M${n(b[0])} ${n(b[1])}v-19M${n(a[0] - 1)} ${n(a[1] - 18.5)}L${n(b[0] + 1)} ${n(b[1] - 18.5)}`, C.bois, 1.2) + t;
  };
  return terrainBati(s, '#c9b07c') + bassin(par(s, 0.86, 0.92, 1, 1.05, 1.08)) + (s >= 3 ? quai(-24, -5, par(s, 0, 0, 38, 45, 48), 9, s >= 4) : '') + (s === 5 ? annexe(5, 10, -21, 14, 14, 'y', SARCELLE) : '') +
    batisse(s, -22, -25, par(s, 24, 24, 26, 28, 29), 18, { toit: SARCELLE, axe: 'x' }) + sechoir(par(s, 4, 4, 5, 9, 6), par(s, -8, -8, -8, -8, -1), par(s, 2, 3, 3, 3, 3)) + (s >= 2 ? bateau(...P(-15, 15), par(s, 0, 0.75, 0.88, 0.95, 1), C.blanc, s >= 3 ? SARCELLE : null) : '') + (s >= 4 ? tonneau(...P(17, -1, 5), 0.8) + caisse(-3, -2, 5, 5) : '') + embleme('poisson', ...P(11, 19), par(s, 0.44, 0.47, 0.5, 0.54, 0.57), false);
};

const bergerie: Plan = (s) => {
  semer(221 + s);
  const V = '#8a9a5c';
  const troupeau = ([[2, 14], [12, 8], [10, 20], [-12, 17], [21, 14], [-2, 22]] as Pt[]).slice(0, par(s, 1, 2, 3, 5, 6)).sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([x, y], i) => mouton(...P(x, y), par(s, 1.45, 1.35, 1.25, 1.15, 1.15), i % 2 === 1)).join('');
  const e = par(s, 16, 19, 21, 24, 25);
  return terrainBati(s, '#a9a868') + (s >= 4 ? annexe(s, 8, -22, 14, 16, 'y', V) : s === 3 ? meule(...P(15, -9), 0.85) : '') + batisse(s, -23, -25, 28, 20, { toit: V, axe: 'x', sansTour: true }) + (s === 5 ? drapeau3d(-10, -16, 34, 9, '#e9dfc6', 0.9) : '') + cloture(-e, 2, e, 2) + troupeau + (s >= 4 ? embleme('laine', ...P(-20, 10), 0.38) : '') + cloture(-e, e, e - 2, e);
};

const rucher: Plan = (s) => {
  const r = semer(231 + s);
  const M = '#d9992e';
  const ruches = ([[1, 12], [13, 6], [-11, 17], [9, 19], [21, 8], [-21, 11]] as Pt[]).slice(0, par(s, 2, 3, 4, 5, 6)).sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([x, y]) => ruche(...P(x, y), par(s, 1.4, 1.35, 1.25, 1.2, 1.2))).join('');
  const arbre = (x: number, y: number, t: number): string => { const [X, Y] = P(x, y); return ombreSol(X, Y, 11 * t, 4 * t, 0.5) + baton(`M${n(X)} ${n(Y)}v${n(-13 * t)}`, '#6d4a2d', 2.4) + feuillage(X, Y - 20 * t, 11 * t, 11 * t, VERTS[1], r); };
  return terrainBati(s, '#a4a45e') + arbre(par(s, -10, 13, 14, 14, 14), par(s, -12, -20, -22, -24, -24), par(s, 1.1, 1.1, 1.1, 1.15, 1.15)) + (s >= 2 ? batisse(s, -23, -25, 27, 18, { toit: M, axe: 'x' }) : '') + (s === 5 ? annexe(5, 8, -14, 12, 12, 'y', M) : '') + ruches + (s >= 4 ? embleme('miel', ...P(5, 25), 0.38) : '') + abeilles(([[30, 52], [62, 58], [72, 68], [40, 63], [22, 70], [56, 74], [80, 60]] as Pt[]).slice(0, 2 + s));
};

const ROUX = '#c06a3c';
const glaisiere: Plan = (s) => {
  const r = semer(241 + s);
  const [X, Y] = P(-4, 12), k = par(s, 0.82, 0.95, 1.05, 1.15, 1.2);
  const mare = ellipse(X, Y, 24 * k, 9 * k, '#8f4c2a', 'stroke-width="1"') + ellipse(X + 1, Y + 1, 20 * k, 7 * k, vertical([0, '#5f7f86'], [1, '#a7b8ac']), 'stroke="#6b3c22" stroke-width=".8"') + trait(`M${n(X - 9 * k)} ${n(Y)}h${n(9 * k)}M${n(X + 2)} ${n(Y + 3 * k)}h${n(8 * k)}`, '#dfe9de', 0.9);
  const [px, py] = P(-21, 6);
  const pelle = baton(`M${n(px)} ${n(py - 4)}l5 -17`, C.boisClair, 1.4) + poly([[px - 3, py - 6], [px + 2.6, py - 4.4], [px + 1, py + 1], [px - 3.4, py]], C.acier, 'stroke-width=".8"');
  return terrainBati(s, ROUX) + (s >= 2 ? batisse(s, -24, -27, 27, 18, { toit: ROUX, axe: 'x', fume: s >= 3 }) : rocher(...P(-10, -10), 10, '#b4643a', r)) + (s >= 4 ? grue(7, -12, par(s, 0, 0, 0, 30, 36)) : '') + rocher(...P(par(s, 6, 14, 15, 20, 21), par(s, -12, -13, -14, -13, -13)), par(s, 9, 11, 12, 13, 14), ROUX, r) + mare + pelle + (s >= 3 ? embleme('argile', ...P(21, 5), 0.38) : '') + (s === 5 ? embleme('argile', ...P(25, 0), 0.34) : '') + enseigne('argile', s, 13, par(s, 13, 15, 17, 18, 19));
};
const argiliere: Plan = (s) => {
  const r = semer(251 + s);
  // Fosse en gradins, de plus en plus large et profonde.
  const X = 48, Y = 79, k = par(s, 0.66, 0.8, 0.94, 1.02, 1.08), nb = par(s, 2, 3, 4, 5, 5);
  let f = '';
  for (let i = 0; i < nb; i++) { const q = k * (1 - i * 0.18); f += ellipse(X, Y + i * 2.4, 41 * q, 19 * q, i % 2 ? '#a5552e' : '#cf7c4a', 'stroke-width=".9"') + trait(`M${n(X - 34 * q)} ${n(Y + i * 2.4 + 10 * q)}Q${X} ${n(Y + i * 2.4 + 23 * q)} ${n(X + 34 * q)} ${n(Y + i * 2.4 + 10 * q)}`, '#f0b088', 1); }
  const q = k * (1 - nb * 0.18);
  f += ellipse(X, Y + nb * 2.4, 34 * q, 14 * q, '#5e2c18', SC);
  return terrainBati(s, ROUX) + (s >= 3 ? batisse(s, -18, -38, 24, 15, { toit: ROUX, axe: 'x', sansTour: s < 5 }) : '') + f + (s >= 3 ? grue(-20, -13, par(s, 0, 0, 30, 34, 38)) : '') + rocher(...P(18, -18), par(s, 6, 9, 10, 11, 11), '#d08050', r) + (s >= 2 ? wagonnet(...P(-8, 25), 0.95, '#cf7c4a', '#f7c9a2') : '') + (s >= 4 ? wagonnet(...P(9, 24), 0.95, '#cf7c4a', '#f7c9a2') : '') + embleme('argile', ...P(par(s, 13, 17, 21, 23, 24), par(s, 15, 12, 10, 8, 8)), par(s, 0.4, 0.4, 0.4, 0.42, 0.45));
};

interface Filon { roche: string; minerai: string; eclat: string; nom: string; toit: string }
/** Mines : même entrée étayée, mais roche, minerai et emblème propres ; un chevalement dès le stade 4. */
const mine = (graine: number, f: Filon): Plan => (s) => {
  const r = semer(graine + s);
  const tasM = (x: number, y: number, t: number): string => rocher(...P(x, y), t, f.minerai, r) + trait(`M${n(P(x, y)[0] - t * 0.4)} ${n(P(x, y)[1] - t * 0.5)}l${n(t * 0.5)} ${n(-t * 0.15)}`, f.eclat, 1.3);
  const gx = par(s, 45, 44, 42, 39, 38), gy = 79;
  let o = terrainBati(s, mel('#b5a988', f.roche, 0.3)) + massif(par(s, 46, 45, 42, 39, 38), 75, par(s, 25, 31, 36, 37, 37), par(s, 27, 37, 46, 53, 59), f.roche);
  if (s >= 4) {
    // Chevalement : pylône, grande roue et câble.
    const [x, y] = P(12, -14), h = par(s, 0, 0, 0, 34, 42);
    o += baton(`M${n(x - 9)} ${n(y)}L${n(x - 2)} ${n(y - h + 2)}M${n(x + 9)} ${n(y)}L${n(x + 2)} ${n(y - h + 2)}M${n(x - 7)} ${n(y - h * 0.3)}H${n(x + 7)}M${n(x - 4.5)} ${n(y - h * 0.62)}H${n(x + 4.5)}`, C.bois, 2.2) + trait(`M${n(x - 7)} ${n(y - h * 0.3)}L${n(x + 4)} ${n(y - h * 0.62)}M${n(x + 7)} ${n(y - h * 0.3)}L${n(x - 4)} ${n(y - h * 0.62)}`, C.boisClair, 1) +
      cercle(x, y - h, 7, 'none', `stroke="${contour(C.acierSombre)}" stroke-width="3"`) + cercle(x, y - h, 7, 'none', `stroke="${s === 5 ? C.or : C.acier}" stroke-width="1.4"`) + trait(`M${n(x - 7)} ${n(y - h)}h14M${n(x)} ${n(y - h - 7)}v14M${n(x + 7)} ${n(y - h)}L${n(x + 12)} ${n(y - 6)}`, '#5a5048', 0.9);
  }
  if (s >= 3) o += annexe(s, 9, par(s, 0, 0, -17, -14, -13), par(s, 0, 0, 12, 14, 16), 14, 'y', f.toit);
  if (s >= 3) o += trait(`M${gx - 3} 80L24 93M${gx + 4} 80L34 96`, '#6f665c', 1.3) + trait('M36 83h8M31 88h8M26 92h9', C.boisSombre, 1.4);
  o += galerie(gx, gy, par(s, 0.85, 1.05, 1.2, 1.3, 1.45), s >= 4);
  o += s >= 3 ? wagonnet(30, 93, 1, f.minerai, f.eclat) : tasM(-6, 17, 4.6) + (s === 2 ? tasM(-14, 11, 3.8) : '');
  if (s >= 4) o += tasM(-2, 25, 4.4);
  if (s === 5) o += tasM(24, 4, 4.4) + tourRonde(-28, 6, 0, 4.6, 26, C.pierreClair, f.toit, 13) + drapeau3d(-28, 6, 38, 8, C.or, 1);
  return o + enseigne(f.nom, s, par(s, 11, 13, 16, 17, 17), par(s, 15, 16, 14, 16, 17));
};

const houblonniere: Plan = (s) => {
  semer(271 + s);
  const T = '#7f8f45';
  const ys = par(s, [4], [-4, 8], [-6, 4, 14], [-8, 1, 10, 18], [-9, 0, 9, 18]), [a, b] = par<[number, number]>(s, [-12, 10], [-15, 12], [-20, 14], [-25, 15], [-26, 16]);
  return terrainBati(s, '#a9a45c') + (s >= 3 ? batisse(s, -20, -33, 27, 17, { toit: T, axe: 'x', sansTour: true }) : '') + (s === 5 ? tourRonde(16, -23, 0, 6.4, 27, C.pierreClair, T, 17) : '') + ys.map((y) => rang(a, y, b, y, par(s, 20, 24, 26, 27, 28), '#6f9a3a', '#c3dc74')).join('') + embleme('houblon', ...P(par(s, 14, 17, 20, 22, 23), par(s, 15, 17, 15, 14, 14)), par(s, 0.38, 0.42, 0.44, 0.47, 0.5));
};

const BRUN = '#8a5230';
const tannerie: Plan = (s) => {
  const cadre = (x: number, y: number, t: number): string => { const [X, Y] = P(x, y); return ombreSol(X, Y, 11 * t, 3.4 * t, 0.5) + groupe(baton('M-10 0V-25M10 0V-25M-12 -23H12M-10 -3H10', C.bois, 1.7) + chemin('M-6 -21L-2 -19.5H2L6 -21L8 -17L6.5 -13V-9L8 -5.5L5 -4L2 -5.5H-2L-5 -4L-8 -5.5L-6.5 -9V-13L-8 -17Z', '#b87442', 'stroke-width=".9"') + trait('M-6 -21L-9.5 -23M6 -21L9.5 -23M-8 -5.5L-10 -3M8 -5.5L10 -3M0 -18V-7', '#efe0bd', 0.8), `translate(${n(X)} ${n(Y)}) scale(${t})`); };
  const cuve = (x: number, y: number): string => { const [X, Y] = P(x, y); return ombreSol(X + 1, Y + 2, 8, 3, 0.5) + chemin(`M${n(X - 6)} ${n(Y - 6)}L${n(X - 5.4)} ${n(Y)}Q${n(X)} ${n(Y + 4)} ${n(X + 5.4)} ${n(Y)}L${n(X + 6)} ${n(Y - 6)}Z`, C.bois, 'stroke-width=".9"') + ellipse(X, Y - 6, 6, 2.6, '#6a2f22', 'stroke-width=".9"'); };
  return maison(s, { toit: BRUN, axe: 'x', graine: 28 }) + (s >= 3 ? bete(...P(-19, 12), par(s, 0, 0, 0.85, 0.92, 0.95), '#a8794e', 'boeuf') : '') + (s >= 2 ? cuve(20, 3) : '') + (s >= 4 ? cuve(22, 11) : '') + (s >= 3 ? cadre(-5, 14, 1.05) : '') + cadre(par(s, 7, 6, 8, 8, 7), 15, par(s, 1.15, 1.2, 1.1, 1.1, 1.1)) + (s === 5 ? embleme('cuir', ...P(20, 21), 0.42) : '');
};

const saline: Plan = (s) => {
  semer(291 + s);
  const T = '#6f93a0';
  const bac = (x: number, y: number, l: number, p: number): string => pan(plan(x, y, 0.6, l, p), (w, h) => `<rect width="${n(w)}" height="${n(h)}" fill="#c9b58a"/><rect x="1.4" y="1.4" width="${n(w - 2.8)}" height="${n(h - 2.8)}" fill="${vertical([0, '#6fb0bd'], [1, '#cfe6e4'])}" stroke="#ffffff" stroke-width=".9"/>`, false, false);
  const cone = (x: number, y: number, t: number): string => { const [X, Y] = P(x, y); return ombreSol(X + 2, Y, 9 * t, 3.2 * t, 0.5) + chemin(`M${n(X - 8 * t)} ${n(Y)}Q${n(X - 3 * t)} ${n(Y - 8 * t)} ${n(X)} ${n(Y - 12 * t)}Q${n(X + 4 * t)} ${n(Y - 7 * t)} ${n(X + 8 * t)} ${n(Y)}Q${n(X)} ${n(Y + 3 * t)} ${n(X - 8 * t)} ${n(Y)}Z`, '#eef2f0', 'stroke="#8ba0ab" stroke-width=".9"') + chemin(`M${n(X)} ${n(Y - 12 * t)}Q${n(X + 4 * t)} ${n(Y - 7 * t)} ${n(X + 8 * t)} ${n(Y)}Q${n(X + 4 * t)} ${n(Y + 2 * t)} ${n(X + t)} ${n(Y + 1.6 * t)}Q${n(X + 2 * t)} ${n(Y - 5 * t)} ${n(X)} ${n(Y - 12 * t)}Z`, '#a9bfcd', `${SC} fill-opacity=".8"`); };
  const bacs = ([[-9, 0], [-26, 0], [-9, -15], [-26, -15], [8, -15]] as Pt[]).slice(0, par(s, 1, 2, 4, 5, 5)).sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([x, y]) => bac(x, y, 15, 13)).join('');
  const [X, Y] = P(6, 25);
  return terrainBati(s, '#d8c594') + (s >= 3 ? batisse(s, -18, -36, 27, 17, { toit: T, axe: 'x', mur: '#dcd6c6', sansTour: s < 5 }) : '') + bacs + (s >= 2 ? cone(-16, 20, 1) : '') + (s >= 4 ? cone(23, 4, 1) : '') + cone(14, 5, par(s, 1.2, 1.3, 1.35, 1.3, 1.35)) + (s >= 3 ? cone(-3, 20, 1.45) : '') +
    (s >= 4 ? chariot(...P(17, 17), 0.95, chemin('M-9 -4Q-4 -11 0 -13Q5 -11 9 -4Z', '#eef2f0', 'stroke="#8ba0ab" stroke-width=".9"')) : '') + baton(`M${n(X)} ${n(Y)}l9 -20`, C.boisClair, 1.2) + baton(`M${n(X - 4)} ${n(Y - 1)}l8 2`, C.bois, 1.4);
};

const ecurie: Plan = (s) => {
  const e = par(s, 16, 19, 22, 24, 25);
  const [b, c, d] = ['#9a6238', '#d8c6a4', '#5a3a28'] as const;
  return maison(s, { toit: '#a56a35', axe: 'x', graine: 30 }) + (s === 3 ? meule(...P(20, -3), 0.75) : '') + cloture(-e, 3, e, 3) + (s >= 3 ? bete(...P(-13, 13), 1.05, c, 'cheval') : '') + (s >= 4 ? bete(...P(17, 9), 1.02, d, 'cheval', true) : '') + bete(...P(6, par(s, 14, 14, 17, 20, 20)), par(s, 1.2, 1.25, 1.2, 1.15, 1.15), b, 'cheval') + (s === 5 ? embleme('chevaux', ...P(23, 19), 0.36) : '') + cloture(-e, par(s, 22, 24, 26, 27, 27), e - 3, par(s, 22, 24, 26, 27, 27));
};

const vignoble: Plan = (s) => {
  semer(311 + s);
  const T = '#7c3a5c';
  const ys = par(s, [4, 14], [-6, 4, 14], [-6, 3, 12, 20], [-9, 0, 9, 18], [-10, -1, 8, 17, 25]), [a, b] = par<[number, number]>(s, [-12, 8], [-16, 11], [-21, 12], [-25, 12], [-26, 11]);
  return terrainBati(s, '#b08a5a') + (s >= 3 ? batisse(s, -20, -34, 28, 18, { toit: T, axe: 'x', meuble: '#d59ae2' }) : '') + ys.map((y) => rang(a, y, b, y, 11, '#5f8a35', '#7a3a90')).join('') + (s >= 4 ? tonneau(...P(17, -10), 1.05) : '') + (s === 5 ? tonneau(...P(23, -8), 1.05) : '') + embleme('vin', ...P(par(s, 16, 17, 19, 20, 20), par(s, 14, 15, 14, 13, 13)), par(s, 0.42, 0.46, 0.5, 0.53, 0.56));
};

/** Extracteur de cratère : trépied, pince et éclats de fer céleste. */
const extracteur: Plan = (s) => {
  const r = semer(321 + s);
  const X = 48, Y = 82, k = par(s, 0.8, 0.88, 0.97, 1.03, 1.08), h = par(s, 38, 48, 57, 64, 70);
  const T = '#5a4a86';
  const roue = cercle(X, Y - h, 5, C.boisClair, 'stroke-width="1"') + cercle(X, Y - h, 1.6, s >= 4 ? C.or : C.acier, 'stroke-width=".7"') + trait(`M${X - 5} ${Y - h}h10M${X} ${Y - h - 5}v10`, fonce(C.bois, 0.3), 0.8);
  return cour(par(s, 38, 40, 43, 46, 47), par(s, 18, 19, 20, 22, 22), '#8c8090') + ellipse(X, Y - 6, 46 * Math.min(1, k), 30 * k, doux('#7a5cff', 0.6 + s * 0.06)) + (s >= 4 ? tourRonde(-22, -20, 0, 6, par(s, 0, 0, 0, 26, 34), '#8d8496', T, 16) : '') + (s === 5 ? tourRonde(22, -22, 0, 6, 30, '#8d8496', T, 16) : s >= 3 ? annexe(s, 8, -30, 15, 14, 'y', T) : '') +
    ellipse(X, Y, 37 * k, 16 * k, '#6c5d78', 'stroke-width="1"') + ellipse(X, Y + 1, 27 * k, 10.5 * k, vertical([0, '#120a26'], [1, '#6a48e0'])) + ([[-33, -2], [-20, -11], [22, -11], [34, -1], [22, 11], [-24, 11]] as Pt[]).map(([a, b]) => rocher(X + a * k, Y + b * k, 4.6, '#7d6d88', r)).join('') +
    cristal(X - 9 * k, Y + 4, par(s, 15, 18, 20, 22, 23), 4.6, -3) + cristal(X + 9 * k, Y + 5, par(s, 19, 22, 24, 25, 26), 5, 3) + (s >= 4 ? cristal(X, Y + 7, 30, 6, 0) : '') +
    baton(`M${X - 24 * k} ${Y + 4}L${X} ${Y - h}M${n(X + 24 * k)} ${Y + 4}L${X} ${Y - h}M${X + 3} ${Y - 13}L${X} ${Y - h}`, C.bois, 2.3) + (s >= 2 ? roue : '') + trait(`M${X} ${Y - h}V${n(Y - h * 0.62)}`, '#4a3a30', 1.2) + trait(`M${X} ${n(Y - h * 0.62)}q-6 3 -4 9M${X} ${n(Y - h * 0.62)}q6 3 4 9`, '#4d5560', 2) +
    (s === 5 ? trait(`M${n(P(-22, -20)[0])} ${n(P(-22, -20)[1] - 34)}L${X} ${Y - h}L${n(P(17, -23)[0])} ${n(P(17, -23)[1] - 30)}`, '#4a3a30', 1) : '') + (s >= 3 ? wagonnet(...P(-8, 26), 0.95, C.celeste, '#efe8ff') : '') + (s >= 4 ? wagonnet(...P(12, 24), 0.95, C.celeste, '#efe8ff') : '') + etincelle(X + 16, Y - 30, 4.5, '#efe8ff');
};

export const RECOLTE: Record<string, Plan> = {
  carriere, pecherie, bergerie, rucher, glaisiere, argiliere, houblonniere, tannerie, saline, ecurie, vignoble, extracteur,
  'mine-charbon': mine(261, { roche: '#6d6a72', minerai: '#33313a', eclat: '#8d90a6', nom: 'charbon', toit: '#4a4854' }),
  'mine-sel': mine(331, { roche: '#c3bdb0', minerai: '#e9eeee', eclat: '#ffffff', nom: 'sel', toit: '#7f9aa6' }),
  'mine-fer': mine(341, { roche: '#94705c', minerai: '#a04f30', eclat: '#f0a070', nom: 'minerai', toit: '#8a4a34' }),
  'mine-argent': mine(351, { roche: '#8d96a4', minerai: '#cdd6e0', eclat: '#ffffff', nom: 'argent', toit: '#56688a' }),
  'mine-gemmes': mine(361, { roche: '#7c6a80', minerai: '#cf3247', eclat: '#ffc0c8', nom: 'gemmes', toit: '#7a3a6a' }),
  'mine-diamants': mine(371, { roche: '#7f9098', minerai: '#7fdcf0', eclat: '#ffffff', nom: 'diamants', toit: '#2f7f98' }),
};
