/**
 * LE JEUNE ROI : contrats partagés entre modules.
 *
 * Ce fichier est le SEUL langage commun entre les agents. Il ne contient que
 * des types, des énumérations et des constantes : aucune logique.
 * Seul le chef de projet le modifie. Si un contrat te bloque, signale-le dans
 * ton rapport final plutôt que de le contourner.
 *
 * Dossiers et propriétaires :
 *   src/data/    Conception  (définitions du jeu, équilibrage, textes du jeu)
 *   src/map/     Carte       (génération, rendu WebGL, caméra, brouillard, mini-carte)
 *   src/sim/     Économie    (simulation pure, sans DOM ; sauvegarde)
 *   src/battle/  Batailles   (combat temps réel + résolution automatique)
 *   src/ui/      Interface   (panneaux DOM, contrôles, tutoriel, assemblage de l'appli)
 *   src/art/     Images      (SVG par code, atlas)
 *   src/audio/   Son         (Web Audio)
 *   src/catalogue/ Catalogue (page catalogue.html et aide en jeu ; lit data + art, ne recopie rien)
 *   tests/       Tests       (robot joueur, tests, performance)
 *
 * Règles d'import : sim n'importe que contracts + data. map n'importe que
 * contracts + art (+ data pour les noms). battle n'importe que contracts + data
 * + art. ui peut tout importer. Personne n'importe ui.
 */

// ───────────────────────────── Carte ─────────────────────────────

export const MAP_SIZE = 700;
export const TILE_COUNT = MAP_SIZE * MAP_SIZE;

/** Index d'une case : i = y * MAP_SIZE + x. */
export type TileIndex = number;

export const enum Terrain {
  Mer = 0, // océan : jamais achetable, navigable ; entoure le continent et les îles
  Cote = 1, // plage : terre adjacente à la mer (sel, ports de pêche)
  Lac = 2, // eau douce, achetable
  Riviere = 3, // petite rivière, achetable, une route dessus = pont ; non navigable
  Plaine = 4, // blé, houblon
  Prairie = 5, // laine
  Foret = 6, // bois
  Colline = 7, // pierre
  Montagne = 8, // minerai de fer, charbon
  Marais = 9, // cher, peu utile (argile possible)
  Fleuve = 10, // grande rivière : achetable, navigable (ports), une route dessus = grand pont coûteux
}
export const TERRAIN_COUNT = 11;

/** Eau navigable par les bateaux : Mer, Lac, Fleuve. (Riviere ne l'est pas.) */
export const NAVIGABLE: readonly Terrain[] = [Terrain.Mer, Terrain.Lac, Terrain.Fleuve];

export const enum Deposit {
  Aucun = 0,
  Fer = 1,
  Charbon = 2,
  Argile = 3,
  Sel = 4,
  Pierre = 5,
  Diamants = 6, // rare : montagne et certaines îles ; exigé par la mine de diamants
  Argent = 7, // en montagne ; bonus pour la mine d'argent
  Celeste = 8, // fer céleste : uniquement sur la case d'un cratère de météorite (SiteKind.Cratere)
  Gemmes = 9, // pierres précieuses : montagne et colline, moins rares que les diamants
}
export const DEPOSIT_COUNT = 10;

export const enum SiteKind {
  Village = 0, // village abandonné à rallier (config.villages)
  Camp = 1, // camp de bandits (config.camps), gardé
  Fort = 2, // fort, gardé (3 à 4 par capitale, 6 au minimum, 45 au maximum)
  Capitale = 3, // capitale rivale (config.capitals, 1..20), gardée
  Legende = 4, // lieu légendaire (20), avec récit
  Tresor = 5, // trésor (~15, surtout sur les îles) : or gagné une fois quand la case est achetée
  /**
   * Cratère de météorite (5 à 8), loin du départ, dans une zone gardée ou sur
   * une île reculée. Sa case porte Deposit.Celeste. Lueur bleu-violet sur la
   * carte, court récit à la découverte. Au moins 3 sont atteignables.
   */
  Cratere = 6,
}

export interface Site {
  /** Index dans WorldData.sites. */
  id: number;
  kind: SiteKind;
  x: number;
  y: number;
  /** Rayon (en cases, distance euclidienne) de la zone gardée ; 0 si non gardé. */
  guardRadius: number;
  /** Difficulté 1..10, croît avec la distance au départ. */
  tier: number;
  /** Vrai si le lieu est sur une île (landmass >= 2). */
  island: boolean;
  /** Ère d'apparition : 0 = présent dès la génération ; 1+ = ajouté par une Ère. Champ facultatif (absent = 0). */
  era?: number;
  /** Royaume rival auquel le lieu appartient (0..capitals-1, puis numéros suivants pour les rivaux des Ères) ou -1. Couleur et nom : realm modulo 20. */
  realm: number;
  /** Legende : index 0..19 du récit. Cratere : index 0..7 du récit de cratère. Sinon -1. */
  legendId: number;
}

/**
 * Réglages d'une nouvelle partie, choisis à l'écran de configuration. Ils font
 * partie de la sauvegarde avec la graine et ne changent plus ensuite.
 */
export interface WorldConfig {
  seed: number; // entier 32 bits non signé
  villages: number; // 50..800, défaut 400
  camps: number; // 0..200, défaut 60
  capitals: number; // 1..20, défaut 8
}

export const WORLD_CONFIG_LIMITS = {
  villages: { min: 50, max: 800, def: 400 },
  camps: { min: 0, max: 200, def: 60 },
  capitals: { min: 1, max: 20, def: 8 },
} as const;

export type WorldPreset = 'paisible' | 'normal' | 'conquerant';
/** Préréglages rapides (la graine reste libre). */
export const WORLD_PRESETS: Record<WorldPreset, Omit<WorldConfig, 'seed'>> = {
  paisible: { villages: 600, camps: 20, capitals: 4 },
  normal: { villages: 400, camps: 60, capitals: 8 },
  conquerant: { villages: 300, camps: 140, capitals: 14 },
};
export const MAX_REALMS = 20;

/**
 * Monde généré. Purement numérique pour traverser postMessage sans coût.
 * Déterministe : même WorldConfig => mêmes tableaux, octet pour octet.
 */
export interface WorldData {
  /** Réglages demandés. Les nombres réels de lieux sont dans `sites` (le générateur respecte exactement capitals, et villages/camps sauf impossibilité géographique). */
  config: WorldConfig;
  /** Graine réellement utilisée (= config.seed, ou une graine dérivée si la vérification a exigé une nouvelle tentative ; toujours la même pour un même config). */
  seed: number;
  size: number; // = MAP_SIZE
  terrain: Uint8Array; // Terrain par case
  deposit: Uint8Array; // Deposit par case
  /** Bruit 0..255 par case pour varier le dessin (variante de tuile, teinte). */
  variant: Uint8Array;
  /** Index du lieu posé sur la case, ou -1. */
  siteAt: Int16Array;
  /** Index du lieu gardé qui bloque la case, ou -1. */
  guardOf: Int16Array;
  /**
   * Masse de terre connexe (4-voisins, tout sauf Mer) : 0 = mer, 1 = continent
   * du départ, 2+ = îles (par taille décroissante).
   */
  landmass: Uint16Array;
  /**
   * Plan d'eau navigable connexe (8-voisins sur Mer/Lac/Fleuve) : 0 = non
   * navigable, 1 = océan principal, 2+ = lacs, mers intérieures, fleuves isolés.
   * Un fleuve qui se jette dans la mer porte le même numéro que cette mer.
   */
  waterBody: Uint16Array;
  sites: Site[];
  /** Case de départ (le château du joueur), près du centre. */
  startX: number;
  startY: number;
}

export interface GenProgress {
  /** 0..1 */
  ratio: number;
  /** Clé d'étape, ex. 'relief', 'rivieres', 'biomes', 'gisements', 'lieux', 'verification'. */
  step: string;
}

/** Fourni par src/map/. generateWorld est pur (Node et worker). */
export interface MapGenApi {
  generateWorld(config: WorldConfig, onProgress?: (p: GenProgress) => void): WorldData;
  /** Lance la génération dans un Web Worker. */
  generateWorldAsync(config: WorldConfig, onProgress?: (p: GenProgress) => void): Promise<WorldData>;
  /** Voir EraSpawner. */
  spawnEra: EraSpawner;
}

/** Nombre maximal de lieux ajoutés en cours de partie (Ères) : les tableaux par lieu de GameState ont cette marge. */
export const MAX_ADDED_SITES = 400;

/**
 * Choisit où placer les nouveaux rivaux d'une Ère (après le couronnement).
 * Fonction pure et déterministe (graine = world.seed + era) : ne modifie rien,
 * retourne les nouveaux lieux (capitales, avec quelques forts et camps autour),
 * `id` déjà numérotés à la suite de world.sites.
 * Règles : jamais sur une case possédée ni à moins de `minGap` cases d'une case
 * possédée ; zones gardées sans chevauchement avec les zones existantes ; chaque
 * capitale atteignable par terre ou par mer ; `capitals` peut être réduit (même
 * à 0) faute de place. Le moteur (src/sim) inscrit ensuite ces lieux dans
 * world.sites, world.siteAt et world.guardOf, et les enregistre dans la sauvegarde.
 */
export type EraSpawner = (
  world: WorldData,
  tileFlags: Uint8Array,
  era: number,
  capitals: number,
) => Site[];

// ───────────────────────── État des cases ─────────────────────────

/** Bits de GameState.tileFlags. */
export const enum TileFlag {
  Owned = 1,
  Revealed = 2, // le brouillard est levé
  Road = 4,
  /** Case sous l'effet d'un raid (baisse de production locale). */
  Raided = 8,
}

// ─────────────────────────── Ressources ───────────────────────────

/** Les 32 ressources-débits. L'or n'en fait pas partie : c'est le seul stock. */
export const enum Res {
  Bois = 0,
  Pierre = 1,
  Argile = 2,
  Ble = 3,
  Houblon = 4,
  Laine = 5,
  Poisson = 6,
  Sel = 7,
  Minerai = 8,
  Charbon = 9,
  Planches = 10,
  Briques = 11,
  Farine = 12,
  Pain = 13,
  Biere = 14,
  Etoffe = 15,
  Vivres = 16, // vivres salés
  Fer = 17,
  Outils = 18,
  Armes = 19,
  Diamants = 20, // mine de diamants, sur gisement rare
  Argent = 21, // le métal (la monnaie, c'est l'or) ; mine en montagne
  Cuir = 22, // élevage et tannerie, en prairie
  Acier = 23, // fer + charbon, aciérie
  Damas = 24, // acier de Damas : acier + argent, forge royale
  Bijoux = 25, // joaillier : gemmes + argent, ou diamants + argent (meilleur rendement) ; luxe : or et Autorité
  Celeste = 26, // fer céleste : la ressource la plus rare, débit très faible, cratères seulement
  Chevaux = 27, // écurie en prairie, consomme du blé ; cavalerie, rendement des routes
  Vin = 28, // vignoble sur colline ; luxe : or des villes et des cités
  Miel = 29, // rucher en forêt ou prairie ; bonus aux fermes voisines, recettes
  Gemmes = 30, // pierres précieuses (rubis, saphirs, émeraudes)
  ArmesBois = 31, // armes en bois (gourdins, lances, arcs simples) : planches seulement, atelier peu coûteux, rang Village
}
export const RES_COUNT = 32;

/** Clés texte stables des ressources (index = Res). Servent aux sauvegardes et aux icônes. */
export const RES_KEYS = [
  'bois', 'pierre', 'argile', 'ble', 'houblon', 'laine', 'poisson', 'sel', 'minerai', 'charbon',
  'planches', 'briques', 'farine', 'pain', 'biere', 'etoffe', 'vivres', 'fer', 'outils', 'armes',
  'diamants', 'argent', 'cuir', 'acier', 'damas', 'bijoux',
  'celeste', 'chevaux', 'vin', 'miel', 'gemmes', 'armesbois',
] as const;
export type ResKey = (typeof RES_KEYS)[number];

/** Débit par minute d'une ressource. */
export interface Flow {
  res: Res;
  perMin: number;
}

export interface ResourceDef {
  res: Res;
  key: ResKey;
  /** Rang (0..6) auquel la ressource apparaît dans l'interface. */
  unlockRank: number;
  raw: boolean;
  /** Groupe d'affichage : l'interface replie les 31 ressources par catégorie. */
  category: ResCategory;
}

export type ResCategory = 'vivres' | 'materiaux' | 'metaux' | 'artisanat' | 'luxe' | 'guerre';
export const RES_CATEGORIES: ResCategory[] = ['vivres', 'materiaux', 'metaux', 'artisanat', 'luxe', 'guerre'];

// ─────────────────────────── Progression ───────────────────────────

/** 0 Hameau, 1 Village, 2 Bourg, 3 Comté, 4 Duché, 5 Royaume, 6 Couronne. */
export type Rank = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const RANK_COUNT = 7;

export interface RankDef {
  rank: Rank;
  key: string; // 'hameau', 'village', ...
  /** Conditions pour ATTEINDRE ce rang (toutes requises). Rang 0 : aucune. */
  needAuthority: number; // score d'Autorité total
  needTiles: number; // cases possédées
  needVillages: number; // villages reliés
  /** Part des capitales de la partie à avoir soumises (0..1, arrondie vers le haut) : s'adapte au nombre choisi. */
  needCapitalShare: number;
  /** Effets permanents accordés en atteignant le rang. */
  effects: Effect[];
}

export type Branch = 'agriculture' | 'industrie' | 'commerce' | 'autorite' | 'armee';

export interface ResearchDef {
  id: string; // clé stable, ex. 'agri.rotation'
  branch: Branch;
  /** Rang minimal pour l'acheter. */
  rank: Rank;
  /** Coût en or. */
  cost: number;
  /** Recherches préalables (ids). */
  requires: string[];
  effects: Effect[];
  /** Position dans l'arbre de la branche : colonne (profondeur) et ligne. */
  col: number;
  row: number;
}

/**
 * Effet générique, utilisé par les recherches, les recettes d'entrepôt, les
 * rangs, les reliques et les lieux soumis. Les valeurs « mult » sont additives
 * entre elles : +0.15 et +0.10 donnent ×1.25. Une valeur négative réduit.
 */
export type Effect =
  /** Production d'une famille de bâtiments (tag), d'un bâtiment (id) ou de tout ('*'). */
  | { kind: 'prodMult'; target: string; value: number }
  /** Or par source. */
  | { kind: 'goldMult'; source: 'villages' | 'routes' | 'impots' | 'marches' | 'tout'; value: number }
  /** Coûts en or. value négatif = moins cher. */
  | { kind: 'costMult'; target: 'cases' | 'batiments' | 'routes' | 'recherches' | 'soumission' | 'ameliorations'; value: number }
  /** Débit réservé par les bâtiments d'un tag (ou '*'). value négatif = consomme moins. */
  | { kind: 'upkeepMult'; target: string; value: number }
  /** Bonus de voisinage plus fort. */
  | { kind: 'adjacencyMult'; value: number }
  | { kind: 'authorityRadius'; value: number } // cases en plus
  | { kind: 'authorityPower'; value: number } // mult du score et du rabais
  | { kind: 'villageGrowth'; value: number } // mult de vitesse
  | { kind: 'fogRadius'; value: number } // cases en plus
  | { kind: 'brushSize'; value: number } // taille max du pinceau en plus
  | { kind: 'armyGroups'; value: number } // groupes en plus
  | { kind: 'armyRecovery'; value: number } // mult de vitesse de rétablissement
  | { kind: 'unitStat'; unit: UnitId | '*'; stat: 'pv' | 'attaque' | 'vitesse' | 'portee' | 'armure'; value: number }
  | { kind: 'raidChance'; value: number } // négatif = raids plus rares
  | { kind: 'raidDamage'; value: number } // négatif = baisse de production moindre
  | { kind: 'warehouseSlots'; value: number } // cases de ressource en plus (max 4)
  | { kind: 'warehouseRadius'; value: number }
  | { kind: 'buildingMaxLevel'; value: number } // niveaux en plus
  | { kind: 'goldFlat'; value: number } // or par minute
  | { kind: 'shipCapacity'; value: number } // mult de capacité des routes maritimes
  | { kind: 'shipRange'; value: number } // mult de portée des bateaux
  | { kind: 'shipGold'; value: number } // mult d'or du commerce maritime
  | { kind: 'shipTroops'; value: number } // groupes transportables en plus
  | { kind: 'luxury'; value: number } // mult des bonus tirés des ressources de luxe (bijoux, vin)
  /**
   * Débloque un bâtiment ('b:scierie'), une unité ('u:cavalier'), un ordre
   * ('o:volee'), un bateau ('s:marchand'), un niveau de bateau ('sl:2', 'sl:3'),
   * un niveau d'armes ('armes:2'..'armes:7') ou une fonction ('f:achat-auto').
   */
  | { kind: 'unlock'; what: string };

// ─────────────────────────── Bâtiments ───────────────────────────

export type BuildingCategory = 'royal' | 'recolte' | 'transformation' | 'commerce' | 'militaire' | 'entrepot' | 'maritime';

export interface BuildingDef {
  /** Index numérique stable (position dans le tableau des définitions). Ne jamais réordonner. */
  type: number;
  id: string; // 'chateau', 'bucheron', 'scierie'...
  category: BuildingCategory;
  /** Familles pour les effets et le voisinage, ex. ['forge', 'metal']. */
  tags: string[];
  unlockRank: Rank;
  /** Si vrai, n'apparaît qu'après un Effect unlock 'b:<id>'. */
  needsUnlock: boolean;
  /** Coût en or au niveau 1. Niveau n : cost × levelCostMult^(n-1). */
  cost: number;
  levelCostMult: number;
  maxLevel: number;
  /** Chaque exemplaire déjà bâti augmente le coût : cost × (1 + countCostStep × n). Garder petit (linéaire, jamais exponentiel). */
  countCostStep: number;
  /** Terrains où l'on peut bâtir. */
  terrains: Terrain[];
  /** Si défini : exige ce gisement sur la case, OU (si depositOptional) le gisement multiplie la production. */
  deposit: Deposit;
  depositOptional: boolean;
  depositBonus: number; // ex. 1.5 => +150 % sur gisement
  /** Exige une case d'eau (Mer, Lac, Riviere, Fleuve) parmi les 8 voisines. */
  needsWater: boolean;
  /** Exige une case d'eau NAVIGABLE (Mer, Lac, Fleuve) parmi les 8 voisines : port, chantier naval, phare. */
  needsNavigable: boolean;
  /** Rôle maritime : 'port' (extrémité de route maritime), 'chantier' (débloque et améliore les bateaux), 'phare' (portée et capacité des ports proches). */
  naval: 'port' | 'chantier' | 'phare' | null;
  /** Débits produits au niveau 1 (× niveau × multiplicateurs). */
  produces: Flow[];
  /** Débits réservés au niveau 1 (× niveau). */
  consumes: Flow[];
  /**
   * Recettes de rechange (joaillier : diamants + argent au lieu de gemmes +
   * argent). Mode 0 = produces/consumes ci-dessus ; mode n = modes[n-1].
   */
  modes: { key: string; produces: Flow[]; consumes: Flow[] }[];
  /** Or par minute produit au niveau 1 (marchés, château). */
  goldPerMin: number;
  /** Autorité : rayon en cases et points de score. 0 si aucun. */
  authorityRadius: number;
  authorityScore: number;
  /** Bonus de voisinage : +bonus par voisin portant un de ces tags dans le rayon, plafonné à max voisins. */
  adjacency: { tags: string[]; radius: number; bonus: number; max: number } | null;
  /** Défense contre les raids : rayon de protection (tours, garnisons). 0 si aucun. */
  guardRadius: number;
  /** Maximum d'exemplaires (0 = illimité). Le château : 1. */
  limit: number;
  /**
   * Remparts : 'mur' (segment, se raccorde seul aux voisins), 'porte' (laisse
   * passer une route : la case compte comme une route), 'tour' (tour de rempart,
   * pour les coins). null pour les autres bâtiments. Les trois ont 3 niveaux :
   * 1 palissade en bois, 2 mur de pierre, 3 muraille fortifiée.
   */
  wall: 'mur' | 'porte' | 'tour' | null;
  /** Places de troupes (en groupes, fractions permises : 0.25 par segment) au niveau 1 ; × wallSlotsLevelMult[niveau]. L'enceinte arrondit la somme vers le bas, 1 au minimum. */
  garrisonSlots: number;
  /**
   * Si défini, remplace cost/consumes niveau par niveau (index 0 = niveau 1).
   * Sert aux remparts : planches, puis pierre, puis pierre + briques + fer.
   * `unlock` : clé d'Effect unlock exigée pour ce niveau (ex. 'f:mur-pierre'), ou null.
   */
  levelDefs: { key: string; cost: number; consumes: Flow[]; unlock: string | null }[] | null;
}

// ───────────────────── Entrepôts et recettes ─────────────────────

export interface RecipeDef {
  id: string; // 'festin'
  /** 2 à 4 ressources, sans ordre ni doublon. */
  resources: Res[];
  /** 'rayon' : effet local autour de l'entrepôt. 'royaume' : partout. */
  scope: 'rayon' | 'royaume';
  effects: Effect[];
  /** Visible dans le livre dès le départ (sinon à découvrir ; un indice est affiché). */
  known: boolean;
  rank: Rank; // rang conseillé, sert à trier le livre
}

// ─────────────────────────── Navigation ───────────────────────────

export type ShipId = 'barque' | 'marchand' | 'guerre';
export const SHIP_IDS: ShipId[] = ['barque', 'marchand', 'guerre'];

export interface ShipDef {
  id: ShipId;
  /** Coût en or pour ouvrir une route avec ce bateau : cost + costPerTile × longueur. */
  cost: number;
  costPerTile: number;
  /** Longueur maximale du trajet sur l'eau, en cases. */
  range: number;
  /** Capacité : débit total (toutes ressources, par minute) que la route peut relier à l'économie, au niveau 1. */
  capacity: number;
  /** Or par minute au niveau 1, par 10 cases de trajet (commerce). */
  goldPer10Tiles: number;
  /** Groupes de soldats transportables (0 = ne transporte pas l'armée). */
  troops: number;
  /** Niveaux 1..maxLevel : capacité, or et troupes × levelMult^(n-1) ; coût d'amélioration cost × levelCostMult^(n-1). */
  maxLevel: number;
  levelMult: number;
  levelCostMult: number;
}

/**
 * Route maritime : d'un port à un autre port, ou d'un port à une case de terre
 * découverte au bord de la même eau (tête de pont : cette case devient
 * achetable comme si elle touchait le royaume).
 */
export interface SeaRoute {
  id: number;
  fromPort: number; // id d'instance du bâtiment port
  toPort: number; // id d'instance, ou -1 si tête de pont
  toTile: TileIndex; // case de terre d'arrivée (case du port d'arrivée ou tête de pont)
  ship: ShipId;
  level: number;
  /** Trajet sur l'eau, case par case (pour dessiner les bateaux). */
  path: Int32Array;
  capacity: number; // débit/min relié, effets compris
  goldPerMin: number;
}

// ─────────────────────────── Armée ───────────────────────────

export type UnitId = 'lancier' | 'archer' | 'epeiste' | 'cavalier' | 'siege';
export const UNIT_IDS: UnitId[] = ['lancier', 'archer', 'epeiste', 'cavalier', 'siege'];
export type BattleOrder = 'charge' | 'volee' | 'repli';

export interface UnitDef {
  id: UnitId;
  soldiers: number; // soldats par groupe
  pv: number; // par soldat
  attaque: number;
  cadence: number; // attaques par seconde
  portee: number; // en unités de terrain de bataille ; ~1 = mêlée
  vitesse: number;
  armure: number;
  /** Multiplicateur de dégâts contre chaque type (forces et faiblesses). */
  versus: Record<UnitId, number>;
  /** Multiplicateur contre les murs (forts, capitales). */
  versusMurs: number;
  /** Débit LIBRE exigé par groupe de ce type (cavalier : chevaux). null si aucun. */
  needs: Flow | null;
}

/** Niveau d'armes : 1 bois, 2 fer, 3 cuir, 4 acier, 5 argent, 6 acier de Damas, 7 fer céleste (facultatif). */
export type WeaponTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface WeaponTierDef {
  tier: WeaponTier;
  key: string; // 'bois', 'fer', 'cuir', 'acier', 'argent', 'damas', 'celeste'
  /**
   * Débits LIBRES exigés (condition, non consommés). Niveau 1 : armes en bois.
   * Niveau 2 : armes (fer). Le niveau n >= 3 exige aussi les conditions des
   * niveaux 2..n-1. Le niveau 1 (bois) n'est PAS exigé par les suivants, et
   * n'a besoin d'aucune recherche.
   */
  needs: Flow[];
  /** Unités utilisables à ce niveau ; null = toutes les unités débloquées. Niveau 1 (bois) : lanciers et archers seulement. */
  units: UnitId[] | null;
  /** Bâtiment unique exigé en état de marche (niveau 7 : 'forge-celeste', qui réserve fer céleste + Damas). Sinon null. */
  building: string | null;
  /** Effet spécial en bataille (niveau 7 : 'eclat-celeste'). Sinon null. Les unités sont alors légèrement lumineuses. */
  special: string | null;
  /** Multiplicateurs appliqués à toutes les unités. */
  attaque: number;
  pv: number;
  armure: number; // ajouté
}

export interface BattleGroupSpec {
  unit: UnitId;
  /** Fraction de l'effectif présent, 0..1. */
  strength: number;
}

export type BattleKind = 'camp' | 'fort' | 'capitale' | 'raid';

export interface BattleSetup {
  kind: BattleKind;
  seed: number;
  terrain: Terrain;
  tier: number;
  player: BattleGroupSpec[]; // 1 à 12
  enemy: BattleGroupSpec[]; // 1 à 12
  /** Points de vie des murs ennemis (0 = pas de murs). */
  walls: number;
  /** Niveau d'armes de chaque camp : change la force et l'apparence des unités. */
  playerWeaponTier: WeaponTier;
  enemyWeaponTier: WeaponTier;
  /** Vrai si l'armée arrive par bateau (débarquement) : décor de plage, purement visuel. */
  landing: boolean;
  /** Effets 'unitStat' actifs du joueur. */
  playerEffects: Effect[];
  /** Ordres débloqués. */
  orders: BattleOrder[];
  /** Triche : victoire automatique proposée dans l'écran de bataille. */
  autoWin: boolean;
  /** Lieu attaqué, ou -1 pour un raid. */
  siteId: number;
  /**
   * Défense d'un raid derrière un rempart : il apparaît dans la bataille avec
   * les troupes déjà en place. `onWall` = index dans `player` des groupes postés
   * (ils commencent sur le mur ; les archers y gagnent portée et protection selon
   * BalanceConfig.wallBattle). null s'il n'y a pas de rempart.
   */
  rampart: { level: number; segments: number; gates: number; towers: number; onWall: number[] } | null;
}

export interface BattleResult {
  victory: boolean;
  /** Fraction perdue par groupe du joueur (même ordre que setup.player), 0..1. */
  playerLosses: number[];
  durationSec: number;
  retreated: boolean;
}

/** Fourni par src/battle/. */
export interface BattleApi {
  /** Résolution instantanée et déterministe (garnison, robot, tests). */
  autoResolve(setup: BattleSetup): BattleResult;
  /** Ouvre l'écran de bataille dans le conteneur et appelle onEnd à la fin. Retourne une fonction de fermeture. */
  open(container: HTMLElement, setup: BattleSetup, onEnd: (r: BattleResult) => void): () => void;
}

export interface ArmySlot {
  unit: UnitId;
  /** 0..1 ; remonte seul avec le temps de jeu. */
  strength: number;
  /** Enceinte où le groupe est posté (id), ou -1 s'il est dans l'armée disponible. */
  post: number;
}

/** Unités qui peuvent tenir un rempart. */
export const WALL_UNITS: UnitId[] = ['lancier', 'archer', 'epeiste'];

/**
 * Enceinte : ensemble de remparts, portes et tours reliés (4 voisins). Elle se
 * gère d'un seul panneau. Recalculée quand un rempart est posé ou démoli ; l'id
 * est stable tant que l'enceinte contient sa case d'index le plus petit.
 */
export interface Enceinte {
  id: number;
  /** Cases des segments, portes et tours. */
  tiles: Int32Array;
  segments: number;
  gates: number;
  towers: number;
  /** Niveau le plus bas parmi ses éléments (1..3) : c'est lui qui compte en défense. */
  level: number;
  /** Places de troupes (groupes). */
  slots: number;
  /** Index des ArmySlot postés ici. */
  posted: number[];
  /** Vrai si elle enferme une zone (aucun chemin de l'intérieur vers l'extérieur sans traverser un mur ; l'eau et le bord de carte ne ferment pas). */
  closed: boolean;
  /** Si fermée : le château est dedans ? quels villages (ids de lieu) ? combien de cases ? */
  enclosesCastle: boolean;
  enclosedVillages: number[];
  enclosedTiles: number;
  /** Points d'Autorité donnés (enceinte fermée autour du château ou d'un village). */
  authorityBonus: number;
}

// ─────────────────────── Lieux : état en jeu ───────────────────────

export const enum SiteState {
  Cache = 0, // jamais vu
  Vu = 1, // révélé par le brouillard
  /** Village : case possédée, pas encore relié. Lieu gardé : soumis. Légende : découverte. */
  Acquis = 2,
  /** Village relié à la capitale par une route. */
  Relie = 3,
}

// ─────────────────────── Balance (src/data) ───────────────────────

export interface BalanceConfig {
  startGold: number;
  /** Rayon du carré de cases possédées au départ (1 => 3×3). */
  startRadius: number;
  /** Prix de base d'une case par terrain (index Terrain). Mer : Infinity. */
  tileBasePrice: number[];
  /** prix = base × (1 + (dist / tileDistScale) ^ tileDistPow) × (1 − rabais d'Autorité) × mult. */
  tileDistScale: number;
  tileDistPow: number;
  /** Rabais maximal donné par l'Autorité (0..1) quand authority = 100. */
  authorityMaxDiscount: number;
  /** Supplément pour une case portant un village, un gisement. */
  villageTileMult: number;
  depositTileMult: number;
  /** Anneaux de distance : au-delà de minDist, il faut ces débits LIBRES (condition non consommée). */
  regionGates: { minDist: number; needs: Flow[] }[];
  /** Or/min par case possédée (impôt), par terrain. */
  tileTaxPerMin: number[];
  fogRadius: number;
  /** Routes : coût par case selon le terrain (index Terrain). */
  roadCost: number[];
  roadGoldPerMinPerTile: number; // petit revenu de péage des routes reliées
  /** Villages : or/min par niveau 1..5 (hameau..cité) et temps de jeu relié (s) pour passer au niveau suivant. */
  villageGold: number[];
  villageGrowSec: number[];
  /** Remboursement à la démolition (0..1). */
  demolishRefund: number;
  /** Entrepôt : débit réservé par ressource assignée au niveau 1 ; rayon d'effet. */
  warehouseFlowPerSlot: number;
  warehouseRadius: number;
  /** Bonus générique d'une combinaison sans recette. */
  warehouseGenericEffect: Effect;
  /** Armée : groupes = baseGroups + plancher(min(armesLibres/a, painLibre/p, vivresLibres/v)) + effets ; max 12. */
  armyBaseGroups: number;
  armyFlowPerGroup: { armes: number; pain: number; vivres: number };
  /**
   * Milice : avec des armes en bois et du pain seulement (sans vivres salés),
   * groupesMilice = min(max, plancher(min(armesBoisLibres/armesBois, painLibre/pain))).
   * Taille de l'armée = baseGroups + max(groupesMilice, groupesRéguliers) + effets.
   * Tant que le niveau d'armes actif est 1 (bois), seuls lanciers et archers sont possibles.
   */
  armyWood: { armesBois: number; pain: number; max: number };
  armyRecoverSecPerGroup: number;
  /** Soumission contre de l'or : coût par tier, par type de lieu gardé. */
  bribeCost: { camp: number; fort: number; capitale: number };
  bribeTierPow: number;
  /** Les 5 niveaux d'armes. */
  weaponTiers: WeaponTierDef[];
  /**
   * Bonus tirés d'un débit LIBRE (condition, non consommé) : valeur = min(max, libre × perUnit).
   *   'or'        : or par minute (bijoux)
   *   'autorite'  : points de score d'Autorité (bijoux)
   *   'routes'    : mult de l'or des routes terrestres (chevaux)
   *   'villes'    : mult de l'or des villages de niveau 4 et 5, villes et cités (vin)
   *   'garnison'  : chance en plus (0..1) que la garnison repousse seule un raid (armes en bois)
   * L'effet 'luxury' multiplie les valeurs des ressources de catégorie 'luxe'.
   */
  flowBonuses: { res: Res; apply: 'or' | 'autorite' | 'routes' | 'villes' | 'garnison'; perUnit: number; max: number }[];
  /** Trésors : or gagné = treasureGold × tier. */
  treasureGold: number;
  /** Phare : bonus de portée et de capacité des routes partant d'un port dans son rayon. */
  lighthouseRadius: number;
  lighthouseRangeBonus: number;
  lighthouseCapacityBonus: number;
  /** Nombre de routes maritimes par port, par niveau du port. */
  routesPerPortLevel: number;
  /** Butin en or à la soumission (bataille ou or), × tier. */
  lootGold: { camp: number; fort: number; capitale: number };
  /** Remparts : multiplicateur de places par niveau (index 0 = niveau 1). */
  wallSlotsLevelMult: number[];
  /** Rayon (cases) autour d'un rempart garni qui compte comme zone protégée ; l'intérieur d'une enceinte fermée l'est toujours. */
  wallProtectRadius: number;
  /** Raids visant une zone protégée : chance multipliée par (1 − wallRaidReduction[niveau-1]). */
  wallRaidReduction: number[];
  /** Chance en plus (par groupe posté, plafonnée) que la garnison règle seule un raid ; un raid de tier <= wallAutoTier[niveau-1] est toujours repoussé s'il y a au moins un groupe posté. */
  wallGarrisonOddsPerGroup: number;
  wallAutoTier: number[];
  /** Points d'Autorité d'une enceinte fermée, par niveau : autour du château, autour d'un village. */
  wallAuthority: { chateau: number[]; village: number[] };
  /** En bataille, par niveau : PV du mur, bonus de portée et réduction de dégâts des archers postés. */
  wallBattle: { pv: number[]; porteeArchers: number[]; protection: number[] };
  /** Raids : en secondes de TEMPS RÉEL de jeu actif. */
  raidGraceSec: number; // 3600
  raidMinIntervalSec: number;
  raidMaxIntervalSec: number;
  raidMalus: number; // 0.5 => -50 % de production locale
  raidRadius: number;
  raidDurationSec: number; // en temps de jeu
}

export interface ObjectiveDef {
  id: string;
  /** Condition évaluée par la simulation. */
  goal:
    | { kind: 'tiles'; count: number }
    | { kind: 'build'; building: string; count: number }
    | { kind: 'flow'; res: Res; produced: number }
    | { kind: 'gold'; amount: number }
    | { kind: 'rank'; rank: Rank }
    | { kind: 'villages'; count: number } // reliés
    | { kind: 'research'; count: number }
    | { kind: 'recipes'; count: number } // découvertes
    | { kind: 'sites'; site: 'camp' | 'fort' | 'capitale' | 'legende' | 'tresor' | 'cratere'; count: number }
    | { kind: 'searoutes'; count: number }
    | { kind: 'islands'; count: number } // îles où l'on possède au moins une case
    | { kind: 'weaponTier'; tier: WeaponTier }
    | { kind: 'roads'; count: number }
    | { kind: 'upgrade'; count: number };
  rewardGold: number;
}

export interface EraDef {
  key: string; // 'rebelles', 'envahisseurs', 'royaumes-lointains'...
  /** Origine des rivaux : oriente le placement (côtes pour 'mer') et le récit. */
  origin: 'rebelles' | 'mer' | 'lointains';
  /** Capitales souhaitées (1..5) ; réduit selon la place libre et le plafond de 20 actives. */
  capitals: number;
  /** Ajouté au tier des lieux de l'Ère (difficulté croissante). */
  tierBonus: number;
  /** Niveau d'armes des ennemis. */
  enemyWeaponTier: WeaponTier;
  /** Récompense durable quand toutes les capitales de l'Ère sont soumises. */
  reward: { kind: 'titre' | 'relique' | 'bonus'; effects: Effect[] };
}

export type EraMode = 'manuel' | 'auto' | 'paix';

/** Bilan de la partie, pour l'écran « Souverain du monde » (et le couronnement). */
export interface GameSummary {
  gameTime: number;
  realTime: number;
  tiles: number;
  buildings: number;
  goldEarned: number;
  goldSpent: number;
  villages: number;
  capitals: number;
  battlesWon: number;
  battlesLost: number;
  sitesBribed: number;
  recipes: number;
  research: number;
  islands: number;
  eras: number;
  cheated: boolean;
}

/** Tout ce que src/data/ exporte (via src/data/index.ts : `export const DATA: GameData`). */
export interface GameData {
  resources: ResourceDef[]; // index = Res
  buildings: BuildingDef[]; // index = BuildingDef.type
  recipes: RecipeDef[];
  research: ResearchDef[];
  ranks: RankDef[]; // 7
  units: Record<UnitId, UnitDef>;
  ships: Record<ShipId, ShipDef>;
  balance: BalanceConfig;
  /** Objectifs dans l'ordre ; les 3 premiers non accomplis sont affichés. */
  objectives: ObjectiveDef[];
  /** Effet permanent de chaque lieu légendaire (index = legendId, 20 entrées). */
  legendEffects: Effect[][];
  /**
   * Ères d'après le couronnement (au moins 8 ; au-delà, la dernière se répète en
   * plus difficile). Les textes (annonce, récit, nom de la récompense) sont dans textes.fr.ts.
   */
  eras: EraDef[];
}

// ─────────────────────── Simulation (src/sim) ───────────────────────

export type FailReason =
  | 'or' // pas assez d'or
  | 'non-adjacent'
  | 'deja-possede'
  | 'mer'
  | 'garde' // zone gardée par un lieu non soumis
  | 'debit' // condition de débit de région non remplie
  | 'terrain'
  | 'gisement'
  | 'eau'
  | 'occupe'
  | 'non-possede'
  | 'verrouille' // rang ou recherche manquante
  | 'navigable' // pas d'eau navigable voisine
  | 'portee' // trajet trop long pour ce bateau
  | 'pas-de-trajet' // pas le même plan d'eau, ou destination inconnue
  | 'transport' // aucun navire de guerre ne peut amener l'armée
  | 'limite'
  | 'niveau-max'
  | 'invalide';

export type Result<T = {}> = ({ ok: true } & T) | { ok: false; reason: FailReason };

export interface PurchaseQuote {
  /** Cases achetables, dans l'ordre d'achat (chacune adjacente au territoire ou à une précédente). */
  tiles: Int32Array;
  totalCost: number;
  /** Nombre de cases refusées par raison. */
  rejected: Partial<Record<FailReason, number>>;
  /** Débits libres manquants pour les cases refusées pour 'debit'. */
  missingFlows: Flow[];
  affordable: boolean;
}

export interface FlowLine {
  res: Res;
  produced: number;
  used: number;
  free: number; // produced - used
  /** 0..1 : < 1 quand la ressource manque ; les consommateurs ralentissent d'autant. */
  ratio: number;
}

export interface GoldBreakdown {
  total: number; // or/min
  impots: number;
  villages: number;
  routes: number;
  marches: number;
  maritime: number;
  luxe: number; // bijoux, vin
  autres: number;
}

/** Bâtiments : tableaux parallèles, index = id d'instance. Un emplacement libre a type = 255. */
export interface BuildingStore {
  count: number; // borne haute des index utilisés
  type: Uint8Array;
  level: Uint8Array;
  tile: Int32Array;
  /** Multiplicateur local actuel (voisinage, gisement, recettes locales, raid), hors pénurie. */
  localMult: Float32Array;
  /** Entrepôts : jusqu'à 4 ressources (Res) ou 255, à l'index id*4. */
  slots: Uint8Array;
  /** Mode de recette (0 par défaut), voir BuildingDef.modes. */
  mode: Uint8Array;
}

export interface ActiveRecipe {
  buildingId: number;
  recipeId: string | null; // null = bonus générique
  /** Faux si la même recette est déjà active dans la zone (pas de cumul). */
  effective: boolean;
}

export interface RaidInfo {
  id: number;
  /** Case frontière visée. */
  tile: TileIndex;
  tier: number;
  /** Secondes de temps réel avant que la garnison ne règle le raid seule. */
  secondsLeft: number;
  /** Chance (0..1) que la garnison repousse le raid seule. */
  garrisonOdds: number;
  /** Enceinte qui protège la case visée, ou -1. */
  enceinteId: number;
}

export interface ObjectiveStatus {
  def: ObjectiveDef;
  progress: number;
  target: number;
}

export interface CheatState {
  enabled: boolean; // dès qu'il passe à vrai, la partie est marquée pour toujours
  infiniteGold: boolean;
  autoWin: boolean;
  raidsOff: boolean;
}

/** Événements émis par la simulation. */
export interface SimEvents {
  /** Des cases ont changé (possession, brouillard, route, raid) dans ce rectangle inclusif. */
  tilesChanged: { x0: number; y0: number; x1: number; y1: number };
  buildingsChanged: { ids: number[] };
  flowsChanged: {};
  goldRateChanged: {};
  rankUp: { rank: Rank };
  siteChanged: { siteId: number; state: SiteState };
  villageGrew: { siteId: number; level: number };
  recipeDiscovered: { recipeId: string };
  researchBought: { id: string };
  objectiveDone: { id: string; rewardGold: number };
  legendFound: { siteId: number; legendId: number };
  raidIncoming: RaidInfo;
  raidResolved: { id: number; repelled: boolean; tile: TileIndex };
  capitalSubdued: { siteId: number; remaining: number };
  seaRoutesChanged: {};
  /** Remparts posés ou démolis, troupes postées ou retirées. */
  enceintesChanged: {};
  treasureFound: { siteId: number; gold: number };
  /** Un cratère vient d'être révélé par le brouillard : afficher son récit (legendId = index du récit). */
  craterFound: { siteId: number; legendId: number };
  weaponTierChanged: { tier: WeaponTier };
  coronation: {};
  /** Des lieux ont été ajoutés à world.sites (Ère) : le rendu doit les prendre en compte. */
  sitesAdded: { siteIds: number[] };
  eraStarted: { era: number; def: EraDef; siteIds: number[] };
  eraCompleted: { era: number; def: EraDef };
  /** Toute la terre conquérable est possédée : « Souverain du monde ». */
  worldVictory: {};
  cheatEnabled: {};
}

/**
 * L'état lisible par tous. Les tableaux sont partagés par référence : la
 * simulation les modifie en place puis émet l'événement correspondant.
 * Personne d'autre que src/sim/ n'écrit dedans.
 */
export interface GameState {
  readonly world: WorldData;
  readonly tileFlags: Uint8Array; // bits TileFlag
  readonly buildingAt: Int32Array; // id d'instance ou -1
  /** Autorité 0..100 par case. */
  readonly authority: Uint8Array;
  readonly buildings: BuildingStore;
  /** SiteState par lieu. Longueur = lieux d'origine + MAX_ADDED_SITES (des lieux s'ajoutent avec les Ères). */
  readonly siteState: Uint8Array;
  /** 0 (pas un village/pas rallié) puis 1..5. Même longueur que siteState. */
  readonly villageLevel: Uint8Array;
  gold: number;
  /** Secondes de temps de jeu (accéléré par la triche). */
  gameTime: number;
  /** Secondes de temps réel de jeu actif (jamais accéléré). */
  realTime: number;
  rank: Rank;
  ownedCount: number;
  authorityScore: number;
  capitalsSubdued: number;
  /** Capitales d'origine (= world.config.capitals). Couronnement quand capitalsSubdued (capitales d'origine soumises) l'atteint. */
  capitalsTotal: number;
  /** Ère en cours (0 avant la première). */
  era: number;
  eraMode: EraMode;
  /** Capitales rivales actives (non soumises), toutes Ères confondues : jamais plus de 20. */
  activeCapitals: number;
  /** Cases conquérables (tout sauf Mer) et victoire ultime. */
  conquerableCount: number;
  worldVictory: boolean;
  crowned: boolean;
  readonly cheat: CheatState;
}

export interface SaveMeta {
  slot: string;
  name: string;
  config: WorldConfig;
  savedAt: number; // Date.now()
  gameTime: number;
  rank: Rank;
  ownedCount: number;
  cheated: boolean;
  version: number;
}

/** Sauvegarde = graine + modifications. JSON pur. `version` sert aux migrations. */
export interface SaveData {
  version: number;
  meta: SaveMeta;
  /** Contenu opaque propre à src/sim/ (cases en RLE, bâtiments, recherches...). */
  body: unknown;
}

/** Fourni par src/sim/ : `createGame(world, data, save?)`. Aucune dépendance au DOM. */
export interface GameSim {
  readonly state: GameState;
  readonly data: GameData;

  on<K extends keyof SimEvents>(ev: K, fn: (p: SimEvents[K]) => void): () => void;

  /**
   * Avance la simulation. gameDt = secondes de jeu (dt réel × vitesse), realDt =
   * secondes réelles. Doit donner le même résultat pour un grand pas que pour
   * beaucoup de petits : gains = débit × temps, avec découpage aux événements.
   */
  advance(gameDt: number, realDt: number): void;

  // Cases
  tilePrice(tile: TileIndex): number;
  canBuyTile(tile: TileIndex): Result;
  /** Devis pour un lot (ordre et adjacence résolus). limitToGold : ne garde que ce que l'or permet. */
  quoteTiles(tiles: ArrayLike<number>, limitToGold?: boolean): PurchaseQuote;
  buyTiles(tiles: ArrayLike<number>, limitToGold?: boolean): Result<{ bought: number; cost: number }>;

  // Bâtiments
  isBuildingUnlocked(type: number): boolean;
  buildCost(type: number): number;
  canBuild(type: number, tile: TileIndex): Result;
  build(type: number, tile: TileIndex): Result<{ id: number }>;
  upgradeCost(id: number): number;
  upgrade(id: number): Result;
  demolish(id: number): Result<{ refund: number }>;
  /** Change la recette d'un bâtiment à modes (joaillier). */
  setBuildingMode(id: number, mode: number): Result;
  /** Multiplicateur local qu'aurait ce bâtiment sur cette case (aperçu du voisinage). */
  previewLocalMult(type: number, tile: TileIndex): number;
  maxLevel(type: number): number;

  // Remparts
  /**
   * Devis d'une ligne de remparts (tracée en glissant) au niveau voulu. Les cases
   * déjà murées d'un niveau inférieur sont améliorées ; celles portant une route
   * deviennent une porte ; les autres cases occupées sont ignorées.
   */
  quoteWall(tiles: ArrayLike<number>, level: number): { tiles: Int32Array; gates: number; totalCost: number; affordable: boolean; missingFlows: Flow[] };
  buildWall(tiles: ArrayLike<number>, level: number): Result<{ built: number; cost: number }>;
  /** Niveau de rempart le plus haut débloqué (0 si aucun). */
  maxWallLevel(): number;
  enceintes(): Enceinte[];
  /** Enceinte à laquelle appartient cette case, ou -1. */
  enceinteAt(tile: TileIndex): number;
  /** Poste un groupe de l'armée (lancier, archer ou épéiste) sur une enceinte. */
  postGroup(slot: number, enceinteId: number): Result;
  /** Retrait instantané et gratuit. */
  recallGroup(slot: number): Result;
  recallAll(enceinteId: number): Result;
  /** Remplit l'enceinte avec les groupes disponibles compatibles. */
  fillEnceinte(enceinteId: number): Result<{ posted: number }>;

  // Routes
  quoteRoad(tiles: ArrayLike<number>): { tiles: Int32Array; totalCost: number; affordable: boolean };
  buildRoad(tiles: ArrayLike<number>): Result<{ built: number; cost: number }>;
  removeRoad(tiles: ArrayLike<number>): Result;

  // Débits et or
  flows(): FlowLine[]; // 32 lignes, index = Res
  goldRate(): GoldBreakdown;
  /** Bâtiments ralentis : pour chaque ressource en pénurie, les types consommateurs. */
  shortages(): { res: Res; ratio: number; consumers: number[] }[];
  /** Efficacité 0..1 d'un bâtiment (pénuries de ses entrées, saturation maritime de son île). */
  efficiency(id: number): number;

  // Navigation
  seaRoutes(): SeaRoute[];
  unlockedShips(): ShipId[];
  maxShipLevel(): number;
  /** Devis d'une route depuis un port vers une case (port d'arrivée ou terre découverte au bord de la même eau). */
  quoteSeaRoute(fromPort: number, toTile: TileIndex, ship: ShipId): Result<{ cost: number; length: number; path: Int32Array; capacity: number; goldPerMin: number }>;
  openSeaRoute(fromPort: number, toTile: TileIndex, ship: ShipId): Result<{ id: number }>;
  upgradeSeaRouteCost(id: number): number;
  upgradeSeaRoute(id: number): Result;
  /** Change le bateau d'une route (paie la différence). */
  setSeaRouteShip(id: number, ship: ShipId): Result;
  closeSeaRoute(id: number): Result;
  /** Routes libres restantes d'un port. */
  portFreeRoutes(port: number): number;
  /**
   * État maritime de chaque masse de terre où l'on produit hors du continent
   * du château : production totale, capacité reliée, ratio appliqué (0..1).
   */
  overseas(): { landmass: number; produced: number; capacity: number; ratio: number }[];

  // Entrepôts
  setWarehouse(id: number, resources: Res[]): Result<{ recipeId: string | null; discovered: boolean }>;
  activeRecipes(): ActiveRecipe[];
  discoveredRecipes(): string[];
  warehouseSlots(): number; // nombre de cases de ressource autorisées (2..4)

  // Progression
  canBuyResearch(id: string): Result;
  researchCost(id: string): number;
  buyResearch(id: string): Result;
  hasResearch(id: string): boolean;
  researchCount(): number;
  objectives(): ObjectiveStatus[]; // les 3 en cours
  nextRank(): { def: RankDef; authority: number; tiles: number; villages: number; capitals: number } | null;
  hasUnlock(what: string): boolean;
  /** Somme des effets actifs d'un type, ex. effectSum('brushSize'). */
  effectSum(kind: Effect['kind'], target?: string): number;

  // Lieux
  /**
   * Comment peut-on atteindre ce lieu gardé ? 'terre' : une case possédée touche
   * sa zone. 'mer' : un navire de guerre peut y débarquer depuis un de nos ports
   * (même plan d'eau, à portée). null : hors d'atteinte.
   */
  reachSite(siteId: number): { via: 'terre' | 'mer' | null; maxGroups: number };
  bribeCost(siteId: number): number;
  bribeSite(siteId: number): Result;
  prepareBattle(siteId: number): Result<{ setup: BattleSetup }>;
  applyBattleResult(setup: BattleSetup, result: BattleResult): void;
  connectedVillages(): number;

  // Ères (après le couronnement)
  /** canStart : couronné, mode différent de 'paix', Ère précédente terminée ou non, place libre, moins de 20 capitales actives. */
  eraStatus(): { era: number; mode: EraMode; canStart: boolean; nextCapitals: number; activeCapitals: number; remainingInEra: number };
  startEra(): Result<{ era: number; siteIds: number[] }>;
  setEraMode(mode: EraMode): void;
  summary(): GameSummary;

  // Armée
  army(): ArmySlot[];
  armySize(): { groups: number; max: number; limitedBy: 'armes' | 'armesbois' | 'pain' | 'vivres' | 'max' | null; milice: boolean };
  /** Niveau d'armes actif, et pour chaque niveau : débloqué ? débit suffisant ? */
  weaponTier(): { tier: WeaponTier; tiers: { def: WeaponTierDef; unlocked: boolean; supplied: boolean }[] };
  setArmyUnit(slot: number, unit: UnitId): Result;
  unlockedUnits(): UnitId[];

  // Raids
  pendingRaid(): RaidInfo | null;
  /** 'garnison' : résolution automatique. 'bataille' : retourne le BattleSetup à jouer. */
  answerRaid(choice: 'garnison' | 'bataille'): Result<{ setup?: BattleSetup }>;

  // Triche
  enableCheats(): void;
  cheatAddGold(amount: number): void;
  cheatSet(flag: 'infiniteGold' | 'autoWin' | 'raidsOff', on: boolean): void;
  cheatUnlockAll(): void;
  cheatRevealMap(): void;

  // Sauvegarde
  serialize(slot: string, name: string): SaveData;
}

/** Fourni par src/sim/. Les réglages du monde sont dans la sauvegarde : on régénère le monde puis on applique. */
export interface SimApi {
  SAVE_VERSION: number;
  /**
   * `spawnEra` vient de src/map/gen (injecté par l'appli, car sim n'importe pas map).
   * Au chargement, les lieux des Ères enregistrés dans la sauvegarde sont réinscrits dans world.
   */
  createGame(world: WorldData, data: GameData, save?: SaveData, deps?: { spawnEra?: EraSpawner }): GameSim;
  /** Convertit une sauvegarde ancienne vers la version courante. */
  migrateSave(save: SaveData): SaveData;
  /** Lit les réglages du monde sans créer la partie (une sauvegarde ancienne sans réglages donne les valeurs par défaut avec sa graine). */
  configOfSave(save: SaveData): WorldConfig;
}

// ─────────────────────── Rendu de carte (src/map) ───────────────────────

export interface Camera {
  /** Centre de la vue, en cases (flottant). */
  x: number;
  y: number;
  /** Pixels CSS par case. */
  zoom: number;
}

export type DragMode = 'pan' | 'paint';

export interface MapViewEvents {
  /** Appui court sur une case. */
  tileTap: { tile: TileIndex; x: number; y: number };
  /** En mode 'paint' : glisser à un doigt / bouton gauche. Les cases sont en coordonnées entières. */
  paintStart: { x: number; y: number };
  paintMove: { x: number; y: number };
  paintEnd: { x: number; y: number; cancelled: boolean };
  /** Survol (souris seulement) ; tile = -1 hors carte. */
  hover: { tile: TileIndex };
  cameraChanged: Camera;
}

/**
 * Fourni par src/map/ : `createMapView(container, world, art)`.
 * Le rendu lit GameState par référence après attach() et se met à jour sur
 * les événements de la simulation. Sans attach(), il montre le monde entier
 * sans brouillard (mode visionneuse).
 */
export interface MapView {
  attach(sim: GameSim): void;
  destroy(): void;
  resize(): void;
  readonly camera: Camera;
  setCamera(x: number, y: number, zoom?: number, animate?: boolean): void;
  screenToTile(clientX: number, clientY: number): { x: number; y: number; tile: TileIndex } | null;
  tileToScreen(x: number, y: number): { x: number; y: number };
  /** 'pan' : glisser déplace la carte. 'paint' : glisser à un doigt émet paint* ; deux doigts déplacent et zooment toujours. */
  setDragMode(mode: DragMode): void;
  /** Calques de surbrillance (0..3) : liste de cases ou null pour effacer. color = 0xRRGGBB. */
  setOverlay(layer: number, tiles: ArrayLike<number> | null, color?: number, alpha?: number): void;
  /** Cercle indicatif (rayon d'Autorité, d'entrepôt...) ; null pour effacer. */
  setRing(ring: { x: number; y: number; radius: number; color: number } | null): void;
  /** Aperçu fantôme d'un bâtiment sous le curseur ; null pour effacer. */
  setGhost(ghost: { type: number; tile: TileIndex; valid: boolean } | null): void;
  /** Dessine la mini-carte (terrain + possession + brouillard + cadre de vue) dans ce canvas. */
  drawMinimap(canvas: HTMLCanvasElement): void;
  /** Convertit un point de la mini-carte en case. */
  minimapToTile(canvas: HTMLCanvasElement, clientX: number, clientY: number): { x: number; y: number };
  on<K extends keyof MapViewEvents>(ev: K, fn: (p: MapViewEvents[K]) => void): () => void;
  /** Images par seconde mesurées (moyenne glissante) et nombre d'appels de dessin, pour les tests de performance. */
  stats(): { fps: number; drawCalls: number; frameMs: number };
  /** Active ou coupe les animations décoratives. */
  setAnimations(on: boolean): void;
}

// ─────────────────────────── Images (src/art) ───────────────────────────

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArtAtlas {
  /** Image prête à devenir une texture. */
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Taille en pixels d'une tuile de terrain dans l'atlas. */
  tileSize: number;
  frames: Record<string, AtlasFrame>;
}

/**
 * Fourni par src/art/ (`export const ART: ArtApi`). Tout est dessiné par code.
 *
 * Clés de l'atlas et de svg() :
 *   't.<terrain>.<v>'   tuile de terrain, terrain = 0..9, v = 0..3 (variantes), carrée, bord à bord
 *   'd.<deposit>'       marque de gisement 1..9, fond transparent, posée sur la tuile
 *   'b.<id>'            bâtiment (id de BuildingDef), fond transparent
 *   'b.<id>@<n>'        le même bâtiment au niveau n >= 2 (plus grand, plus riche) ; absent => 'b.<id>' avec un insigne de niveau
 *   'b.<id>.<n>'        image d'animation n = 0..k d'un bâtiment animé (facultatif)
 *   's.<kind>.<etat>'   lieu : kind = village|camp|fort|capitale|legende|tresor|cratere ; etat = 0 (neutre/hostile) | 1 (à nous)
 *   's.village.<1..5>'  village rallié selon son niveau
 *   'u.<unit>.<camp>.<n>' unité de bataille, camp = 0 joueur | 1 ennemi, n = niveau d'armes 1..7 (1 bois ... 7 céleste : légèrement lumineux)
 *   'n.<ship>'          bateau vu du dessus (barque, marchand, guerre), proue vers l'est
 *   'i.<nom>'           icône : 'i.or', 'i.<ResKey>', 'i.autorite', 'i.route', 'i.<branche>'...
 *   'w.<niveau>.<masque>' rempart niveau 1..3, masque 0..15 des voisins murés (N=1, E=2, S=4, O=8) : droit, coin, extrémité, té, croix
 *   'w.<niveau>.porte.<h|v>' porte (passage horizontal ou vertical) ; 'w.<niveau>.tour' tour de rempart
 *   'w.garde.<unit>'    petit soldat posté sur le mur (lancier, archer, epeiste)
 *   'r.<masque>'        route, masque 0..15 des voisins reliés (N=1, E=2, S=4, O=8)
 *   'x.<nom>'           décor animé : 'x.fumee', 'x.charrette', 'x.drapeau'...
 */
export interface ArtApi {
  /** Couleur plate 0xRRGGBB d'un terrain (zoom éloigné, mini-carte). */
  terrainColor(terrain: Terrain): number;
  /** Palette nommée (interface, royaumes rivaux, etc.). */
  palette: Record<string, string>;
  /** Couleur 0xRRGGBB d'un royaume rival 0..19 (20 couleurs distinctes) ; -1 = joueur. */
  realmColor(realm: number): number;
  /** Liste de toutes les clés disponibles. */
  keys(): string[];
  /** SVG complet (chaîne) pour une clé ; '' si inconnue. */
  svg(key: string): string;
  /** URL data: utilisable dans <img> ou CSS (icônes d'interface). */
  dataUrl(key: string): string;
  /** Rastérise les clés demandées (toutes si omis) dans un atlas. tileSize par défaut 64. */
  buildAtlas(opts?: { tileSize?: number; keys?: string[] }): Promise<ArtAtlas>;
}

// ─────────────────────────── Son (src/audio) ───────────────────────────

export type SfxName =
  | 'clic'
  | 'achat'
  | 'achat-lot'
  | 'construction'
  | 'demolition'
  | 'amelioration'
  | 'recherche'
  | 'decouverte'
  | 'rang'
  | 'objectif'
  | 'erreur'
  | 'route'
  | 'village'
  | 'raid'
  | 'victoire'
  | 'defaite'
  | 'couronnement'
  | 'epee'
  | 'fleche'
  | 'charge';

/** Fourni par src/audio/ (`export const AUDIO: AudioApi`). Ne démarre qu'après un geste de l'utilisateur. */
export interface AudioApi {
  /** À appeler au premier geste (déverrouille l'AudioContext). */
  unlock(): void;
  setMusicVolume(v: number): void; // 0..1
  setSfxVolume(v: number): void; // 0..1
  /** Ambiance selon le rang, ou thème de bataille, ou silence. */
  setMood(mood: { kind: 'rang'; rank: Rank } | { kind: 'bataille' } | { kind: 'couronnement' } | { kind: 'silence' }): void;
  sfx(name: SfxName): void;
  /** Suspend tout (onglet caché). */
  suspend(): void;
  resume(): void;
}

// ─────────────────────────── Divers ───────────────────────────

/** Vitesses de jeu. 1 est la seule vitesse sans triche. */
export type GameSpeed = 0 | 1 | 5 | 20 | 100;

/** Générateur pseudo-aléatoire déterministe partagé (mulberry32). Implémenté dans chaque module qui en a besoin. */
export type Rng = () => number;
