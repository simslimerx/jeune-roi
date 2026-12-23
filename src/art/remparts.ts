// Remparts 'w.<niveau>.<masque>', portes 'w.<niveau>.porte.<h|v>', tours 'w.<niveau>.tour'
// et soldats postés 'w.garde.<unit>'.
//
// Raccords : les bras sortent toujours du carré au même endroit et leurs motifs ont une
// période qui divise 64 ; le carré les coupe net, sans trait sur le bord de la tuile.
// La tour se pose PAR-DESSUS 'w.<niveau>.<masque>' ; la porte contient déjà ses deux bras.
// 'porte.h' : la route passe d'ouest en est (mur nord-sud) ; 'porte.v' : du nord au sud.
import { creneaux, drapeau, tour } from './batiments';
import { C } from './palette';
import { SC, baton, chemin, document64, ellipse, encre, groupe, poly, rect, trait, type Famille, type Pt } from './outils';
import { UNITES } from './unites';

const N = 1, E = 2, S = 4, O = 8;
const TERRE = '#a87c4a';

// ── Niveau 1 : palissade de pieux ──

/** Pieu taillé en pointe ; (x, y) = pointe. */
const pieu = (x: number, y: number, l: number, h: number): string =>
  poly([[x, y], [x + l / 2, y + 5], [x + l / 2, y + h], [x - l / 2, y + h], [x - l / 2, y + 5]], C.bois) +
  poly([[x, y + 1], [x + l / 2 - 1, y + 5.5], [x, y + 7], [x - l / 2 + 1, y + 5.5]], C.boisClair, SC) +
  trait(`M${x - l / 2 + 2.4} ${y + 9}V${y + h - 2}`, '#c58a50', 1.6);

const POINTE = 18, HAUT = 27;

/** Pieux d'un pan est-ouest. */
const rangee = (xs: number[]): string => xs.map((x) => pieu(x, POINTE, 8, HAUT)).join('');
/** Pieux d'un pan nord-sud : chacun recouvre le précédent. */
const colonne = (de: number, a: number): string => {
  let s = '';
  for (let y = de; y <= a; y += 8) s += pieu(32, y, 13, HAUT);
  return s;
};
const lisse = (x1: number, x2: number): string => trait(`M${x1} 35H${x2}`, '#2a1a10', 5.6) + trait(`M${x1} 35H${x2}`, C.boisSombre, 2.6);

function palissade(m: number): string {
  const o = m & O, e = m & E;
  return encre(
    (m & N ? colonne(-30, 10) : '') +
    (o ? rangee([-4, 4, 12, 20]) : '') + (e ? rangee([44, 52, 60, 68]) : '') +
    (o || e ? lisse(o ? -4 : 32, e ? 68 : 32) : '') +
    pieu(32, POINTE - 3, 15, HAUT + 4) +
    (m & S ? colonne(26, 66) : ''), 2);
}

// ── Niveaux 2 et 3 : maçonnerie ──

interface Pierre { demi: number; face: number; dessus: string; mur: string; merlon: string; bandeau: string | null }
const PIERRES: Readonly<Record<number, Pierre>> = {
  2: { demi: 7, face: 13, dessus: '#b9b3a6', mur: '#8f8a84', merlon: C.pierreClair, bandeau: null },
  3: { demi: 9, face: 16, dessus: '#d8cba8', mur: '#a39a8c', merlon: '#f3ead2', bandeau: C.tuile },
};
const CY = 27;

/** Contour du chemin de ronde vu d'en haut : un carré central et ses bras. */
function plan(m: number, d: number): Pt[] {
  const p: Pt[] = [];
  const g = 32 - d, r = 32 + d, h = CY - d, b = CY + d;
  if (m & N) p.push([g, h], [g, -5], [r, -5], [r, h]); else p.push([g, h], [r, h]);
  if (m & E) p.push([69, h], [69, b]);
  p.push([r, b]);
  if (m & S) p.push([r, 69], [g, 69]);
  p.push([g, b]);
  if (m & O) p.push([-5, b], [-5, h]);
  return p;
}

function muraille(m: number, s: Pierre): string {
  const { demi: d, face: f } = s;
  const bas = CY + d;
  const xg = m & O ? -5 : 32 - d, xd = m & E ? 69 : 32 + d;
  const merlon = (x: number, y: number): string => rect(x - 3.5, y - 5, 7, 7, s.merlon, 'stroke-width="1.8"');
  const montant = (x: number, y: number): string => rect(x - 2.5, y - 4, 5, 8, s.merlon, 'stroke-width="1.8"');
  let r = rect(xg, bas - 2, xd - xg, f + 2, s.mur);
  if (s.bandeau) r += rect(xg, bas + 5, xd - xg, 4.5, s.bandeau, 'stroke-width="1.6"');
  // Joints de pierre, période 16.
  for (let x = -4; x <= 68; x += 16) if (x > xg + 2 && x < xd - 2) r += trait(`M${x} ${bas + f - 5}v3M${x + 7} ${bas + 2}v2`, '#00000055', 1.8);
  r += poly(plan(m, d), s.dessus);
  // Merlons de part et d'autre du chemin de ronde, là où le mur a un bord libre.
  const pasX = [...(m & O ? [6, 18] : []), ...(m & E ? [46, 58] : [])];
  for (const x of pasX) r += merlon(x, CY - d);
  if (!(m & N)) r += merlon(32, CY - d);
  for (const y of [...(m & N ? [3, 15] : []), ...(m & S ? [43, 56] : [])]) r += montant(32 - d, y) + montant(32 + d, y);
  if (!(m & O)) r += montant(32 - d, CY);
  if (!(m & E)) r += montant(32 + d, CY);
  for (const x of pasX) r += merlon(x, bas + 1);
  if (!(m & S)) r += merlon(32, bas + 1);
  return encre(r, 2);
}

const segment = (niveau: number, m: number): string => (niveau === 1 ? palissade(m) : muraille(m, PIERRES[niveau]!));

// ── Portes ──

function porteV(niveau: number): string {
  const bois = niveau === 1;
  const mur = bois ? C.bois : PIERRES[niveau]!.merlon;
  const passage = rect(21, 22, 22, 30, '#24170f') + poly([[21, 44], [43, 44], [45, 60], [19, 60]], TERRE);
  // Vantaux ouverts.
  const vantaux = poly([[21, 27], [27, 31], [27, 55], [21, 51]], C.boisClair) + poly([[43, 27], [37, 31], [37, 55], [43, 51]], C.boisClair);
  if (bois)
    return segment(1, E | O) + encre(passage + vantaux + baton('M18 13V52', C.bois, 5) + baton('M46 13V52', C.bois, 5) + rect(12, 15, 40, 9, C.boisClair) + trait('M16 19.5H48', C.bois, 1.8), 2);
  return segment(niveau, E | O) + encre(
    rect(12, 14, 40, 38, mur) + chemin('M21 52V34a11 11 0 0 1 22 0V52Z', '#24170f') + poly([[21, 44], [43, 44], [45, 60], [19, 60]], TERRE) +
    trait('M27 26V36M32 24V38M37 26V36M22 32H42', '#8d8a88', 2) + creneaux(9, 12, 46, 8, 5, mur) + (niveau === 3 ? rect(12, 20, 40, 3.5, C.tuile, 'stroke-width="1.4"') : ''), 2);
}

function porteH(niveau: number): string {
  const mur = niveau === 1 ? C.boisClair : PIERRES[niveau]!.merlon;
  // Le mur s'interrompt pour la route ; un corps de garde enjambe le passage.
  const nord = segment(niveau, N | S);
  return nord + encre(
    poly([[6, 33], [58, 33], [58, 50], [6, 50]], TERRE) + rect(20, 24, 24, 26, '#24170f') +
    baton('M18 16V54', niveau === 1 ? C.bois : C.pierreSombre, 5) + baton('M46 16V54', niveau === 1 ? C.bois : C.pierreSombre, 5) +
    (niveau === 1
      ? poly([[12, 28], [16, 9], [48, 9], [52, 28]], mur) + trait('M22 10L20 27M32 10V27M42 10L44 27', C.bois, 1.8)
      : rect(12, 12, 40, 18, mur) + creneaux(9, 10, 46, 8, 5, mur) + (niveau === 3 ? rect(12, 22, 40, 4, C.tuile, 'stroke-width="1.4"') : '')), 2);
}

// ── Tours ──

function tourRempart(niveau: number): string {
  if (niveau === 1)
    // Tour de guet en bois au toit de chaume.
    return encre(
      baton('M18 30L15 58M46 30L49 58', C.bois, 4) + trait('M17 56L46 38M47 56L18 38', '#2a1a10', 5) + trait('M17 56L46 38M47 56L18 38', C.bois, 2) +
      rect(20, 14, 24, 14, '#24170f') + baton('M19 12V32M45 12V32', C.bois, 3) + rect(12, 27, 40, 12, C.boisClair) + trait('M20 28V38M28 28V38M36 28V38M44 28V38', C.bois, 1.8) +
      poly([[32, 1], [54, 17], [10, 17]], C.chaume) + trait('M31 5L18 15', C.orClair, 2.2), 2.2);
  const p = PIERRES[niveau]!;
  if (niveau === 2)
    return encre(
      chemin('M15 20V52Q32 63 49 52V20Z', p.merlon) + chemin('M38 20V56.5Q45 55 48 51.5V20Z', '#00000030', SC) + rect(29, 32, 6, 10, '#2b2326', 'stroke-width="1.4"') +
      ellipse(32, 19, 19, 7, p.dessus) + creneaux(12, 18, 40, 9, 5, p.merlon) + trait('M20 46h6M38 50h6M20 34h4', '#00000055', 1.8));
  return encre(drapeau(32, 10, 7, C.or, 0.8) + tour(32, 52, 17, 26, 18, p.merlon, C.tuile) + rect(15, 43, 34, 5, C.tuile, 'stroke-width="1.6"') + creneaux(12, 31, 40, 7, 5, p.merlon) + rect(29, 49, 6, 8, '#2b2326', 'stroke-width="1.4"'));
}

export const REMPARTS: Famille = {};
for (const niveau of [1, 2, 3]) {
  for (let m = 0; m < 16; m++) REMPARTS[`w.${niveau}.${m}`] = () => document64(segment(niveau, m));
  REMPARTS[`w.${niveau}.porte.h`] = () => document64(porteH(niveau));
  REMPARTS[`w.${niveau}.porte.v`] = () => document64(porteV(niveau));
  REMPARTS[`w.${niveau}.tour`] = () => document64(tourRempart(niveau));
}
/** Le soldat posté reprend l'unité du joueur en réduction, debout sur le chemin de ronde. */
for (const unit of ['lancier', 'archer'])
  REMPARTS[`w.garde.${unit}`] = () => document64(groupe(UNITES[`u.${unit}.0.2`]!().replace(/<\/?svg[^>]*>/g, ''), 'translate(16.5 0) scale(.5)'));
