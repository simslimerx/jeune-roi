// Bâtiments 'b.<id>' (stade 1) puis '@2'..'@5'. D'un stade à l'autre, c'est la STRUCTURE qui
// grandit ; l'emblème et la couleur dominante gardent l'identité du bâtiment.
//
// Images de 96 × 104 unités (64 = une case), ancrées en bas au centre : le bas de l'image
// se pose sur le bas de la case, le dessin déborde sur les côtés et vers le haut.
import { ATELIERS, scierie } from './batiments-ateliers';
import { RECOLTE } from './batiments-recolte';
import { ROYAUME } from './batiments-royaume';
import { embleme } from './icones';
import { batisse, par, terrainBati, type Plan, type Stade } from './modeles';
import { C } from './palette';
import { bassin, bateau, champ, grue, hache, quai, souche } from './decors';
import { SC, baton, cercle, chemin, contour, eclaire, ellipse, fonce, groupe, image, n, ombreSol, poly, trait, vertical, decoupe, type Famille } from './outils';
import { SAPINS, VERTS, feuillage, sapin } from './motifs';
import {
  P, banniere, boite, caisse, chariot, chaume, cheminee, cloture, colombage, corps, cour, creneaux3d, crepi, drapeau3d, faceX, faceY, fenetre, flamme, fustes, fut, maconnerie, meule, meurtriere, ombre, palissade, pan, pavillon,
  pile, planches, porte, poteau, rien, semer, surFace, tente, toit, tonneau, tourCarree, tourRonde, tuiles,
} from './kit';

export const L = 96, H = 104;

// ── Château : motte et donjon de bois, puis pierre, puis grande forteresse royale ──

function chateau(s: 1 | 2 | 3): string {
  const a = semer(11 + s);
  if (s === 1) {
    // Petit château de pierre : donjon coiffé de bleu, enceinte basse, deux tours.
    return cour(40, 20) + ombre(0, 0, 38, 17) +
      boite(-15, -15, 0, 30, 3, 10, maconnerie(C.pierre)) + boite(-15, -15, 0, 3, 30, 10, maconnerie(C.pierre)) +
      tourRonde(-15, -15, 0, 4, 16, C.pierre, C.ardoise) +
      boite(-8, -8, 0, 15, 15, 26, maconnerie(C.pierreClair)) + surFace(faceY(-8, 7, 0, 15, 26), (w) => fenetre(w / 2 - 1.6, 6, 3.2, 5) + fenetre(w / 2 - 1.6, 15, 3.2, 4)) + surFace(faceX(7, -8, 0, 15, 26), (w) => fenetre(w / 2 - 1.3, 8)) +
      creneaux3d(-9, -9, 26, 17, 17, C.pierreClair) + pavillon(-5.5, -5.5, 27, 10, 10, 15, tuiles(C.ardoise)) + drapeau3d(-0.5, -0.5, 40, 9, C.or) +
      boite(-15, 12, 0, 30, 3, 11, maconnerie(C.pierre)) + creneaux3d(-15, 12, 11, 30, 3, C.pierre, 2.2) + surFace(faceY(-15, 15, 0, 30, 11), (w, h) => porte(w / 2 - 3.5, h, 7, 9)) +
      boite(12, -15, 0, 3, 28, 11, maconnerie(C.pierre)) + creneaux3d(12, -15, 11, 3, 28, C.pierre, 2.2) +
      tourRonde(15, 15, 0, 4.6, 17, C.pierreClair, C.ardoise);
  }
  const g = s === 3;
  const e = g ? 21 : 18, hm = g ? 15 : 13, ht = g ? 27 : 22, r = g ? 5.4 : 5, hd = g ? 42 : 34, d = g ? 17 : 16;
  const mur = g ? eclaire(C.pierreClair, 0.25) : C.pierreClair, toitC = g ? '#2f5590' : C.ardoise;
  const tour = (x: number, y: number, h: number, R = r): string => tourRonde(x, y, 0, R, h, mur, toitC, R * 2.9);
  const x0 = -d / 2 - 2, y0 = -d / 2 - 2;
  return (
    cour(46, 22, g ? '#bba786' : '#b79666') + ombre(0, 0, 45, 20) +
    tour(-e, -e, ht + 4) + boite(-e, -e, 0, 2 * e, 3, hm, maconnerie(mur)) + boite(-e, -e, 0, 3, 2 * e, hm, maconnerie(mur)) + tour(e, -e, ht) + tour(-e, e, ht) +
    // Logis adossé au donjon.
    corps(x0 + d - 2, y0 + 3, 11, 10, 15, 8, 'x', maconnerie(mur), tuiles(toitC), (w) => fenetre(2, 3) + fenetre(w - 4.5, 3), rien) +
    (g ? corps(x0 - 1, y0 + d - 1, 12, 11, 13, 9, 'y', maconnerie(mur), tuiles(toitC), (w) => fenetre(w / 2 - 1.5, 2, 3, 5), rien) : '') +
    // Donjon.
    boite(x0, y0, 0, d, d, hd, maconnerie(mur)) + surFace(faceY(x0, y0 + d, 0, d, hd), (w) => fenetre(2.6, 6, 3, 5) + fenetre(w - 5.6, 6, 3, 5) + (g ? banniere(w / 2 - 2, 13, 4, 10, C.azur, C.or) : meurtriere(w / 2, 16))) + surFace(faceX(x0 + d, y0, 0, d, hd), (w) => fenetre(w / 2 - 1.5, 7, 3, 5)) +
    creneaux3d(x0 - 1, y0 - 1, hd, d + 2, d + 2, mur) +
    (g ? tourRonde(x0 + 1, y0 + d - 1, hd - 6, 2.6, 11, mur, toitC) + tourRonde(x0 + d - 1, y0 + 1, hd - 6, 2.6, 11, mur, toitC) : '') +
    pavillon(x0 + 3, y0 + 3, hd + 1, d - 6, d - 6, g ? 17 : 15, tuiles(g ? C.or : toitC)) + drapeau3d(x0 + d / 2, y0 + d / 2, hd + (g ? 17 : 15), 8, g ? C.azur : C.or, g ? 1.2 : 1) +
    // Courtines avant et châtelet.
    boite(-e, e - 3, 0, 2 * e, 3, hm, maconnerie(mur)) + creneaux3d(-e, e - 3, hm, 2 * e, 3, mur, 2.3) + boite(e - 3, -e, 0, 3, 2 * e, hm, maconnerie(mur)) + creneaux3d(e - 3, -e, hm, 3, 2 * e, mur, 2.3) +
    surFace(faceY(-e, e, 0, 2 * e, hm), (w, h) => porte(w / 2 - 4, h, 8, 10.5) + (g ? banniere(w / 2 - 11, 3, 4, 8, C.azur, C.or) + banniere(w / 2 + 7, 3, 4, 8, C.azur, C.or) : '')) +
    (g ? tourRonde(-6.5, e + 1, 0, 3, 19, mur, toitC) + tourRonde(6.5, e + 1, 0, 3, 19, mur, toitC) : '') +
    tour(e, e, ht) + (g ? feuillage(...P(24, 6), 5, 3.4, VERTS[2], a) + feuillage(...P(6, 25), 4, 3, VERTS[0], a) : '')
  );
}

// ── Camp militaire : campement, camp fortifié, forteresse ──

function camp(s: 1 | 2 | 3): string {
  semer(31 + s);
  const T = '#e6dcc0';
  const feu = (x: number, y: number): string => { const [X, Y] = P(x, y); return ellipse(X, Y, 5, 2.4, '#6c6660', 'stroke-width=".8"') + trait(`M${n(X - 4)} ${n(Y + 1)}L${n(X + 4)} ${n(Y - 1)}M${n(X - 4)} ${n(Y - 1)}L${n(X + 4)} ${n(Y + 1)}`, C.boisSombre, 1.8) + flamme(X, Y, 0.7); };
  const faisceau = (x: number, y: number): string => { const [X, Y] = P(x, y); return baton(`M${n(X - 5)} ${n(Y)}L${n(X + 3)} ${n(Y - 17)}M${n(X + 5)} ${n(Y)}L${n(X - 3)} ${n(Y - 17)}M${n(X)} ${n(Y + 1)}V${n(Y - 19)}`, C.boisClair, 1) + poly([[X, Y - 24], [X + 1.8, Y - 19], [X - 1.8, Y - 19]], C.acier, 'stroke-width=".6"') + cercle(X, Y - 5, 4, C.azur, 'stroke-width=".9"') + cercle(X, Y - 5, 1.2, C.or, SC); };
  if (s === 1)
    return cour(40, 19) + tente(-17, -12, 15, 15, 15, T, C.azur) + tente(5, -16, 14, 14, 14, T, null) + drapeau3d(-1, 1, 0, 34, C.azur, 1.3) + feu(-6, 15) + tente(6, 5, 14, 13, 14, T, C.azur) + faisceau(-19, 13);
  if (s === 2) {
    const mirador = (x: number, y: number): string => ombre(x + 4, y + 4, 9) + [[0, 0], [8, 0], [0, 8], [8, 8]].map(([a, b]) => poteau(x + a!, y + b!, 21)).join('') + boite(x - 1, y - 1, 19, 10, 10, 5, planches(C.bois), planches(C.boisClair)) + poteau(x, y + 8, 31, 1) + poteau(x + 8, y, 31, 1) + poteau(x + 8, y + 8, 31, 1) + pavillon(x - 1, y - 1, 30, 10, 10, 8, chaume());
    return cour(44, 21) + ombre(0, 0, 42, 18) + palissade(-20, -20, 20, -20, 12) + mirador(-18, -18) + palissade(-20, -20, -20, 20, 12) +
      tente(-3, -15, 14, 13, 14, T, C.azur) + corps(-15, -4, 14, 16, 9, 9, 'y', fustes(C.bois), chaume(), (w, h) => porte(w / 2 - 2.5, h, 5, 7), rien) + feu(6, 7) + drapeau3d(4, 3, 0, 40, C.azur, 1.4) + mirador(9, -18) +
      palissade(20, -20, 20, 20, 12) + palissade(-20, 20, -5, 20, 12) + palissade(6, 20, 20, 20, 12) + poteau(-5, 20, 19, 2.2) + poteau(6, 20, 19, 2.2) + boite(-7, 19, 17, 15, 2, 3, planches(C.boisSombre, true));
  }
  // Forteresse : murs épais et sombres, tours carrées, donjon massif.
  const mur = '#99918a', clair = '#aca397';
  const t = (x: number, y: number, h: number): string => tourCarree(x, y, 11, h, clair);
  return cour(47, 22, '#a99676') + ombre(0, 0, 46, 21) +
    boite(-21, -21, 0, 42, 5, 17, maconnerie(mur)) + boite(-21, -21, 0, 5, 42, 17, maconnerie(mur)) + t(-24, -24, 27) + t(13, -24, 25) + t(-24, 13, 25) +
    boite(-10, -10, 0, 19, 19, 37, maconnerie(clair)) + surFace(faceY(-10, 9, 0, 19, 37), (w) => meurtriere(3, 6) + meurtriere(w - 4.5, 6) + banniere(w / 2 - 3, 5, 6, 15, C.azur, C.or)) + surFace(faceX(9, -10, 0, 19, 37), (w) => meurtriere(4, 7) + meurtriere(w - 5, 7) + meurtriere(w / 2, 15)) +
    creneaux3d(-11, -11, 37, 21, 21, clair) + drapeau3d(-1, -1, 38, 18, C.azur, 1.6) +
    corps(8, 0, 9, 14, 14, 7, 'x', maconnerie(mur), tuiles('#5b5f73'), rien, rien) +
    boite(-21, 16, 0, 42, 5, 18, maconnerie(mur)) + creneaux3d(-21, 16, 18, 42, 5, clair) + boite(16, -21, 0, 5, 42, 18, maconnerie(mur)) + creneaux3d(16, -21, 18, 5, 42, clair) +
    boite(-8, 18, 0, 16, 6, 23, maconnerie(clair)) + surFace(faceY(-8, 24, 0, 16, 23), (w, h) => porte(w / 2 - 4, h, 8, 12) + trait(`M${n(w / 2 - 2)} ${n(h - 9)}V${n(h)}M${n(w / 2)} ${n(h - 11)}V${n(h)}M${n(w / 2 + 2)} ${n(h - 9)}V${n(h)}M${n(w / 2 - 4)} ${n(h - 4)}h8`, '#8b8884', 0.7) + meurtriere(2, 5) + meurtriere(w - 3.5, 5)) + creneaux3d(-9, 17, 23, 18, 8, clair) + t(13, 13, 26);
}

// ── Bûcheron ──

const VERT_TOIT = '#6f7d45';
const bucheron: Plan = (s) => {
  const a = semer(41 + s);
  const sapins = ([[-23, -8, 40], [-13, -24, 46], [11, -26, 42], [-25, -14, 48]] as [number, number, number][]).slice(0, par(s, 1, 2, 3, 3, 4)).sort((p, q) => p[0] + p[1] - q[0] - q[1]).map(([x, y, h], i) => sapin(...P(x, y), h + s * 1.5, SAPINS[i % 3]!, a)).join('');
  const [hx, hy] = P(par(s, 6, 9, -4, -9, -9), par(s, 12, 15, 18, 19, 19));
  // L'emblème : une grande hache plantée dans la souche, toujours au premier plan.
  const billot = souche(hx, hy, par(s, 8, 8, 8, 8, 8.4)) + hache(hx + 1, hy, par(s, 1.45, 1.45, 1.45, 1.4, 1.45));
  let o = terrainBati(s) + sapins;
  if (s === 1) return o + pile(...P(-13, 3), 2, 3.4, 11) + billot;
  if (s === 2)
    return o + ombre(-3, -5, 20) + poteau(-16, -14, 25) + poteau(8, -14, 25) + pile(...P(-13, -1), 2, 3.6, 12) + poteau(-16, 4, 17) + poteau(8, 4, 17) + pan({ o: P(-19, -17, 27), u: [27, 13.5], v: [-21.6, 21.8] }, chaume('#8b9150'), false, false) + billot;
  if (s === 3)
    return o + ombre(-2, -3, 26) + corps(-14, -15, 23, 18, 12, 13, 'x', fustes(C.bois), tuiles(VERT_TOIT, 3.6), (w, h) => porte(4, h, 5, 8.5) + fenetre(w - 7, 4), (w) => fenetre(w / 2 - 1.5, 4)) + cheminee(-9, -11, 17, 12) + pile(...P(14, 0), 3, 3.4, 9) + billot;
  // Halle à étage sur soubassement de pierre, puis hangar, tour et chariot.
  const g = s === 5;
  o += ombre(0, -2, 38, 16) + (g ? tourRonde(-20, -18, 0, 5, 42, C.pierreClair, VERT_TOIT, 15) : '') + boite(-18, -20, 0, 27, 20, 8, maconnerie(C.pierre)) + surFace(faceY(-18, 0, 0, 27, 8), (_w, h) => porte(3, h, 6, 7)) +
    corps(-18, -20, 27, 20, 13, 15, 'x', fustes(C.bois), tuiles(VERT_TOIT, 3.4), (w) => fenetre(4, 4, 3, 4.5) + fenetre(w / 2 - 1, 4, 3, 4.5) + fenetre(w - 7, 4, 3, 4.5), (w) => fenetre(w / 2 - 1.5, 3, 3, 5) + (g ? banniere(w / 2 - 2, -9, 4, 8, C.sinople, C.or) : ''), g ? C.or : C.boisSombre, 8) + cheminee(-13, -15, 26, 14);
  o += pile(...P(14, 0), 3, 3.2, 12);
  if (g) o += poteau(11, 7, 17) + poteau(25, 7, 17) + poteau(25, -11, 17) + toit(11, -11, 15, 14, 18, 8, 'y', tuiles(VERT_TOIT, 3.4), planches(C.bois), C.or);
  return o + billot + (g ? chariot(...P(10, 22), 0.95, pile(-9, -6, 2, 3, 12).replace(/<ellipse[^>]*url[^>]*\/>/, '')) : pile(...P(5, 22), 2, 2.8, 9));
};

// ── Ferme ──

const ROUGE = '#a5462f';
const ferme: Plan = (s) => {
  semer(51 + s);
  const grange = (x: number, y: number, dx: number, dy: number, h: number, ht: number): string =>
    ombre(x + dx / 2, y + dy / 2, dx) + corps(x, y, dx, dy, h, ht, 'y', planches(ROUGE), s >= 4 ? tuiles(C.tuile) : chaume(), (w, H1) => poly([[w / 2 - 4, H1 - 9], [w / 2 + 4, H1 - 9], [w / 2 + 4, H1], [w / 2 - 4, H1]], C.parchemin, 'stroke-width=".8"') + trait(`M${n(w / 2 - 4)} ${n(H1 - 9)}L${n(w / 2 + 4)} ${n(H1)}M${n(w / 2 + 4)} ${n(H1 - 9)}L${n(w / 2 - 4)} ${n(H1)}`, ROUGE, 1), rien, C.parchemin);
  const [fx, fy, fl, fp] = par<[number, number, number, number]>(s, [-15, 0, 20, 13], [-19, 3, 28, 15], [-22, 5, 28, 16], [-25, 5, 31, 17], [-26, 5, 33, 19]);
  const bles = champ(fx, fy, fl, fp) + cloture(fx - 1, fy + fp + 1, fx + fl + 1, fy + fp + 1) + (s >= 3 ? cloture(fx + fl + 1, fy, fx + fl + 1, fy + fp + 1) : '');
  const epi = embleme('ble', ...P(par(s, 13, 17, 14, 15, 14), par(s, 16, 15, 19, 21, 24)), par(s, 0.42, 0.45, 0.47, 0.5, 0.53));
  const sol = terrainBati(s);
  if (s === 1) return sol + batisse(1, -16, -22, 22, 18, { toit: ROUGE, axe: 'x' }) + bles + epi;
  if (s === 2) return sol + ombre(-4, -8, 22) + corps(-16, -17, 20, 16, 9, 12, 'x', crepi(C.blanc), chaume(), (w, h) => porte(4, h, 5, 7.5, ROUGE) + fenetre(w - 6, 3), (w) => fenetre(w / 2 - 1.5, 3)) + bles + meule(...P(15, -6), 0.9) + epi;
  if (s === 3)
    return sol + grange(1, -21, 17, 16, 13, 12) + ombre(-10, -7, 20) + corps(-20, -15, 18, 15, 10, 11, 'x', colombage(C.blanc), tuiles(C.tuile), (w, h) => porte(3, h, 5, 8) + fenetre(w - 6, 3), rien) + cheminee(-16, -12, 14, 11) + bles + meule(...P(16, 5), 0.85) + epi;
  const g = s === 5;
  return sol + grange(3, -25, g ? 21 : 19, g ? 19 : 17, g ? 17 : 14, g ? 15 : 13) + ombre(-10, -8, 26) + boite(-24, -18, 0, 22, 17, 9, maconnerie(C.pierreClair)) + surFace(faceY(-24, -1, 0, 22, 9), (w, h) => porte(w / 2 - 3, h, 6, 8) + fenetre(2.5, 3) + fenetre(w - 5.5, 3)) +
    corps(-24, -18, 22, 17, g ? 10 : 8, 12, 'x', colombage(C.blanc), tuiles(C.tuile), (w) => fenetre(2.5, 3) + fenetre(w / 2 - 1.3, 3) + fenetre(w - 5.5, 3), (w) => fenetre(w / 2 - 1.5, 3), g ? C.or : C.boisSombre, 9) + cheminee(-20, -14, 24, 12) + (g ? tourRonde(23, -1, 0, 4.6, 24, C.pierreClair, C.tuile, 12) : meule(...P(20, 0), 0.9)) + bles + (g ? chariot(...P(22, 13), 0.85, meule(0, -3, 1.05)) : '') + epi;
};

// ── Moulin ──

/** Ailes ; angle en degrés, centre écran, rayon. */
function ailes(x: number, y: number, r: number, angle: number, toileC: string): string {
  const w = r * 0.27;
  let v = '';
  for (let i = 4; i <= r; i += r / 7) v += `M0 ${n(-i)}H${n(w)}`;
  const aile = poly([[0.5, -r * 0.2], [w, -r * 0.2], [w, -r], [0.5, -r]], toileC, 'stroke-width=".8" fill-opacity=".94"') + trait(v + `M${n(w / 2)} ${n(-r * 0.2)}V${n(-r)}`, C.bois, 0.6) + baton(`M0 0V${n(-r)}`, C.bois, 1.2);
  return [0, 1, 2, 3].map((i) => groupe(aile, `translate(${n(x)} ${n(y)}) skewY(6) rotate(${n(i * 90 + angle)})`)).join('') + cercle(x, y, 2.6, C.or, 'stroke-width=".9"');
}
const sac = (x: number, y: number): string => ombreSol(x + 1, y, 5, 2, 0.5) + chemin(`M${n(x - 3.4)} ${n(y)}Q${n(x - 4.4)} ${n(y - 6)} ${n(x - 1.2)} ${n(y - 7.5)}L${n(x - 2)} ${n(y - 9.5)}H${n(x + 2)}L${n(x + 1.2)} ${n(y - 7.5)}Q${n(x + 4.4)} ${n(y - 6)} ${n(x + 3.4)} ${n(y)}Q${n(x)} ${n(y + 1.6)} ${n(x - 3.4)} ${n(y)}Z`, '#e3d2a4', 'stroke-width=".9"');
export function moulin(s: Stade, angle = 18): string {
  semer(61 + s);
  if (s <= 2) {
    // Moulin sur pivot : cage de planches juchée sur un trépied.
    const k = s === 1 ? 0.74 : 1;
    const [X, Y] = P(-1, 8, 31);
    const cage = baton(`M${n(P(-10, 6)[0])} ${n(P(-10, 6)[1])}L48 60M${n(P(12, 6)[0])} ${n(P(12, 6)[1])}L48 60M48 84V60M${n(P(6, -12)[0])} ${n(P(6, -12)[1])}L48 60`, C.bois, 2.2) +
      corps(-7, -7, 13, 14, 16, 9, 'y', planches(C.boisClair), chaume(), (_w, h) => fenetre(1.5, h - 5, 2.4, 3.4), (w) => fenetre(w / 2 - 1.2, 5), C.boisSombre, 16) + ailes(X, Y, 25, angle, C.blanc);
    return terrainBati(s) + ombre(0, 0, 21 * k) + groupe(cage, `translate(${n(48 * (1 - k))} ${n(82 * (1 - k))}) scale(${k})`) + sac(...P(14, 13)) + (s === 2 ? sac(...P(18, 8)) : '');
  }
  const g = s >= 4, h = par(s, 0, 0, 33, 39, 44), r1 = par(s, 0, 0, 10.5, 12, 13), r2 = par(s, 0, 0, 7.4, 8, 8.4), T1 = s === 5 ? '#c04a2c' : C.tuile;
  const [cx, cy] = P(-3, -3);
  const T = cy - h, px = cx - 3, py = cy + r1 * 0.62 - 0.5;
  return (
    terrainBati(s) + ombre(-3, -3, 22) +
    (s >= 4 ? ombre(16, -4, 18) + corps(6, -16, s === 5 ? 19 : 15, s === 5 ? 15 : 13, s === 5 ? 12 : 8, 9, 'x', s === 5 ? maconnerie(C.pierreClair) : planches(C.boisClair), tuiles(T1), (w, q) => porte(w - 8, q, 5, 7) + fenetre(9, 3), (w) => fenetre(w / 2 - 1.5, 3), s === 5 ? C.or : C.boisSombre) : '') +
    fut(-3, -3, 0, r1, h, g ? eclaire(C.pierreClair, 0.2) : '#e6d6ae', r2, g ? 0.75 : 0.18) + (g ? '' : fut(-3, -3, 0, r1 + 0.3, 8, C.pierre, r1 - 0.6)) + (s === 5 ? galerie(cx, cy - 15, r1 * 1.27 + 4) : '') +
    chemin(`M${n(px - 3.4)} ${n(py)}V${n(py - 8)}a3.4 3.4 0 0 1 6.8 0V${n(py)}Z`, vertical([0, '#2c1b16'], [1, C.boisSombre]), `stroke="${C.pierreSombre}" stroke-width="1.3"`) +
    groupe(fenetre(0, 0, 3, 4.4), `translate(${n(cx - 6)} ${n(T + 13)})`) + (g ? groupe(fenetre(0, 0, 3, 4.4), `translate(${n(cx + 3)} ${n(T + 17)})`) : '') +
    ellipse(cx, T + 1, r2 * 1.4, r2 * 0.66, fonce(T1, 0.5), 'stroke-width=".8"') + coiffe(cx, T, r2 * 1.27 + 2, s === 5 ? 15 : 13, T1) + (s === 5 ? cercle(cx, T - 15, 1.8, C.or, 'stroke-width=".7"') : '') +
    ailes(cx - 4, T + 1, par(s, 0, 0, 27, 30, 32), angle, s === 5 ? '#f7e3ae' : C.blanc) + (s === 5 ? tourRonde(23, 0, 0, 4.4, 20, C.pierreClair, T1, 11) : '') + sac(...P(12, 14)) + (s === 3 ? sac(...P(17, 9)) + meule(...P(-19, 8), 0.7) : sac(...P(17, 11))) + (s === 5 ? chariot(...P(8, 25), 0.75, sac(-4, -2) + sac(4, -2)) : '')
  );
}
/** Balcon de bois autour de la tour : seule la moitié avant est visible. */
const galerie = (x: number, y: number, r: number): string => {
  const q = r * 0.45;
  let p = '';
  for (let i = 0; i <= 8; i++) { const a = (Math.PI * i) / 8; p += `M${n(x - Math.cos(a) * r)} ${n(y + Math.sin(a) * q)}v-6`; }
  return ellipse(x, y + 5, r * 0.95, q, '#1a1020', `${SC} fill-opacity=".22"`) + chemin(`M${n(x - r)} ${n(y)}A${n(r)} ${n(q)} 0 0 0 ${n(x + r)} ${n(y)}l0 -2A${n(r)} ${n(q * 0.62)} 0 0 1 ${n(x - r)} ${n(y - 2)}Z`, C.boisClair, 'stroke-width=".9"') + trait(p, contour(C.bois), 1.7) + trait(p, C.boisClair, 0.8) + trait(`M${n(x - r)} ${n(y - 6)}A${n(r)} ${n(q)} 0 0 0 ${n(x + r)} ${n(y - 6)}`, contour(C.bois), 2) + trait(`M${n(x - r)} ${n(y - 6)}A${n(r)} ${n(q)} 0 0 0 ${n(x + r)} ${n(y - 6)}`, C.boisClair, 1);
};
/** Coiffe bombée de moulin. */
const coiffe = (x: number, y: number, r: number, h: number, c: string): string => {
  const d = `M${n(x - r)} ${n(y)}Q${n(x - r * 0.85)} ${n(y - h * 0.9)} ${n(x)} ${n(y - h)}Q${n(x + r * 0.85)} ${n(y - h * 0.9)} ${n(x + r)} ${n(y)}A${n(r)} ${n(r * 0.45)} 0 0 1 ${n(x - r)} ${n(y)}Z`;
  let q = '';
  for (let i = 1; i < 6; i++) q += `M${n(x - r)} ${n(y - h + (h * i) / 5)}A${n(r)} ${n(r * 0.45)} 0 0 0 ${n(x + r)} ${n(y - h + (h * i) / 5)}`;
  return chemin(d, c, 'stroke-width=".9"') + decoupe(d, trait(q, fonce(c, 0.4), 0.7));
};

// ── Port ──

const port: Plan = (s) => {
  semer(71 + s);
  const ponton = (x: number, y: number, l: number): string => poteau(x, y + l, 7) + poteau(x + 6, y + l, 7) + quai(x, y, 6, l, false);
  const sol = terrainBati(s, '#c9b07c') + bassin(par(s, 0.86, 0.92, 1, 1.05, 1.08));
  // Emblème : le grand voilier rouge et blanc, à quai.
  const voilier = bateau(...P(par(s, 13, 15, 13, 17, 19), par(s, 13, 13, 17, 15, 15)), par(s, 0.85, 1, 1.14, 1.24, 1.32), C.blanc, C.gueulesClair);
  if (s === 1) return sol + ponton(-10, -8, 24) + poteau(-14, -4, 12, 1.4) + tonneau(...P(-16, -10), 0.95) + caisse(-4, -14, 0, 6) + voilier;
  if (s === 2) return sol + ombre(-8, -8, 18) + corps(-18, -16, 16, 13, 9, 10, 'x', planches(C.boisClair), chaume('#7f98a8'), (w, h) => porte(w / 2 - 2.5, h, 5, 7.5), rien) + ponton(-6, -1, 19) + tonneau(...P(-14, 3), 0.8) + caisse(4, -8, 0, 5) + voilier;
  if (s === 3)
    return sol + quai(-22, -5, 42, 9, true) + ombre(-9, -10, 24) + corps(-21, -22, 23, 16, 12, 11, 'x', crepi(C.blanc), tuiles(C.ardoise), (w, h) => porte(w / 2 - 3, h, 6, 9) + fenetre(3, 4) + fenetre(w - 6, 4), (w) => fenetre(w / 2 - 1.5, 4)) + grue(10, -9, 26) + ponton(-15, 4, 17) + voilier + caisse(8, -3, 5, 5) + tonneau(...P(-17, 0, 5), 0.8);
  const g = s === 5;
  return sol + quai(-25, -6, 50, 10, true) + (g ? tourRonde(-20, -20, 0, 5, 40, C.pierreClair, C.ardoise, 13) + groupe(fenetre(0, 0, 3.4, 5), `translate(${n(P(-20, -20)[0] - 2)} ${n(P(-20, -20)[1] - 36)})`) : '') +
    boite(-15, -24, 0, 28, 17, 11, maconnerie(C.pierreClair)) + surFace(faceY(-15, -7, 0, 28, 11), (w, h) => porte(3, h, 6, 8.5) + porte(w / 2 - 3, h, 6, 8.5) + porte(w - 9, h, 6, 8.5)) +
    corps(-15, -24, 28, 17, g ? 10 : 6, 12, 'x', colombage(C.blanc), tuiles(C.ardoise), (w) => [3, 9, 15, 21].map((i) => fenetre((i * w) / 25, g ? 3 : 1.4)).join(''), (w) => fenetre(w / 2 - 1.5, g ? 3 : 1.4) + (g ? banniere(w / 2 - 2, -8, 4, 7, C.azur, C.or) : ''), g ? C.or : C.boisSombre, 11) +
    grue(18, -11, g ? 33 : 29) + (g ? bateau(...P(-15, 15), 0.95, C.blanc, C.azurClair) : '') + ponton(g ? -3 : -12, 4, 19) + voilier + caisse(9, -4, 5, 5) + (g ? caisse(9, -4, 10, 4) : '') + tonneau(...P(-20, -1, 5), 0.8) + tonneau(...P(-15, 0, 5), 0.8);
};

// ── Registre ──

/** Bâtiments à nombre de stades réduit (leurs règles ont autant de niveaux) ; 5 pour tous les autres. */
const STADES: Record<string, number> = { chateau: 3, camp: 3, 'forge-celeste': 1 };
const DESSINS: Record<string, Plan> = { chateau: (s) => chateau(Math.min(3, s) as 1 | 2 | 3), camp: (s) => camp(Math.min(3, s) as 1 | 2 | 3), bucheron, ferme, moulin: (s) => moulin(s), port, ...RECOLTE, ...ATELIERS, ...ROYAUME };
/** Ids dessinés ici ; remparts, portes et tours de rempart passent par les clés 'w.*'. */
export const IDS_BATIMENTS = Object.keys(DESSINS);

const cle = (id: string, s: number): string => (s === 1 ? `b.${id}` : `b.${id}@${s}`);
export const BATIMENTS: Famille = {};
for (const [id, f] of Object.entries(DESSINS))
  for (let s = 1; s <= (STADES[id] ?? 5); s++) BATIMENTS[cle(id, s)] = image(L, H, () => f(s as Stade));
// Animations : un quart de tour suffit au moulin (4 ailes), un cran de dents à la scie.
for (let s = 1; s <= 5; s++) {
  for (let i = 0; i < 4; i++) BATIMENTS[`${cle('moulin', s)}.${i}`] = image(L, H, () => moulin(s as Stade, 18 + i * 22.5));
  for (let i = 0; i < 3; i++) BATIMENTS[`${cle('scierie', s)}.${i}`] = image(L, H, () => scierie(s as Stade, (i * 360) / 14 / 3));
}
