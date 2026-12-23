/**
 * Les lieux gardés vus par le robot : explorer, lever et entretenir une armée, espionner,
 * attaquer par terre et par mer, ou payer. La stratégie décide de la part de chacun.
 */
import { Res, SiteKind, SiteState, Terrain, TileFlag, UNIT_IDS } from '../../src/contracts';
import type { BattleArmy, Effect, Flow, ObjectiveDef, Site, Troops, UnitId, WeaponTier } from '../../src/contracts';
import { DATA } from '../../src/data';
import { defDe, type } from './economie';
import type { Projet, Robot } from './robot';
import { N, X, Y, caseDe, dist } from './territoire';

const B = DATA.balance;
const compte = (t: Troops): number => t.reduce((a, n) => a + n, 0);
const places = (t: Troops): number => t.reduce((a, n, u) => a + n * DATA.units[UNIT_IDS[u]].size, 0);
const U = (id: UnitId): number => UNIT_IDS.indexOf(id);
type Genre = 'camp' | 'fort' | 'capitale';
export const genreDe = (s: Site): Genre => (s.kind === SiteKind.Camp ? 'camp' : s.kind === SiteKind.Fort ? 'fort' : 'capitale');

export interface Combat { t: number; genre: Genre; tier: number; ile: boolean; victoire: boolean; armes: number; envoyes: number; pertes: number; mer: boolean }
export interface Paiement { t: number; genre: Genre; tier: number; ile: boolean; prix: number }

export class Guerre {
  readonly combats: Combat[] = [];
  readonly paiements: Paiement[] = [];
  espionnages = 0;
  private readonly armes: boolean;
  private readonly paie: boolean;
  private readonly besoinsConnus = new Map<string, number>();
  cible: Site | null = null;
  private coutCible = 0;
  private placesCible = 0;
  private enMer = false;
  /** Corps expéditionnaire en route et sa cible. */
  private expedition: { site: Site; ids: number[] } | null = null;
  /** Lieux où l'on a échoué : il faudra davantage. */
  private readonly echecs = new Map<number, number>();
  private espions = -1;

  constructor(readonly r: Robot) {
    this.armes = r.o.strategie !== 'marchand';
    this.paie = r.o.strategie !== 'guerrier';
  }

  // ── Ce que l'on voit ──

  private vus: Site[] = [];
  private vusDate = -99;
  gardesVus(): Site[] {
    if (this.r.t - this.vusDate > 15) {
      this.vusDate = this.r.t;
      const { world, siteState } = this.r.sim.state;
      this.vus = world.sites.filter((s) => s && s.guardRadius > 0 && siteState[s.id] === SiteState.Vu);
    }
    return this.vus.filter((s) => this.r.sim.state.siteState[s.id] === SiteState.Vu);
  }
  /** Capitales encore à soumettre, vues ou non (le joueur connaît leur nombre). */
  capitalesRestantes(): number {
    return this.r.sim.state.activeCapitals;
  }
  private capitalesVues(): number {
    return this.gardesVus().filter((s) => s.kind === SiteKind.Capitale).length;
  }
  tier(s: Site): number {
    return s.tier + (s.era ? DATA.eras[Math.min(s.era, DATA.eras.length) - 1].tierBonus : 0);
  }
  private surTerre(s: Site): boolean {
    return this.r.sim.state.world.landmass[caseDe(s)] === this.r.terr.masse;
  }
  ileSansInteret(masse: number): boolean {
    if (this.r.o.souverain && this.r.sim.state.crowned) return false;
    let n = this.tailles.get(masse);
    if (n === undefined) {
      n = 0;
      const { landmass } = this.r.sim.state.world;
      for (let i = 0; i < landmass.length; i++) if (landmass[i] === masse) n++;
      this.tailles.set(masse, n);
    }
    return n < 400;
  }
  private readonly tailles = new Map<number, number>();

  // ── Explorer ──

  private piste: { date: number; tiles: number[]; prix: number } = { date: -999, tiles: [], prix: 0 };
  /** Un couloir vers la brume la plus proche. */
  explorer(l: Projet[], poids: number): void {
    if (this.r.t - this.piste.date > 60) {
      this.piste = { date: this.r.t, tiles: [], prix: 0 };
      const tiles = this.suivreCap() ?? this.cheminBrume();
      if (tiles) this.piste = { date: this.r.t, tiles, prix: this.r.prixChemin(tiles) };
    }
    const { tiles, prix } = this.piste;
    if (tiles.length === 0) return;
    // Une part bornée des dépenses : 7 %, 20 % quand il faut trouver une capitale.
    const depense = this.r.chronique.parGenre.exploration?.or ?? 0;
    if (depense > (poids >= 0.4 && this.r.sim.state.rank >= 3 ? 0.2 : 0.07) * this.r.sim.summary().goldSpent) return;
    this.r.aller(l, 'explorer', 'exploration', { tiles, prix }, 0, (t) => this.r.strategique(t, poids), () => {
      this.piste.date = -999;
      return this.r.acheterChemin(tiles);
    });
  }
  /** Une capitale reste introuvable alors que la brume a presque quitté la terre ferme. */
  ileCherchee(): boolean {
    const cachees = this.capitalesRestantes() - this.capitalesVues();
    return cachees > 0 && this.r.sim.state.rank >= 4 && (cachees === 1 || (this.piste.tiles.length === 0 && this.r.t > 3600));
  }
  /** Direction suivie en ce moment : on va loin d'un trait, comme on trace un chemin, puis on change de cap. */
  private cap = 0;
  private capsVains = 0;
  private suivreCap(): number[] | null {
    const { terr } = this.r;
    const { world, tileFlags } = this.r.sim.state;
    for (let essai = 0; essai < 24 && this.capsVains < 48; essai++) {
      const a = this.cap * 2.399963; // angle d'or : des caps bien répartis
      let but = -1;
      for (let d = 6; d < 640; d += 1) {
        const x = Math.round(world.startX + Math.cos(a) * d);
        const y = Math.round(world.startY + Math.sin(a) * d);
        if (x < 0 || y < 0 || x >= N || y >= N) break;
        const i = y * N + x;
        if (!(tileFlags[i] & TileFlag.Revealed)) {
          if (but >= 0 && !terr.possede(but)) {
            const c = terr.chemin(but, 70);
            if (c && c.length > 0) return c;
          }
          break;
        }
        if (world.landmass[i] === terr.masse && !terr.garde(i)) but = i;
      }
      this.cap++;
      this.capsVains++;
    }
    return null;
  }
  private cheminBrume(): number[] | null {
    const { terr } = this.r;
    const { world, tileFlags } = this.r.sim.state;
    const cx = world.startX;
    const cy = world.startY;
    const l: { i: number; d: number }[] = [];
    const DIR = 32;
    for (let k = 0; k < DIR; k++) {
      const a = (2 * Math.PI * k) / DIR;
      let derniere = -1;
      for (let d = 5; d < 640; d += 2) {
        const x = Math.round(cx + Math.cos(a) * d);
        const y = Math.round(cy + Math.sin(a) * d);
        if (x < 0 || y < 0 || x >= N || y >= N) break;
        const i = y * N + x;
        if (!(tileFlags[i] & TileFlag.Revealed)) {
          if (derniere >= 0 && !terr.possede(derniere)) l.push({ i: derniere, d: d * (0.9 + 0.2 * this.r.hasard()) });
          break;
        }
        if (world.landmass[i] === terr.masse && world.terrain[i] !== Terrain.Mer && !terr.garde(i)) derniere = i;
      }
    }
    // Les îles où l'on a déjà pris pied.
    for (const x of this.r.sim.seaRoutes()) {
      const m = world.landmass[x.toTile];
      if (m === terr.masse || !terr.possede(x.toTile) || this.ileSansInteret(m)) continue;
      const i = this.bordBrume(x.toTile, m);
      if (i >= 0) l.push({ i, d: dist(i, terr.depart) * 0.6 });
    }
    l.sort((a, b) => a.d - b.d);
    for (const { i } of l.slice(0, 8)) {
      const c = terr.chemin(i, 70);
      if (c && c.length > 0) return c;
    }
    return null;
  }
  /** Case découverte de cette île, au bord de la brume, la plus proche. */
  private bordBrume(de: number, masse: number): number {
    const { world, tileFlags } = this.r.sim.state;
    const vu = new Set([de]);
    let file = [de];
    for (let d = 0; d < 120 && file.length > 0; d++) {
      const suite: number[] = [];
      for (const i of file) for (const j of [i - 1, i + 1, i - N, i + N]) {
        if (vu.has(j) || world.landmass[j] !== masse || this.r.terr.garde(j)) continue;
        if (!(tileFlags[j] & TileFlag.Revealed)) {
          if (this.r.terr.possede(i)) continue;
          return i;
        }
        vu.add(j);
        suite.push(j);
      }
      file = suite;
    }
    return -1;
  }

  // ── Armée : ce qu'il faut ──

  /** Composition d'une troupe de tant de places. */
  composer(n: number): Troops {
    const u = this.r.sim.unlockedUnits();
    const w = B.weaponTiers[this.r.sim.weaponTier().tier - 1].units;
    const ok = (x: UnitId): boolean => u.includes(x) && (!w || w.includes(x));
    const part: Partial<Record<UnitId, number>> = ok('epeiste') && ok('siege')
      ? { epeiste: 0.4, archer: 0.28, lancier: 0.17, siege: 0.1, cavalier: ok('cavalier') ? 0.05 : 0 }
      : ok('epeiste') ? { epeiste: 0.4, archer: 0.35, lancier: 0.25 } : { lancier: 0.55, archer: 0.45 };
    return UNIT_IDS.map((id) => Math.floor((n * (part[id] ?? 0)) / DATA.units[id].size));
  }
  private capacite(ile = false): number {
    const bord = ile ? this.bord() : Infinity;
    return this.r.sim.garrisons().reduce((a, g) => a + Math.min(g.capacity, bord), 0);
  }
  bord(): number {
    const s = this.r.sim;
    let niveau = 1;
    for (const x of s.seaRoutes()) if (x.ship === 'guerre') niveau = Math.max(niveau, x.level);
    const d = DATA.ships.guerre;
    return Math.floor(d.troops * d.levelMult ** (niveau - 1) * (1 + s.effectSum('shipTroops')));
  }

  /** Places nécessaires pour prendre ce lieu presque à coup sûr, avec les armes actuelles. */
  besoin(s: Site): number {
    const sim = this.r.sim;
    const tier = this.tier(s);
    const armes = sim.weaponTier().tier;
    const cle = `${genreDe(s)}|${tier}|${s.era ?? 0}|${armes}|${sim.unlockedUnits().length}|${Math.floor(sim.effectSum('unitStat') * 4)}`;
    let n = this.besoinsConnus.get(cle);
    if (n === undefined) {
      const g = B.siteGarrison[genreDe(s)];
      const a = B.weaponTiers[armes - 1];
      const e = B.weaponTiers[(s.era ? DATA.eras[Math.min(s.era, DATA.eras.length) - 1].enemyWeaponTier : B.siteWeaponTier[Math.min(tier, 10) - 1]) - 1];
      n = Math.max(12, g.base * tier ** g.pow * Math.sqrt((e.attaque * e.pv) / (a.attaque * a.pv)));
      for (let k = 0; k < 12; k++) {
        const c = Math.max(100, Math.min(400, n / 3));
        const m = Math.max(1, Math.round(n / c));
        const armees: BattleArmy[] = Array.from({ length: m }, (_, i) => ({ garrisonId: i + 1, campId: 0, name: '', troops: this.composer(n! / m), hero: false }));
        const x = sim.estimateBattle({ kind: 'site', siteId: s.id }, armees, false);
        if (!x || x.winChance >= (x.precise ? 0.85 : 0.74)) break;
        n *= 1.2;
      }
      this.besoinsConnus.set(cle, n);
    }
    // L'humain garde une marge ; un échec la fait grandir.
    return n * (this.r.o.humain ? 1.1 : 1.02) * (1 + 0.3 * (this.echecs.get(s.id) ?? 0));
  }

  private entretien(t: Troops): Flow[] {
    const armes = B.weaponTiers[this.r.sim.weaponTier().tier - 1];
    const k = Math.max(0.1, 1 + this.r.sim.effectSum('armyUpkeep')) / 100;
    const m = new Map<Res, number>();
    const plus = (res: Res, v: number): void => void m.set(res, (m.get(res) ?? 0) + v * k);
    t.forEach((n, u) => {
      for (const f of DATA.units[UNIT_IDS[u]].upkeep) plus(f.res, f.perMin * n);
    });
    for (const f of armes.upkeep) plus(f.res, f.perMin * compte(t));
    plus(Res.Vivres, armes.vivresPer100 * compte(t));
    return [...m].filter((x) => x[1] > 0).map(([res, perMin]) => ({ res, perMin }));
  }
  private orTroupes(t: Troops): number {
    return t.reduce((a, n, u) => a + (n > 0 ? this.r.sim.trainCost(UNIT_IDS[u], n).gold : 0), 0);
  }

  /** Coût total pour pouvoir prendre ce lieu par les armes. */
  private coutArmes(s: Site): number {
    const sim = this.r.sim;
    const ile = !this.surTerre(s);
    const p = this.besoin(s);
    const st = sim.armyStatus();
    const manque = Math.max(0, p - places(st.total));
    let cout = 0;
    if (manque > 0) {
      const t = this.composer(manque);
      cout += this.orTroupes(t);
      const plan = this.r.eco.plan(this.entretien(t));
      if (!plan) return Infinity;
      cout += plan.prix;
    }
    cout += Math.max(0, p - this.capacite(ile)) * 40;
    if (ile && !sim.unlockedShips().includes('guerre')) cout += 60_000;
    return cout + 50;
  }

  // ── Projets ──

  poidsRecherche(id: string): number {
    const rang = this.r.sim.state.rank;
    if (id === 'com.port' || id === 'com.chantier' || id === 'com.navire-marchand') return 0.12;
    if (!this.armes) return id === 'aut.ambassadeurs' || id === 'aut.traites' ? 0.2 : 0;
    if (id.startsWith('arm.armes-') && id !== 'arm.armes-celestes') return 0.2;
    if (id === 'arm.epeiste' || id === 'arm.siege' || id === 'arm.navire-de-guerre') return 0.25;
    if (['arm.volee', 'arm.repli', 'arm.exercices', 'arm.intendance', 'arm.casernements', 'arm.ponts-de-debarquement', 'com.coques-doublees', 'arm.cavalier', 'arm.solde-reglee', 'arm.cottes', 'arm.longues-piques', 'arm.marches-forcees'].includes(id)) return 0.06;
    return id.startsWith('arm.') ? 0.02 + (rang > 4 ? 0.01 : 0) : 0;
  }
  poidsNavire(prix: number): number {
    return this.enMer ? this.r.strategique(prix, 0.3) : 0;
  }
  /** Ce qu'une recette militaire vaut en or/min. */
  valeurRecette(effets: Effect[]): number {
    if (!this.armes) return effets.some((e) => e.kind === 'costMult' && e.target === 'soumission') ? 0.02 * this.r.revenu : 0;
    const k: Partial<Record<Effect['kind'], number>> = { armyUpkeep: -0.15, campCount: 0.01, unitStat: 0.05, trainSpeed: 0.02, marchSpeed: 0.05, healSpeed: 0.02, lootMult: 0.02, shipTroops: 0.03, campCapacity: 0.06 };
    return effets.reduce((v, e) => v + (e.kind === 'unlock' ? 0 : (k[e.kind] ?? 0) * e.value), 0) * this.r.revenu;
  }

  private readonly VALEUR: Record<Genre, number> = { camp: 0.25, fort: 0.25, capitale: 0.8 };

  projets(l: Projet[]): void {
    const { r } = this;
    if (r.sim.state.rank < 1) return;
    const vus = this.gardesVus();
    // Ne pas attendre la dernière minute pour chercher les capitales.
    const cachees = this.capitalesRestantes() - this.capitalesVues();
    if (cachees > 0 && r.sim.state.rank >= 2) this.explorer(l, this.capitalesVues() === 0 ? 0.4 : 0.15);
    if (this.paie) for (const s of vus) this.payer(l, s);
    if (this.armes) this.combattre(l, vus);
  }

  /** Points de passage vers la zone d'un lieu : on y achète une case voisine pour pouvoir traiter. */
  private readonly portees = new Map<number, { via: 'terre' | 'mer' | null; date: number }>();
  private joindre(s: Site): 'terre' | 'mer' | null {
    let p = this.portees.get(s.id);
    if (!p || (p.via === null && this.r.t - p.date > (this.surTerre(s) ? 60 : 180))) {
      p = { via: this.r.sim.reachSite(s.id).via, date: this.r.t };
      this.portees.set(s.id, p);
    }
    return p.via;
  }
  approche(s: Site): { tiles: number[]; prix: number } | null {
    const c = caseDe(s);
    const { depart } = this.r.terr;
    const a0 = Math.atan2(Y(depart) - s.y, X(depart) - s.x);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) {
      // La première case hors de la zone, sur ce rayon, qui en touche une gardée.
      let i = -1;
      for (let d = s.guardRadius - 0.5; d < s.guardRadius + 3 && i < 0; d += 0.5) {
        const x = Math.round(s.x + Math.cos(a0 + da) * d);
        const y = Math.round(s.y + Math.sin(a0 + da) * d);
        if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) break;
        const k = y * N + x;
        const { guardOf } = this.r.sim.state.world;
        if (guardOf[k] !== s.id && [k - 1, k + 1, k - N, k + N].some((j) => guardOf[j] === s.id)) i = k;
      }
      if (i < 0 || !this.r.terr.vu(i) || this.r.sim.state.world.landmass[i] !== this.r.sim.state.world.landmass[c]) continue;
      const ch = this.r.cheminVers(i, 90);
      if (ch) return ch;
    }
    return null;
  }
  private payer(l: Projet[], s: Site): void {
    const { r } = this;
    const g = genreDe(s);
    const prix = r.sim.bribeCost(s.id);
    const I = r.revenu;
    const minutes = prix / I;
    if (minutes > 240) return;
    // En stratégie mixte, on ne paie que ce qui coûte moins que l'armée qui manque, ou presque rien.
    if (this.armes && g !== 'capitale' && minutes > 2) return;
    const m = 1 + r.sim.effectSum('goldMult', 'villages') + r.sim.effectSum('goldMult', 'tout');
    const poids = r.o.souverain && r.sim.state.crowned ? 1.5 : this.armes ? this.VALEUR[g] * 0.8 : { camp: 0.05, fort: 0.03, capitale: 0.6 }[g];
    const net = Math.max(1, prix - B.lootGold[g] * this.tier(s));
    const note = r.strategique(net, poids) + (B.subdued[g].goldPerMin * m) / prix;
    if (this.armes && g === 'capitale' && minutes > 4 && prix > 1.2 * this.coutArmes(s)) return;
    if (this.joindre(s)) {
      l.push({ nom: `payer ${g} ${s.id}`, genre: 'soumission', prix, total: prix, note, agir: () => {
        const x = r.sim.bribeSite(s.id);
        if (x.ok) this.paiements.push({ t: r.t, genre: g, tier: this.tier(s), ile: s.island, prix });
        return x.ok;
      } });
      return;
    }
    if (minutes > 60 && g !== 'capitale') return;
    if (this.surTerre(s)) {
      const a = this.approche(s);
      if (a) r.aller(l, `approcher ${g} ${s.id}`, 'exploration', a, prix * 0.3, () => note, () => {
        this.portees.delete(s.id);
        return r.acheterChemin(a.tiles);
      });
    }
  }

  private valides(ids?: number[]): number {
    return this.r.sim.garrisons().filter((g) => g.missionId < 0 && (!ids || ids.includes(g.id))).reduce((a, g) => a + places(g.troops), 0);
  }

  private combattre(l: Projet[], vus: Site[]): void {
    const { r } = this;
    const sim = r.sim;
    // 1. Choisir la cible : le meilleur rapport entre l'intérêt et ce qui manque.
    let mieux: { s: Site; note: number; cout: number } | null = null;
    const vusTries = vus.filter((s) => this.surTerre(s) || sim.state.rank >= 3).sort((a, b) => this.tier(a) - this.tier(b));
    let n = 0;
    const deja = new Set<string>();
    for (const s of vusTries) {
      const g = genreDe(s);
      const cle = `${g}${this.tier(s)}${s.island}`;
      if (deja.has(cle)) continue;
      deja.add(cle);
      if (++n > 9) break;
      if (!this.surTerre(s) && g !== 'capitale') continue;
      const cout = this.coutArmes(s);
      if (!Number.isFinite(cout)) continue;
      const m = 1 + sim.effectSum('goldMult', 'villages') + sim.effectSum('goldMult', 'tout');
      const note = r.strategique(cout, this.VALEUR[g]) + (B.subdued[g].goldPerMin * m + B.lootGold[g] * this.tier(s) * 0.02) / Math.max(200, cout);
      if (!mieux || note > mieux.note) mieux = { s, note, cout };
    }
    if (!mieux) {
      this.cible = null;
      return;
    }
    // Parmi les lieux de même difficulté, le plus proche d'une garnison.
    const { s, note, cout } = mieux;
    const camps = sim.camps().map((c) => c.tile);
    const pareils = vusTries.filter((x) => genreDe(x) === genreDe(s) && this.tier(x) === this.tier(s) && x.island === s.island);
    this.cible = pareils.sort((a, b) => Math.min(...camps.map((c) => dist(c, caseDe(a)))) - Math.min(...camps.map((c) => dist(c, caseDe(b)))))[0];
    this.coutCible = cout;
    this.enMer = !this.surTerre(this.cible);
    this.placesCible = this.besoin(this.cible);
    this.lever(l, note);
    this.armer(l);
    if (this.enMer) this.appareiller(l, note);
  }

  /** Casernes, camps, entretien, formation : le premier manque d'abord. */
  private lever(l: Projet[], note: number): void {
    const { r } = this;
    const sim = r.sim;
    const p = this.placesCible;
    const u = sim.unlockedUnits();
    const armes = B.weaponTiers[sim.weaponTier().tier - 1];
    const lieux: [string, number][] = [['caserne', Math.min(6, Math.ceil(p / 450))], ['camp-de-tir', Math.min(4, Math.ceil(p / 700))]];
    if (!armes.units && u.includes('siege')) lieux.push(['atelier-de-siege', Math.min(4, Math.ceil(p / 900))]);
    if (!armes.units && u.includes('cavalier') && p > 400) lieux.push(['ecurie-de-guerre', 1]);
    if (sim.state.rank >= 2 && p > 150) lieux.push(['infirmerie', Math.min(6, Math.ceil(p / 500))]);
    for (const [id, n] of lieux) {
      const d = defDe(id);
      if (!sim.isBuildingUnlocked(d.type) || r.eco.nombre(id) >= n) continue;
      const x = r.avecChaine(id, 'armée', r.eco.besoins(d), sim.buildCost(d.type), () => note, () => r.eco.batir(d.type));
      if (x) {
        l.push(x);
        if (r.eco.nombre(id) === 0) return;
      }
    }
    if (this.capacite(this.enMer) < p) {
      const c = this.loger(note);
      if (c) l.push(c);
    }
    // Entretien en retard : plus urgent que de nouveaux soldats.
    const st = sim.armyStatus();
    const manque = p - places(st.total) - sim.trainQueue().reduce((a, o) => a + (o.count - o.done) * DATA.units[o.unit].size, 0);
    if (manque <= 2) return;
    const lot = this.composer(Math.min(manque, 240));
    const e = r.eco.plan(this.entretien(lot));
    if (!e) return;
    const prix = this.orTroupes(lot);
    const der = e.unites[e.unites.length - 1];
    if (der) l.push({ nom: `entretien : ${DATA.buildings[der.t].id}`, genre: 'armée', prix: der.prix, total: e.prix + prix, note, agir: () => r.eco.agir(der.t, der.mode) });
    else this.former(l, note, manque);
  }
  private loger(note: number): Projet | null {
    const { r } = this;
    const sim = r.sim;
    const b = sim.state.buildings;
    let mieux: Projet | null = null;
    let parPlace = Infinity;
    for (const c of sim.camps()) {
      const table = c.isCastle ? B.castleLevels : B.campLevels;
      if (c.level >= table.length) continue;
      const gain = table[c.level].capacity * table[c.level].garrisons - table[c.level - 1].capacity * table[c.level - 1].garrisons;
      const prix = sim.upgradeCost(c.id);
      if (prix / gain < parPlace) {
        parPlace = prix / gain;
        mieux = { nom: `camp ${c.id} +1`, genre: 'armée', prix, total: prix, note, agir: () => sim.upgrade(c.id).ok };
      }
    }
    const d = defDe('camp');
    const k = sim.kingdomSize().camps;
    if (sim.isBuildingUnlocked(d.type)) {
      const prix = sim.buildCost(d.type);
      if (k.used >= k.max) {
        if (parPlace > 60) {
          const p = r.population('population', () => note);
          if (p) return p;
        }
      } else if (prix / B.campLevels[0].capacity < parPlace) mieux = r.avecChaine('camp', 'armée', r.eco.besoins(d), prix, () => note, () => this.camper()) ?? mieux;
    }
    void b;
    return mieux;
  }
  /** Un camp au plus près de la prochaine capitale : les trajets sont longs. */
  private camper(): boolean {
    const { r } = this;
    const cible = this.gardesVus().filter((s) => s.kind === SiteKind.Capitale && this.surTerre(s)).sort((a, b) => this.tier(a) - this.tier(b))[0] ?? this.cible;
    if (!cible) return r.eco.batir(type('camp'));
    const but = caseDe(cible);
    const t = type('camp');
    const l = [...r.terr.recentes, ...r.terr.candidates(defDe('camp'), 60)];
    const { tileFlags } = r.sim.state;
    for (let n = 0; n < 4000; n++) {
      const i = Math.floor(r.hasard() * N * N);
      if (tileFlags[i] & TileFlag.Owned) l.push(i);
    }
    l.sort((a, b) => dist(a, but) - dist(b, but));
    for (const i of l.slice(0, 300)) {
      if (r.sim.state.world.landmass[i] !== r.terr.masse || !r.terr.libre(i)) continue;
      if (r.sim.build(t, i).ok) return true;
    }
    return false;
  }

  private former(l: Projet[], note: number, manque: number): void {
    const { r } = this;
    const sim = r.sim;
    const b = sim.state.buildings;
    const file = sim.trainQueue();
    const bord = this.enMer ? this.bord() : Infinity;
    const g = sim.garrisons().filter((x) => x.missionId < 0 && Math.min(x.capacity, bord) - x.used >= Math.min(8, manque)).sort((a, c) => c.used - a.used)[0];
    if (!g) return;
    const libre = Math.min(g.capacity, bord) - g.used;
    // Ce qui manque le plus à la composition voulue.
    const total = sim.armyStatus().total;
    const enFile = UNIT_IDS.map((id) => file.filter((o) => o.unit === id).reduce((a, o) => a + o.count - o.done, 0));
    const voulu = this.composer(places(total) + places(enFile) + manque);
    let choix = -1;
    let pire = 0;
    voulu.forEach((n, u) => {
      const ecart = n - total[u] - enFile[u];
      const part = ecart / Math.max(1, n);
      if (ecart >= 1 && part > pire && this.lieuFormation(UNIT_IDS[u]) >= 0) {
        pire = part;
        choix = u;
      }
    });
    if (choix < 0) return;
    const unite = UNIT_IDS[choix];
    const lieu = this.lieuFormation(unite);
    // Pas plus de quelques lots d'avance par caserne.
    if (file.filter((o) => o.buildingId === lieu).length >= 2 * b.level[lieu]) return;
    const k = sim.kingdomSize().soldiers;
    if (k.used >= k.max - 1) {
      r.chronique.limite('soldats (Population)');
      const p = r.population('population', () => note);
      if (p) l.push(p);
      return;
    }
    const parUn = sim.trainCost(unite, 1).gold;
    const n = Math.max(1, Math.min(B.trainBatchMax, Math.floor(libre / DATA.units[unite].size), voulu[choix] - total[choix] - enFile[choix], k.max - k.used, Math.max(5, Math.floor(r.revenu * 1.5 / parUn))));
    const prix = sim.trainCost(unite, n).gold;
    l.push({ nom: `former ${unite}`, genre: 'armée', prix, total: prix, note: note * 1.1, agir: () => sim.train(lieu, unite, n, g.id).ok });
  }
  private lieuFormation(u: UnitId): number {
    const b = this.r.sim.state.buildings;
    const file = this.r.sim.trainQueue();
    let choix = -1;
    let min = Infinity;
    for (let id = 0; id < b.count; id++) {
      if (DATA.buildings[b.type[id]]?.military !== DATA.units[u].trainedIn) continue;
      if (!this.r.sim.trainable(id).includes(u)) return -1;
      const c = file.filter((o) => o.buildingId === id).length / b.level[id];
      if (c < min) {
        min = c;
        choix = id;
      }
    }
    return choix;
  }

  /** Meilleures armes : quand leur prix et leur entretien valent moins que les soldats qu'elles épargnent. */
  private armer(l: Projet[]): void {
    const { r } = this;
    const sim = r.sim;
    const w = sim.weaponTier();
    const total = sim.armyStatus().total;
    const voulus = this.composer(Math.max(places(total), this.placesCible));
    for (let t = 7; t > w.tier; t--) {
      const d = B.weaponTiers[t - 1];
      if (!w.tiers[t - 1].unlocked) continue;
      if (d.building && r.eco.nombre(d.building) === 0) {
        const x = defDe(d.building);
        if (sim.isBuildingUnlocked(x.type) && sim.state.crowned) {
          const p = r.avecChaine(d.building, 'armée', r.eco.besoins(x), sim.buildCost(x.type), (c) => r.strategique(c, 0.1), () => r.eco.batir(x.type));
          if (p) l.push(p);
        }
        continue;
      }
      const cout = sim.weaponTierCost(t as WeaponTier);
      const k = Math.max(0.1, 1 + sim.effectSum('armyUpkeep')) / 100;
      const actuel = B.weaponTiers[w.tier - 1];
      const besoins: Flow[] = d.upkeep.map((f) => ({ res: f.res, perMin: Math.max(0, f.perMin - (actuel.upkeep.find((x) => x.res === f.res)?.perMin ?? 0)) * compte(voulus) * k }));
      besoins.push({ res: Res.Vivres, perMin: (d.vivresPer100 - actuel.vivresPer100) * compte(voulus) * k });
      const p = r.avecChaine(`armes ${d.key}`, 'armée', besoins.filter((f) => f.perMin > 0), cout, (c) => r.strategique(c, 0.25), () => sim.setWeaponTier(t as WeaponTier).ok);
      if (p) {
        l.push(p);
        return;
      }
    }
  }

  /** Port face à l'île et navire de guerre. */
  private appareiller(l: Projet[], note: number): void {
    const { r } = this;
    const sim = r.sim;
    if (!this.cible) return;
    if (!sim.unlockedShips().includes('guerre')) return; // recherches et chantier : robot.mer()
    const masse = sim.state.world.landmass[caseDe(this.cible)];
    const route = sim.seaRoutes().find((x) => x.ship === 'guerre');
    if (route) return;
    const x = sim.seaRoutes().find((y) => sim.state.world.landmass[y.toTile] === masse) ?? sim.seaRoutes()[0];
    if (x) l.push({ nom: 'navire de guerre', genre: 'mer', prix: 12_000, total: 25_000, note, agir: () => sim.setSeaRouteShip(x.id, 'guerre').ok });
  }

  // ── Ordres immédiats ──

  ordres(): boolean {
    const { r } = this;
    const sim = r.sim;
    if (!this.armes) return this.objetsHeros();
    // L'assaut, quand tout le corps est devant la cible.
    if (this.expedition) {
      const ms = sim.missions().filter((m) => this.expedition!.ids.includes(m.garrisonId));
      if (ms.length === 0) this.expedition = null;
      else if (ms.every((m) => m.state === 'sur-place')) return this.assaut();
      else return this.objetsHeros();
    }
    if (this.objetsHeros()) return true;
    if (!this.cible || sim.state.siteState[this.cible.id] !== SiteState.Vu) return false;
    if (this.espionner()) return true;
    return this.partir();
  }
  private assaut(): boolean {
    const { r } = this;
    const { site } = this.expedition!;
    const cible = { kind: 'site', siteId: site.id } as const;
    const a = r.sim.pendingAssaults().find((x) => x.target.kind === 'site' && x.target.siteId === site.id);
    if (!a) {
      this.expedition = null;
      return false;
    }
    const mer = r.sim.missions().some((m) => m.viaSea);
    if ((a.estimate?.winChance ?? 0) < 0.45) {
      for (const m of a.missionIds) r.sim.recallMission(m);
      this.echecs.set(site.id, (this.echecs.get(site.id) ?? 0) + 1);
      this.expedition = null;
      return true;
    }
    const x = r.sim.autoAssault(cible);
    if (!x.ok) return false;
    const { report } = x;
    this.combats.push({ t: r.t, genre: genreDe(site), tier: this.tier(site), ile: site.island, victoire: report.victory, armes: r.sim.weaponTier().tier, envoyes: compte(report.sent), pertes: compte(report.dead) + compte(report.wounded), mer });
    r.chronique.evenement(`${report.victory ? 'prend' : 'ÉCHOUE devant'} ${genreDe(site)} t${this.tier(site)}${site.island ? ' (île)' : ''} : ${compte(report.sent)} soldats, ${compte(report.dead) + compte(report.wounded)} hors de combat, armes ${r.sim.weaponTier().tier}`);
    if (!report.victory) this.echecs.set(site.id, (this.echecs.get(site.id) ?? 0) + 1);
    this.expedition = null;
    return true;
  }
  private objetsHeros(): boolean {
    const h = this.r.sim.hero();
    for (const id of h.items) {
      const o = DATA.heroItems.find((x) => x.id === id)!;
      const e = h.equipped[o.slot];
      if (!e || DATA.heroItems.find((x) => x.id === e)!.rarity < o.rarity) return this.r.sim.equipItem(id, o.slot).ok;
    }
    return false;
  }

  private espionDate = -999;
  private espionner(): boolean {
    const { r } = this;
    const sim = r.sim;
    const s = this.cible!;
    const tier = this.tier(s);
    if (tier > 6 || sim.siteIntel(s.id) || r.t - this.espionDate < 240 || r.eco.nombre('camp-de-tir') === 0) return false;
    const cible = { kind: 'site', siteId: s.id } as const;
    const pret = sim.garrisons().filter((g) => g.missionId < 0 && g.troops[U('eclaireur')] >= 3 + tier).sort((a, b) => a.used - b.used)[0];
    if (pret) {
      this.espionDate = r.t;
      const ok = sim.sendMission('espionnage', [pret.id], cible).ok;
      if (ok) this.espionnages++;
      return ok;
    }
    if (sim.trainQueue().some((o) => o.unit === 'eclaireur') || (this.espions >= 0 && r.t - this.espions < 600)) return false;
    const g = sim.garrisons().filter((x) => x.missionId < 0 && x.capacity - x.used > 4 + 2 * tier).sort((a, b) => a.used - b.used)[0];
    const lieu = this.lieuFormation('eclaireur');
    if (!g || lieu < 0) return false;
    this.espions = r.t;
    return sim.train(lieu, 'eclaireur', 4 + 2 * tier, g.id).ok;
  }

  private departDate = -999;
  private partir(): boolean {
    const { r } = this;
    const sim = r.sim;
    const s = this.cible!;
    if (r.t - this.departDate < 20) return false;
    const p = this.besoin(s);
    if (this.valides() < p * 0.97) return false;
    this.departDate = r.t;
    const ile = !this.surTerre(s);
    if (ile && !sim.unlockedShips().includes('guerre')) return false;
    const bord = ile ? this.bord() : Infinity;
    const h = sim.hero();
    const dispo = sim.garrisons().filter((g) => g.missionId < 0 && places(g.troops) > 0);
    if (ile) for (const g of dispo) {
      const trop = places(g.troops) - bord;
      if (trop > 0) sim.dismiss(g.id, this.retrancher(g.troops, trop));
    }
    const l = sim.garrisons().filter((g) => g.missionId < 0 && places(g.troops) > 0)
      .sort((a, b) => (b.hero && h.woundedSec === 0 ? 1e6 : places(b.troops)) - (a.hero && h.woundedSec === 0 ? 1e6 : places(a.troops)));
    const ids: number[] = [];
    let n = 0;
    for (const g of l) {
      if (n >= p) break;
      ids.push(g.id);
      n += places(g.troops);
    }
    if (n < p * 0.95) return false;
    const armees: BattleArmy[] = l.filter((g) => ids.includes(g.id)).map((g) => ({ garrisonId: g.id, campId: g.campId, name: '', troops: g.troops, hero: false }));
    const e = sim.estimateBattle({ kind: 'site', siteId: s.id }, armees, false);
    if (!e || e.winChance < (e.precise ? 0.75 : 0.66)) {
      this.echecs.set(s.id, (this.echecs.get(s.id) ?? 0) + 0.5);
      return true;
    }
    const x = sim.sendMission('attaque', ids, { kind: 'site', siteId: s.id });
    if (!x.ok) {
      r.chronique.evenement(`mission refusée (${x.reason}) vers ${genreDe(s)} t${this.tier(s)}${s.island ? ' île' : ''}`);
      if (x.reason === 'transport') this.portNecessaire = s;
      this.echecs.set(s.id, this.echecs.get(s.id) ?? 0);
      this.departDate = r.t + 60;
      return false;
    }
    this.expedition = { site: s, ids };
    return true;
  }
  portNecessaire: Site | null = null;
  /** Soldats à renvoyer pour libérer tant de places : les engins et les lanciers d'abord. */
  private retrancher(t: Troops, trop: number): Troops {
    const l = t.map(() => 0);
    for (const u of [U('eclaireur'), U('lancier'), U('archer'), U('epeiste'), U('cavalier'), U('siege')]) {
      const taille = DATA.units[UNIT_IDS[u]].size;
      const n = Math.min(t[u], Math.ceil(trop / taille));
      l[u] = n;
      trop -= n * taille;
      if (trop <= 0) break;
    }
    return l;
  }

  // ── Objectifs militaires ──

  but(g: ObjectiveDef['goal'], progres: number, cible: number): Projet | null {
    const { r } = this;
    const sim = r.sim;
    switch (g.kind) {
      case 'soldiers': {
        if (r.eco.nombre('caserne') === 0 || !this.armes && cible > 30) return null;
        if (this.armes) this.placesCible = Math.max(this.placesCible, 0);
        const manque = cible - progres - sim.trainQueue().reduce((a, o) => a + o.count - o.done, 0);
        if (manque <= 0) return null;
        const lot = this.composer(Math.min(manque * 1.1 + 1, 240));
        const e = r.eco.plan(this.entretien(lot));
        const total = this.orTroupes(this.composer(manque * 1.1)) + (e?.prix ?? 0);
        if (!e) return null;
        const der = e.unites[e.unites.length - 1];
        if (der) return { nom: `entretien : ${DATA.buildings[der.t].id}`, genre: '', prix: der.prix, total, note: 0, agir: () => r.eco.agir(der.t, der.mode) };
        if (this.capacite() < sim.armyStatus().used + 8) return this.loger(0);
        const l: Projet[] = [];
        this.former(l, 0, manque);
        return l[0] ? { ...l[0], total } : null;
      }
      case 'weaponTier': {
        if (!this.armes) return null;
        const l: Projet[] = [];
        this.armer(l);
        if (l[0]) return l[0];
        const id = { 2: 'arm.armes-fer', 3: 'arm.armes-cuir', 4: 'arm.armes-acier', 5: 'arm.armes-argent', 6: 'arm.armes-damas', 7: 'arm.armes-celestes', 1: '' }[g.tier];
        const c = sim.canBuyResearch(id);
        if (!c.ok && c.reason !== 'or') return null;
        return { nom: id, genre: '', prix: sim.researchCost(id), total: sim.researchCost(id), note: 0, agir: () => sim.buyResearch(id).ok };
      }
      case 'sites': {
        if (g.site === 'camp' || g.site === 'fort' || g.site === 'capitale') {
          const kind = { camp: SiteKind.Camp, fort: SiteKind.Fort, capitale: SiteKind.Capitale }[g.site];
          const s = this.gardesVus().filter((x) => x.kind === kind).sort((a, b) => this.tier(a) - this.tier(b))[0];
          const l: Projet[] = [];
          if (!s) this.explorer(l, 0);
          else if (this.paie) this.payer(l, s);
          return l[0] ?? null;
        }
        const l: Projet[] = [];
        this.explorer(l, 0);
        return l[0] ?? null;
      }
      default:
        return null; // missions et niveau du héros : viennent en jouant
    }
  }
}
