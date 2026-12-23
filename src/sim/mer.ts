/**
 * Navigation : routes maritimes, commerce, capacité des îles, têtes de pont.
 *
 * Interprétations retenues :
 *  - seul le port de DÉPART compte dans ses routes permises (routesPerPortLevel × niveau) ;
 *  - une seule route entre deux mêmes bouts ('occupe') : on l'améliore plutôt ;
 *  - 'marchand' et 'guerre' demandent la recherche ET un chantier naval debout ; le
 *    niveau de bateau est plafonné par la recherche ('sl:2', 'sl:3') et par le
 *    niveau du meilleur chantier ;
 *  - l'arrivée est un port à nous, ou une case de terre découverte, non gardée ;
 *  - phare : le meilleur à portée du port compte, bonus × son niveau, pas de cumul ;
 *  - passer au niveau n coûte ship.cost × levelCostMult^(n-1) ; changer de bateau garde
 *    le niveau et ne rembourse jamais ;
 *  - une île est desservie si une suite de routes la joint à la masse du château ; sa
 *    capacité est la somme de toutes les routes qui y touchent ;
 *  - port démoli : ses routes ferment ; celles qui y ARRIVAIENT deviennent des têtes de pont.
 *  - EXPLORATION : le brouillard ne se lève sinon qu'à quelques cases des nôtres, or la
 *    plupart des îles sont à 40 cases ou plus des côtes : elles resteraient introuvables.
 *    Un port dévoile donc l'eau à portée de son meilleur bateau, et les rivages qui
 *    la bordent (RIVAGE cases) ; mieux naviguer (recherche, phare, bateau) dévoile plus loin ;
 *  - le trajet suit l'eau navigable, diagonales comprises ; sa longueur est son nombre de cases.
 */
import { MAP_SIZE, SHIP_IDS, Terrain, TileFlag } from '../contracts';
import type { FailReason, GameSim, Result, SeaRoute, ShipId, TileIndex } from '../contracts';
import { existe } from './batiments';
import { devoilerDisque, gardee, possedee } from './cases';
import { orRouteMer } from './debits';
import { sommeEffets } from './effets';
import { estCase, payer, peutPayer } from './etat';
import type { Jeu, RouteMer } from './etat';
import { annoncer } from './evenements';
import { estPort } from './reseau';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

function meilleurChantier(jeu: Jeu): number {
  const b = jeu.etat.buildings;
  let n = 0;
  for (const d of jeu.data.buildings) {
    if (d.naval !== 'chantier' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) if (b.type[id] === d.type) n = Math.max(n, b.level[id]);
  }
  return n;
}

export function bateaux(jeu: Jeu): ShipId[] {
  const chantier = meilleurChantier(jeu) > 0;
  return SHIP_IDS.filter((s) => jeu.deblocages.has(`s:${s}`) && (s === 'barque' || chantier));
}

export function niveauBateauMax(jeu: Jeu): number {
  const recherche = jeu.deblocages.has('sl:3') ? 3 : jeu.deblocages.has('sl:2') ? 2 : 1;
  return Math.max(1, Math.min(recherche, meilleurChantier(jeu)));
}

/** Niveau du meilleur phare qui éclaire ce port (0 : aucun). */
function phare(jeu: Jeu, tile: number): number {
  const b = jeu.etat.buildings;
  const R = jeu.bal.lighthouseRadius;
  let n = 0;
  for (const d of jeu.data.buildings) {
    if (d.naval !== 'phare' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) {
      if (b.type[id] !== d.type) continue;
      const d2 = ((b.tile[id] % MAP_SIZE) - (tile % MAP_SIZE)) ** 2 + (((b.tile[id] / MAP_SIZE) | 0) - ((tile / MAP_SIZE) | 0)) ** 2;
      if (d2 <= R * R) n = Math.max(n, b.level[id]);
    }
  }
  return n;
}

export function portee(jeu: Jeu, port: number, bateau: ShipId): number {
  const eclaire = phare(jeu, jeu.etat.buildings.tile[port]) * jeu.bal.lighthouseRangeBonus;
  return jeu.data.ships[bateau].range * (1 + sommeEffets(jeu, 'shipRange') + eclaire);
}

/** Capacité d'une route avant l'effet 'shipCapacity'. */
function capaciteBase(jeu: Jeu, depuis: number, bateau: ShipId, niveau: number): number {
  const s = jeu.data.ships[bateau];
  const eclaire = phare(jeu, jeu.etat.buildings.tile[depuis]) * jeu.bal.lighthouseCapacityBonus;
  return s.capacity * s.levelMult ** (niveau - 1) * (1 + eclaire);
}

function eauxAutour(jeu: Jeu, tile: number): number[] {
  const x = tile % MAP_SIZE;
  const y = (tile / MAP_SIZE) | 0;
  const l: number[] = [];
  // Les 4 voisines droites d'abord : trajets plus réguliers.
  for (const [dx, dy] of VOISINES) {
    const xx = x + dx;
    const yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= MAP_SIZE || yy >= MAP_SIZE) continue;
    if (jeu.monde.waterBody[yy * MAP_SIZE + xx] > 0) l.push(yy * MAP_SIZE + xx);
  }
  return l;
}
const VOISINES = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** Plus court trajet sur l'eau, ou le motif. Les plans d'eau se comparent par numéro : il peut y avoir plusieurs mers. */
export function naviguer(jeu: Jeu, de: TileIndex, vers: TileIndex, max: number): Int32Array | 'portee' | 'pas-de-trajet' {
  const { waterBody } = jeu.monde;
  const { marque, avantTampon: avant } = jeu;
  const arrivees = eauxAutour(jeu, vers);
  const eaux = new Set(arrivees.map((i) => waterBody[i]));
  const departs = eauxAutour(jeu, de).filter((i) => eaux.has(waterBody[i]));
  if (departs.length === 0) return 'pas-de-trajet';
  const VU = (jeu.generation += 2);
  const BUT = VU - 1;
  for (const i of arrivees) marque[i] = BUT;
  let file: number[] = [];
  let fin = -1;
  const entrer = (i: number, d: number, l: number[]): void => {
    if (fin >= 0 || marque[i] === VU) return;
    if (marque[i] === BUT) fin = i;
    marque[i] = VU;
    avant[i] = d;
    l.push(i);
  };
  for (const i of departs) entrer(i, -1, file);
  for (let longueur = 1; fin < 0; longueur++) {
    if (file.length === 0) return 'pas-de-trajet';
    if (longueur + 1 > max) return 'portee';
    const suite: number[] = [];
    for (const i of file) {
      const x = i % MAP_SIZE;
      for (const [dx, dy] of VOISINES) {
        const xx = x + dx;
        const j = i + dy * MAP_SIZE + dx;
        if (xx < 0 || xx >= MAP_SIZE || j < 0 || j >= waterBody.length || waterBody[j] === 0) continue;
        entrer(j, i, suite);
      }
    }
    file = suite;
  }
  const l: number[] = [];
  for (let i = fin; i >= 0; i = avant[i]) l.push(i);
  return Int32Array.from(l.reverse());
}

const RIVAGE = 4;

/** Dévoile ce que les bateaux d'un port peuvent atteindre. */
function explorer(jeu: Jeu, tile: number, max: number): void {
  const { waterBody } = jeu.monde;
  const { marque } = jeu;
  const VU = ++jeu.generation;
  let file = eauxAutour(jeu, tile);
  for (const i of file) marque[i] = VU;
  for (let d = 1; d <= max && file.length > 0; d++) {
    const suite: number[] = [];
    for (const i of file) {
      const x = i % MAP_SIZE;
      let rive = false;
      for (const [dx, dy] of VOISINES) {
        const xx = x + dx;
        const j = i + dy * MAP_SIZE + dx;
        if (xx < 0 || xx >= MAP_SIZE || j < 0 || j >= waterBody.length) continue;
        if (waterBody[j] === 0) rive = true;
        else if (marque[j] !== VU) {
          marque[j] = VU;
          suite.push(j);
        }
      }
      devoilerDisque(jeu, i, rive ? RIVAGE : 0);
    }
    file = suite;
  }
}

/** Fin d'opération : explore depuis les ports nouveaux ou dont la portée a grandi. `muet` : note les portées sans rien dévoiler (chargement). */
export function majExploration(jeu: Jeu, muet = false): void {
  const b = jeu.etat.buildings;
  const vus = new Set<number>();
  for (const d of jeu.data.buildings) {
    if (d.naval !== 'port' || jeu.nbParType[d.type] === 0) continue;
    const flotte = bateaux(jeu);
    for (let id = 0; id < b.count; id++) {
      if (b.type[id] !== d.type) continue;
      const max = Math.floor(Math.max(0, ...flotte.map((s) => portee(jeu, id, s))));
      const tile = b.tile[id];
      vus.add(tile);
      if (max <= (jeu.portees.get(tile) ?? 0)) continue;
      jeu.portees.set(tile, max);
      if (!muet) explorer(jeu, tile, max);
    }
  }
  for (const tile of jeu.portees.keys()) if (!vus.has(tile)) jeu.portees.delete(tile);
}

/** Plus court trajet sur l'eau depuis une case de terre jusqu'à une rive qui convient (au plus `max` cases d'eau). */
export function voguerVers(jeu: Jeu, de: TileIndex, max: number, convient: (rive: number) => boolean): { trajet: number[]; rive: number } | null {
  const { waterBody } = jeu.monde;
  const { marque, avantTampon: avant } = jeu;
  const VU = ++jeu.generation;
  let file = eauxAutour(jeu, de);
  for (const i of file) {
    marque[i] = VU;
    avant[i] = -1;
  }
  for (let d = 1; d <= max && file.length > 0; d++) {
    const suite: number[] = [];
    for (const i of file) {
      const x = i % MAP_SIZE;
      for (const [dx, dy] of VOISINES) {
        const xx = x + dx;
        const j = i + dy * MAP_SIZE + dx;
        if (xx < 0 || xx >= MAP_SIZE || j < 0 || j >= waterBody.length) continue;
        // Un lac est de l'eau et de la terre à la fois : on n'y débarque pas.
        if (waterBody[j] === 0) {
          if (!convient(j)) continue;
          const l: number[] = [];
          for (let k = i; k >= 0; k = avant[k]) l.push(k);
          return { trajet: l.reverse(), rive: j };
        }
        if (marque[j] === VU) continue;
        marque[j] = VU;
        avant[j] = i;
        suite.push(j);
      }
    }
    file = suite;
  }
  return null;
}

export function routesDuPort(jeu: Jeu, port: number): number {
  let n = 0;
  for (const r of jeu.routesMer.values()) if (r.depuis === port) n++;
  return n;
}

export function routesLibres(jeu: Jeu, port: number): number {
  if (!existe(jeu, port) || !estPort(jeu, port)) return 0;
  return Math.max(0, jeu.bal.routesPerPortLevel * jeu.etat.buildings.level[port] - routesDuPort(jeu, port));
}

/** Prix d'ouverture d'une route de cette longueur. */
function prixOuverture(jeu: Jeu, bateau: ShipId, longueur: number): number {
  const s = jeu.data.ships[bateau];
  return Math.round(s.cost + s.costPerTile * longueur);
}

function prixNiveauBateau(jeu: Jeu, bateau: ShipId, niveau: number): number {
  const s = jeu.data.ships[bateau];
  return Math.round(s.cost * s.levelCostMult ** (niveau - 1));
}

function devisMer(jeu: Jeu, port: number, tile: TileIndex, bateau: ShipId): Result<{ trajet: Int32Array; cout: number; vers: number }> {
  if (!existe(jeu, port) || !estPort(jeu, port) || !estCase(tile) || !jeu.data.ships[bateau]) return non('invalide');
  if (!bateaux(jeu).includes(bateau)) return non('verrouille');
  const { etat, monde } = jeu;
  const de = etat.buildings.tile[port];
  if (tile === de) return non('invalide');
  const b = etat.buildingAt[tile];
  const vers = b >= 0 && estPort(jeu, b) ? b : -1;
  if (vers < 0) {
    if (!(etat.tileFlags[tile] & TileFlag.Revealed)) return non('pas-de-trajet');
    const t = monde.terrain[tile];
    if (t === Terrain.Mer) return non('mer');
    if (t === Terrain.Lac || t === Terrain.Fleuve || t === Terrain.Riviere) return non('terrain');
    if (gardee(jeu, tile)) return non('garde');
  }
  for (const r of jeu.routesMer.values()) {
    if ((r.depuis === port && r.tile === tile) || (vers >= 0 && r.depuis === vers && r.tile === de)) return non('occupe');
  }
  if (routesLibres(jeu, port) <= 0) return non('limite');
  const trajet = naviguer(jeu, de, tile, portee(jeu, port, bateau));
  if (typeof trajet === 'string') return non(trajet);
  return { ok: true, trajet, vers, cout: prixOuverture(jeu, bateau, trajet.length) };
}

const capaciteEffective = (jeu: Jeu, depuis: number, bateau: ShipId, niveau: number): number =>
  capaciteBase(jeu, depuis, bateau, niveau) * Math.max(0.1, 1 + sommeEffets(jeu, 'shipCapacity'));

const orEffectif = (jeu: Jeu, r: { bateau: ShipId; niveau: number; trajet: Int32Array }): number =>
  orRouteMer(jeu, r) * Math.max(0, 1 + sommeEffets(jeu, 'shipGold'));

/** Une route a changé : réseau, têtes de pont, capacités, or. */
function toucher(jeu: Jeu): void {
  jeu.sale.reseau = jeu.sale.mer = true;
  annoncer(jeu, 'seaRoutesChanged', {});
}

/** Recalcule têtes de pont et capacité des îles (route, port ou phare modifié). */
export function majMer(jeu: Jeu): void {
  jeu.sale.mer = false;
  jeu.tetesDePont.clear();
  jeu.capaciteIles.clear();
  const routes = [...jeu.routesMer.values()];
  const { landmass } = jeu.monde;
  for (const r of routes) if (!possedee(jeu, r.tile)) jeu.tetesDePont.add(r.tile);
  // Masses de terre jointes à celle du château, de proche en proche.
  const bouts = routes.map((r) => [landmass[jeu.etat.buildings.tile[r.depuis]], landmass[r.tile]] as const);
  const jointes = new Set([jeu.masse]);
  for (let encore = true; encore; ) {
    encore = false;
    for (const [a, b] of bouts) {
      if (jointes.has(a) === jointes.has(b)) continue;
      jointes.add(a).add(b);
      encore = true;
    }
  }
  routes.forEach((r, k) => {
    const [a, b] = bouts[k];
    if (a === b || !jointes.has(a)) return;
    const c = capaciteBase(jeu, r.depuis, r.bateau, r.niveau);
    for (const m of [a, b]) if (m !== jeu.masse) jeu.capaciteIles.set(m, (jeu.capaciteIles.get(m) ?? 0) + c);
  });
  jeu.sale.debits = true;
}

export function ouvrirRouteMer(jeu: Jeu, port: number, tile: TileIndex, bateau: ShipId): Result<{ id: number }> {
  const d = devisMer(jeu, port, tile, bateau);
  if (!d.ok) return d;
  if (!peutPayer(jeu, d.cout)) return non('or');
  payer(jeu, d.cout);
  const id = jeu.prochaineRouteMer++;
  jeu.routesMer.set(id, { id, depuis: port, vers: d.vers, tile, bateau, niveau: 1, trajet: d.trajet });
  toucher(jeu);
  return { ok: true, id };
}

function prixAmelioration(jeu: Jeu, id: number): number {
  const r = jeu.routesMer.get(id);
  if (!r || r.niveau >= jeu.data.ships[r.bateau].maxLevel) return Infinity;
  return prixNiveauBateau(jeu, r.bateau, r.niveau + 1);
}

function ameliorerRouteMer(jeu: Jeu, id: number): Result {
  const r = jeu.routesMer.get(id);
  if (!r) return non('invalide');
  if (r.niveau >= jeu.data.ships[r.bateau].maxLevel) return non('niveau-max');
  if (r.niveau >= niveauBateauMax(jeu)) return non('verrouille');
  const cout = prixAmelioration(jeu, id);
  if (!peutPayer(jeu, cout)) return non('or');
  payer(jeu, cout);
  r.niveau++;
  toucher(jeu);
  return { ok: true };
}

function changerBateau(jeu: Jeu, id: number, bateau: ShipId): Result {
  const r = jeu.routesMer.get(id);
  if (!r || !jeu.data.ships[bateau]) return non('invalide');
  if (r.bateau === bateau) return { ok: true };
  if (!bateaux(jeu).includes(bateau)) return non('verrouille');
  if (r.trajet.length > portee(jeu, r.depuis, bateau)) return non('portee');
  const valeur = (b: ShipId): number => {
    let v = prixOuverture(jeu, b, r.trajet.length);
    for (let n = 2; n <= r.niveau; n++) v += prixNiveauBateau(jeu, b, n);
    return v;
  };
  const cout = Math.max(0, valeur(bateau) - valeur(r.bateau));
  if (!peutPayer(jeu, cout)) return non('or');
  payer(jeu, cout);
  r.bateau = bateau;
  toucher(jeu);
  return { ok: true };
}

function fermerRouteMer(jeu: Jeu, id: number): Result {
  if (!jeu.routesMer.delete(id)) return non('invalide');
  toucher(jeu);
  return { ok: true };
}

/** À appeler AVANT de démolir un port. */
export function fermerPort(jeu: Jeu, port: number): void {
  for (const r of [...jeu.routesMer.values()]) {
    if (r.depuis === port) jeu.routesMer.delete(r.id);
    else if (r.vers === port) r.vers = -1;
    else continue;
    toucher(jeu);
  }
}

/** Un port bâti sur une tête de pont en prend la suite. */
export function accueillirPort(jeu: Jeu, port: number): void {
  const tile = jeu.etat.buildings.tile[port];
  for (const r of jeu.routesMer.values()) {
    if (r.tile !== tile || r.vers === port) continue;
    r.vers = port;
    toucher(jeu);
  }
}

function versContrat(jeu: Jeu, r: RouteMer): SeaRoute {
  return {
    id: r.id, fromPort: r.depuis, toPort: r.vers, toTile: r.tile, ship: r.bateau, level: r.niveau, path: r.trajet,
    capacity: capaciteEffective(jeu, r.depuis, r.bateau, r.niveau), goldPerMin: orEffectif(jeu, r),
  };
}

export function methodesMer(jeu: Jeu, finirSiOk: <T extends { ok: boolean }>(a: () => T) => T): Pick<
  GameSim,
  | 'seaRoutes' | 'unlockedShips' | 'maxShipLevel' | 'quoteSeaRoute' | 'openSeaRoute' | 'upgradeSeaRouteCost' | 'upgradeSeaRoute'
  | 'setSeaRouteShip' | 'closeSeaRoute' | 'portFreeRoutes' | 'overseas'
> {
  return {
    seaRoutes: () => [...jeu.routesMer.values()].map((r) => versContrat(jeu, r)),
    unlockedShips: () => bateaux(jeu),
    maxShipLevel: () => niveauBateauMax(jeu),
    quoteSeaRoute(fromPort, toTile, ship) {
      const d = devisMer(jeu, fromPort, toTile, ship);
      if (!d.ok) return d;
      return {
        ok: true, cost: d.cout, length: d.trajet.length, path: d.trajet,
        capacity: capaciteEffective(jeu, fromPort, ship, 1), goldPerMin: orEffectif(jeu, { bateau: ship, niveau: 1, trajet: d.trajet }),
      };
    },
    openSeaRoute: (fromPort, toTile, ship) => finirSiOk(() => ouvrirRouteMer(jeu, fromPort, toTile, ship)),
    upgradeSeaRouteCost: (id) => prixAmelioration(jeu, id),
    upgradeSeaRoute: (id) => finirSiOk(() => ameliorerRouteMer(jeu, id)),
    setSeaRouteShip: (id, ship) => finirSiOk(() => changerBateau(jeu, id, ship)),
    closeSeaRoute: (id) => finirSiOk(() => fermerRouteMer(jeu, id)),
    portFreeRoutes: (port) => routesLibres(jeu, port),
    overseas: () => [...jeu.iles].sort((a, b) => a[0] - b[0]).map(([landmass, z]) => ({ landmass, produced: z.produit, capacity: z.capacite, ratio: z.ratio })),
  };
}
