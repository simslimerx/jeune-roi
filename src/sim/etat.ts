/**
 * Le noyau de la simulation : l'objet `Jeu`, partagé par tous les modules de
 * src/sim/. Il contient l'état public (GameState) et les agrégats privés tenus
 * à jour à chaque changement (jamais recalculés en parcourant la carte).
 *
 * Règle d'organisation : chaque module (cases, batiments, progression...)
 * modifie l'état, lève les drapeaux `sale.*` et met ses événements en file.
 * C'est cycle.ts (`finir`) qui, à la fin de chaque opération publique, remet
 * les totaux d'aplomb, vérifie rang et objectifs, puis distribue les événements.
 */
import { MAP_SIZE, MAX_ADDED_SITES, RES_COUNT, SiteKind, TERRAIN_COUNT, TILE_COUNT, Terrain } from '../contracts';
import type {
  BalanceConfig, BattleApi, BattleEstimate, BuildingStore, CheatState, Effect, EraMode, EraSpawner, GameData, GameState, GoldBreakdown,
  Flow, Enceinte, HeroSlot, MissionKind, MissionTarget, Rank, RecipeDef, Report, ShipId, SimEvents, SiteIntel, Troops, WeaponTier, WorldData,
} from '../contracts';

/** Emplacement de bâtiment libre. */
export const LIBRE = 255;

/** GameState modifiable (les contrats ne le montrent qu'en lecture). */
export type Etat = { -readonly [K in keyof GameState]: GameState[K] };

/**
 * Combinaison d'un entrepôt à un niveau donné : recette ou mélange générique.
 * Une seule par (ressources, niveau) dans une partie. `e` est son efficacité : la même
 * pour tous les entrepôts qui la portent, puisqu'ils réservent les mêmes ressources.
 */
export interface Combo {
  /** code des ressources × 8 + niveau. */
  cle: number;
  code: number;
  niveau: number;
  ressources: number[];
  /** null = bonus générique. */
  recette: RecipeDef | null;
  royaume: boolean;
  /** Effets au niveau de l'entrepôt, à pleine efficacité. */
  effets: Effect[];
  /** Bonus de production (or des commerces compris) et de consommation, par type de bâtiment. */
  prod: Float64Array;
  conso: Float64Array;
  /** Effets de rayon sur les villages et l'impôt. */
  orVillages: number;
  croissance: number;
  impots: number;
  /** Effets de royaume qui agissent sur les multiplicateurs locaux et la capacité maritime. */
  voisinage: number;
  capacite: number;
  entretien: number;
  e: number;
}

/** Part d'un groupe touchée par une combinaison de rayon. */
export interface Touche {
  combo: Combo;
  nombre: number;
  poids: number;
  conso: number;
}

/**
 * Agrégat de tous les bâtiments qui se comportent pareil face aux pénuries :
 * même type, même mode, même niveau si le type a des `levelDefs`, même zone
 * (0 = continent du château ; sinon numéro de l'île, pour la capacité maritime),
 * mêmes ressources assignées pour un entrepôt.
 */
export interface Groupe {
  cle: number;
  type: number;
  mode: number;
  /** Niveau (1..) si le type a des levelDefs, sinon 0. */
  palier: number;
  zone: number;
  produits: Flow[];
  besoins: Flow[];
  nombre: number;
  /** Poids de la consommation : somme des niveaux (ou nombre, avec des levelDefs). */
  conso: number;
  /** Somme des poids de production (niveau × gisement × voisinage × route), sans les recettes. */
  poids: number;
  /** Recettes de rayon qui touchent une partie du groupe, triées par clé. */
  touches: Touche[];
  /** Efficacité 0..1 calculée par debits.ts. */
  efficacite: number;
}

export interface Stats {
  orGagne: number;
  orDepense: number;
  ameliorations: number;
  bataillesGagnees: number;
  bataillesPerdues: number;
  lieuxSoudoyes: number;
}

/** Entrepôt dont la combinaison est active. */
export interface EntrepotActif {
  id: number;
  tile: number;
  combo: Combo;
}

export interface RouteMer {
  id: number;
  depuis: number; // port
  vers: number; // port ou -1
  tile: number; // arrivée
  bateau: ShipId;
  niveau: number;
  trajet: Int32Array;
}

/** Croissance d'un village : `avance` secondes acquises à la date `depuis`, puis `vitesse` par seconde. */
export interface Croissance {
  avance: number;
  depuis: number;
  vitesse: number;
}

// ── Armée ── (objets simples, sans Map ni tableau typé : enregistrés tels quels en JSON)

export interface Garnison {
  id: number;
  campId: number;
  nom: string;
  /** Valides : au camp, ou partis avec la mission. */
  troops: Troops;
  /** Formés ou guéris pendant que la garnison était en mission. */
  renforts: Troops;
  blesses: Troops;
  missionId: number;
}

export interface Formation {
  id: number;
  batimentId: number;
  unite: number;
  nombre: number;
  faits: number;
  garnisonId: number;
  paye: number;
  /** Secondes de travail acquises sur le soldat en cours à la date `depuis`, puis `vitesse`. */
  avance: number;
  depuis: number;
  vitesse: number;
}

export interface MissionInterne {
  id: number;
  genre: MissionKind;
  garnisonId: number;
  campId: number;
  cible: MissionTarget;
  etat: 'aller' | 'sur-place' | 'retour';
  heros: boolean;
  trajet: number[];
  parMer: boolean;
  /** Durée de l'aller entier ; dates de départ et d'arrivée du trajet en cours. */
  duree: number;
  debut: number;
  fin: number;
  butin: number;
}

/** Soldats postés sur un rempart, repérés par une case de son enceinte. */
export interface Poste { garnisonId: number; tile: number; troops: Troops }

export interface RaidActif {
  id: number;
  tile: number;
  tier: number;
  /** Date réelle de la réponse automatique. */
  limite: number;
  /** Défenseurs du BattleSetup rendu par `answerRaid('bataille')`, dans l'ordre ; null tant que l'on n'a pas répondu. */
  engages: { garnisonId: number; poste: boolean }[] | null;
}

export interface Armee {
  camps: { id: number; numero: number }[];
  prochainCamp: number;
  garnisons: Garnison[];
  prochaineGarnison: number;
  formations: Formation[];
  prochaineFormation: number;
  soins: { avance: number; depuis: number; vitesse: number };
  armes: WeaponTier;
  postes: Poste[];
  missions: MissionInterne[];
  prochaineMission: number;
  missionsReussies: Record<MissionKind, number>;
  rapports: Report[];
  prochainRapport: number;
  batailles: number;
  renseignements: Record<number, SiteIntel>;
  /** Défenseurs tombés lors d'un assaut manqué ou d'un pillage : ils se reforment peu à peu. */
  pertesLieux: Record<number, { troops: Troops; date: number }>;
  pillages: Record<number, number>;
  heros: {
    niveau: number; xp: number; garnisonId: number;
    /** Date de guérison ; 0 = valide. */
    gueri: number;
    objets: string[];
    equipes: Partial<Record<HeroSlot, string>>;
  };
  raids: {
    /** Date réelle du prochain raid possible. */
    prochain: number;
    numero: number;
    actif: RaidActif | null;
    malus: { tile: number; fin: number; part: number }[];
  };
  /** Ères terminées ; date de la prochaine en mode auto (-1 : aucune). */
  eres: { finies: number[]; prochaine: number };
}

export function nouvelleArmee(): Armee {
  return {
    camps: [], prochainCamp: 1, garnisons: [], prochaineGarnison: 1, formations: [], prochaineFormation: 1,
    soins: { avance: 0, depuis: 0, vitesse: 0 }, armes: 1, postes: [], missions: [], prochaineMission: 1,
    missionsReussies: { attaque: 0, pillage: 0, espionnage: 0, renfort: 0 },
    rapports: [], prochainRapport: 1, batailles: 0, renseignements: {}, pertesLieux: {}, pillages: {},
    heros: { niveau: 1, xp: 0, garnisonId: -1, gueri: 0, objets: [], equipes: {} },
    raids: { prochain: -1, numero: 0, actif: null, malus: [] },
    eres: { finies: [], prochaine: -1 },
  };
}

/** Multiplicateurs tirés des effets, recalculés seulement quand les effets changent. */
export interface Multiplicateurs {
  /** Par type de bâtiment, SANS les recettes de royaume (debits.ts les ajoute selon leur efficacité). */
  prod: Float64Array;
  conso: Float64Array;
  /** Effet 'armyUpkeep', sans les recettes de royaume. */
  entretienBase: number;
  voisinageBase: number;
  capaciteBase: number;
  /** Rayon des entrepôts, en cases. */
  rayonEntrepot: number;
  /** Vitesse de croissance des villages. */
  croissance: number;
  coutRoutes: number;
  coutCases: number;
  coutBatiments: number;
  coutAmeliorations: number;
  coutRecherches: number;
  voisinage: number;
  rayonAutorite: number; // cases en plus
  puissanceAutorite: number;
  brouillard: number; // rayon total
}

type Fil = { [K in keyof SimEvents]: { ev: K; p: SimEvents[K] } }[keyof SimEvents];

export interface Jeu {
  readonly etat: Etat;
  readonly monde: WorldData;
  readonly data: GameData;
  readonly bal: BalanceConfig;
  readonly deps: { spawnEra?: EraSpawner; battle?: Pick<BattleApi, 'autoResolve' | 'estimate'> };

  // ── Bâtiments ──
  /** Or réellement dépensé dans chaque bâtiment (base du remboursement). */
  readonly investi: Float64Array;
  /** Voisins compatibles comptés, non plafonnés. */
  readonly voisins: Uint16Array;
  /** Gisement × voisinage, sans les recettes. */
  readonly multBase: Float32Array;
  /** Combinaisons de rayon qui touchent chaque bâtiment (absent = aucune). */
  readonly touches: Map<number, Combo[]>;
  /** Poids de production inscrit dans le groupe (en float32 : les sommes restent exactes, donc sans dérive). */
  readonly poids: Float32Array;
  /** Tous les emplacements d'index inférieur sont occupés. */
  premierLibre: number;
  nbBatiments: number;
  /** Exemplaires par type, et par type × niveau (index type * 16 + niveau). */
  readonly nbParType: Int32Array;
  readonly nbParNiveau: Int32Array;
  /** compatible[a * nbTypes + b] = 1 si b est un voisin utile de a. */
  readonly compatible: Uint8Array;
  readonly rayonVoisinageMax: number;
  readonly groupes: Map<number, Groupe>;
  /** Groupes triés par clé : l'ordre des additions ne dépend pas de l'histoire de la partie. */
  groupesTries: Groupe[];

  // ── Cases ──
  readonly casesParTerrain: Int32Array;
  /** Cases possédées par masse de terre (index = landmass) : sert aux îles. */
  readonly casesParMasse: Int32Array;
  /** Somme non plafonnée des rayonnements d'Autorité (state.authority = min(100, somme)). */
  readonly autoriteSomme: Int32Array;
  /** Cases achetables sans contact terrestre (têtes de pont des routes maritimes, phase 2). */
  readonly tetesDePont: Set<number>;

  // ── Lieux ──
  readonly lieuxParGenre: Int32Array;
  readonly lieuxAcquis: Int32Array;
  /** Villages acquis (ids triés), et parmi eux combien sont reliés. */
  villages: number[];
  villagesRelies: number;
  readonly croissances: Map<number, Croissance>;
  /** Date du prochain village qui grandit. */
  prochaineCroissance: number;
  readonly touchesVillages: Map<number, Combo[]>;

  // ── Réseau ──
  readonly casesRoute: Set<number>;
  /** Cases de route reliées, par niveau 1..3. */
  readonly routesReliees: Int32Array;
  /** Bâtiments reliés (hors remparts). */
  batimentsRelies: number;
  /** Têtes de pont atteintes par le réseau (cases sans route). */
  readonly tetesReliees: Set<number>;

  // ── Entrepôts ──
  readonly combos: Map<number, Combo>;
  readonly idsEntrepots: Set<number>;
  entrepots: EntrepotActif[];
  /** Combinaisons de royaume retenues (une par recette). */
  royaux: Combo[];
  /** Toutes les combinaisons en service, une fois chacune. */
  combosActifs: Combo[];
  /** Entrepôts à répercuter sur leurs environs (cases). */
  readonly centresSales: Set<number>;
  readonly recettesFaites: Set<string>;
  /** Impôt par minute touché par chaque combinaison de rayon qui agit dessus. */
  impotsLocaux: { combo: Combo; base: number }[];

  // ── Mer ──
  readonly routesMer: Map<number, RouteMer>;
  prochaineRouteMer: number;
  /** Portée déjà explorée autour de chaque port (par case). */
  readonly portees: Map<number, number>;
  /** Capacité des routes de chaque île, avant l'effet 'shipCapacity'. */
  readonly capaciteIles: Map<number, number>;
  /** Production nominale et ratio de chaque île. */
  readonly iles: Map<number, { produit: number; capacite: number; ratio: number }>;
  /** Masse de terre du château. */
  readonly masse: number;
  readonly nbIles: number;

  // ── Remparts ──
  enceintes: Enceinte[];
  readonly enceinteDe: Map<number, number>;

  // ── Armée ──
  armee: Armee;
  /** Trajets terrestres déjà calculés (la terre ne bouge pas). */
  readonly trajets: Map<number, { distance: number; cases: number[] }>;
  /** Estimations déjà faites, par BattleSetup. */
  readonly estimations: Map<string, BattleEstimate>;

  // ── Débits ──
  readonly produit: Float64Array;
  readonly utilise: Float64Array;
  readonly ratio: Float64Array;
  /** Réservations hors bâtiments : armée, cases d'entrepôt (phases suivantes). */
  readonly reservations: Float64Array;
  /** Entretien de l'armée, avant l'effet 'armyUpkeep'. */
  readonly entretien: Float64Array;
  or: GoldBreakdown;

  // ── Progression ──
  readonly recherches: Set<string>;
  readonly objectifsFaits: Set<string>;
  readonly stats: Stats;

  // ── Effets ──
  effets: Effect[];
  readonly memoEffets: Map<string, number>;
  readonly deblocages: Set<string>;
  readonly mult: Multiplicateurs;

  // ── Drapeaux ──
  readonly sale: {
    effets: boolean; debits: boolean; or: boolean; taille: boolean;
    reseau: boolean; entrepots: boolean; impots: boolean; mer: boolean; enceintes: boolean; armee: boolean;
  };
  /** Efficacités des recettes de royaume au dernier calcul des effets. */
  signatureRoyaux: string;

  // ── Événements ──
  readonly fil: Fil[];
  enDistribution: boolean;
  readonly ecouteurs: Map<string, Set<(p: never) => void>>;
  /** Rectangle des cases modifiées depuis la dernière distribution. */
  readonly rect: { x0: number; y0: number; x1: number; y1: number };
  readonly batimentsModifies: Set<number>;

  // ── Tampons réutilisés ──
  readonly marque: Int32Array;
  generation: number;
  readonly prixTampon: Float64Array;
  readonly avantTampon: Int32Array;
}

export function nouvelOr(): GoldBreakdown {
  return { total: 0, impots: 0, villages: 0, routes: 0, marches: 0, maritime: 0, luxe: 0, autres: 0 };
}

function nouveauMagasin(): BuildingStore {
  // Une place par case : les tableaux ne changent jamais de référence (la
  // mémoire non touchée ne coûte rien).
  return {
    count: 0,
    type: new Uint8Array(TILE_COUNT).fill(LIBRE),
    level: new Uint8Array(TILE_COUNT),
    tile: new Int32Array(TILE_COUNT),
    localMult: new Float32Array(TILE_COUNT),
    slots: new Uint8Array(TILE_COUNT * 4),
    mode: new Uint8Array(TILE_COUNT),
    linked: new Uint8Array(TILE_COUNT),
  };
}

/** Un jeu vide : aucune case possédée, aucun bâtiment. */
export function nouveauJeu(monde: WorldData, data: GameData, deps: Jeu['deps']): Jeu {
  const nbTypes = data.buildings.length;
  const compatible = new Uint8Array(nbTypes * nbTypes);
  let rayonVoisinageMax = 0;
  for (const a of data.buildings) {
    if (!a.adjacency) continue;
    rayonVoisinageMax = Math.max(rayonVoisinageMax, a.adjacency.radius);
    for (const b of data.buildings) {
      if (b.tags.some((t) => a.adjacency!.tags.includes(t))) compatible[a.type * nbTypes + b.type] = 1;
    }
  }

  const lieux = monde.sites.length + MAX_ADDED_SITES;
  const lieuxParGenre = new Int32Array(8);
  for (const s of monde.sites) lieuxParGenre[s.kind]++;
  let conquerables = 0;
  const masses = new Set<number>();
  for (let i = 0; i < TILE_COUNT; i++) {
    if (monde.terrain[i] === Terrain.Mer) continue;
    conquerables++;
    masses.add(monde.landmass[i]);
  }

  const cheat: CheatState = { enabled: false, infiniteGold: false, autoWin: false, raidsOff: false };
  const etat: Etat = {
    world: monde,
    tileFlags: new Uint8Array(TILE_COUNT),
    buildingAt: new Int32Array(TILE_COUNT).fill(-1),
    roadLevel: new Uint8Array(TILE_COUNT),
    authority: new Uint8Array(TILE_COUNT),
    buildings: nouveauMagasin(),
    siteState: new Uint8Array(lieux),
    villageLevel: new Uint8Array(lieux),
    gold: 0,
    gameTime: 0,
    realTime: 0,
    rank: 0 as Rank,
    ownedCount: 0,
    population: 0,
    tileCap: 0,
    authorityScore: 0,
    capitalsSubdued: 0,
    capitalsTotal: monde.config.capitals,
    era: 0,
    eraMode: 'manuel' as EraMode,
    activeCapitals: lieuxParGenre[SiteKind.Capitale],
    conquerableCount: conquerables,
    worldVictory: false,
    crowned: false,
    cheat,
  };

  return {
    etat, monde, data, bal: data.balance, deps,
    investi: new Float64Array(TILE_COUNT),
    voisins: new Uint16Array(TILE_COUNT),
    multBase: new Float32Array(TILE_COUNT),
    touches: new Map(),
    poids: new Float32Array(TILE_COUNT),
    premierLibre: 0,
    nbBatiments: 0,
    nbParType: new Int32Array(nbTypes),
    nbParNiveau: new Int32Array(nbTypes * 16),
    compatible, rayonVoisinageMax,
    groupes: new Map(),
    groupesTries: [],
    casesParTerrain: new Int32Array(TERRAIN_COUNT),
    casesParMasse: new Int32Array(65536),
    autoriteSomme: new Int32Array(TILE_COUNT),
    tetesDePont: new Set(),
    lieuxParGenre,
    lieuxAcquis: new Int32Array(8),
    villages: [],
    villagesRelies: 0,
    croissances: new Map(),
    prochaineCroissance: Infinity,
    touchesVillages: new Map(),
    casesRoute: new Set(),
    routesReliees: new Int32Array(4),
    batimentsRelies: 0,
    tetesReliees: new Set(),
    combos: new Map(),
    idsEntrepots: new Set(),
    entrepots: [],
    royaux: [],
    combosActifs: [],
    centresSales: new Set(),
    recettesFaites: new Set(),
    impotsLocaux: [],
    routesMer: new Map(),
    prochaineRouteMer: 1,
    portees: new Map(),
    capaciteIles: new Map(),
    iles: new Map(),
    masse: monde.landmass[monde.startY * MAP_SIZE + monde.startX],
    nbIles: masses.size - 1,
    enceintes: [],
    enceinteDe: new Map(),
    armee: nouvelleArmee(),
    trajets: new Map(),
    estimations: new Map(),
    produit: new Float64Array(RES_COUNT),
    utilise: new Float64Array(RES_COUNT),
    ratio: new Float64Array(RES_COUNT).fill(1),
    reservations: new Float64Array(RES_COUNT),
    entretien: new Float64Array(RES_COUNT),
    or: nouvelOr(),
    recherches: new Set(),
    objectifsFaits: new Set(),
    stats: { orGagne: 0, orDepense: 0, ameliorations: 0, bataillesGagnees: 0, bataillesPerdues: 0, lieuxSoudoyes: 0 },
    effets: [],
    memoEffets: new Map(),
    deblocages: new Set(),
    mult: {
      prod: new Float64Array(nbTypes).fill(1), conso: new Float64Array(nbTypes).fill(1),
      entretienBase: 1, voisinageBase: 1, capaciteBase: 1, rayonEntrepot: data.balance.warehouseRadius, croissance: 1, coutRoutes: 1,
      coutCases: 1, coutBatiments: 1, coutAmeliorations: 1, coutRecherches: 1,
      voisinage: 1, rayonAutorite: 0, puissanceAutorite: 1, brouillard: data.balance.fogRadius,
    },
    sale: { effets: true, debits: true, or: true, taille: true, reseau: true, entrepots: true, impots: true, mer: true, enceintes: true, armee: true },
    signatureRoyaux: '',
    fil: [],
    enDistribution: false,
    ecouteurs: new Map(),
    rect: { x0: MAP_SIZE, y0: MAP_SIZE, x1: -1, y1: -1 },
    batimentsModifies: new Set(),
    marque: new Int32Array(TILE_COUNT),
    generation: 0,
    prixTampon: new Float64Array(TILE_COUNT),
    avantTampon: new Int32Array(TILE_COUNT),
  };
}

export function estCase(i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < TILE_COUNT;
}

/** Vrai si l'or suffit (toujours, avec l'or infini de la triche). */
export function peutPayer(jeu: Jeu, cout: number): boolean {
  return jeu.etat.cheat.infiniteGold || jeu.etat.gold >= cout;
}

/** Débite un achat et retourne l'or réellement dépensé (0 avec l'or infini). */
export function payer(jeu: Jeu, cout: number): number {
  if (jeu.etat.cheat.infiniteGold) return 0;
  jeu.etat.gold -= cout;
  jeu.stats.orDepense += cout;
  return cout;
}

/** Récompense, trésor, butin. */
export function gagner(jeu: Jeu, or: number): void {
  jeu.etat.gold += or;
  jeu.stats.orGagne += or;
}
