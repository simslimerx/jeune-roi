// Bâtiments royaux, militaires, maritimes et entrepôt.
import { bassin, bateau, bete, catapulte, cible, grue, quai } from './decors';
import { embleme } from './icones';
import { VERTS, feuillage } from './motifs';
import { C } from './palette';
import { SC, baton, cercle, chemin, contour, doux, eclaire, ellipse, fonce, groupe, horizontal, lineaire, mel, n, ombreSol, poly, rect, trait, vertical, type Pt } from './outils';
import {
  P, banniere, boite, bouclierRond, caisse, chaume, cheminee, cloture, colombage, corps, creneaux3d, drapeau3d, faceX, faceY, fenetre, fut, maconnerie, meurtriere, ombre, palissade, pavillon, planches, porte, poteau, rien, rondin, semer, surFace, tente, toile, tonneau, tourRonde, tuiles,
} from './kit';
import { annexe, batisse, chaumeTeinte, maison, par, terrainBati, type Plan, type Stade } from './modeles';

const depuis = (s: Stade, min: number, d: () => string): string => (s >= min ? d() : '');
const croix = (x: number, y: number, t: number): string => trait(`M${n(x)} ${n(y)}v${n(-9 * t)}M${n(x - 3 * t)} ${n(y - 6 * t)}h${n(6 * t)}`, contour(C.or), 2.8 * t) + trait(`M${n(x)} ${n(y)}v${n(-9 * t)}M${n(x - 3 * t)} ${n(y - 6 * t)}h${n(6 * t)}`, C.or, 1.5 * t);
const arbuste = (x: number, y: number, t: number, i: number): string => { const [X, Y] = P(x, y); return ombreSol(X + 1, Y + 2, 6 * t, 2.4 * t, 0.5) + feuillage(X, Y - 2.5 * t, 5 * t, 4 * t, VERTS[i % 4]!, () => ((x * 7 + y * 3 + 90) % 10) / 10); };

// ── Royaux ──

/** Tour royale : guet de bois et de pierre, puis donjon rond bleu et or. */
const tour: Plan = (s) => {
  semer(701 + s);
  const T = s === 5 ? '#2f5590' : C.ardoise, mur = s >= 4 ? eclaire(C.pierreClair, 0.2) : C.pierreClair;
  const r = par(s, 6.5, 8, 9.5, 10.5, 11.5), h = par(s, 17, 25, 33, 40, 44);
  const [x, y] = P(0, 0);
  return terrainBati(s, s >= 4 ? '#bba98a' : '#b79666') + ombre(0, 0, r * 2.4) + depuis(s, 5, () => tourRonde(-17, -12, 0, 5.4, 27, mur, T) + tourRonde(14, -17, 0, 5.4, 27, mur, T)) + depuis(s, 4, () => fut(0, 0, 0, r + 4, 8, mur)) + depuis(s, 3, () => fut(0, 0, 0, r + 2, s === 3 ? 6 : 13, mur)) +
    (s === 1 ? fut(0, 0, 0, r, h, C.pierre) + cone1(x, y - h, r, chaumeC(T)) : tourRonde(0, 0, 0, r, h, mur, T, par(s, 0, 17, 21, 25, 28))) +
    chemin(`M${n(x - 6)} ${n(y + r * 0.6)}v-7a3 3 0 0 1 6 0v7.5z`, vertical([0, '#2c1b16'], [1, C.bois]), `stroke="${C.pierreSombre}" stroke-width="1.2"`) + groupe(fenetre(0, 0, 3, 4.4), `translate(${n(x - 5)} ${n(y - h * 0.72)})`) + depuis(s, 3, () => groupe(fenetre(0, 0, 3, 4.4), `translate(${n(x + 3)} ${n(y - h * 0.5)})`)) +
    depuis(s, 2, () => banniereEcran(x + r * 0.2, y - h * 0.86, par(s, 0, 5, 6, 7, 8), par(s, 0, 11, 14, 17, 19))) + (s >= 2 ? drapeau3d(0, 0, h + par(s, 0, 16, 20, 24, 27), 7, C.or, par(s, 0, 0.8, 0.9, 1, 1.1)) : '');
};
const chaumeC = (c: string): string => mel(C.chaume, c, 0.4);
const cone1 = (x: number, y: number, r: number, c: string): string => chemin(`M${n(x - r * 1.27 - 2)} ${n(y)}L${n(x)} ${n(y - 14)}L${n(x + r * 1.27 + 2)} ${n(y)}Q${n(x)} ${n(y + r)} ${n(x - r * 1.27 - 2)} ${n(y)}Z`, c, 'stroke-width=".9"') + trait(`M${n(x - 6)} ${n(y - 1)}L${n(x - 1)} ${n(y - 12)}M${n(x)} ${n(y + 1)}V${n(y - 12)}M${n(x + 6)} ${n(y - 1)}L${n(x + 1)} ${n(y - 12)}`, fonce(c, 0.35), 0.8);
const banniereEcran = (x: number, y: number, l: number, h: number): string => chemin(`M${n(x)} ${n(y)}h${n(l)}v${n(h)}l${n(-l / 2)} -2.6l${n(-l / 2)} 2.6z`, C.azur, 'stroke-width=".9"') + trait(`M${n(x)} ${n(y + 1.2)}h${n(l)}`, C.or, 1.4) + cercle(x + l / 2, y + h * 0.45, l * 0.24, C.or, SC);

/** Nef avec clocher ; le cœur commun de l'église et de la cathédrale. */
const eglise: Plan = (s) => {
  semer(711 + s);
  const bois = s === 1, mur = maconnerie(s >= 4 ? '#e2dac6' : C.pierreClair), T = '#56718f';
  const l = par(s, 15, 19, 22, 25, 27), p = par(s, 11, 12, 14, 16, 17), h = par(s, 8, 10, 13, 16, 18), c = par(s, 7, 8, 9, 10, 11), hc = par(s, 14, 21, 26, 31, 35), f = par(s, 11, 15, 18, 20, 21);
  const x = -l / 2 + 2, y = -p + 2, m = bois ? planches('#d9cba8') : mur, t = bois ? chaumeTeinte(T, 0.5) : tuiles(T);
  const [cx, cy] = P(x - c + 1 + c / 2, y + p / 2 + 1, hc + f);
  const vitrail = (X: number, Y: number, a: number, b: number): string => rect(X - 0.4, Y - 0.4, a + 0.8, b + 0.8, '#4a3b30', SC) + rect(X, Y, a, b, vertical([0, '#f6d56a'], [0.35, '#c8453a'], [0.7, '#3f7fc4'], [1, '#3f9a5a']), SC) + trait(`M${n(X + a / 2)} ${n(Y)}v${n(b)}M${n(X)} ${n(Y + b * 0.35)}h${n(a)}M${n(X)} ${n(Y + b * 0.7)}h${n(a)}`, '#3a2a24', 0.4);
  return terrainBati(s, s >= 4 ? '#bba98a' : '#a9a468') + arbuste(-20, -18, par(s, 1, 1.2, 1.3, 1.3, 1.3), 1) + ombre(0, -4, l * 1.25) + depuis(s, 4, () => corps(x + l * 0.52, y - 7, 9, p + 11, h, 8, 'y', mur, t, (w) => vitrail(w / 2 - 1.8, 3, 3.6, h * 0.55), rien)) +
    corps(x, y, l, p, h, p * 0.75, 'x', m, t, (w) => Array.from({ length: par(s, 1, 2, 3, 3, 3) }, (_, i) => (s >= 3 ? vitrail : (a: number, b: number, q: number, z: number) => fenetre(a, b, q, z))(w * ((i + 0.6) / par(s, 1, 2, 3, 3, 3)) - 1.4, 3, 2.8, h * 0.5)).join(''), (w) => fenetre(w / 2 - 1.4, h * 0.25), s === 5 ? C.or : C.boisSombre) +
    boite(x - c + 1, y + p / 2 - c / 2 + 1, 0, c, c, hc, m) + surFace(faceY(x - c + 1, y + p / 2 + c / 2 + 1, 0, c, hc), (w, q) => porte(w / 2 - 2.2, q, 4.4, 7) + rect(w / 2 - 1.8, 2.4, 3.6, 5, '#2a1c22', SC) + ellipse(w / 2, 5.4, 1.3, 1.5, C.or, 'stroke-width=".5"') + (s >= 3 ? vitrail(w / 2 - 1.3, 11, 2.6, 5) : '')) + surFace(faceX(x + 1, y + p / 2 - c / 2 + 1, 0, c, hc), (w) => rect(w / 2 - 1.8, 2.4, 3.6, 5, '#1c1218', SC)) +
    pavillon(x - c + 1, y + p / 2 - c / 2 + 1, hc, c, c, f, t, 1.2) + croix(cx, cy + 1, par(s, 0.75, 0.9, 1, 1.1, 1.2)) + depuis(s, 3, () => arbuste(19, 12, 1.1, 0)) + depuis(s, 5, () => arbuste(4, 20, 1, 2) + arbuste(-20, 12, 1, 3)) + (s === 5 ? tourRonde(x + l + 1, y + p, 0, 3.6, h + 3, '#e2dac6', T, 13) : '');
};

/** Manoir : grande demeure aux toits lie-de-vin, jardins, tourelles. */
const manoir: Plan = (s) => {
  semer(721 + s);
  const T = '#7d2f3c', mur = s >= 4 ? maconnerie('#ddd0b4') : colombage('#ecdcb6'), t = tuiles(T);
  if (s === 1) return terrainBati(1) + batisse(3, -20, -19, 29, 20, { toit: T, axe: 'x' }) + cloture(-17, 14, 17, 14) + arbuste(12, 8, 1, 1);
  const l = par(s, 0, 24, 26, 30, 32), h = par(s, 0, 16, 18, 20, 22), x = -l / 2 - 2, y = -20;
  const f = (w: number): string => [0.12, 0.37, 0.63, 0.88].map((k) => fenetre(w * k - 1.4, 3) + (h > 15 ? fenetre(w * k - 1.4, 10.5) : '')).join('');
  return terrainBati(s, s >= 4 ? '#b5b07a' : '#b79666') + ombre(0, -8, 38, 17) + depuis(s, 4, () => tourRonde(x - 1, y + 1, 0, 5, h + 15, '#ddd0b4', T, 15)) + corps(x, y, l, 16, h, 13, 'x', mur, t, f, (w) => fenetre(w * 0.25, 3) + fenetre(w * 0.62, 3) + fenetre(w * 0.25, 10.5) + fenetre(w * 0.62, 10.5), s === 5 ? C.or : C.boisSombre) + cheminee(x + 4, y + 4, h + 4, 11, true) + depuis(s, 4, () => cheminee(x + l - 8, y + 4, h + 4, 11, false)) +
    corps(x + l / 2 - 5, y + 13, 10, 8, h - 2, 10, 'y', mur, t, (w, q) => porte(w / 2 - 2.6, q, 5.2, 8.5) + fenetre(w / 2 - 1.5, 3, 3, 4), rien, s === 5 ? C.or : C.boisSombre) + depuis(s, 3, () => corps(x + l - 4, y + 8, 12, 17, h - 4, 10, 'y', mur, t, (w) => fenetre(w / 2 - 1.5, 3, 3, 4.5) + (s === 5 ? banniere(w / 2 - 2, -7, 4, 7, T, C.or) : ''), (w) => fenetre(4, 4) + fenetre(w - 7, 4), s === 5 ? C.or : C.boisSombre)) + (s === 5 ? tourRonde(x + l + 8, y + 26, 0, 4, h + 4, '#ddd0b4', T, 13) : '') +
    ([[-19, 6, 0], [-12, 11, 1], [-4, 15, 2], [4, 19, 0], [-20, 16, 3], [-8, 22, 1]] as [number, number, number][]).slice(0, par(s, 0, 2, 3, 5, 6)).map(([a, b, i]) => arbuste(a, b, 1.05, i)).join('') + depuis(s, 5, () => { const [X, Y] = P(-12, 17); return ellipse(X, Y, 7, 3.4, C.pierreClair, 'stroke-width=".9"') + ellipse(X, Y - 0.6, 5.4, 2.3, '#6fb0bd', SC) + trait(`M${n(X)} ${n(Y - 1)}v-6q-3 1 -3 4M${n(X)} ${n(Y - 7)}q3 1 3 4`, '#e6f6f8', 1.2); });
};

/** Cathédrale : chantier, puis façade à deux tours, flèches vert-de-gris et rosace. */
const cathedrale: Plan = (s) => {
  semer(731 + s);
  const m = '#e6decb', mur = maconnerie(m), T = '#4f8a7c', t = tuiles(T);
  const l = par(s, 24, 27, 30, 32, 33), p = 19, h = par(s, 9, 17, 21, 25, 27), x = -l / 2 + 4, y = -13, ht = par(s, 12, 22, 32, 37, 41), f = par(s, 0, 0, 11, 17, 20), c = 9.5;
  const flanc = (X: number, Y: number): string => {
    const [a, b] = P(X + c / 2, Y + c / 2, ht + f);
    return boite(X, Y, 0, c, c, ht, mur) + surFace(faceY(X, Y + c, 0, c, ht), (w, q) => (ht > 20 ? rect(w / 2 - 2.6, 4, 2, 8, '#2a2028', SC) + rect(w / 2 + 0.6, 4, 2, 8, '#2a2028', SC) : '') + (ht > 30 ? fenetre(w / 2 - 1.4, 17, 2.8, 5) : '') + porte(w / 2 - 2.4, q, 4.8, 8)) + surFace(faceX(X + c, Y, 0, c, ht), (w) => (ht > 20 ? rect(w / 2 - 2.6, 4, 2, 8, '#1a121a', SC) + rect(w / 2 + 0.6, 4, 2, 8, '#1a121a', SC) : '')) + (f ? pavillon(X, Y, ht, c, c, f, t, 0.8) + croix(a, b + 1, 0.8) : creneaux3d(X, Y, ht, c, c, m, 2));
  };
  const fx = x - c + 1;
  return terrainBati(s, '#c4b698') + ombre(0, -4, 42, 19) + depuis(s, 4, () => corps(x + l * 0.5, y - 7, 10, p + 14, h - 3, 9, 'y', mur, t, (w) => fenetre(w / 2 - 2, 3, 4, h * 0.5), rien, C.or)) +
    (s >= 2 ? corps(x, y, l, p, h, 13, 'x', mur, t, (w) => [0.2, 0.45, 0.7, 0.92].map((k) => fenetre(w * k - 1.5, 4, 3, h * 0.5)).join('') + trait([0.08, 0.33, 0.58, 0.82].map((k) => `M${n(w * k)} 1V${h}`).join(''), fonce(m, 0.25), 1.6), rien, s >= 4 ? C.or : C.boisSombre) : boite(x, y, 0, l, p, h, mur, maconnerie('#a8a090', 4))) + depuis(s, 5, () => tourRonde(x + l * 0.68, y + p / 2, h + 9, 2.6, 9, m, T, 20)) +
    flanc(fx, y) + boite(fx, y + c, 0, c, p - 2 * c + 4, h + 4, mur) + flanc(fx, y + p - c + 4) +
    (s <= 2 ? (() => { const [a, b] = P(fx + c, y + p + 5); return baton(`M${n(a - 14)} ${n(b - 5)}V${n(b - ht - 10)}M${n(a + 2)} ${n(b + 1)}V${n(b - ht - 6)}`, C.boisClair, 1.2) + [0.35, 0.7, 1].map((k) => baton(`M${n(a - 15)} ${n(b - 5 - (ht + 2) * k)}L${n(a + 3)} ${n(b + 2 - (ht + 2) * k)}`, C.bois, 1.3)).join(''); })() + grue(16, -12, par(s, 30, 36, 0, 0, 0)) + caisse(14, 12, 0, 6) + caisse(20, 8, 0, 5) : '') +
    depuis(s, 3, () => rosace(...P(x + l * 0.55, y + p + 1, h * 0.55), par(s, 0, 0, 5, 6, 6.6))) + depuis(s, 4, () => arbuste(19, 14, 1.1, 0) + arbuste(9, 21, 1, 2));
};
const rosace = (x: number, y: number, r: number): string => {
  let q = '';
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; q += cercle(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.22, ['#d8534a', '#f2c94c', '#4a8fd8', '#53a86a'][i % 4]!, SC); }
  return cercle(x, y, r, '#d9cdb0', 'stroke-width="1"') + cercle(x, y, r * 0.86, '#33283a', SC) + q + cercle(x, y, r * 0.24, C.orClair, SC);
};

// ── Militaires ──

const guet: Plan = (s) => {
  semer(741 + s);
  const T = '#3f5f8f', h = par(s, 20, 27, 32, 36, 40), l = par(s, 9, 10, 11, 12, 12.5), pierre = s >= 4;
  const b = -l / 2;
  const jambes = pierre ? boite(b, b, 0, l, l, h, maconnerie(C.pierre)) + surFace(faceY(b, b + l, 0, l, h), (w, q) => porte(w / 2 - 2.4, q, 4.8, 8) + meurtriere(w / 2 - 0.6, 6) + meurtriere(w / 2 - 0.6, 15)) + surFace(faceX(b + l, b, 0, l, h), (w) => meurtriere(w / 2, 10))
    : ([[0, 0], [l, 0], [0, l], [l, l]] as Pt[]).map(([x, y]) => poteau(b + x, b + y, h, 2.2)).join('') + (() => { const a = P(b, b + l), c = P(b + l, b + l), d = P(b + l, b); return trait(`M${n(a[0])} ${n(a[1] - 3)}L${n(c[0])} ${n(c[1] - h * 0.5)}M${n(c[0])} ${n(c[1] - 3)}L${n(a[0])} ${n(a[1] - h * 0.5)}M${n(c[0])} ${n(c[1] - 3)}L${n(d[0])} ${n(d[1] - h * 0.5)}M${n(d[0])} ${n(d[1] - 3)}L${n(c[0])} ${n(c[1] - h * 0.5)}`, C.boisClair, 1.3); })();
  const z = h + 6, [fx, fy] = P(0, 0, h + 12);
  return terrainBati(s) + ombre(0, 0, l * 1.5) + depuis(s, 3, () => palissade(-18, -18, 18, -18, 9) + palissade(-18, -18, -18, 18, 9)) + depuis(s, 5, () => corps(4, -16, 13, 12, 9, 8, 'y', maconnerie(C.pierreClair), tuiles(T), rien, (w) => fenetre(w / 2 - 1.5, 3))) + jambes + boite(b - 2, b - 2, h, l + 4, l + 4, 6, pierre ? maconnerie(C.pierreClair) : planches(C.boisClair), planches(C.bois)) + (pierre ? creneaux3d(b - 2, b - 2, h + 6, l + 4, l + 4, C.pierreClair, 2.2) : '') +
    (s === 1 ? '' : poteau2(b, b + l, z, 9) + poteau2(b + l, b, z, 9) + poteau2(b + l, b + l, z, 9)) + (s === 1 ? '' : groupe(cercle(fx, fy, 3.6, C.or, 'stroke-width=".9"') + rect(fx - 0.7, fy + 2, 1.4, 2.4, C.orSombre, SC), '') + pavillon(b - 2, b - 2, z + 9, l + 4, l + 4, 10, s === 2 ? chaumeTeinte(T, 0.35) : tuiles(T))) + drapeau3d(0, 0, s === 1 ? z : z + 18, s === 1 ? 14 : 7, C.azur, par(s, 1, 0.9, 1, 1.1, 1.2)) +
    depuis(s, 3, () => palissade(18, -18, 18, 18, 8) + palissade(-18, 18, -6, 18, 8) + palissade(6, 18, 18, 18, 8)) + depuis(s, 1, () => { const [x, y] = P(par(s, 13, 14, 12, 12, 12), par(s, 10, 11, 12, 12, 12)); return s >= 3 ? '' : baton(`M${n(x - 3)} ${n(y)}L${n(x)} ${n(y - 8)}L${n(x + 3)} ${n(y)}`, C.bois, 1.2) + bouclierRond(x, y - 8, 4.6, C.azur, C.or); });
};
const poteau2 = (x: number, y: number, z: number, h: number): string => { const [X, Y] = P(x, y, z); return baton(`M${n(X)} ${n(Y)}v${-h}`, C.bois, 1.5); };

const ratelier = (x: number, y: number): string => { const [X, Y] = P(x, y); return ombreSol(X, Y, 11, 3.4, 0.5) + baton(`M${n(X - 9)} ${n(Y)}v-14M${n(X + 9)} ${n(Y)}v-14M${n(X - 10)} ${n(Y - 12)}h20`, C.bois, 1.6) + [-6, -2, 2, 6].map((k) => baton(`M${n(X + k - 1.5)} ${n(Y)}L${n(X + k + 1)} ${n(Y - 25)}`, C.boisClair, 0.9) + poly([[X + k + 1.6, Y - 31], [X + k + 3, Y - 26], [X + k - 0.6, Y - 25]], C.acier, 'stroke-width=".6"')).join(''); };
const caserne: Plan = (s) => {
  const R = '#96362c';
  return maison(s, { toit: R, axe: 'x', graine: 75, meuble: C.or }) + depuis(s, 2, () => ratelier(20, 5)) + depuis(s, 5, () => drapeau3d(-24, 4, 0, 40, R, 1.2)) + (() => { const [x, y] = P(par(s, 6, 6, 5, 5, 5), 18), t = par(s, 9, 9.5, 10.5, 11, 12); return ombreSol(x + 1, y + 1, t * 1.1, t * 0.35, 0.55) + groupe(epees(), `translate(${n(x)} ${n(y - t)}) scale(${n(t / 10)})`) + bouclierRond(x, y - t, t, R, C.or); })() + depuis(s, 4, () => bouclierRond(P(-17, 12)[0], P(-17, 12)[1] - 7, 6.6, C.azur, C.or));
};
const epees = (): string => [-38, 38].map((a) => groupe(trait('M0 17V-15', contour(C.acier), 3.6) + trait('M0 8V-15', C.acier, 2) + trait('M-4.5 9H4.5', C.or, 2.2) + trait('M0 11V16', '#6e3a26', 2.2), `rotate(${a})`)).join('');
const campDeTir: Plan = (s) => {
  const V = '#4f7f52';
  return maison(s, { toit: V, axe: 'x', graine: 76, meuble: C.gueules }) + depuis(s, 3, () => cible(...P(-17, 11), 8)) + depuis(s, 2, () => cible(...P(20, 3), par(s, 0, 7.5, 8, 8.5, 9))) + cible(...P(6, 18), par(s, 11, 12, 13, 13.5, 14.5)) + depuis(s, 5, () => cible(...P(24, 12), 7));
};
const ecurieDeGuerre: Plan = (s) => {
  const B = '#3f5f94';
  const armure = (c: string): string => chemin('M-11 -17Q0 -14 10 -17L13 -5Q1 -1 -12 -5Z', c, 'stroke-width=".9"') + trait('M-12 -6.4Q1 -2.4 12.6 -6.4', C.or, 1.5) + chemin('M-17 -21L-22 -17.5L-24 -19.5L-18 -26L-15 -25Z', C.acier, 'stroke-width=".8"') + trait('M-15 -27q3 -5 7 -4', C.gueules, 2.4);
  return maison(s, { toit: B, axe: 'x', graine: 77, meuble: C.or }) + cloture(-20, 4, 20, 4) + depuis(s, 3, () => bete(...P(-14, 12), 1.05, '#d8c6a4', 'cheval', false, armure(C.gueules))) + depuis(s, 5, () => bete(...P(21, 7), 1, '#5a3a28', 'cheval', true, armure(C.azur))) + bete(...P(7, 18), par(s, 1.2, 1.28, 1.3, 1.32, 1.36), '#5a3a28', 'cheval', false, s === 1 ? chemin('M-9 -17Q0 -14 7 -17L8 -9Q0 -6 -9 -9Z', C.azur, 'stroke-width=".9"') : armure(C.azur)) + depuis(s, 4, () => drapeau3d(-22, 5, 0, 32, C.azur, 1));
};
const atelierDeSiege: Plan = (s) => {
  const G = '#5d6470';
  return maison(s, { toit: G, axe: 'x', graine: 78, fume: true }) + depuis(s, 3, () => { const [x, y] = P(-20, 9); return ombreSol(x, y, 7, 2.6, 0.5) + ([[-4, -3], [4, -3], [0, -8], [0, -2]] as Pt[]).map(([a, b]) => cercle(x + a, y + b, 3.6, C.pierreSombre, 'stroke-width=".9"')).join(''); }) + depuis(s, 4, () => pilesBois(22, 3)) + catapulte(...P(9, 17), par(s, 0.72, 0.82, 0.92, 1, 1.08), s >= 4 ? C.acier : C.pierreSombre) + depuis(s, 5, () => drapeau3d(-24, 2, 0, 36, C.azur, 1));
};
const pilesBois = (x: number, y: number): string => { const [X, Y] = P(x, y); return rondin(X, Y, 2.8, 9) + rondin(X + 5, Y + 2.6, 2.8, 9) + rondin(X + 2.6, Y - 3.6, 2.8, 9); };

/** Infirmerie : maison blanche, croix verte (la croix rouge est un emblème protégé), lits et simples. */
const infirmerie: Plan = (s) => {
  const V = '#5f9f8c';
  const panneau = (x: number, y: number, t: number): string => ombreSol(x, y, 9 * t, 3 * t, 0.5) + baton(`M${n(x)} ${n(y)}V${n(y - 12 * t)}`, C.bois, 2) + cercle(x, y - 19 * t, 10 * t, '#f8f2e2') + poly(([[-2.4, -7], [2.4, -7], [2.4, -2.4], [7, -2.4], [7, 2.4], [2.4, 2.4], [2.4, 7], [-2.4, 7], [-2.4, 2.4], [-7, 2.4], [-7, -2.4], [-2.4, -2.4]] as Pt[]).map(([a, b]) => [x + a * t, y - 19 * t + b * t] as const), '#2f9a5a', 'stroke-width=".9"');
  const lit = (x: number, y: number): string => boite(x, y, 0, 6, 11, 3.4, planches(C.boisClair), toile('#f3ead2', '#8fc0ae')) + (() => { const [a, b] = P(x + 3, y + 2.4, 5); return ellipse(a, b, 3.4, 2, '#ffffff', 'stroke-width=".7"'); })();
  if (s === 1) { semer(791); return terrainBati(1) + tente(-14, -13, 20, 17, 18, '#efe6cf', '#8fc0ae') + panneau(...P(10, 16), 1.05); }
  return maison(s, { toit: V, axe: 'y', graine: 79, mur: '#fbf4e2', meuble: '#ffffff' }) + depuis(s, 2, () => lit(15, 1)) + depuis(s, 4, () => lit(23, -4)) + depuis(s, 3, () => arbuste(-21, 10, 1, 1) + arbuste(-15, 15, 0.9, 3)) + depuis(s, 5, () => embleme('miel', ...P(20, 17), 0.3)) + panneau(...P(4, 20), par(s, 1, 1.1, 1.15, 1.2, 1.25));
};

// ── Entrepôt ──

const entrepot: Plan = (s) => {
  semer(801 + s);
  const T = '#e2b340', l = par(s, 0, 24, 29, 32, 34), p = par(s, 0, 19, 22, 24, 25), h = par(s, 0, 10, 13, 19, 23), x = -l / 2 - 1, y = -p + 1;
  const tas = (nb: number): string => ([[12, 8, 0, 8], [5, 13, 0, 8], [13, 17, 0, 7], [6, 14, 8, 6.5], [-14, 12, 0, 7], [20, 9, 0, 6]] as [number, number, number, number][]).slice(0, nb).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]).map(([a, b, z, t]) => caisse(a, b, z, t)).join('');
  if (s === 1) return terrainBati(1) + batisse(1, -20, -21, 34, 25, { toit: T, axe: 'x' }) + tas(4) + tonneau(...P(-10, 14), 1.1);
  const mur = s >= 4 ? maconnerie(C.pierreClair) : planches(s === 2 ? C.boisClair : '#b98a52');
  return terrainBati(s, s >= 4 ? '#bba98a' : '#b79666') + ombre(0, -8, l * 1.1) + (s === 5 ? tourRonde(x, y + 1, 0, 5, h + 17, C.pierreClair, T, 14) : '') + corps(x, y, l, p, h, p * 0.62, 'y', mur, s === 2 ? chaume(T) : tuiles(T), (w, q) => porte2(w / 2 - 5, q, 10, Math.min(11, q - 1.5)) + (q > 17 ? fenetre(3, 4) + fenetre(w - 6, 4) + rect(w / 2 - 2.6, 2, 5.2, 6, '#3a2418', SC) : '') + (s === 5 ? banniere(w / 2 - 2, -9, 4, 8, T, C.gueules) : fenetre(w / 2 - 1.3, -5)), (w) => Array.from({ length: 3 }, (_, i) => fenetre((w * (i + 0.5)) / 3 - 1.3, 4)).join(''), s === 5 ? C.or : C.boisSombre) +
    depuis(s, 3, () => { const [a, b] = P(x + l / 2, y + p, h + p * 0.62 - 3); return baton(`M${n(a)} ${n(b)}l-8 4`, C.bois, 1.6) + trait(`M${n(a - 8)} ${n(b + 4)}v11`, '#4a3420', 0.8) + rect(a - 10.6, b + 15, 5.4, 4.6, C.boisClair, 'stroke-width=".8"'); }) + depuis(s, 4, () => annexe(s, x + l - 1, y + 4, 9, 13, 'y', T)) + tas(par(s, 0, 2, 4, 5, 6)) + tonneau(...P(-8, 16), 1.05) + depuis(s, 3, () => tonneau(...P(-15, 13), 1)) + depuis(s, 5, () => tonneau(...P(-3, 21), 1));
};
const porte2 = (x: number, bas: number, l: number, h: number): string => rect(x - 0.8, bas - h - 0.8, l + 1.6, h + 0.8, C.boisSombre, SC) + rect(x, bas - h, l, h, '#2c1d18', SC) + rect(x, bas - h, l * 0.28, h, C.bois, SC) + rect(x + l * 0.72, bas - h, l * 0.28, h, C.bois, SC) + trait(`M${n(x)} ${n(bas - h)}l${n(l * 0.28)} ${n(h)}M${n(x + l)} ${n(bas - h)}l${n(-l * 0.28)} ${n(h)}`, C.boisClair, 0.7);

// ── Maritimes ──

/** Chantier naval : la coque avance d'un stade à l'autre, de la quille au navire gréé. */
const chantier: Plan = (s) => {
  semer(811 + s);
  const T = '#4a6f8f', [x, y] = P(2, 11), t = par(s, 0.86, 0.95, 1.05, 1.12, 1.18);
  let coque = trait('M-26 -4Q-22 6 -8 6H12Q24 5 28 -9', contour(C.bois), 4.4) + trait('M-26 -4Q-22 6 -8 6H12Q24 5 28 -9', C.boisClair, 2.6);
  const cotes = [-20, -14, -8, -2, 4, 10, 16, 22];
  coque += cotes.map((k) => { const h = 15 - Math.abs(k) * 0.12 + (k > 14 ? 3 : 0), b = 6 - (Math.abs(k) > 14 ? (Math.abs(k) - 14) * 0.7 : 0); return trait(`M${k} ${n(b)}Q${n(k - 5)} ${n(b - h * 0.5)} ${n(k - 3)} ${n(b - h)}`, contour(C.bois), 2.8) + trait(`M${k} ${n(b)}Q${n(k - 5)} ${n(b - h * 0.5)} ${n(k - 3)} ${n(b - h)}`, C.boisClair, 1.4); }).join('');
  if (s >= 2) {
    const haut = par(s, 0, 2, -4, -9, -9);
    coque += chemin(`M-27 ${haut + 1}Q-22 7 -8 7H12Q24 6 29 ${haut - 3}Q0 ${haut + 4} -27 ${haut + 1}Z`, C.bois, 'stroke-width="1"') + [0.3, 0.6, 0.88].map((k) => { const v = haut + (7 - haut) * k; return v > 5.8 ? '' : `<path d="M${n(-26 + k * 5)} ${n(v)}Q0 ${n(v + 3)} ${n(28 - k * 5)} ${n(v - 2.4)}" fill="none" stroke="${fonce(C.bois, 0.4)}" stroke-width=".8"/>`; }).join('') + (s >= 4 ? trait(`M-26.5 ${haut + 1}Q0 ${haut + 4} 28.5 ${haut - 3}`, s === 5 ? C.or : C.boisClair, 1.8) : '');
  }
  if (s >= 4) coque += baton(`M-2 -6V${s === 5 ? -50 : -38}`, C.bois, 1.8);
  if (s === 5) coque += baton('M-14 -42H12M14 -8V-34', C.bois, 1.3) + chemin('M-13 -41H11Q14 -28 11 -16H-13Q-9 -28 -13 -41Z', C.blanc, 'stroke-width=".9"') + trait('M-12 -35Q0 -33 12 -35M-10.6 -23Q0 -21 12.6 -23', C.azur, 3) + baton('M-2 -50v-4', C.bois, 1) + chemin('M-2 -54l10 2.500l-10 2.500z', C.gueules, 'stroke-width=".7"');
  const etais = trait('M-20 9L-15 2M-6 12L-5 6M8 12L9 6M22 8L20 1', contour(C.bois), 3) + trait('M-20 9L-15 2M-6 12L-5 6M8 12L9 6M22 8L20 1', C.boisClair, 1.5);
  return terrainBati(s, '#c9b07c') + bassin(par(s, 0.86, 0.94, 1, 1.05, 1.08)) + depuis(s, 2, () => batisse(s, -24, -30, 27, 17, { toit: T, axe: 'x', sansTour: s < 5 })) + depuis(s, 3, () => grue(17, -14, par(s, 0, 0, 32, 38, 42))) + ombreSol(x, y + 8, 32, 8, 0.5) + quai(-13, 3, 34, 15, s >= 4) + groupe(etais + coque, `translate(${n(x)} ${n(y - 4)}) scale(${t})`) + depuis(s, 1, () => pilesBois(-22, 4)) + depuis(s, 4, () => tonneau(...P(24, -4), 0.9));
};
const phare: Plan = (s) => {
  semer(821 + s);
  const h = par(s, 20, 30, 38, 45, 50), r = par(s, 6, 7.4, 8.4, 9.2, 10), r2 = r * 0.66, [cx, cy] = P(-1, -3), T = cy - h, R = '#b43a30';
  const rx = (k: number): number => (r + (r2 - r) * k) * 1.27;
  const bande = (a: number, b: number): string => chemin(`M${n(cx - rx(a))} ${n(cy - h * a)}A${n(rx(a))} ${n(rx(a) * 0.49)} 0 0 0 ${n(cx + rx(a))} ${n(cy - h * a)}L${n(cx + rx(b))} ${n(cy - h * b)}A${n(rx(b))} ${n(rx(b) * 0.49)} 0 0 1 ${n(cx - rx(b))} ${n(cy - h * b)}Z`, horizontal([0, fonce(R, 0.1)], [0.25, eclaire(R, 0.3)], [0.55, R], [1, fonce(R, 0.5)]), `stroke="${contour(R)}" stroke-width=".7"`);
  const lum = par(s, 7, 8, 9, 10, 11);
  const rayon = (sg: number): string => poly([[cx, T - lum * 0.6], [cx + sg * 46, T - lum * 0.6 - 9], [cx + sg * 46, T - lum * 0.6 + 7]], lineaire(sg > 0 ? 0 : 1, 0, sg > 0 ? 1 : 0, 0, [0, '#fff0a8', 0.85], [1, '#fff0a8', 0]), SC);
  return terrainBati(s, '#c9b07c') + bassin(par(s, 0.86, 0.92, 0.98, 1.03, 1.06)) + ombre(-1, -3, r * 2.2) + depuis(s, 3, () => batisse(par(s, 1, 1, 2, 3, 5), 3, -26, 20, 15, { toit: R, axe: 'x', sansTour: true })) + ellipse(cx, cy + 1, r * 1.27 + 5, (r * 1.27 + 5) * 0.49, C.pierreSombre, 'stroke-width="1"') + (s >= 4 ? fut(-1, -3, 0, r + 3, 7, C.pierreClair) : '') + rayon(-1) + rayon(1) +
    fut(-1, -3, 0, r, h, s === 1 ? C.pierre : '#f0e8d6', r2, s === 1 ? 0.75 : 0.15) + (s >= 2 ? bande(0.2, 0.38) + bande(0.58, 0.76) : '') + chemin(`M${n(cx - 6)} ${n(cy + r * 0.55)}v-7a2.7 2.7 0 0 1 5.4 0v7.6z`, vertical([0, '#2c1b16'], [1, C.bois]), `stroke="${C.pierreSombre}" stroke-width="1.1"`) + depuis(s, 3, () => groupe(fenetre(0, 0, 2.8, 4), `translate(${n(cx - 1)} ${n(cy - h * 0.53)})`)) +
    ellipse(cx, T, r2 * 1.27 + 3, (r2 * 1.27 + 3) * 0.46, '#6f665c', 'stroke-width=".9"') + cercle(cx, T - lum * 0.6, lum * 1.9, doux('#ffe07a', 0.95)) + (s === 1 ? flammeP(cx, T) : rect(cx - lum * 0.52, T - lum - 1, lum * 1.04, lum + 1, vertical([0, '#fffbe0'], [1, '#ffcf5a']), `stroke="#4d4238" stroke-width="1"`) + trait(`M${n(cx - lum * 0.17)} ${n(T)}v${n(-lum)}M${n(cx + lum * 0.17)} ${n(T)}v${n(-lum)}`, '#4d4238', 0.8) + chemin(`M${n(cx - lum * 0.75)} ${n(T - lum)}Q${n(cx - lum * 0.5)} ${n(T - lum * 1.65)} ${n(cx)} ${n(T - lum * 1.75)}T${n(cx + lum * 0.75)} ${n(T - lum)}Z`, s === 5 ? C.or : R, 'stroke-width=".9"') + cercle(cx, T - lum * 1.85, 1.4, C.or, 'stroke-width=".6"')) +
    depuis(s, 2, () => quai(8, 6, 7, 14, s >= 4)) + depuis(s, 3, () => bateau(...P(-14, 17), par(s, 0, 0, 0.75, 0.85, 0.9), C.blanc, R)) + depuis(s, 5, () => tonneau(...P(12, 10, 5), 0.8));
};
const flammeP = (x: number, y: number): string => chemin(`M${n(x - 5)} ${n(y - 1)}h10l-2 4h-6z`, '#4d4a4a', 'stroke-width=".9"') + chemin(`M${n(x)} ${n(y - 13)}q6 7 4 11q-2 2 -4 2t-4 -2q-2 -4 4 -11z`, vertical([0, '#e2571e'], [1, '#ffe07a']), 'stroke="#8c2f12" stroke-width=".8"');

export const ROYAUME: Record<string, Plan> = {
  tour, eglise, manoir, cathedrale, guet, caserne, 'camp-de-tir': campDeTir, 'ecurie-de-guerre': ecurieDeGuerre, 'atelier-de-siege': atelierDeSiege, infirmerie, entrepot, chantier, phare,
};
