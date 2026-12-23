// Bâtiments 'b.<id>' : vue de trois quarts haut, lumière à gauche, contour d'encre,
// une silhouette et une couleur dominante par bâtiment.
import { C, ENCRE } from './palette';
import { SC, baton, cercle, chemin, document64, ellipse, encre, groupe, n, poly, rect, trait, type Famille, type Pt } from './outils';

const OMBRE = '#00000030';

/** Terre battue claire sous chaque bâtiment : le détache de tous les terrains. */
export const socle = (couleur: string = C.parcheminSombre): string =>
  chemin('M4 45C3 33 14 27 32 27S61 33 60 46S47 61 32 61S5 57 4 45Z', couleur);

/**
 * Maison à pignon : façade en bas à gauche, toit qui fuit vers la droite.
 * (x, y) = coin bas gauche ; a = largeur de façade ; b = longueur ; h = mur ; p = pignon.
 */
export function maison(x: number, y: number, a: number, b: number, h: number, p: number, mur: string, toit: string, rive: string): string {
  const f = b * 0.3;
  const m = x + a / 2;
  const cote: Pt[] = [[x + a, y], [x + a + b, y - f], [x + a + b, y - f - h], [x + a, y - h]];
  return (
    poly(cote, mur) + poly(cote, OMBRE, SC) +
    poly([[x, y], [x + a, y], [x + a, y - h], [m, y - h - p], [x, y - h]], mur) +
    poly([[m, y - h - p - 1], [m + b, y - f - h - p - 1], [x + a + b + 2, y - f - h + 1.5], [x + a + 2, y - h + 1.5]], toit) +
    trait(`M${n(m + 2)} ${n(y - h - p + 2)}L${n(m + b - 1)} ${n(y - f - h - p + 2)}`, '#ffffff66', 1.8) +
    baton(`M${n(x - 1.5)} ${n(y - h + 1.5)}L${n(m)} ${n(y - h - p - 1)}L${n(x + a + 1.5)} ${n(y - h + 1.5)}`, rive, 1.8)
  );
}

/** Tour ronde coiffée d'un cône. (x, y) = centre de la base, l = demi-largeur. */
export function tour(x: number, y: number, l: number, h: number, ht: number, mur: string, toit: string): string {
  return (
    chemin(`M${n(x - l)} ${n(y - h)}V${n(y)}Q${n(x)} ${n(y + l * 0.7)} ${n(x + l)} ${n(y)}V${n(y - h)}Z`, mur) +
    chemin(`M${n(x + l * 0.3)} ${n(y - h)}V${n(y + l * 0.2)}L${n(x + l - 1)} ${n(y - 0.5)}V${n(y - h)}Z`, OMBRE, SC) +
    chemin(`M${n(x - l - 2)} ${n(y - h)}L${n(x)} ${n(y - h - ht)}L${n(x + l + 2)} ${n(y - h)}Q${n(x)} ${n(y - h + l * 0.8)} ${n(x - l - 2)} ${n(y - h)}Z`, toit) +
    trait(`M${n(x - l * 0.6)} ${n(y - h - 1)}L${n(x - 0.6)} ${n(y - h - ht + 4)}`, '#ffffff70', 1.8)
  );
}

/** Mur crénelé vu de face ; (x, y) = coin haut gauche du mur, merlons au-dessus. */
export function creneaux(x: number, y: number, l: number, h: number, nb: number, mur: string): string {
  const m = l / (nb * 2 - 1);
  let d = `M${n(x)} ${n(y + h)}V${n(y - 4)}`;
  for (let i = 0; i < nb; i++) d += `H${n(x + (2 * i + 1) * m)}` + (i < nb - 1 ? `v4H${n(x + (2 * i + 2) * m)}v-4` : '');
  return chemin(d + `V${n(y + h)}Z`, mur);
}

/** Drapeau flottant vers la droite ; (x, y) = pied de la hampe. */
export const drapeau = (x: number, y: number, h: number, couleur: string, t = 1): string =>
  trait(`M${n(x)} ${n(y)}V${n(y - h)}`, ENCRE, 2.4) +
  chemin(`M${n(x)} ${n(y - h)}q${n(4 * t)} ${n(-2.5 * t)} ${n(7 * t)} 0t${n(6 * t)} 0v${n(7 * t)}q${n(-3 * t)} ${n(2 * t)} ${n(-6 * t)} 0t${n(-7 * t)} 0z`, couleur);

/** Porte voûtée ; (x, y) = milieu du seuil. */
export const porte = (x: number, y: number, l: number, h: number, c = '#4a2c17'): string =>
  chemin(`M${n(x - l / 2)} ${n(y)}V${n(y - h + l / 2)}a${n(l / 2)} ${n(l / 2)} 0 0 1 ${n(l)} 0V${n(y)}Z`, c);

/** Bout de rondin. */
export const rondin = (x: number, y: number, r: number): string =>
  cercle(x, y, r, C.boisClair) + cercle(x, y, r * 0.42, 'none', `stroke="${C.bois}" stroke-width="1.5"`);

function chateau(): string {
  return socle() + encre(
    drapeau(32, 12, 9, C.or) +
    // Donjon.
    rect(22, 16, 20, 30, C.pierreClair) + rect(35, 16, 6, 30, OMBRE, SC) + creneaux(20, 16, 24, 5, 4, C.pierreClair) +
    rect(30, 25, 4, 6, '#2c3a55', 'stroke-width="1.4"') +
    // Courtine et tours.
    creneaux(12, 41, 40, 16, 6, C.pierre) + porte(32, 57, 11, 13) +
    tour(12, 54, 7, 22, 17, C.pierreClair, C.azur) + tour(52, 54, 7, 22, 17, C.pierreClair, C.azur) +
    rect(10.5, 40, 3, 6, '#2c3a55', SC) + rect(50.5, 40, 3, 6, '#2c3a55', SC),
  );
}

function bucheron(): string {
  return socle() + encre(
    // Pile de rondins.
    rondin(11, 53, 6.5) + rondin(24, 53, 6.5) + rondin(17.5, 42, 6.5) +
    // Souche et hache plantée.
    chemin('M35 43V56Q46 63 58 56V43Z', C.bois) + ellipse(46.5, 43, 11.5, 5.5, C.boisClair) + ellipse(46.5, 43, 5.5, 2.4, 'none', `stroke="${C.bois}" stroke-width="1.5"`) +
    baton('M46 38L22 8', C.boisClair, 3.6) +
    chemin('M41 40L31 27Q43 19 55 23Q56 36 48 44Z', C.acier) + trait('M53 25.5Q53.5 34 47.5 41', '#ffffff', 2.4),
  );
}

function scierie(): string {
  const dents: Pt[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    const l = i % 2 ? 14 : 19;
    dents.push([32 + Math.cos(a) * l, 24 + Math.sin(a) * l]);
  }
  return socle() + encre(
    poly(dents, C.acier) + cercle(32, 24, 8, C.acierSombre, 'stroke-width="1.6"') + cercle(32, 24, 2.6, ENCRE, SC) +
    trait('M21 20Q23 14 29 12', '#ffffff', 2.4) +
    // Tronc qui passe dans la lame, planches empilées devant.
    rect(33, 30, 22, 12, C.bois) + rondin(55, 36, 6) + rect(6, 32, 25, 8, C.boisClair) +
    rect(5, 41, 54, 5, C.boisSombre) +
    poly([[11, 47], [53, 47], [58, 52], [6, 52]], '#efc47f') + rect(6, 52, 52, 4.5, C.boisClair) + rect(6, 56.5, 52, 4, '#c98f4b'),
  );
}

function ferme(): string {
  const champ: Pt[] = [[12, 44], [52, 44], [61, 61], [3, 61]];
  let sillons = '';
  for (let i = 0; i < 5; i++) sillons += trait(`M${n(10 + i * 11)} 60L${n(16 + i * 8)} 45`, C.chaumeSombre, 2.8);
  return socle() + encre(
    poly(champ, '#f2cb4e') + sillons + poly(champ, 'none') +
    // Grange rouge à grande porte blanche.
    maison(9, 45, 25, 20, 15, 12, C.tuile, '#8a5a33', '#f7e6c0') +
    rect(15.5, 32, 12, 13, C.blanc) + trait('M16 33L27 44M27 33L16 44', C.tuileSombre, 2) + cercle(21.5, 25, 2.5, '#4a2c17', SC),
  );
}

/** angle en degrés : les images d'animation ne changent que les ailes. */
function moulin(angle: number): string {
  const aile = poly([[1.5, -4], [9, -6], [9, -25], [1.5, -25]], C.blanc) + trait('M1.5 -12H9M1.5 -18.500H9', C.boisSombre, 1.5) + trait('M0 0V-26', C.boisSombre, 3);
  let ailes = '';
  for (let i = 0; i < 4; i++) ailes += groupe(aile, `rotate(${n(i * 90 + angle)})`);
  return socle() + encre(
    chemin('M22 26L17 57Q32 64 47 57L42 26Z', '#ecd9b2') + chemin('M36 26L39 59.500L46 56.500L41.5 26Z', OMBRE, SC) +
    porte(31, 60, 9, 13) + chemin('M19 27Q20 11 32 9Q44 11 45 27Q32 33 19 27Z', C.tuile) +
    groupe(ailes, 'translate(32 27)') + cercle(32, 27, 3.4, C.or),
  );
}

function port(): string {
  return encre(
    // Bassin.
    chemin('M3 38Q14 33 32 34T61 38V52Q58 62 32 62T3 52Z', C.eau) +
    trait('M6 55q3 -4 6 0M46 60q4 -3 8 -1', C.eauClair, 2.2) +
    // Quai et entrepôt au toit bleu.
    poly([[3, 32], [61, 32], [61, 41], [3, 41]], C.pierre) +
    maison(5, 34, 19, 14, 11, 9, C.blanc, C.azur, C.azurClair) + porte(14.5, 34, 8, 10) +
    // Ponton.
    poly([[17, 38], [28, 38], [30, 60], [15, 60]], C.boisClair) + trait('M17 44H28.5M16.5 50H29M16 56H29.5', C.bois, 1.8) +
    // Voilier à quai.
    baton('M47 49V8', C.bois, 2.4) + chemin('M50 11Q62 24 60 41H50Z', C.blanc) + chemin('M44 17Q36 28 35 41H44Z', C.gueulesClair) +
    chemin('M33 46H61Q59 57 52 57H42Q35 57 33 46Z', C.bois) + trait('M37 50H57', C.boisClair, 2),
  );
}

const MOULIN_IMAGES = 4;

export const BATIMENTS: Famille = {
  'b.chateau': () => document64(chateau()),
  'b.bucheron': () => document64(bucheron()),
  'b.scierie': () => document64(scierie()),
  'b.ferme': () => document64(ferme()),
  'b.moulin': () => document64(moulin(20)),
  'b.port': () => document64(port()),
};
// Un quart de tour suffit : les quatre ailes sont identiques.
for (let i = 0; i < MOULIN_IMAGES; i++) BATIMENTS[`b.moulin.${i}`] = () => document64(moulin(20 + (i * 90) / MOULIN_IMAGES));
