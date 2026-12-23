/**
 * Le robot joueur. Il n'utilise que l'interface publique GameSim et ne regarde que ce qu'un
 * joueur voit : pas de triche, pas de lieu sous le brouillard, pas de recette cachée
 * lue dans les données (voir `essayerRecette`).
 *
 * À chaque décision il dresse la liste de ses projets (commerces et leurs chaînes,
 * recherches, cases, villages, routes, mer, entrepôts, rang, objectifs, armée), les
 * note en « gain par minute et par or » et choisit le meilleur, en tenant compte de
 * l'attente. Un but sans revenu (rang, armée, capitale) vaut d'autant plus qu'il
 * coûte peu de minutes de revenu : voir `strategique`.
 */
import { RES_COUNT, Res, SiteKind, SiteState, Terrain, TileFlag } from '../../src/contracts';
import type { BuildingDef, Effect, Flow, GameSim, ObjectiveDef, ShipId, Site } from '../../src/contracts';
import { DATA } from '../../src/data';
import { recomputeAll } from '../../src/sim';
import { Chronique } from './chronique';
import { Economie, defDe, type } from './economie';
import { Guerre } from './guerre';
import { N, Territoire, X, Y, caseDe, dist } from './territoire';

const B = DATA.balance;

export type Strategie = 'guerrier' | 'marchand' | 'mixte';
export interface Options {
  strategie: Strategie;
  /** Attention limitée et choix imparfaits ; sinon la borne « optimale ». */
  humain: boolean;
  /** Graine des hésitations du robot (pas celle de la carte). */
  graine: number;
  /** Heures de jeu au bout desquelles on abandonne. */
  maxHeures: number;
  /** Continuer après le couronnement jusqu'à posséder toute la terre, avec une Ère. */
  souverain?: boolean;
  journal?: boolean;
  /** Temps réel de calcul au plus, en secondes. */
  maxCalcul?: number;
}

export interface Projet {
  nom: string;
  genre: string;
  /** Prix du prochain geste, et de tout ce qu'il faut pour en tirer le gain. */
  prix: number;
  total: number;
  /** Intérêt : or/min gagné par or dépensé, ou équivalent. */
  note: number;
  agir: () => boolean;
}

/** Genres jugés à leur seul rendement : un clic qui rapporte trois sous n'en vaut pas la peine. */
const LUCRATIFS = new Set(['commerce', 'cases', 'route', 'entrepot']);

function tirage(graine: number): () => number {
  let s = (graine * 2654435761 + 1013904223) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Robot {
  readonly hasard: () => number;
  readonly terr: Territoire;
  readonly eco: Economie;
  readonly guerre: Guerre;
  readonly chronique: Chronique;
  /** Prix moyen d'une case au dernier lot, et prix de la prochaine. */
  prixCase = 12;
  /** Projets qui ont échoué : on n'y revient pas avant cette date. */
  private readonly echecs = new Map<string, number>();
  private noteEco = 0.1;
  private prochainePause = 480;
  arret = '';

  constructor(readonly sim: GameSim, readonly o: Options) {
    this.hasard = tirage(o.graine);
    this.terr = new Territoire(sim);
    this.eco = new Economie(sim, this.terr, this.hasard, !o.humain);
    this.guerre = new Guerre(this);
    this.chronique = new Chronique(this);
  }

  get t(): number {
    return this.sim.state.gameTime;
  }
  get or(): number {
    return this.sim.state.gold;
  }
  /** Revenu par minute (jamais nul, pour diviser). */
  get revenu(): number {
    return Math.max(1, this.sim.goldRate().total);
  }
  /**
   * Note d'un but sans revenu, rapportée à celle du meilleur commerce : elle l'égale
   * quand le but coûte 20 × `poids` minutes de revenu, et la dépasse de moitié au plus. Tant
   * qu'un commerce se rembourse en moins de 20 minutes, il passe devant.
   */
  strategique(cout: number, poids = 0.3): number {
    return this.noteEco * Math.min(1.5, 0.05 / this.noteEco, (20 * poids) / Math.max(0.05, cout / this.revenu));
  }
  avancer(dt: number): void {
    this.sim.advance(dt, dt);
  }

  // ── Boucle ──

  jouer(): void {
    const debut = Date.now();
    const s = this.sim.state;
    let jalon = 3600;
    while (this.t < this.o.maxHeures * 3600) {
      if (this.o.maxCalcul && Date.now() - debut > this.o.maxCalcul * 1000) {
        this.arret = 'temps de calcul épuisé';
        break;
      }
      if (s.crowned && !this.o.souverain) break;
      if (this.o.souverain && s.worldVictory && this.sim.summary().eras >= 1) break;
      this.chronique.relever();
      if (this.t >= jalon) {
        jalon += 7200;
        this.verifier();
      }
      if (this.o.humain) {
        const fait = this.decider();
        let dt = 3 + 3 * this.hasard();
        if (this.t > this.prochainePause) {
          // Il lève les yeux, boit une gorgée, regarde son royaume.
          dt += 15 + 30 * this.hasard();
          this.prochainePause = this.t + 420 + 360 * this.hasard();
        } else if (!fait) dt = Math.max(dt, Math.min(20, this.attente));
        this.avancer(dt);
      } else {
        let n = 0;
        const max = this.t < 3600 ? 12 : 40;
        while (n < max && this.decider()) n++;
        this.avancer(n === max ? 1 : Math.min(this.t < 3600 ? 5 : 15, Math.max(1, this.attente)));
      }
    }
    this.chronique.relever(true);
    this.verifier();
  }

  verifier(): void {
    const l = recomputeAll(this.sim);
    if (l.length > 0) throw new Error(`état incohérent à ${this.t.toFixed(0)} s : ${l.slice(0, 5).join(' ; ')}`);
  }

  /** Secondes avant de pouvoir payer le projet visé. */
  attente = 5;

  /** Une décision. Retourne vrai si quelque chose a été fait. */
  decider(): boolean {
    this.eco.relever();
    if (this.guerre.ordres()) return true;
    const l = this.projets();
    const I = this.revenu;
    const tau = 2 + 6 * Math.sqrt(this.t / 3600);
    const score = (p: Projet): number => p.note / (1 + (Math.max(0, p.prix - this.or) / I + 0.5 * Math.max(0, p.total - this.or - 3 * I) / I) / tau);
    const notes = l
      .filter((p) => p.note > 0 && Number.isFinite(p.prix) && Number.isFinite(p.total) && (this.echecs.get(p.nom) ?? -1) < this.t)
      .map((p) => ({ p, n: score(p) }))
      .sort((a, b) => b.n - a.n);
    this.attente = 10;
    if (notes.length === 0) {
      this.chronique.attendre('rien à faire', '');
      return false;
    }
    let k = 0;
    // L'humain se trompe parfois de priorité.
    if (this.o.humain && notes.length > 1 && this.hasard() < 0.12) k = 1;
    let choix = notes[k].p;
    if (choix.prix > this.or) {
      const vise = choix;
      // Il n'aime pas rester les bras croisés : passé 40 s sans rien acheter, un petit achat à côté.
      const oisif = this.t - this.chronique.dernierAchat > 40;
      const petit = notes.find((x) => oisif && x.p.prix > 0 && x.p.prix <= this.or && x.p.prix <= 0.15 * vise.prix) ?? notes.find((x) => x.p.prix <= this.or && x.p.prix <= 0.2 * vise.prix && x.p.note > 0.7 * vise.note);
      if (!petit) {
        this.attente = Math.max(0.5, ((vise.prix - this.or) / I) * 60);
        this.chronique.attendre(vise.genre, vise.nom);
        return false;
      }
      choix = petit.p;
    }
    const avant = this.or;
    this.gardes.delete(choix.genre === 'essai' ? 'entrepot' : choix.genre);
    if (choix.genre === 'objectif') this.gardes.clear();
    if (!choix.agir()) {
      this.echecs.set(choix.nom, this.t + 45);
      this.chronique.echec(choix.nom);
      if (this.o.journal) this.chronique.journal.push(`   échec ${choix.nom} ; ${this.eco.dernierRefus}`);
      this.eco.dernierRefus = '';
      return this.o.humain; // un clic pour rien
    }
    this.chronique.achat(choix, avant - this.or);
    return true;
  }

  // ── Projets ──

  /** Ce que vaut le temps d'un clic, en or. */
  private geste = 0;
  projets(): Projet[] {
    const l: Projet[] = [];
    const geste = (this.geste = this.o.humain ? this.revenu * 0.075 : 0);
    this.demandes = [];
    this.reserver();
    this.penuries(l);
    this.commerces(l);
    this.noteEco = Math.max(0.0005, l.reduce((m, p) => (p.genre === 'commerce' ? Math.max(m, p.note) : m), 0));
    this.recherches(l);
    this.lots(l);
    this.garder(l, 'village', 8, (x) => this.villages(x));
    this.routes(l);
    this.garder(l, 'mer', 25, (x) => this.mer(x));
    this.garder(l, 'entrepot', 12, (x) => this.entrepots(x));
    this.rang(l);
    this.objectifs(l);
    this.guerre.projets(l);
    for (const p of l) if (LUCRATIFS.has(p.genre)) p.note *= Math.max(1, p.total) / (Math.max(1, p.total) + geste);
    return l;
  }

  /** Calculs lourds : une liste de projets sert quelques secondes, sauf si l'on vient d'agir dessus. */
  private readonly gardes = new Map<string, { fin: number; l: Projet[] }>();
  private garder(l: Projet[], cle: string, duree: number, calcul: (l: Projet[]) => void): void {
    let g = this.gardes.get(cle);
    if (!g || g.fin < this.t) {
      g = { fin: this.t + duree * Math.min(3, 0.5 + this.t / 7200), l: [] };
      calcul(g.l);
      this.gardes.set(cle, g);
    }
    for (const p of g.l) l.push({ ...p });
  }

  /** Débits à garder libres pour les paliers de région déjà franchis ou tout proches. */
  private reserver(): void {
    const { reserve } = this.eco;
    reserve.fill(0);
    const d = this.rayon() + 6;
    for (const g of B.regionGates) if (g.minDist < d && this.sim.state.rank >= 1) for (const f of g.needs) {
      if (this.sim.state.rank >= DATA.resources[f.res].unlockRank) reserve[f.res] = Math.max(reserve[f.res], f.perMin * 1.03);
    }
    if (this.sim.state.rank >= 1) for (const r of [Res.Ble, Res.Bois, Res.Pierre]) reserve[r] = Math.max(reserve[r], 3);
  }
  /** Rayon du disque de même surface que le royaume, un peu élargi. */
  rayon(): number {
    return Math.sqrt(this.sim.state.ownedCount / 2.2) + 2;
  }

  /** Un projet qui rend d'abord des débits libres, puis agit. */
  avecChaine(nom: string, genre: string, besoins: Flow[], prixFinal: number, note: (total: number) => number, fin: () => boolean): Projet | null {
    const plan = besoins.length > 0 ? this.eco.plan(besoins) : { prix: 0, unites: [] };
    if (!plan || !Number.isFinite(prixFinal)) return null;
    const total = plan.prix + prixFinal;
    const u = plan.unites[plan.unites.length - 1];
    return u
      ? { nom: `${nom} : ${DATA.buildings[u.t].id}`, genre, prix: u.prix, total, note: note(total), agir: () => this.eco.agir(u.t, u.mode) }
      : { nom, genre, prix: prixFinal, total, note: note(total), agir: fin };
  }

  private penuries(l: Projet[]): void {
    const { libre, produit } = this.eco;
    for (let r = 0; r < RES_COUNT; r++) {
      if (libre[r] > -1e-6) continue;
      const p = this.avecChaine(`pénurie ${DATA.resources[r].key}`, 'chaine', [{ res: r, perMin: 0 }], 0, (total) => Math.max(this.noteEco, this.strategique(total, 0.6)) * (produit[r] > 0 ? 1 : 1.5), () => false);
      if (p) l.push(p);
    }
  }

  private gainCommerce(d: BuildingDef): number {
    const m = 1 + this.sim.effectSum('goldMult', 'marches') + this.sim.effectSum('goldMult', 'tout');
    return d.goldPerMin * m * 1.25;
  }
  private commerces(l: Projet[]): void {
    for (const d of DATA.buildings) {
      if (d.category !== 'commerce' || !this.sim.isBuildingUnlocked(d.type)) continue;
      const gain = this.gainCommerce(d);
      const p = this.avecChaine(d.id, 'commerce', this.eco.besoins(d), this.eco.prixUnite(d), (total) => gain / total, () => this.eco.agir(d.type));
      if (p) l.push(p);
    }
  }

  /** Or placé dans les bâtiments d'une famille (pour estimer un bonus de production). */
  private valeurFamille(cible: string): number {
    let v = 0;
    for (const d of DATA.buildings) {
      if (d.produces.length === 0 && d.category !== 'commerce') continue;
      if (cible !== '*' && d.id !== cible && !d.tags.includes(cible)) continue;
      v += this.eco.nbType[d.type] * d.cost * 2;
    }
    return v;
  }

  /** Équivalent en or/min d'un effet permanent. */
  valeurEffet(e: Effect, local = 1): number {
    const or = this.sim.goldRate();
    const I = this.revenu;
    const part = (source: number, cle: string): number => (source / Math.max(0.2, 1 + this.sim.effectSum('goldMult', cle) + this.sim.effectSum('goldMult', 'tout')));
    switch (e.kind) {
      case 'goldMult': {
        const s = { marches: part(or.marches, 'marches'), villages: part(or.villages, 'villages'), impots: part(or.impots, 'impots'), routes: part(or.routes, 'routes'), tout: I / (1 + this.sim.effectSum('goldMult', 'tout')) };
        return e.value * s[e.source] * local * 1.5;
      }
      case 'goldFlat':
        return e.value;
      case 'prodMult':
        return e.value * this.valeurFamille(e.target) * this.noteEco * 2 * local;
      case 'upkeepMult':
        return -e.value * this.valeurFamille(e.target) * this.noteEco * local;
      case 'costMult': {
        const parts = { cases: 0.2, batiments: 0.35, ameliorations: 0.2, recherches: 0.12, routes: 0.03, soumission: this.o.strategie === 'marchand' ? 0.25 : 0.05 };
        // Un rabais de v sur une dépense courante laisse v × dépense à replacer.
        return -e.value * parts[e.target] * I * 60 * this.noteEco;
      }
      case 'adjacencyMult':
        return e.value * 0.2 * or.marches;
      case 'villageGrowth':
        return e.value * 0.4 * or.villages;
      case 'shipGold':
        return e.value * or.maritime;
      case 'luxury':
        return e.value * (or.luxe + 0.1 * or.villages);
      case 'buildingMaxLevel':
        return 0.15 * I;
      case 'authorityPower':
        return e.value * 0.15 * I;
      case 'warehouseSlots':
        return 0.05 * I;
      default:
        return 0;
    }
  }

  private recherches(l: Projet[]): void {
    const I = this.revenu;
    for (const r of DATA.research) {
      const c = this.sim.canBuyResearch(r.id);
      if (!c.ok && c.reason !== 'or') continue;
      const prix = this.sim.researchCost(r.id);
      let gain = 0;
      let poids = 0.012; // confort : portée de vue, pinceau, bataille...
      for (const e of r.effects) {
        gain += this.valeurEffet(e);
        if (e.kind !== 'unlock') continue;
        if (e.what.startsWith('b:')) poids = Math.max(poids, 0.15);
        else if (e.what === 's:marchand' || e.what === 's:guerre') poids = Math.max(poids, 0.08);
        else if (e.what.startsWith('f:')) poids = Math.max(poids, 0.06);
      }
      poids = Math.max(poids, this.guerre.poidsRecherche(r.id));
      l.push({ nom: r.id, genre: 'recherche', prix, total: prix, note: gain / (prix + this.geste) + this.strategique(prix, poids) * Math.min(1, I / 20), agir: () => this.sim.buyResearch(r.id).ok });
    }
  }

  // ── S'étendre ──

  private besoinCases = 0;
  /** Lot de cases les moins chères au contact du royaume. */
  private lots(l: Projet[]): void {
    const s = this.sim.state;
    const I = this.revenu;
    const budget = Math.max(12, Math.min(I * 1.5, Math.max(30, this.or * 0.6)));
    const n = Math.max(1, budget / this.prixCase);
    if (s.ownedCount >= s.conquerableCount) return;
    const m = 1 + this.sim.effectSum('goldMult', 'impots') + this.sim.effectSum('goldMult', 'tout');
    const rang = this.sim.nextRank();
    let note = (0.17 * m) / this.prixCase;
    this.besoinCases = rang ? Math.max(0, rang.def.needTiles - rang.tiles) : 0;
    // De la place pour bâtir : le royaume garde des cases vides devant lui.
    const bati = this.sim.summary().buildings;
    if (s.ownedCount < 30 + bati * 4) note += this.noteEco * 0.7;
    if (this.o.souverain && s.crowned) note = 1;
    l.push({ nom: 'lot de cases', genre: 'cases', prix: budget, total: budget, note, agir: () => this.acheterLot(budget) });
    void n;
  }
  /** Zone de recherche du prochain lot, élargie quand elle ne donne plus rien. */
  private elan = 0;
  acheterLot(budget: number): boolean {
    const s = this.sim.state;
    if (s.ownedCount >= s.tileCap) {
      this.demandes.push('population');
      this.chronique.limite('population');
      return this.faireMonterPopulation();
    }
    const R = Math.ceil(this.rayon() + 5 + this.elan);
    const { startX, startY } = s.world;
    const f = s.tileFlags;
    const l: number[] = [];
    for (let y = Math.max(0, startY - R); y <= Math.min(N - 1, startY + R); y++) for (let x = Math.max(0, startX - R); x <= Math.min(N - 1, startX + R); x++) {
      const i = y * N + x;
      if ((x - startX) ** 2 + (y - startY) ** 2 <= R * R && (f[i] & 3) === TileFlag.Revealed && s.world.terrain[i] !== Terrain.Mer) l.push(i);
    }
    const q = this.sim.quoteTiles(l, true);
    if (q.missingFlows.length > 0 && (q.tiles.length === 0 || q.rejected.debit! > 0.5 * l.length)) this.palier(q.missingFlows);
    let total = 0;
    let n = 0;
    while (n < q.tiles.length) {
      const p = this.sim.tilePrice(q.tiles[n]);
      if (n > 0 && total + p > budget) break;
      total += p;
      n++;
    }
    if (n === 0) {
      if (this.elan < 400) this.elan += 8;
      return false;
    }
    if (q.tiles.length < 60 && this.elan < 400) this.elan += 2;
    else if (this.elan > 0 && q.tiles.length > 4000) this.elan -= 1;
    const r = this.sim.buyTiles(q.tiles.slice(0, n));
    if (r.ok) this.prixCase = 0.6 * this.prixCase + 0.4 * Math.max(1, total / n);
    return r.ok;
  }

  /** Débits exigés plus loin : à produire. */
  private paliers: { besoins: Flow[]; date: number } | null = null;
  palier(manque: Flow[]): void {
    if (manque.length === 0) return;
    this.chronique.limite('débit');
    this.paliers = { besoins: manque.map((f) => ({ res: f.res, perMin: f.perMin * 1.02 + this.eco.reserve[f.res] })), date: this.t };
  }

  /** Débits de région qu'il manque pour acheter jusque-là. */
  besoinsRegion(tiles: number[]): Flow[] {
    let d = 0;
    for (const i of tiles) d = Math.max(d, dist(i, this.terr.depart));
    const l: Flow[] = [];
    for (const g of B.regionGates) if (g.minDist < d) for (const f of g.needs) if (this.eco.libre[f.res] < f.perMin) l.push({ res: f.res, perMin: Math.max(0, f.perMin * 1.03 - this.eco.reserve[f.res]) });
    return l;
  }
  /** Acheter ce chemin, après avoir ouvert le palier de région s'il le faut. */
  aller(l: Projet[], nom: string, genre: string, c: { tiles: number[]; prix: number }, suite: number, note: (total: number) => number, fin?: () => boolean): void {
    const p = this.avecChaine(nom, genre, this.besoinsRegion(c.tiles), c.prix, (t) => note(t + suite), fin ?? (() => this.acheterChemin(c.tiles)));
    if (!p) return;
    p.total += suite;
    l.push(p);
  }

  /** Achète un chemin ; signale le palier de région qui bloque. */
  acheterChemin(tiles: number[]): boolean {
    const q = this.sim.quoteTiles(tiles);
    if (q.tiles.length < tiles.length) {
      if (q.missingFlows.length > 0) this.palier(q.missingFlows);
      if (q.rejected.population) return this.faireMonterPopulation();
      if (q.tiles.length === 0) {
        if (this.o.journal) this.chronique.journal.push(`   refus chemin ${tiles.length} : ${JSON.stringify(q.rejected)} ${JSON.stringify(q.missingFlows)}`);
        return false;
      }
    }
    return this.sim.buyTiles(q.tiles, true).ok;
  }
  prixChemin(tiles: number[]): number {
    return tiles.reduce((p, i) => p + this.sim.tilePrice(i), 0);
  }

  // ── Villages et routes ──

  /** Chemins calculés vers des lieux découverts. */
  private readonly chemins = new Map<number, { tiles: number[] | null; prix: number; date: number }>();
  cheminVers(cible: number, max = 45): { tiles: number[]; prix: number } | null {
    let c = this.chemins.get(cible);
    if (!c || this.t - c.date > 90 || (c.tiles && c.tiles.some((i) => this.terr.possede(i)))) {
      const tiles = this.terr.chemin(cible, max);
      c = { tiles, prix: tiles ? this.prixChemin(tiles) : Infinity, date: this.t };
      this.chemins.set(cible, c);
      if (this.chemins.size > 600) this.chemins.clear();
    }
    return c.tiles && c.tiles.length > 0 ? { tiles: c.tiles, prix: c.prix } : null;
  }
  oublierChemins(): void {
    this.chemins.clear();
  }

  private readonly aLieux: Site[] = [];
  private lieuxDate = -99;
  /** Lieux non gardés découverts (villages, légendes, trésors, cratères). */
  private lieuxLibres(): Site[] {
    if (this.t - this.lieuxDate > 20) {
      this.lieuxDate = this.t;
      this.aLieux.length = 0;
      for (const s of this.sim.state.world.sites) if (s.guardRadius === 0 && this.terr.aPrendre(s) && !this.terr.garde(caseDe(s))) this.aLieux.push(s);
      this.aLieux.sort((a, b) => dist(caseDe(a), this.terr.depart) - dist(caseDe(b), this.terr.depart));
    }
    return this.aLieux.filter((s) => this.terr.aPrendre(s));
  }
  private villages(l: Projet[]): void {
    const m = 1 + this.sim.effectSum('goldMult', 'villages') + this.sim.effectSum('goldMult', 'tout');
    const nbV = this.sim.state.world.config.villages;
    const f = Math.min(2.5, Math.max(0.7, Math.sqrt(400 / nbV)));
    let vus = 0;
    for (const s of this.lieuxLibres()) {
      if (s.kind === SiteKind.Village && this.sim.state.rank < 1) continue;
      if (s.island) continue; // voir mer()
      if (++vus > 10) break;
      const c = this.cheminVers(caseDe(s));
      if (!c) continue;
      // Un village grandit : il vaut mieux que son revenu de hameau.
      const note = (total: number): number => (s.kind === SiteKind.Village ? (B.villageGold[1] * m * f) / (total + this.geste)
        : s.kind === SiteKind.Tresor ? this.strategique(Math.max(0, total - B.treasureGold * s.tier), 1)
          : this.strategique(total, 0.1));
      this.aller(l, `${['village', '', '', '', 'légende', 'trésor', 'cratère'][s.kind]} ${s.id}`, 'village', c, s.kind === SiteKind.Village ? c.tiles.length * 12 : 0, note);
    }
  }

  private liens: { date: number; l: Projet[]; besoin: boolean } = { date: -999, l: [], besoin: false };
  private routes(l: Projet[]): void {
    if (this.sim.state.rank < 1) return;
    const delai = this.t < 3600 ? 45 : Math.min(600, 60 + this.t / 60);
    if (this.t - this.liens.date > delai) {
      this.liens = { date: this.t, l: [], besoin: false };
      const { buildings, sites } = this.sim.unlinked();
      const utile = buildings.filter((id) => DATA.buildings[this.sim.state.buildings.type[id]].category !== 'royal').length;
      const I = this.sim.goldRate();
      const parBat = (0.12 * (I.marches + 0.5 * I.total * 0.2)) / Math.max(1, this.sim.summary().buildings);
      const m = 1 + this.sim.effectSum('goldMult', 'villages') + this.sim.effectSum('goldMult', 'tout');
      if (utile >= 3 || sites.length > 0) {
        // « Relier tout » : on garde les propositions qui valent leur prix, en un geste.
        const { links } = this.sim.proposeLinks(1, this.t < 3600 ? 25 : 60);
        const tiles: number[] = [];
        let prix = 0;
        let gain = 0;
        for (const x of links) {
          const g = x.buildings * parBat + x.sites * B.villageGold[1] * m;
          if (x.cost > 0 && g / x.cost < this.noteEco * 0.5 && x.sites === 0) continue;
          if (prix > 0 && prix + x.cost > Math.max(this.or, I.total * 2)) continue;
          tiles.push(...x.tiles);
          prix += x.cost;
          gain += g;
        }
        if (tiles.length > 0) this.liens.l.push({ nom: 'relier', genre: 'route', prix, total: prix, note: gain / Math.max(1, prix) + this.strategique(prix, 0.05), agir: () => {
          this.liens.date = -999;
          return this.sim.buildRoad(tiles, 1).ok;
        } });
      }
      const max = this.sim.maxRoadLevel();
      if (max > 1) {
        const f = this.sim.state.tileFlags;
        const r = this.sim.state.roadLevel;
        const { buildingAt } = this.sim.state;
        const cases: number[] = [];
        let desservis = 0;
        for (let i = 0; i < f.length && cases.length < 150; i++) {
          if (!(f[i] & TileFlag.RoadLinked) || r[i] >= max) continue;
          let v = 0;
          for (const j of [i - 1, i + 1, i - N, i + N]) if (buildingAt[j] >= 0) v++;
          if (v === 0) continue;
          cases.push(i);
          desservis += v;
        }
        if (cases.length > 0) {
          const q = this.sim.quoteRoad(cases, max);
          const gain = desservis * parBat * 0.9;
          this.liens.l.push({ nom: `routes niveau ${max}`, genre: 'route', prix: q.totalCost, total: q.totalCost, note: gain / q.totalCost + this.strategique(q.totalCost, 0.01), agir: () => {
            this.liens.date = -999;
            return this.sim.buildRoad(cases, max).ok;
          } });
        }
      }
    }
    l.push(...this.liens.l);
  }

  // ── Mer ──

  /** Meilleures destinations par port : la plus rentable, et la plus proche de chaque terre étrangère. */
  private readonly rives = new Map<string, { commerce: number; iles: Map<number, number> }>();
  private rivesDe(port: number, bateau: ShipId): { commerce: number; iles: Map<number, number> } {
    const { world, tileFlags, buildings } = this.sim.state;
    const portee = DATA.ships[bateau].range * (1 + this.sim.effectSum('shipRange'));
    const cle = `${port}|${bateau}|${portee.toFixed(0)}|${this.sim.seaRoutes().filter((r) => r.fromPort === port).length}`;
    let r = this.rives.get(cle);
    if (r) return r;
    r = { commerce: -1, iles: new Map() };
    const vu = new Uint8Array(N * N);
    const de = buildings.tile[port];
    let file: number[] = [];
    const deja = new Set(this.sim.seaRoutes().map((x) => x.toTile));
    const entrer = (l: number[], i: number): void => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = X(i) + dx;
        const y = Y(i) + dy;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const j = y * N + x;
        if (vu[j]) continue;
        if (world.waterBody[j] > 0) {
          vu[j] = 1;
          l.push(j);
        } else if (tileFlags[j] & TileFlag.Revealed && world.landmass[j] > 0 && world.terrain[j] !== Terrain.Riviere && !this.terr.garde(j) && j !== de && !deja.has(j) && buildings.count > 0 && this.sim.state.buildingAt[j] < 0) {
          vu[j] = 1;
          r!.commerce = j;
          const m = world.landmass[j];
          if (m !== this.terr.masse && !r!.iles.has(m)) r!.iles.set(m, j);
        }
      }
    };
    entrer(file, de);
    for (let d = 1; d < Math.floor(portee) && file.length > 0; d++) {
      const suite: number[] = [];
      for (const i of file) entrer(suite, i);
      file = suite;
    }
    this.rives.set(cle, r);
    if (this.rives.size > 200) this.rives.clear();
    return r;
  }
  ports(): number[] {
    const b = this.sim.state.buildings;
    const t = type('port');
    const l: number[] = [];
    for (let id = 0; id < b.count; id++) if (b.type[id] === t) l.push(id);
    return l;
  }
  /** Îles où l'on possède une case. */
  private colonisees(): Set<number> {
    const { world } = this.sim.state;
    const s = new Set<number>();
    for (const r of this.sim.seaRoutes()) if (world.landmass[r.toTile] !== this.terr.masse && this.terr.possede(r.toTile)) s.add(world.landmass[r.toTile]);
    return s;
  }
  private mer(l: Projet[]): void {
    const s = this.sim;
    const port = defDe('port');
    if (!s.isBuildingUnlocked(port.type)) return;
    const ports = this.ports();
    const relieMer = ports.some((id) => s.state.world.landmass[s.state.buildings.tile[id]] === this.terr.masse && this.terr.touche(s.state.buildings.tile[id], 'mer'));
    const flotte = s.unlockedShips();
    const orMer = 1 + s.effectSum('shipGold');
    const merConnue = this.terr.merVue.length + this.terr.bordMer.length > 0;
    if (!relieMer && merConnue && (ports.length > 0 || s.state.rank >= 2)) {
      // Le premier port de mer, au plus près : c'est lui qui ouvre les îles.
      const c = this.portMer(ports, true);
      if (c) this.batirPort(l, 'port de mer', c, 0.35);
    } else if (ports.length === 0 || (ports.length < 1 + 2 * s.state.rank && ports.every((id) => s.portFreeRoutes(id) === 0))) {
      const p = this.avecChaine('port', 'mer', this.eco.besoins(port), this.eco.prixUnite(port), (total) => this.strategique(total, ports.length === 0 ? 0.25 : relieMer ? 0.03 : 0.3) + port.goldPerMin / total, () => this.eco.batir(port.type));
      if (p) l.push(p);
    } else if (!relieMer && s.state.rank >= 3) this.guerre.explorer(l, 0.15);
    else if (relieMer && this.guerre.ileCherchee()) {
      // Une capitale manque et la terre ferme est connue : un port sur une autre côte.
      const c = this.portMer(ports, false);
      if (c) this.batirPort(l, 'port lointain', c, 0.5);
    }
    if (s.state.rank >= 2) for (const id of ['chantier', 'phare']) {
      const d = defDe(id);
      if (!s.isBuildingUnlocked(d.type) || this.eco.nombre(id) > 0 || !relieMer) continue;
      const p = this.avecChaine(id, 'mer', this.eco.besoins(d), this.eco.prixUnite(d), (total) => this.strategique(total, id === 'chantier' ? 0.2 : 0.05), () => this.eco.batir(d.type));
      if (p) l.push(p);
    }
    const colonies = this.colonisees();
    const desservies = new Set(s.seaRoutes().map((r) => s.state.world.landmass[r.toTile]));
    for (const id of ports) {
      const ici = s.state.world.landmass[s.state.buildings.tile[id]] === this.terr.masse;
      if (s.portFreeRoutes(id) === 0) {
        const pr = s.upgradeCost(id);
        if (Number.isFinite(pr) && s.state.buildings.level[id] < s.maxLevel(port.type) && ici) l.push({ nom: `port ${id} +1`, genre: 'mer', prix: pr, total: pr, note: this.strategique(pr, 0.04), agir: () => s.upgrade(id).ok });
        continue;
      }
      if (!ici) continue;
      const bateau: ShipId = flotte.includes('marchand') ? 'marchand' : 'barque';
      const r = this.rivesDe(id, bateau);
      if (r.commerce >= 0) {
        const q = s.quoteSeaRoute(id, r.commerce, bateau);
        if (q.ok) l.push({ nom: `route de commerce ${id}`, genre: 'mer', prix: q.cost, total: q.cost, note: (q.goldPerMin * (1 + s.effectSum('goldMult', 'tout'))) / q.cost + (s.seaRoutes().length === 0 ? this.strategique(q.cost, 0.2) : 0), agir: () => this.ouvrir(id, r.commerce, bateau) });
      }
      for (const [masse, tile] of r.iles) {
        if (desservies.has(masse) || (this.guerre.ileSansInteret(masse) && colonies.size > 0 && !this.o.souverain)) continue;
        const q = s.quoteSeaRoute(id, tile, bateau);
        if (!q.ok) continue;
        const prix = q.cost + s.tilePrice(tile);
        l.push({ nom: `route vers l’île ${masse}`, genre: 'mer', prix, total: prix, note: this.strategique(prix, colonies.size === 0 ? 0.25 : this.o.souverain && s.state.crowned ? 3 : 0.08), agir: () => this.ouvrir(id, tile, bateau) });
      }
    }
    // Améliorer les bateaux de commerce, et poser le pied sur les têtes de pont.
    for (const r of s.seaRoutes()) {
      if (!this.terr.possede(r.toTile) && !this.terr.garde(r.toTile)) {
        const prix = s.tilePrice(r.toTile);
        const ile = s.state.world.landmass[r.toTile] !== this.terr.masse;
        if (ile) this.aller(l, `débarquer ${r.toTile}`, 'mer', { tiles: [r.toTile], prix }, 0, (t) => this.strategique(t, 0.5));
      }
      const pr = s.upgradeSeaRouteCost(r.id);
      if (Number.isFinite(pr) && r.level < s.maxShipLevel()) {
        const gain = r.goldPerMin * (DATA.ships[r.ship].levelMult - 1) * (1 + s.effectSum('goldMult', 'tout'));
        l.push({ nom: `bateau ${r.id} +1`, genre: 'mer', prix: pr, total: pr, note: gain / pr + (r.ship === 'guerre' ? this.guerre.poidsNavire(pr) : 0), agir: () => s.upgradeSeaRoute(r.id).ok });
      }
      if (r.ship === 'barque' && flotte.includes('marchand')) {
        const a = DATA.ships.barque;
        const m = DATA.ships.marchand;
        const prixB = m.cost - a.cost + (m.costPerTile - a.costPerTile) * r.path.length;
        const gain = ((m.goldPer10Tiles - a.goldPer10Tiles) * r.path.length * orMer) / 10;
        l.push({ nom: `marchand ${r.id}`, genre: 'mer', prix: prixB, total: prixB, note: gain / prixB, agir: () => s.setSeaRouteShip(r.id, 'marchand').ok });
      }
    }
    // Sur les îles colonisées : trésors, villages, cratères, et un peu de terre.
    let vus = 0;
    for (const x of this.lieuxLibres()) {
      if (!x.island || !colonies.has(s.state.world.landmass[caseDe(x)])) continue;
      if (++vus > 6) break;
      const c = this.cheminVers(caseDe(x), 80);
      if (!c) continue;
      this.aller(l, `lieu d’île ${x.id}`, 'village', c, 0, (t) => (x.kind === SiteKind.Tresor ? this.strategique(Math.max(0, t - B.treasureGold * x.tier), 1) : this.strategique(t, 0.08)));
    }
  }
  private batirPort(l: Projet[], nom: string, c: { tile: number; tiles: number[]; prix: number }, poids: number): void {
    const { type: t } = defDe('port');
    if (c.tiles.length > 0) this.aller(l, nom, 'mer', c, this.sim.buildCost(t), (x) => this.strategique(x, poids));
    else {
      const p = this.avecChaine(nom, 'mer', this.eco.besoins(defDe('port')), this.sim.buildCost(t), (x) => this.strategique(x, poids), () => this.sim.build(t, c.tile).ok);
      if (p) l.push(p);
    }
  }
  /** Une côte de mer, à nous ou en vue : la plus proche du château, ou la plus éloignée de nos ports. */
  private portMer(ports: number[], proche: boolean): { tile: number; tiles: number[]; prix: number } | null {
    const { buildings, world } = this.sim.state;
    const deja = ports.map((id) => buildings.tile[id]);
    const permis = defDe('port').terrains;
    const l = [...this.terr.bordMer, ...this.terr.merVue].filter((i) => this.terr.libre(i, false) && !this.terr.garde(i) && permis.includes(world.terrain[i]));
    let mieux = -1;
    let max = proche ? -Infinity : 55;
    for (let k = 0; k < l.length; k += proche ? 1 : Math.ceil(l.length / 600)) {
      const d = proche ? -dist(l[k], this.terr.depart) - (this.terr.possede(l[k]) ? 0 : 5) : Math.min(...deja.map((x) => dist(x, l[k])));
      if (d > max) {
        max = d;
        mieux = l[k];
      }
    }
    if (mieux < 0) return null;
    if (this.terr.possede(mieux)) return { tile: mieux, tiles: [], prix: 0 };
    const c = this.terr.chemin(mieux, 90);
    return c ? { tile: mieux, tiles: c, prix: this.prixChemin(c) } : null;
  }
  private ouvrir(port: number, tile: number, bateau: ShipId): boolean {
    const r = this.sim.openSeaRoute(port, tile, bateau);
    if (r.ok) this.rives.clear();
    this.oublierChemins();
    return r.ok;
  }

  // ── Entrepôts ──

  private entrepotVide = -1;
  private prochainEssai = 0;
  private readonly essais = new Map<string, number>();
  /** Recettes que le joueur sait composer : celles du livre et ses découvertes. */
  private recettesSues(): Set<string> {
    const s = new Set(this.sim.discoveredRecipes());
    for (const r of DATA.recipes) if (r.known) s.add(r.id);
    return s;
  }
  private entrepots(l: Projet[]): void {
    const s = this.sim;
    const d = defDe('entrepot');
    if (!s.isBuildingUnlocked(d.type)) return;
    const { rank, buildings: b } = s.state;
    const cases = s.warehouseSlots();
    const sues = this.recettesSues();
    const actives = new Set(s.activeRecipes().map((a) => a.recipeId));
    // Un entrepôt bâti mais vide : il attend son mélange.
    this.entrepotVide = -1;
    for (let id = 0; id < b.count; id++) if (b.type[id] === d.type && b.slots[id * 4] === 255) this.entrepotVide = id;
    const neuf = this.entrepotVide >= 0 ? 0 : s.buildCost(d.type) + (this.eco.place(d.type) < 0 ? Infinity : 0);
    let mieux: Projet | null = null;
    for (const r of DATA.recipes) {
      if (!sues.has(r.id) || r.resources.length > cases || r.resources.some((x) => DATA.resources[x].unlockRank > rank)) continue;
      if (actives.has(r.id)) continue;
      const local = r.scope === 'royaume' ? 1 : Math.min(1, 40 / Math.max(40, s.summary().buildings * 0.6));
      let gain = r.effects.reduce((v, e) => v + this.valeurEffet(e, local), 0);
      gain += this.guerre.valeurRecette(r.effects);
      if (!s.discoveredRecipes().includes(r.id)) gain += this.revenu * 0.004; // la curiosité
      if (gain <= 0) continue;
      const besoins = [...(this.entrepotVide >= 0 ? [] : this.eco.besoins(d)), ...r.resources.map((res) => ({ res, perMin: B.warehouseFlowPerSlot }))];
      const p = this.avecChaine(`recette ${r.id}`, 'entrepot', besoins, neuf, (total) => gain / Math.max(1, total) + (this.eco.nombre('entrepot') === 0 ? this.strategique(total, 0.1) : 0), () => this.remplir(r));
      if (p && (!mieux || p.note > mieux.note)) mieux = p;
    }
    if (mieux) l.push(mieux);
    // Un entrepôt de plus haut niveau renforce sa recette de 25 % : utile pour les meilleures.
    this.essayerRecette(l, sues, cases, rank);
  }
  private remplir(r: (typeof DATA.recipes)[number]): boolean {
    const s = this.sim;
    let id = this.entrepotVide;
    if (id < 0) {
      const t = type('entrepot');
      let tile = this.eco.place(t);
      if (r.scope === 'rayon') {
        // Au milieu de ceux que la recette sert.
        const cible = r.effects.find((e) => e.kind === 'prodMult' || e.kind === 'upkeepMult');
        const { buildings: b, world } = s.state;
        const l: number[] = [];
        if (cible) for (let k = 0; k < b.count; k++) {
          const x = DATA.buildings[b.type[k]];
          if (x && (x.id === (cible as { target: string }).target || x.tags.includes((cible as { target: string }).target))) l.push(b.tile[k]);
        }
        else for (const v of world.sites) if (v.kind === SiteKind.Village && s.state.siteState[v.id] === SiteState.Relie) l.push(caseDe(v));
        const but = l.length > 0 ? l[Math.floor(this.hasard() * l.length)] : -1;
        if (but >= 0) {
          let min = Infinity;
          for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
            const i = but + dy * N + dx;
            if (dx * dx + dy * dy < min && this.terr.possede(i) && this.terr.libre(i) && s.canBuild(t, i).ok) {
              min = dx * dx + dy * dy;
              tile = i;
            }
          }
        }
      }
      if (tile < 0) return false;
      const x = s.build(t, tile);
      if (!x.ok) return false;
      this.eco.noterPose(t, tile);
      id = x.id;
    }
    return s.setWarehouse(id, r.resources).ok;
  }
  /**
   * Essais. Le livre donne pour chaque recette cachée le nombre de ressources, l'une d'elles et
   * une phrase. Le robot essaie des mélanges qui collent à l'indice ; la phrase en écarte
   * les deux tiers (neuf sur dix pour trois ressources). On tire donc d'avance le nombre d'essais qu'il faudra, sans tricher
   * sur le résultat : chaque essai manqué lui coûte un geste et un mélange stérile.
   */
  private essayerRecette(l: Projet[], sues: Set<string>, cases: number, rank: number): void {
    const s = this.sim;
    if (this.t < this.prochainEssai || rank < 1 || this.eco.nombre('entrepot') < 2) return;
    const { produit } = this.eco;
    const dispo = [...produit.keys()].filter((r) => produit[r] >= B.warehouseFlowPerSlot);
    const r = DATA.recipes.find((x) => !sues.has(x.id) && x.resources.length <= cases && x.resources.every((y) => dispo.includes(y)));
    if (!r) return;
    const t = type('entrepot');
    const b = s.state.buildings;
    let labo = this.entrepotVide;
    for (let id = 0; id < b.count && labo < 0; id++) if (b.type[id] === t && !s.activeRecipes().find((a) => a.buildingId === id)?.recipeId) labo = id;
    if (labo < 0) {
      const p = this.avecChaine('entrepôt d’essai', 'entrepot', this.eco.besoins(defDe('entrepot')), s.buildCost(t), (total) => this.strategique(total, 0.05), () => this.eco.batir(t));
      if (p) l.push(p);
      return;
    }
    if (!this.essais.has(r.id)) {
      const n = r.resources.length === 2 ? dispo.length - 1 : ((dispo.length - 1) * (dispo.length - 2)) / 2;
      this.essais.set(r.id, 1 + Math.floor((this.hasard() * n) / (r.resources.length === 2 ? 3 : 10)));
    }
    l.push({ nom: `essai ${r.id}`, genre: 'essai', prix: 0, total: 0, note: this.noteEco, agir: () => {
      const reste = this.essais.get(r.id)! - 1;
      this.essais.set(r.id, reste);
      this.prochainEssai = this.t + 40 + 60 * this.hasard();
      if (reste > 0) {
        const m = [r.resources[0], dispo[Math.floor(this.hasard() * dispo.length)]];
        if (m[0] === m[1]) return true;
        const x = s.setWarehouse(labo, m);
        return x.ok;
      }
      this.prochainEssai = this.t + 120 + 120 * this.hasard();
      return s.setWarehouse(labo, r.resources).ok;
    } });
  }

  // ── Rang ──

  /** Points d'Autorité au meilleur prix. */
  autorite(l: Projet[], genre: string, note: (total: number) => number): void {
    const s = this.sim;
    let mieux: { p: Projet; parPoint: number } | null = null;
    const proposer = (p: Projet | null, points: number): void => {
      if (!p || points <= 0) return;
      const parPoint = (p.total + (this.o.humain ? this.revenu * 0.075 : 0)) / points;
      if (!mieux || parPoint < mieux.parPoint) mieux = { p, parPoint };
    };
    for (const id of ['tour', 'eglise', 'manoir', 'cathedrale']) {
      const d = defDe(id);
      if (s.isBuildingUnlocked(d.type)) proposer(this.avecChaine(id, genre, this.eco.besoins(d), this.eco.prixUnite(d), note, () => this.eco.agir(d.type)), d.authorityScore);
    }
    const chateau = s.state.buildingAt[this.terr.depart];
    const n = s.state.buildings.level[chateau];
    if (n < B.castleLevels.length) proposer({ nom: 'château +1', genre, prix: s.upgradeCost(chateau), total: s.upgradeCost(chateau), note: note(s.upgradeCost(chateau)), agir: () => s.upgrade(chateau).ok }, B.castleLevels[n].authority - B.castleLevels[n - 1].authority);
    const e = this.enceinte();
    const niv = e ? e.level + 1 : 1;
    if ((!e || e.closed) && niv <= s.maxWallLevel()) {
      const q = s.quoteWall(this.terr.anneauListe, niv);
      if (q.tiles.length > 0) proposer(this.avecChaine(`rempart niveau ${niv}`, genre, q.missingFlows.length ? this.besoinsMur(niv) : [], q.totalCost, note, () => s.buildWall(this.terr.anneauListe, niv).ok), B.wallAuthority.chateau[niv - 1] - (niv > 1 ? B.wallAuthority.chateau[niv - 2] : 0));
    }
    if (!mieux) return;
    l.push((mieux as { p: Projet }).p);
    this.parPoint = (mieux as { parPoint: number }).parPoint;
  }
  private parPoint = 12;
  enceinte(): ReturnType<GameSim['enceintes']>[number] | undefined {
    const id = this.sim.enceinteAt(this.terr.anneauListe[0]);
    return this.sim.enceintes().find((e) => e.id === id);
  }
  private besoinsMur(niv: number): Flow[] {
    const n = this.terr.anneauListe.length + 4;
    return defDe('rempart').levelDefs![niv - 1].consumes.map((f) => ({ res: f.res, perMin: f.perMin * n }));
  }

  /** Un habitant de plus au meilleur prix, sans créer de pénurie. */
  population(genre: string, note: (total: number) => number): Projet | null {
    const s = this.sim;
    let mieux: Projet | null = null;
    let min = Infinity;
    for (const d of DATA.buildings) {
      if (d.population === 0 || d.limit > 0 || d.military || d.naval || d.category === 'commerce' || d.category === 'entrepot' || !s.isBuildingUnlocked(d.type)) continue;
      const prix = this.eco.prixUnite(d);
      if (!Number.isFinite(prix)) continue;
      // Un geste a aussi un coût : les gros logis d'abord quand l'or abonde.
      const parHabitant = (prix + (this.o.humain ? this.revenu * 0.075 : 0)) / d.population;
      if (parHabitant >= min) continue;
      const p = this.avecChaine(`${d.id} (Population)`, genre, this.eco.besoins(d), prix, note, () => this.eco.agir(d.type));
      if (!p) continue;
      min = parHabitant;
      mieux = p;
    }
    return mieux;
  }
  private demandes: string[] = [];
  /** Un plafond est atteint : bâtir ou améliorer tout de suite. */
  faireMonterPopulation(): boolean {
    this.chronique.limite('population');
    const p = this.population('population', () => 1);
    return !!p && p.prix <= this.or && p.agir();
  }

  private rang(l: Projet[]): void {
    const s = this.sim;
    const r = s.nextRank();
    const poids = r ? [0.5, 0.25, 0.2, 0.2, 0.2, 0.2][r.def.rank - 1] : 0;
    if (r) {
      const manqueA = Math.max(0, r.def.needAuthority - r.authority);
      const manqueP = Math.max(0, r.def.needPopulation - r.population);
      const manqueC = Math.max(0, r.def.needTiles - r.tiles);
      const pa: Projet[] = [];
      if (manqueA > 0) this.autorite(pa, 'rang', () => 1);
      const coutA = pa.length > 0 ? manqueA * this.parPoint : manqueA * 50;
      const coutP = manqueP * 12;
      const coutC = manqueC * this.prixCase;
      const cout = coutA + coutP + coutC;
      const note = this.strategique(cout, poids);
      const debut = l.length;
      if (manqueA > 0) this.autorite(l, 'rang', () => note);
      if (manqueP > 0) {
        const p = this.population('rang', () => note);
        if (p) l.push(p);
      }
      if (manqueC > 0) {
        const budget = Math.max(10, Math.min(coutC, Math.max(40, this.or * 0.7), this.revenu * 3));
        l.push({ nom: 'cases (rang)', genre: 'rang', prix: Math.min(budget, Math.max(this.or * 0.7, 30, this.revenu * 0.35)), total: budget, note, agir: () => this.acheterLot(budget) });
      }
      // Un petit pas vers un grand but vaut son clic.
      for (const p of l.slice(debut)) p.total = Math.max(p.total, cout);
      if (r.villages < r.def.needVillages) for (const p of l) if (p.genre === 'village' || p.nom === 'relier') p.note = Math.max(p.note, note * 1.2);
    }
    // Le plafond de cases approche : de la Population avant qu'il ne gêne.
    const k = s.kingdomSize();
    if (k.tiles.used > 0.93 * k.tiles.max) {
      const p = this.population('population', (total) => Math.max(this.noteEco, this.strategique(total, 0.5)));
      if (p) l.push(p);
    }
    if (this.paliers && this.t - this.paliers.date < 600) {
      const p = this.avecChaine('palier de région', 'palier', this.paliers.besoins, 0, (total) => Math.max(r && r.def.needTiles > r.tiles ? this.strategique(total, poids) : 0, this.strategique(total, 0.2)), () => false);
      if (p && p.nom !== 'palier de région') l.push(p);
      else this.paliers = null;
    }
  }

  // ── Objectifs ──

  private objectifs(l: Projet[]): void {
    for (const o of this.sim.objectives()) {
      const p = this.but(o.def, o.progress, o.target);
      if (!p) continue;
      // La récompense tombe tout de suite : elle allège le prix.
      const net = Math.max(1, p.total - o.def.rewardGold);
      p.note = Math.max(p.note, this.strategique(net, 0.2));
      // Rapporte plus qu'il ne coûte : personne ne laisse passer cela.
      if (p.total < o.def.rewardGold) p.note = Math.max(p.note, 1.5 * this.noteEco);
      p.nom = `objectif ${o.def.id} : ${p.nom}`;
      p.genre = 'objectif';
      l.push(p);
    }
  }
  private but(def: ObjectiveDef, progres: number, cible: number): Projet | null {
    const s = this.sim;
    const g = def.goal;
    const bati = (id: string, n = 1): Projet | null => {
      const d = defDe(id);
      if (!s.isBuildingUnlocked(d.type)) return null;
      if (d.wall) return this.palissade();
      const total = s.buildCost(d.type) * n;
      const p = this.avecChaine(id, 'objectif', this.eco.besoins(d), this.eco.place(d.type) >= 0 ? s.buildCost(d.type) : s.buildCost(d.type) + (this.eco.acceder(d.type)?.prix ?? Infinity), () => 0, () => this.eco.batir(d.type));
      if (p) p.total = Math.max(p.total, total);
      return p;
    };
    switch (g.kind) {
      case 'tiles': {
        const prix = Math.max(8, (cible - progres) * this.prixCase * 1.1);
        const pas = Math.max(8, Math.min(prix, Math.max(this.or * 0.7, 20, this.revenu * 0.3)));
        return { nom: 'cases', genre: '', prix: Math.min(pas, prix), total: prix, note: 0, agir: () => this.acheterLot(Math.max(pas, this.prixCase * 1.5)) };
      }
      case 'build':
        return bati(g.building, Math.max(1, cible - progres));
      case 'flow': {
        // Production totale voulue : ce qui est déjà libre ne suffit pas toujours.
        const d = DATA.buildings.find((x) => x.produces.some((f) => f.res === g.res) && Number.isFinite(this.eco.prixUnite(x)));
        if (!d) return null;
        const par = d.produces.find((f) => f.res === g.res)!.perMin * this.eco.mult(d);
        const n = Math.max(1, Math.ceil((cible - progres) / par));
        const p = this.avecChaine(d.id, 'objectif', this.eco.besoins(d), this.eco.prixUnite(d), () => 0, () => this.eco.agir(d.type));
        if (p) p.total = Math.max(p.total, this.eco.prixUnite(d) * n);
        return p;
      }
      case 'research': {
        const r = DATA.research.filter((x) => s.canBuyResearch(x.id).ok || (s.canBuyResearch(x.id) as { reason?: string }).reason === 'or').sort((a, b) => a.cost - b.cost)[0];
        return r ? { nom: r.id, genre: '', prix: s.researchCost(r.id), total: s.researchCost(r.id), note: 0, agir: () => s.buyResearch(r.id).ok } : null;
      }
      case 'upgrade': {
        let id = -1;
        for (const d of DATA.buildings) {
          const x = d.fixedMaxLevel ? -1 : this.eco.aAmeliorer(d.type);
          if (x >= 0 && (id < 0 || s.upgradeCost(x) < s.upgradeCost(id))) id = x;
        }
        return id >= 0 ? { nom: 'améliorer', genre: '', prix: s.upgradeCost(id), total: s.upgradeCost(id), note: 0, agir: () => s.upgrade(id).ok } : null;
      }
      case 'roads':
      case 'linked': {
        const c = this.terr.depart;
        const p = this.liens.l.find((x) => x.nom === 'relier');
        if (p) return { ...p };
        if (g.kind === 'linked') return null;
        const tiles = [1, 2, 3, 5, 6, 7].map((k) => c + k).filter((i) => this.terr.possede(i) && s.state.buildingAt[i] < 0);
        const q = s.quoteRoad(tiles, 1);
        return q.tiles.length > 0 ? { nom: 'route', genre: '', prix: q.totalCost, total: q.totalCost, note: 0, agir: () => s.buildRoad(tiles, 1).ok } : null;
      }
      case 'population':
        return this.population('objectif', () => 0);
      case 'enceinte':
        return this.palissade();
      case 'searoutes':
      case 'islands': {
        const p = l0(this.projetsMer(), (x) => (g.kind === 'islands' ? x.nom.startsWith('débarquer') || x.nom.startsWith('route vers') : x.nom.startsWith('route')));
        return p ? { ...p } : null;
      }
      case 'camps': {
        const p = bati('camp');
        return p;
      }
      default:
        return this.guerre.but(g, progres, cible);
    }
  }
  private projetsMer(): Projet[] {
    const l: Projet[] = [];
    this.mer(l);
    return l;
  }
  private murVain = 0;
  private palissade(): Projet | null {
    const s = this.sim;
    if (s.maxWallLevel() < 1 || this.murVain > 2) return null;
    const cases = this.terr.anneauListe.filter((i) => !this.terr.possede(i));
    if (cases.length > 0) {
      const achetables = cases.filter((i) => s.state.world.terrain[i] !== Terrain.Mer);
      if (achetables.length > 0) return { nom: 'cases du rempart', genre: '', prix: this.prixChemin(achetables), total: this.prixChemin(achetables) + 300, note: 0, agir: () => s.buyTiles(achetables, true).ok };
    }
    const q = s.quoteWall(this.terr.anneauListe, 1);
    if (q.tiles.length === 0) return null;
    return this.avecChaine('palissade', '', this.besoinsMur(1), q.totalCost, () => 0, () => {
      this.murVain++;
      return s.buildWall(this.terr.anneauListe, 1).ok;
    });
  }
}

function l0<T>(l: T[], f: (x: T) => boolean): T | undefined {
  return l.find(f);
}
