// Unités 'u.<unit>.<camp>.<n>' et bateaux 'n.<ship>'.
import { C, ENCRE } from './palette';
import { SC, baton, cercle, chemin, document64, ellipse, encre, poly, rect, trait, type Famille } from './outils';

interface Livree { tissu: string; clair: string; marque: string }
/** camp 0 = joueur (azur et or), 1 = ennemi (gueules et noir). */
const LIVREES: readonly Livree[] = [
  { tissu: C.azur, clair: C.azurClair, marque: C.or },
  { tissu: C.gueules, clair: C.gueulesClair, marque: '#2b2326' },
];

interface Equipement {
  /** Pointes et casque. */
  metal: string;
  /** Hampes, lances, arcs. */
  hampe: string;
  /** 'rustique' : tête nue et rondache de bois ; 'forge' : casque et écu. */
  tenue: 'rustique' | 'forge';
  /** Halo du niveau céleste. */
  lueur: boolean;
}
/** Apparence par niveau d'armes 1..7. Ajouter ici cuir (3), acier (4), argent (5), Damas (6). */
const EQUIPEMENTS: Readonly<Record<number, Equipement>> = {
  1: { metal: '#f0cf94', hampe: C.bois, tenue: 'rustique', lueur: false },
  2: { metal: '#a9b0b5', hampe: C.boisClair, tenue: 'forge', lueur: false },
  7: { metal: '#a88cff', hampe: '#3a2c70', tenue: 'forge', lueur: true },
};

const ombre = (l = 18): string => ellipse(32, 58, l, 4.5, '#2a1a1055');

/** Halo bleu-violet du fer céleste (l'identifiant du dégradé est propre à chaque image). */
const lueur = (e: Equipement, id: string): string =>
  e.lueur
    ? `<defs><radialGradient id="l-${id}"><stop offset="0" stop-color="#cbbcff" stop-opacity=".95"/><stop offset=".6" stop-color="#7a5cff" stop-opacity=".6"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></radialGradient></defs>` + cercle(32, 32, 32, `url(#l-${id})`)
    : '';

/** Corps commun du fantassin : jambes, tunique, tête. */
function fantassin(l: Livree): string {
  return (
    rect(24, 46, 6.5, 12, C.boisSombre) + rect(33.5, 46, 6.5, 12, C.boisSombre) +
    chemin('M21 30Q32 24 43 30L45 50H19Z', l.tissu) + rect(20, 40, 24, 4.5, C.boisSombre, 'stroke-width="1.4"') +
    cercle(32, 19, 9.5, C.peau) + cercle(28.5, 20.5, 1.4, ENCRE, SC) + cercle(35.5, 20.5, 1.4, ENCRE, SC)
  );
}

function lancier(l: Livree, e: Equipement): string {
  const rustique = e.tenue === 'rustique';
  const ecu = 'M9 28H30V41Q29 51 19.5 55Q10 51 9 41Z';
  return ombre() + encre(
    fantassin(l) +
    (rustique
      ? // Bonnet de drap.
        chemin('M22 17Q21 6 32 6T42 17Q32 12 22 17Z', l.clair)
      : // Chapel de métal.
        chemin('M22 16Q22 5 32 5T42 16Z', e.metal) + rect(18, 14, 28, 4.5, e.metal) + trait('M27 10.500Q28 8 31 8', '#ffffff', 1.8)) +
    baton('M50 60V14', e.hampe, 2.8) +
    (rustique
      ? // Épieu taillé en pointe, ligaturé.
        poly([[50, 2], [53.5, 15], [46.5, 15]], e.metal) + trait('M47.5 19H52.5', C.blanc, 2)
      : poly([[50, 1], [56, 11], [50, 18], [44, 11]], e.metal) + trait('M50 4V15', '#ffffff99', 1.6)) +
    cercle(49, 38, 4, C.peau) +
    (rustique
      ? // Rondache de planches, bande aux couleurs du camp.
        cercle(19, 41, 11.5, C.boisClair) + trait('M13 32V50M25 32V50', C.bois, 1.8) + rect(8, 37.5, 22, 7, l.clair, 'stroke-width="1.6"') + cercle(19, 41, 11.5, 'none') + cercle(19, 41, 3, C.boisSombre)
      : chemin(ecu, l.clair) + chemin('M19.5 28V55Q10 51 9 41V28Z', l.marque) + chemin(ecu, 'none')),
  );
}

function archer(l: Livree, e: Equipement): string {
  return ombre() + encre(
    // Carquois dans le dos.
    poly([[13, 26], [21, 22], [27, 42], [19, 45]], C.bois) + trait('M14 25L12 17M18 23L16 15', C.blanc, 2.6) +
    fantassin(l) +
    // Capuche, sous une calotte de métal dès le niveau forgé.
    chemin('M20 25Q19 5 34 5Q45 8 44 25Q41 14 32 14Q23 14 20 25Z', l.clair) +
    (e.tenue === 'forge' ? chemin('M21 14Q22 3 32 3T43 14Q32 9 21 14Z', e.metal) : '') +
    // Arc bandé et flèche.
    baton('M45 10Q63 33 45 56', e.hampe, 3.4) + trait('M45 10L36 34L45 56', C.blanc, 1.5) +
    trait('M34 34H59', ENCRE, 2.6) + poly([[55, 29], [63, 34], [55, 39]], e.metal, 'stroke-width="1.6"') +
    cercle(36, 34, 4, C.peau) + cercle(53, 34, 3.6, C.peau),
  );
}

function cavalier(l: Livree, e: Equipement): string {
  const robe = '#a86a38';
  return ombre(24) + encre(
    // Cheval, tourné vers l'est.
    trait('M9 34Q3 40 6 50', ENCRE, 6) +
    rect(13, 44, 5.5, 14, robe) + rect(21, 45, 5.5, 13, robe) + rect(37, 45, 5.5, 13, robe) + rect(44, 44, 5.5, 14, robe) +
    chemin('M9 35Q14 30 26 32H38Q43 30 45 20L47 13L51 17Q59 21 62 29L58 34L51 31Q50 44 46 49H14Q7 45 9 35Z', robe) +
    trait('M45 15Q39 22 38 31', ENCRE, 4.5) + cercle(53, 23, 1.6, ENCRE, SC) +
    // Caparaçon.
    chemin('M16 32H36L38 50H14Z', l.clair) + rect(14.5, 45, 23, 5, l.marque) +
    // Cavalier.
    chemin('M19 22Q27 17 34 22L35 38H18Z', l.tissu) + cercle(27, 13, 7.5, C.peau) +
    (e.tenue === 'rustique'
      ? chemin('M19 12Q19 3 27 3T35 12Q27 8 19 12Z', l.clair)
      : chemin('M18.5 13Q18.5 3 27 3T35.5 13Z', e.metal)) +
    // Lance couchée.
    baton('M16 38L55 8', e.hampe, 2.6) + poly([[62, 2], [57, 11], [52, 6]], e.metal) + cercle(33, 26, 3.6, C.peau),
  );
}

export const UNITES: Famille = {};
const DESSINS = { lancier, archer, cavalier };
for (const [id, dessin] of Object.entries(DESSINS))
  LIVREES.forEach((livree, camp) => {
    for (const [niveau, e] of Object.entries(EQUIPEMENTS))
      UNITES[`u.${id}.${camp}.${niveau}`] = () => document64(lueur(e, `${id}${camp}`) + dessin(livree, e));
  });

/** Vue du dessus, proue vers l'est. */
function barque(): string {
  return encre(
    baton('M24 8L30 56', C.boisClair, 2.4) + ellipse(23.5, 7, 3, 5, C.boisClair) + ellipse(30.5, 57, 3, 5, C.boisClair) +
    chemin('M6 23Q30 13 46 21Q56 26 62 32Q56 38 46 43Q30 51 6 41Q3 32 6 23Z', C.bois) +
    chemin('M11 27Q30 19 44 25Q51 28 55 32Q51 36 44 39Q30 45 11 37Z', C.boisClair, 'stroke-width="1.6"') +
    rect(16, 24.5, 5, 15, C.bois, 'stroke-width="1.6"') +
    // Voile gonflée, vue d'en haut.
    chemin('M33 11Q50 32 33 53Q38 32 33 11Z', C.blanc) + cercle(36, 32, 3, C.boisSombre),
  );
}

export const BATEAUX: Famille = { 'n.barque': () => document64(barque()) };
