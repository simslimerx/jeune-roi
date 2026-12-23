/** Tous les textes d'interface du catalogue. Les noms et descriptions du jeu viennent de src/data. */
import type { Effect } from '../contracts';
import type { SectionId } from './modele';

export const nombre = (x: number): string =>
  x.toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(x) < 10 ? 2 : 1 }).replace(/\u202f/g, '\u00a0');
export const pourcent = (x: number): string => `${nombre(Math.round(x * 1000) / 10)}\u00a0%`;
export const signe = (x: number): string => (x >= 0 ? '+' : '\u2212') + pourcent(Math.abs(x));
const accord = (n: number, mot: string): string => `${nombre(n)}\u00a0${mot}${Math.abs(n) >= 2 ? 's' : ''}`;
export function duree(sec: number): string {
  if (sec < 60) return `${nombre(sec)}\u00a0s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}\u00a0min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h}\u00a0h\u00a0${min % 60}` : `${h}\u00a0h`;
}

export const T = {
  titre: 'Le Jeune Roi',
  sousTitre: 'Catalogue',
  titreEntier: 'Le Jeune Roi – Catalogue',
  version: (v: string, c: string) => `v${v} · ${c}`,
  jouer: 'Jouer',
  retourAccueil: 'Accueil du catalogue',
  chercher: 'Chercher : scierie, blé, cavalier…',
  chercherLabel: 'Chercher dans le catalogue',
  effacer: 'Effacer la recherche',
  sections: 'Sections du catalogue',
  filtres: 'Filtres',
  accueil: 'Accueil',
  toutes: 'Tout',
  rangTous: 'Tous les rangs',
  rangFiltre: (nom: string | null) => (nom ? `Rang : ${nom}` : 'Rang'),
  accueilTitre: 'Tout ce qui fait un royaume',
  accueilTexte: 'Ressources, bâtiments, soldats et trésors : touche une image pour voir sa fiche, puis suis les liens.',
  compte: (n: number) => (n === 0 ? 'Aucune fiche' : accord(n, 'fiche')),
  ailleurs: 'Ailleurs dans le catalogue',
  rien: 'Rien ne correspond.',
  rienConseil: 'Essaie un autre mot, ou retire les filtres.',
  retirerFiltres: 'Retirer les filtres',
  images: (x: number, y: number) => `images : ${x} / ${y}`,
  aVenir: 'À venir',
  retour: 'Retour',
  fermer: 'Fermer la fiche',
  precedent: 'Précédent',
  suivant: 'Suivant',
  choisir: 'Choisis une vignette pour ouvrir sa fiche ici.',
  verrou: (rang: string) => `Pas encore débloqué : rang ${rang}`,
  introuvable: 'Cette fiche n’existe pas (ou plus).',
  niveau: (n: number) => `Niveau ${n}`,
  choisirNiveau: 'Choisir le niveau à afficher',

  // Faits
  rang: 'Rang de déblocage',
  recherche: 'Recherche requise',
  rechercheDetail: (branche: string, rang: string, cout: string) => `${branche}, rang ${rang}, ${cout}\u00a0or`,
  cout: 'Coût',
  offert: 'Offert au départ',
  coutAmelioration: 'Amélioration',
  coutExemplaire: 'Prix du suivant',
  coutExemplaireVal: (p: string) => `${p} par exemplaire déjà bâti`,
  orVal: (n: string) => `${n}\u00a0or`,
  population: 'Population',
  autorite: 'Autorité',
  autoriteVal: (score: string, rayon: string) => `+${score}, rayon ${rayon} cases`,
  protection: 'Protège des raids',
  rayonVal: (n: string) => `rayon ${n} cases`,
  garnisons: 'Garnisons',
  garnisonsVal: (g: number, places: string) => (g > 1 ? `${g}, de ${places} places chacune` : `1, de ${places} places`),
  murs: 'Solidité des murs',
  defenseurs: 'Places de défenseurs',
  formations: 'Formations à la fois',
  lits: 'Lits de blessés',
  guerison: 'Guérison',
  parMinVal: (n: string) => `${n} par minute`,
  routesMer: 'Routes maritimes',
  entrepotCases: 'Débit par ressource',
  entrepotRayon: 'Rayon d’effet',
  casesVal: (n: string) => `${n} cases`,
  limite: 'Exemplaires',
  unique: 'Un seul par royaume',
  limiteVal: (n: number) => `${n} au plus`,
  niveaux: 'Niveaux',
  niveauxRecherche: (de: number, a: number) => (a === de ? `Niveau ${de}` : a === de + 1 ? `Niveaux ${de} et ${a}` : `Niveaux ${de} à ${a}`),
  parRecherche: (noms: string[]) => `Par la recherche ${noms.join(', puis ')}`,
  categorie: 'Famille',
  nature: 'Nature',
  brute: 'Ressource brute',
  transformee: 'Fabriquée en atelier',
  parMin: (n: string) => `${n} /min`,
  or: 'Or',
  parCent: (n: string) => `${n} /min pour 100 soldats`,

  // Blocs
  fabriqueAvec: 'Fabriqué avec (réservé par minute)',
  entretien: 'Réserve par minute',
  produit: 'Produit par minute',
  produitPar: 'Produit par',
  fabriqueAvecRes: 'Fabriqué avec',
  sertA: 'Sert à',
  sertABatiments: 'Sert à : bâtiments',
  sertASoldats: 'Sert à : soldats',
  sertAArmes: 'Sert à : niveaux d’armes',
  sertARecettes: 'Sert à : recettes d’entrepôt connues',
  sertAussi: 'Sert aussi à',
  parAtelier: (n: string, bat: string) => `${n} /min, ${bat}`,
  vivresArmee: 'vivres de l’armée',
  region: (n: string, dist: string) => `${n}\u00a0/min libres exigés pour acheter des cases à plus de ${dist} cases du château.`,
  bonusLibre: {
    or: (u: string, max: string) => `Chaque unité libre rapporte ${u} or/min (${max} au plus).`,
    autorite: (u: string, max: string) => `Chaque unité libre donne ${u} points d’Autorité (${max} au plus).`,
    routes: (u: string, max: string) => `Chaque unité libre ajoute ${u} à l’or des routes (${max} au plus).`,
    villes: (u: string, max: string) => `Chaque unité libre ajoute ${u} à l’or des villes et des cités (${max} au plus).`,
    garnison: (u: string, max: string) => `Chaque unité libre ajoute ${u} de chances qu’une garnison repousse seule un raid (${max} au plus).`,
  },
  ouConstruire: 'Où construire',
  surCarte: 'La marque sur la carte',
  exige: 'exigé',
  bonusGisement: (p: string) => `facultatif, ${p}`,
  eau: 'Une case d’eau voisine est exigée (mer, lac, rivière ou fleuve).',
  eauNavigable: 'Une case d’eau navigable voisine est exigée (mer, lac ou fleuve).',
  relie: (p: string) => `Relié au château par une route, il produit davantage : ${p} selon la route.`,
  voisinage: 'Bon voisinage',
  voisinageVal: (p: string, rayon: number, max: number, total: string) =>
    `${p} par voisin de ce type à ${rayon} cases ou moins, ${max} voisins au plus (soit ${total}).`,
  aideVoisins: 'Aide ses voisins',
  forme: 'Soldats formés ici',
  exigePar: 'Exigé par',
  regles: 'Bon à savoir',
  autreMode: (nom: string) => `Au choix : ${nom}`,

  // Terrains et gisements
  catTerrains: 'Terrains',
  catGisements: 'Gisements',
  prixCase: 'Prix de base d’une case',
  prixGisement: 'Prix de la case',
  prixGisementVal: (m: string) => `× ${m} sur un gisement`,
  pasAchetable: 'Ne s’achète pas',
  impot: 'Impôt par case',
  orMin: (n: string) => `${n}\u00a0or/min`,
  routeCase: 'Chemin de terre',
  orCase: (n: string) => `${n} or la case`,
  impossible: 'Impossible',
  navigable: 'Navigable',
  oui: 'Oui',
  non: 'Non',
  onYBatit: 'On y bâtit',
  gisementsPossibles: 'Gisements exploitables ici',
  prixDistance: 'Le prix monte avec la distance au château et baisse avec l’Autorité.',
  exploitePar: 'Exploité par',
  ouTrouver: 'Où le trouver',
  aussiIles: 'Aussi sur quelques îles, tous terrains confondus.',
  seulementCratere: 'Seulement au fond des cratères de météorite.',
  gisementDesc: 'Une richesse du sous-sol, marquée sur la carte. Elle ne s’épuise jamais.',

  // Villages
  villageAbandonne: 'Village abandonné',
  villageAbandonneDesc: 'Des toits crevés, un puits sec. Achète sa case et relie-la au château : la vie revient.',
  villageDesc: [
    'Quelques feux rallumés au bout de la route.',
    'Un four, une place et des enfants partout.',
    'Des échoppes ouvrent, les charrettes s’arrêtent.',
    'Des murs, des clochers et des marchands du monde entier.',
    'Une grande ville fière de son roi. Son or coule à flots.',
  ],
  orVillage: 'Or rapporté',
  prochain: 'Stade suivant',
  prochainVal: (d: string, nom: string) => `${nom}, après ${d} relié`,
  dernierStade: 'Dernier stade',
  prixVillage: 'Prix de sa case',
  prixVillageVal: (m: string) => `× ${m}`,
  villageRegle: 'Un village doit être relié au château par une route, terrestre ou maritime, pour rapporter et grandir.',
  villageLibre: 'Le vin libre augmente l’or des villes et des cités.',

  // Routes
  routeProd: 'Bâtiments reliés',
  routeProdVal: (p: string) => `${p} de production`,
  routeMarche: 'Troupes en marche',
  routeMarcheVal: (p: string) => `${p} de vitesse`,
  routePeage: 'Péage',
  routePeageVal: (n: string) => `${n} or/min la case`,
  routePrix: 'Prix par case, selon le terrain',
  routeSegment: 'Route',
  pont: 'Pont',
  grandPont: 'Grand pont',
  routeRegle: 'Sans route, un bâtiment tourne à son rythme de base : rien n’est jamais bloqué.',

  // Bateaux
  ouverture: 'Ouvrir une route',
  ouvertureVal: (a: string, b: string) => `${a} or, plus ${b} par case de trajet`,
  portee: 'Portée',
  capacite: 'Capacité',
  capaciteVal: (n: string) => `${n} ressources/min`,
  commerce: 'Commerce',
  commerceVal: (n: string) => `${n} or/min pour 10 cases`,
  soldatsABord: 'Places de soldats',
  aucun: 'Aucune',
  bateauxLies: 'Bâtiments du bord de l’eau',

  // Armée
  catUnites: 'Soldats',
  catArmes: 'Niveaux d’armes',
  formation: 'Formation',
  formationVal: (or: string, d: string) => `${or} or et ${d} par soldat`,
  pv: 'Points de vie',
  attaque: 'Attaque',
  attaqueVal: (a: string, c: string) => `${a}, ${c} coups par seconde`,
  armure: 'Armure',
  porteeUnite: 'Portée',
  melee: 'Mêlée',
  vitesse: 'Vitesse en bataille',
  marche: 'Marche sur la carte',
  marcheVal: (n: string) => `${n} cases/min`,
  place: 'Place occupée',
  portage: 'Butin porté',
  murFort: 'Contre les murs',
  foisVal: (n: string) => `× ${n}`,
  espion: 'Espionne les lieux ennemis',
  fortContre: 'Fort contre',
  craint: 'Craint',
  frappeMal: 'Frappe mal',
  degats: (n: string) => `dégâts × ${n}`,
  subit: (n: string) => `subit × ${n}`,
  formeDans: 'Formé dans',
  entretien100: 'Entretien pour 100 soldats',
  equipement: 'Avec chaque niveau d’armes',
  bonus: 'Bonus de combat',
  bonusVal: (a: string, p: string) => `attaque × ${a}, vie × ${p}`,
  armureVal: (n: string) => `+${n}`,
  entretienArmes: 'Équipement réservé pour 100 soldats',
  painEnPlus: 'S’ajoute à l’entretien propre de chaque unité (pain, chevaux…).',
  unitesPermises: 'Unités formées à ce niveau',
  batimentExige: 'Bâtiment exigé',
  effetSpecial: 'Effet spécial',
  facultatif: 'Ce niveau est facultatif : on peut gagner sans lui.',
  penurie: (p: string) => `Si l’entretien manque, l’armée devient moins efficace (jamais sous ${p}). Personne ne déserte.`,

  // Recettes
  catConnues: 'Connues',
  catSecretes: 'À découvrir',
  recetteSecrete: (n: number) => `Recette secrète n° ${n}`,
  ingredients: 'À mettre dans l’entrepôt',
  nbRessources: 'Ressources',
  indice: 'Indice',
  porteeRoyaume: 'Tout le royaume',
  porteeRecette: 'Portée',
  porteeRayon: (n: string) => `Autour de l’entrepôt, ${n} cases`,
  rangConseille: 'Rang conseillé',
  recetteRegle: 'L’ordre ne compte pas. Une même recette ne se cumule pas dans la même zone.',
  recetteSecreteRegle: 'Essaie des combinaisons dans un entrepôt : même ratées, elles donnent un petit bonus.',
  recetteDebit: (n: string) => `${n} /min par niveau`,
  recettesConnues: 'Recettes connues',
  recettesSecretes: (n: number) => (n > 1 ? `${n} autres recettes restent à découvrir.` : `${n} autre recette reste à découvrir.`),
  generique: (e: string) => `Sans recette, l’entrepôt donne quand même autour de lui : ${e}.`,

  // Rangs
  rangNumero: (n: number, total: number) => `${n} sur ${total}`,
  position: 'Rang',
  positionArmes: 'Niveau',
  conditions: 'Pour l’atteindre',
  depart: 'C’est le rang de départ.',
  besoinAutorite: 'Autorité',
  besoinPopulation: 'Population',
  besoinCases: 'Cases possédées',
  besoinVillages: 'Villages reliés',
  besoinCapitales: 'Capitales soumises',
  besoinCapitalesVal: (p: string) => `${p} de celles de la partie`,
  accorde: 'Accorde pour toujours',
  debloque: (section: string) => `Débloque : ${section}`,
  recherches: (n: number) => `${n} recherches deviennent accessibles.`,

  // Lieux
  lieux: {
    camp: ['Camp de bandits', 'Des pillards retranchés qui gardent les terres alentour. Bats-les ou achète leur départ.'],
    fort: ['Fort', 'Un avant-poste d’un royaume rival, avec de vrais murs et une vraie garnison.'],
    capitale: ['Capitale rivale', 'Le siège d’un souverain ennemi. Les soumettre toutes mène au couronnement.'],
    legende: ['Lieu légendaire', 'Un endroit dont on parle à voix basse. Le découvrir raconte une histoire et donne un bienfait durable.'],
    tresor: ['Trésor', 'De l’or oublié, le plus souvent sur une île. Il est à toi dès que tu achètes sa case.'],
    cratere: ['Cratère de météorite', 'Une lueur violette dans la nuit. C’est le seul endroit où l’on trouve du fer céleste.'],
  } as Record<string, readonly [string, string]>,
  etatNeutre: 'Avant',
  etatSoumis: 'À toi',
  gardiens: 'Défenseurs',
  gardiensVal: (a: string, b: string) => `de ${a} à ${b} selon la difficulté`,
  armesEnnemies: 'Leurs armes',
  armesEnnemiesVal: (a: string, b: string) => (a === b ? a : `${a} à ${b}`),
  soumissionOr: 'Soumission contre de l’or',
  aPartirDe: (n: string) => `à partir de ${n} or`,
  butin: 'Butin',
  butinVal: (n: string) => `${n} or × difficulté`,
  nombreParDefaut: 'Sur la carte',
  nombreParDefautVal: (n: string) => `${n} par défaut`,
  bienfaits: 'Bienfaits',
  bienfaitsVal: (n: string) => `${n} lieux, un bienfait chacun`,
  objetHeros: 'Objet pour le héros',
  chance: (p: string) => `${p} de chances`,
  pieces: 'Ce qu’on y exploite',
  lieuGarde: 'Un lieu gardé bloque l’achat des cases autour de lui tant qu’il n’est pas soumis.',
} as const;

export const NOMS_SECTIONS: Record<SectionId, string> = {
  ressources: 'Ressources', batiments: 'Bâtiments', terrains: 'Terrains', villages: 'Villages', routes: 'Routes',
  bateaux: 'Bateaux', armee: 'Armée', recettes: 'Recettes', rangs: 'Rangs', lieux: 'Lieux',
};
export const TEXTES_SECTIONS: Record<SectionId, string> = {
  ressources: 'Ce que le royaume produit, minute après minute.',
  batiments: 'Chaque bâtiment et ses niveaux.',
  terrains: 'Où bâtir, et ce que cache le sol.',
  villages: 'De la ruine à la cité.',
  routes: 'Le lien entre tout ce que tu bâtis.',
  bateaux: 'Pour les îles et le grand commerce.',
  armee: 'Les soldats et leurs sept niveaux d’armes.',
  recettes: 'Les mélanges d’entrepôt, connus ou secrets.',
  rangs: 'Le chemin du hameau à la couronne.',
  lieux: 'Ce qui t’attend dans le brouillard.',
};

const SOURCES = { villages: 'des villages', routes: 'des routes', impots: 'des impôts', marches: 'des marchés', tout: '' } as const;
const COUTS = { cases: 'des cases', batiments: 'des bâtiments', routes: 'des routes', recherches: 'des recherches', soumission: 'de la soumission', ameliorations: 'des améliorations' } as const;
const STATS = { pv: 'vie', attaque: 'attaque', vitesse: 'vitesse', portee: 'portée', armure: 'armure' } as const;
const MULTS: Partial<Record<Effect['kind'], string>> = {
  adjacencyMult: 'de bonus de voisinage', authorityPower: 'd’Autorité', villageGrowth: 'de croissance des villages', campCapacity: 'de places dans les camps',
  trainSpeed: 'de vitesse de formation', trainCost: 'sur le coût de formation', armyUpkeep: 'sur l’entretien de l’armée', healSpeed: 'de vitesse de guérison',
  woundedShare: 'de soldats blessés plutôt que tués', marchSpeed: 'de vitesse des troupes', lootMult: 'de butin', spyPower: 'd’espionnage', heroXp: 'd’expérience du héros',
  raidChance: 'de raids', raidDamage: 'de dégâts des raids', wallSlots: 'de places sur les remparts', wallHp: 'de solidité des remparts',
  shipCapacity: 'de capacité des bateaux', shipRange: 'de portée des bateaux', shipGold: 'd’or du commerce maritime', shipTroops: 'de soldats à bord', luxury: 'de bienfaits du luxe',
};
const PLATS: Partial<Record<Effect['kind'], string>> = {
  authorityRadius: 'au rayon d’Autorité (cases)', fogRadius: 'à la vue dans le brouillard (cases)', brushSize: 'à la taille du pinceau d’achat', campCount: 'camp militaire permis',
  warehouseSlots: 'ressource par entrepôt', warehouseRadius: 'au rayon des entrepôts', buildingMaxLevel: 'niveau de bâtiment', goldFlat: 'or par minute',
};

/** Un effet du jeu en une courte ligne. `nomCible` traduit un id de bâtiment ou une famille. */
export function texteEffet(e: Effect, nomCible: (cible: string) => string): string {
  switch (e.kind) {
    case 'prodMult': return e.target === '*' ? `${signe(e.value)} de production` : `${signe(e.value)} de production (${nomCible(e.target)})`;
    case 'upkeepMult': return e.target === '*' ? `${signe(e.value)} de débits réservés` : `${signe(e.value)} de débits réservés (${nomCible(e.target)})`;
    case 'goldMult': return e.source === 'tout' ? `${signe(e.value)} de tout l’or` : `${signe(e.value)} d’or ${SOURCES[e.source]}`;
    case 'costMult': return `${signe(e.value)} sur le prix ${COUTS[e.target]}`;
    case 'unitStat': return `${e.stat === 'armure' ? `+${nombre(e.value)}` : signe(e.value)} ${STATS[e.stat]} (${e.unit === '*' ? 'toute l’armée' : nomCible(e.unit)})`;
    case 'unlock': return nomCible(e.what);
    default: {
      const mult = MULTS[e.kind];
      return mult ? `${signe(e.value)} ${mult}` : `${e.value >= 0 ? '+' : ''}${nombre(e.value)} ${PLATS[e.kind] ?? e.kind}`;
    }
  }
}
/** Ordres de bataille et fonctions, que les données ne nomment pas ailleurs. */
export const NOMS_ACQUIS: Record<string, string> = {
  'o:charge': 'Ordre de bataille : charge', 'o:volee': 'Ordre de bataille : volée de flèches', 'o:repli': 'Ordre de bataille : repli',
};
