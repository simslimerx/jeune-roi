/**
 * Tous les bâtiments. L'ORDRE EST STABLE : `type` = position dans le tableau,
 * il est écrit dans les sauvegardes. Ajouter seulement à la fin.
 *
 * Calibrage : un récolteur donne 10 à 14 /min au niveau 1, un transformateur
 * avale à peu près la sortie d'un récolteur. Les minerais nobles donnent 2 à 5.
 *
 * Familles (tags) utilisées par les effets et le voisinage :
 *   ferme, champ, agricole, elevage, rucher, peche, vigne, bois, pierre, argile,
 *   mine, scierie, moulin, vivres, four, artisanat, forge, luxe, commerce,
 *   royal, militaire, camp, formation, rempart, entrepot, maritime, port, celeste, recolte,
 *   transformation.
 */
import { Deposit, Res, Terrain as T } from '../contracts';
import type { BuildingCategory, BuildingDef, Flow, Rank, Terrain } from '../contracts';

/** Terre ferme constructible ordinaire. */
const SOL: Terrain[] = [T.Cote, T.Plaine, T.Prairie, T.Foret, T.Colline, T.Marais];
/** Toute terre, montagne comprise. */
const TERRE: Terrain[] = [...SOL, T.Montagne];
const EAU_DOUCE: Terrain[] = [T.Lac, T.Riviere, T.Fleuve];

/** Flux abrégés : f([Res.Bois, 12], ...). */
function f(...l: [Res, number][]): Flow[] {
  return l.map(([res, perMin]) => ({ res, perMin }));
}

/**
 * Population apportée au niveau 1. Ordre de grandeur : 9 pour une récolte, 11
 * pour un atelier, 8 à 24 pour un commerce ; 0 pour les remparts, qu'on pose par
 * dizaines. Calcul de contrôle : 5 000 bâtiments ordinaires de niveau 1, à
 * 10,9 de moyenne, font 54 000 ; avec le bonus de variété (+20 à 25 %), plus de
 * 64 000, donc plus de 500 000 cases permises : toute la terre (~330 000 cases)
 * demande environ 3 200 bâtiments de niveau 1, ou 800 de niveau 5 (× 4).
 */
const POPULATION: Record<string, number> = {
  'chateau': 30, 'tour': 6, 'eglise': 12, 'manoir': 25, 'cathedrale': 60,
  'bucheron': 9, 'carriere': 9, 'ferme': 9, 'pecherie': 9, 'bergerie': 8, 'rucher': 6, 'glaisiere': 9, 'argiliere': 10, 'mine-charbon': 10,
  'houblonniere': 9, 'tannerie': 10, 'saline': 9, 'mine-sel': 10, 'mine-fer': 10, 'ecurie': 9, 'mine-argent': 11, 'vignoble': 10,
  'mine-gemmes': 11, 'mine-diamants': 12, 'extracteur': 15,
  'scierie': 10, 'atelier-bois': 8, 'moulin': 9, 'boulangerie': 10, 'briqueterie': 11, 'charbonniere': 9, 'brasserie': 11, 'tisserand': 11, 'saloir': 11,
  'fonderie': 12, 'forge-outils': 12, 'armurerie': 12, 'acierie': 13, 'joaillier': 14, 'forge-royale': 15, 'forge-celeste': 40,
  'etal': 8, 'marche': 11, 'taverne': 12, 'halle': 15, 'comptoir': 16, 'hotel-monnaie': 16, 'guilde': 24,
  'guet': 5, 'camp': 10, 'caserne': 12, 'camp-de-tir': 12, 'ecurie-de-guerre': 14, 'atelier-de-siege': 14, 'infirmerie': 12,
  'rempart': 0, 'porte': 0, 'tour-rempart': 0,
  'entrepot': 10, 'port': 14, 'chantier': 18, 'phare': 6,
};

type Voulu = Partial<Omit<BuildingDef, 'type' | 'id' | 'category' | 'tags' | 'unlockRank' | 'cost'>>;

function b(id: string, category: BuildingCategory, unlockRank: Rank, cost: number, tags: string[], o: Voulu): Omit<BuildingDef, 'type'> {
  return {
    id, category, tags, unlockRank, cost,
    needsUnlock: false,
    levelCostMult: 2,
    maxLevel: 3,
    fixedMaxLevel: false,
    countCostStep: 0.05,
    terrains: SOL,
    deposit: Deposit.Aucun,
    depositOptional: false,
    depositBonus: 0,
    needsWater: false,
    needsNavigable: false,
    military: null,
    naval: null,
    produces: [],
    consumes: [],
    modes: [],
    goldPerMin: 0,
    population: POPULATION[id] ?? 0,
    authorityRadius: 0,
    authorityScore: 0,
    adjacency: null,
    guardRadius: 0,
    limit: 0,
    wall: null,
    garrisonSlots: 0,
    levelDefs: null,
    ...o,
  };
}

function voisins(tags: string[], bonus: number, max: number, radius = 3): BuildingDef['adjacency'] {
  return { tags, radius, bonus, max };
}
function gisement(deposit: Deposit, depositBonus: number): Voulu {
  return { deposit, depositOptional: true, depositBonus };
}
function gisementExige(deposit: Deposit): Voulu {
  return { deposit, depositOptional: false, depositBonus: 0 };
}

/**
 * Rempart, porte ou tour : `k` multiplie le coût et l'entretien d'un segment.
 * Le coût d'un niveau est celui du passage depuis le niveau précédent ;
 * l'entretien d'un niveau REMPLACE celui du précédent. Une ceinture de 40
 * segments coûte ~320 or en bois, ~2 400 de plus en pierre, ~28 000 de plus
 * en muraille.
 */
function mur(id: string, wall: 'mur' | 'porte' | 'tour', k: number, garrisonSlots: number): Omit<BuildingDef, 'type'> {
  const v = (x: number): number => Math.round(x * k * 100) / 100;
  const levelDefs = [
    { key: 'palissade', cost: 8 * k, consumes: f([Res.Planches, v(0.2)]), unlock: null },
    { key: 'pierre', cost: 60 * k, consumes: f([Res.Pierre, v(0.4)]), unlock: 'f:mur-pierre' },
    { key: 'muraille', cost: 700 * k, consumes: f([Res.Pierre, v(0.5)], [Res.Briques, v(0.4)], [Res.Fer, v(0.2)]), unlock: 'f:muraille' },
  ];
  return b(id, 'militaire', 1, levelDefs[0]!.cost, ['rempart', 'militaire'], {
    // La petite rivière est permise (grille d'eau), sinon elle ouvrirait toute enceinte.
    terrains: [...TERRE, T.Riviere], consumes: levelDefs[0]!.consumes, countCostStep: 0, fixedMaxLevel: true, wall, garrisonSlots, levelDefs,
  });
}

const LISTE: Omit<BuildingDef, 'type'>[] = [
  // ── Royaux ──
  b('chateau', 'royal', 0, 400, ['royal'], {
    terrains: TERRE, levelCostMult: 8, maxLevel: 3, fixedMaxLevel: true, goldPerMin: 60, authorityRadius: 12, authorityScore: 20, guardRadius: 12, limit: 1, military: 'camp',
  }),
  b('tour', 'royal', 0, 110, ['royal'], {
    terrains: TERRE, consumes: f([Res.Pierre, 3]), authorityRadius: 7, authorityScore: 10, guardRadius: 6, countCostStep: 0.12, levelCostMult: 2.2,
  }),
  b('eglise', 'royal', 1, 700, ['royal'], {
    consumes: f([Res.Pierre, 5], [Res.Miel, 3]), authorityRadius: 12, authorityScore: 28, countCostStep: 0.12, levelCostMult: 2.2,
  }),
  b('manoir', 'royal', 3, 9000, ['royal'], {
    consumes: f([Res.Briques, 6], [Res.Etoffe, 4]), authorityRadius: 18, authorityScore: 100, countCostStep: 0.1, levelCostMult: 2.2,
  }),
  b('cathedrale', 'royal', 5, 150_000, ['royal'], {
    needsUnlock: true, consumes: f([Res.Briques, 20], [Res.Vin, 10], [Res.Bijoux, 3]), authorityRadius: 30, authorityScore: 600, countCostStep: 0.15, levelCostMult: 2.2,
  }),

  // ── Récolte ──
  b('bucheron', 'recolte', 0, 35, ['bois', 'recolte'], {
    terrains: [T.Foret], produces: f([Res.Bois, 12]),
  }),
  b('carriere', 'recolte', 0, 50, ['pierre', 'recolte'], {
    terrains: [T.Colline, T.Montagne], ...gisement(Deposit.Pierre, 1), produces: f([Res.Pierre, 10]),
  }),
  b('ferme', 'recolte', 0, 40, ['ferme', 'champ', 'agricole', 'recolte'], {
    terrains: [T.Plaine], produces: f([Res.Ble, 14]), adjacency: voisins(['rucher'], 0.2, 2, 4),
  }),
  b('pecherie', 'recolte', 1, 90, ['peche', 'recolte'], {
    terrains: [...SOL, ...EAU_DOUCE], needsWater: true, produces: f([Res.Poisson, 12]),
  }),
  b('bergerie', 'recolte', 1, 90, ['elevage', 'agricole', 'recolte'], {
    terrains: [T.Prairie], produces: f([Res.Laine, 10]),
  }),
  b('rucher', 'recolte', 1, 80, ['rucher', 'agricole', 'recolte'], {
    terrains: [T.Foret, T.Prairie], produces: f([Res.Miel, 6]), adjacency: voisins(['champ'], 0.1, 4, 4),
  }),
  b('glaisiere', 'recolte', 2, 220, ['argile', 'recolte'], {
    terrains: [...SOL, T.Riviere], needsWater: true, ...gisement(Deposit.Argile, 1), produces: f([Res.Argile, 12]),
  }),
  b('argiliere', 'recolte', 2, 300, ['argile', 'recolte'], {
    terrains: TERRE, ...gisementExige(Deposit.Argile), produces: f([Res.Argile, 20]),
  }),
  b('mine-charbon', 'recolte', 2, 280, ['mine', 'recolte'], {
    terrains: [T.Montagne, T.Colline], ...gisement(Deposit.Charbon, 1), produces: f([Res.Charbon, 12]),
  }),
  b('houblonniere', 'recolte', 2, 200, ['champ', 'agricole', 'recolte'], {
    terrains: [T.Plaine], produces: f([Res.Houblon, 12]), adjacency: voisins(['rucher'], 0.2, 2, 4),
  }),
  b('tannerie', 'recolte', 2, 320, ['elevage', 'artisanat', 'recolte'], {
    terrains: [T.Prairie], consumes: f([Res.Ble, 4]), produces: f([Res.Cuir, 8]), adjacency: voisins(['elevage'], 0.08, 4),
  }),
  b('saline', 'recolte', 3, 700, ['recolte'], {
    terrains: [T.Cote], ...gisement(Deposit.Sel, 1), produces: f([Res.Sel, 10]),
  }),
  b('mine-sel', 'recolte', 3, 900, ['mine', 'recolte'], {
    terrains: TERRE, ...gisementExige(Deposit.Sel), produces: f([Res.Sel, 18]),
  }),
  b('mine-fer', 'recolte', 3, 900, ['mine', 'recolte'], {
    terrains: [T.Montagne, T.Colline], ...gisement(Deposit.Fer, 1), produces: f([Res.Minerai, 12]),
  }),
  b('ecurie', 'recolte', 3, 1200, ['elevage', 'agricole', 'recolte'], {
    terrains: [T.Prairie], consumes: f([Res.Ble, 8]), produces: f([Res.Chevaux, 5]), adjacency: voisins(['champ'], 0.08, 4),
  }),
  b('mine-argent', 'recolte', 4, 5000, ['mine', 'recolte'], {
    terrains: [T.Montagne], ...gisement(Deposit.Argent, 1.5), produces: f([Res.Argent, 5]),
  }),
  b('vignoble', 'recolte', 4, 4000, ['vigne', 'agricole', 'recolte'], {
    terrains: [T.Colline], produces: f([Res.Vin, 7]), adjacency: voisins(['vigne'], 0.08, 4),
  }),
  b('mine-gemmes', 'recolte', 4, 6000, ['mine', 'luxe', 'recolte'], {
    terrains: TERRE, ...gisementExige(Deposit.Gemmes), produces: f([Res.Gemmes, 5]),
  }),
  b('mine-diamants', 'recolte', 5, 30_000, ['mine', 'luxe', 'recolte'], {
    terrains: TERRE, ...gisementExige(Deposit.Diamants), produces: f([Res.Diamants, 4]),
  }),
  b('extracteur', 'recolte', 6, 400_000, ['mine', 'celeste', 'recolte'], {
    terrains: TERRE, ...gisementExige(Deposit.Celeste), consumes: f([Res.Outils, 15]), produces: f([Res.Celeste, 2]), countCostStep: 0.2,
  }),

  // ── Transformation ──
  b('scierie', 'transformation', 0, 90, ['scierie', 'transformation'], {
    consumes: f([Res.Bois, 12]), produces: f([Res.Planches, 9]), adjacency: voisins(['bois'], 0.12, 4),
  }),
  b('atelier-bois', 'transformation', 1, 130, ['artisanat', 'transformation'], {
    consumes: f([Res.Planches, 6]), produces: f([Res.ArmesBois, 8]), adjacency: voisins(['scierie'], 0.12, 2),
  }),
  b('moulin', 'transformation', 1, 160, ['moulin', 'vivres', 'transformation'], {
    consumes: f([Res.Ble, 14]), produces: f([Res.Farine, 12]), adjacency: voisins(['champ'], 0.1, 5),
  }),
  b('boulangerie', 'transformation', 1, 180, ['vivres', 'transformation'], {
    consumes: f([Res.Farine, 12]), produces: f([Res.Pain, 12]), adjacency: voisins(['moulin'], 0.15, 2),
  }),
  b('briqueterie', 'transformation', 2, 500, ['four', 'transformation'], {
    consumes: f([Res.Argile, 10], [Res.Charbon, 4]), produces: f([Res.Briques, 10]), adjacency: voisins(['argile'], 0.12, 4),
  }),
  b('charbonniere', 'transformation', 2, 350, ['four', 'transformation'], {
    needsUnlock: true, consumes: f([Res.Bois, 14]), produces: f([Res.Charbon, 8]), adjacency: voisins(['bois'], 0.12, 4),
  }),
  b('brasserie', 'transformation', 2, 550, ['vivres', 'transformation'], {
    consumes: f([Res.Houblon, 8], [Res.Ble, 6]), produces: f([Res.Biere, 11]), adjacency: voisins(['champ'], 0.08, 5),
  }),
  b('tisserand', 'transformation', 2, 500, ['artisanat', 'transformation'], {
    consumes: f([Res.Laine, 10]), produces: f([Res.Etoffe, 8]), adjacency: voisins(['elevage'], 0.1, 4),
  }),
  b('saloir', 'transformation', 3, 1600, ['vivres', 'transformation'], {
    consumes: f([Res.Poisson, 12], [Res.Sel, 6]), produces: f([Res.Vivres, 12]), adjacency: voisins(['peche'], 0.12, 4),
  }),
  b('fonderie', 'transformation', 3, 2000, ['forge', 'transformation'], {
    consumes: f([Res.Minerai, 12], [Res.Charbon, 6]), produces: f([Res.Fer, 11]), adjacency: voisins(['mine'], 0.12, 4),
  }),
  b('forge-outils', 'transformation', 3, 2200, ['forge', 'artisanat', 'transformation'], {
    consumes: f([Res.Fer, 5], [Res.Planches, 5]), produces: f([Res.Outils, 8]), adjacency: voisins(['forge'], 0.08, 4),
  }),
  b('armurerie', 'transformation', 3, 2600, ['forge', 'transformation'], {
    consumes: f([Res.Fer, 6], [Res.Charbon, 4]), produces: f([Res.Armes, 7]), adjacency: voisins(['forge'], 0.08, 4),
  }),
  b('acierie', 'transformation', 4, 9000, ['forge', 'transformation'], {
    consumes: f([Res.Fer, 9], [Res.Charbon, 8]), produces: f([Res.Acier, 8]), adjacency: voisins(['forge'], 0.08, 4),
  }),
  // Mode 0 : gemmes + argent. Mode 1 : diamants + argent, deux fois plus de bijoux par pierre.
  b('joaillier', 'transformation', 5, 28_000, ['luxe', 'artisanat', 'transformation'], {
    consumes: f([Res.Gemmes, 5], [Res.Argent, 4]), produces: f([Res.Bijoux, 4]),
    modes: [{ key: 'diamants', consumes: f([Res.Diamants, 4], [Res.Argent, 4]), produces: f([Res.Bijoux, 7]) }],
    adjacency: voisins(['commerce'], 0.08, 3),
  }),
  b('forge-royale', 'transformation', 5, 40_000, ['forge', 'transformation'], {
    needsUnlock: true, consumes: f([Res.Acier, 8], [Res.Argent, 5]), produces: f([Res.Damas, 5]), adjacency: voisins(['forge'], 0.08, 4),
  }),
  // Bâtiment unique : ne produit rien, il réserve les métaux des armes de niveau 7.
  b('forge-celeste', 'transformation', 6, 1_500_000, ['forge', 'celeste'], {
    needsUnlock: true, consumes: f([Res.Celeste, 2], [Res.Damas, 10]), limit: 1, maxLevel: 1, fixedMaxLevel: true, authorityRadius: 15, authorityScore: 500,
  }),

  // ── Commerce : des débits contre de l'or ──
  // Seule source d'or illimitée : countCostStep y est volontairement fort (mais
  // toujours linéaire), sinon les revenus s'emballent dès la deuxième heure.
  // levelCostMult baisse du petit au grand commerce pour que le niveau 5 reste
  // un bon achat : seul, il se rembourse (or des marchés ×3) en ~80 min pour un
  // étal, ~6 h pour une halle, ~10 h pour une guilde, autant qu'en bâtir une 23e.
  b('etal', 'commerce', 0, 60, ['commerce'], {
    consumes: f([Res.Ble, 8]), goldPerMin: 20, countCostStep: 0.55, levelCostMult: 3, adjacency: voisins(['ferme'], 0.08, 3),
  }),
  b('marche', 'commerce', 1, 420, ['commerce'], {
    consumes: f([Res.Planches, 5], [Res.Laine, 5]), goldPerMin: 60, countCostStep: 0.5, levelCostMult: 2.8, adjacency: voisins(['royal'], 0.15, 2, 5),
  }),
  b('taverne', 'commerce', 2, 2200, ['commerce'], {
    consumes: f([Res.Biere, 6], [Res.Pain, 6]), goldPerMin: 130, countCostStep: 0.5, levelCostMult: 2.6, adjacency: voisins(['vivres'], 0.08, 4),
  }),
  b('halle', 'commerce', 3, 11_000, ['commerce'], {
    consumes: f([Res.Etoffe, 6], [Res.Cuir, 5], [Res.Outils, 5]), goldPerMin: 300, countCostStep: 0.5, levelCostMult: 2.3, adjacency: voisins(['artisanat'], 0.08, 4),
  }),
  b('comptoir', 'commerce', 4, 36_000, ['commerce', 'maritime'], {
    needsUnlock: true, needsNavigable: true, consumes: f([Res.Vivres, 8], [Res.Sel, 6], [Res.Etoffe, 6]), goldPerMin: 560, countCostStep: 0.5, levelCostMult: 2.1,
    adjacency: voisins(['maritime'], 0.1, 4, 5),
  }),
  b('hotel-monnaie', 'commerce', 4, 45_000, ['commerce'], {
    needsUnlock: true, consumes: f([Res.Argent, 6], [Res.Charbon, 6]), goldPerMin: 650, countCostStep: 0.5, levelCostMult: 2.1, adjacency: voisins(['royal'], 0.15, 2, 5),
  }),
  b('guilde', 'commerce', 5, 260_000, ['commerce'], {
    needsUnlock: true, consumes: f([Res.Bijoux, 3], [Res.Vin, 8], [Res.Acier, 6]), goldPerMin: 1900, countCostStep: 0.55, levelCostMult: 1.9, adjacency: voisins(['commerce'], 0.06, 5),
  }),

  // ── Militaire ──
  // Les armes en bois y gardent un emploi pendant toute la partie.
  b('guet', 'militaire', 1, 180, ['militaire'], {
    terrains: TERRE, consumes: f([Res.Planches, 2], [Res.ArmesBois, 2]), guardRadius: 14, countCostStep: 0.05,
  }),
  // Les armes en bois y gardent un emploi pendant toute la partie.
  // Le château compte aussi comme camp. Garnisons, places, rayon, Autorité et murs
  // de chaque niveau : BalanceConfig.campLevels et castleLevels.
  b('camp', 'militaire', 1, 600, ['militaire', 'camp'], {
    military: 'camp', fixedMaxLevel: true, terrains: TERRE, consumes: f([Res.Planches, 4], [Res.Pierre, 4]), levelCostMult: 7, countCostStep: 0.1,
    authorityRadius: 6, authorityScore: 10, guardRadius: 10,
  }),
  b('caserne', 'militaire', 1, 220, ['militaire', 'formation'], {
    military: 'caserne', consumes: f([Res.Planches, 3]), countCostStep: 0.1, levelCostMult: 2.5,
  }),
  b('camp-de-tir', 'militaire', 1, 260, ['militaire', 'formation'], {
    military: 'tir', consumes: f([Res.Planches, 4]), countCostStep: 0.1, levelCostMult: 2.5,
  }),
  b('ecurie-de-guerre', 'militaire', 3, 5000, ['militaire', 'formation'], {
    military: 'ecurie', consumes: f([Res.Planches, 6], [Res.Cuir, 3]), countCostStep: 0.1, levelCostMult: 2.5,
  }),
  b('atelier-de-siege', 'militaire', 3, 8000, ['militaire', 'formation'], {
    military: 'siege', consumes: f([Res.Planches, 8], [Res.Outils, 4]), countCostStep: 0.1, levelCostMult: 2.5,
  }),
  b('infirmerie', 'militaire', 2, 1100, ['militaire'], {
    military: 'infirmerie', consumes: f([Res.Etoffe, 3], [Res.Miel, 2]), countCostStep: 0.1, levelCostMult: 2.3,
  }),
  mur('rempart', 'mur', 1, 5),
  mur('porte', 'porte', 3, 10),
  mur('tour-rempart', 'tour', 5, 20),

  // ── Entrepôt ──
  b('entrepot', 'entrepot', 1, 450, ['entrepot'], {
    consumes: f([Res.Planches, 2]), countCostStep: 0.2, levelCostMult: 2.5,
  }),

  // ── Maritime ──
  b('port', 'maritime', 1, 600, ['maritime', 'port'], {
    needsUnlock: true, needsNavigable: true, naval: 'port', consumes: f([Res.Planches, 5]), goldPerMin: 10, countCostStep: 0.15,
    adjacency: voisins(['peche'], 0.1, 4, 4),
  }),
  b('chantier', 'maritime', 2, 3000, ['maritime'], {
    needsUnlock: true, needsNavigable: true, naval: 'chantier', consumes: f([Res.Planches, 10], [Res.Etoffe, 4]), countCostStep: 0.5,
  }),
  b('phare', 'maritime', 2, 2500, ['maritime'], {
    needsUnlock: true, terrains: TERRE, needsNavigable: true, naval: 'phare', consumes: f([Res.Pierre, 6], [Res.Charbon, 3]), authorityRadius: 5, authorityScore: 15, countCostStep: 0.2,
  }),
];

export const BATIMENTS: BuildingDef[] = LISTE.map((d, type) => ({ type, ...d }));
