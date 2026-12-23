/**
 * Sauvegarde : réglages du monde + modifications, en JSON pur.
 *
 * Ce qui se déduit du reste (voisinages, débits, Autorité, Population, or/min)
 * n'est PAS enregistré : c'est recalculé au chargement par le même code que
 * pendant la partie, donc à l'identique.
 *
 * Pour changer le format : augmenter SAVE_VERSION, ajouter dans MIGRATIONS la
 * conversion depuis la version précédente, garder un exemple de l'ancienne
 * version dans les tests. Un champ ajouté peut rester facultatif (lu avec `??`).
 */
import { MAP_SIZE, MAX_ADDED_SITES, RES_COUNT, SiteKind, SiteState, TILE_COUNT, TileFlag, WORLD_CONFIG_LIMITS } from '../contracts';
import type { EraMode, Rank, SaveData, SaveMeta, ShipId, Site, WorldConfig } from '../contracts';
import { rayonnerLieu } from './autorite';
import { existe, poser } from './batiments';
import { Ecrivain, Lecteur, coderBits, coderValeurs, lireBits, lireValeurs } from './codage';
import { desinscrire, inscrire } from './debits';
import { preparerEffets, recalculerEffets } from './effets';
import { inscrireLieu } from './eres';
import { LIBRE, nouvelleArmee } from './etat';
import type { Armee, Jeu, Stats } from './etat';
import { zone } from './lieux';
import { ravagee } from './raids';

export const SAVE_VERSION = 1;

interface CorpsV1 {
  or: number;
  tempsJeu: number;
  tempsReel: number;
  rang: number;
  /** Suites de cases possédées, dévoilées ; niveaux de route par case. */
  cases: string;
  vues: string;
  routes: string;
  /** Par emplacement : type + 1 (0 = libre), puis case, niveau, mode, or investi, s'il est occupé. */
  batiments: string;
  /** Ressources d'entrepôt : [id, res, res, ...]. */
  entrepots: number[][];
  lieux: string;
  villages: string;
  /** Croissance : [id, secondes acquises, date de référence]. */
  croissances: number[][];
  recettes: string[];
  /** Le trajet : première case, puis une direction (0..7) par case suivante. */
  mer: { id: number; depuis: number; vers: number; tile: number; bateau: ShipId; niveau: number; debut: number; pas: string }[];
  prochaineRouteMer: number;
  recherches: string[];
  objectifs: string[];
  stats: Stats;
  triche: { active: boolean; or: boolean; victoire: boolean; raids: boolean };
  couronne: boolean;
  souverain: boolean;
  modeEres: EraMode;
  ere: number;
  /** Lieux ajoutés par les Ères. */
  lieuxAjoutes: Site[];
  armee: Armee;
}

export function enregistrer(jeu: Jeu, slot: string, name: string): SaveData {
  const { etat, monde, data } = jeu;
  const b = etat.buildings;
  const e = new Ecrivain();
  const entrepots: number[][] = [];
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE) {
      e.entier(0);
      continue;
    }
    e.entier(b.type[id] + 1);
    e.entier(b.tile[id]);
    e.entier(b.level[id]);
    e.entier(b.mode[id]);
    e.entier(jeu.investi[id]);
    const r = [...b.slots.subarray(id * 4, id * 4 + 4)].filter((x) => x < RES_COUNT);
    if (r.length > 0) entrepots.push([id, ...r]);
  }
  const corps: CorpsV1 = {
    or: etat.gold,
    tempsJeu: etat.gameTime,
    tempsReel: etat.realTime,
    rang: etat.rank,
    cases: coderBits(etat.tileFlags, TileFlag.Owned),
    vues: coderBits(etat.tileFlags, TileFlag.Revealed),
    routes: coderValeurs(etat.roadLevel),
    batiments: e.fin(),
    entrepots,
    lieux: coderValeurs(etat.siteState),
    villages: coderValeurs(etat.villageLevel),
    croissances: jeu.villages.map((s) => [s, jeu.croissances.get(s)!.avance, jeu.croissances.get(s)!.depuis]),
    recettes: data.recipes.filter((r) => jeu.recettesFaites.has(r.id)).map((r) => r.id),
    mer: [...jeu.routesMer.values()].map(({ trajet, ...r }) => ({ ...r, debut: trajet[0], pas: coderTrajet(trajet) })),
    prochaineRouteMer: jeu.prochaineRouteMer,
    recherches: [...jeu.recherches],
    objectifs: [...jeu.objectifsFaits],
    stats: { ...jeu.stats },
    triche: { active: etat.cheat.enabled, or: etat.cheat.infiniteGold, victoire: etat.cheat.autoWin, raids: etat.cheat.raidsOff },
    couronne: etat.crowned,
    souverain: etat.worldVictory,
    modeEres: etat.eraMode,
    ere: etat.era,
    lieuxAjoutes: monde.sites.filter((s) => s.era),
    armee: jeu.armee,
  };
  const meta: SaveMeta = {
    slot, name,
    config: { ...monde.config },
    genVersion: monde.genVersion,
    savedAt: Date.now(),
    gameTime: etat.gameTime,
    rank: etat.rank,
    ownedCount: etat.ownedCount,
    cheated: etat.cheat.enabled,
    version: SAVE_VERSION,
  };
  // Copie : la partie continue sans toucher à la sauvegarde.
  return { version: SAVE_VERSION, meta, body: JSON.parse(JSON.stringify(corps)) as CorpsV1 };
}

const PAS = [-MAP_SIZE - 1, -MAP_SIZE, -MAP_SIZE + 1, -1, 1, MAP_SIZE - 1, MAP_SIZE, MAP_SIZE + 1];
function coderTrajet(t: Int32Array): string {
  let s = '';
  for (let k = 1; k < t.length; k++) s += PAS.indexOf(t[k] - t[k - 1]);
  return s;
}
function lireTrajet(debut: number, pas: string): Int32Array {
  const t = new Int32Array(pas.length + 1);
  t[0] = debut;
  for (let k = 0; k < pas.length; k++) t[k + 1] = t[k] + PAS[Number(pas[k])];
  return t;
}

/** Applique une sauvegarde à un jeu vide. Ne touche pas à la sauvegarde. */
export function restaurer(jeu: Jeu, brute: SaveData): void {
  const save = migrateSave(brute);
  const { etat, monde, data } = jeu;
  verifierMonde(jeu, save);
  const c = save.body as CorpsV1;

  etat.gold = c.or;
  etat.gameTime = c.tempsJeu;
  etat.realTime = c.tempsReel;
  etat.rank = Math.min(data.ranks.length - 1, c.rang) as Rank;
  etat.crowned = c.couronne ?? false;
  etat.worldVictory = c.souverain ?? false;
  etat.eraMode = c.modeEres ?? 'manuel';
  etat.cheat.enabled = c.triche.active;
  etat.cheat.infiniteGold = c.triche.or;
  etat.cheat.autoWin = c.triche.victoire;
  etat.cheat.raidsOff = c.triche.raids;
  Object.assign(jeu.stats, c.stats);
  if (c.armee) {
    jeu.armee = { ...nouvelleArmee(), ...(JSON.parse(JSON.stringify(c.armee)) as Armee) };
    // Une bataille de raid interrompue par la fermeture du jeu se rejoue : on rend le temps de répondre.
    const r = jeu.armee.raids.actif;
    if (r?.engages) Object.assign(r, { engages: null, limite: etat.realTime + jeu.bal.raidAnswerSec });
  }
  etat.era = c.ere ?? 0;
  for (const s of c.lieuxAjoutes ?? []) {
    inscrireLieu(monde, { ...s });
    jeu.lieuxParGenre[s.kind]++;
    if (s.kind === SiteKind.Capitale) etat.activeCapitals++;
  }
  // Une recherche disparue des données est ignorée, la partie reste valable.
  const connues = new Set(data.research.map((r) => r.id));
  for (const id of c.recherches) if (connues.has(id)) jeu.recherches.add(id);
  for (const id of c.objectifs) jeu.objectifsFaits.add(id);

  // Lieux d'abord : les légendes donnent des effets.
  lireValeurs(c.villages, etat.villageLevel.length, (i, v) => (etat.villageLevel[i] = v));
  lireValeurs(c.lieux, etat.siteState.length, (i, v) => {
    etat.siteState[i] = v;
    const s = monde.sites[i];
    if (!s || v < SiteState.Acquis) return;
    jeu.lieuxAcquis[s.kind]++;
    if (s.guardRadius > 0) {
      rayonnerLieu(jeu, s);
      zone(s, (k) => {
        if (monde.guardOf[k] === i) monde.guardOf[k] = -1;
      });
    }
    if (s.kind === SiteKind.Village) {
      jeu.villages.push(i);
      jeu.croissances.set(i, { avance: 0, depuis: etat.gameTime, vitesse: 0 });
    }
    if (s.kind === SiteKind.Capitale) {
      etat.activeCapitals--;
      if (!s.era) etat.capitalsSubdued++;
    }
  });
  for (const [s, avance, depuis] of c.croissances ?? []) if (jeu.croissances.has(s)) Object.assign(jeu.croissances.get(s)!, { avance, depuis });
  for (const id of c.recettes ?? []) if (data.recipes.some((r) => r.id === id)) jeu.recettesFaites.add(id);
  // Les rayons (Autorité, brouillard) doivent être connus avant de poser les bâtiments. Les
  // drapeaux restent levés : cycle.ts refera tout, recettes de royaume comprises.
  preparerEffets(jeu);
  recalculerEffets(jeu);

  lireBits(c.vues, TILE_COUNT, (i) => (etat.tileFlags[i] |= TileFlag.Revealed));
  lireBits(c.cases, TILE_COUNT, (i) => {
    etat.tileFlags[i] |= TileFlag.Owned;
    if (jeu.armee.raids.malus.length > 0 && ravagee(jeu, i)) etat.tileFlags[i] |= TileFlag.Raided;
    etat.ownedCount++;
    jeu.casesParTerrain[monde.terrain[i]]++;
    jeu.casesParMasse[monde.landmass[i]]++;
  });
  lireValeurs(c.routes, TILE_COUNT, (i, v) => {
    etat.roadLevel[i] = v;
    etat.tileFlags[i] |= TileFlag.Road;
    jeu.casesRoute.add(i);
  });

  const ressources = new Map(c.entrepots.map(([id, ...res]) => [id, res]));
  const l = new Lecteur(c.batiments);
  for (let id = 0; !l.fini; id++) {
    const type = l.entier() - 1;
    if (type < 0) continue;
    const tile = l.entier();
    const niveau = l.entier();
    const mode = l.entier();
    const investi = l.entier();
    if (type >= data.buildings.length || tile >= TILE_COUNT || etat.buildingAt[tile] >= 0) continue;
    poser(jeu, type, tile, niveau, mode, id);
    jeu.investi[id] = investi;
    const res = ressources.get(id);
    if (!res || !jeu.idsEntrepots.has(id)) continue;
    desinscrire(jeu, id);
    etat.buildings.slots.set(res, id * 4);
    inscrire(jeu, id);
    jeu.centresSales.add(tile);
  }
  for (const r of c.mer ?? []) {
    if (!existe(jeu, r.depuis)) continue;
    const { debut, pas, ...reste } = r;
    jeu.routesMer.set(r.id, { ...reste, trajet: lireTrajet(debut, pas) });
  }
  jeu.prochaineRouteMer = c.prochaineRouteMer ?? 1;
  jeu.premierLibre = 0;
}

function verifierMonde(jeu: Jeu, save: SaveData): void {
  const a = jeu.monde.config;
  const b = configOfSave(save);
  if (a.seed !== b.seed || a.villages !== b.villages || a.camps !== b.camps || a.capitals !== b.capitals || jeu.monde.genVersion !== save.meta.genVersion) {
    throw new Error('Cette sauvegarde ne correspond pas au monde fourni : il faut le régénérer avec configOfSave(save) et meta.genVersion.');
  }
  if (jeu.monde.sites.length > jeu.etat.siteState.length - MAX_ADDED_SITES || jeu.monde.size !== MAP_SIZE) {
    throw new Error('Monde de taille inattendue.');
  }
}

/** MIGRATIONS[n] convertit une sauvegarde de version n vers la version n + 1. */
const MIGRATIONS: Record<number, (s: SaveData) => SaveData> = {};

/** Convertit vers la version courante, une version à la fois. L'original n'est pas modifié. */
export function migrateSave(save: SaveData): SaveData {
  if (!save || typeof save !== 'object' || !Number.isInteger(save.version) || !save.body || !save.meta) {
    throw new Error('Ce fichier n\'est pas une sauvegarde du Jeune Roi.');
  }
  if (save.version > SAVE_VERSION) {
    throw new Error('Cette sauvegarde vient d\'une version plus récente du jeu : mets le jeu à jour pour l\'ouvrir.');
  }
  let s = save;
  while (s.version < SAVE_VERSION) {
    const convertir = MIGRATIONS[s.version];
    if (!convertir) throw new Error(`Version de sauvegarde inconnue : ${s.version}.`);
    const v = s.version + 1;
    s = convertir(s);
    s = { ...s, version: v, meta: { ...s.meta, version: v } };
  }
  return s;
}

/** Réglages du monde d'une sauvegarde ; ceux qui manquent prennent leur valeur par défaut. */
export function configOfSave(save: SaveData): WorldConfig {
  const meta = (save.meta ?? {}) as Partial<SaveMeta> & { seed?: number };
  const c = (meta.config ?? {}) as Partial<WorldConfig>;
  return {
    seed: c.seed ?? meta.seed ?? (save.body as { seed?: number } | undefined)?.seed ?? 0,
    villages: c.villages ?? WORLD_CONFIG_LIMITS.villages.def,
    camps: c.camps ?? WORLD_CONFIG_LIMITS.camps.def,
    capitals: c.capitals ?? WORLD_CONFIG_LIMITS.capitals.def,
  };
}
