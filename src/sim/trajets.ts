/**
 * Trajets des troupes. Par terre : tout sauf la Mer (lacs et rivières se
 * passent à gué), en ligne droite si rien ne la coupe. Par mer : d'un de nos ports
 * au rivage le plus proche de la terre visée, puis à pied.
 */
import { MAP_SIZE } from '../contracts';
import type { ShipId } from '../contracts';
import type { Jeu } from './etat';
import { LIBRE } from './etat';
import { portee, voguerVers } from './mer';
import { sommeEffets } from './effets';
import { Tas } from './tas';

const X = (i: number): number => i % MAP_SIZE;
const Y = (i: number): number => (i / MAP_SIZE) | 0;

/** La ligne droite reste-t-elle sur la même terre ? */
function ligneDroite(jeu: Jeu, a: number, b: number): boolean {
  const { landmass } = jeu.monde;
  const n = Math.max(Math.abs(X(b) - X(a)), Math.abs(Y(b) - Y(a)));
  for (let k = 0; k <= n; k++) {
    const x = Math.round(X(a) + ((X(b) - X(a)) * k) / Math.max(1, n));
    const y = Math.round(Y(a) + ((Y(b) - Y(a)) * k) / Math.max(1, n));
    if (landmass[y * MAP_SIZE + x] !== landmass[a]) return false;
  }
  return true;
}

/** Ne garde que les cases où l'on change de direction. */
function simplifier(l: number[]): number[] {
  return l.filter((i, k) => k === 0 || k === l.length - 1 || l[k + 1] - i !== i - l[k - 1]);
}

/** Distance et cases clés d'un trajet à pied ; null si les deux cases ne sont pas sur la même terre. */
export function marcher(jeu: Jeu, de: number, vers: number): { distance: number; cases: number[] } | null {
  const { landmass } = jeu.monde;
  if (landmass[de] === 0 || landmass[de] !== landmass[vers]) return null;
  if (de === vers) return { distance: 0, cases: [de] };
  const cle = de * MAP_SIZE * MAP_SIZE + vers;
  let r = jeu.trajets.get(cle);
  if (!r) {
    r = ligneDroite(jeu, de, vers) ? { distance: Math.hypot(X(de) - X(vers), Y(de) - Y(vers)), cases: [de, vers] } : contourner(jeu, de, vers);
    if (jeu.trajets.size > 2000) jeu.trajets.clear();
    jeu.trajets.set(cle, r);
  }
  return r;
}

function contourner(jeu: Jeu, de: number, vers: number): { distance: number; cases: number[] } {
  const { landmass } = jeu.monde;
  const { marque, prixTampon: cout, avantTampon: avant } = jeu;
  const VU = (jeu.generation += 2);
  const FERME = VU + 1;
  jeu.generation++;
  const terre = landmass[de];
  const tas = new Tas();
  marque[de] = VU;
  cout[de] = 0;
  avant[de] = -1;
  tas.ajouter(0, de);
  while (tas.taille > 0) {
    const i = tas.retirer();
    if (marque[i] === FERME) continue;
    marque[i] = FERME;
    if (i === vers) break;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = X(i) + dx;
        const y = Y(i) + dy;
        const j = y * MAP_SIZE + x;
        if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE || landmass[j] !== terre || marque[j] === FERME) continue;
        const c = cout[i] + (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
        if (marque[j] === VU && cout[j] <= c) continue;
        marque[j] = VU;
        cout[j] = c;
        avant[j] = i;
        tas.ajouter(c + Math.hypot(x - X(vers), y - Y(vers)), j);
      }
    }
  }
  const l: number[] = [];
  for (let j = vers; j >= 0; j = avant[j]) l.push(j);
  return { distance: cout[vers], cases: simplifier(l.reverse()) };
}

export interface Trajet {
  /** Cases à pied, cases en mer. */
  terre: number;
  mer: number;
  cases: number[];
  /** Places à bord ; Infinity à pied. */
  bord: number;
}

/** Places d'un navire de guerre parti de ce port : celui d'une de ses routes s'il y en a un, sinon un navire de niveau 1. */
function placesABord(jeu: Jeu, port: number): number {
  let niveau = 1;
  for (const r of jeu.routesMer.values()) if (r.bateau === 'guerre' && (r.depuis === port || r.vers === port)) niveau = Math.max(niveau, r.niveau);
  const d = jeu.data.ships.guerre;
  return Math.floor(d.troops * d.levelMult ** (niveau - 1) * (1 + sommeEffets(jeu, 'shipTroops')) + 1e-9);
}

/** Ports du joueur sur cette terre. */
export function portsSur(jeu: Jeu, masse: number): number[] {
  const b = jeu.etat.buildings;
  const l: number[] = [];
  for (const d of jeu.data.buildings) {
    if (d.naval !== 'port' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE && b.type[id] === d.type && jeu.monde.landmass[b.tile[id]] === masse) l.push(id);
  }
  return l;
}

/** Le trajet le plus court, ou le motif du refus. `navire` null : pas de navire de guerre. */
export function trajet(jeu: Jeu, de: number, vers: number, navire: ShipId | null): Trajet | 'transport' | 'pas-de-trajet' {
  const { landmass } = jeu.monde;
  const pied = marcher(jeu, de, vers);
  if (pied) return { terre: pied.distance, mer: 0, cases: pied.cases, bord: Infinity };
  if (landmass[vers] === 0) return 'pas-de-trajet';
  if (!navire) return 'transport';
  let mieux: Trajet | null = null;
  for (const port of portsSur(jeu, landmass[de])) {
    const tile = jeu.etat.buildings.tile[port];
    const eau = voguerVers(jeu, tile, portee(jeu, port, navire), (i) => landmass[i] === landmass[vers]);
    if (!eau) continue;
    const a = marcher(jeu, de, tile)!;
    const b = marcher(jeu, eau.rive, vers)!;
    const t: Trajet = { terre: a.distance + b.distance, mer: eau.trajet.length, cases: [...a.cases, ...simplifier(eau.trajet), ...b.cases], bord: placesABord(jeu, port) };
    if (!mieux || t.terre + t.mer < mieux.terre + mieux.mer) mieux = t;
  }
  return mieux ?? 'transport';
}
