/**
 * Les améliorations, en 5 branches. Chaque branche est faite de rangées
 * (lignes de l'arbre) : dans une rangée, une recherche exige la précédente.
 * `col` est la profondeur réelle dans l'arbre, `row` la rangée.
 *
 * Les bonus 'unitStat' sont des fractions (+0.25 = +25 %), sauf 'armure' qui
 * s'ajoute en points.
 */
import type { Branch, Effect, Rank, ResearchDef } from '../contracts';

interface Noeud { id: string; rank: Rank; cost: number; effects: Effect[]; aussi: string[] }

/** Noeud : identifiant sans préfixe, rang, coût, effet(s), prérequis supplémentaires (ids complets). */
function n(id: string, rank: Rank, cost: number, effects: Effect | Effect[], aussi: string[] = []): Noeud {
  return { id, rank, cost, effects: Array.isArray(effects) ? effects : [effects], aussi };
}

const prod = (target: string, value: number): Effect => ({ kind: 'prodMult', target, value });
const entretien = (target: string, value: number): Effect => ({ kind: 'upkeepMult', target, value });
const or = (source: 'villages' | 'routes' | 'impots' | 'marches' | 'tout', value: number): Effect => ({ kind: 'goldMult', source, value });
const cout = (target: 'cases' | 'batiments' | 'routes' | 'recherches' | 'soumission' | 'ameliorations', value: number): Effect => ({ kind: 'costMult', target, value });
const ouvre = (what: string): Effect => ({ kind: 'unlock', what });
type Simple = Exclude<Effect['kind'], 'prodMult' | 'goldMult' | 'costMult' | 'upkeepMult' | 'unitStat' | 'unlock'>;
const e = (kind: Simple, value: number): Effect => ({ kind, value }) as Effect;
const unite = (unit: 'lancier' | 'archer' | 'epeiste' | 'cavalier' | 'siege' | '*', stat: 'pv' | 'attaque' | 'vitesse' | 'portee' | 'armure', value: number): Effect =>
  ({ kind: 'unitStat', unit, stat, value });

const AGRICULTURE: Noeud[][] = [
  [ // champs
    n('jachere', 0, 120, prod('ferme', 0.2)),
    n('semences', 1, 500, prod('champ', 0.2)),
    n('charrue', 2, 2200, prod('champ', 0.25)),
    n('assolement', 3, 12_000, prod('champ', 0.3)),
    n('irrigation', 4, 60_000, prod('agricole', 0.25)),
    n('greniers', 5, 300_000, prod('agricole', 0.4)),
    n('abondance', 6, 1_600_000, prod('agricole', 0.6)),
  ],
  [ // vivres
    n('meules', 1, 550, prod('moulin', 0.25)),
    n('levain', 1, 850, prod('boulangerie', 0.25)),
    n('houblon-noble', 2, 2800, prod('brasserie', 0.3)),
    n('fumage', 3, 14_000, prod('saloir', 0.35)),
    n('cuisines', 4, 70_000, entretien('vivres', -0.15)),
    n('grandes-tables', 5, 320_000, [prod('vivres', 0.35), e('armyUpkeep', -0.05)]),
  ],
  [ // élevage
    n('transhumance', 1, 650, prod('elevage', 0.2)),
    n('tanins', 2, 3000, prod('tannerie', 0.35)),
    n('haras', 3, 15_000, prod('ecurie', 0.35)),
    n('lignees', 4, 65_000, prod('elevage', 0.3)),
    n('palefreniers', 5, 280_000, entretien('elevage', -0.3)),
  ],
  [ // forêts, eaux et coteaux
    n('cognee', 0, 100, prod('bucheron', 0.2)),
    n('ruches', 1, 450, prod('rucher', 0.4)),
    n('nasses', 1, 750, prod('peche', 0.3)),
    n('futaie', 2, 2500, prod('bucheron', 0.3)),
    n('coteaux', 4, 55_000, prod('vignoble', 0.35)),
    n('chais', 5, 350_000, e('luxury', 0.2)),
  ],
  [ // terroir et villages
    n('bon-voisinage', 1, 800, e('adjacencyMult', 0.25)),
    n('hospitalite', 2, 3200, e('villageGrowth', 0.25)),
    n('puits', 3, 16_000, e('villageGrowth', 0.35)),
    n('terroirs', 4, 75_000, e('adjacencyMult', 0.35)),
    n('vergers', 4, 90_000, or('villages', 0.2)),
    n('grandes-cites', 5, 400_000, e('villageGrowth', 0.5)),
  ],
];

const INDUSTRIE: Noeud[][] = [
  [ // matériaux et chantiers
    n('scies', 0, 150, prod('scierie', 0.25)),
    n('coins-de-fer', 0, 180, prod('carriere', 0.25)),
    n('charbonniere', 2, 1800, ouvre('b:charbonniere')),
    n('fours', 2, 2600, prod('four', 0.3)),
    n('mortier', 3, 13_000, cout('batiments', -0.08)),
    n('grues', 4, 65_000, cout('batiments', -0.1)),
    n('maitres-batisseurs', 5, 350_000, cout('batiments', -0.12)),
  ],
  [ // mines
    n('boisage', 2, 2600, prod('mine', 0.2)),
    n('pompes', 3, 14_000, prod('mine', 0.25)),
    n('filons', 4, 70_000, [prod('mine-argent', 0.35), prod('mine-gemmes', 0.35)]),
    n('puits-profonds', 5, 300_000, prod('mine', 0.3)),
    n('diamantaires', 5, 420_000, prod('mine-diamants', 0.5)),
    n('pierre-du-ciel', 6, 1_800_000, prod('extracteur', 0.5)),
  ],
  [ // forges
    n('soufflets', 3, 11_000, prod('forge', 0.2)),
    n('outilleurs', 3, 17_000, prod('forge-outils', 0.3)),
    n('creusets', 4, 75_000, prod('acierie', 0.3)),
    n('forge-royale', 5, 220_000, ouvre('b:forge-royale')),
    n('chaleur-perdue', 5, 360_000, entretien('forge', -0.2)),
    n('marteaux-a-eau', 6, 1_700_000, prod('forge', 0.5)),
  ],
  [ // ateliers et niveaux de bâtiment (3 de base, 4 puis 5 par la recherche)
    n('ateliers', 1, 900, prod('transformation', 0.1)),
    n('compagnons', 2, 3500, cout('ameliorations', -0.1)),
    n('manufactures', 3, 18_000, e('buildingMaxLevel', 1)),
    n('corporations', 4, 90_000, [prod('transformation', 0.15), entretien('transformation', -0.1)]),
    n('chefs-d-oeuvre', 5, 450_000, e('buildingMaxLevel', 1)),
    n('perfection', 6, 2_000_000, cout('ameliorations', -0.2)),
  ],
  [ // entrepôts
    n('troisieme-casier', 2, 3000, e('warehouseSlots', 1)),
    n('charrois', 2, 4000, e('warehouseRadius', 3)),
    n('inventaires', 3, 15_000, entretien('entrepot', -0.25)),
    n('quatrieme-casier', 4, 80_000, e('warehouseSlots', 1)),
    n('grands-quais', 5, 300_000, e('warehouseRadius', 5)),
  ],
];

const COMMERCE: Noeud[][] = [
  [ // marchés
    n('poids-justes', 0, 160, or('marches', 0.15)),
    n('crieurs', 1, 700, or('marches', 0.15)),
    n('credit', 2, 3500, or('marches', 0.2)),
    n('hotel-monnaie', 4, 45_000, ouvre('b:hotel-monnaie')),
    n('lettres-de-change', 4, 95_000, or('marches', 0.25)),
    n('guilde', 5, 250_000, ouvre('b:guilde')),
    n('bourse', 6, 2_200_000, or('tout', 0.2)),
  ],
  [ // routes
    n('chemins', 0, 120, cout('routes', -0.15)),
    n('peages', 1, 600, [or('routes', 0.5), or('villages', 0.08)]),
    n('route-pierre', 2, 2400, ouvre('f:route-pierre')),
    n('ponts', 2, 3600, cout('routes', -0.15)),
    n('relais', 3, 13_000, [e('marchSpeed', 0.15), or('villages', 0.08)]),
    n('messagers', 4, 70_000, [e('marchSpeed', 0.15), or('villages', 0.15)]),
    n('voies-royales', 5, 320_000, [ouvre('f:voie-royale'), or('villages', 0.1)]),
  ],
  [ // mer et ports
    n('port', 1, 500, ouvre('b:port')),
    n('phare', 2, 2200, ouvre('b:phare')),
    n('cartes-marines', 2, 3400, e('shipRange', 0.25)),
    n('fret', 3, 15_000, e('shipGold', 0.35)),
    n('comptoir', 4, 50_000, ouvre('b:comptoir')),
    n('grand-large', 5, 300_000, e('shipRange', 0.4)),
    n('sept-courants', 6, 1_800_000, e('shipGold', 0.8)),
  ],
  [ // bateaux
    n('chantier', 2, 2800, ouvre('b:chantier'), ['com.port']),
    n('navire-marchand', 3, 10_000, ouvre('s:marchand')),
    n('cales', 3, 18_000, e('shipCapacity', 0.3)),
    n('coques-doublees', 4, 80_000, ouvre('sl:2')),
    n('hauts-mats', 5, 380_000, ouvre('sl:3')),
    n('armada', 6, 1_900_000, e('shipCapacity', 0.6)),
  ],
  [ // villages, finance et luxe
    n('colporteurs', 1, 800, or('villages', 0.15)),
    n('jours-de-marche', 2, 3800, or('villages', 0.15)),
    n('rentes', 3, 16_000, e('goldFlat', 400)),
    n('gout-du-luxe', 4, 85_000, e('luxury', 0.25)),
    n('joailliers', 5, 340_000, prod('joaillier', 0.35)),
    n('mecenes', 6, 1_700_000, e('luxury', 0.5)),
  ],
];

const AUTORITE: Noeud[][] = [
  [ // rayonnement
    n('bannieres', 0, 130, e('authorityRadius', 1)),
    n('herauts', 1, 700, e('authorityPower', 0.15)),
    n('sceau-royal', 2, 3200, e('authorityPower', 0.2)),
    n('cour-itinerante', 3, 15_000, e('authorityRadius', 2)),
    n('chartes', 4, 80_000, e('authorityPower', 0.3)),
    n('cathedrale', 5, 260_000, ouvre('b:cathedrale')),
    n('sacre', 6, 1_800_000, e('authorityPower', 0.5)),
  ],
  [ // terres et impôts
    n('bornes', 0, 170, cout('cases', -0.05)),
    n('cadastre', 1, 750, or('impots', 0.25)),
    n('dimes', 2, 3000, or('impots', 0.25)),
    n('intendants', 3, 17_000, cout('cases', -0.08)),
    n('prevots', 4, 85_000, or('impots', 0.4)),
    n('baillis', 5, 360_000, cout('cases', -0.1)),
    n('tresor-royal', 6, 2_000_000, or('impots', 0.8)),
  ],
  [ // outils d'achat
    n('arpenteurs', 0, 100, e('brushSize', 1)),
    n('achat-auto', 1, 400, ouvre('f:achat-auto')),
    n('cordeaux', 1, 650, e('brushSize', 2)),
    n('geometres', 2, 2600, e('brushSize', 3)),
    n('colons', 3, 11_000, e('brushSize', 5)),
    n('grande-marche', 4, 60_000, e('brushSize', 8)),
    n('horizon', 5, 250_000, e('brushSize', 12)),
  ],
  [ // exploration
    n('vigies', 0, 110, e('fogRadius', 1)),
    n('pisteurs', 1, 480, e('fogRadius', 2)),
    n('cartographes', 2, 2300, e('fogRadius', 2)),
    n('hautes-tours', 3, 12_000, e('fogRadius', 3)),
    n('astronomes', 4, 60_000, e('fogRadius', 4)),
  ],
  [ // savoir et diplomatie
    n('scribes', 1, 600, cout('recherches', -0.08)),
    n('ecoles', 2, 3600, cout('recherches', -0.08)),
    n('ambassadeurs', 3, 14_000, cout('soumission', -0.15)),
    n('universite', 4, 90_000, cout('recherches', -0.12)),
    n('traites', 5, 330_000, cout('soumission', -0.2)),
  ],
];

// Lanciers, archers, éclaireurs et armes en bois ne demandent aucune recherche.
const ARMEE: Noeud[][] = [
  [ // unités
    n('exercices', 1, 450, [unite('lancier', 'pv', 0.1), unite('archer', 'pv', 0.1)]),
    n('cordes-de-chanvre', 2, 2200, unite('archer', 'attaque', 0.15)),
    n('epeiste', 3, 7000, ouvre('u:epeiste')),
    n('cavalier', 3, 12_000, ouvre('u:cavalier')),
    n('siege', 3, 17_000, ouvre('u:siege')),
    n('longues-piques', 4, 60_000, unite('lancier', 'attaque', 0.25)),
    n('trebuchets', 5, 300_000, unite('siege', 'attaque', 0.35)),
  ],
  [ // armes
    n('armes-fer', 3, 5000, ouvre('armes:2')),
    n('armes-cuir', 3, 13_000, ouvre('armes:3')),
    n('armes-acier', 4, 55_000, ouvre('armes:4')),
    n('armes-argent', 4, 110_000, ouvre('armes:5')),
    n('armes-damas', 5, 400_000, ouvre('armes:6'), ['ind.forge-royale']),
    n('forge-celeste', 6, 1_500_000, ouvre('b:forge-celeste')),
    n('armes-celestes', 6, 2_500_000, ouvre('armes:7')),
  ],
  [ // commandement
    n('volee', 1, 450, ouvre('o:volee')),
    n('repli', 1, 650, ouvre('o:repli')),
    n('sergents', 2, 2700, e('trainSpeed', 0.3)),
    n('intendance', 3, 15_000, e('armyUpkeep', -0.1)),
    n('casernements', 4, 70_000, e('campCapacity', 0.25)),
    n('solde-reglee', 4, 85_000, [e('trainCost', -0.2), e('trainSpeed', 0.3)]),
    n('ost-royal', 5, 380_000, [e('campCount', 5), e('armyUpkeep', -0.1)]),
  ],
  [ // missions, blessés et héros
    n('oreilles-fines', 1, 550, e('spyPower', 0.3)),
    n('rebouteux', 2, 2500, [e('healSpeed', 0.3), e('woundedShare', 0.05)]),
    n('fourriers', 3, 11_000, e('lootMult', 0.25)),
    n('marches-forcees', 3, 18_000, e('marchSpeed', 0.2)),
    n('chirurgiens', 4, 80_000, [e('healSpeed', 0.5), e('woundedShare', 0.1)]),
    n('epopee', 5, 290_000, e('heroXp', 0.5)),
  ],
  [ // défense
    n('guetteurs', 1, 500, e('raidChance', -0.15)),
    n('fosses', 2, 2400, e('raidDamage', -0.2)),
    n('patrouilles', 3, 12_000, e('raidChance', -0.2)),
    n('feux-d-alarme', 4, 55_000, e('raidDamage', -0.3)),
    n('paix-du-roi', 5, 260_000, e('raidChance', -0.3)),
  ],
  [ // expédition
    n('pas-cadence', 2, 2800, unite('*', 'vitesse', 0.15)),
    n('navire-de-guerre', 3, 14_000, ouvre('s:guerre'), ['com.chantier']),
    n('ponts-de-debarquement', 4, 75_000, e('shipTroops', 0.4)),
    n('cottes', 4, 95_000, unite('*', 'armure', 1)),
    n('grande-traversee', 5, 350_000, e('shipTroops', 0.6)),
    n('veterans', 6, 1_800_000, [unite('*', 'pv', 0.25), unite('*', 'attaque', 0.15)]),
  ],
  [ // remparts
    n('mur-pierre', 2, 2500, ouvre('f:mur-pierre')),
    n('corvees', 3, 10_000, [entretien('rempart', -0.3), e('wallSlots', 0.25)]),
    n('muraille', 4, 50_000, ouvre('f:muraille')),
    n('machicoulis', 5, 280_000, [e('wallHp', 0.4), e('wallSlots', 0.25)]),
  ],
];

/** Préfixe des ids par branche. */
const BRANCHES: [Branch, string, Noeud[][]][] = [
  ['agriculture', 'agri', AGRICULTURE],
  ['industrie', 'ind', INDUSTRIE],
  ['commerce', 'com', COMMERCE],
  ['autorite', 'aut', AUTORITE],
  ['armee', 'arm', ARMEE],
];

function assembler(): ResearchDef[] {
  const liste: ResearchDef[] = [];
  for (const [branch, prefixe, rangees] of BRANCHES) {
    rangees.forEach((noeuds, row) => {
      noeuds.forEach((nd, i) => {
        const requires = i > 0 ? [`${prefixe}.${noeuds[i - 1]!.id}`, ...nd.aussi] : [...nd.aussi];
        liste.push({ id: `${prefixe}.${nd.id}`, branch, rank: nd.rank, cost: nd.cost, requires, effects: nd.effects, col: 0, row });
      });
    });
  }
  // Colonne = plus long chemin de prérequis dans la même branche.
  const parId = new Map(liste.map((d) => [d.id, d]));
  const profondeur = (d: ResearchDef): number =>
    d.requires.reduce((m, id) => {
      const p = parId.get(id);
      return p && p.branch === d.branch ? Math.max(m, profondeur(p) + 1) : m;
    }, 0);
  for (const d of liste) d.col = profondeur(d);
  return liste;
}

export const RECHERCHES: ResearchDef[] = assembler();
