/**
 * Débits, pénuries, or par minute et score d'Autorité.
 *
 * Choix (le contrat laisse ces points ouverts) :
 *  - un bâtiment ralenti garde sa réservation ENTIÈRE (« réservé ») : `used` est
 *    donc la demande à plein régime, et `ratio = produit / utilisé` ;
 *  - plusieurs entrées en pénurie : le bâtiment tourne au ratio le plus bas (et
 *    non au produit des ratios), plus doux et plus facile à lire ;
 *  - 'prodMult' agit sur les ressources, 'goldMult' sur l'or ; voisinage, routes et
 *    recettes de rayon agissent sur les deux. 'goldFlat' n'est pas multiplié ;
 *  - une recette vaut selon l'efficacité de son entrepôt (demi-ration, demi-effet) ;
 *  - capacité maritime : `ratio = capacité / production NOMINALE` de l'île (à plein
 *    régime). Un producteur tourne au plus bas de ses ratios, île comprise : une
 *    île déjà ralentie par une pénurie n'est donc pas freinée deux fois. Le commerce
 *    et les bâtiments sans production ne sont pas freinés.
 *
 * Aucune dérive : les seuls cumuls entretenus sont des sommes de float32 dans des
 * float64, donc exactes. Tout le reste est recalculé à partir des groupes.
 */
import { MAP_SIZE, RES_COUNT, SiteKind, SiteState, TileFlag } from '../contracts';
import type { BuildingDef, Flow, FlowLine } from '../contracts';
import { autoriteLieu, pointsAutorite } from './autorite';
import { genreGarde, tierDe } from './combats';
import { codeRessources } from './combos';
import { PLANCHER, sommeEffets } from './effets';
import { nouvelOr } from './etat';
import type { Combo, Groupe, Jeu } from './etat';

/** Écart relatif en deçà duquel production et réservation sont jugées égales. */
const EPS = 1e-9;
const RIEN: Combo[] = [];

// ── Groupes ──

const CODES = 2 ** 21;

export function zoneDe(jeu: Jeu, tile: number): number {
  const m = jeu.monde.landmass[tile];
  return m === jeu.masse ? 0 : m;
}

export function cleGroupe(jeu: Jeu, id: number): number {
  const b = jeu.etat.buildings;
  const def = jeu.data.buildings[b.type[id]];
  const palier = def.levelDefs ? b.level[id] : 0;
  const code = def.category === 'entrepot' ? codeRessources(b.slots.subarray(id * 4, id * 4 + 4)) : 0;
  return (((b.type[id] * 16 + b.mode[id]) * 16 + palier) * 65536 + zoneDe(jeu, b.tile[id])) * CODES + code;
}

export function groupeDe(jeu: Jeu, id: number): Groupe | undefined {
  return jeu.groupes.get(cleGroupe(jeu, id));
}

export function touchesDe(jeu: Jeu, id: number): Combo[] {
  return jeu.touches.get(id) ?? RIEN;
}

/** Poids de production d'un bâtiment, sans les recettes. Arrondi en float32 : voir l'en-tête. */
export function poidsProduction(jeu: Jeu, id: number): number {
  const b = jeu.etat.buildings;
  const route = b.linked[id] > 0 ? 1 + jeu.bal.roadLevels[b.linked[id] - 1].prodBonus : 1;
  return Math.fround(b.level[id] * jeu.multBase[id] * route);
}

export function nouveauGroupe(jeu: Jeu, id: number, cle: number): Groupe {
  const b = jeu.etat.buildings;
  const def = jeu.data.buildings[b.type[id]];
  const palier = def.levelDefs ? b.level[id] : 0;
  let besoins = consommePar(def, b.mode[id], palier);
  if (cle % CODES > 0) {
    const l = Array.from(b.slots.subarray(id * 4, id * 4 + 4)).filter((r) => r < RES_COUNT).sort((x, y) => x - y);
    besoins = [...besoins, ...l.map((res) => ({ res, perMin: jeu.bal.warehouseFlowPerSlot }))];
  }
  return {
    cle, type: def.type, mode: b.mode[id], palier, zone: zoneDe(jeu, b.tile[id]),
    produits: produitPar(def, b.mode[id]), besoins, nombre: 0, conso: 0, poids: 0, touches: [], efficacite: 1,
  };
}

/** Inscrit un bâtiment dans son groupe (après avoir fixé type, niveau, mode, multBase, combinaisons). */
export function inscrire(jeu: Jeu, id: number): void {
  const cle = cleGroupe(jeu, id);
  let g = jeu.groupes.get(cle);
  if (!g) {
    g = nouveauGroupe(jeu, id, cle);
    jeu.groupes.set(cle, g);
    jeu.groupesTries = [...jeu.groupes.values()].sort((x, y) => x.cle - y.cle);
  }
  jeu.poids[id] = poidsProduction(jeu, id);
  ajouter(g, jeu.poids[id], g.palier > 0 ? 1 : jeu.etat.buildings.level[id], touchesDe(jeu, id));
  jeu.sale.debits = true;
}

export function ajouter(g: Groupe, poids: number, conso: number, touches: Combo[]): void {
  g.nombre++;
  g.conso += conso;
  g.poids += poids;
  for (const combo of touches) {
    let t = g.touches.find((x) => x.combo === combo);
    if (!t) {
      t = { combo, nombre: 0, poids: 0, conso: 0 };
      g.touches.push(t);
      g.touches.sort((x, y) => x.combo.cle - y.combo.cle);
    }
    t.nombre++;
    t.poids += poids;
    t.conso += conso;
  }
}

/** Retire un bâtiment de son groupe (AVANT de changer type, niveau, mode ou combinaisons). */
export function desinscrire(jeu: Jeu, id: number): void {
  const g = groupeDe(jeu, id)!;
  const conso = g.palier > 0 ? 1 : jeu.etat.buildings.level[id];
  g.nombre--;
  g.conso -= conso;
  g.poids -= jeu.poids[id];
  for (const combo of touchesDe(jeu, id)) {
    const t = g.touches.find((x) => x.combo === combo)!;
    t.nombre--;
    t.poids -= jeu.poids[id];
    t.conso -= conso;
    if (t.nombre === 0) g.touches = g.touches.filter((x) => x !== t);
  }
  if (g.nombre === 0) {
    jeu.groupes.delete(g.cle);
    jeu.groupesTries = jeu.groupesTries.filter((x) => x !== g);
  }
  jeu.sale.debits = true;
}

/** Après un changement de multiplicateur de base ou de route. */
export function majPoids(jeu: Jeu, id: number): void {
  const p = poidsProduction(jeu, id);
  if (p === jeu.poids[id]) return;
  const g = groupeDe(jeu, id)!;
  g.poids += p - jeu.poids[id];
  for (const combo of touchesDe(jeu, id)) g.touches.find((x) => x.combo === combo)!.poids += p - jeu.poids[id];
  jeu.poids[id] = p;
  jeu.sale.debits = true;
}

// ── Calcul ──

export function produitPar(def: BuildingDef, mode: number): Flow[] {
  return mode > 0 ? def.modes[mode - 1].produces : def.produces;
}
export function consommePar(def: BuildingDef, mode: number, palier: number): Flow[] {
  if (palier > 0 && def.levelDefs) return def.levelDefs[palier - 1].consumes;
  return mode > 0 ? def.modes[mode - 1].consumes : def.consumes;
}

/** Poids de production d'un groupe, recettes de rayon comprises (`plein` : à pleine efficacité). */
function poidsGroupe(g: Groupe, plein = false): number {
  let p = g.poids;
  for (const t of g.touches) p += t.poids * t.combo.prod[g.type] * (plein ? 1 : t.combo.e);
  return p;
}

/** Multiplicateur de royaume d'un type, recettes de royaume comprises. */
function multType(jeu: Jeu, base: Float64Array, quoi: 'prod' | 'conso', type: number, plein = false): number {
  let m = base[type];
  for (const c of jeu.royaux) m += c[quoi][type] * (plein ? 1 : c.e);
  return Math.max(PLANCHER, m);
}

/** Capacité et ratio de chaque île. */
function calculerIles(jeu: Jeu, capacite: number): void {
  jeu.iles.clear();
  for (const [zone, c] of jeu.capaciteIles) jeu.iles.set(zone, { produit: 0, capacite: c * capacite, ratio: 1 });
  for (const g of jeu.groupesTries) {
    if (g.zone === 0 || g.produits.length === 0) continue;
    let z = jeu.iles.get(g.zone);
    if (!z) jeu.iles.set(g.zone, (z = { produit: 0, capacite: 0, ratio: 1 }));
    const p = poidsGroupe(g, true) * multType(jeu, jeu.mult.prod, 'prod', g.type, true);
    for (const f of g.produits) z.produit += f.perMin * p;
  }
  for (const z of jeu.iles.values()) z.ratio = z.produit > z.capacite * (1 + EPS) ? z.capacite / z.produit : 1;
}

/**
 * Point fixe des pénuries, à multiplicateurs locaux donnés : on part de tous les
 * ratios à 1 et on les abaisse jusqu'à ce que plus rien ne bouge. Chaque
 * passage ne peut que baisser les ratios : le résultat ne dépend pas du passé.
 */
function resoudre(jeu: Jeu): void {
  const { produit, utilise, ratio, mult, groupesTries, combosActifs } = jeu;
  const entrepot = jeu.data.buildings.find((d) => d.category === 'entrepot');
  ratio.fill(1);
  for (const c of combosActifs) c.e = 1;
  for (let tour = 0; tour < 2000; tour++) {
    const armee = Math.max(PLANCHER, jeu.royaux.reduce((v, c) => v + c.entretien * c.e, mult.entretienBase));
    for (let r = 0; r < RES_COUNT; r++) utilise[r] = jeu.reservations[r] + jeu.entretien[r] * armee;
    produit.fill(0);
    for (const g of groupesTries) {
      let n = g.conso;
      for (const t of g.touches) n += t.conso * t.combo.conso[g.type] * t.combo.e;
      n = Math.max(n, g.conso * PLANCHER) * multType(jeu, mult.conso, 'conso', g.type);
      let e = g.zone > 0 && g.produits.length > 0 ? (jeu.iles.get(g.zone)?.ratio ?? 0) : 1;
      for (const f of g.besoins) {
        utilise[f.res] += f.perMin * n;
        if (f.perMin > 0 && ratio[f.res] < e) e = ratio[f.res];
      }
      g.efficacite = e;
      if (g.produits.length === 0) continue;
      const p = poidsGroupe(g) * multType(jeu, mult.prod, 'prod', g.type) * e;
      for (const f of g.produits) produit[f.res] += f.perMin * p;
    }
    let ecart = 0;
    for (let r = 0; r < RES_COUNT; r++) {
      const v = utilise[r] > 0 && produit[r] < utilise[r] * (1 - EPS) ? produit[r] / utilise[r] : 1;
      ecart = Math.max(ecart, Math.abs(v - ratio[r]));
      ratio[r] = v;
    }
    for (const c of combosActifs) {
      c.e = 1;
      for (const r of c.ressources) c.e = Math.min(c.e, ratio[r]);
      if (entrepot) for (const f of entrepot.consumes) c.e = Math.min(c.e, ratio[f.res]);
    }
    if (ecart < 1e-14) break;
  }
}

/**
 * Débits complets. `refaireVoisinage` est appelé si le bonus de voisinage change.
 * Les rares recettes de royaume qui agissent sur le voisinage ou la capacité
 * maritime demandent de recommencer tant que leur efficacité baisse.
 */
export function calculerDebits(jeu: Jeu, refaireVoisinage: () => void): void {
  const { mult, royaux } = jeu;
  const structurels = royaux.filter((c) => c.voisinage !== 0 || c.capacite !== 0);
  let e = structurels.map(() => 1);
  for (let tour = 0; tour < 200; tour++) {
    const voisinage = Math.max(0, structurels.reduce((v, c, k) => v + c.voisinage * e[k], mult.voisinageBase));
    if (voisinage !== mult.voisinage) {
      mult.voisinage = voisinage;
      refaireVoisinage();
    }
    calculerIles(jeu, Math.max(PLANCHER, structurels.reduce((v, c, k) => v + c.capacite * e[k], mult.capaciteBase)));
    resoudre(jeu);
    const suivant = structurels.map((c) => c.e);
    if (suivant.every((v, k) => Math.abs(v - e[k]) < 1e-12)) break;
    e = suivant;
  }
  jeu.sale.debits = false;
  jeu.sale.or = true;
}

export function libre(jeu: Jeu, res: number): number {
  return jeu.produit[res] - jeu.utilise[res];
}

/** Vrai si le débit libre atteint la condition (à l'arrondi près). */
export function aLibre(jeu: Jeu, f: Flow): boolean {
  return libre(jeu, f.res) >= f.perMin * (1 - EPS);
}

/** Valeur d'un bonus de débit libre, luxe compris. */
export function bonusLibre(jeu: Jeu, apply: 'or' | 'autorite' | 'routes' | 'villes' | 'garnison', luxe?: boolean): number {
  let v = 0;
  for (const b of jeu.bal.flowBonuses) {
    if (b.apply !== apply) continue;
    const estLuxe = jeu.data.resources[b.res].category === 'luxe';
    if (luxe !== undefined && luxe !== estLuxe) continue;
    const x = Math.min(b.max, Math.max(0, libre(jeu, b.res)) * b.perUnit);
    v += estLuxe ? x * (1 + sommeEffets(jeu, 'luxury')) : x;
  }
  return v;
}

/** L'or des villages compense leur nombre : peu de villages rapportent davantage chacun. */
export function facteurVillages(jeu: Jeu): number {
  const n = jeu.lieuxParGenre[SiteKind.Village];
  return n > 0 ? Math.min(2.5, Math.max(0.7, Math.sqrt(400 / n))) : 1;
}

/** Impôt des cases touchées par une recette de rayon, chaque case comptée une fois par recette. */
export function calculerImpotsLocaux(jeu: Jeu): void {
  jeu.sale.impots = false;
  jeu.impotsLocaux = [];
  const { marque, etat, monde, bal } = jeu;
  const sources = jeu.entrepots.filter((w) => w.combo.impots !== 0);
  if (sources.length === 0) return;
  // Les plus hauts niveaux d'abord : une case prise par le meilleur ne compte plus pour les autres.
  sources.sort((a, b) => b.combo.niveau - a.combo.niveau || a.combo.code - b.combo.code || a.id - b.id);
  const R = jeu.mult.rayonEntrepot;
  for (const recette of new Set(sources.map((w) => w.combo.recette))) {
    const VU = ++jeu.generation;
    const comptes = new Map<Combo, Int32Array>();
    for (const w of sources) {
      if (w.combo.recette !== recette) continue;
      let n = comptes.get(w.combo);
      if (!n) comptes.set(w.combo, (n = new Int32Array(bal.tileTaxPerMin.length)));
      const cx = w.tile % MAP_SIZE;
      const cy = (w.tile / MAP_SIZE) | 0;
      for (let y = Math.max(0, cy - R); y <= Math.min(MAP_SIZE - 1, cy + R); y++) {
        for (let x = Math.max(0, cx - R); x <= Math.min(MAP_SIZE - 1, cx + R); x++) {
          const i = y * MAP_SIZE + x;
          if (marque[i] === VU || (x - cx) ** 2 + (y - cy) ** 2 > R * R || !(etat.tileFlags[i] & TileFlag.Owned)) continue;
          marque[i] = VU;
          n[monde.terrain[i]]++;
        }
      }
    }
    for (const [combo, n] of comptes) jeu.impotsLocaux.push({ combo, base: n.reduce((v, k, t) => v + k * bal.tileTaxPerMin[t], 0) });
  }
  jeu.impotsLocaux.sort((a, b) => a.combo.cle - b.combo.cle);
}

/** Or par minute des lieux soumis, avant les effets. */
export function orVassaux(jeu: Jeu): number {
  let v = 0;
  for (const s of jeu.monde.sites) {
    const genre = genreGarde(s);
    if (genre && jeu.etat.siteState[s.id] >= SiteState.Acquis) v += jeu.bal.subdued[genre].goldPerMin * (1 + jeu.bal.subdued.goldPerTier * tierDe(jeu, s));
  }
  return v;
}

/** Or par minute et score d'Autorité (les deux dépendent des débits libres). */
export function calculerOr(jeu: Jeu): void {
  const { bal, data, etat } = jeu;
  if (jeu.sale.impots) calculerImpotsLocaux(jeu);
  const o = nouvelOr();
  const tout = sommeEffets(jeu, 'goldMult', 'tout');
  const m = (source: string): number => Math.max(0, 1 + sommeEffets(jeu, 'goldMult', source) + tout);

  let impots = 0;
  for (let t = 0; t < bal.tileTaxPerMin.length; t++) impots += jeu.casesParTerrain[t] * bal.tileTaxPerMin[t];
  o.impots = impots * m('impots');
  for (const l of jeu.impotsLocaux) o.impots += l.base * l.combo.impots * l.combo.e;

  // Villages : seuls ceux qu'une route relie rapportent.
  const villes = bonusLibre(jeu, 'villes');
  const mv = m('villages');
  let villages = 0;
  for (const s of jeu.villages) {
    if (etat.siteState[s] !== SiteState.Relie) continue;
    const n = etat.villageLevel[s];
    let k = mv;
    for (const c of jeu.touchesVillages.get(s) ?? RIEN) k += c.orVillages * c.e;
    villages += bal.villageGold[n - 1] * (n >= 4 ? 1 + villes : 1) * k;
  }
  o.villages = villages * facteurVillages(jeu);
  // Lieux soumis : or des vassaux, sans route.
  o.villages += orVassaux(jeu) * mv;

  let marches = 0;
  let maritime = 0;
  let autres = 0;
  for (const g of jeu.groupesTries) {
    const def = data.buildings[g.type];
    if (def.goldPerMin === 0) continue;
    const v = def.goldPerMin * poidsGroupe(g) * g.efficacite;
    if (def.category === 'commerce') marches += v;
    else if (def.category === 'maritime') maritime += v;
    else autres += v;
  }
  o.marches = marches * m('marches');
  const commerce = Math.max(0, 1 + sommeEffets(jeu, 'shipGold'));
  for (const r of jeu.routesMer.values()) maritime += orRouteMer(jeu, r) * commerce;
  o.maritime = maritime * (1 + tout);
  // Péage des routes reliées, et roulage (chevaux libres).
  let peage = 0;
  for (let n = 1; n <= 3; n++) peage += jeu.routesReliees[n] * bal.roadGoldPerMinPerTile * bal.roadLevels[n - 1].goldMult;
  o.routes = (peage * (1 + bonusLibre(jeu, 'routes')) + bonusLibre(jeu, 'or', false)) * m('routes');
  o.luxe = bonusLibre(jeu, 'or', true) * (1 + tout);
  o.autres = autres * (1 + tout) + sommeEffets(jeu, 'goldFlat');
  o.total = o.impots + o.villages + o.marches + o.maritime + o.routes + o.luxe + o.autres;
  jeu.or = o;

  let points = 0;
  for (const def of data.buildings) {
    if (def.authorityScore === 0 && def.military !== 'camp') continue;
    for (let n = 1; n < 16; n++) {
      const k = jeu.nbParNiveau[def.type * 16 + n];
      if (k > 0) points += k * pointsAutorite(jeu, def, n);
    }
  }
  for (const e of jeu.enceintes) points += e.authorityBonus;
  for (const g of [SiteKind.Camp, SiteKind.Fort, SiteKind.Capitale]) points += jeu.lieuxAcquis[g] * autoriteLieu(jeu, g);
  jeu.etat.authorityScore = (points + bonusLibre(jeu, 'autorite')) * jeu.mult.puissanceAutorite;
  jeu.sale.or = false;
}

/** Or par minute d'une route maritime, avant les effets. */
export function orRouteMer(jeu: Jeu, r: { bateau: string; niveau: number; trajet: ArrayLike<number> }): number {
  const s = jeu.data.ships[r.bateau as keyof typeof jeu.data.ships];
  return (s.goldPer10Tiles * r.trajet.length * s.levelMult ** (r.niveau - 1)) / 10;
}

// ── Lecture ──

export function lignes(jeu: Jeu): FlowLine[] {
  const l: FlowLine[] = [];
  for (let r = 0; r < RES_COUNT; r++) {
    l.push({ res: r, produced: jeu.produit[r], used: jeu.utilise[r], free: libre(jeu, r), ratio: jeu.ratio[r] });
  }
  return l;
}

export function penuries(jeu: Jeu): { res: number; ratio: number; consumers: number[] }[] {
  const l: { res: number; ratio: number; consumers: number[] }[] = [];
  for (let r = 0; r < RES_COUNT; r++) {
    if (jeu.ratio[r] >= 1) continue;
    const types = new Set<number>();
    for (const g of jeu.groupesTries) if (g.besoins.some((f) => f.res === r && f.perMin > 0)) types.add(g.type);
    l.push({ res: r, ratio: jeu.ratio[r], consumers: [...types] });
  }
  return l;
}
