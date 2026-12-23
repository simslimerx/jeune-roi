// Icônes d'interface 'i.<nom>' : un seul objet, plein cadre, liseré clair pour ressortir
// aussi bien sur parchemin que sur fond sombre.
import { rondin, semer } from './kit';
import { C, ENCRE } from './palette';
import { SC, baton, carre, cercle, chemin, contour, decoupe, doux, eclaire, ellipse, encre, fonce, groupe, lisere, n, poly, rect, trait, vertical, type Famille, type Pt } from './outils';

const ECU = 'M10 7H54V31Q52 49 32 60Q12 49 10 31Z';
const piece = (x: number, y: number, r: number): string =>
  cercle(x, y, r, C.or) + cercle(x, y, r * 0.76, C.orClair, `stroke="${C.orSombre}" stroke-width="1.3"`) + poly([[x - r * 0.42, y + r * 0.32], [x - r * 0.48, y - r * 0.28], [x - r * 0.18, y - r * 0.02], [x, y - r * 0.44], [x + r * 0.18, y - r * 0.02], [x + r * 0.48, y - r * 0.28], [x + r * 0.42, y + r * 0.32]], C.orSombre, SC) + trait(`M${n(x - r * 0.74)} ${n(y - r * 0.42)}A${n(r * 0.86)} ${n(r * 0.86)} 0 0 1 ${n(x - r * 0.1)} ${n(y - r * 0.86)}`, '#fffbe6', 2);
const couronne = (): string => {
  const d = 'M9 48L4 18L19 30L32 8L45 30L60 18L55 48Z';
  return chemin(d, C.or) + decoupe(d, poly([[32, 8], [45, 30], [60, 18], [55, 48], [38, 48]], '#5a3208', `${SC} fill-opacity=".22"`) + trait('M9 22L13 46M31 13L25 32L21 32', '#fff6cf', 2, 'stroke-opacity=".8"')) + rect(9, 45, 46, 11, C.orSombre) + trait('M11 47.5H52', C.orClair, 1.6) +
    cercle(5, 16, 3.8, C.orClair) + cercle(32, 7, 4.2, C.orClair) + cercle(59, 16, 3.8, C.orClair) + poly([[32, 25], [38, 34], [32, 43], [26, 34]], '#c0303a') + poly([[32, 25], [32, 34], [26, 34]], '#ff9a94', SC) + [19, 32, 45].map((x, i) => cercle(x, 51, 2.6, i === 1 ? '#3aa06a' : '#4f86d8', 'stroke-width=".8"')).join('');
};
const epee = (): string =>
  poly([[-4, 6], [-4, -28], [0, -36], [4, -28], [4, 6]], C.acier, `stroke="${contour(C.acierSombre)}"`) + poly([[0, -36], [4, -28], [4, 6], [0, 6]], C.acierSombre, `${SC} fill-opacity=".7"`) + trait('M-2.2 -26V3', '#ffffff', 1.1) + rect(-10, 6, 20, 5, C.or, 'rx="2"') + rect(-2.6, 11, 5.2, 10, '#6e3a26') + trait('M-2.4 14L2.4 12.5M-2.4 18L2.4 16.5', C.orClair, 0.9) + cercle(0, 23, 3.8, C.or);

const DESSINS: Record<string, () => string> = {
  or: () => [54, 49, 44].map((y) => ellipse(41, y, 19, 7.5, C.or) + trait(`M24 ${y + 2}A19 7.5 0 0 0 58 ${y + 2}`, C.orSombre, 1)).join('') + piece(25, 25, 20),
  bois: () => { semer(1); return rondin(17, 50, 9.5, 26) + rondin(35, 55, 7.5, 18) + rondin(23, 29, 9.5, 28); },
  pierre: () => {
    const p: Pt[] = [[6, 44], [10, 24], [26, 9], [46, 13], [59, 34], [54, 52], [31, 59], [12, 55]];
    return poly(p, C.pierre) + poly([[10, 24], [26, 9], [46, 13], [31, 29]], '#ece5d4', SC) + poly([[46, 13], [59, 34], [54, 52], [36, 57], [31, 29]], C.pierreSombre, `${SC} fill-opacity=".85"`) + poly([[10, 24], [31, 29], [36, 57], [12, 55], [6, 44]], vertical([0, C.pierreClair], [1, C.pierre]), SC) + trait('M16 38l6 3l-2 6M42 26l4 7l-3 6M25 17l6 2', C.pierreSombre, 1.3) + trait('M12 25L26 11L44 14.5', '#ffffff', 1.4, 'stroke-opacity=".7"') + poly(p, 'none');
  },
  ble: () => {
    const grain = (x: number, y: number, a: number): string => groupe(ellipse(0, 0, 5, 9, '#e0aa3a') + trait('M-1.6 -5Q-2.6 0 -1 5', '#fff0b8', 1.3) + trait('M0 -9V-15', '#b98a2c', 1), `translate(${x} ${y}) rotate(${a})`);
    let s = baton('M32 62Q34 44 32 26', '#b9902f', 2.6) + chemin('M33 56Q48 52 52 38Q40 40 33 50Z', '#93a04a');
    for (const y of [43, 32, 21]) s += grain(23, y, -35) + grain(41, y, 35);
    return s + grain(32, 13, 0);
  },
  planches: () => {
    semer(4);
    const p = (x: number, y: number): string => {
      const veine = `M${x + 3} ${y + 3}Q${x + 20} ${y + 1.6} ${x + 38} ${y + 4}M${x + 8} ${y + 6}Q${x + 22} ${y + 4.6} ${x + 34} ${y + 6.4}`;
      return poly([[x, y], [x + 9, y - 8], [x + 51, y - 8], [x + 42, y]], '#e9c588') + trait(`M${x + 6} ${y - 3}H${x + 42}M${x + 12} ${y - 5.6}H${x + 46}`, '#b98a4c', 0.8) + rect(x, y, 42, 9, C.boisClair) + trait(veine, '#8c5f30', 0.9) + poly([[x + 42, y], [x + 51, y - 8], [x + 51, y + 1], [x + 42, y + 9]], C.bois);
    };
    return p(4, 49) + p(9, 34) + p(4, 19);
  },
  farine: () => chemin('M18 18Q5 34 9 51Q14 60 32 60T55 51Q59 34 46 18Z', '#dcc698') + trait('M14 36Q18 44 15 54M49 32Q44 42 49 54M24 24Q22 30 24 36', '#a98d5a', 1.4) + chemin('M17 18Q18 4 32 4T47 18Q32 25 17 18Z', '#fbf6ea') + ellipse(27, 11, 7, 3.6, '#ffffff', SC) + trait('M17 23Q32 31 47 23', '#8a5a30', 3) + trait('M46 24l5 6', '#8a5a30', 2) + trait('M32 55V37M32 44L25 38M32 44L39 38M32 51L25 45M32 51L39 45', C.orSombre, 2.6),
  pain: () => {
    const d = 'M4 38Q5 15 32 15T60 38Q60 52 48 52H16Q4 52 4 38Z';
    const e = (x: number): string => chemin(`M${x} 21Q${x + 8} 28 ${x + 5} 40Q${x - 2} 32 ${x} 21Z`, '#f5d9a0', 'stroke="#a8642a" stroke-width="1"');
    return chemin(d, '#c07a35') + decoupe(d, ellipse(26, 23, 26, 12, doux('#ffd894', 0.95)) + ellipse(34, 55, 34, 9, doux('#4a200a', 0.6))) + e(16) + e(28) + e(40) + trait('M11 46h3M20 48h2M44 47h4M53 42h2', '#f0cf9a', 1);
  },
  poisson: () => {
    const d = 'M4 33Q18 10 40 26L58 13Q54 32 59 52L40 40Q18 55 4 33Z';
    let ec = '';
    for (let x = 21; x < 40; x += 4.4) for (let y = 22; y < 44; y += 4) ec += `M${n(x)} ${y}q2.6 1.8 0 4`;
    return chemin(d, '#5e9dbd') + decoupe(d, ellipse(20, 45, 26, 9, '#e6f1ee', SC) + trait(ec, '#2f6884', 0.9) + trait('M9 27Q20 17 35 24', '#d8f2f8', 1.8, 'stroke-opacity=".9"') + trait('M45 27L55 18M45 33H56M45 38L55 47', '#2f6884', 1.2)) + chemin('M20 20Q28 8 36 18L36 23Z', '#457f9e') + trait('M17.5 23Q23 32 17.5 43', '#2b5c78', 1.8) + cercle(11.5, 30, 2.8, '#fdfaf0', 'stroke-width="1"') + cercle(11, 30, 1.2, ENCRE, SC);
  },
  fer: () => {
    const l = (x: number, y: number): string => poly([[x + 4, y], [x + 24, y], [x + 28, y + 14], [x, y + 14]], '#8a9199') + poly([[x + 4, y], [x + 10, y - 7], [x + 28, y - 7], [x + 24, y]], '#cfd6db') + poly([[x + 24, y], [x + 28, y - 7], [x + 32, y + 6], [x + 28, y + 14]], '#555c66') + trait(`M${x + 5} ${y + 2.4}L${x + 2.6} ${y + 11}M${x + 11} ${y - 5}H${x + 25}`, '#ffffff', 1.3, 'stroke-opacity=".75"') + trait(`M${x + 10} ${y + 6}h9`, '#5b626b', 1.6);
    return l(16, 17) + l(1, 42) + l(31, 42);
  },
  armes: () => groupe(epee(), 'translate(24 41) rotate(42)') + groupe(epee(), 'translate(40 41) rotate(-42)'),
  // Gourdin noueux croisé avec un épieu taillé : tout en bois, sans métal.
  armesbois: () => baton('M9 57L46 18', C.boisClair, 3.4) + poly([[59, 4], [51, 23], [41, 14]], '#f0d6a2') + trait('M54 11L47 17', '#b98a4c', 1) + trait('M40 20L44.5 24.500M38 22.500L42 26.5', '#e9dcc0', 1.8) +
    chemin('M56 59L51 61L23 30Q9 26 6 14Q8 4 18 5Q30 9 32 22L61 54Z', C.bois) + trait('M13 11Q21 13 25 22M30 30L52 54', eclaire(C.bois, 0.4), 1.6) + trait('M22 28Q14 25 11 19', fonce(C.bois, 0.45), 1.6) + [[13, 21, 2.4], [24, 13, 2.2], [18, 9, 1.6]].map(([x, y, r]) => ellipse(x!, y!, r!, r! * 0.8, C.boisSombre, 'stroke-width=".9"')).join(''),
  autorite: couronne,
  population: () => {
    const p = (x: number, y: number, t: number, c: string, ch: string): string => groupe(chemin('M-15 20Q-16 2 0 1T15 20Z', c) + trait('M-5 4L0 10L5 4', eclaire(c, 0.55), 1.8) + cercle(0, -8, 9, C.peau) + chemin('M-9.4 -7Q-10 -18.5 0 -18.500T9.4 -7Q6 -13 0 -12.500T-9.4 -7Z', ch) + trait('M-3 -7v.4M3 -7v.4', ENCRE, 2), `translate(${x} ${y}) scale(${t})`);
    return p(15, 34, 0.92, C.sinople, '#8a5a2c') + p(49, 34, 0.92, C.gueules, '#c79a4a') + p(32, 40, 1.12, C.azur, '#4a2f1c');
  },
  route: () => chemin('M14 60Q0 42 25 33T29 5H47Q62 28 43 39T50 60Z', C.parcheminSombre) + trait('M19 57Q9 43 30 35T34 8M44 57Q34 46 40 37T44 8', '#94703f', 1.6) + trait('M32 55Q22 45 35 36T39 12', '#7c5630', 3, 'stroke-dasharray="4 7"') + chemin('M52 20q-3 -8 3 -11q6 3 3 11z', C.sinople),
  armee: () => chemin(ECU, C.azur) + decoupe(ECU, rect(10, 7, 22, 54, eclaire(C.azur, 0.28), SC) + ellipse(24, 14, 22, 14, doux('#ffffff', 0.4))) + chemin(ECU, 'none', `stroke="${contour(C.or)}" stroke-width="4.6"`) + chemin(ECU, 'none', `stroke="${C.or}" stroke-width="2.6"`) + groupe(couronne(), 'translate(16 17) scale(.5)'),
  commerce: () => baton('M32 12V54', C.or, 2.6) + baton('M9 17Q32 11 55 17', C.or, 2.8) + ellipse(32, 56, 14, 4.5, C.orSombre) + cercle(32, 11, 4, C.orClair) + trait('M10 18L3 37M10 18L18 37M54 18L46 37M54 18L61 37', '#6b4a1c', 1.3) + chemin('M1 36H20Q19 48 10.5 48T1 36Z', C.or) + chemin('M44 36H63Q61 48 53.5 48T44 36Z', C.or) + ellipse(10.5, 36, 9.5, 2.4, C.orSombre, 'stroke-width=".9"') + ellipse(53.5, 36, 9.5, 2.4, C.orSombre, 'stroke-width=".9"') + [[7, 34], [13, 33.5], [10, 30.5]].map(([x, y]) => cercle(x!, y!, 3.4, C.orClair, 'stroke-width=".9"')).join('') + poly([[48, 28], [59, 28], [59, 35], [48, 35]], '#7f5a9a', 'stroke-width=".9"'),
};

export const ICONES: Famille = {};
for (const [nom, dessin] of Object.entries(DESSINS)) ICONES[`i.${nom}`] = carre(() => groupe(lisere(encre(dessin(), 1.6)), 'translate(2.6 2.6) scale(.92)'));
