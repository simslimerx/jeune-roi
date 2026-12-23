// Remparts 'w.<niveau>.<masque>', portes 'w.<niveau>.porte.<h|v>', tours 'w.<niveau>.tour'
// et soldats postés 'w.garde.<unit>'.
//
// Raccords : les bras sortent toujours du carré au même endroit et leurs motifs ont une
// période qui divise 64 ; le carré les coupe net, sans trait sur le bord de la tuile.
// La tour (64 × 80, ancrée en bas) se pose PAR-DESSUS 'w.<niveau>.<masque>'.
import { chaume, maconnerie, meurtriere, pavillon, planches, semer, tourRonde, tuiles, type Matiere } from './kit';
import { C } from './palette';
import { SC, baton, carre, chaine, chemin, contour, decoupe, eclaire, fonce, groupe, horizontal, image, n, ombreSol, poly, rect, trait, vertical, type Famille, type Pt } from './outils';
import { UNITES } from './unites';

const N = 1, E = 2, S = 4, O = 8;
const TERRE = '#a98556';
/** Ouverture sombre (fonction : un dégradé se déclare pendant le dessin). */
const noir = (): string => vertical([0, '#17101a'], [1, '#3a2a22']);

/** Rectangle rempli d'une matière du kit. */
const plaque = (x: number, y: number, w: number, h: number, m: Matiere, ombre = false): string => groupe(m(w, h, ombre), `translate(${n(x)} ${n(y)})`);

// ── Niveau 1 : palissade de pieux ──

const TEINTES = [C.bois, eclaire(C.bois, 0.13), fonce(C.bois, 0.14), '#936a45'];
/** Pieu taillé en pointe ; (x, y) = pointe ; k choisit la teinte (période 4). */
function pieu(x: number, y: number, l: number, h: number, k: number): string {
  const c = TEINTES[((k % 4) + 4) % 4]!;
  const g = x - l / 2, d = x + l / 2;
  return poly([[x, y], [d, y + 5], [d, y + h], [g, y + h], [g, y + 5]], horizontal([0, eclaire(c, 0.35)], [0.4, c], [1, fonce(c, 0.5)]), `stroke="${contour(c)}" stroke-width=".9" stroke-linejoin="round"`) +
    poly([[x, y + 0.8], [d - 0.8, y + 5.2], [x, y + 6.6], [g + 0.8, y + 5.2]], '#d9b078', SC) + trait(`M${n(g + l * 0.35)} ${n(y + 9)}v${n(h * 0.4)}M${n(g + l * 0.65)} ${n(y + 12)}v${n(h * 0.3)}`, fonce(c, 0.4), 0.6);
}
const POINTE = 18, HAUT = 27;
const rangee = (xs: number[]): string => xs.map((x, i) => pieu(x, POINTE, 8, HAUT, i + (x < 32 ? 0 : 1))).join('');
const colonne = (de: number, a: number): string => {
  let s = '';
  for (let y = de; y <= a; y += 8) s += pieu(32, y, 13, HAUT, (y - 2) / 8);
  return s;
};
const lisse = (x1: number, x2: number): string => trait(`M${x1} 35H${x2}`, '#3a2416', 4) + trait(`M${x1} 34.6H${x2}`, C.boisClair, 2) + trait(`M${x1} 34H${x2}`, '#e6c690', 0.6);

function palissade(m: number): string {
  const o = m & O, e = m & E;
  return (
    (o || e ? rect(o ? -4 : 30, 41, (e ? 68 : 34) - (o ? -4 : 30), 9, vertical([0, '#1c1420', 0.45], [1, '#1c1420', 0]), SC) : '') +
    (m & N ? colonne(-30, 10) : '') + (o ? rangee([-4, 4, 12, 20]) : '') + (e ? rangee([44, 52, 60, 68]) : '') +
    (o || e ? lisse(o ? -4 : 32, e ? 68 : 32) : '') + pieu(32, POINTE - 3, 14, HAUT + 4, 1) + (m & S ? colonne(26, 66) : ''));
}

// ── Niveaux 2 et 3 : maçonnerie ──

interface Pierre { demi: number; face: number; dessus: string; mur: string; merlon: string; bandeau: string | null }
const PIERRES: Readonly<Record<number, Pierre>> = {
  2: { demi: 7, face: 14, dessus: '#a9a294', mur: '#948d82', merlon: '#c6bfae', bandeau: null },
  3: { demi: 9, face: 17, dessus: '#c9bb98', mur: '#b3a78f', merlon: '#e6dabb', bandeau: C.tuile },
};
const CY = 27;

/** Contour du chemin de ronde vu d'en haut : un carré central et ses bras. */
function dalle(m: number, d: number): Pt[] {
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
  semer(5);
  const { demi: d, face: f } = s;
  const bas = CY + d;
  const xg = m & O ? -4 : 32 - d, xd = m & E ? 68 : 32 + d;
  const merlon = (x: number, y: number, l = 7, h = 7): string => rect(x - l / 2, y - 5, l, h, s.merlon, 'stroke-width=".9"') + rect(x - l / 2 + 0.6, y - 4.6, l - 1.2, 1.4, '#fff7de', `${SC} fill-opacity=".7"`);
  let r = rect(xg, bas + f - 1, xd - xg + (m & E ? 0 : 5), 7, vertical([0, '#1c1420', 0.5], [1, '#1c1420', 0]), SC) + (m & S ? rect(32 + d, bas, 5, 70, horizontal([0, '#1c1420', 0.4], [1, '#1c1420', 0]), SC) : '') +
    plaque(xg, bas - 1, xd - xg, f + 1, maconnerie(s.mur, 3.6)) + rect(xg, bas - 1, xd - xg, f + 1, vertical([0, '#1a1020', 0.35], [0.3, '#1a1020', 0], [1, '#1a1020', 0.3]), SC) +
    (s.bandeau ? plaque(xg, bas + 4.5, xd - xg, 4, tuiles(s.bandeau, 4)) + trait(`M${n(xg)} ${bas + 4.5}H${n(xd)}M${n(xg)} ${bas + 8.6}H${n(xd)}`, '#5a2a1c', 0.8) : '') +
    trait(`M${n(xg)} ${bas + f}H${n(xd)}${m & O ? '' : `M${n(xg)} ${bas}v${f}`}${m & E ? '' : `M${n(xd)} ${bas}v${f}`}`, '#3b3230', 1);
  const pl = chaine(dalle(m, d));
  let joints = '';
  for (let k = -4; k <= 68; k += 8) joints += `M${k} ${CY - d}V${CY + d}M${32 - d} ${k}H${32 + d}`;
  r += chemin(pl, s.dessus, 'stroke-width="1"').replace(/fill="url[^"]*"/, `fill="${s.dessus}"`) + decoupe(pl, trait(joints, fonce(s.dessus, 0.35), 0.6) + rect(32 - d, -5, 3, 80, '#1a1020', `${SC} fill-opacity=".14"`));
  // Merlons de part et d'autre du chemin de ronde, là où le mur a un bord libre.
  const pasX = [...(m & O ? [6, 18] : []), ...(m & E ? [46, 58] : [])];
  for (const x of pasX) r += merlon(x, CY - d);
  if (!(m & N)) r += merlon(32, CY - d);
  for (const y of [...(m & N ? [3, 15] : []), ...(m & S ? [43, 56] : [])]) r += merlon(32 - d, y, 5, 8) + merlon(32 + d, y, 5, 8);
  if (!(m & O)) r += merlon(32 - d, CY, 5, 8);
  if (!(m & E)) r += merlon(32 + d, CY, 5, 8);
  for (const x of pasX) r += merlon(x, bas + 1);
  if (!(m & S)) r += merlon(32, bas + 1);
  return r;
}
const segment = (niveau: number, m: number): string => (niveau === 1 ? palissade(m) : muraille(m, PIERRES[niveau]!));

/** Rang de créneaux vu de face. */
const crete = (x: number, y: number, l: number, nb: number, c: string): string => {
  const p = l / (nb * 2 - 1);
  let s = '';
  for (let i = 0; i < nb; i++) s += rect(x + i * 2 * p, y, p, 5.5, c, 'stroke-width=".9"');
  return s + rect(x, y + 4.5, l, 3.5, c, 'stroke-width=".9"');
};
const chaussee = (d: string): string => chemin(d, TERRE, `${SC}`) + trait('M27 50L25 62M37 50L39 62', fonce(TERRE, 0.3), 1);

function porteV(niveau: number): string {
  semer(9);
  const sol = chaussee('M21 45H43L46 64H18Z');
  if (niveau === 1)
    return segment(1, E | O) + rect(21, 22, 22, 30, noir(), SC) + sol + [[21, 1], [43, -1]].map(([x, k]) => groupe(plaque(0, 0, 7, 25, planches(C.boisClair)) + rect(0, 0, 7, 25, 'none', 'stroke="#3b2618" stroke-width=".9"'), `matrix(${k} .5 0 1 ${x} 27)`)).join('') +
      baton('M18 12V53', C.bois, 4) + baton('M46 12V53', C.bois, 4) + plaque(12, 13, 40, 9, planches(C.bois, true)) + rect(12, 13, 40, 9, 'none', 'stroke="#3b2618" stroke-width="1"') + groupe(chaume()(46, 8, false), 'translate(9 6)') + rect(9, 6, 46, 8, 'none', 'stroke="#5a431c" stroke-width=".9"');
  const p = PIERRES[niveau]!;
  return segment(niveau, E | O) + plaque(12, 15, 40, 38, maconnerie(p.merlon, 3.6)) + rect(12, 15, 40, 38, horizontal([0, '#fff7de', 0.25], [0.4, '#fff7de', 0], [1, '#1a1020', 0.4]), SC) + rect(12, 15, 40, 38, 'none', 'stroke="#3b3230" stroke-width="1"') +
    chemin('M20 53V35a12 12 0 0 1 24 0V53Z', eclaire(p.mur, 0.1), 'stroke-width=".9"') + chemin('M22.5 53V35a9.5 9.5 0 0 1 19 0V53Z', noir(), SC) + sol.replace('M21 45H43', 'M22.5 47H41.5') + trait('M27 28V38M32 26V41M37 28V38M23 33H41', '#a4a09a', 1.2) + groupe(meurtriere(0, 0) + meurtriere(24, 0), 'translate(19.4 24) scale(1.05)') +
    (niveau === 3 ? plaque(12, 20, 40, 3.4, tuiles(C.tuile, 4)) : '') + crete(9, 9, 46, 6, p.merlon);
}

function porteH(niveau: number): string {
  semer(10);
  const sol = chemin('M0 34H64V51H0Z', horizontal([0, TERRE, 0], [0.15, TERRE], [0.85, TERRE], [1, TERRE, 0]), SC);
  const c = niveau === 1 ? C.bois : PIERRES[niveau]!.merlon;
  return segment(niveau, N | S) + sol + rect(20, 26, 24, 25, noir(), SC) + [15, 42].map((x) => plaque(x, 14, 7, 40, niveau === 1 ? planches(c) : maconnerie(c, 3.6), x > 30) + rect(x, 14, 7, 40, 'none', 'stroke="#3b2618" stroke-width="1"')).join('') +
    (niveau === 1
      ? groupe(chaume()(44, 21, false), 'translate(10 8)') + rect(10, 8, 44, 21, vertical([0, '#fff3cf', 0.3], [1, '#1a1020', 0.35]), SC) + rect(10, 8, 44, 21, 'none', 'stroke="#5a431c" stroke-width="1"')
      : plaque(11, 13, 42, 18, maconnerie(c, 3.6)) + rect(11, 13, 42, 18, 'none', 'stroke="#3b3230" stroke-width="1"') + (niveau === 3 ? plaque(11, 23, 42, 4, tuiles(C.tuile, 4)) : '') + crete(8, 8, 48, 6, c));
}

/** Tours : dessinées avec le kit, recentrées dans 64 × 80. */
function tourRempart(niveau: number): string {
  semer(12);
  const cadre = (s: string): string => ombreSol(33, 72, 24, 7, 0.55) + groupe(s, 'translate(-16 -9)');
  if (niveau === 1) {
    const px = (x: number): string => baton(`M${x} 50L${x + (x < 48 ? -3 : 3)} 82`, C.bois, 2.6);
    return cadre(px(38) + px(58) + trait('M37 78L60 58M59 78L36 58', contour(C.bois), 2.8) + trait('M37 78L60 58M59 78L36 58', C.boisClair, 1.2) + px(34) + px(62) + rect(35, 32, 26, 17, noir(), SC) + baton('M35 28V50M61 28V50', C.bois, 1.8) + plaque(31, 45, 34, 12, planches(C.boisClair)) + rect(31, 45, 34, 12, 'none', 'stroke="#3b2618" stroke-width="1"') + groupe(pavillon(-14, -14, 0, 28, 28, 24, chaume()), 'translate(0 -48)'));
  }
  const p = PIERRES[niveau]!;
  return cadre(tourRonde(0, 0, 0, niveau === 2 ? 14 : 14.5, niveau === 2 ? 40 : 40, p.merlon, niveau === 2 ? null : C.tuile, 24) + groupe(meurtriere(0, 0) + meurtriere(9, 3), 'translate(39 56) scale(1.5)') + (niveau === 3 ? trait('M29.6 66A18.4 9 0 0 0 66.4 66', C.tuileSombre, 4.4) + trait('M29.6 65.6A18.4 9 0 0 0 66.4 65.6', C.tuile, 2.8) : ''));
}

export const REMPARTS: Famille = {};
for (const niveau of [1, 2, 3]) {
  for (let m = 0; m < 16; m++) REMPARTS[`w.${niveau}.${m}`] = carre(() => segment(niveau, m));
  REMPARTS[`w.${niveau}.porte.h`] = carre(() => porteH(niveau));
  REMPARTS[`w.${niveau}.porte.v`] = carre(() => porteV(niveau));
  REMPARTS[`w.${niveau}.tour`] = image(64, 80, () => tourRempart(niveau));
}
/** Le soldat posté reprend l'unité du joueur en réduction, debout sur le chemin de ronde. */
for (const unit of ['lancier', 'archer', 'epeiste'])
  REMPARTS[`w.garde.${unit}`] = carre(() => groupe(UNITES[`u.${unit}.0.2`]!.dessin(), 'translate(15 -2) scale(.52)'));
