/** Ce que le robot note de sa partie : courbes, achats, attentes, lieux, ce qui sert. */
import { RES_COUNT, SiteKind, SiteState } from '../../src/contracts';
import { DATA } from '../../src/data';
import type { Projet, Robot } from './robot';

export interface Point {
  t: number; or: number; orMin: number; cases: number; casesMax: number; population: number; soldats: number; soldatsMax: number; rang: number;
  villages: number; recherches: number; recettes: number; camps: number; forts: number; capitales: number; batiments: number; autorite: number; routesMer: number; iles: number; armes: number;
}
const RELEVES = [60, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200];

export class Chronique {
  readonly points: Point[] = [];
  readonly rangs: Record<string, number> = {};
  readonly jalons: Record<string, number> = {};
  readonly evenements: string[] = [];
  readonly journal: string[] = [];
  readonly parGenre: Record<string, { n: number; or: number }> = {};
  /** Secondes d'attente par genre de projet visé, et refus par plafond. */
  readonly attentes: Record<string, number> = {};
  readonly limites: Record<string, number> = {};
  readonly echecs: Record<string, number> = {};
  /** Attente la plus longue sans achat possible (cases comprises, puis hors cases), et sans achat fait. */
  readonly trous = {
    heure1: { possible: 0, possibleA: 0, utile: 0, utileA: 0, fait: 0, faitA: 0 },
    partie: { possible: 0, possibleA: 0, utile: 0, utileA: 0, fait: 0, faitA: 0 },
  };
  /** Tous les intervalles sans achat de plus de 20 s dans la première heure. */
  readonly sansAchat: { t: number; duree: number }[] = [];
  /** Temps passé (s) avec un entretien d'armée en retard, et avec la Population comme limite des soldats. */
  readonly armee = { total: 0, entretien: 0, plafond: 0 };
  readonly orParSource: Record<string, number> = {};
  achats = 0;
  premiereCase = -1;
  couronnement = -1;
  souverain = -1;
  dernierAchat = 0;
  private prochain = 0;
  private dernierReleve = 0;
  private libre = { possible: 0, utile: 0 };
  readonly produites = new Set<number>();
  readonly utilisees = new Set<number>();
  readonly recettes = new Set<string>();
  readonly types = new Set<string>();
  readonly armes = new Set<number>();
  readonly bateaux = new Set<string>();

  constructor(readonly r: Robot) {
    const { sim } = r;
    this.rangs.hameau = 0;
    sim.on('rankUp', ({ rank }) => {
      this.rangs[DATA.ranks[rank].key] = r.t;
      this.evenement(`rang ${DATA.ranks[rank].key}`);
    });
    sim.on('coronation', () => {
      this.couronnement = r.t;
      this.evenement('COURONNEMENT');
    });
    sim.on('worldVictory', () => {
      this.souverain = r.t;
      this.evenement('SOUVERAIN DU MONDE');
    });
    sim.on('capitalSubdued', ({ remaining }) => this.evenement(`capitale soumise, reste ${remaining}`));
    sim.on('siteChanged', ({ siteId, state }) => {
      const x = sim.state.world.sites[siteId];
      if (state === SiteState.Vu && x.kind === SiteKind.Capitale) this.evenement(`capitale t${x.tier} en vue${x.island ? ' (île)' : ''}`);
    });
    sim.on('eraStarted', ({ era, siteIds }) => this.evenement(`Ère ${era} : ${siteIds.length} lieux`));
    sim.on('eraCompleted', ({ era }) => this.evenement(`Ère ${era} achevée`));
  }

  evenement(texte: string): void {
    this.evenements.push(`${heures(this.r.t)}  ${texte}`);
  }
  limite(quoi: string): void {
    this.limites[quoi] = (this.limites[quoi] ?? 0) + 1;
  }
  echec(nom: string): void {
    const n = nom.replace(/\d+/g, '#');
    this.echecs[n] = (this.echecs[n] ?? 0) + 1;
  }
  private vise = '';
  attendre(genre: string, _nom: string): void {
    this.vise = genre;
  }

  achat(p: Projet, paye: number): void {
    const { t } = this.r;
    if (paye > 0) {
      const d = t - this.dernierAchat;
      if (t <= 3700 && d > 20) this.sansAchat.push({ t: Math.round(this.dernierAchat), duree: Math.round(d) });
      this.trou('fait', this.dernierAchat, d);
      this.dernierAchat = t;
      this.achats++;
      if (this.premiereCase < 0 && this.r.sim.state.ownedCount > 9) this.premiereCase = t;
    }
    const g = (this.parGenre[p.genre] ??= { n: 0, or: 0 });
    g.n++;
    g.or += Math.max(0, paye);
    if (this.r.o.journal) this.journal.push(`${heures(t, true)} ${p.nom} (${Math.round(paye)}) or ${Math.round(this.r.or)} +${Math.round(this.r.revenu)}/min`);
  }
  private trou(quoi: 'possible' | 'utile' | 'fait', debut: number, duree: number): void {
    for (const x of debut < 3600 ? [this.trous.heure1, this.trous.partie] : [this.trous.partie]) {
      if (duree > x[quoi]) {
        x[quoi] = duree;
        x[`${quoi}A`] = debut;
      }
    }
  }

  /**
   * Après chaque décision : dans combien de temps le prochain achat sera-t-il possible ?
   * `possible` compte toute case ; `utile` exige un bâtiment, une amélioration, une recherche,
   * ou un lot d'au moins 5 cases.
   */
  private possibles(): void {
    const { r } = this;
    const { sim } = r;
    let bat = Infinity;
    for (const d of DATA.buildings) {
      if (d.wall || !sim.isBuildingUnlocked(d.type)) continue;
      if (d.limit > 0 && r.eco.nbType[d.type] >= d.limit) continue;
      if (r.eco.place(d.type) >= 0) bat = Math.min(bat, sim.buildCost(d.type));
      const id = d.fixedMaxLevel ? -1 : r.eco.aAmeliorer(d.type);
      if (id >= 0) bat = Math.min(bat, sim.upgradeCost(id));
    }
    for (const x of DATA.research) {
      const c = sim.canBuyResearch(x.id);
      if (c.ok || c.reason === 'or') bat = Math.min(bat, sim.researchCost(x.id));
    }
    const caseP = r.prixCase * 0.9;
    const quand = (prix: number): number => r.t + Math.max(0, ((prix - r.or) / r.revenu) * 60);
    const possible = quand(Math.min(bat, caseP));
    const utile = quand(Math.min(bat, 5 * caseP));
    this.trou('possible', r.t, possible - r.t);
    this.trou('utile', r.t, utile - r.t);
    void this.libre;
  }

  relever(fin = false): void {
    const { r } = this;
    const { sim } = r;
    const s = sim.state;
    const dt = r.t - this.dernierReleve;
    this.dernierReleve = r.t;
    if (this.vise) this.attentes[this.vise] = (this.attentes[this.vise] ?? 0) + dt;
    this.vise = '';
    if (r.t < 3700) {
      r.eco.relever();
      this.possibles();
    }
    if (r.t < this.prochain && !fin) return;
    const gros = this.points.length > 0 ? r.t - this.points[this.points.length - 1].t : 0;
    this.prochain = RELEVES.find((x) => x > r.t) ?? (Math.floor(r.t / 1800) + 1) * 1800;
    const k = sim.kingdomSize();
    const or = sim.goldRate();
    let camps = 0, forts = 0, capitales = 0;
    for (const x of s.world.sites) if (s.siteState[x.id] >= SiteState.Acquis) {
      if (x.kind === SiteKind.Camp) camps++;
      else if (x.kind === SiteKind.Fort) forts++;
      else if (x.kind === SiteKind.Capitale) capitales++;
    }
    const a = sim.armyStatus();
    if (k.soldiers.used > 40) {
      this.armee.total += gros;
      if (a.efficiency < 0.999) this.armee.entretien += gros;
      if (k.soldiers.used > 0.97 * k.soldiers.max) this.armee.plafond += gros;
    }
    for (const c of Object.keys(or) as (keyof typeof or)[]) this.orParSource[c] = Math.round(or[c]);
    for (const l of sim.flows()) {
      if (l.produced > 0) this.produites.add(l.res);
      if (l.used > 0) this.utilisees.add(l.res);
    }
    for (const x of sim.discoveredRecipes()) this.recettes.add(x);
    for (let id = 0; id < s.buildings.count; id++) if (s.buildings.type[id] !== 255) this.types.add(DATA.buildings[s.buildings.type[id]].id);
    this.armes.add(sim.weaponTier().tier);
    for (const x of sim.seaRoutes()) this.bateaux.add(x.ship);
    const m = sim.summary();
    this.points.push({
      t: Math.round(r.t), or: Math.round(s.gold), orMin: Math.round(or.total), cases: s.ownedCount, casesMax: s.tileCap, population: s.population,
      soldats: k.soldiers.used, soldatsMax: k.soldiers.max, rang: s.rank, villages: sim.connectedVillages(), recherches: sim.researchCount(), recettes: m.recipes,
      camps, forts, capitales, batiments: m.buildings, autorite: Math.round(s.authorityScore), routesMer: sim.seaRoutes().length, iles: m.islands, armes: sim.weaponTier().tier,
    });
  }

  rapport(): Record<string, unknown> {
    const { r } = this;
    const { guerre } = r;
    const jamais = (l: string[], s: Set<string>): string[] => l.filter((x) => !s.has(x));
    return {
      strategie: r.o.strategie, humain: r.o.humain, monde: r.sim.state.world.config, arret: r.arret,
      premiereCase: this.premiereCase, couronnement: this.couronnement, souverain: this.souverain, fin: r.t,
      rangs: this.rangs, trous: this.trous, sansAchat: this.sansAchat, achats: this.achats, points: this.points, parGenre: this.parGenre, attentes: this.attentes, limites: this.limites, echecs: this.echecs,
      armee: this.armee, orParSource: this.orParSource, evenements: this.evenements, combats: guerre.combats, paiements: guerre.paiements, espionnages: guerre.espionnages,
      bilan: r.sim.summary(),
      jamaisProduites: [...Array(RES_COUNT).keys()].filter((x) => !this.produites.has(x)).map((x) => DATA.resources[x].key),
      jamaisUtilisees: [...Array(RES_COUNT).keys()].filter((x) => !this.utilisees.has(x)).map((x) => DATA.resources[x].key),
      batimentsJamais: jamais(DATA.buildings.map((d) => d.id), this.types),
      recettesJamais: jamais(DATA.recipes.map((d) => d.id), this.recettes),
      recherchesJamais: DATA.research.filter((x) => !r.sim.hasResearch(x.id)).map((x) => x.id),
      armes: [...this.armes].sort(), bateaux: [...this.bateaux],
    };
  }
}

export function heures(t: number, secondes = false): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')}${secondes ? `:${String(Math.floor(t % 60)).padStart(2, '0')}` : ''}`;
}
