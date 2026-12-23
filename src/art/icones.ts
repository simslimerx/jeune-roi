// Icônes d'interface 'i.<nom>' : un seul objet, plein cadre, contour épais (lisible à 24 px).
import { rondin } from './batiments';
import { C, ENCRE } from './palette';
import { SC, baton, cercle, chemin, document64, ellipse, encre, groupe, poly, rect, trait, type Famille, type Pt } from './outils';

const ROC: Pt[] = [[7, 42], [12, 22], [28, 9], [47, 14], [58, 33], [53, 51], [30, 57], [12, 53]];
const ECU = 'M10 8H54V31Q52 49 32 59Q12 49 10 31Z';

const DESSINS: Record<string, () => string> = {
  or: () =>
    ellipse(40, 49, 20, 9, C.orSombre) + ellipse(40, 43, 20, 9, C.or) + cercle(26, 26, 20, C.or) + cercle(26, 26, 13.5, C.orClair, `stroke="${C.orSombre}" stroke-width="2.4"`) +
    poly([[17.5, 32], [16.5, 20], [22.5, 25], [26, 17], [29.5, 25], [35.5, 20], [34.5, 32]], C.orSombre, SC),
  bois: () =>
    rect(18, 12, 38, 19, C.bois) + rect(18, 33, 40, 21, C.bois) + trait('M32 21H50M34 44H52', C.boisSombre, 2.8) + rondin(18, 21.5, 9.5) + rondin(18, 43.5, 10.5),
  pierre: () =>
    poly(ROC, C.pierre) + poly([[12, 22], [28, 9], [47, 14], [32, 28]], C.pierreClair, SC) + poly([[47, 14], [58, 33], [53, 51], [36, 55], [32, 28]], C.pierreSombre, SC) + poly(ROC, 'none'),
  ble: () => {
    const grain = (x: number, y: number, a: number): string => groupe(ellipse(0, 0, 5.5, 9, C.or), `translate(${x} ${y}) rotate(${a})`);
    let s = baton('M32 60V26', C.chaume, 3);
    for (const y of [42, 31, 20]) s += grain(23, y, -35) + grain(41, y, 35);
    return s + grain(32, 11, 0);
  },
  planches: () => {
    // Trois planches empilées en quinconce.
    const p = (x: number, y: number): string => poly([[x, y], [x + 9, y - 8], [x + 51, y - 8], [x + 42, y]], '#f2cd8e') + rect(x, y, 42, 8, C.boisClair) + poly([[x + 42, y], [x + 51, y - 8], [x + 51, y], [x + 42, y + 8]], C.bois);
    return p(4, 49) + p(9, 34) + p(4, 19);
  },
  farine: () =>
    chemin('M18 18Q6 34 10 50Q14 59 32 59T54 50Q58 34 46 18Z', '#e2cc9c') + chemin('M18 18Q20 5 32 5T46 18Q32 25 18 18Z', '#ffffff') + trait('M18 23Q32 30 46 23', C.bois, 3) +
    trait('M32 54V36M32 43L25 37M32 43L39 37M32 50L25 44M32 50L39 44', C.orSombre, 3),
  pain: () => chemin('M5 38Q6 15 32 15T59 38Q59 51 48 51H16Q5 51 5 38Z', '#c97b34') + chemin('M9 35Q12 19 32 19T54 33Q44 27 32 28T9 35Z', '#eeb566', SC) + trait('M19 24L24 38M31 22L36 37M43 25L47 37', '#fbe2ae', 4),
  poisson: () => chemin('M4 32Q18 10 40 25L58 13Q54 32 58 51L40 39Q18 54 4 32Z', '#6fb3d8') + chemin('M7 33Q20 47 38 38L36 34Q20 37 7 33Z', '#d9f0f8', SC) + cercle(16, 28, 3, '#ffffff', 'stroke-width="1.6"') + trait('M26 24Q31 32 26 40', '#2f6d95', 2.6),
  fer: () => {
    const lingot = (x: number, y: number): string => poly([[x + 4, y], [x + 24, y], [x + 28, y + 14], [x, y + 14]], '#8b949c') + poly([[x + 4, y], [x + 10, y - 7], [x + 28, y - 7], [x + 24, y]], '#d5dce1') + poly([[x + 24, y], [x + 28, y - 7], [x + 32, y + 6], [x + 28, y + 14]], '#5b636b');
    return lingot(16, 17) + lingot(1, 42) + lingot(31, 42);
  },
  armes: () => {
    const epee = poly([[-4, 6], [-4, -28], [0, -36], [4, -28], [4, 6]], C.acier) + trait('M0 -28V3', C.acierSombre, 1.8) + rect(-10, 6, 20, 5, C.or) + rect(-2.5, 11, 5, 9, C.boisSombre) + cercle(0, 21, 3.5, C.or);
    return groupe(epee, 'translate(24 41) rotate(42)') + groupe(epee, 'translate(40 41) rotate(-42)');
  },
  // Gourdin noueux croisé avec un épieu taillé : tout en bois, sans métal.
  armesbois: () =>
    baton('M10 56L46 18', C.boisClair, 4) + poly([[58, 5], [51, 23], [41, 14]], '#f7dfae') + trait('M41 20L45 24', C.blanc, 2.4) +
    chemin('M56 58L51 60L23 29Q9 25 7 14Q8 5 17 6Q29 9 31 22L60 53Z', C.bois) + trait('M14 11Q21 14 24 22', C.boisClair, 3) + cercle(13, 20, 2.6, C.boisSombre, SC) + cercle(24, 14, 2.4, C.boisSombre, SC),
  autorite: () =>
    poly([[9, 48], [4, 17], [19, 29], [32, 8], [45, 29], [60, 17], [55, 48]], C.or) + rect(9, 46, 46, 10, C.orSombre) + cercle(5, 16, 3.6, C.orClair) + cercle(32, 8, 4, C.orClair) + cercle(59, 16, 3.6, C.orClair) +
    poly([[32, 26], [38, 34], [32, 42], [26, 34]], C.gueules) + cercle(19, 51, 2.2, C.orClair, SC) + cercle(32, 51, 2.2, C.orClair, SC) + cercle(45, 51, 2.2, C.orClair, SC),
  route: () => chemin('M16 59Q2 42 26 33T30 6H46Q60 28 42 39T48 59Z', C.parcheminSombre) + trait('M32 54Q22 45 35 36T39 12', C.bois, 3.6, 'stroke-dasharray="5 7"'),
  armee: () => chemin(ECU, C.azur) + chemin('M32 8V59Q12 49 10 31V8Z', C.azurClair, SC) + chemin(ECU, 'none') + poly([[20, 40], [17, 20], [26, 28], [32, 16], [38, 28], [47, 20], [44, 40]], C.or),
  commerce: () =>
    baton('M32 11V55', C.bois, 3) + baton('M10 16H54', C.or, 3) + baton('M20 56H44', C.bois, 3) + trait('M11 17L4 37M11 17L18 37M53 17L46 37M53 17L60 37', ENCRE, 1.8) +
    chemin('M2 37H20Q18 48 11 48T2 37Z', C.or) + chemin('M44 37H62Q60 48 53 48T44 37Z', C.or),
};

export const ICONES: Famille = {};
for (const [nom, dessin] of Object.entries(DESSINS)) ICONES[`i.${nom}`] = () => document64(encre(dessin(), 3));
