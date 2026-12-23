/**
 * Connexité du réseau routier depuis le château.
 *
 * Interprétations retenues :
 *  - le réseau passe par les routes, les portes, le château, les villages ralliés, les
 *    ports et les têtes de pont : une route peut arriver d'un côté d'un village et
 *    repartir de l'autre. Les autres bâtiments sont desservis mais ne font pas suite ;
 *  - une route maritime ouverte relie ses deux bouts, dans les deux sens ;
 *  - un port joint seulement par la mer compte comme relié au niveau 1.
 *
 * Le parcours complet ne se refait que si une route, une porte, un port, un village ou une
 * route maritime change. Un bâtiment ordinaire regarde juste ses 4 voisines.
 */
import { MAP_SIZE, SiteKind, SiteState, TILE_COUNT, TileFlag } from '../contracts';
import { majPoids } from './debits';
import { LIBRE } from './etat';
import type { Jeu, RouteMer } from './etat';
import { annoncer, salirCases } from './evenements';

/** Pose ou améliore la route d'une case (sans condition ni paiement). */
export function marquerRoute(jeu: Jeu, tile: number, niveau: number): void {
  const { etat } = jeu;
  if (etat.tileFlags[tile] & TileFlag.Road && etat.roadLevel[tile] === niveau) return;
  etat.tileFlags[tile] |= TileFlag.Road;
  etat.roadLevel[tile] = niveau;
  jeu.casesRoute.add(tile);
  salirCases(jeu, tile % MAP_SIZE, (tile / MAP_SIZE) | 0, tile % MAP_SIZE, (tile / MAP_SIZE) | 0);
  jeu.sale.reseau = true;
}

export function effacerRoute(jeu: Jeu, tile: number): void {
  const { etat } = jeu;
  etat.tileFlags[tile] &= ~(TileFlag.Road | TileFlag.RoadLinked);
  etat.roadLevel[tile] = 0;
  jeu.casesRoute.delete(tile);
  salirCases(jeu, tile % MAP_SIZE, (tile / MAP_SIZE) | 0, tile % MAP_SIZE, (tile / MAP_SIZE) | 0);
  jeu.sale.reseau = true;
}

/** Niveau de la meilleure route reliée sur les 4 voisines (0 : aucune). */
export function niveauRelie(jeu: Jeu, tile: number): number {
  const { tileFlags: f, roadLevel: r } = jeu.etat;
  const L = TileFlag.RoadLinked;
  const x = tile % MAP_SIZE;
  let n = 0;
  if (x > 0 && f[tile - 1] & L) n = r[tile - 1];
  if (x < MAP_SIZE - 1 && f[tile + 1] & L && r[tile + 1] > n) n = r[tile + 1];
  if (tile >= MAP_SIZE && f[tile - MAP_SIZE] & L && r[tile - MAP_SIZE] > n) n = r[tile - MAP_SIZE];
  if (tile < TILE_COUNT - MAP_SIZE && f[tile + MAP_SIZE] & L && r[tile + MAP_SIZE] > n) n = r[tile + MAP_SIZE];
  return n;
}

export function estPort(jeu: Jeu, id: number): boolean {
  return id >= 0 && jeu.etat.buildings.type[id] !== LIBRE && jeu.data.buildings[jeu.etat.buildings.type[id]].naval === 'port';
}

/** Routes maritimes par case d'arrivée ou de départ. */
export function routesParCase(jeu: Jeu): Map<number, RouteMer[]> {
  const m = new Map<number, RouteMer[]>();
  const noter = (tile: number, r: RouteMer): void => void (m.get(tile)?.push(r) ?? m.set(tile, [r]));
  for (const r of jeu.routesMer.values()) {
    noter(jeu.etat.buildings.tile[r.depuis], r);
    noter(r.tile, r);
  }
  return m;
}

/** Marque (jeu.marque === valeur rendue) toutes les cases du réseau jointes au château. */
export function parcourir(jeu: Jeu): { vu: number; tetes: number[] } {
  const { etat, monde, marque } = jeu;
  const { tileFlags, buildingAt, siteState } = etat;
  const vu = ++jeu.generation;
  const mer = routesParCase(jeu);
  const file: number[] = [];
  const tetes: number[] = [];
  const entrer = (i: number): void => {
    marque[i] = vu;
    file.push(i);
  };
  const visiter = (i: number): void => {
    if (marque[i] === vu) return;
    if (tileFlags[i] & TileFlag.Road) entrer(i);
    else if (buildingAt[i] >= 0) {
      if (estPort(jeu, buildingAt[i])) entrer(i);
    } else if (monde.siteAt[i] >= 0 && siteState[monde.siteAt[i]] >= SiteState.Acquis && monde.sites[monde.siteAt[i]].kind === SiteKind.Village) entrer(i);
    else if (mer.size > 0 && mer.has(i)) {
      entrer(i);
      tetes.push(i);
    }
  };
  entrer(monde.startY * MAP_SIZE + monde.startX);
  for (let k = 0; k < file.length; k++) {
    const i = file[k];
    const x = i % MAP_SIZE;
    if (x > 0) visiter(i - 1);
    if (x < MAP_SIZE - 1) visiter(i + 1);
    if (i >= MAP_SIZE) visiter(i - MAP_SIZE);
    if (i < TILE_COUNT - MAP_SIZE) visiter(i + MAP_SIZE);
    if (mer.size === 0) continue;
    for (const r of mer.get(i) ?? []) {
      for (const j of [etat.buildings.tile[r.depuis], r.tile]) {
        if (marque[j] === vu) continue;
        entrer(j);
        if (buildingAt[j] < 0 && !(tileFlags[j] & TileFlag.Road)) tetes.push(j);
      }
    }
  }
  return { vu, tetes };
}

export function majReseau(jeu: Jeu): void {
  const { etat, marque } = jeu;
  jeu.sale.reseau = false;
  const { vu, tetes } = parcourir(jeu);
  jeu.tetesReliees.clear();
  for (const t of tetes) jeu.tetesReliees.add(t);

  jeu.routesReliees.fill(0);
  for (const i of jeu.casesRoute) {
    const relie = marque[i] === vu;
    if (relie) jeu.routesReliees[etat.roadLevel[i]]++;
    if (relie !== ((etat.tileFlags[i] & TileFlag.RoadLinked) !== 0)) {
      etat.tileFlags[i] ^= TileFlag.RoadLinked;
      salirCases(jeu, i % MAP_SIZE, (i / MAP_SIZE) | 0, i % MAP_SIZE, (i / MAP_SIZE) | 0);
    }
  }

  const b = etat.buildings;
  jeu.batimentsRelies = 0;
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE) continue;
    let n = niveauRelie(jeu, b.tile[id]);
    if (n === 0 && marque[b.tile[id]] === vu && estPort(jeu, id)) n = 1;
    const def = jeu.data.buildings[b.type[id]];
    if (n > 0 && !def.wall && def.id !== 'chateau') jeu.batimentsRelies++;
    if (n === b.linked[id]) continue;
    b.linked[id] = n;
    majPoids(jeu, id);
    jeu.batimentsModifies.add(id);
  }

  jeu.villagesRelies = 0;
  for (const s of jeu.villages) {
    const v = jeu.monde.sites[s];
    const etatVoulu = marque[v.y * MAP_SIZE + v.x] === vu ? SiteState.Relie : SiteState.Acquis;
    if (etatVoulu === SiteState.Relie) jeu.villagesRelies++;
    if (etat.siteState[s] === etatVoulu) continue;
    etat.siteState[s] = etatVoulu;
    annoncer(jeu, 'siteChanged', { siteId: s, state: etatVoulu });
  }
  // Le péage et l'or des villages en dépendent.
  jeu.sale.or = true;
}
