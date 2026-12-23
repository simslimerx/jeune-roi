/**
 * Bâtiments : pose, amélioration, démolition, voisinage, prix.
 *
 * Interprétations retenues :
 *  - rayons en distance euclidienne ;
 *  - on ne bâtit pas sur un village, une légende, un fort... (motif 'occupe') ;
 *    un cratère (extracteur) et un trésor ramassé sont libres ;
 *  - 'eau' et 'navigable' : la case elle-même compte, en plus des 8 voisines ;
 *  - le remboursement porte sur l'or réellement payé (niveaux compris) : aucun
 *    va-et-vient de rabais ne peut rapporter de l'or ;
 *  - 'batiments' baisse le prix de construction, 'ameliorations' celui des
 *    niveaux : les deux rabais ne se cumulent pas ;
 *  - le château ne se démolit pas ('invalide').
 */
import { Deposit, MAP_SIZE, SiteKind, Terrain, TileFlag } from '../contracts';
import type { BuildingDef, FailReason, Result } from '../contracts';
import { rayonnerBatiment } from './autorite';
import { possedee } from './cases';
import { desinscrire, inscrire, majPoids } from './debits';
import { sommeEffets } from './effets';
import { LIBRE, estCase, payer, peutPayer } from './etat';
import type { Jeu } from './etat';
import { campsBatis, campsMax } from './taille';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

export function existe(jeu: Jeu, id: number): boolean {
  const b = jeu.etat.buildings;
  return Number.isInteger(id) && id >= 0 && id < b.count && b.type[id] !== LIBRE;
}

export function defDe(jeu: Jeu, id: number): BuildingDef {
  return jeu.data.buildings[jeu.etat.buildings.type[id]];
}

// ── Déblocage, niveaux, prix ──

export function debloque(jeu: Jeu, type: number): boolean {
  const d = jeu.data.buildings[type];
  return !!d && jeu.etat.rank >= d.unlockRank && (!d.needsUnlock || jeu.deblocages.has(`b:${d.id}`));
}

/** Niveau maximal actuel, recherches comprises. */
export function niveauMax(jeu: Jeu, type: number): number {
  const d = jeu.data.buildings[type];
  if (!d) return 0;
  if (d.levelDefs) {
    let n = 0;
    while (n < d.levelDefs.length && (!d.levelDefs[n].unlock || jeu.deblocages.has(d.levelDefs[n].unlock!))) n++;
    return n;
  }
  return d.fixedMaxLevel ? d.maxLevel : d.maxLevel + sommeEffets(jeu, 'buildingMaxLevel');
}

export function coutConstruction(jeu: Jeu, type: number): number {
  const d = jeu.data.buildings[type];
  if (!d) return Infinity;
  const base = d.levelDefs ? d.levelDefs[0].cost : d.cost;
  return Math.max(1, Math.round(base * (1 + d.countCostStep * jeu.nbParType[type]) * jeu.mult.coutBatiments));
}

/** Prix du niveau suivant ; Infinity s'il n'y en a pas. */
export function coutAmelioration(jeu: Jeu, id: number): number {
  if (!existe(jeu, id)) return Infinity;
  const d = defDe(jeu, id);
  const n = jeu.etat.buildings.level[id];
  if (d.levelDefs) return n < d.levelDefs.length ? Math.max(1, Math.round(d.levelDefs[n].cost * jeu.mult.coutAmeliorations)) : Infinity;
  if (n >= niveauMax(jeu, d.type)) return Infinity;
  return Math.max(1, Math.round(d.cost * d.levelCostMult ** n * jeu.mult.coutAmeliorations));
}

// ── Conditions de pose ──

function eauProche(jeu: Jeu, tile: number, navigable: boolean): boolean {
  const cx = tile % MAP_SIZE;
  const cy = (tile / MAP_SIZE) | 0;
  for (let y = Math.max(0, cy - 1); y <= Math.min(MAP_SIZE - 1, cy + 1); y++) {
    for (let x = Math.max(0, cx - 1); x <= Math.min(MAP_SIZE - 1, cx + 1); x++) {
      const t = jeu.monde.terrain[y * MAP_SIZE + x];
      if (t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve || (!navigable && t === Terrain.Riviere)) return true;
    }
  }
  return false;
}

function caseOccupee(jeu: Jeu, d: BuildingDef, tile: number): boolean {
  if (jeu.etat.buildingAt[tile] >= 0) return true;
  // Une porte laisse passer la route ; les autres bâtiments ne se posent pas dessus.
  if (jeu.etat.tileFlags[tile] & TileFlag.Road && d.wall !== 'porte') return true;
  const s = jeu.monde.siteAt[tile];
  if (s < 0) return false;
  const genre = jeu.monde.sites[s].kind;
  return genre !== SiteKind.Cratere && genre !== SiteKind.Tresor;
}

export function peutBatir(jeu: Jeu, type: number, tile: number): Result {
  const d = jeu.data.buildings[type];
  if (!d || !estCase(tile)) return non('invalide');
  if (!debloque(jeu, type)) return non('verrouille');
  if (!possedee(jeu, tile)) return non('non-possede');
  if (caseOccupee(jeu, d, tile)) return non('occupe');
  if (!d.terrains.includes(jeu.monde.terrain[tile])) return non('terrain');
  if (d.deposit !== Deposit.Aucun && !d.depositOptional && jeu.monde.deposit[tile] !== d.deposit) return non('gisement');
  if (d.needsWater && !eauProche(jeu, tile, false)) return non('eau');
  if (d.needsNavigable && !eauProche(jeu, tile, true)) return non('navigable');
  if (d.limit > 0 && jeu.nbParType[type] >= d.limit) return non('limite');
  if (d.military === 'camp' && d.id !== 'chateau' && campsBatis(jeu) >= campsMax(jeu)) return non('population');
  if (!peutPayer(jeu, coutConstruction(jeu, type))) return non('or');
  return { ok: true };
}

// ── Multiplicateur local : gisement × voisinage ──

function mult(jeu: Jeu, d: BuildingDef, tile: number, voisins: number): number {
  let m = d.depositOptional && jeu.monde.deposit[tile] === d.deposit ? 1 + d.depositBonus : 1;
  if (d.adjacency) m *= 1 + d.adjacency.bonus * jeu.mult.voisinage * Math.min(voisins, d.adjacency.max);
  return m;
}

/** Appelle fn pour chaque bâtiment à `rayon` cases au plus (sauf celui de la case centrale). */
export function autour(jeu: Jeu, tile: number, rayon: number, fn: (id: number, d2: number) => void): void {
  const { buildingAt } = jeu.etat;
  const cx = tile % MAP_SIZE;
  const cy = (tile / MAP_SIZE) | 0;
  const y1 = Math.min(MAP_SIZE - 1, cy + rayon);
  const x1 = Math.min(MAP_SIZE - 1, cx + rayon);
  for (let y = Math.max(0, cy - rayon); y <= y1; y++) {
    for (let x = Math.max(0, cx - rayon); x <= x1; x++) {
      const id = buildingAt[y * MAP_SIZE + x];
      if (id < 0) continue;
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > 0 && d2 <= rayon * rayon) fn(id, d2);
    }
  }
}

export function compterVoisins(jeu: Jeu, d: BuildingDef, tile: number): number {
  if (!d.adjacency) return 0;
  const n = jeu.data.buildings.length;
  let k = 0;
  autour(jeu, tile, d.adjacency.radius, (id) => {
    k += jeu.compatible[d.type * n + jeu.etat.buildings.type[id]];
  });
  return k;
}

export function multLocalPrevu(jeu: Jeu, type: number, tile: number): number {
  const d = jeu.data.buildings[type];
  return d && estCase(tile) ? mult(jeu, d, tile, compterVoisins(jeu, d, tile)) : 1;
}

/** Valeur attendue du multiplicateur local d'un bâtiment en place. */
export function multLocal(jeu: Jeu, id: number): number {
  return Math.fround(mult(jeu, defDe(jeu, id), jeu.etat.buildings.tile[id], jeu.voisins[id]));
}

function majMultLocal(jeu: Jeu, id: number): void {
  const b = jeu.etat.buildings;
  const m = multLocal(jeu, id);
  if (m === b.localMult[id]) return;
  b.localMult[id] = m;
  majPoids(jeu, id);
  jeu.batimentsModifies.add(id);
}

/** Effet 'adjacencyMult' modifié : les comptes de voisins restent bons, pas leurs bonus. */
export function refaireMultLocaux(jeu: Jeu): void {
  const b = jeu.etat.buildings;
  for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE) majMultLocal(jeu, id);
}

/** Prévient les voisins qu'un bâtiment de ce type apparaît (1) ou disparaît (-1). */
function prevenirVoisins(jeu: Jeu, type: number, tile: number, signe: 1 | -1): void {
  const b = jeu.etat.buildings;
  const n = jeu.data.buildings.length;
  autour(jeu, tile, jeu.rayonVoisinageMax, (id, d2) => {
    const v = jeu.data.buildings[b.type[id]];
    if (!v.adjacency || !jeu.compatible[v.type * n + type] || d2 > v.adjacency.radius ** 2) return;
    jeu.voisins[id] += signe;
    majMultLocal(jeu, id);
  });
}

// ── Pose et retrait (sans condition ni paiement) ──

function compter(jeu: Jeu, type: number, niveau: number, signe: 1 | -1): void {
  jeu.nbParNiveau[type * 16 + niveau] += signe;
  jeu.sale.taille = true;
  jeu.sale.debits = true;
}

/** Installe un bâtiment. `id` imposé au chargement, sinon le plus petit emplacement libre. */
export function poser(jeu: Jeu, type: number, tile: number, niveau = 1, mode = 0, id = -1): number {
  const b = jeu.etat.buildings;
  if (id < 0) {
    id = jeu.premierLibre;
    while (b.type[id] !== LIBRE) id++;
    jeu.premierLibre = id + 1;
  }
  const d = jeu.data.buildings[type];
  if (id >= b.count) b.count = id + 1;
  b.type[id] = type;
  b.level[id] = niveau;
  b.tile[id] = tile;
  b.mode[id] = mode;
  b.linked[id] = 0;
  b.slots.fill(255, id * 4, id * 4 + 4);
  jeu.etat.buildingAt[tile] = id;
  jeu.nbBatiments++;
  jeu.nbParType[type]++;
  compter(jeu, type, niveau, 1);
  jeu.voisins[id] = compterVoisins(jeu, d, tile);
  b.localMult[id] = multLocal(jeu, id);
  inscrire(jeu, id);
  prevenirVoisins(jeu, type, tile, 1);
  rayonnerBatiment(jeu, d, niveau, tile, 1);
  jeu.batimentsModifies.add(id);
  return id;
}

function retirer(jeu: Jeu, id: number): void {
  const b = jeu.etat.buildings;
  const d = defDe(jeu, id);
  const tile = b.tile[id];
  desinscrire(jeu, id);
  rayonnerBatiment(jeu, d, b.level[id], tile, -1);
  prevenirVoisins(jeu, d.type, tile, -1);
  compter(jeu, d.type, b.level[id], -1);
  jeu.nbParType[d.type]--;
  jeu.nbBatiments--;
  jeu.etat.buildingAt[tile] = -1;
  // L'emplacement redevient vierge : deux parties au même état ont les mêmes tableaux.
  b.type[id] = LIBRE;
  b.level[id] = b.mode[id] = b.linked[id] = b.localMult[id] = b.tile[id] = 0;
  b.slots.fill(0, id * 4, id * 4 + 4);
  jeu.voisins[id] = 0;
  jeu.poids[id] = 0;
  jeu.investi[id] = 0;
  if (id < jeu.premierLibre) jeu.premierLibre = id;
  while (b.count > 0 && b.type[b.count - 1] === LIBRE) b.count--;
  jeu.batimentsModifies.add(id);
}

// ── Actions du joueur ──

export function batir(jeu: Jeu, type: number, tile: number): Result<{ id: number }> {
  const r = peutBatir(jeu, type, tile);
  if (!r.ok) return r;
  const paye = payer(jeu, coutConstruction(jeu, type));
  const id = poser(jeu, type, tile);
  jeu.investi[id] = paye;
  return { ok: true, id };
}

export function ameliorer(jeu: Jeu, id: number): Result {
  if (!existe(jeu, id)) return non('invalide');
  const b = jeu.etat.buildings;
  const d = defDe(jeu, id);
  const n = b.level[id];
  if (d.levelDefs && n >= niveauMax(jeu, d.type) && n < d.levelDefs.length) return non('verrouille');
  if (n >= niveauMax(jeu, d.type)) return non('niveau-max');
  const cout = coutAmelioration(jeu, id);
  if (!peutPayer(jeu, cout)) return non('or');
  jeu.investi[id] += payer(jeu, cout);
  desinscrire(jeu, id);
  rayonnerBatiment(jeu, d, n, b.tile[id], -1);
  compter(jeu, d.type, n, -1);
  b.level[id] = n + 1;
  compter(jeu, d.type, n + 1, 1);
  rayonnerBatiment(jeu, d, n + 1, b.tile[id], 1);
  inscrire(jeu, id);
  jeu.stats.ameliorations++;
  jeu.batimentsModifies.add(id);
  return { ok: true };
}

export function demolir(jeu: Jeu, id: number): Result<{ refund: number }> {
  if (!existe(jeu, id) || defDe(jeu, id).id === 'chateau') return non('invalide');
  const refund = Math.floor(jeu.investi[id] * jeu.bal.demolishRefund);
  retirer(jeu, id);
  jeu.etat.gold += refund;
  return { ok: true, refund };
}

export function changerMode(jeu: Jeu, id: number, mode: number): Result {
  if (!existe(jeu, id) || !Number.isInteger(mode) || mode < 0 || mode > defDe(jeu, id).modes.length) return non('invalide');
  const b = jeu.etat.buildings;
  if (b.mode[id] === mode) return { ok: true };
  desinscrire(jeu, id);
  b.mode[id] = mode;
  inscrire(jeu, id);
  jeu.batimentsModifies.add(id);
  return { ok: true };
}
