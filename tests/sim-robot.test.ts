/**
 * Mini-robot : joue 30 minutes de jeu en achetant ce qu'il peut (commerces et
 * leurs chaînes, améliorations, recherches, Autorité, cases). Il joue
 * honnêtement, avec la seule interface publique, et décide une fois par seconde.
 * Lancer avec ROBOT=1 pour voir sa courbe et ses achats.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, Terrain, TileFlag } from '../src/contracts';
import type { BuildingDef, GameSim } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, recomputeAll } from '../src/sim';

const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);

interface Point { min: number; orMin: number; cases: number; plafond: number; population: number; batiments: number; recherches: number; rang: number }
interface Partie { sim: GameSim; courbe: Point[]; attenteRobot: number; attentePossible: number; orMinimal: number; achats: number; journal: string[] }

class Robot {
  journal: string[] = [];
  achats = 0;
  constructor(readonly sim: GameSim) {}

  /** Cases possédées, dans l'ordre de la carte. */
  possedees(): number[] {
    if (this.connues.length !== this.sim.state.ownedCount) {
      const f = this.sim.state.tileFlags;
      this.connues = [];
      for (let i = 0; i < f.length; i++) if (f[i] & TileFlag.Owned) this.connues.push(i);
      this.acces.clear();
    }
    return this.connues;
  }
  private connues: number[] = [];
  private acces = new Map<number, number[]>();

  /** Cases à acheter avant de pouvoir poser ce bâtiment ([] : place libre ; null : terrain pas encore en vue). */
  detour(t: number): number[] | null {
    const cases = this.possedees();
    if (cases.some((i) => this.libre(t, i))) return [];
    let c = this.acces.get(t);
    if (!c) {
      const { world } = this.sim.state;
      c = this.chemin((j) => DATA.buildings[t].terrains.includes(world.terrain[j]) && world.siteAt[j] < 0);
      this.acces.set(t, c);
    }
    return c.length > 0 ? c : null;
  }
  libre(t: number, i: number): boolean {
    const r = this.sim.canBuild(t, i);
    return r.ok || r.reason === 'or';
  }

  /** Meilleure case possédée pour ce bâtiment, ou -1. Garde les gisements et l'espace : au plus fort multiplicateur. */
  place(t: number): number {
    let mieux = -1;
    let max = -1;
    for (const i of this.possedees()) {
      const r = this.sim.canBuild(t, i);
      if (!r.ok && r.reason !== 'or') continue;
      const m = this.sim.previewLocalMult(t, i);
      if (m > max) {
        max = m;
        mieux = i;
      }
    }
    return mieux;
  }

  /** Chemin le plus court de cases à acheter pour atteindre une case qui convient. */
  chemin(convient: (i: number) => boolean): number[] {
    const { tileFlags, world } = this.sim.state;
    const avant = new Map<number, number>();
    const file = [...this.possedees()];
    for (const i of file) avant.set(i, -1);
    for (let k = 0; k < file.length; k++) {
      const i = file[k];
      if (!(tileFlags[i] & TileFlag.Owned) && convient(i)) {
        const c: number[] = [];
        for (let j = i; j >= 0 && !(tileFlags[j] & TileFlag.Owned); j = avant.get(j)!) c.unshift(j);
        return c;
      }
      for (const j of [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE]) {
        if (avant.has(j) || !(tileFlags[j] & TileFlag.Revealed) || world.terrain[j] === Terrain.Mer || world.guardOf[j] >= 0) continue;
        avant.set(j, i);
        file.push(j);
      }
    }
    return [];
  }

  /** Bâtiments à poser pour rendre ce débit libre, avec leurs propres fournisseurs. null : impossible pour l'instant. */
  fournir(res: Res, besoin: number, prevu: Map<number, number>, profondeur = 0): number[] | null {
    const libre = this.sim.flows()[res].free - (prevu.get(res) ?? 0);
    prevu.set(res, (prevu.get(res) ?? 0) + besoin);
    let manque = besoin - libre;
    if (manque <= 1e-6) return [];
    const d = DATA.buildings.find((b) => (b.deposit === 0 || b.depositOptional) && b.produces.some((f) => f.res === res) && this.sim.isBuildingUnlocked(b.type));
    if (!d || profondeur > 5) return null;
    const l: number[] = [];
    const parUn = d.produces.find((f) => f.res === res)!.perMin * (1 + this.sim.effectSum('prodMult', d.id));
    while (manque > 1e-6) {
      for (const f of d.consumes) {
        const x = this.fournir(f.res, f.perMin, prevu, profondeur + 1);
        if (!x) return null;
        l.push(...x);
      }
      l.push(d.type);
      manque -= parUn;
      prevu.set(res, prevu.get(res)! - parUn);
    }
    return l;
  }

  /** Prix de la suite, détours compris ; Infinity si un terrain n'est pas encore en vue. */
  prix(types: number[]): number {
    const n = new Map<number, number>();
    let p = 0;
    for (const t of types) {
      if (!n.has(t)) {
        const c = this.detour(t);
        if (!c) return Infinity;
        for (const i of c) p += this.sim.tilePrice(i);
      }
      const deja = n.get(t) ?? 0;
      p += this.sim.buildCost(t) * (1 + DATA.buildings[t].countCostStep * deja);
      n.set(t, deja + 1);
    }
    return p;
  }

  /** Le meilleur projet : une suite d'actions, son prix et son rendement. */
  projet(): { nom: string; prix: number; note: number; agir: () => boolean } | null {
    const s = this.sim;
    const l: { nom: string; prix: number; note: number; agir: () => boolean }[] = [];
    const or = s.goldRate();
    const commerces = DATA.buildings.filter((d) => d.category === 'commerce' && s.isBuildingUnlocked(d.type));
    const besoins = (d: BuildingDef): number[] | null => {
      const prevu = new Map<number, number>();
      const tout: number[] = [];
      for (const f of d.consumes) {
        const x = this.fournir(f.res, f.perMin, prevu);
        if (!x) return null;
        tout.push(...x);
      }
      return tout;
    };
    for (const d of commerces) {
      const chaine = besoins(d);
      if (!chaine) continue;
      const suite = [...chaine, d.type];
      const prix = this.prix(suite);
      l.push({ nom: d.id, prix, note: d.goldPerMin / prix, agir: () => this.batir(suite[0]) });
    }
    const b = s.state.buildings;
    for (let id = 0; id < b.count; id++) {
      const d = DATA.buildings[b.type[id]];
      if (!d || d.category !== 'commerce') continue;
      const chaine = besoins(d);
      const prix = s.upgradeCost(id);
      if (!chaine || !Number.isFinite(prix)) continue;
      const total = prix + this.prix(chaine);
      l.push({ nom: `${d.id} +1`, prix: total, note: d.goldPerMin / total, agir: () => (chaine.length > 0 ? this.batir(chaine[0]) : s.upgrade(id).ok) });
    }
    for (const r of DATA.research) {
      const c = s.canBuyResearch(r.id);
      if (!c.ok && c.reason !== 'or') continue;
      let gain = 0.0008 * s.researchCost(r.id);
      for (const e of r.effects) {
        if (e.kind === 'goldMult') gain = e.value * (e.source === 'marches' ? or.marches : e.source === 'impots' ? or.impots : 0);
        if (e.kind === 'prodMult') gain = e.value * 0.15 * or.marches;
      }
      l.push({ nom: r.id, prix: s.researchCost(r.id), note: gain / s.researchCost(r.id), agir: () => s.buyResearch(r.id).ok });
    }
    // Autorité : utile tant qu'elle manque pour le rang suivant.
    const rang = s.nextRank();
    if (rang && rang.authority < rang.def.needAuthority) {
      const t = type('tour');
      const prevu = new Map<number, number>();
      const chaine = this.fournir(Res.Pierre, 3, prevu);
      if (chaine) {
        const suite = [...chaine, t];
        l.push({ nom: 'tour', prix: this.prix(suite), note: 1, agir: () => this.batir(suite[0]) });
      }
    }
    // Rendement d'abord, avec un malus pour ce qui se ferait trop attendre.
    const attente = (x: { prix: number }): number => Math.max(0, x.prix - s.state.gold) / Math.max(1, or.total);
    const note = (x: { prix: number; note: number }): number => x.note / (1 + attente(x) / 2);
    const possibles = l.filter((x) => Number.isFinite(x.prix));
    possibles.sort((x, y) => note(y) - note(x));
    return possibles[0] ?? null;
  }

  /** Pose un bâtiment, en achetant d'abord le chemin vers un terrain qui convient s'il le faut. */
  batir(t: number): boolean {
    const i = this.place(t);
    if (i >= 0) return this.sim.build(t, i).ok;
    const c = this.detour(t);
    return !!c && c.length > 0 && this.sim.buyTiles(c, true).ok;
  }

  /** Une décision par appel. Retourne vrai si quelque chose a été acheté. */
  jouer(): boolean {
    const s = this.sim;
    const p = this.projet();
    if (p && s.state.gold >= p.prix && p.agir()) {
      this.noter(p.nom);
      return true;
    }
    // En attendant un projet plus cher, une part du revenu agrandit le royaume.
    if (this.budgetCases < 40 || s.state.gold < 40) return false;
    const l = this.autour(Math.floor(Math.min(this.budgetCases, s.state.gold) / 14));
    const d = s.quoteTiles(l, true);
    if (d.tiles.length === 0 || !s.buyTiles(d.tiles, true).ok) return false;
    this.budgetCases -= d.totalCost;
    this.noter(`${d.tiles.length} cases`);
    return true;
  }
  /** Or mis de côté pour les cases (un tiers du revenu). */
  budgetCases = 0;

  /** Les n cases les moins chères au contact du royaume (villages et trésors d'abord). */
  autour(n: number): number[] {
    const { tileFlags, world } = this.sim.state;
    const l = new Set<number>();
    for (const i of this.possedees()) {
      for (const j of [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE]) if (!(tileFlags[j] & TileFlag.Owned) && this.sim.canBuyTile(j).ok) l.add(j);
    }
    const lieu = (j: number): number => (world.siteAt[j] >= 0 && world.sites[world.siteAt[j]].kind !== SiteKind.Camp ? 0.1 : 1);
    return [...l].sort((a, b) => this.sim.tilePrice(a) * lieu(a) - this.sim.tilePrice(b) * lieu(b)).slice(0, n);
  }

  noter(nom: string): void {
    this.achats++;
    this.journal.push(`${(this.sim.state.gameTime / 60).toFixed(1)} ${nom}`);
  }

  /** Existe-t-il un achat à portée de bourse ? (une case, un bâtiment utile, une recherche) */
  achatPossible(): boolean {
    const s = this.sim;
    if (this.autour(1).length > 0) return true;
    if (DATA.research.some((r) => s.canBuyResearch(r.id).ok)) return true;
    const cases = this.possedees();
    return DATA.buildings.some((d) => s.isBuildingUnlocked(d.type) && s.buildCost(d.type) <= s.state.gold && cases.some((i) => s.canBuild(d.type, i).ok));
  }
}

function jouer(minutes: number, sim: GameSim): Partie {
  const robot = new Robot(sim);
  const courbe: Point[] = [];
  let dernierAchat = 0;
  let dernierPossible = 0;
  let attenteRobot = 0;
  let attentePossible = 0;
  let orMinimal = Infinity;
  const s = sim.state;
  for (let t = 1; t <= minutes * 60; t++) {
    sim.advance(1, 1);
    robot.budgetCases += sim.goldRate().total / 180;
    // Un humain touche l'écran quelques fois par seconde au plus.
    let possible = false;
    for (let k = 0; k < 3; k++) {
      possible ||= robot.achatPossible();
      if (!robot.jouer()) break;
      dernierAchat = t;
    }
    if (possible) dernierPossible = t;
    attenteRobot = Math.max(attenteRobot, t - dernierAchat);
    attentePossible = Math.max(attentePossible, t - dernierPossible);
    orMinimal = Math.min(orMinimal, sim.goldRate().total);
    if ([1, 2, 5, 10, 15, 20, 25, 30].includes(t / 60)) {
      courbe.push({
        min: t / 60, orMin: Math.round(sim.goldRate().total), cases: s.ownedCount, plafond: s.tileCap, population: s.population,
        batiments: sim.summary().buildings, recherches: sim.researchCount(), rang: s.rank,
      });
    }
  }
  return { sim, courbe, attenteRobot, attentePossible, orMinimal, achats: robot.achats, journal: robot.journal };
}

describe('robot : 30 minutes de jeu', () => {
  let p: Partie;
  beforeAll(() => {
    const monde = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
    p = jouer(30, createGame(monde, DATA));
    if (process.env.ROBOT) {
      console.table(p.courbe);
      console.log({ attenteRobot: p.attenteRobot, attentePossible: p.attentePossible, orMinimal: p.orMinimal, achats: p.achats });
      console.log(p.journal.join(' | '));
    }
  }, 120_000);

  it('a toujours un achat possible en moins de 60 s', () => {
    expect(p.attentePossible).toBeLessThanOrEqual(60);
    expect(p.attenteRobot).toBeLessThanOrEqual(60);
    expect(p.achats).toBeGreaterThan(100);
  });

  it('garde un revenu positif et croissant', () => {
    expect(p.orMinimal).toBeGreaterThan(0);
    const or = p.courbe.map((c) => c.orMin);
    expect(or[or.length - 1]).toBeGreaterThan(or[0] * 3);
  });

  it('n’est jamais gêné par le plafond de cases', () => {
    for (const c of p.courbe) expect(c.cases).toBeLessThan(c.plafond * 0.8);
  });

  it('monte au rang Village et finit sans dérive des totaux', () => {
    expect(p.sim.state.rank).toBeGreaterThanOrEqual(1);
    expect(recomputeAll(p.sim)).toEqual([]);
  });
});
