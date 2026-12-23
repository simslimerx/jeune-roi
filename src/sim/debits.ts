/**
 * Débits, pénuries, or par minute et score d'Autorité.
 *
 * Choix (le contrat laisse deux points ouverts) :
 *  - un bâtiment ralenti garde sa réservation ENTIÈRE (« réservé ») : `used` est
 *    donc la demande à plein régime, et `ratio = produit / utilisé` ;
 *  - plusieurs entrées en pénurie : le bâtiment tourne au ratio le plus bas (et
 *    non au produit des ratios), plus doux et plus facile à lire.
 *  - 'prodMult' agit sur les ressources, 'goldMult' sur l'or ; le voisinage et
 *    les routes agissent sur les deux. 'goldFlat' n'est pas multiplié.
 *
 * Aucune dérive : le seul cumul entretenu au fil des changements est `poids`,
 * somme de float32 dans un float64, donc exacte. Tout le reste est recalculé à
 * partir de quelques dizaines de groupes.
 */
import { RES_COUNT, SiteKind } from '../contracts';
import type { BuildingDef, Flow, FlowLine } from '../contracts';
import { pointsAutorite } from './autorite';
import { sommeEffets } from './effets';
import { nouvelOr } from './etat';
import type { Groupe, Jeu } from './etat';

/** Écart relatif en deçà duquel production et réservation sont jugées égales. */
const EPS = 1e-9;

// ── Groupes ──

function cleDe(jeu: Jeu, id: number): number {
  const b = jeu.etat.buildings;
  const def = jeu.data.buildings[b.type[id]];
  const lm = jeu.monde.landmass[b.tile[id]];
  const zone = lm <= 1 ? 0 : lm;
  const palier = def.levelDefs ? b.level[id] : 0;
  return ((b.type[id] * 16 + b.mode[id]) * 16 + palier) * 65536 + zone;
}

export function groupeDe(jeu: Jeu, id: number): Groupe | undefined {
  return jeu.groupes.get(cleDe(jeu, id));
}

/** Poids de production d'un bâtiment. Arrondi en float32 : voir l'en-tête. */
export function poidsProduction(jeu: Jeu, id: number): number {
  const b = jeu.etat.buildings;
  const route = b.linked[id] > 0 ? 1 + jeu.bal.roadLevels[b.linked[id] - 1].prodBonus : 1;
  return Math.fround(b.level[id] * b.localMult[id] * route);
}

/** Inscrit un bâtiment dans son groupe (après avoir fixé type, niveau, mode, localMult). */
export function inscrire(jeu: Jeu, id: number): void {
  const b = jeu.etat.buildings;
  const cle = cleDe(jeu, id);
  let g = jeu.groupes.get(cle);
  if (!g) {
    g = {
      cle, type: b.type[id], mode: b.mode[id], zone: cle % 65536,
      palier: Math.floor(cle / 65536) % 16, nombre: 0, niveaux: 0, poids: 0, efficacite: 1,
    };
    jeu.groupes.set(cle, g);
    jeu.groupesTries = [...jeu.groupes.values()].sort((x, y) => x.cle - y.cle);
  }
  g.nombre++;
  g.niveaux += b.level[id];
  g.poids += jeu.poids[id] = poidsProduction(jeu, id);
  jeu.sale.debits = true;
}

/** Retire un bâtiment de son groupe (AVANT de changer type, niveau ou mode). */
export function desinscrire(jeu: Jeu, id: number): void {
  const g = groupeDe(jeu, id)!;
  g.nombre--;
  g.niveaux -= jeu.etat.buildings.level[id];
  g.poids -= jeu.poids[id];
  if (g.nombre === 0) {
    jeu.groupes.delete(g.cle);
    jeu.groupesTries = jeu.groupesTries.filter((x) => x !== g);
  }
  jeu.sale.debits = true;
}

/** Après un changement de multiplicateur local ou de route. */
export function majPoids(jeu: Jeu, id: number): void {
  const p = poidsProduction(jeu, id);
  if (p === jeu.poids[id]) return;
  groupeDe(jeu, id)!.poids += p - jeu.poids[id];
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

/** Ratio de capacité maritime d'une île (1 tant que les routes maritimes n'existent pas). */
function ratioZone(_jeu: Jeu, _zone: number): number {
  return 1;
}

/**
 * Point fixe des pénuries : on part de tous les ratios à 1 et on les abaisse
 * jusqu'à ce que plus rien ne bouge. Les chaînes du jeu n'ont pas de boucle :
 * c'est exact en autant de tours que la chaîne la plus longue.
 */
export function calculerDebits(jeu: Jeu): void {
  const { produit, utilise, ratio, mult, groupesTries, data } = jeu;
  utilise.set(jeu.reservations);
  for (const g of groupesTries) {
    const def = data.buildings[g.type];
    const n = (g.palier > 0 ? g.nombre : g.niveaux) * mult.conso[g.type];
    for (const f of consommePar(def, g.mode, g.palier)) utilise[f.res] += f.perMin * n;
  }
  ratio.fill(1);
  for (let tour = 0; tour < 500; tour++) {
    produit.fill(0);
    for (const g of groupesTries) {
      const def = data.buildings[g.type];
      let e = ratioZone(jeu, g.zone);
      for (const f of consommePar(def, g.mode, g.palier)) if (f.perMin > 0 && ratio[f.res] < e) e = ratio[f.res];
      g.efficacite = e;
      const p = g.poids * mult.prod[g.type] * e;
      for (const f of produitPar(def, g.mode)) produit[f.res] += f.perMin * p;
    }
    let ecart = 0;
    for (let r = 0; r < RES_COUNT; r++) {
      const v = utilise[r] > 0 && produit[r] < utilise[r] * (1 - EPS) ? produit[r] / utilise[r] : 1;
      ecart = Math.max(ecart, Math.abs(v - ratio[r]));
      ratio[r] = v;
    }
    if (ecart < 1e-13) break;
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
function bonusLibre(jeu: Jeu, apply: 'or' | 'autorite' | 'routes' | 'villes' | 'garnison', luxe?: boolean): number {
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

/** Or par minute et score d'Autorité (les deux dépendent des débits libres). */
export function calculerOr(jeu: Jeu): void {
  const { bal, data } = jeu;
  const o = nouvelOr();
  const tout = sommeEffets(jeu, 'goldMult', 'tout');
  const m = (source: string): number => Math.max(0, 1 + sommeEffets(jeu, 'goldMult', source) + tout);

  let impots = 0;
  for (let t = 0; t < bal.tileTaxPerMin.length; t++) impots += jeu.casesParTerrain[t] * bal.tileTaxPerMin[t];
  o.impots = impots * m('impots');

  const villes = bonusLibre(jeu, 'villes');
  let villages = 0;
  for (let n = 1; n <= 5; n++) villages += jeu.villagesParNiveau[n] * bal.villageGold[n - 1] * (n >= 4 ? 1 + villes : 1);
  o.villages = villages * facteurVillages(jeu) * m('villages');

  let marches = 0;
  let maritime = 0;
  let autres = 0;
  for (const g of jeu.groupesTries) {
    const def = data.buildings[g.type];
    if (def.goldPerMin === 0) continue;
    const v = def.goldPerMin * g.poids * g.efficacite;
    if (def.category === 'commerce') marches += v;
    else if (def.category === 'maritime') maritime += v;
    else autres += v;
  }
  o.marches = marches * m('marches');
  o.maritime = maritime * (1 + tout);
  // Roulage (chevaux). Le péage des routes s'ajoutera ici (phase 2), avec bonusLibre('routes').
  o.routes = bonusLibre(jeu, 'or', false) * m('routes');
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
  jeu.etat.authorityScore = (points + bonusLibre(jeu, 'autorite')) * jeu.mult.puissanceAutorite;
  jeu.sale.or = false;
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
    for (const g of jeu.groupesTries) {
      if (consommePar(jeu.data.buildings[g.type], g.mode, g.palier).some((f) => f.res === r && f.perMin > 0)) types.add(g.type);
    }
    l.push({ res: r, ratio: jeu.ratio[r], consumers: [...types] });
  }
  return l;
}
