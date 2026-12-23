// Unités 'u.<unit>.<camp>.<n>' et bateaux 'n.<ship>'.
// Fantassins : 64 × 72, ancrés aux pieds. Cavaliers : 84 × 84.
import { C, ENCRE } from './palette';
import { SC, baton, carre, cercle, chemin, contour, decoupe, doux, eclaire, ellipse, encre, fonce, groupe, horizontal, image, n, ombreSol, poly, rect, trait, vertical, type Famille } from './outils';

interface Livree { tissu: string; clair: string; marque: string }
/** camp 0 = joueur (azur et or), 1 = ennemi (gueules et noir). */
const LIVREES: readonly Livree[] = [
  { tissu: C.azur, clair: C.azurClair, marque: C.or },
  { tissu: C.gueules, clair: C.gueulesClair, marque: '#3a3034' },
];

interface Equipement {
  metal: string;
  hampe: string;
  /** Torse : drap rustique, mailles ou plates. */
  torse: 'drap' | 'mailles' | 'plates';
  lueur: boolean;
}
/** Apparence par niveau d'armes 1..7. Ajouter ici cuir (3), acier (4), argent (5), Damas (6). */
const EQUIPEMENTS: Readonly<Record<number, Equipement>> = {
  1: { metal: '#dcbd8a', hampe: C.bois, torse: 'drap', lueur: false },
  2: { metal: '#98a1a9', hampe: C.boisClair, torse: 'mailles', lueur: false },
  7: { metal: '#a48cf5', hampe: '#43327e', torse: 'plates', lueur: true },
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
  if (e.torse === 'plates') s += chemin(haut, e.metal) + trait('M32 28V43M24 36Q32 40 40 36', contour(e.metal), 0.9) + trait('M26 31Q25 36 25.5 40', '#ffffff', 1.4, 'stroke-opacity=".8"') + ellipse(22, 31.5, 4.4, 3.6, e.metal, 'stroke-width=".9"') + ellipse(42, 31.5, 4.4, 3.6, e.metal, 'stroke-width=".9"') + cercle(32, 34, 2, '#f2ecff', SC);
  return s + rect(20.6, 42, 22.8, 3.4, C.boisSombre, 'stroke-width=".8"') + rect(30.2, 41.6, 3.8, 4.2, C.or, 'stroke-width=".7"');
}
const jambes = (e: Equipement): string => {
  const j = (x: number): string => chemin(`M${x} 50H${x + 6.6}L${x + 6.4} 62Q${x + 9} 64.5 ${x + 8} 67H${x - 0.6}L${x} 60Z`, e.torse === 'plates' ? e.metal : '#6d4c30') + trait(`M${x + 0.6} 60H${x + 6}`, e.torse === 'drap' ? '#d0ae74' : '#3f2a1a', 1.3);
  return j(33.4) + j(23.4);
};
const tete = (x = 32, y = 20): string =>
  groupe(cercle(0, 0, 7.6, C.peau) + chemin('M-7 -1Q-7.5 7 0 7.500Q3 7.5 5 5Q0 5 -3 2Q-5 0 -7 -1Z', '#8a5a34', `${SC} fill-opacity=".35"`) + trait('M-3 .6V1.4M2.8 .6V1.4', ENCRE, 1.7) + trait('M-1.4 4.4Q.4 5 2 4.2', '#8c4a34', 0.8) + cercle(4.6, 2.6, 1.5, '#d98868', `${SC} fill-opacity=".6"`), `translate(${x} ${y})`);

/** Coiffe selon l'équipement ; `simple` = coiffe du niveau rustique. */
function casque(e: Equipement, l: Livree, simple: string, x = 32, y = 20): string {
  if (e.torse === 'drap') return groupe(simple, `translate(${x} ${y})`);
  const s = chemin('M-8.6 -1Q-9 -11 0 -12Q9 -11 8.6 -1Z', e.metal) + trait('M-5 -8Q-3 -10.4 0 -10.6', '#ffffff', 1.4, 'stroke-opacity=".85"');
  return groupe(
    e.torse === 'mailles'
      ? s + chemin('M-12.5 -1Q0 -5 12.5 -1Q12 1.5 0 0Q-12 1.5 -12.5 -1Z', e.metal) + trait('M0 -12V-2', contour(e.metal), 0.8)
      : s + chemin('M-8.6 -2Q-9 6 -5 7L-3.5 1L0 -1L3.5 1L5 7Q9 6 8.6 -2Z', e.metal) + chemin('M0 -11Q5 -18 -4 -18.6Q-10 -18 -13 -10Q-7 -14 0 -11Z', l.tissu) + poly([[-1.8, -5], [0, -8], [1.8, -5], [0, -2]], '#efe9ff', 'stroke-width=".7"'),
    `translate(${x} ${y})`);
}
const bonnet = (l: Livree): string => chemin('M-8.4 -1.5Q-9 -11 1 -11.5Q9 -11 8.4 -1.5Q0 -5 -8.4 -1.5Z', l.clair) + trait('M-8 -2.4Q0 -5.6 8 -2.4', fonce(l.clair, 0.35), 1.6);

const main = (x: number, y: number): string => cercle(x, y, 2.9, C.peau, 'stroke-width=".9"');
const manche = (d: string, l: Livree): string => trait(d, contour(l.tissu), 8) + trait(d, l.tissu, 6.2) + trait(d, eclaire(l.tissu, 0.3), 1.6, 'transform="translate(-1.2 -1.2)"');

function lancier(l: Livree, e: Equipement): string {
  const drap = e.torse === 'drap';
  const ecu = 'M8 33Q18.5 29.5 29 33V43Q28.5 54 18.5 59Q8.5 54 8 43Z';
  const lance = baton('M50 68V14', e.hampe, 2) + (drap ? poly([[50, 1], [52.6, 16], [47.4, 16]], e.metal, 'stroke-width=".9"') + trait('M47.6 17.500H52.400M47.6 19.500H52.4', '#e9dcc0', 1) : poly([[50, 0], [54.6, 10], [50, 18], [45.4, 10]], e.metal, 'stroke-width=".9"') + trait('M50 2V16', '#ffffff', 0.8, 'stroke-opacity=".7"') + chemin('M50.8 19Q58 18 61 22L56 24L60 28Q54 28 50.8 26Z', l.clair, 'stroke-width=".8"'));
  const bouclier = drap
    ? cercle(18.5, 45, 11.5, C.boisClair) + trait('M12.5 35.500V54.500M18.5 34V56M24.5 35.500V54.5', fonce(C.boisClair, 0.45), 0.8) + decoupe('M7 41H30V49H7Z', cercle(18.5, 45, 11, l.clair, SC)) + cercle(18.5, 45, 11.5, 'none', `stroke="${contour(C.bois)}" stroke-width="1.8"`) + cercle(18.5, 45, 3.2, C.boisSombre, 'stroke-width=".8"') + trait('M10 39Q12.5 35 17 34.6', '#fff3cf', 1, 'stroke-opacity=".6"')
    : chemin(ecu, l.clair) + decoupe(ecu, rect(0, 28, 18.5, 34, l.marque, SC) + rect(0, 28, 36, 34, vertical([0, '#ffffff', 0.25], [0.5, '#ffffff', 0], [1, '#1a1020', 0.3]), SC)) + chemin(ecu, 'none', `stroke="${contour(e.metal)}" stroke-width="2.8"`) + chemin(ecu, 'none', `stroke="${e.metal}" stroke-width="1.4"`) + (e.lueur ? poly([[18.5, 37], [22, 44], [18.5, 51], [15, 44]], '#efe9ff', 'stroke-width=".7"') : cercle(18.5, 43, 2.6, e.metal, 'stroke-width=".7"'));
  return ombreSol(32, 67, 20, 4, 0.6) + halo(e, 32, 36, 32) + encre(jambes(e) + manche('M41 33Q47 36 49 40', l) + torse(l, e) + tete() + casque(e, l, bonnet(l)) + lance + main(50, 41) + bouclier);
}

function archer(l: Livree, e: Equipement): string {
  const capuche = chemin('M-9.5 5Q-11 -12 1 -13Q10 -11 9.5 5Q8 9 5 9Q8 -4 0 -6Q-7 -5 -5 9Q-9 8 -9.5 5Z', l.clair) + trait('M-6.5 -5Q-3 -10 2 -10.5', eclaire(l.clair, 0.45), 1);
  return ombreSol(32, 67, 20, 4, 0.6) + halo(e, 34, 36, 32) + encre(
    // Carquois.
    poly([[14, 28], [20, 25], [26, 44], [19, 47]], C.bois) + trait('M15 27L12 18M18 25L16 16', '#e9dcc0', 1.4) + trait('M12 18l-1.6 -3M16 16l-1 -3.4', l.marque, 2.6) +
    jambes(e) + torse(l, e) + trait('M22 30L42 42', C.boisSombre, 2) + tete() + (e.torse === 'drap' ? groupe(capuche, 'translate(32 20)') : casque(e, l, '')) +
    // Arc bandé, corde, flèche.
    baton('M46 9Q50 13 52 22Q55 36 52 50Q50 58 46 62', e.hampe, 2.2) + trait('M46 9L35 36L46 62', '#f3ead2', 0.8) + trait('M34 36H61', ENCRE, 2) + trait('M34 36H60', C.boisClair, 0.9) + poly([[57, 32.5], [64, 36], [57, 39.5]], e.metal, 'stroke-width=".8"') +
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
    (e.torse === 'plates' ? chemin('M60 17Q69 22 74 34L67 36Q61 28 58 24Z', e.metal, 'stroke-width=".9"') : '') +
    chemin('M59 15Q50 20 49 31Q48 38 45 42Q51 41 54 34Q55 24 61 18Z', crin) + cercle(66, 27, 1.2, ENCRE, SC) + trait('M61 36L64 24L73 38M61 36Q54 42 47 43', drap ? '#5a3b22' : l.marque, 1.4) +
    (drap ? chemin('M26 42Q34 45 43 42L44 51Q34 54 25 51Z', '#a98a5c') + trait('M25.5 48Q34 51 43.8 48', l.clair, 2) : chemin(drapH, l.clair) + trait('M28 46L26 60M36 47V62M43 46L45 60', fonce(l.clair, 0.35), 0.9) + trait('M19.6 57Q35 63 49.6 57', l.marque, 2.2)) +
    // Cavalier.
    groupe(chemin('M30 48L40 47L42 62L37 63L31 52Z', '#6d4c30') + groupe(torse(l, e), 'translate(9 1) scale(.8)') + tete(34.5, 18) + casque(e, l, bonnet(l), 34.5, 18), '') +
    baton('M18 52L74 12', e.hampe, 2) + poly([[82, 5], [75, 15], [70, 10]], e.metal, 'stroke-width=".9"') + (drap ? '' : chemin('M67 17Q62 10 54 13L58 17L52 20Q58 26 65 20Z', l.clair, 'stroke-width=".8"')) +
    manche('M41 28Q46 31 44 34', l) + main(44, 34),
  );
}

export const UNITES: Famille = {};
const DESSINS = { lancier, archer, cavalier };
for (const [id, dessin] of Object.entries(DESSINS))
  LIVREES.forEach((livree, camp) => {
    for (const [niveau, e] of Object.entries(EQUIPEMENTS))
      UNITES[`u.${id}.${camp}.${niveau}`] = id === 'cavalier' ? image(84, 84, () => groupe(dessin(livree, e), 'translate(0 4)'), 42, 80) : image(64, 72, () => dessin(livree, e), 32, 68);
  });

/** Vue du dessus, proue vers l'est. */
function barque(): string {
  const coque = 'M7 24Q28 15 45 21Q55 26 61 32Q55 38 45 43Q28 49 7 40Q4 32 7 24Z';
  let bordes = '';
  for (const y of [27, 29.5, 32, 34.5, 37]) bordes += `M11 ${y}Q30 ${n(y + (y - 32) * 0.5)} 50 ${n(32 + (y - 32) * 0.35)}`;
  return ellipse(33, 36, 32, 15, doux('#0d2c42', 0.6)) + trait('M2 20Q12 13 26 13M2 44Q12 51 26 51M1 32H5', '#e8f6f8', 1.4, 'stroke-opacity=".8"') + encre(
    baton('M22 7L29 57', C.boisClair, 1.5) + ellipse(21.5, 5.5, 2.6, 4.6, C.boisClair) + ellipse(29.5, 58.5, 2.6, 4.6, C.boisClair) +
    chemin(coque, C.bois) + chemin('M11 27Q30 19 44 25Q51 28 55 32Q51 36 44 39Q30 45 11 37Z', vertical([0, fonce(C.boisClair, 0.35)], [0.4, C.boisClair], [1, eclaire(C.boisClair, 0.25)]), `stroke="${contour(C.bois)}" stroke-width=".9"`) + trait(bordes, fonce(C.boisClair, 0.35), 0.6) +
    rect(15, 24.5, 4, 15, C.bois, 'stroke-width=".9"') + rect(23, 23, 3.4, 18, C.bois, 'stroke-width=".9"') +
    // Voile gonflée, vue d'en haut, et son ombre sur la coque.
    chemin('M33 13Q46 32 33 51Q30 32 33 13Z', '#1a1020', `${SC} fill-opacity=".3" transform="translate(-3 2)"`) + chemin('M34 11Q52 32 34 53Q40 32 34 11Z', horizontal([0, '#cbbd98'], [0.5, C.blanc], [1, '#d8caa4']), `stroke="${contour('#a89a78')}" stroke-width="1"`) + trait('M39 21Q43 32 39 43', '#b3a37c', 0.7) + trait('M39.6 27H45M39.6 37H45', C.gueules, 2.2) + cercle(36.5, 32, 2.2, C.boisSombre, 'stroke-width=".8"'),
  );
}

export const BATEAUX: Famille = { 'n.barque': carre(barque) };
