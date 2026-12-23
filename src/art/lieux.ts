// Lieux 's.<kind>.<etat>' et marques de gisement 'd.<deposit>'.
import { Deposit } from '../contracts';
import { creneaux, drapeau, maison, porte, socle, tour } from './batiments';
import { C, ENCRE } from './palette';
import { SC, cercle, chemin, document64, ellipse, encre, groupe, poly, rect, trait, type Famille, type Pt } from './outils';

const NOIR = '#2b2326';

/** Village abandonné : murs gris, toits crevés, arbre mort. Rien n'y est coloré. */
function village(): string {
  const mur = '#b9b09c', toit = '#8b8072', sombre = '#6a6056';
  return socle('#a99a78') + encre(
    trait('M52 34V12M52 22L44 14M52 19L59 11M52 27L60 21', '#4d4038', 3.4) +
    maison(28, 41, 14, 12, 9, 8, mur, toit, sombre) +
    maison(6, 56, 18, 15, 12, 10, mur, toit, sombre) +
    poly([[22, 36], [31, 33], [34, 40], [29, 38], [26, 42]], '#33291f', 'stroke-width="1.6"') + porte(15, 56, 7, 9, '#33291f') +
    poly([[44, 57], [47, 49], [52, 53], [55, 46], [60, 57]], mur),
  );
}

/** Camp de bandits : tentes sombres, feu, crâne sur fanion noir. */
function camp(): string {
  const tente = (x: number, y: number, t: number): string =>
    poly([[x, y - 24 * t], [x + 16 * t, y], [x - 16 * t, y]], '#8a5238') + poly([[x, y - 24 * t], [x + 16 * t, y], [x + 4 * t, y]], '#5c3520') +
    poly([[x, y - 15 * t], [x + 4.5 * t, y], [x - 5 * t, y]], '#1d130d');
  return socle('#b08a58') + encre(
    drapeau(42, 34, 27, NOIR, 1.5) + cercle(51.5, 11.5, 3.6, C.blanc, SC) + rect(49.8, 13.5, 3.4, 3, C.blanc, SC) +
    tente(41, 42, 0.85) + tente(20, 52, 1.05) +
    trait('M40 59L56 53M40 53L56 59', C.boisSombre, 4) + chemin('M48 38Q56 46 54 52Q52 56 48 56T42 52Q41 47 45 45Q47 43 48 38Z', '#ef7a1f') + chemin('M48 47Q51 51 48 54Q45 51 48 47Z', C.orClair, SC),
  );
}

/** Fort : enceinte de pierre grise carrée, quatre tours plates, fanion rouge. */
function fort(): string {
  const mur = '#a7a29b';
  const t = (x: number, y: number): string => rect(x - 6, y, 12, 17, mur) + rect(x + 1, y, 4, 16, '#00000030', SC) + creneaux(x - 7.5, y, 15, 5, 3, C.pierre);
  return socle() + encre(
    t(13, 20) + t(51, 20) + creneaux(19, 25, 26, 14, 4, '#7f7a76') +
    poly([[14, 38], [50, 38], [52, 46], [12, 46]], '#b58d58') +
    drapeau(32, 40, 33, C.gueules, 1.2) +
    creneaux(15, 44, 34, 15, 5, mur) + porte(32, 59, 10, 11, '#3a2416') + t(10, 42) + t(54, 42),
  );
}

/** Capitale rivale : palais couronné derrière des remparts sombres, bannières rouges. */
function capitale(): string {
  const mur = '#c8b9a4';
  return socle() + encre(
    tour(13, 42, 6, 14, 14, mur, C.gueules) + tour(51, 42, 6, 14, 14, mur, C.gueules) +
    rect(21, 24, 22, 24, mur) + rect(36, 24, 6, 24, '#00000028', SC) +
    // Couronne, au sommet du palais.
    poly([[18, 24], [15, 7], [24, 14], [32, 3], [40, 14], [49, 7], [46, 24]], C.or) + trait('M20 20.500H44', C.orSombre, 2.4) +
    cercle(32, 14, 2.6, C.gueules, 'stroke-width="1.4"') +
    rect(25, 30, 4, 6, NOIR, SC) + rect(35, 30, 4, 6, NOIR, SC) +
    creneaux(5, 45, 54, 15, 8, '#6f6266') + porte(32, 60, 13, 14, '#1f1614') + trait('M28.5 50V59M32 47.5V59M35.5 50V59', '#8d8480', 1.5) +
    rect(11, 48, 8, 9, C.gueules, 'stroke-width="1.6"') + rect(45, 48, 8, 9, C.gueules, 'stroke-width="1.6"'),
  );
}

const ECLAT: Pt[] = [[32, 7], [41, 24], [37, 46], [26, 46], [22, 26]];

/** Cratère de météorite : lueur bleu-violet, lèvre sombre, éclat au cœur. */
function cratere(): string {
  return (
    `<defs><radialGradient id="lueur-cratere"><stop offset="0" stop-color="#c9b8ff"/><stop offset=".45" stop-color="#7a5cff" stop-opacity=".95"/><stop offset=".75" stop-color="#5a3cf0" stop-opacity=".6"/><stop offset="1" stop-color="#5a3cf0" stop-opacity="0"/></radialGradient></defs>` +
    ellipse(32, 32, 32, 32, 'url(#lueur-cratere)') +
    encre(
      poly([[6, 41], [9, 32], [17, 28], [25, 24], [37, 25], [47, 27], [55, 32], [58, 42], [53, 51], [44, 56], [31, 59], [18, 55], [10, 50]], '#5a4c63') +
      ellipse(32, 41, 19, 11.5, '#2a1b52') + ellipse(32, 44, 14, 7, '#6f4dff', SC) + ellipse(32, 45, 9, 4, '#a996ff', SC) +
      poly(ECLAT, C.celeste) + poly([[32, 7], [32, 46], [26, 46], [22, 26]], C.celesteClair, SC) + poly(ECLAT, 'none') +
      poly([[45, 28], [49, 36], [46, 46], [41, 44], [41, 35]], C.celesteClair, 'stroke-width="1.8"') + poly([[18, 32], [23, 38], [22, 46], [17, 44], [15, 37]], C.celeste, 'stroke-width="1.8"'),
    ) +
    trait('M10 12v7M6.5 15.5h7M54 12v6M51 15h6', '#efe8ff', 2)
  );
}

export const LIEUX: Famille = {
  's.village.0': () => document64(village()),
  's.camp.0': () => document64(camp()),
  's.fort.0': () => document64(fort()),
  's.capitale.0': () => document64(capitale()),
  's.cratere.0': () => document64(cratere()),
};

// ── Gisements ──

/** Trois blocs anguleux, éclairés à gauche. */
function blocs(base: string, clair: string, sombre: string): string {
  const forme: Pt[] = [[-11, 7], [-9, -5], [-1, -10], [8, -7], [12, 3], [7, 9], [-5, 10]];
  const b = (x: number, y: number, t: number): string =>
    groupe(
      poly(forme, base) + poly([[-9, -5], [-1, -10], [8, -7], [0, -2]], clair, SC) + poly([[8, -7], [12, 3], [7, 9], [1, 9], [0, -2]], sombre, SC) + poly(forme, 'none'),
      `translate(${x} ${y}) scale(${t})`);
  return b(32, 22, 1) + b(20, 42, 1.1) + b(45, 42, 1);
}

/** Pierre taillée : table, couronne, pointe. */
function taille(x: number, y: number, t: number, base: string, clair: string, sombre: string): string {
  const forme: Pt[] = [[-8, -10], [8, -10], [15, -2], [0, 14], [-15, -2]];
  return groupe(
    poly(forme, base) + poly([[-8, -10], [0, -2], [-15, -2]], clair, SC) + poly([[8, -10], [15, -2], [0, 14], [5, -2]], sombre, SC) +
    poly([[-8, -10], [8, -10], [0, -2]], '#ffffffaa', SC) + poly(forme, 'none') + trait('M-14 -2H14', ENCRE, 1.3),
    `translate(${x} ${y}) scale(${t})`);
}

function etincelle(x: number, y: number, t: number, c = '#ffffff'): string {
  const p: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const l = i % 2 ? t * 0.36 : t;
    p.push([x + Math.cos(a) * l, y + Math.sin(a) * l]);
  }
  return poly(p, c, 'stroke-width="1.4"');
}

const cube = (x: number, y: number, t: number): string =>
  poly([[x, y - t], [x + t, y - t / 2], [x, y], [x - t, y - t / 2]], '#ffffff') + poly([[x - t, y - t / 2], [x, y], [x, y + t], [x - t, y + t / 2]], '#e3edf2') + poly([[x + t, y - t / 2], [x, y], [x, y + t], [x + t, y + t / 2]], '#a9bfcc');

const moellon = (x: number, y: number): string =>
  poly([[x, y], [x + 5, y - 5], [x + 27, y - 5], [x + 22, y]], C.pierreClair) + rect(x, y, 22, 13, C.pierre) + poly([[x + 22, y], [x + 27, y - 5], [x + 27, y + 8], [x + 22, y + 13]], C.pierreSombre);

const MARQUES: Record<number, () => string> = {
  [Deposit.Fer]: () => blocs('#a8482c', '#dc8458', '#74301d') + rect(17, 41, 5, 4, '#f0b48c', SC) + rect(42, 42, 5, 4, '#f0b48c', SC),
  [Deposit.Charbon]: () => blocs('#34333b', '#74778a', '#17161b'),
  [Deposit.Argile]: () =>
    // Motte et jarre de terre cuite.
    chemin('M8 53Q9 40 20 41Q24 34 34 38Q46 33 48 42Q57 43 57 53Z', '#c9764a') +
    chemin('M24 14H40V19Q48 25 46 36Q44 46 37 48H27Q20 46 18 36Q16 25 24 19Z', '#e08a58') + trait('M20 31Q32 36 45 31', '#a5512c', 3) + rect(22, 11, 20, 5, '#e08a58'),
  [Deposit.Sel]: () => cube(32, 23, 11) + cube(20, 42, 11) + cube(44, 42, 11),
  [Deposit.Pierre]: () => moellon(20, 22) + moellon(6, 40) + moellon(32, 40),
  [Deposit.Diamants]: () => taille(32, 33, 1.5, '#7fe3f5', '#d5fbff', '#35a9d0') + etincelle(52, 14, 8) + etincelle(12, 48, 6),
  [Deposit.Argent]: () => blocs('#c9d3de', '#ffffff', '#8796a8') + etincelle(48, 17, 8),
  [Deposit.Celeste]: () =>
    ellipse(32, 36, 27, 23, '#7a5cff66', SC) + poly([[48, 24], [54, 36], [49, 54], [41, 52], [43, 34]], C.celeste) + poly([[15, 28], [21, 38], [22, 53], [13, 52], [10, 39]], C.celesteClair) +
    groupe(poly(ECLAT, C.celeste) + poly([[32, 7], [32, 46], [26, 46], [22, 26]], C.celesteClair, SC) + poly(ECLAT, 'none'), 'translate(0 7)') + etincelle(52, 13, 7, '#efe8ff'),
  [Deposit.Gemmes]: () => taille(32, 20, 0.95, '#e23a4e', '#ff9aa0', '#9a1830') + taille(19, 43, 0.95, '#2fae5c', '#96ecae', '#15703a') + taille(46, 43, 0.95, '#3568e0', '#9dbdff', '#1b3a9c'),
};

export const GISEMENTS: Famille = {};
for (const [d, dessin] of Object.entries(MARQUES)) GISEMENTS[`d.${d}`] = () => document64(encre(dessin()));
