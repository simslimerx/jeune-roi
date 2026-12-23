/**
 * Routes terrestres : devis, pose, tracé automatique, « Relier tout ».
 *
 * Interprétations retenues :
 *  - on ne trace que sur ses propres cases, hors bâtiments et lieux (une porte
 *    de rempart porte déjà la route : on peut améliorer la sienne) ;
 *  - améliorer une route coûte la DIFFÉRENCE entre les deux niveaux ;
 *  - Rivière, Fleuve et Lac comptent comme ponts ;
 *  - une route retirée n'est pas remboursée ;
 *  - `tiles` (devis, tracé) = les cases à poser ou à améliorer, dans l'ordre du
 *    trajet ; un trajet entièrement déjà fait donne une liste vide et un prix nul ;
 *  - `unlinked` et `proposeLinks` ignorent le château et les remparts ;
 *  - une proposition peut partir d'une autre : la liste va du moins cher au plus
 *    cher, mais jamais une branche avant le tronc dont elle part.
 */
import { MAP_SIZE, SiteState, TILE_COUNT, Terrain, TileFlag } from '../contracts';
import type { GameSim, Result, TileIndex } from '../contracts';
import { defDe, lieuBloque } from './batiments';
import { possedee } from './cases';
import { LIBRE, estCase, payer, peutPayer } from './etat';
import type { Jeu } from './etat';
import { effacerRoute, estPort, marquerRoute } from './reseau';
import { Tas } from './tas';

export function niveauRouteMax(jeu: Jeu): number {
  let n = 1;
  for (const r of jeu.bal.roadLevels.slice(1)) {
    if (r.unlock && !jeu.deblocages.has(r.unlock)) break;
    n++;
  }
  return n;
}

function prixNiveau(jeu: Jeu, terrain: number, niveau: number): number {
  if (niveau === 0) return 0;
  return Math.max(1, Math.round(jeu.bal.roadCost[terrain] * jeu.bal.roadLevels[niveau - 1].costMult * jeu.mult.coutRoutes));
}

/** Prix pour amener une case à ce niveau (0 si elle l'a déjà). */
export function prixRoute(jeu: Jeu, i: number, niveau: number): number {
  const deja = jeu.etat.roadLevel[i];
  if (deja >= niveau) return 0;
  const t = jeu.monde.terrain[i];
  return prixNiveau(jeu, t, niveau) - prixNiveau(jeu, t, deja);
}

/** Peut-on tracer une route ici (ou y en a-t-il déjà une) ? */
function tracable(jeu: Jeu, i: number): boolean {
  if (jeu.etat.tileFlags[i] & TileFlag.Road) return true;
  return possedee(jeu, i) && jeu.monde.terrain[i] !== Terrain.Mer && jeu.etat.buildingAt[i] < 0 && !lieuBloque(jeu, i);
}

type Devis = ReturnType<GameSim['quoteRoad']>;

export function devisRoute(jeu: Jeu, cases: ArrayLike<number>, niveau: number): Devis {
  const l: number[] = [];
  let bridges = 0;
  let totalCost = 0;
  if (Number.isInteger(niveau) && niveau >= 1 && niveau <= niveauRouteMax(jeu)) {
    const vues = new Set<number>();
    for (let k = 0; k < cases.length; k++) {
      const i = cases[k];
      if (!estCase(i) || vues.has(i) || !tracable(jeu, i) || jeu.etat.roadLevel[i] >= niveau) continue;
      vues.add(i);
      l.push(i);
      totalCost += prixRoute(jeu, i, niveau);
      const t = jeu.monde.terrain[i];
      if (t === Terrain.Riviere || t === Terrain.Fleuve || t === Terrain.Lac) bridges++;
    }
  }
  return { tiles: Int32Array.from(l), bridges, totalCost, affordable: peutPayer(jeu, totalCost) };
}

export function construireRoute(jeu: Jeu, cases: ArrayLike<number>, niveau: number): Result<{ built: number; cost: number }> {
  if (niveau > niveauRouteMax(jeu)) return { ok: false, reason: 'verrouille' };
  const d = devisRoute(jeu, cases, niveau);
  if (d.tiles.length === 0) {
    const possible = Array.from(cases).some((i) => estCase(i) && possedee(jeu, i));
    return { ok: false, reason: possible ? 'occupe' : 'non-possede' };
  }
  if (!d.affordable) return { ok: false, reason: 'or' };
  payer(jeu, d.totalCost);
  for (const i of d.tiles) marquerRoute(jeu, i, niveau);
  return { ok: true, built: d.tiles.length, cost: d.totalCost };
}

export function retirerRoute(jeu: Jeu, cases: ArrayLike<number>): Result {
  let n = 0;
  for (let k = 0; k < cases.length; k++) {
    const i = cases[k];
    // Une porte garde son passage.
    if (!estCase(i) || !(jeu.etat.tileFlags[i] & TileFlag.Road) || jeu.etat.buildingAt[i] >= 0) continue;
    effacerRoute(jeu, i);
    n++;
  }
  return n > 0 ? { ok: true } : { ok: false, reason: 'invalide' };
}

// ── Recherche de chemin ──

/** Lieux et bâtiments que le réseau traverse sans route : château, ports, villages ralliés. */
function relais(jeu: Jeu, i: number): boolean {
  const b = jeu.etat.buildingAt[i];
  if (b >= 0) return estPort(jeu, b) || defDe(jeu, b).id === 'chateau';
  const s = jeu.monde.siteAt[i];
  return s >= 0 && jeu.etat.villageLevel[s] > 0;
}

/**
 * Chemin le moins cher, par A*. Chaque pas coûte en plus un dixième de plaine :
 * à prix égal le plus court l'emporte, et c'est ce que l'estimation vers
 * l'arrivée peut garantir (une route existante est gratuite).
 */
export function tracer(jeu: Jeu, depart: TileIndex, arrivee: TileIndex, niveau: number): number[] | null {
  if (!estCase(depart) || !estCase(arrivee) || !possedee(jeu, depart) || !possedee(jeu, arrivee)) return null;
  if (depart === arrivee) return tracable(jeu, depart) ? [depart] : null;
  const dx = Math.abs((depart % MAP_SIZE) - (arrivee % MAP_SIZE));
  const dy = Math.abs(((depart / MAP_SIZE) | 0) - ((arrivee / MAP_SIZE) | 0));
  // D'abord dans une boîte autour des deux bouts, puis partout si elle ne suffit pas.
  const marge = 20 + Math.max(dx, dy);
  return chercher(jeu, depart, arrivee, niveau, marge) ?? (marge < MAP_SIZE ? chercher(jeu, depart, arrivee, niveau, MAP_SIZE) : null);
}

function chercher(jeu: Jeu, depart: number, arrivee: number, niveau: number, marge: number): number[] | null {
  const { marque, prixTampon: cout, avantTampon: avant } = jeu;
  const VU = (jeu.generation += 2);
  const FERME = VU + 1;
  jeu.generation++;
  const pas = Math.max(0.1, prixNiveau(jeu, Terrain.Plaine, niveau) / 10);
  const ax = arrivee % MAP_SIZE;
  const ay = (arrivee / MAP_SIZE) | 0;
  const x0 = Math.max(0, Math.min(depart % MAP_SIZE, ax) - marge);
  const x1 = Math.min(MAP_SIZE - 1, Math.max(depart % MAP_SIZE, ax) + marge);
  const y0 = Math.max(0, Math.min((depart / MAP_SIZE) | 0, ay) - marge);
  const y1 = Math.min(MAP_SIZE - 1, Math.max((depart / MAP_SIZE) | 0, ay) + marge);
  // Prix par (niveau déjà posé, terrain) : les mêmes nombres que prixRoute, sans les refaire à chaque case.
  const { terrain } = jeu.monde;
  const { roadLevel } = jeu.etat;
  const nt = jeu.bal.roadCost.length;
  const table = Float64Array.from({ length: 4 * nt }, (_, k) => {
    const deja = Math.floor(k / nt);
    return deja >= niveau ? 0 : prixNiveau(jeu, k % nt, niveau) - prixNiveau(jeu, k % nt, deja);
  });
  /** Prix de passage ; -1 si le réseau ne passe pas par cette case. */
  const passage = (i: number): number => (tracable(jeu, i) ? table[roadLevel[i] * nt + terrain[i]] : relais(jeu, i) ? 0 : -1);
  const tas = new Tas();
  marque[depart] = VU;
  cout[depart] = Math.max(0, passage(depart));
  avant[depart] = -1;
  tas.ajouter(cout[depart], depart);
  // Deux bâtiments côte à côte ne se relient pas l'un par l'autre : il faut une route entre eux.
  const departConduit = passage(depart) >= 0;
  while (tas.taille > 0) {
    const i = tas.retirer();
    if (marque[i] === FERME) continue;
    marque[i] = FERME;
    if (i === arrivee) {
      const l: number[] = [];
      for (let j = i; j >= 0; j = avant[j]) l.push(j);
      return l.reverse();
    }
    const x = i % MAP_SIZE;
    const y = (i / MAP_SIZE) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = k === 0 ? x - 1 : k === 1 ? x + 1 : x;
      const yy = k === 2 ? y - 1 : k === 3 ? y + 1 : y;
      if (xx < x0 || xx > x1 || yy < y0 || yy > y1) continue;
      const j = yy * MAP_SIZE + xx;
      if (marque[j] === FERME) continue;
      const p = passage(j);
      if (j === arrivee ? p < 0 && !tracable(jeu, i) : p < 0 || (i === depart && !departConduit && !tracable(jeu, j))) continue;
      const c = cout[i] + pas + Math.max(0, p);
      if (marque[j] === VU && cout[j] <= c) continue;
      marque[j] = VU;
      cout[j] = c;
      avant[j] = i;
      tas.ajouter(c + pas * (Math.abs(xx - ax) + Math.abs(yy - ay)), j);
    }
  }
  return null;
}

// ── Relier tout ──

export function nonRelies(jeu: Jeu): { buildings: number[]; sites: number[] } {
  const b = jeu.etat.buildings;
  const buildings: number[] = [];
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE || b.linked[id] > 0) continue;
    const d = defDe(jeu, id);
    if (!d.wall && d.id !== 'chateau') buildings.push(id);
  }
  return { buildings, sites: jeu.villages.filter((s) => jeu.etat.siteState[s] !== SiteState.Relie) };
}

interface Lien { tiles: Int32Array; cost: number; buildings: number; sites: number }

/**
 * Fait grandir le réseau vers le but le plus proche (en or), encore et encore :
 * chaque tracé posé devient aussitôt un nouveau point de départ gratuit.
 */
export function proposerLiens(jeu: Jeu, niveau: number, limite = 200): { links: Lien[]; totalCost: number } {
  const { etat, monde, marque, prixTampon: cout, avantTampon: avant } = jeu;
  if (!(niveau >= 1) || niveau > niveauRouteMax(jeu)) return { links: [], totalCost: 0 };
  const but = nonRelies(jeu);
  const aRelier = new Map<number, 'buildings' | 'sites'>();
  for (const id of but.buildings) aRelier.set(etat.buildings.tile[id], 'buildings');
  for (const s of but.sites) aRelier.set(monde.sites[s].y * MAP_SIZE + monde.sites[s].x, 'sites');
  if (aRelier.size === 0) return { links: [], totalCost: 0 };

  const VU = ++jeu.generation;
  const pas = Math.max(0.1, prixNiveau(jeu, Terrain.Plaine, niveau) / 10);
  const tas = new Tas();
  const lien = new Map<number, number>(); // case nouvelle du réseau -> numéro de la proposition
  const source = (i: number): void => {
    marque[i] = VU;
    cout[i] = 0;
    avant[i] = -1;
    tas.ajouter(0, i);
  };
  source(monde.startY * MAP_SIZE + monde.startX);
  for (const i of jeu.casesRoute) if (etat.tileFlags[i] & TileFlag.RoadLinked) source(i);
  for (const s of jeu.villages) if (etat.siteState[s] === SiteState.Relie) source(monde.sites[s].y * MAP_SIZE + monde.sites[s].x);
  for (let id = 0; id < etat.buildings.count; id++) if (etat.buildings.linked[id] > 0 && estPort(jeu, id)) source(etat.buildings.tile[id]);
  for (const i of jeu.tetesReliees) source(i);

  const liens: (Lien & { parent: number })[] = [];
  const voisines = (i: number): number[] => {
    const x = i % MAP_SIZE;
    const l: number[] = [];
    if (x > 0) l.push(i - 1);
    if (x < MAP_SIZE - 1) l.push(i + 1);
    if (i >= MAP_SIZE) l.push(i - MAP_SIZE);
    if (i < TILE_COUNT - MAP_SIZE) l.push(i + MAP_SIZE);
    return l;
  };
  while (tas.taille > 0 && aRelier.size > 0 && liens.length < limite) {
    const i = tas.retirer();
    if (tas.cle > cout[i]) continue; // entrée périmée
    const v = voisines(i);
    const route = tracable(jeu, i);
    // Un village se joint aussi depuis un relais voisin ; un bâtiment, seulement depuis une route.
    const touche = v.some((j) => aRelier.has(j) && (route || relais(jeu, j)));
    if (touche) {
      const n = liens.length;
      const chemin: number[] = [];
      let parent = -1;
      for (let j = i; j >= 0; j = avant[j]) {
        chemin.push(j);
        if (avant[j] < 0) parent = lien.get(j) ?? -1;
      }
      const compte: Lien & { parent: number } = { tiles: new Int32Array(0), cost: 0, buildings: 0, sites: 0, parent };
      const tiles: number[] = [];
      const file = [...chemin];
      // Le tracé, et tout ce qu'il touche : bâtiments, villages, bouts de route isolés.
      const pris = new Set(file);
      for (let k = 0; k < file.length; k++) {
        const j = file[k];
        // Le point de départ est peut-être déjà payé par la proposition dont celle-ci part.
        if (!lien.has(j) && tracable(jeu, j) && etat.roadLevel[j] === 0) {
          tiles.push(j);
          compte.cost += prixRoute(jeu, j, niveau);
        }
        if (!lien.has(j)) lien.set(j, n);
        if (cout[j] > 0 || marque[j] !== VU) source(j);
        for (const w of voisines(j)) {
          const genre = aRelier.get(w);
          const passe = relais(jeu, w);
          if (genre && (passe || tracable(jeu, j))) {
            aRelier.delete(w);
            compte[genre]++;
            if (passe && !pris.has(w)) {
              pris.add(w);
              file.push(w);
            }
          }
          if (etat.tileFlags[w] & TileFlag.Road && !(etat.tileFlags[w] & TileFlag.RoadLinked) && !pris.has(w) && !lien.has(w)) {
            pris.add(w);
            file.push(w);
          }
        }
      }
      compte.tiles = Int32Array.from(tiles.reverse());
      liens.push(compte);
      tas.ajouter(cout[i], i); // à reprendre : ses voisines n'ont pas encore été visitées
      continue;
    }
    for (const j of v) {
      if (!tracable(jeu, j)) continue;
      const c = cout[i] + pas + (etat.roadLevel[j] > 0 ? 0 : prixRoute(jeu, j, niveau));
      if (marque[j] === VU && cout[j] <= c) continue;
      marque[j] = VU;
      cout[j] = c;
      avant[j] = i;
      tas.ajouter(c, j);
    }
  }

  // Du moins cher au plus cher, chaque branche après son tronc.
  const enfants = liens.map((): number[] => []);
  const pret = new Tas();
  liens.forEach((l, n) => (l.parent >= 0 ? enfants[l.parent].push(n) : pret.ajouter(l.cost, n)));
  const links: Lien[] = [];
  let totalCost = 0;
  while (pret.taille > 0) {
    const n = pret.retirer();
    const { parent: _, ...l } = liens[n];
    links.push(l);
    totalCost += l.cost;
    for (const e of enfants[n]) pret.ajouter(liens[e].cost, e);
  }
  return { links, totalCost };
}

export function methodesRoutes(jeu: Jeu, finirSiOk: <T extends { ok: boolean }>(a: () => T) => T): Pick<
  GameSim, 'maxRoadLevel' | 'quoteRoad' | 'buildRoad' | 'removeRoad' | 'routeRoad' | 'unlinked' | 'proposeLinks'
> {
  return {
    maxRoadLevel: () => niveauRouteMax(jeu),
    quoteRoad: (tiles, level) => devisRoute(jeu, tiles, level),
    buildRoad: (tiles, level) => finirSiOk(() => construireRoute(jeu, tiles, level)),
    removeRoad: (tiles) => finirSiOk(() => retirerRoute(jeu, tiles)),
    routeRoad(from, to, level) {
      if (!(level >= 1) || level > niveauRouteMax(jeu)) return null;
      const l = tracer(jeu, from, to, level);
      return l && devisRoute(jeu, l, level);
    },
    unlinked: () => nonRelies(jeu),
    proposeLinks: (level, limit) => proposerLiens(jeu, level, limit),
  };
}
