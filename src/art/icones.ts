// Icônes d'interface 'i.<nom>' : un seul objet, plein cadre, liseré clair pour ressortir
// aussi bien sur parchemin que sur fond sombre. Les dessins servent aussi d'emblèmes
// posés devant les bâtiments (voir `embleme`).
import type { ResCategory, ResKey } from '../contracts';
import { bouclierRond, cristal, flamme, maconnerie, rondin, semer, surFace, tourRonde, corps, crepi, chaume, tuiles, fenetre, rien, porte } from './kit';
import { VERTS, epis, feuillage, sapin } from './motifs';
import { C, ENCRE } from './palette';
import { cube, etincelle, taille, tas } from './pierres';
import { SC, baton, carre, cercle, chemin, contour, decoupe, doux, eclaire, ellipse, encre, fonce, groupe, hasard, horizontal, lisere, n, ombreSol, poly, rect, trait, vertical, type Famille, type Pt } from './outils';

const ECU = 'M10 7H54V31Q52 49 32 60Q12 49 10 31Z';

// ── Objets repris par plusieurs icônes ──

export const piece = (x: number, y: number, r: number): string =>
  cercle(x, y, r, C.or) + cercle(x, y, r * 0.76, C.orClair, `stroke="${C.orSombre}" stroke-width="1.3"`) + poly([[x - r * 0.42, y + r * 0.32], [x - r * 0.48, y - r * 0.28], [x - r * 0.18, y - r * 0.02], [x, y - r * 0.44], [x + r * 0.18, y - r * 0.02], [x + r * 0.48, y - r * 0.28], [x + r * 0.42, y + r * 0.32]], C.orSombre, SC) + trait(`M${n(x - r * 0.74)} ${n(y - r * 0.42)}A${n(r * 0.86)} ${n(r * 0.86)} 0 0 1 ${n(x - r * 0.1)} ${n(y - r * 0.86)}`, '#fffbe6', 2);
export const couronne = (): string => {
  const d = 'M9 48L4 18L19 30L32 8L45 30L60 18L55 48Z';
  return chemin(d, C.or) + decoupe(d, poly([[32, 8], [45, 30], [60, 18], [55, 48], [38, 48]], '#5a3208', `${SC} fill-opacity=".22"`) + trait('M9 22L13 46M31 13L25 32L21 32', '#fff6cf', 2, 'stroke-opacity=".8"')) + rect(9, 45, 46, 11, C.orSombre) + trait('M11 47.5H52', C.orClair, 1.6) +
    cercle(5, 16, 3.8, C.orClair) + cercle(32, 7, 4.2, C.orClair) + cercle(59, 16, 3.8, C.orClair) + poly([[32, 25], [38, 34], [32, 43], [26, 34]], '#c0303a') + poly([[32, 25], [32, 34], [26, 34]], '#ff9a94', SC) + [19, 32, 45].map((x, i) => cercle(x, 51, 2.6, i === 1 ? '#3aa06a' : '#4f86d8', 'stroke-width=".8"')).join('');
};
/** Épée pointe en haut, garde vers (0, 6) ; longueur 60. */
export const epee = (lame: string = C.acier, garde: string = C.or, moire = false): string =>
  poly([[-4, 6], [-4, -28], [0, -36], [4, -28], [4, 6]], lame, `stroke="${contour(fonce(lame, 0.2))}"`) + poly([[0, -36], [4, -28], [4, 6], [0, 6]], fonce(lame, 0.35), `${SC} fill-opacity=".7"`) + (moire ? trait('M-3 -24q3 3 6 0M-3 -18q3 3 6 0M-3 -12q3 3 6 0M-3 -6q3 3 6 0M-3 0q3 3 6 0', '#e9eef4', 0.9) : trait('M-2.2 -26V3', '#ffffff', 1.1)) + rect(-10, 6, 20, 5, garde, 'rx="2"') + rect(-2.6, 11, 5.2, 10, '#6e3a26') + trait('M-2.4 14L2.4 12.5M-2.4 18L2.4 16.5', C.orClair, 0.9) + cercle(0, 23, 3.8, garde);

const lingot = (x: number, y: number, base: string, clair: string, marque: string): string =>
  poly([[x + 4, y], [x + 24, y], [x + 28, y + 14], [x, y + 14]], base) + poly([[x + 4, y], [x + 10, y - 7], [x + 28, y - 7], [x + 24, y]], clair) + poly([[x + 24, y], [x + 28, y - 7], [x + 32, y + 6], [x + 28, y + 14]], fonce(base, 0.4)) + trait(`M${x + 5} ${y + 2.4}L${x + 2.6} ${y + 11}M${x + 11} ${y - 5}H${x + 25}`, '#ffffff', 1.3, 'stroke-opacity=".8"') + (marque || trait(`M${x + 10} ${y + 6}h9`, fonce(base, 0.4), 1.6));
const lingots = (base: string, clair: string, marque = ''): string => [[16, 17], [1, 42], [31, 42]].map(([x, y]) => lingot(x!, y!, base, clair, marque && groupe(marque, `translate(${x! + 14} ${y! + 7})`))).join('');
const marteau = (tete: string): string => baton('M0 -12V27', C.boisClair, 3.6) + rect(-14, -25, 28, 14, tete, 'rx="1.5"') + rect(5, -25, 9, 14, '#1a1020', `${SC} fill-opacity=".22"`) + trait('M-11 -22.5H8', '#ffffff', 1.3, 'stroke-opacity=".7"');
/** Tête de cheval tournée vers l'est. */
export const teteCheval = (robe: string, crin: string, bride: string, chanfrein = ''): string =>
  chemin('M12 60Q12 35 22 22L23 7L32 15Q42 18 48 29L59 41Q59 50 50 50L38 45Q36 51 41 60Z', robe) + chemin('M24 40Q34 38 40 46Q36 51 41 60H28Q22 50 24 40Z', fonce(robe, 0.35), `${SC} fill-opacity=".5"`) + trait('M30 18Q40 21 46 31', eclaire(robe, 0.45), 2, 'stroke-opacity=".8"') +
  (chanfrein ? chemin('M31 14Q42 18 48 29L56 38L49 42Q40 35 33 27Z', chanfrein) + trait('M35 18Q43 22 50 34', '#ffffff', 1.3) : '') +
  chemin('M24 7Q10 17 8 36Q6 49 7 60H17Q14 42 25 24Z', crin) + trait('M19 18Q11 28 11 44M22 24Q15 34 14.5 50', eclaire(crin, 0.35), 1.1) + cercle(37, 27, 2.6, '#1d120c', SC) + cercle(36.2, 26.2, 0.9, '#ffffff', SC) + trait('M47 48L48 32L30 42', contour(bride), 4.6) + trait('M47 48L48 32L30 42', bride, 2.8) + cercle(53.5, 43, 1.4, '#1d120c', SC);
const parchemin = (): string => chemin('M14 8H50V50H14Z', C.parchemin) + ellipse(32, 8, 20, 4.5, C.parcheminSombre) + ellipse(32, 52, 20, 5.5, C.parcheminSombre) + ellipse(50, 8, 2.6, 4, C.terre, 'stroke-width="1"');
const fleche = (d: string, c: string): string => trait(d, contour(c), 10.5) + trait(d, c, 7.4) + trait(d, eclaire(c, 0.45), 2.2, 'transform="translate(-1 -1.2)"');
export const ecu = (champ: string, clair: string, bord: string, meuble: string): string =>
  chemin(ECU, champ) + decoupe(ECU, rect(10, 7, 22, 54, clair, SC) + ellipse(24, 14, 22, 14, doux('#ffffff', 0.4))) + chemin(ECU, 'none', `stroke="${contour(bord)}" stroke-width="4.6"`) + chemin(ECU, 'none', `stroke="${bord}" stroke-width="2.6"`) + meuble;
const ECORCE = '#6d4a2d';

// ── Ressources ──

const RESSOURCES: Record<ResKey, () => string> = {
  bois: () => { semer(1); return rondin(17, 50, 9.5, 26) + rondin(35, 55, 7.5, 18) + rondin(23, 29, 9.5, 28); },
  pierre: () => {
    const p: Pt[] = [[6, 44], [10, 24], [26, 9], [46, 13], [59, 34], [54, 52], [31, 59], [12, 55]];
    return poly(p, C.pierre) + poly([[10, 24], [26, 9], [46, 13], [31, 29]], '#ece5d4', SC) + poly([[46, 13], [59, 34], [54, 52], [36, 57], [31, 29]], C.pierreSombre, `${SC} fill-opacity=".85"`) + poly([[10, 24], [31, 29], [36, 57], [12, 55], [6, 44]], vertical([0, C.pierreClair], [1, C.pierre]), SC) + trait('M16 38l6 3l-2 6M42 26l4 7l-3 6M25 17l6 2', C.pierreSombre, 1.3) + trait('M12 25L26 11L44 14.5', '#ffffff', 1.4, 'stroke-opacity=".7"') + poly(p, 'none');
  },
  argile: () => {
    const d = 'M19 11H45V18Q59 27 55 43Q52 56 42 60H22Q12 56 9 43Q5 27 19 18Z';
    return chemin(d, '#c87446') + decoupe(d, rect(0, 28, 64, 11, '#8f4727', `${SC} fill-opacity=".85"`) + trait('M4 34L12 30L20 38L28 30L36 38L44 30L52 38L60 30', '#f3d2a4', 2.4) + trait('M6 45Q32 53 58 45M8 24Q32 30 56 24', '#8f4727', 1.6) + ellipse(20, 26, 7, 16, doux('#ffe2c0', 0.8))) + rect(15, 6, 34, 8, '#dc8f60', 'rx="3"') + ellipse(32, 8, 14, 2.6, '#5e2c18', SC);
  },
  ble: () => {
    const grain = (x: number, y: number, a: number): string => groupe(ellipse(0, 0, 5, 9, '#e0aa3a') + trait('M-1.6 -5Q-2.6 0 -1 5', '#fff0b8', 1.3) + trait('M0 -9V-15', '#b98a2c', 1), `translate(${x} ${y}) rotate(${a})`);
    let s = baton('M32 62Q34 44 32 26', '#b9902f', 2.6) + chemin('M33 56Q48 52 52 38Q40 40 33 50Z', '#93a04a');
    for (const y of [43, 32, 21]) s += grain(23, y, -35) + grain(41, y, 35);
    return s + grain(32, 13, 0);
  },
  houblon: () => {
    let s = baton('M32 16V4', '#5f8a36', 2.4) + chemin('M31 14Q17 0 4 12Q8 28 28 21Z', '#568a3a') + chemin('M33 14Q47 0 60 12Q56 28 36 21Z', '#4b7d36') + trait('M28 17Q18 12 8 14M36 17Q46 12 56 14', '#a9cc68', 1.2);
    for (const [y, l] of [[57, 6], [49, 11], [40, 14], [31, 15], [23, 12]] as Pt[]) for (const k of [-1, 1]) s += chemin(`M32 ${y - 9}Q${n(32 + k * l * 1.3)} ${y - 8} ${n(32 + k * l * 0.7)} ${y + 4}Q${32 + k * 2} ${y + 3} 32 ${y - 9}Z`, k < 0 ? '#b9d468' : '#93b84c', 'stroke-width="1.2"') + trait(`M${n(32 + k * 2)} ${y - 5}Q${n(32 + k * l * 0.6)} ${y - 4} ${n(32 + k * l * 0.6)} ${y}`, '#e2efab', 0.8);
    return s;
  },
  laine: () => cercle(30, 32, 23, '#ead9b4') + decoupe('M7 32a23 23 0 1 0 46 0a23 23 0 1 0 -46 0Z', trait('M8 20Q30 24 46 50M6 27Q26 30 40 56M6 36Q22 38 32 58M18 8Q42 18 54 42M28 6Q46 14 56 30M10 44Q34 38 52 20M16 52Q40 46 56 28', '#b99f70', 1.8) + trait('M9 18Q31 22 47 48M7 34Q23 36 33 56M20 9Q43 19 53 38', '#fffaf0', 1)) + cercle(30, 32, 23, 'none', `stroke="${contour('#ead9b4')}"`) + baton('M43 52Q52 63 61 52', '#ead9b4', 2.4),
  poisson: () => poisson(),
  sel: () => {
    const d = 'M4 54Q17 17 32 12Q47 17 60 54Q32 62 4 54Z';
    return chemin(d, '#eef1f0', 'stroke="#7f95a3"') + chemin('M34 13Q48 20 59 54Q46 59 36 58Q44 36 34 13Z', '#a9bfcd', `${SC} fill-opacity=".8"`) + trait('M20 38h.1M27 28h.1M16 48h.1M33 24h.1M24 46h.1M30 38h.1M12 52h.1', '#a9bfcd', 2.2) + cube(21, 44, 9) + cube(42, 47, 8) + etincelle(34, 20, 5);
  },
  minerai: () => groupe(tas('#7f5140', '#e07a3f'), 'translate(-5 -8) scale(1.13)'),
  charbon: () => groupe(tas('#3b3942', '#23222a'), 'translate(-5 -8) scale(1.13)'),
  planches: () => {
    const p = (x: number, y: number): string => poly([[x, y], [x + 9, y - 8], [x + 51, y - 8], [x + 42, y]], '#e9c588') + trait(`M${x + 6} ${y - 3}H${x + 42}M${x + 12} ${y - 5.6}H${x + 46}`, '#b98a4c', 0.8) + rect(x, y, 42, 9, C.boisClair) + trait(`M${x + 3} ${y + 3}Q${x + 20} ${y + 1.6} ${x + 38} ${y + 4}M${x + 8} ${y + 6}Q${x + 22} ${y + 4.6} ${x + 34} ${y + 6.4}`, '#8c5f30', 0.9) + poly([[x + 42, y], [x + 51, y - 8], [x + 51, y + 1], [x + 42, y + 9]], C.bois);
    return p(4, 49) + p(9, 34) + p(4, 19);
  },
  briques: () => {
    const b = (x: number, y: number): string => poly([[x, y], [x + 6, y - 6], [x + 30, y - 6], [x + 24, y]], '#d98560') + rect(x, y, 24, 13, C.tuile) + trait(`M${x + 3} ${y + 3}h7M${x + 14} ${y + 8}h5M${x + 5} ${y + 9.5}h.1M${x + 18} ${y + 3.5}h.1`, '#e6a684', 1.2) + poly([[x + 24, y], [x + 30, y - 6], [x + 30, y + 7], [x + 24, y + 13]], C.tuileSombre);
    return b(4, 45) + b(30, 45) + b(17, 29) + b(17, 13);
  },
  farine: () => chemin('M18 18Q5 34 9 51Q14 60 32 60T55 51Q59 34 46 18Z', '#dcc698') + trait('M14 36Q18 44 15 54M49 32Q44 42 49 54M24 24Q22 30 24 36', '#a98d5a', 1.4) + chemin('M17 18Q18 4 32 4T47 18Q32 25 17 18Z', '#fbf6ea') + ellipse(27, 11, 7, 3.6, '#ffffff', SC) + trait('M17 23Q32 31 47 23', '#8a5a30', 3) + trait('M46 24l5 6', '#8a5a30', 2) + trait('M32 55V37M32 44L25 38M32 44L39 38M32 51L25 45M32 51L39 45', C.orSombre, 2.6),
  pain: () => {
    const d = 'M4 38Q5 15 32 15T60 38Q60 52 48 52H16Q4 52 4 38Z';
    const e = (x: number): string => chemin(`M${x} 21Q${x + 8} 28 ${x + 5} 40Q${x - 2} 32 ${x} 21Z`, '#f5d9a0', 'stroke="#a8642a" stroke-width="1"');
    return chemin(d, '#c07a35') + decoupe(d, ellipse(26, 23, 26, 12, doux('#ffd894', 0.95)) + ellipse(34, 55, 34, 9, doux('#4a200a', 0.6))) + e(16) + e(28) + e(40) + trait('M11 46h3M20 48h2M44 47h4M53 42h2', '#f0cf9a', 1);
  },
  biere: () =>
    trait('M44 27H53Q59 27 59 33V42Q59 49 51 49H44', contour(C.bois), 8) + trait('M44 27H53Q59 27 59 33V42Q59 49 51 49H44', C.boisClair, 4.6) +
    rect(10, 20, 35, 39, horizontal([0, '#b9782c'], [0.3, '#f0b548'], [1, '#a3611e']), `stroke="${contour('#b9782c')}"`) + trait('M18.5 26V54M27.5 26V54M36.5 26V54', '#8a5a24', 1.4) + trait('M14 30V48', '#ffe9a8', 2.2, 'stroke-opacity=".8"') + rect(9, 29, 37, 4, '#6f665c', 'stroke-width=".9"') + rect(9, 50, 37, 4, '#6f665c', 'stroke-width=".9"') +
    chemin('M8 23Q3 15 12 13Q15 4 25 8Q33 2 39 9Q50 8 49 17Q50 25 43 25Q40 34 34 26Q22 30 8 23Z', '#f8f1e0') + ellipse(22, 13, 8, 3.4, '#ffffff', SC) + trait('M30 20q4 3 8 0M14 20q3 2 6 0', '#cbb98e', 1.2),
  etoffe: () => {
    const c = '#a5477a';
    return rect(8, 16, 34, 40, horizontal([0, fonce(c, 0.15)], [0.3, eclaire(c, 0.35)], [1, fonce(c, 0.35)]), `stroke="${contour(c)}"`) + trait('M8 25H42M8 47H42', '#ecc3d6', 2.2) + trait('M8 36l4.25 -4l4.25 4l4.25 -4l4.25 4l4.25 -4l4.25 4l4.25 -4l4.25 4', C.orClair, 1.8) + ellipse(25, 16, 17, 7, eclaire(c, 0.2)) + ellipse(25, 16, 11, 4.4, 'none', `stroke="${fonce(c, 0.4)}" stroke-width="1"`) + ellipse(25, 16, 6, 2.4, C.boisClair, 'stroke-width="1"') +
      chemin('M42 22Q50 25 59 20V52Q50 61 42 56Z', eclaire(c, 0.12)) + trait('M46 26V56M51 25V57M55.5 23V55', fonce(c, 0.35), 1.1) + trait('M42.5 48Q51 52 58.5 45', '#ecc3d6', 2);
  },
  vivres: () => { const d = 'M16 25Q8 42 16 58Q32 64 48 58Q56 42 48 25Z'; return chemin(d, horizontal([0, C.bois], [0.3, C.boisClair], [1, fonce(C.bois, 0.45)]), `stroke="${contour(C.bois)}"`) + trait('M24 27Q19 42 24 60M40 27Q45 42 40 60', fonce(C.bois, 0.35), 1.1) + ellipse(32, 25, 16, 5.5, '#dfe9ee') + trait('M12.5 34Q32 40 51.5 34M13 52Q32 58 51 52', '#5f5a55', 3) + groupe(poisson(), 'translate(11 -4) rotate(8) scale(.7)') + trait('M20 26h.1M26 23h.1M44 25h.1M38 27h.1M32 25h.1', '#ffffff', 3.4) + rect(20, 39, 24, 11, C.parchemin, 'stroke-width="1"') + cube(32, 44, 4); },
  fer: () => lingots('#8a9199', '#cfd6db'),
  outils: () => groupe(marteau('#8f9aa4'), 'translate(26 36) rotate(-35) scale(.94)') + groupe(baton('M0 -12V26', C.boisClair, 3.6) + chemin('M-21 -7Q0 -30 21 -7Q0 -17 -21 -7Z', C.acier) + trait('M-15 -11Q0 -24 14 -12', '#ffffff', 1.2, 'stroke-opacity=".7"'), 'translate(41 35) rotate(35)'),
  armes: () => groupe(epee(), 'translate(24 41) rotate(42)') + groupe(epee(), 'translate(40 41) rotate(-42)'),
  diamants: () => taille(31, 34, 1.75, '#66cfe6', '#c9f6ff', '#2f8fb8') + etincelle(53, 11, 8),
  argent: () => lingots('#c3ccd8', '#f6f9fd', trait('M3 -4.500A5 5 0 1 0 3 4.500A4 4 0 1 1 3 -4.5', '#7a8798', 1.4)) + etincelle(53, 13, 8),
  cuir: () => {
    const d = 'M20 8L27 13H37L44 8L55 14L49 26V40L58 51L47 58L38 51H26L17 58L6 51L15 40V26L9 14Z';
    return chemin(d, '#a3653a') + decoupe(d, ellipse(26, 26, 15, 18, doux('#e8b483', 0.85)) + trait('M32 15V50M24 20Q21 32 24 46M40 20Q44 32 40 46', '#7a4424', 1.2) + trait('M14 50l3 -3M48 47l4 4M44 13l3 4', '#7a4424', 1.6)) + trait('M20 11.5L27 16.5H37L44 11.5', '#e8b483', 1.2, 'stroke-dasharray="2 2.4"');
  },
  acier: () => lingots('#5a83b4', '#bfdcf4', trait('M-5 0L0 -4L5 0L0 4Z', '#d8ecfb', 1.4)),
  damas: () => {
    const l = 'M9 52Q6 40 18 30Q36 16 56 4Q59 26 42 40Q28 52 18 55Z';
    return chemin(l, '#5a6272') + decoupe(l, trait('M10 50Q14 34 30 30T54 6M14 52Q18 38 33 34T56 12M18 54Q24 42 37 38T57 19M22 55Q30 46 42 41T57 28M9 44Q12 32 26 26T48 8', '#dfe6ee', 1.5) + trait('M12 51Q16 36 31 32T55 9M20 54Q27 44 40 39.500T57 24', '#343a48', 1)) + trait('M15 34Q34 18 53 7', '#ffffff', 1.2, 'stroke-opacity=".7"') + baton('M20 46L7 59', '#6e3a26', 5) + baton('M10 40L25 55', C.or, 3.6) + cercle(6.5, 59, 3, C.or);
  },
  bijoux: () => cercle(32, 41, 17, 'none', `stroke="${contour(C.or)}" stroke-width="9"`) + cercle(32, 41, 17, 'none', `stroke="${C.or}" stroke-width="6.4"`) + trait('M18 36A15.5 15.5 0 0 1 26 27', '#fff6cf', 2.4) + trait('M44 51A16 16 0 0 1 32 58', C.orSombre, 2.4) + poly([[24, 24], [40, 24], [36, 30], [28, 30]], C.orSombre) + taille(32, 15, 0.95, '#d84a8c', '#ffc0de', '#8e2458') + etincelle(53, 12, 6),
  celeste: () => cercle(32, 36, 29, doux('#8a6cff', 0.95)) + cristal(15, 56, 34, 6.5, -5) + cristal(49, 56, 38, 7, 5) + cristal(32, 60, 54, 10, 1) + etincelle(54, 11, 6, '#efe8ff'),
  chevaux: () => teteCheval('#a0683c', '#33221a', C.gueules),
  vin: () => {
    let s = baton('M32 20Q31 12 34 5', ECORCE, 2.4) + chemin('M33 17Q44 2 58 10Q56 25 38 22Z', '#568a3a') + trait('M36 18Q46 12 55 12', '#a9cc68', 1.2);
    for (const [x, y] of [[15, 26], [27, 24], [39, 26], [50, 29], [20, 37], [32, 36], [44, 39], [26, 47], [38, 48], [31, 57]] as Pt[]) s += cercle(x, y, 6.8, '#6d3380', 'stroke-width="1.1"') + ellipse(x - 2.2, y - 2.4, 2, 1.5, '#d9aee6', SC);
    return s;
  },
  miel: () => {
    const d = 'M14 18Q5 28 8 45Q10 60 32 60T56 45Q59 28 50 18Z';
    return chemin(d, horizontal([0, '#d98a1a'], [0.35, '#f8bc3c'], [1, '#a8600e']), `stroke="${contour('#c47a10')}"`) + ellipse(24, 38, 11, 15, doux('#fff0a8', 0.9)) + trait('M15 28Q12 38 16 48', '#fff3c0', 2.6, 'stroke-opacity=".85"') + rect(11, 7, 42, 12, C.boisClair, 'rx="3"') + trait('M14 11H48', '#e8c791', 1.4) + chemin('M22 19V31Q25 36 28 31V26Q31 23 34 26V39Q38 44 42 39V19Z', '#ffd25e') + trait('M24.5 21V29M36.5 27V37', '#fff6cf', 1.4) + rect(16, 47, 32, 8, C.parchemin, 'stroke-width="1"');
  },
  gemmes: () => taille(32, 17, 1.05, '#cf3247', '#ff9aa0', '#861a2f') + taille(17, 45, 1.05, '#2b9a55', '#90e2a8', '#125e30') + taille(47, 45, 1.05, '#345fca', '#98b7fb', '#1b368c'),
  armesbois: () => baton('M9 57L46 18', C.boisClair, 3.4) + poly([[59, 4], [51, 23], [41, 14]], '#f0d6a2') + trait('M54 11L47 17', '#b98a4c', 1) + trait('M40 20L44.5 24.5M38 22.5L42 26.5', '#e9dcc0', 1.8) +
    chemin('M56 59L51 61L23 30Q9 26 6 14Q8 4 18 5Q30 9 32 22L61 54Z', C.bois) + trait('M13 11Q21 13 25 22M30 30L52 54', eclaire(C.bois, 0.4), 1.6) + trait('M22 28Q14 25 11 19', fonce(C.bois, 0.45), 1.6) + [[13, 21, 2.4], [24, 13, 2.2], [18, 9, 1.6]].map(([x, y, r]) => ellipse(x!, y!, r!, r! * 0.8, C.boisSombre, 'stroke-width=".9"')).join(''),
};
function poisson(): string {
  const d = 'M4 33Q18 10 40 26L58 13Q54 32 59 52L40 40Q18 55 4 33Z';
  let ec = '';
  for (let x = 21; x < 40; x += 4.4) for (let y = 22; y < 44; y += 4) ec += `M${n(x)} ${y}q2.6 1.8 0 4`;
  return chemin(d, '#5e9dbd') + decoupe(d, ellipse(20, 45, 26, 9, '#e6f1ee', SC) + trait(ec, '#2f6884', 0.9) + trait('M9 27Q20 17 35 24', '#d8f2f8', 1.8, 'stroke-opacity=".9"') + trait('M45 27L55 18M45 33H56M45 38L55 47', '#2f6884', 1.2)) + chemin('M20 20Q28 8 36 18L36 23Z', '#457f9e') + trait('M17.5 23Q23 32 17.5 43', '#2b5c78', 1.8) + cercle(11.5, 30, 2.8, '#fdfaf0', 'stroke-width="1"') + cercle(11, 30, 1.2, ENCRE, SC);
}

// ── Royaume, missions, outils d'interface ──

const engrenage = (c: string, trou: string): string => {
  const p: Pt[] = [];
  for (let i = 0; i < 8; i++) for (const [d, r] of [[-0.3, 20], [-0.2, 28], [0.2, 28], [0.3, 20]] as Pt[]) { const a = ((i + d) * 2 * Math.PI) / 8; p.push([32 + Math.cos(a) * r, 32 + Math.sin(a) * r]); }
  return poly(p, c, 'stroke-linejoin="round"') + cercle(32, 32, 15, 'none', `stroke="${fonce(c, 0.3)}" stroke-width="1.4"`) + trait('M20 18Q26 13 32 12.5', '#ffffff', 1.8, 'stroke-opacity=".7"') + cercle(32, 32, 9, trou);
};
const livreFerme = (c: string): string => chemin('M11 11Q11 5 17 5H53V49H17Q11 49 11 54Z', c) + chemin('M11 54Q11 49 17 49H53V59H17Q11 59 11 54Z', C.parchemin) + trait('M16 52.5H52M16 55.5H52', '#a98d5a', 0.9) + trait('M17 8V47', fonce(c, 0.4), 1.6) + [[22, 9], [49, 9], [22, 45], [49, 45]].map(([x, y]) => cercle(x!, y!, 2, C.or, 'stroke-width=".8"')).join('');
const plume = (): string => chemin('M27 48Q20 22 50 3Q61 20 42 36L35 39Z', '#f6f0e2') + trait('M29 52Q35 28 51 8', '#a59676', 1.6) + trait('M40 26L51 24M37 32L46 32M42 20L43 12M37 27L36 18', '#c9bb9a', 1.2);
const coffre = (): string => rect(7, 34, 50, 25, C.bois) + trait('M9 42H55M9 50H55', fonce(C.bois, 0.4), 1) + chemin('M7 34Q7 19 18 19H46Q57 19 57 34Z', C.boisClair) + trait('M11 29Q12 23 19 22.500H43', '#f0d6a2', 1.4) + rect(13, 20, 5, 39, '#6f665c', 'stroke-width="1"') + rect(46, 20, 5, 39, '#6f665c', 'stroke-width="1"') + rect(26, 29, 12, 14, C.or) + cercle(32, 35, 2, ENCRE, SC) + trait('M32 35V39', ENCRE, 1.6);

const GENERALES: Record<string, () => string> = {
  or: () => [54, 49, 44].map((y) => ellipse(41, y, 19, 7.5, C.or) + trait(`M24 ${y + 2}A19 7.5 0 0 0 58 ${y + 2}`, C.orSombre, 1)).join('') + piece(25, 25, 20),
  autorite: couronne,
  population: () => {
    const p = (x: number, y: number, t: number, c: string, ch: string): string => groupe(chemin('M-15 20Q-16 2 0 1T15 20Z', c) + trait('M-5 4L0 10L5 4', eclaire(c, 0.55), 1.8) + cercle(0, -8, 9, C.peau) + chemin('M-9.4 -7Q-10 -18.5 0 -18.5T9.4 -7Q6 -13 0 -12.5T-9.4 -7Z', ch) + trait('M-3 -7v.4M3 -7v.4', ENCRE, 2), `translate(${x} ${y}) scale(${t})`);
    return p(15, 34, 0.92, C.sinople, '#8a5a2c') + p(49, 34, 0.92, C.gueules, '#c79a4a') + p(32, 40, 1.12, C.azur, '#4a2f1c');
  },
  route: () => chemin('M14 60Q0 42 25 33T29 5H47Q62 28 43 39T50 60Z', C.parcheminSombre) + trait('M19 57Q9 43 30 35T34 8M44 57Q34 46 40 37T44 8', '#94703f', 1.6) + trait('M32 55Q22 45 35 36T39 12', '#7c5630', 3, 'stroke-dasharray="4 7"') + chemin('M52 20q-3 -8 3 -11q6 3 3 11z', C.sinople),
  armee: () => ecu(C.azur, eclaire(C.azur, 0.28), C.or, groupe(couronne(), 'translate(16 17) scale(.5)')),
  commerce: () => baton('M32 12V54', C.or, 2.6) + baton('M9 17Q32 11 55 17', C.or, 2.8) + ellipse(32, 56, 14, 4.5, C.orSombre) + cercle(32, 11, 4, C.orClair) + trait('M10 18L3 37M10 18L18 37M54 18L46 37M54 18L61 37', '#6b4a1c', 1.3) + chemin('M1 36H20Q19 48 10.5 48T1 36Z', C.or) + chemin('M44 36H63Q61 48 53.5 48T44 36Z', C.or) + ellipse(10.5, 36, 9.5, 2.4, C.orSombre, 'stroke-width=".9"') + ellipse(53.5, 36, 9.5, 2.4, C.orSombre, 'stroke-width=".9"') + [[7, 34], [13, 33.5], [10, 30.5]].map(([x, y]) => cercle(x!, y!, 3.4, C.orClair, 'stroke-width=".9"')).join('') + poly([[48, 28], [59, 28], [59, 35], [48, 35]], '#7f5a9a', 'stroke-width=".9"'),
  agriculture: () => {
    const a = hasard(6);
    return groupe(epis(0, 0, 22, a), 'translate(32 42) scale(1.5)') + groupe(epis(0, 0, 18, a), 'translate(30 40) scale(1.5)') + poly([[24, 38], [40, 38], [49, 60], [15, 60]], '#d0a23a') + trait('M27 42L20 58M32 42V59M37 42L44 58', '#8d6a22', 1.4) + rect(22, 36, 20, 6, C.gueules, 'rx="2"');
  },
  industrie: () => engrenage('#8b95a1', '#3f3630') + groupe(marteau('#b9803a'), 'translate(36 34) rotate(40) scale(1.05)'),
  attaque: () => groupe(epee(C.acier, C.gueules), 'translate(39 41) rotate(-42) scale(1.12)') + cercle(16, 16, 15, doux('#ffcf5a', 0.95)) + etincelle(16, 16, 12, '#ffe07a') ,
  pillage: () => {
    const d = 'M24 19Q5 34 8 51Q13 61 32 61T56 51Q59 34 40 19Z';
    return chemin(d, '#a37443') + trait('M15 38Q18 46 15 55M50 36Q45 46 49 55M26 24Q23 30 25 34', '#6e4a26', 1.4) + poly([[19, 5], [28, 11], [32, 4], [37, 11], [46, 5], [40, 19], [24, 19]], '#c08e58') + trait('M22 20Q32 24 42 20', C.gueules, 4) + piece(32, 42, 12);
  },
  espionnage: () => chemin('M2 32Q18 10 32 10T62 32Q46 54 32 54T2 32Z', '#f7efdc') + cercle(32, 32, 15, C.sinople) + trait('M32 19V25M45 32H39M32 45V39M19 32H25M23 23l4 4M41 23l-4 4M23 41l4 -4M41 41l-4 -4', '#a9cc68', 1.2) + cercle(32, 32, 7, '#17121a', SC) + cercle(36, 26, 3.4, '#ffffff', SC) + trait('M3 31Q18 9 32 9T61 31', '#5a3b22', 3),
  renfort: () => ecu(C.sinople, eclaire(C.sinople, 0.25), C.acier, poly([[27, 14], [37, 14], [37, 25], [48, 25], [48, 35], [37, 35], [37, 47], [27, 47], [27, 35], [16, 35], [16, 25], [27, 25]], C.blanc)),
  pinceau: () => baton('M57 7L32 34', C.boisClair, 5.4) + poly([[36, 24], [42, 31], [32, 41], [24, 33]], C.acier) + trait('M30 31L36 37', '#ffffff', 1.2) + chemin('M25 32L33 40Q32 56 6 58Q15 50 13 44Q14 33 25 32Z', '#5f9a3e') + trait('M24 37Q18 42 17 50', '#c0e08a', 1.8),
  zone: () => rect(10, 10, 44, 44, '#7fb04e', 'fill-opacity=".75" stroke="none"').replace(/fill="[^"]*"/, 'fill="#7fb04e"') + trait('M10 24.7H54M10 39.4H54M24.7 10V54M39.4 10V54', '#4f7a30', 1.2) + rect(10, 10, 44, 44, 'none', `stroke="${ENCRE}" stroke-width="5"`) + rect(10, 10, 44, 44, 'none', `stroke="${C.blanc}" stroke-width="2.4" stroke-dasharray="6 5"`) + [[10, 10], [54, 10], [10, 54], [54, 54]].map(([x, y]) => rect(x! - 6, y! - 6, 12, 12, C.or, 'rx="2"')).join(''),
  construire: () => groupe(marteau('#98a4ae'), 'translate(32 37) rotate(-40) scale(1.12)'),
  demolir: () => rect(4, 38, 20, 11, C.tuile) + rect(26, 42, 17, 10, C.tuile) + rect(13, 50, 20, 10, C.tuileSombre) + rect(36, 53, 14, 8, C.tuile) + groupe(baton('M0 -12V34', C.boisClair, 4) + chemin('M-26 -4Q0 -32 26 -4Q0 -17 -26 -4Z', C.acier) + trait('M-18 -10Q0 -26 17 -11', '#ffffff', 1.3, 'stroke-opacity=".7"'), 'translate(38 24) rotate(35) scale(.95)'),
  recherche: () => chemin('M16 44Q14 60 22 60H42Q50 60 48 44Z', '#3a5688') + trait('M20 48Q19 56 23 57', '#9ab6e6', 1.6) + ellipse(32, 44, 16, 4.6, '#22304e') + plume(),
  entrepot: () => poly([[6, 21], [32, 9], [58, 21], [32, 33]], '#e9c588') + poly([[6, 21], [32, 33], [32, 60], [6, 47]], C.boisClair) + poly([[58, 21], [32, 33], [32, 60], [58, 47]], C.bois) + trait('M6 30L32 42L58 30M6 38.500L32 51L58 38.5', '#6b4522', 1.2) + trait('M8 45L30 35M34 57L56 24', '#6b4522', 1.4) + poly([[17, 16], [23, 13.2], [49, 25], [49, 36], [43, 39], [43, 28]], C.gueules),
  livre: () => chemin('M3 13V57Q18 51 32 60Q46 51 61 57V13Z', '#7a3a2a') + chemin('M32 14Q18 5 5 10V52Q18 47 32 56Q46 47 59 52V10Q46 5 32 14Z', '#f6ecd0') + chemin('M32 14Q38 9 44 8V48Q38 50 32 56Z', '#8a7048', `${SC} fill-opacity=".3"`) + trait('M32 14V55', '#6b4a2c', 1.8) + trait('M10 18Q18 15 26 20M10 25Q18 22 26 27M10 32Q18 29 26 34M10 39Q15 37 20 39', '#8a6a3a', 1.6) + poly([[38, 24], [45, 18], [52, 22], [52, 33], [45, 37], [38, 33]], '#b5563c', 'stroke-width="1"') + trait('M39 42Q46 39 54 41', '#8a6a3a', 1.6),
  carte: () => poly([[3, 14], [22, 7], [42, 14], [61, 7], [61, 50], [42, 57], [22, 50], [3, 57]], C.parchemin) + poly([[22, 7], [42, 14], [42, 57], [22, 50]], C.parcheminSombre, 'stroke-width="1"') + chemin('M6 40Q12 34 20 38T20 48L6 52Z', '#6fa6c0', SC) + poly([[46, 48], [51, 38], [56, 45]], '#8d8a82', 'stroke-width="1"') + trait('M11 46Q16 30 28 34T45 27', C.gueules, 2.8, 'stroke-dasharray="4 5"') + trait('M46 17L55 26M55 17L46 26', C.gueules, 3.8),
  options: () => engrenage('#9aa5b1', '#4a3f38'),
  pause: () => rect(12, 8, 15, 48, C.or, 'rx="3"') + rect(37, 8, 15, 48, C.or, 'rx="3"') + trait('M16 13V44M41 13V44', '#fff3c0', 2),
  vitesse: () => poly([[4, 9], [32, 32], [4, 55]], C.or, 'stroke-linejoin="round"') + poly([[31, 9], [60, 32], [31, 55]], C.or, 'stroke-linejoin="round"') + trait('M8 17V42M35 17V42', '#fff3c0', 2),
  sauver: () => coffre() + fleche('M32 4V19M24 13L32 21L40 13', '#6fae48'),
  rapport: () => parchemin() + trait('M20 18H43M20 25H44M20 32H38M20 39H32', '#7c5630', 2) + cercle(44, 45, 9, C.gueules) + groupe(couronne(), 'translate(38 38.5) scale(.19)') + trait('M40 53l-2 8M47 53l3 8', C.gueules, 3),
  heros: () => chemin('M12 59V33Q12 13 32 13T52 33V59L37 61V43H27V61Z', C.acier) + chemin('M32 13Q50 14 52 33V59L37 61V43H32Z', '#56616e', `${SC} fill-opacity=".45"`) + rect(16, 31, 32, 7, '#17121a') + trait('M32 15V30', C.acierSombre, 2.4) + trait('M17 28Q18 19 27 17', '#ffffff', 2, 'stroke-opacity=".8"') + groupe(couronne(), 'translate(11 0) scale(.66 .42)'),
  bateau: () => baton('M31 48V6', C.boisClair, 2.8) + chemin('M35 8Q59 24 55 41H35Z', C.blanc) + trait('M37 20Q46 26 47 40M36 30H54', '#c9bb9a', 1.2) + chemin('M27 14Q11 28 10 41H27Z', C.gueules) + chemin('M3 45H61Q57 60 46 60H18Q7 60 3 45Z', C.bois) + trait('M9 50H56M13 55H51', fonce(C.bois, 0.4), 1.1) + trait('M5 46.5H58', '#e0b884', 1.5) + trait('M2 61q6 -4 12 0t12 0t12 0t12 0t12 0', '#9fd0de', 2),
  rempart: () => { semer(2); return surFace({ o: [6, 20], u: [52, 0], v: [0, 40] }, () => maconnerie(C.pierre, 7)(52, 40, false)) + rect(6, 20, 52, 40, 'none', `stroke="${contour(C.pierre)}"`) + [6, 21, 36, 51].map((x) => rect(x === 51 ? 48 : x, 9, 10, 13, C.pierreClair)).join('') + chemin('M23 60V42a9 9 0 0 1 18 0V60Z', vertical([0, '#17101a'], [1, '#5a3b22']), 'stroke="#4a3b30" stroke-width="2.4"') + trait('M29 40V60M35 40V60M24 50H40', '#9a948c', 1.2); },
  catalogue: () => livreFerme(C.gueules) + rect(22, 13, 26, 27, C.parchemin, 'stroke-width="1.2"') + decoupe('M22 13H48V40H22Z', rect(22, 13, 26, 14, '#a9d0dc', SC) + ellipse(35, 40, 20, 11, '#7fae4e', SC) + groupe(sapin(0, 0, 20, '#2f6148', hasard(3)), 'translate(29 38)') + groupe(feuillage(0, 0, 5, 5, VERTS[0], hasard(4)), 'translate(41 33)')) + cercle(43, 18, 2.6, C.orClair, SC),
  objectif: () => cercle(29, 35, 25, C.gueules) + cercle(29, 35, 17.5, C.blanc) + cercle(29, 35, 10, C.gueules) + cercle(29, 35, 3.4, C.orClair) + trait('M10 26Q14 16 24 13', '#ffffff', 1.8, 'stroke-opacity=".5"') + baton('M29 35L52 12', C.boisClair, 2.2) + poly([[47, 17], [50, 6], [60, 3], [58, 13], [61, 14], [52, 20]], C.or),
  raid: () => baton('M32 61V34', C.bois, 5) + poly([[22, 32], [42, 32], [38, 43], [26, 43]], '#5d5650') + trait('M24 36H40', '#a09a92', 1.2) + flamme(32, 33, 1.75),
  fermer: () => fleche('M14 14L50 50M50 14L14 50', C.gueulesClair),
  valider: () => fleche('M10 34L25 49L54 15', '#6fae48'),
  bouclier: () => groupe(bouclierRond(0, 0, 26, C.azur, C.or), 'translate(32 32)'),
};

/** Médaillon émaillé, bord d'or : catégories de ressources. */
const medaillon = (fond: string, nom: ResKey): string => cercle(32, 32, 28.5, C.or) + cercle(32, 32, 25, fond) + ellipse(25, 20, 18, 11, doux('#ffffff', 0.4)) + groupe(encre(RESSOURCES[nom](), 2), 'translate(13.5 13.5) scale(.58)');
const CATEGORIES: Record<ResCategory, () => string> = {
  vivres: () => medaillon('#6f8f3a', 'pain'),
  materiaux: () => medaillon('#7c5230', 'planches'),
  metaux: () => medaillon('#43546c', 'fer'),
  artisanat: () => medaillon('#2f7f7a', 'outils'),
  luxe: () => medaillon('#6f3a84', 'bijoux'),
  guerre: () => medaillon('#96322a', 'armes'),
};

/** Écus des 7 rangs : le bord, le champ et le meuble s'enrichissent, du hameau à la couronne. */
const rang = (g: number, fond: string, bord: string, meuble: string): string => {
  const d = 'M11 10H53V31Q51 48 32 55.5Q13 48 11 31Z';
  let s = '';
  if (g >= 5) s += trait('M8 50Q-2 36 6 18M56 50Q66 36 58 18', '#6f8f3a', 2) + [18, 26, 34, 42, 50].map((y) => ellipse(y > 44 ? 8 : 4, y, 3, 5, '#7fa03e', `stroke-width=".8" transform="rotate(-25 4 ${y})"`) + ellipse(y > 44 ? 56 : 60, y, 3, 5, '#7fa03e', `stroke-width=".8" transform="rotate(25 60 ${y})"`)).join('');
  return s + chemin('M5 4H59V32Q57 53 32 62Q7 53 5 32Z', bord) + chemin(d, fond, `stroke="${contour(bord)}"`) + decoupe(d, ellipse(24, 14, 24, 14, doux('#ffffff', 0.45))) + decoupe(d, meuble) + (g >= 3 ? [[8.5, 8], [55.5, 8], [32, 58.6]].map(([x, y]) => cercle(x!, y!, 2.4, g >= 5 ? '#c0303a' : C.orClair, 'stroke-width=".8"')).join('') : '');
};
const vignette = (dessin: () => string, x: number, y: number, t: number): string => { semer(3); return groupe(dessin(), `translate(${x} ${y}) scale(${t})`); };
const maisonnette = (x: number, y: number, c: string | null): string => corps(x, y, 15, 12, 8, 9, 'x', crepi(C.blanc), c ? tuiles(c) : chaume(), (w, h) => porte(2, h, 4, 6) + fenetre(w - 5, 2.5), rien);
const RANGS: (() => string)[] = [
  () => rang(0, '#8fae5c', C.bois, vignette(() => maisonnette(-7, -6, null), -20.5, -47, 1.08)),
  () => rang(1, '#8fae5c', C.boisClair, vignette(() => maisonnette(-10, -16, null) + maisonnette(-8, 3, C.tuile), -10, -31, 0.87)),
  () => rang(2, '#7fb0cc', '#8f8a84', vignette(() => maisonnette(-20, -8, C.tuile) + tourRonde(2, -8, 0, 5, 22, C.pierreClair, C.ardoise) + maisonnette(-4, 6, C.tuile), -8, -31, 0.85)),
  () => rang(3, C.sinople, C.acier, vignette(() => tourRonde(0, 0, 0, 8, 24, C.pierreClair, C.gueules, 17), -16, -29, 1)),
  () => rang(4, C.gueules, C.acier, vignette(() => tourRonde(-8, 0, 0, 5, 24, C.pierreClair, C.ardoise, 14) + tourRonde(9, -9, 0, 5, 24, C.pierreClair, C.ardoise, 14) + corps(-7, -4, 16, 10, 16, 7, 'x', maconnerie(C.pierreClair), tuiles(C.ardoise), (w, h) => porte(w / 2 - 3, h, 6, 9), rien) + tourRonde(4, 9, 0, 4.6, 19, C.pierreClair, C.ardoise, 13), -8, -26, 0.84)),
  () => rang(5, C.azur, C.or, groupe(couronne(), 'translate(14 13) scale(.56)')),
  () => rang(6, C.pourpre, C.or, cercle(32, 30, 24, doux('#ffe08a', 0.9)) + groupe(couronne(), 'translate(11 11) scale(.65)')),
];

/** Dessins bruts, sans liseré. */
const BRUTS: Record<string, () => string> = { ...RESSOURCES, ...GENERALES };
for (const [c, d] of Object.entries(CATEGORIES)) BRUTS[`cat.${c}`] = d;
RANGS.forEach((d, i) => (BRUTS[`rang.${i}`] = d));

/** Objet d'une icône posé au sol comme emblème : (x, y) = milieu de sa base à l'écran, t = échelle (1 = 64 unités). */
export const embleme = (nom: string, x: number, y: number, t: number, ombre = true): string =>
  (ombre ? ombreSol(x + 2, y - 1, 30 * t, 9 * t, 0.55) : '') + groupe(encre(BRUTS[nom]!(), 1.5), `translate(${n(x - 32 * t)} ${n(y - 60 * t)}) scale(${t})`);

export const ICONES: Famille = {};
for (const [nom, dessin] of Object.entries(BRUTS)) ICONES[`i.${nom}`] = carre(() => groupe(lisere(encre(dessin(), 1.6)), 'translate(2.6 2.6) scale(.92)'));
