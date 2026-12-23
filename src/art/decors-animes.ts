// Décors 'x.*' posés par la carte : fumée, charrette, marcheur, drapeau, pion de troupe.
import { chariot, drapeau } from './kit';
import { C, ENCRE } from './palette';
import { SC, baton, carre, cercle, chemin, contour, doux, eclaire, ellipse, encre, fonce, groupe, horizontal, image, n, ombreSol, trait, type Famille } from './outils';
import { UNITES } from './unites';
import { bete } from './decors';

/** Volute qui gonfle et se défait, 4 images. */
const fumee = (i: number): string => {
  const f = i / 3;
  const b = (x: number, y: number, r: number, o: number): string => cercle(x, y, r, doux('#f1ebdf', o));
  return b(32, 50 - f * 3, 9 + f * 3, 0.95 - f * 0.2) + b(29 + i * 2, 38 - f * 3, 11 + f * 4, 0.85 - f * 0.2) + b(37 + i * 1.5, 27 - f * 4, 11 + f * 5, 0.7 - f * 0.18) + b(31 + i * 3, 16 - f * 2, 8 + f * 6, 0.5 - f * 0.12) + cercle(28 + i * 2, 35 - f * 3, 5, doux('#ffffff', 0.7 - f * 0.2));
};

/** Étendard battant, 4 images d'un même cycle ; hampe au pied (14, 62). */
const etendard = (i: number): string => {
  const p = (i * Math.PI) / 2;
  const y = (x: number): number => 14 + Math.sin(x / 7 - p) * (x - 15) * 0.09;
  let haut = '', bas = '';
  for (let x = 15; x <= 55; x += 5) { haut += `${x === 15 ? 'M' : 'L'}${x} ${n(y(x))}`; bas = `L${x} ${n(y(x) + 22 - (x - 15) * 0.05)}` + bas; }
  const plis: [number, string][] = [0, 0.25, 0.5, 0.75, 1].map((k) => [k, Math.cos((15 + k * 40) / 7 - p) > 0 ? eclaire(C.azur, 0.24) : fonce(C.azur, 0.24)]);
  return ombreSol(16, 62, 7, 2, 0.5) + chemin(haut + bas + 'Z', horizontal(...plis), `stroke="${contour(C.azur)}" stroke-width="1.2" stroke-linejoin="round"`) + trait(Array.from({ length: 9 }, (_, k) => `${k ? 'L' : 'M'}${15 + k * 5} ${n(y(15 + k * 5) + 2.4)}`).join(''), C.or, 1.8) + cercle(33, y(33) + 11.5, 5, C.or, 'stroke-width="1"') + cercle(33, y(33) + 11.5, 2, C.azur, SC) + baton('M14 62V8', C.bois, 2) + cercle(14, 6, 2.6, C.or, 'stroke-width=".9"');
};

/** Charrette tirée par un cheval, tournée vers l'est. */
const charrette = (): string =>
  groupe(chariot(0, 0, 1.05, chemin('M-10 -4Q-9 -13 -3 -12Q0 -16 5 -12Q11 -12 10 -4Z', '#d9c69a', 'stroke-width=".9"') + trait('M-5 -11.4L-5.6 -5M3 -12L4 -5', '#a48a5a', 0.9) + cercle(-1, -8, 3, '#b5563c', 'stroke-width=".7"')), 'translate(22 50) scale(-1 1)') + bete(52, 57, 0.86, '#94603a', 'cheval', true, trait('M8 -13L16 -11', '#5a3b22', 1.6) + chemin('M-8 -17Q0 -14 7 -17L7.6 -11Q0 -9 -8 -11Z', C.gueules, 'stroke-width=".8"'));

/** Colporteur en marche vers l'est, balluchon à l'épaule. */
const marcheur = (): string =>
  ombreSol(32, 58, 12, 3.4, 0.6) + encre(
    trait('M31 44L25 56M33 44L40 55', contour('#6d4c30'), 6.4) + trait('M31 44L25 56M33 44L40 55', '#7d5836', 4.4) + trait('M24 57h5M39 56.4h5', '#3a2418', 3.4) + baton('M46 58L44 26', C.boisClair, 1.6) + baton('M18 34L38 24', C.bois, 1.6) + cercle(16.5, 38, 7, '#b5563c') + trait('M12 36Q16 40 21 37', '#7c2f1e', 1) +
    chemin('M25 27Q32 23 39 27L42 47Q32 51 23 47Z', '#6f8f4a') + trait('M30 32L29 47M36 31L38 46', fonce('#6f8f4a', 0.4), 1) + trait('M24 41Q32 44 41 41', '#4a3020', 2.2) + trait('M37 29L44 36', contour('#6f8f4a'), 5.4) + trait('M37 29L44 36', '#6f8f4a', 3.6) + cercle(44.6, 36.6, 2.4, C.peau, 'stroke-width=".8"') +
    cercle(33, 18, 7.4, C.peau) + trait('M36 17.6v.8', ENCRE, 1.8) + chemin('M21 15Q33 9 45 14Q44 17.6 33 16T21 15Z', '#c9a04e') + chemin('M26 14Q27 5 33 5T40 13Q33 11 26 14Z', '#c9a04e') + trait('M26.6 13Q33 10.4 40 12.4', '#8a5a2a', 1.4));

/** Pion de troupe : trois lanciers sous l'étendard. */
const troupe = (): string => {
  const s = UNITES['u.lancier.0.2']!.dessin;
  const p = (x: number, y: number, t: number): string => groupe(s(), `translate(${n(x)} ${n(y)}) scale(${t})`);
  return ellipse(40, 66, 38, 11, doux('#1c1420', 0.65)) + p(3, 18, 0.62) + p(37, 18, 0.62) + drapeau(40, 58, 50, C.azur, 1.7) + p(18, 26, 0.72);
};

export const DECORS: Famille = { 'x.charrette': image(76, 64, charrette, 38, 60), 'x.marcheur': carre(marcheur), 'x.troupe': image(80, 80, troupe, 40, 76) };
for (let i = 0; i < 4; i++) {
  DECORS[`x.fumee.${i}`] = carre(() => fumee(i));
  DECORS[`x.drapeau.${i}`] = image(64, 64, () => etendard(i), 14, 62);
}
