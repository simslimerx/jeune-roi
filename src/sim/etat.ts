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
  BalanceConfig, BattleApi, BuildingStore, CheatState, Effect, EraMode, EraSpawner, GameData, GameState, GoldBreakdown,
  Rank, SimEvents, WorldData,
} from '../contracts';

/** Emplacement de bâtiment libre. */
export const LIBRE = 255;

/** GameState modifiable (les contrats ne le montrent qu'en lecture). */
export type Etat = { -readonly [K in keyof GameState]: GameState[K] };

/**
 * Agrégat de tous les bâtiments qui se comportent pareil face aux pénuries :
 * même type, même mode, même niveau si le type a des `levelDefs`, même zone
 * (0 = continent du château ; sinon numéro de l'île, pour la capacité maritime).
 */
export interface Groupe {
  cle: number;
  type: number;
  mode: number;
  /** Niveau (1..) si le type a des levelDefs, sinon 0. */
  palier: number;
  zone: number;
  nombre: number;
  /** Somme des niveaux : poids de la consommation. */
  niveaux: number;
  /** Somme des poids de production (niveau × multiplicateur local × route). */
  poids: number;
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

/** Multiplicateurs tirés des effets, recalculés seulement quand les effets changent. */
export interface Multiplicateurs {
  prod: Float64Array; // par type de bâtiment
  conso: Float64Array; // par type de bâtiment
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
  /** Villages reliés, par niveau 1..5 (phase 2). */
  readonly villagesParNiveau: Int32Array;

  // ── Débits ──
  readonly produit: Float64Array;
  readonly utilise: Float64Array;
  readonly ratio: Float64Array;
  /** Réservations hors bâtiments : armée, cases d'entrepôt (phases suivantes). */
  readonly reservations: Float64Array;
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
  readonly sale: { effets: boolean; debits: boolean; or: boolean; taille: boolean };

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
  for (let i = 0; i < TILE_COUNT; i++) if (monde.terrain[i] !== Terrain.Mer) conquerables++;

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
    villagesParNiveau: new Int32Array(6),
    produit: new Float64Array(RES_COUNT),
    utilise: new Float64Array(RES_COUNT),
    ratio: new Float64Array(RES_COUNT).fill(1),
    reservations: new Float64Array(RES_COUNT),
    or: nouvelOr(),
    recherches: new Set(),
    objectifsFaits: new Set(),
    stats: { orGagne: 0, orDepense: 0, ameliorations: 0, bataillesGagnees: 0, bataillesPerdues: 0, lieuxSoudoyes: 0 },
    effets: [],
    memoEffets: new Map(),
    deblocages: new Set(),
    mult: {
      prod: new Float64Array(nbTypes).fill(1), conso: new Float64Array(nbTypes).fill(1),
      coutCases: 1, coutBatiments: 1, coutAmeliorations: 1, coutRecherches: 1,
      voisinage: 1, rayonAutorite: 0, puissanceAutorite: 1, brouillard: data.balance.fogRadius,
    },
    sale: { effets: true, debits: true, or: true, taille: true },
    fil: [],
    enDistribution: false,
    ecouteurs: new Map(),
    rect: { x0: MAP_SIZE, y0: MAP_SIZE, x1: -1, y1: -1 },
    batimentsModifies: new Set(),
    marque: new Int32Array(TILE_COUNT),
    generation: 0,
    prixTampon: new Float64Array(TILE_COUNT),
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
