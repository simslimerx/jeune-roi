/**
 * L'économie vue par le robot : inventaire des bâtiments, prix d'une unité de
 * production de plus (bâtir ou améliorer), chaînes à compléter, emplacements.
 */
import { RES_COUNT, Res, Terrain } from '../../src/contracts';
import type { BuildingDef, Flow, GameSim } from '../../src/contracts';
import { DATA } from '../../src/data';
import { N, Territoire, X, Y, dist } from './territoire';

export const type = (id: string): number => {
  const t = DATA.buildings.findIndex((d) => d.id === id);
  if (t < 0) throw new Error(`bâtiment inconnu : ${id}`);
  return t;
};
export const defDe = (id: string): BuildingDef => DATA.buildings[type(id)];
const NIV = 7;

/** Du plus transformé au plus brut : une demande ne remonte jamais la liste. */
const ORDRE: Res[] = [
  Res.Bijoux, Res.Celeste, Res.Damas, Res.Acier, Res.Armes, Res.Outils, Res.Vivres, Res.Etoffe, Res.Biere, Res.Pain, Res.ArmesBois, Res.Fer,
  Res.Briques, Res.Farine, Res.Planches, Res.Cuir, Res.Chevaux, Res.Charbon, Res.Bois, Res.Minerai, Res.Argent, Res.Gemmes, Res.Diamants, Res.Sel, Res.Poisson,
  Res.Laine, Res.Houblon, Res.Argile, Res.Vin, Res.Miel, Res.Pierre, Res.Ble,
];

interface Filiere { def: BuildingDef; mode: number; produit: Flow[]; consomme: Flow[] }
const FILIERES: Filiere[][] = Array.from({ length: RES_COUNT }, () => []);
for (const def of DATA.buildings) {
  for (const f of def.produces) FILIERES[f.res].push({ def, mode: 0, produit: def.produces, consomme: def.consumes });
  def.modes.forEach((m, k) => m.produces.forEach((f) => FILIERES[f.res].push({ def, mode: k + 1, produit: m.produces, consomme: m.consumes })));
}

export interface Unite { t: number; mode: number; n: number; prix: number }
export interface Plan { prix: number; unites: Unite[] }

export class Economie {
  /** Par type, mode et niveau : nombre et premier id. */
  private nb = new Int32Array(DATA.buildings.length * 2 * NIV);
  private premier = new Int32Array(DATA.buildings.length * 2 * NIV);
  readonly nbType = new Int32Array(DATA.buildings.length);
  /** Débits à garder libres (paliers de région, réserve). */
  readonly reserve = new Float64Array(RES_COUNT);
  libre = new Float64Array(RES_COUNT);
  produit = new Float64Array(RES_COUNT);
  private readonly mults = new Map<number, number>();
  private cleMults = '';
  /** Emplacement retenu par type, et accès à acheter quand le terrain manque. */
  private readonly places = new Map<number, { tile: number; version: number }>();
  private readonly acces = new Map<number, { tiles: number[]; prix: number; date: number }>();
  /** Types bâtis récemment, pour grouper les voisins. */
  private readonly ancres = new Map<number, number[]>();

  constructor(readonly sim: GameSim, readonly terr: Territoire, readonly hasard: () => number, readonly soigneux: boolean) {}

  /** À appeler avant chaque décision. */
  relever(): void {
    this.terr.synchroniser();
    const b = this.sim.state.buildings;
    this.nb.fill(0);
    this.premier.fill(-1);
    this.nbType.fill(0);
    for (let id = 0; id < b.count; id++) {
      const t = b.type[id];
      if (t === 255) continue;
      this.nbType[t]++;
      const k = (t * 2 + Math.min(1, b.mode[id])) * NIV + b.level[id];
      if (this.nb[k]++ === 0) this.premier[k] = id;
    }
    for (const l of this.sim.flows()) {
      this.libre[l.res] = l.free;
      this.produit[l.res] = l.produced;
    }
    const cle = `${this.sim.researchCount()}|${this.sim.state.rank}|${this.sim.discoveredRecipes().length}|${this.nbType[type('entrepot')]}`;
    if (cle !== this.cleMults) {
      this.cleMults = cle;
      this.mults.clear();
    }
  }

  nombre(id: string): number {
    return this.nbType[type(id)];
  }

  /** Multiplicateur de production d'un type : recherches, recettes de royaume, et un voisinage ordinaire. */
  mult(d: BuildingDef): number {
    let m = this.mults.get(d.type);
    if (m === undefined) {
      m = 1 + this.sim.effectSum('prodMult', '*') + this.sim.effectSum('prodMult', d.id);
      for (const t of d.tags) m += this.sim.effectSum('prodMult', t);
      m *= d.adjacency ? 1.2 : 1.05;
      this.mults.set(d.type, m);
    }
    return m;
  }

  /** Bâtiment le moins avancé de ce type qu'on peut encore améliorer. */
  aAmeliorer(t: number, mode = 0): number {
    const max = Math.min(NIV - 1, this.sim.maxLevel(t));
    for (let n = 1; n < max; n++) {
      const k = (t * 2 + mode) * NIV + n;
      if (this.nb[k] > 0) return this.premier[k];
    }
    return -1;
  }

  /** Où poser ce bâtiment : -1 si aucune place chez nous. */
  place(t: number): number {
    const c = this.places.get(t);
    if (c && c.tile >= 0 && this.ok(t, c.tile)) return c.tile;
    if (c && c.tile < 0 && c.version === this.terr.version) return -1;
    const tile = this.chercherPlace(t);
    this.places.set(t, { tile, version: this.terr.version });
    return tile;
  }
  private ok(t: number, i: number): boolean {
    const r = this.sim.canBuild(t, i);
    return r.ok || r.reason === 'or';
  }
  private chercherPlace(t: number): number {
    const d = DATA.buildings[t];
    const l = this.terr.candidates(d, this.soigneux ? 40 : 16);
    if (d.category === 'royal' && this.terr.recentes.length > 0) {
      // Vers la frontière, là où le rabais d'Autorité manque.
      const { authority } = this.sim.state;
      const f = this.terr.recentes.filter((i) => this.terr.libre(i) && this.ok(t, i));
      if (f.length > 0) return f.reduce((a, b) => (authority[b] < authority[a] ? b : a));
    }
    if (d.adjacency && !(d.deposit && !d.depositOptional)) {
      const R = d.adjacency.radius;
      const voisins: number[] = [];
      for (const [autre, ids] of this.ancres) if (DATA.buildings[autre].tags.some((x) => d.adjacency!.tags.includes(x))) voisins.push(...ids);
      for (let k = 0; k < (this.soigneux ? 8 : 3) && voisins.length > 0; k++) {
        const a = voisins[Math.floor(this.hasard() * voisins.length)];
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const i = a + dy * N + dx;
          if (dx * dx + dy * dy <= R * R && X(a) + dx >= 0 && X(a) + dx < N && Y(a) + dy >= 0 && Y(a) + dy < N && this.terr.possede(i) && this.terr.libre(i) && this.ok(t, i)) l.push(i);
        }
      }
    }
    let mieux = -1;
    let max = -Infinity;
    for (const i of l) {
      let m = this.sim.previewLocalMult(t, i);
      // Ne pas gâcher un gisement sous un bâtiment ordinaire.
      const g = this.sim.state.world.deposit[i];
      if (g && g !== d.deposit) m -= 0.5;
      m -= dist(i, this.terr.depart) * 0.0005;
      if (m > max) {
        max = m;
        mieux = i;
      }
    }
    return mieux;
  }
  noterPose(t: number, tile: number): void {
    this.places.delete(t);
    let l = this.ancres.get(t);
    if (!l) this.ancres.set(t, (l = []));
    l.push(tile);
    if (l.length > 12) l.splice(Math.floor(this.hasard() * 6), 1);
  }

  /** Cases à acheter pour atteindre un terrain qui convient ; null s'il n'est pas en vue. */
  acceder(t: number): { tiles: number[]; prix: number } | null {
    const c = this.acces.get(t);
    const date = this.sim.state.gameTime;
    if (c && date - c.date < 30) return c.tiles.length > 0 ? c : null;
    const d = DATA.buildings[t];
    let tiles: number[] = [];
    const { world } = this.sim.state;
    const essayer = (l: number[], ok: (i: number) => boolean): boolean => {
      const i = this.terr.plusProche(l, ok);
      if (i < 0) return false;
      const ch = this.terr.chemin(i, 80);
      if (!ch) return false;
      tiles = ch;
      return true;
    };
    const bon = (i: number): boolean => d.terrains.includes(world.terrain[i]) && world.siteAt[i] < 0;
    if (d.deposit) essayer(this.terr.gisementsVus[d.deposit], bon);
    if (tiles.length === 0 && !(d.deposit && !d.depositOptional)) {
      if (d.needsNavigable || d.needsWater) {
        if (d.needsNavigable) essayer(this.terr.merVue, bon);
        if (tiles.length === 0) for (const x of d.terrains) if (essayer(this.terr.vus[x], (i) => bon(i) && this.terr.touche(i, d.needsNavigable ? 'nav' : 'eau'))) break;
      } else {
        for (const x of [...d.terrains].sort((a, b) => this.terr.vus[b].length - this.terr.vus[a].length)) if (essayer(this.terr.vus[x], (i) => bon(i) && !this.terr.reservee(i))) break;
      }
      // Un bouquet de cases autour du but, pour ne pas revenir à chaque bâtiment.
      const but = tiles[tiles.length - 1];
      if (but !== undefined && !d.needsWater && !d.needsNavigable) {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const i = but + dy * N + dx;
          if (world.terrain[i] !== Terrain.Mer && !this.terr.possede(i) && !this.terr.garde(i) && d.terrains.includes(world.terrain[i]) && !tiles.includes(i)) tiles.push(i);
        }
      }
    }
    const prix = tiles.reduce((p, i) => p + this.sim.tilePrice(i), 0);
    const r = { tiles, prix, date };
    this.acces.set(t, r);
    return tiles.length > 0 ? r : null;
  }
  oublierAcces(): void {
    this.acces.clear();
  }

  /** Prix d'une unité de production de plus : bâtir (accès compris) ou améliorer. */
  prixUnite(d: BuildingDef, mode = 0): number {
    let p = Infinity;
    if (this.sim.isBuildingUnlocked(d.type) && !(d.limit > 0 && this.nbType[d.type] >= d.limit)) {
      if (this.place(d.type) >= 0) p = this.sim.buildCost(d.type);
      else {
        const a = this.acceder(d.type);
        if (a) p = this.sim.buildCost(d.type) + a.prix;
      }
    }
    const id = this.aAmeliorer(d.type, mode);
    return id >= 0 ? Math.min(p, this.sim.upgradeCost(id)) : p;
  }

  private conso(d: BuildingDef): number {
    let m = 1 + this.sim.effectSum('upkeepMult', '*') + this.sim.effectSum('upkeepMult', d.id);
    for (const t of d.tags) m += this.sim.effectSum('upkeepMult', t);
    return Math.max(0.1, m);
  }

  /** Débits consommés par une unité de ce bâtiment. */
  besoins(d: BuildingDef): Flow[] {
    const k = this.conso(d);
    return (d.levelDefs ? d.levelDefs[0].consumes : d.consumes).map((f) => ({ res: f.res, perMin: f.perMin * k }));
  }

  /** De quoi rendre ces débits libres, réserve comprise. null : une filière est encore fermée. */
  plan(besoins: Flow[]): Plan | null {
    const D = new Float64Array(RES_COUNT);
    const demandes = new Uint8Array(RES_COUNT);
    for (const f of besoins) {
      D[f.res] += f.perMin;
      demandes[f.res] = 1;
    }
    const unites: Unite[] = [];
    let prix = 0;
    for (const r of ORDRE) {
      if (!demandes[r]) continue;
      let manque = D[r] - (this.libre[r] - this.reserve[r]);
      if (manque <= 1e-6) continue;
      let mieux: { f: Filiere; par: number; p: number } | null = null;
      for (const f of FILIERES[r]) {
        const p = this.prixUnite(f.def, f.mode);
        if (!Number.isFinite(p)) continue;
        const par = f.produit.find((x) => x.res === r)!.perMin * this.mult(f.def);
        // Une filière qui consomme doit aussi payer ses entrées : léger malus.
        const cout = (p * (1 + 0.5 * f.consomme.length)) / par;
        if (!mieux || cout < (mieux.p * (1 + 0.5 * mieux.f.consomme.length)) / mieux.par) mieux = { f, par, p };
      }
      if (!mieux) return null;
      const n = Math.ceil(manque / mieux.par - 1e-9);
      unites.push({ t: mieux.f.def.type, mode: mieux.f.mode, n, prix: mieux.p });
      prix += mieux.p * n * (1 + Math.min(1, 0.02 * (n - 1)));
      const k = this.conso(mieux.f.def);
      for (const c of mieux.f.consomme) {
        D[c.res] += c.perMin * n * k;
        demandes[c.res] = 1;
      }
    }
    return { prix, unites };
  }

  /** Ajoute une unité : améliore, bâtit, ou achète l'accès au terrain. */
  agir(t: number, mode = 0): boolean {
    const d = DATA.buildings[t];
    const id = this.aAmeliorer(t, mode);
    const i = this.sim.isBuildingUnlocked(t) && !(d.limit > 0 && this.nbType[t] >= d.limit) ? this.place(t) : -2;
    const neuf = i >= 0 ? this.sim.buildCost(t) : i === -1 ? this.sim.buildCost(t) + (this.acceder(t)?.prix ?? Infinity) : Infinity;
    if (id >= 0 && this.sim.upgradeCost(id) <= neuf) return this.sim.upgrade(id).ok;
    return this.batir(t, mode);
  }
  batir(t: number, mode = 0): boolean {
    const i = this.place(t);
    if (i >= 0) {
      const r = this.sim.build(t, i);
      if (!r.ok) {
        this.dernierRefus = `${DATA.buildings[t].id} ${r.reason}`;
        this.places.delete(t);
        return false;
      }
      this.noterPose(t, i);
      if (mode > 0) this.sim.setBuildingMode(r.id, mode);
      return true;
    }
    const a = this.acceder(t);
    if (!a) return false;
    this.acces.delete(t);
    const q = this.sim.quoteTiles(a.tiles);
    this.manque = q.missingFlows;
    if (q.tiles.length === 0) this.dernierRefus = `accès ${DATA.buildings[t].id} ${JSON.stringify(q.rejected)}`;
    return q.tiles.length > 0 && this.sim.buyTiles(a.tiles, true).ok;
  }
  dernierRefus = '';
  /** Débits de région qui ont manqué au dernier achat de cases. */
  manque: Flow[] = [];
}
