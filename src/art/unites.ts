// Unités 'u.<unit>.<camp>.<n>' et bateaux 'n.<ship>'.
// Fantassins : 64 × 72, ancrés aux pieds. Cavaliers et engins : 84 de large.
// Bateaux : ancrés en leur centre, pour pivoter selon le cap.
import type { UnitId } from '../contracts';
import { catapulte } from './decors';
import { couronne } from './icones';
import { C, ENCRE } from './palette';
import { SC, baton, cercle, chemin, contour, decoupe, doux, eclaire, ellipse, encre, fonce, groupe, horizontal, image, n, ombreSol, poly, rect, trait, vertical, type Famille } from './outils';

interface Livree { tissu: string; clair: string; marque: string }
/** camp 0 = joueur (azur et or), 1 = ennemi (gueules et noir). */
const LIVREES: readonly Livree[] = [
  { tissu: C.azur, clair: C.azurClair, marque: C.or },
  { tissu: C.gueules, clair: C.gueulesClair, marque: '#3a3034' },
];

interface Equipement {
  metal: string;
  hampe: string;
  /** Rives et ornements. */
  orne: string;
  torse: 'drap' | 'mailles' | 'cuir' | 'plates';
  coiffe: 'drap' | 'chapel' | 'cuir' | 'heaume' | 'ailes' | 'pointe';
  /** Lames moirées (Damas). */
  moire: boolean;
  lueur: boolean;
}
/** Apparence par niveau d'armes : bois, fer, cuir, acier, argent, Damas, fer céleste. */
const EQUIPEMENTS: readonly Equipement[] = [
  { metal: '#dcbd8a', hampe: C.bois, orne: '#d0ae74', torse: 'drap', coiffe: 'drap', moire: false, lueur: false },
  { metal: '#98a1a9', hampe: C.boisClair, orne: '#6f757c', torse: 'mailles', coiffe: 'chapel', moire: false, lueur: false },
  { metal: '#a8683a', hampe: C.boisClair, orne: '#d9b070', torse: 'cuir', coiffe: 'cuir', moire: false, lueur: false },
  { metal: '#6f9cc6', hampe: C.boisSombre, orne: '#c5dcf0', torse: 'plates', coiffe: 'heaume', moire: false, lueur: false },
  { metal: '#e4ebf3', hampe: '#8a3a34', orne: C.or, torse: 'plates', coiffe: 'ailes', moire: false, lueur: false },
  { metal: '#555d6e', hampe: '#2e2630', orne: C.or, torse: 'plates', coiffe: 'pointe', moire: true, lueur: false },
  { metal: '#a48cf5', hampe: '#43327e', orne: '#efe9ff', torse: 'plates', coiffe: 'pointe', moire: false, lueur: true },
];
/** Pointes et lames : le cuir garde un fer d'arme. */
const fer = (e: Equipement): string => (e.torse === 'cuir' ? '#aab3bb' : e.metal);
const moires = (x: number, y: number, l: number, nb: number, pas: number): string => {
  let d = '';
  for (let i = 0; i < nb; i++) d += `M${n(x)} ${n(y + i * pas)}q${n(l / 4)} ${n(-pas * 0.7)} ${n(l / 2)} 0t${n(l / 2)} 0`;
  return trait(d, '#dfe6ee', 0.8);
};

const halo = (e: Equipement, x: number, y: number, r: number): string => (e.lueur ? cercle(x, y, r, doux('#8f74ff', 0.9)) : '');

const TUNIQUE = 'M23 30Q32 26 41 30L46 54Q32 58 18 54Z';
function torse(l: Livree, e: Equipement): string {
  let s = chemin(TUNIQUE, l.tissu) + trait('M26 44L24 54M32 45V56M38 44L41 54', fonce(l.tissu, 0.4), 1) + trait('M28.5 45L27.5 53', eclaire(l.tissu, 0.35), 0.8) + trait('M18.6 53Q32 57 45.4 53', l.marque, 1.8);
  const haut = 'M22.5 30.500Q32 26 41.5 30.500L43 43H21Z';
  if (e.torse === 'drap') s += chemin('M24 30L32 40L40 30L42 42H22Z', '#a98a5c', 'stroke-width=".9"') + trait('M29 37L35 37M30 40H34', '#6b4c2a', 0.8);
  if (e.torse === 'mailles') {
    let m = '';
    for (let y = 29; y < 44; y += 2.2) for (let x = 21 + (Math.round(y) % 2); x < 44; x += 2.4) m += `M${n(x)} ${n(y)}q.7 1 1.4 0`;
    s += chemin(haut, e.metal) + decoupe(haut, trait(m, '#4c545c', 0.7)) + chemin('M27.5 29H36.5L37.5 44H26.5Z', l.tissu, 'stroke-width=".9"') + cercle(32, 36, 2.6, l.marque, 'stroke-width=".7"');
  }
  if (e.torse === 'cuir')
    s += chemin(haut, e.metal) + trait('M32 28.5V43M24 36.5Q32 39.5 40 36.5', fonce(e.metal, 0.45), 1) + trait('M25 32h.1M28.5 33h.1M35.5 33h.1M39 32h.1M24 40h.1M28 41h.1M36 41h.1M40 40h.1', e.orne, 1.7) + chemin('M20 43L18.5 50L24 51L26 44L32 45L38 44L40 51L45.5 50L44 43Z', fonce(e.metal, 0.15), 'stroke-width=".8"');
  if (e.torse === 'plates')
    s += chemin(haut, e.metal) + (e.moire ? decoupe(haut, moires(20, 31, 24, 6, 2.4)) : '') + trait('M32 28V43M24 36Q32 40 40 36', e.orne, 1.1) + trait('M26 31Q25 36 25.5 40', '#ffffff', 1.4, 'stroke-opacity=".8"') + [22, 42].map((x) => ellipse(x, 31.5, 4.6, 3.8, e.metal, 'stroke-width=".9"') + trait(`M${x - 3.6} 33.4Q${x} 36 ${x + 3.6} 33.4`, e.orne, 1)).join('') + cercle(32, 34, 2, e.lueur ? '#f2ecff' : l.marque, 'stroke-width=".6"');
  return s + rect(20.6, 42, 22.8, 3.4, C.boisSombre, 'stroke-width=".8"') + rect(30.2, 41.6, 3.8, 4.2, C.or, 'stroke-width=".7"');
}
const jambes = (e: Equipement): string => {
  const j = (x: number): string => chemin(`M${x} 50H${x + 6.6}L${x + 6.4} 62Q${x + 9} 64.5 ${x + 8} 67H${x - 0.6}L${x} 60Z`, e.torse === 'plates' ? e.metal : e.torse === 'cuir' ? '#7a4a28' : '#6d4c30') + trait(`M${x + 0.6} 60H${x + 6}`, e.torse === 'mailles' ? '#3f2a1a' : e.orne, 1.3);
  return j(33.4) + j(23.4);
};
const tete = (x = 32, y = 20): string =>
  groupe(cercle(0, 0, 7.6, C.peau) + chemin('M-7 -1Q-7.5 7 0 7.500Q3 7.5 5 5Q0 5 -3 2Q-5 0 -7 -1Z', '#8a5a34', `${SC} fill-opacity=".35"`) + trait('M-3 .6V1.4M2.8 .6V1.4', ENCRE, 1.7) + trait('M-1.4 4.4Q.4 5 2 4.2', '#8c4a34', 0.8) + cercle(4.6, 2.6, 1.5, '#d98868', `${SC} fill-opacity=".6"`), `translate(${x} ${y})`);

/** Coiffe selon l'équipement ; `simple` = coiffe du niveau rustique. */
function casque(e: Equipement, l: Livree, simple: string, x = 32, y = 20): string {
  const dome = chemin('M-8.6 -1Q-9 -11 0 -12Q9 -11 8.6 -1Z', e.metal) + (e.moire ? decoupe('M-8.6 -1Q-9 -11 0 -12Q9 -11 8.6 -1Z', moires(-9, -9, 18, 4, 2.4)) : '') + trait('M-5 -8Q-3 -10.4 0 -10.6', '#ffffff', 1.4, 'stroke-opacity=".85"');
  const joues = chemin('M-8.6 -2Q-9 6 -5 7L-3.5 1L0 -1L3.5 1L5 7Q9 6 8.6 -2Z', e.metal) + trait('M-8 -2.4Q0 -4.6 8 -2.4', e.orne, 1.3);
  const plumet = chemin('M0 -11Q5 -18 -4 -18.6Q-10 -18 -13 -10Q-7 -14 0 -11Z', l.tissu);
  const formes: Record<Equipement['coiffe'], () => string> = {
    drap: () => simple,
    chapel: () => dome + chemin('M-12.5 -1Q0 -5 12.5 -1Q12 1.5 0 0Q-12 1.5 -12.5 -1Z', e.metal) + trait('M0 -12V-2', contour(e.metal), 0.8),
    cuir: () => dome + trait('M-8.4 -2Q0 -5 8.4 -2', e.orne, 2) + trait('M0 -12V-4', e.orne, 1.8) + chemin('M-8.6 -1Q-10 5 -7.4 6L-5.4 0ZM8.6 -1Q10 5 7.4 6L5.4 0Z', fonce(e.metal, 0.2), 'stroke-width=".8"'),
    // Heaume fermé : seule la fente de vue reste.
    heaume: () => chemin('M-8.8 -3Q-9 -12 0 -12.4Q9 -12 8.8 -3V6Q4 9.4 0 9.4T-8.8 6Z', e.metal) + rect(-7.4, -2.4, 14.8, 3, '#16121a', SC) + trait('M0 -12V-3M0 1.4V9', contour(e.metal), 0.9) + trait('M-4 3.6v3M-2 4v3M2 4v3M4 3.6v3', '#16121a', 0.8) + trait('M-6 -6Q-5 -10 -1.6 -10.6', '#ffffff', 1.4, 'stroke-opacity=".85"') + plumet,
    ailes: () => dome + joues + [-1, 1].map((k) => chemin(`M${k * 8} -4Q${k * 15} -8 ${k * 14} -17Q${k * 10} -15 ${k * 7.4} -9Z`, '#f7f3e6', 'stroke="#8a7f68" stroke-width=".8"') + trait(`M${k * 9} -7L${k * 13} -14M${k * 8.4} -5L${k * 13} -10`, '#b9ad90', 0.7)).join('') + cercle(0, -8, 1.8, l.tissu, 'stroke-width=".6"'),
    pointe: () => dome + joues + poly([[-2.4, -11.4], [0, -18.5], [2.4, -11.4]], e.lueur ? '#efe9ff' : e.orne, 'stroke-width=".8"') + (e.lueur ? plumet + poly([[-1.8, -5], [0, -8], [1.8, -5], [0, -2]], '#efe9ff', 'stroke-width=".7"') : chemin('M-9 -5Q-14 2 -11 9L-7 6Z', l.tissu, 'stroke-width=".8"')),
  };
  return groupe(formes[e.coiffe](), `translate(${x} ${y})`);
}
const bonnet = (l: Livree): string => chemin('M-8.4 -1.5Q-9 -11 1 -11.5Q9 -11 8.4 -1.5Q0 -5 -8.4 -1.5Z', l.clair) + trait('M-8 -2.4Q0 -5.6 8 -2.4', fonce(l.clair, 0.35), 1.6);

const main = (x: number, y: number): string => cercle(x, y, 2.9, C.peau, 'stroke-width=".9"');
const manche = (d: string, l: Livree): string => trait(d, contour(l.tissu), 8) + trait(d, l.tissu, 6.2) + trait(d, eclaire(l.tissu, 0.3), 1.6, 'transform="translate(-1.2 -1.2)"');

function lancier(l: Livree, e: Equipement): string {
  const drap = e.torse === 'drap';
  const ecu = 'M8 33Q18.5 29.5 29 33V43Q28.5 54 18.5 59Q8.5 54 8 43Z';
  const lance = baton('M50 68V14', e.hampe, 2) + (drap ? poly([[50, 1], [52.6, 16], [47.4, 16]], e.metal, 'stroke-width=".9"') + trait('M47.6 17.500H52.400M47.6 19.500H52.4', '#e9dcc0', 1) : poly([[50, 0], [54.6, 10], [50, 18], [45.4, 10]], fer(e), 'stroke-width=".9"') + (e.moire ? moires(47, 7, 6, 4, 2.4) : trait('M50 2V16', '#ffffff', 0.8, 'stroke-opacity=".7"')) + chemin('M50.8 19Q58 18 61 22L56 24L60 28Q54 28 50.8 26Z', l.clair, 'stroke-width=".8"'));
  const bouclier = drap
    ? cercle(18.5, 45, 11.5, C.boisClair) + trait('M12.5 35.500V54.500M18.5 34V56M24.5 35.500V54.5', fonce(C.boisClair, 0.45), 0.8) + decoupe('M7 41H30V49H7Z', cercle(18.5, 45, 11, l.clair, SC)) + cercle(18.5, 45, 11.5, 'none', `stroke="${contour(C.bois)}" stroke-width="1.8"`) + cercle(18.5, 45, 3.2, C.boisSombre, 'stroke-width=".8"') + trait('M10 39Q12.5 35 17 34.6', '#fff3cf', 1, 'stroke-opacity=".6"')
    : e.torse === 'cuir'
      ? cercle(18.5, 45, 12.5, e.metal) + cercle(18.5, 45, 9.6, l.clair, 'stroke-width=".9"') + trait('M18.5 35.4V54.6M9 45H28', l.marque, 2.4) + trait('M18.5 34h.1M26 37h.1M29.5 45h.1M26 53h.1M18.5 56h.1M11 53h.1M7.5 45h.1M11 37h.1', e.orne, 1.8) + cercle(18.5, 45, 3.2, '#aab3bb', 'stroke-width=".8"')
      : chemin(ecu, l.clair) + decoupe(ecu, rect(0, 28, 18.5, 34, e.torse === 'plates' && !e.lueur ? e.metal : l.marque, SC) + (e.moire ? moires(7, 36, 12, 9, 2.4) : '') + rect(0, 28, 36, 34, vertical([0, '#ffffff', 0.25], [0.5, '#ffffff', 0], [1, '#1a1020', 0.3]), SC)) + chemin(ecu, 'none', `stroke="${contour(e.metal)}" stroke-width="2.8"`) + chemin(ecu, 'none', `stroke="${e.torse === 'plates' ? e.orne : e.metal}" stroke-width="1.4"`) + (e.lueur ? poly([[18.5, 37], [22, 44], [18.5, 51], [15, 44]], '#efe9ff', 'stroke-width=".7"') : cercle(18.5, 43, 2.8, e.torse === 'plates' ? e.orne : e.metal, 'stroke-width=".7"'));
  return ombreSol(32, 67, 20, 4, 0.6) + halo(e, 32, 36, 32) + encre(jambes(e) + manche('M41 33Q47 36 49 40', l) + torse(l, e) + tete() + casque(e, l, bonnet(l)) + lance + main(50, 41) + bouclier);
}

function archer(l: Livree, e: Equipement): string {
  const capuche = chemin('M-9.5 5Q-11 -12 1 -13Q10 -11 9.5 5Q8 9 5 9Q8 -4 0 -6Q-7 -5 -5 9Q-9 8 -9.5 5Z', l.clair) + trait('M-6.5 -5Q-3 -10 2 -10.5', eclaire(l.clair, 0.45), 1);
  return ombreSol(32, 67, 20, 4, 0.6) + halo(e, 34, 36, 32) + encre(
    // Carquois.
    poly([[14, 28], [20, 25], [26, 44], [19, 47]], C.bois) + trait('M15 27L12 18M18 25L16 16', '#e9dcc0', 1.4) + trait('M12 18l-1.6 -3M16 16l-1 -3.4', l.marque, 2.6) +
    jambes(e) + torse(l, e) + trait('M22 30L42 42', C.boisSombre, 2) + tete() + (e.torse === 'drap' ? groupe(capuche, 'translate(32 20)') : casque(e, l, '')) +
    // Arc bandé, corde, flèche.
    baton('M46 9Q50 13 52 22Q55 36 52 50Q50 58 46 62', e.hampe, 2.2) + (e.torse === 'plates' ? trait('M46.6 12L49 15M46.6 59L49 56M51.4 34V38', e.orne, 2.6) : '') + trait('M46 9L35 36L46 62', '#f3ead2', 0.8) + trait('M34 36H61', ENCRE, 2) + trait('M34 36H60', C.boisClair, 0.9) + poly([[57, 32.5], [64, 36], [57, 39.5]], fer(e), 'stroke-width=".8"') +
    manche('M40 33Q46 35 50 36', l) + main(52.5, 36) + manche('M25 33Q26 39 33 37', l) + main(35, 36),
  );
}

function cavalier(l: Livree, e: Equipement): string {
  const robe = '#94603a', crin = '#33221a';
  const drap = e.torse === 'drap';
  const corps = 'M13 45Q18 39 32 42H46Q53 40 56 27L58 17L62 14L63.5 20Q72 25 76 35Q77 39 73.5 40.500L65 38.500Q61 52 57 58Q44 63 24 60Q12 58 13 45Z';
  const jambe = (x: number, d: number, c: string): string => chemin(`M${x} 54H${x + 7}L${x + 5.6 + d} 65L${x + 6 + d} 74H${x + 1.4 + d}L${x + 1 + d} 65Z`, c) + rect(x + 1 + d, 73, 5.4, 3, '#2a1c16', 'stroke-width=".7"');
  const drapH = 'M22 43Q34 46 47 42L50 59Q35 65 19 59Z';
  return ombreSol(42, 75, 32, 4.5, 0.6) + halo(e, 42, 38, 38) + encre(
    trait('M14 45Q6 50 8 64', crin, 5.5) + trait('M13 46Q7 52 8.4 61', '#5d4030', 1.4) +
    jambe(26, -3, fonce(robe, 0.3)) + jambe(46, 4, fonce(robe, 0.3)) + jambe(17, -1, robe) + jambe(52, 1, robe) +
    chemin(corps, robe) + chemin('M17 57Q34 62 56 57Q60 52 63 44Q52 56 36 55T17 57Z', '#3a2016', `${SC} fill-opacity=".35"`) + trait('M20 46Q30 43 42 45', '#dba878', 1.6, 'stroke-opacity=".7"') +
    (e.torse === 'plates' || e.torse === 'cuir' ? chemin('M60 17Q69 22 74 34L67 36Q61 28 58 24Z', e.metal, 'stroke-width=".9"') + trait('M62 20Q69 25 72 34', e.orne, 1) : '') +
    chemin('M59 15Q50 20 49 31Q48 38 45 42Q51 41 54 34Q55 24 61 18Z', crin) + cercle(66, 27, 1.2, ENCRE, SC) + trait('M61 36L64 24L73 38M61 36Q54 42 47 43', drap ? '#5a3b22' : l.marque, 1.4) +
    (drap ? chemin('M26 42Q34 45 43 42L44 51Q34 54 25 51Z', '#a98a5c') + trait('M25.5 48Q34 51 43.8 48', l.clair, 2) : chemin(drapH, l.clair) + trait('M28 46L26 60M36 47V62M43 46L45 60', fonce(l.clair, 0.35), 0.9) + trait('M19.6 57Q35 63 49.6 57', e.torse === 'mailles' ? l.marque : e.orne, 2.4) + (e.torse === 'plates' ? chemin('M50 43Q58 42 61 33L64 42Q58 52 50 53Z', e.metal, 'stroke-width=".9"') + (e.moire ? decoupe('M50 43Q58 42 61 33L64 42Q58 52 50 53Z', moires(48, 38, 18, 7, 2.6)) : '') + trait('M51 51.4Q58 50.4 62.6 42', e.orne, 1.1) : '')) +
    // Cavalier.
    groupe(chemin('M30 48L40 47L42 62L37 63L31 52Z', '#6d4c30') + groupe(torse(l, e), 'translate(9 1) scale(.8)') + tete(34.5, 18) + casque(e, l, bonnet(l), 34.5, 18), '') +
    baton('M18 52L74 12', e.hampe, 2) + poly([[82, 5], [75, 15], [70, 10]], fer(e), 'stroke-width=".9"') + (drap ? '' : chemin('M67 17Q62 10 54 13L58 17L52 20Q58 26 65 20Z', l.clair, 'stroke-width=".8"')) +
    manche('M41 28Q46 31 44 34', l) + main(44, 34),
  );
}

function epeiste(l: Livree, e: Equipement): string {
  const drap = e.torse === 'drap', m = fer(e);
  // Arme levée : gourdin noueux au niveau rustique, épée ensuite.
  const arme = drap
    ? groupe(chemin('M-2 10L-2.6 -8Q-7 -18 -4 -25Q0 -30 4.4 -25Q7 -17 2.6 -8L2 10Z', C.bois) + trait('M-2 -22Q-3.6 -16 -.6 -9', eclaire(C.bois, 0.4), 1) + [[-2, -20], [2.4, -16], [1, -24]].map(([x, y]) => cercle(x!, y!, 1.3, C.boisSombre, 'stroke-width=".6"')).join(''), 'translate(50 38) rotate(14)')
    : groupe(poly([[-3.4, 0], [-3.4, -30], [0, -37], [3.4, -30], [3.4, 0]], m, 'stroke-width=".9"') + poly([[0, -37], [3.4, -30], [3.4, 0], [0, 0]], fonce(m, 0.35), `${SC} fill-opacity=".6"`) + (e.moire ? moires(-3, -28, 6, 11, 2.5) : trait('M-1.6 -29V-2', '#ffffff', 0.9)) + rect(-8, -1, 16, 3.6, e.torse === 'plates' ? e.orne : C.orSombre, 'stroke-width=".9" rx="1.4"') + rect(-1.8, 2.6, 3.6, 8, '#5a2f20', 'stroke-width=".8"') + cercle(0, 12, 2.6, e.torse === 'plates' ? e.orne : C.orSombre, 'stroke-width=".8"'), 'translate(50 38) rotate(12)');
  const b = drap
    ? rect(7, 32, 21, 24, C.boisClair, 'rx="2"') + trait('M12.2 33V55M17.5 33V55M22.8 33V55', fonce(C.boisClair, 0.45), 0.8) + rect(7, 40, 21, 6, l.clair, 'stroke-width=".9"') + cercle(17.5, 43, 2.8, C.boisSombre, 'stroke-width=".8"')
    : cercle(17.5, 44, 13, e.metal) + (e.moire ? decoupe('M4.5 44a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z', moires(4, 34, 27, 9, 2.6)) : '') + cercle(17.5, 44, 9.6, l.clair, 'stroke-width=".9"') + poly([[17.5, 35], [20, 41.5], [26.5, 44], [20, 46.5], [17.5, 53], [15, 46.5], [8.5, 44], [15, 41.5]], e.torse === 'plates' ? e.orne : l.marque, 'stroke-width=".8"') + cercle(17.5, 44, 2.6, e.metal, 'stroke-width=".8"');
  return ombreSol(32, 67, 20, 4, 0.6) + halo(e, 32, 36, 32) + encre(arme + jambes(e) + manche('M41 33Q47 34 50 41', l) + torse(l, e) + tete() + casque(e, l, bonnet(l)) + main(50, 43) + b);
}

/** Éclaireur : silhouette triangulaire sous sa cape, lanterne sourde et dague. */
function eclaireur(l: Livree, e: Equipement): string {
  const cape = 'M32 5Q45 7 45 22Q47 30 52 56Q42 62 32 60T12 56Q17 30 19 22Q19 7 32 5Z', m = fer(e);
  const d = fonce(l.tissu, 0.18);
  return ombreSol(32, 67, 22, 4.4, 0.6) + halo(e, 32, 36, 32) + encre(
    jambes(e) + chemin(cape, d) + chemin('M32 24L22 58Q32 61 42 58Z', '#5a4028', 'stroke-width=".9"') + (e.torse === 'drap' ? '' : chemin('M28.5 30H35.500L38 50H26Z', e.metal, 'stroke-width=".9"') + (e.moire ? decoupe('M28.5 30H35.5L38 50H26Z', moires(25, 32, 14, 8, 2.4)) : '')) + rect(24.6, 47, 14.8, 3, C.boisSombre, 'stroke-width=".8"') +
    chemin('M32 5Q45 7 45 22Q47 30 52 56Q45 60 40 59Q36 40 38 28L32 26L26 28Q28 40 24 59Q17 59 12 56Q17 30 19 22Q19 7 32 5Z', d) + trait('M20 30Q17 44 16 55M45 30Q48 44 48 55M23 34L21 57M41 34L43 57', fonce(l.tissu, 0.5), 0.9) + trait('M12.6 55.4Q17 58.4 23.6 58.2M51.4 55.400Q47 58.4 40.4 58.2', e.torse === 'drap' ? l.clair : e.orne, 1.8) +
    ellipse(32, 19.5, 8.6, 9.4, '#241a22') + ellipse(32, 21.5, 6.4, 6.8, C.peau, 'stroke-width=".7"') + chemin('M25 21Q32 25 39 21V24Q38 29.6 32 29.6T25 24Z', l.clair, 'stroke-width=".8"') + trait('M29.2 19.600v.6M34.8 19.600v.6', ENCRE, 1.8) + chemin('M22.6 21Q21 9.6 32 8.4Q43 9.6 41.4 21Q39 12.6 32 12.6T22.6 21Z', l.tissu, 'stroke-width=".9"') + trait('M24.4 16Q26 10.6 32 10.4', eclaire(l.tissu, 0.5), 1) + cercle(32, 30, 2.6, e.torse === 'drap' ? C.boisClair : e.orne, 'stroke-width=".8"') +
    // Lanterne à droite, dague à gauche.
    manche('M41 34Q47 38 51 37', l) + cercle(54, 46, 10, doux('#ffd870', 0.95)) + trait('M52 37V41', '#4a3420', 1.2) + rect(49.6, 41, 8.8, 10, '#ffe08a', 'stroke="#4d4238" stroke-width="1.4"') + rect(48.8, 39.4, 10.4, 2.6, '#6f665c', 'stroke-width=".8"') + rect(48.8, 50, 10.4, 2.4, '#6f665c', 'stroke-width=".8"') + trait('M54 41V50', '#4d4238', 0.8) + main(52, 37) +
    groupe(poly([[-2, 0], [-2, -13], [0, -17], [2, -13], [2, 0]], m, 'stroke-width=".8"') + (e.moire ? moires(-2, -12, 4, 5, 2.4) : trait('M-.7 -12.5V-1', '#ffffff', 0.7)) + rect(-4.4, 0, 8.8, 2.4, e.torse === 'plates' ? e.orne : C.orSombre, 'stroke-width=".8"') + rect(-1.4, 2.4, 2.8, 5.4, '#5a2f20', 'stroke-width=".7"'), 'translate(13 42) rotate(-24)') + main(13.5, 45),
  );
}

/** Engin de siège : la même catapulte, dont ferrures, boucliers et projectile suivent le niveau. */
function siege(l: Livree, e: Equipement): string {
  const i = EQUIPEMENTS.indexOf(e), m = i === 0 ? '#b98f5c' : fer(e);
  const bois = e.lueur ? '#4a3a78' : e.moire ? '#4a3a3a' : i === 4 ? '#8a4a3a' : i >= 3 ? '#74482c' : C.bois;
  const fanion = baton('M20 -10V-38', C.boisSombre, 1.2) + chemin('M20 -38Q26 -41 32 -37L29 -33L33 -29Q26 -32 20 -29Z', l.tissu, 'stroke-width=".8"') + trait('M21 -36.4Q26 -38.6 30 -36.4', l.marque, 1);
  const mantelet = i >= 1 ? groupe(chemin('M-9 -9H9V4Q8 9 0 11Q-8 9 -9 4Z', i === 2 ? e.metal : l.clair, 'stroke-width="1"') + (e.moire ? decoupe('M-9 -9H9V4Q8 9 0 11Q-8 9 -9 4Z', rect(-9, -9, 9, 22, e.metal, SC) + moires(-10, -6, 11, 7, 2.6)) : i === 2 ? trait('M-6 -6h.1M0 -6h.1M6 -6h.1M-6 0h.1M6 0h.1M-4 5h.1M4 5h.1', e.orne, 1.6) : chemin('M-9 -9H0V11Q-8 9 -9 4Z', i >= 3 && !e.lueur ? e.metal : l.marque, SC)) + chemin('M-9 -9H9V4Q8 9 0 11Q-8 9 -9 4Z', 'none', `stroke="${i >= 3 ? e.orne : m}" stroke-width="1.4"`) + cercle(0, 0, 2.2, m, 'stroke-width=".7"'), 'translate(2 -7)') : '';
  return halo(e, 42, 40, 40) + encre(catapulte(41, 68, 1.32, m, bois, fanion + mantelet) + (e.lueur ? cercle(18, 18, 14, doux('#cbbcff', 0.95)) : ''));
}

export const UNITES: Famille = {};
const DESSINS: Record<UnitId, { w: number; h: number; ax: number; ay: number; d: (l: Livree, e: Equipement) => string }> = {
  lancier: { w: 64, h: 72, ax: 32, ay: 68, d: lancier },
  epeiste: { w: 64, h: 72, ax: 32, ay: 68, d: epeiste },
  archer: { w: 64, h: 72, ax: 32, ay: 68, d: archer },
  eclaireur: { w: 64, h: 72, ax: 32, ay: 68, d: eclaireur },
  cavalier: { w: 84, h: 84, ax: 42, ay: 80, d: (l, e) => groupe(cavalier(l, e), 'translate(0 4)') },
  siege: { w: 84, h: 76, ax: 42, ay: 70, d: siege },
};
for (const [id, u] of Object.entries(DESSINS))
  LIVREES.forEach((livree, camp) => EQUIPEMENTS.forEach((e, i) => (UNITES[`u.${id}.${camp}.${i + 1}`] = image(u.w, u.h, () => u.d(livree, e), u.ax, u.ay))));

/** Le jeune roi : armure d'apparat, cape d'hermine et couronne. */
export function roi(): string {
  const l: Livree = { tissu: C.azur, clair: C.azurClair, marque: C.or };
  const e: Equipement = { metal: '#dfe5ec', hampe: C.bois, orne: C.or, torse: 'plates', coiffe: 'ailes', moire: false, lueur: false };
  const cape = chemin('M22 28Q32 23 42 28Q52 44 55 62Q44 67 32 65T9 62Q12 44 22 28Z', C.gueules) + trait('M18 40Q14 52 13 61M46 40Q50 52 51 61M24 44L22 63M40 44L42 63', fonce(C.gueules, 0.4), 1.1) + trait('M10 61.4Q20 66 32 64.4T54 61.4', '#f6f0e2', 4) + trait('M14 62.6h.1M20 64h.1M27 64.6h.1M37 64.6h.1M44 64h.1M50 62.6h.1', '#2a2228', 1.7);
  const cheveux = chemin('M-8.4 4Q-11 -11 0 -11.6Q11 -11 8.4 4L6 6Q8 -3 3 -5Q-3 -2 -6.4 -3Q-6 3 -6 6Z', '#c98f45') + trait('M-7 -1Q-7 -8 -1 -9.6', '#f0c983', 1.1);
  return ombreSol(32, 67, 24, 4.4, 0.6) + encre(
    cape + jambes(e) + manche('M41 33Q47 35 49 41', l) + torse(l, e) + chemin('M21 30Q32 23 43 30L41 34Q32 28 23 34Z', '#f6f0e2', 'stroke-width=".9"') + trait('M25 30.6h.1M29 29h.1M35 29h.1M39 30.6h.1', '#2a2228', 1.6) + tete() + groupe(cheveux, 'translate(32 20)') +
    groupe(couronne(), 'translate(21.5 -2) scale(.33 .27)') +
    // Épée pointée au sol, main sur le pommeau.
    groupe(poly([[-3, 0], [-3, 22], [0, 27], [3, 22], [3, 0]], C.acier, 'stroke-width=".9"') + trait('M-1.2 1V21', '#ffffff', 0.9) + rect(-8, -3.6, 16, 3.8, C.or, 'stroke-width=".9" rx="1.4"') + rect(-1.8, -11, 3.6, 7.6, '#5a2f20', 'stroke-width=".8"') + cercle(0, -12, 2.8, C.or, 'stroke-width=".8"') + cercle(0, -12, 1.1, '#c0303a', SC), 'translate(50 41)') + main(50, 34) + manche('M24 33Q17 36 19 42', l) + main(20, 43),
  );
}

/** Vue du dessus, proue vers l'est. */
function barque(t: number): string {
  const coque = 'M7 24Q28 15 45 21Q55 26 61 32Q55 38 45 43Q28 49 7 40Q4 32 7 24Z';
  let bordes = '';
  for (const y of [27, 29.5, 32, 34.5, 37]) bordes += `M11 ${y}Q30 ${n(y + (y - 32) * 0.5)} 50 ${n(32 + (y - 32) * 0.35)}`;
  return ellipse(33, 36, 32, 15, doux('#0d2c42', 0.6)) + trait('M2 20Q12 13 26 13M2 44Q12 51 26 51M1 32H5', '#e8f6f8', 1.4, 'stroke-opacity=".8"') + encre(
    baton('M22 7L29 57', C.boisClair, 1.5) + ellipse(21.5, 5.5, 2.6, 4.6, C.boisClair) + ellipse(29.5, 58.5, 2.6, 4.6, C.boisClair) +
    chemin(coque, C.bois) + chemin('M11 27Q30 19 44 25Q51 28 55 32Q51 36 44 39Q30 45 11 37Z', vertical([0, fonce(C.boisClair, 0.35)], [0.4, C.boisClair], [1, eclaire(C.boisClair, 0.25)]), `stroke="${contour(C.bois)}" stroke-width=".9"`) + trait(bordes, fonce(C.boisClair, 0.35), 0.6) +
    rect(15, 24.5, 4, 15, C.bois, 'stroke-width=".9"') + rect(23, 23, 3.4, 18, C.bois, 'stroke-width=".9"') +
    // Voile gonflée, vue d'en haut, et son ombre sur la coque.
    chemin('M33 13Q46 32 33 51Q30 32 33 13Z', '#1a1020', `${SC} fill-opacity=".3" transform="translate(-3 2)"`) + chemin('M34 11Q52 32 34 53Q40 32 34 11Z', horizontal([0, '#cbbd98'], [0.5, C.blanc], [1, '#d8caa4']), `stroke="${contour('#a89a78')}" stroke-width="1"`) + trait('M39 21Q43 32 39 43', '#b3a37c', 0.7) + trait(t >= 2 ? 'M38 21H43M39.6 27H45M39.6 37H45M38 43H43' : 'M39.6 27H45M39.6 37H45', C.gueules, 2.2) + (t >= 2 ? rect(41, 29.5, 5, 5, '#d0a468', 'stroke-width=".8"') : '') + (t === 3 ? trait('M8 25Q28 16.5 45 22.500Q54 26 59.5 32Q54 38 45 41.500Q28 47.5 8 39', C.or, 1.5) + poly([[59, 30], [64, 32], [59, 34]], C.or, 'stroke-width=".7"') : '') + cercle(36.5, 32, 2.2, C.boisSombre, 'stroke-width=".8"'),
  );
}

/** Navire vu du dessus, 96 × 64, proue vers l'est ; `t` = stade 1..3. */
function navire(guerre: boolean, t: number): string {
  const L = guerre ? 40 + t * 1.5 : 38 + t * 1.5, l = guerre ? 11 + t : 14 + t, X = 48, Y = 32;
  const xa = X - L, xb = X + L;
  const coque = `M${n(xa)} ${n(Y - l * 0.62)}Q${n(X - L * 0.5)} ${n(Y - l * 1.12)} ${n(X + L * 0.3)} ${n(Y - l * 0.95)}Q${n(X + L * 0.75)} ${n(Y - l * 0.62)} ${n(xb)} ${n(Y)}Q${n(X + L * 0.75)} ${n(Y + l * 0.62)} ${n(X + L * 0.3)} ${n(Y + l * 0.95)}Q${n(X - L * 0.5)} ${n(Y + l * 1.12)} ${n(xa)} ${n(Y + l * 0.62)}Q${n(xa - 3)} ${n(Y)} ${n(xa)} ${n(Y - l * 0.62)}Z`;
  const pont = groupe(chemin(coque, C.boisClair, `stroke="${contour(C.bois)}" stroke-width="1"`), `translate(${n(X * 0.16)} ${n(Y * 0.22)}) scale(.84 .78)`);
  let bordes = '';
  for (let i = -3; i <= 3; i++) bordes += `M${n(xa + 6)} ${n(Y + i * l * 0.2)}H${n(X + L * (0.72 - Math.abs(i) * 0.09))}`;
  const orne = t === 3 ? C.or : t === 2 ? '#d9b070' : C.boisClair;
  const voile = (x: number, h: number, c: string, raie: string): string =>
    chemin(`M${n(x - 1)} ${n(Y - h)}Q${n(x + 20)} ${n(Y)} ${n(x - 1)} ${n(Y + h)}Q${n(x - 4)} ${n(Y)} ${n(x - 1)} ${n(Y - h)}Z`, '#1a1020', `${SC} fill-opacity=".3" transform="translate(-4 2.4)"`) +
    chemin(`M${n(x)} ${n(Y - h)}Q${n(x + 27)} ${n(Y)} ${n(x)} ${n(Y + h)}Q${n(x + 1)} ${n(Y)} ${n(x)} ${n(Y - h)}Z`, horizontal([0, fonce(c, 0.2)], [0.5, eclaire(c, 0.2)], [1, fonce(c, 0.12)]), `stroke="${contour(c)}" stroke-width="1"`) + [-0.5, 0, 0.5].map((k) => trait(`M${n(x + 2.4)} ${n(Y + h * k)}h${n(9.5 - Math.abs(k) * 7)}`, raie, 2.8)).join('') + baton(`M${n(x - 0.5)} ${n(Y - h - 1.5)}V${n(Y + h + 1.5)}`, C.bois, 1) + cercle(x, Y, 2.3, C.boisSombre, 'stroke-width=".8"');
  let s = ellipse(X + 2, Y + 5, 46, 18, doux('#0d2c42', 0.6)) + trait(`M2 ${n(Y - l - 3)}Q14 ${n(Y - l - 6)} 30 ${n(Y - l - 3.4)}M2 ${n(Y + l + 3)}Q14 ${n(Y + l + 6)} 30 ${n(Y + l + 3.4)}M0 ${Y}H5M1 ${Y - 6}h5M1 ${Y + 6}h5`, '#e8f6f8', 1.4, 'stroke-opacity=".8"');
  if (guerre) {
    // Rames, écus au bastingage et éperon.
    for (let i = 0; i < 4 + t; i++) { const x = X - L * 0.62 + (i * L * 1.15) / (3 + t); s += baton(`M${n(x)} ${n(Y - l * 0.8)}l-5 ${n(-10 - t)}M${n(x)} ${n(Y + l * 0.8)}l-5 ${n(10 + t)}`, C.boisClair, 1); }
    s += poly([[xb - 4, Y - 2.6], [Math.min(95, xb + 6), Y], [xb - 4, Y + 2.6]], t === 3 ? C.or : C.acier, 'stroke-width=".9"');
  }
  s += chemin(coque, guerre ? '#7a4a30' : C.bois) + pont + trait(bordes, fonce(C.boisClair, 0.35), 0.6) + chemin(coque, 'none', `stroke="${orne}" stroke-width="1.2" transform="translate(${n(X * 0.05)} ${n(Y * 0.07)}) scale(.95 .93)"`);
  if (guerre) for (let i = 0; i < 4 + t; i++) { const x = X - L * 0.55 + (i * L * 1.05) / (3 + t); for (const k of [-1, 1]) s += cercle(x, Y + k * l * 0.86, 2.7, i % 2 ? C.azur : C.gueules, 'stroke-width=".8"') + cercle(x, Y + k * l * 0.86, 0.9, C.or, SC); }
  else {
    const c = (x: number, y: number, q: number): string => rect(x - q / 2, y - q / 2, q, q, '#d0a468', 'stroke-width=".9"') + trait(`M${n(x - q / 2)} ${n(y - q / 2)}l${q} ${q}M${n(x + q / 2)} ${n(y - q / 2)}l${-q} ${q}`, '#8a5f35', 0.7);
    s += c(X + 13, Y - 4.5, 6) + c(X + 13, Y + 4, 6.4) + (t >= 2 ? c(X + 20, Y, 6) + c(X - 8, Y - 5.5, 5.4) : '') + (t === 3 ? cercle(X - 8, Y + 5.5, 3, '#a87443', 'stroke-width=".9"') + cercle(X - 2, Y + 6.5, 3, '#a87443', 'stroke-width=".9"') + cercle(X + 26, Y, 2.6, C.or, 'stroke-width=".8"') : '');
  }
  s += rect(xa + 3, Y - l * 0.5, 9, l, guerre ? '#8f5436' : '#a9773f', 'stroke-width=".9" rx="1.5"') + trait(`M${n(xa + 5)} ${n(Y - l * 0.38)}h5M${n(xa + 5)} ${n(Y)}h5M${n(xa + 5)} ${n(Y + l * 0.38)}h5`, orne, 1.1);
  const v = guerre ? C.gueules : C.blanc, raie = guerre ? C.or : C.azur;
  s += voile(X + (t >= 2 ? 6 : 2), 20 + t * 1.4, v, raie) + (t >= 2 ? voile(X - 16, 16 + t * 1.4, v, raie) : '') + (t === 3 ? voile(X + 24, 12.5, v, raie) : '');
  return encre(s);
}

export const BATEAUX: Famille = {};
for (let t = 1; t <= 3; t++) {
  const q = t === 1 ? '' : `@${t}`;
  BATEAUX[`n.barque${q}`] = image(64, 64, () => barque(t), 32, 32);
  BATEAUX[`n.marchand${q}`] = image(96, 64, () => navire(false, t), 48, 32);
  BATEAUX[`n.guerre${q}`] = image(96, 64, () => navire(true, t), 48, 32);
}
