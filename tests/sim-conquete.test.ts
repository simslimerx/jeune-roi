/**
 * Conquérant : une partie entière, du château au couronnement puis une Ère, sur
 * trois mondes. L'or est donné par la triche (on ne teste pas ici l'attente), tout
 * le reste est joué pour de vrai : débits, Population, rangs, recherches, formation, trajets,
 * batailles (résolveur simple, sans victoire automatique).
 * CONQUETE=1 affiche le journal.
 */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, SiteState, Terrain, TileFlag, UNIT_IDS } from '../src/contracts';
import type { BattleArmy, GameSim, Site, Troops, UnitId, WeaponTier, WorldConfig } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld, spawnEra } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';

const B = DATA.balance;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const compte = (t: Troops): number => t.reduce((a, n) => a + n, 0);
const caseDe = (s: { x: number; y: number }): number => s.y * MAP_SIZE + s.x;
const heures = (s: number): string => `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`;

class Conquerant {
  readonly journal: string[] = [];
  readonly depart: number;
  constructor(readonly s: GameSim) {
    this.depart = s.state.world.startY * MAP_SIZE + s.state.world.startX;
    s.enableCheats();
    s.cheatAddGold(1e15);
  }
  noter(texte: string): void {
    this.journal.push(`${heures(this.s.state.gameTime)}  ${texte}`);
  }
  dist(a: number, b = this.depart): number {
    return Math.hypot((a % MAP_SIZE) - (b % MAP_SIZE), Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));
  }
  possede(i: number): boolean {
    return (this.s.state.tileFlags[i] & TileFlag.Owned) !== 0;
  }

  // ── Bâtir ──
  private cases: number[] = [];
  private curseurs = new Map<number, number>();
  /** Pose un bâtiment au plus près du château, puis le monte au maximum. */
  poser(t: number, niveau = 99): number {
    const n = this.s.state.ownedCount;
    if (n !== this.cases.length) {
      this.cases = [];
      const f = this.s.state.tileFlags;
      for (let i = 0; i < f.length; i++) if (f[i] & TileFlag.Owned) this.cases.push(i);
      this.cases.sort((a, b) => this.dist(a) - this.dist(b) || a - b);
      this.curseurs.clear();
    }
    for (let k = this.curseurs.get(t) ?? 0; k < this.cases.length; k++) {
      const i = this.cases[k];
      // Une colonne et une ligne sur 5 restent libres pour les routes.
      if (i % MAP_SIZE % 5 === 0 || Math.floor(i / MAP_SIZE) % 5 === 0) continue;
      const r = this.s.build(t, i);
      if (r.ok) {
        this.curseurs.set(t, k + 1);
        for (let l = 1; l < niveau; l++) if (!this.s.upgrade(r.id).ok) break;
        return r.id;
      }
      if (r.reason === 'population' || r.reason === 'verrouille' || r.reason === 'limite') return -1;
    }
    this.curseurs.set(t, this.cases.length);
    return -1;
  }
  libre(res: Res): number {
    return this.s.flows()[res].free;
  }
  /** Bâtit des chaînes jusqu'à laisser ce débit libre. */
  debit(res: Res, voulu: number, profondeur = 0): boolean {
    if (profondeur > 7) return false;
    for (let garde = 0; this.libre(res) < voulu; garde++) {
      if (garde > 600) return false;
      const defs = DATA.buildings.filter((d) => d.produces.some((f) => f.res === res) && this.s.isBuildingUnlocked(d.type));
      let pose = false;
      for (const d of defs) {
        const L = this.s.maxLevel(d.type);
        if (!d.consumes.every((f) => this.debit(f.res, f.perMin * L, profondeur + 1))) continue;
        if (this.poser(d.type) >= 0 || (this.prospecter(d) && this.poser(d.type) >= 0)) {
          pose = true;
          break;
        }
      }
      if (!pose) return false;
    }
    return true;
  }
  /** Va chercher le terrain (ou le gisement) qui manque à ce bâtiment, le plus proche. */
  private vaines = new Set<number>();
  prospecter(d: (typeof DATA.buildings)[number]): boolean {
    const { world } = this.s.state;
    if (this.vaines.has(d.type)) return false;
    this.vaines.add(d.type); // pas de prospection dans une prospection du même genre
    const bon = (i: number): boolean => !this.possede(i) && d.terrains.includes(world.terrain[i]) && (d.deposit === 0 || d.depositOptional || world.deposit[i] === d.deposit);
    let but = -1;
    const ok = this.couloir((i) => bon(i) && (but = i) >= 0);
    if (ok) {
      this.vaines.delete(d.type);
      const l: number[] = [];
      for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) l.push(but + y * MAP_SIZE + x);
      this.s.buyTiles(l);
    }
    return ok;
  }
  recherches(): void {
    for (let encore = true; encore; ) {
      encore = false;
      for (const r of DATA.research) if (this.s.buyResearch(r.id).ok) encore = true;
    }
  }

  // ── S'étendre ──
  paliers(d: number): boolean {
    return B.regionGates.filter((g) => g.minDist < d).every((g) => g.needs.every((f) => this.debit(f.res, f.perMin * 1.05)));
  }
  /** Achète un disque autour du château. */
  disque(r: number): void {
    const { startX, startY } = this.s.state.world;
    const l: number[] = [];
    for (let y = Math.max(0, startY - r); y <= Math.min(MAP_SIZE - 1, startY + r); y++) for (let x = Math.max(0, startX - r); x <= Math.min(MAP_SIZE - 1, startX + r); x++) {
      if ((x - startX) ** 2 + (y - startY) ** 2 <= r * r) l.push(y * MAP_SIZE + x);
    }
    this.s.buyTiles(l);
  }
  /** Couloir le plus court de nos cases vers une case qui convient. */
  couloir(convient: (i: number) => boolean): boolean {
    const { world, siteState } = this.s.state;
    const avant = new Int32Array(MAP_SIZE * MAP_SIZE).fill(-2);
    const file: number[] = [];
    for (let i = 0; i < avant.length; i++) if (this.possede(i)) {
      avant[i] = -1;
      file.push(i);
    }
    for (let k = 0; k < file.length; k++) {
      const i = file[k];
      if (convient(i)) {
        const l: number[] = [];
        for (let j = i; j >= 0 && !this.possede(j); j = avant[j]) l.unshift(j);
        if (l.length === 0) return true;
        this.paliers(Math.max(...l.map((j) => this.dist(j))) + 1);
        const r = this.s.buyTiles(l);
        return r.ok && r.bought === l.length;
      }
      const x = i % MAP_SIZE;
      for (const j of [i - MAP_SIZE, i + MAP_SIZE, x > 0 ? i - 1 : -1, x < MAP_SIZE - 1 ? i + 1 : -1]) {
        if (j < 0 || j >= avant.length || avant[j] !== -2 || world.terrain[j] === Terrain.Mer) continue;
        const g = world.guardOf[j];
        if (g >= 0 && siteState[g] < SiteState.Acquis) continue;
        avant[j] = i;
        file.push(j);
      }
    }
    return false;
  }
  population(p: number): void {
    for (let k = 0; this.s.state.population < p && k < 2000; k++) if (this.poser(type(k % 3 ? 'scierie' : 'ferme')) < 0 && this.poser(type('scierie')) < 0) break;
  }
  autorite(a: number): void {
    for (let k = 0; this.s.state.authorityScore < a && k < 300; k++) {
      const id = ['manoir', 'eglise', 'tour'].find((x) => this.s.isBuildingUnlocked(type(x)))!;
      if (this.poser(type(id)) < 0 && this.poser(type('tour')) < 0) break;
    }
  }
  villages(n: number): void {
    const { world, siteState } = this.s.state;
    const l = world.sites.filter((v) => v.kind === SiteKind.Village && !v.island).sort((a, b) => this.dist(caseDe(a)) - this.dist(caseDe(b)));
    for (const v of l) {
      if (this.s.connectedVillages() >= n) return;
      if (siteState[v.id] < SiteState.Acquis && !this.couloir((i) => i === caseDe(v))) continue;
      const r = this.s.routeRoad(this.depart, caseDe(v), 1);
      if (r && r.tiles.length) this.s.buildRoad(r.tiles, 1);
    }
  }
  /** Remplit les conditions du rang voulu, une par une. */
  monter(rang: number): void {
    let r = 14;
    for (let k = 0; this.s.state.rank < rang && k < 60; k++) {
      const { def } = this.s.nextRank()!;
      this.recherches();
      this.population(Math.max(def.needPopulation, def.needTiles / 8));
      while (this.s.state.ownedCount < def.needTiles * 1.02 && r < 340) {
        this.paliers(r + 1);
        this.disque(r);
        r += 4;
      }
      this.autorite(def.needAuthority);
      this.villages(def.needVillages);
    }
    expect(this.s.state.rank, 'rang atteint').toBeGreaterThanOrEqual(rang);
    this.recherches();
    this.noter(`rang ${DATA.ranks[this.s.state.rank].key} : ${this.s.state.ownedCount} cases, Population ${this.s.state.population}, ${noyau(this.s).nbBatiments} bâtiments`);
  }

  // ── Armée ──
  /** Composition d'une garnison pour ce nombre de places. */
  composer(places: number): Troops {
    const u = this.s.unlockedUnits();
    const armes = B.weaponTiers[this.s.weaponTier().tier - 1].units;
    const part: Partial<Record<UnitId, number>> = u.includes('siege') && !armes
      ? { epeiste: 0.42, archer: 0.28, lancier: 0.18, siege: 0.12 }
      : { lancier: 0.55, archer: 0.45 };
    return UNIT_IDS.map((id) => Math.floor((places * (part[id] ?? 0)) / DATA.units[id].size));
  }
  /** Bâtit de quoi entretenir n soldats de plus au niveau d'armes choisi. */
  entretenir(n: number, tier: number): boolean {
    const d = B.weaponTiers[tier - 1];
    const k = n / 100;
    const f = Math.max(0.1, 1 + this.s.effectSum('armyUpkeep'));
    return this.debit(Res.Pain, 13 * k * f) && this.debit(Res.Planches, 3 * k * f) && (d.vivresPer100 === 0 || this.debit(Res.Vivres, d.vivresPer100 * k * f)) && d.upkeep.every((x) => this.debit(x.res, x.perMin * k * f));
  }
  /** Le meilleur niveau d'armes que l'économie peut porter pour n soldats. */
  armer(n: number): void {
    for (let t = 5; t >= 2; t--) {
      if (!this.s.hasUnlock(`armes:${t}`) || !this.entretenir(n, t)) continue;
      expect(this.s.setWeaponTier(t as WeaponTier).ok).toBe(true);
      return;
    }
  }
  casernes(n: number): void {
    const b = this.s.state.buildings;
    for (const lieu of ['caserne', 'camp-de-tir', 'atelier-de-siege']) {
      let deja = 0;
      for (let id = 0; id < b.count; id++) if (b.type[id] === type(lieu)) deja++;
      if (!this.s.isBuildingUnlocked(type(lieu))) continue;
      this.debit(Res.Planches, 20 * n);
      this.debit(Res.Outils, lieu === 'atelier-de-siege' ? 20 * n : 0);
      for (; deja < n; deja++) this.poser(type(lieu));
    }
  }
  places(): number {
    return this.s.garrisons().reduce((a, g) => a + g.capacity, 0);
  }
  /** Agrandit les camps jusqu'à loger ce nombre de places. */
  loger(places: number): void {
    const chateau = this.s.state.buildingAt[this.depart];
    for (let k = 0; this.places() < places && k < 80; k++) {
      if (this.s.upgrade(chateau).ok) continue;
      if (this.s.kingdomSize().camps.used >= this.s.kingdomSize().camps.max) this.population(this.s.state.population + 300);
      if (this.poser(type('camp')) < 0) this.population(this.s.state.population + 300);
    }
  }
  /** Forme ce qui manque pour que chaque garnison ait sa composition (`max` places au plus). */
  former(ids: number[], max = Infinity): void {
    const b = this.s.state.buildings;
    for (let tour = 0; tour < 4000; tour++) {
      let manque = false;
      for (const g of this.s.garrisons()) {
        if (!ids.includes(g.id)) continue;
        const voulu = this.composer(Math.min(g.capacity, max));
        UNIT_IDS.forEach((u, k) => {
          const enRoute = this.s.trainQueue().filter((o) => o.garrisonId === g.id && o.unit === u).reduce((a, o) => a + o.count - o.done, 0);
          const n = voulu[k] - g.troops[k] - g.wounded[k] - enRoute;
          if (g.troops[k] + g.wounded[k] < voulu[k]) manque = true;
          if (n <= 0) return;
          // La caserne la moins chargée.
          const file = this.s.trainQueue();
          let choix = -1;
          let charge = Infinity;
          for (let id = 0; id < b.count; id++) {
            if (DATA.buildings[b.type[id]]?.military !== DATA.units[u].trainedIn) continue;
            const c = file.filter((o) => o.buildingId === id).length / b.level[id];
            if (c < charge) {
              charge = c;
              choix = id;
            }
          }
          const r = this.s.train(choix, u, Math.min(n, 40), g.id);
          if (!r.ok && r.reason === 'population') this.population(this.s.state.population + 400);
        });
      }
      if (!manque) return;
      this.s.advance(10, 10);
    }
    throw new Error('formation sans fin');
  }
  chance(site: Site, ids: number[], places: (c: number) => number): number {
    const armees: BattleArmy[] = this.s.garrisons().filter((g) => ids.includes(g.id)).map((g) => ({ garrisonId: g.id, campId: g.campId, name: '', troops: this.composer(places(g.capacity)), hero: false }));
    return this.s.estimateBattle({ kind: 'site', siteId: site.id }, armees, false)!.winChance;
  }
  approcher(site: Site): void {
    const { siteState, tileFlags } = this.s.state;
    const port = (): boolean => (tileFlags[caseDe(site)] & TileFlag.Revealed) !== 0 && siteState[site.id] >= SiteState.Vu;
    if (port()) return;
    const cible = caseDe(site);
    if (!site.island) this.couloir((i) => this.dist(i, cible) <= site.guardRadius + 3);
    if (!port()) this.naviguer(cible);
    if (!port()) this.debarquer(site, port);
    expect(port(), `lieu ${site.id} en vue`).toBe(true);
  }
  /** Tête de pont sur l'île, puis un couloir jusqu'à voir le lieu. */
  debarquer(site: Site, vu: () => boolean): void {
    const { world, tileFlags, buildings: b } = this.s.state;
    const cible = caseDe(site);
    const l: number[] = [];
    for (let i = 0; i < tileFlags.length; i++) {
      if (world.landmass[i] === world.landmass[cible] && world.terrain[i] === Terrain.Cote && tileFlags[i] & TileFlag.Revealed && world.guardOf[i] < 0) l.push(i);
    }
    l.sort((x, y) => this.dist(x, cible) - this.dist(y, cible));
    for (let id = 0; id < b.count; id++) {
      if (b.type[id] !== type('port') || this.s.portFreeRoutes(id) === 0) continue;
      for (const i of l.slice(0, 40)) {
        if (!this.s.openSeaRoute(id, i, 'marchand').ok) continue;
        this.paliers(this.dist(i) + 1);
        if (this.s.buyTiles([i]).ok) this.couloir((j) => this.dist(j, cible) <= site.guardRadius + 3);
        if (vu()) {
          this.noter(`débarquement sur l'île : ${this.s.summary().islands} île(s) colonisée(s)`);
          return;
        }
        break;
      }
    }
  }
  /** Un port sur le rivage du continent le plus proche de la cible, avec un chantier au maximum. */
  naviguer(cible: number): void {
    const { world } = this.s.state;
    const bord = (i: number, eau: Set<number>): boolean => {
      for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if (eau.has(world.waterBody[i + dy * MAP_SIZE + dx])) return true;
      return false;
    };
    const masse = world.landmass[cible];
    const cotes: number[] = [];
    const eau = new Set<number>();
    for (let i = MAP_SIZE; i < MAP_SIZE * (MAP_SIZE - 1); i++) {
      if (world.terrain[i] !== Terrain.Mer) continue;
      for (const j of [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE]) if (world.landmass[j] === masse) eau.add(world.waterBody[i]);
    }
    const permis = DATA.buildings[type('port')].terrains;
    for (let i = MAP_SIZE + 1; i < MAP_SIZE * (MAP_SIZE - 1) - 1; i++) {
      if (world.landmass[i] === world.landmass[this.depart] && permis.includes(world.terrain[i]) && world.guardOf[i] < 0 && world.siteAt[i] < 0 && bord(i, eau)) cotes.push(i);
    }
    cotes.sort((a, b) => this.dist(a, cible) - this.dist(b, cible));
    if (this.s.unlockedShips().length < 3) {
      this.debit(Res.Planches, 60);
      this.debit(Res.Etoffe, 30);
      if (this.couloir((i) => cotes.includes(i))) {
        const c = cotes.find((i) => this.possede(i) && this.s.canBuild(type('chantier'), i).ok);
        if (c !== undefined) this.s.build(type('chantier'), c);
      }
    }
    for (const c of cotes.slice(0, 60)) {
      this.debit(Res.Planches, 30);
      if (!this.couloir((i) => i === c)) continue;
      if (this.s.build(type('port'), c).ok) return;
    }
  }

  /** Prend un lieu par les armes ; retourne le nombre de soldats envoyés. */
  prendre(site: Site): number {
    this.approcher(site);
    const cible = { kind: 'site', siteId: site.id } as const;
    const terre = this.s.state.world.landmass[caseDe(site)] === this.s.state.world.landmass[this.depart];
    let bord = Infinity;
    if (!terre) {
      if (!this.s.unlockedShips().includes('guerre')) this.naviguer(caseDe(site));
      bord = Math.floor(DATA.ships.guerre.troops * (1 + this.s.effectSum('shipTroops')));
    }
    const places = (c: number): number => Math.min(c, bord);
    for (let essai = 0; essai < 12; essai++) {
      // Le moins de garnisons possible pour une victoire presque sûre.
      const tous = this.s.garrisons().sort((a, b) => b.capacity - a.capacity).map((g) => g.id);
      let n = 1;
      while (n <= tous.length && this.chance(site, tous.slice(0, n), places) < 0.849) n++;
      if (n > tous.length) {
        this.loger(this.places() * 1.35 + 400);
        this.armer(this.places() * 0.8);
        continue;
      }
      const ids = tous.slice(0, n);
      if (!terre) for (const g of this.s.garrisons()) if (ids.includes(g.id) && compte(g.troops) > 0 && g.used > bord) this.s.dismiss(g.id, g.troops);
      this.former(ids, bord);
      this.entretenir(0, this.s.weaponTier().tier);
      for (const f of this.s.armyStatus().upkeep) this.debit(f.res, 0);
      const envoi = this.s.sendMission('attaque', ids, cible);
      if (!envoi.ok) throw new Error(`mission vers ${site.id} : ${envoi.reason}`);
      while (this.s.missions().some((m) => m.state === 'aller')) this.s.advance(20, 20);
      const envoyes = compte(this.s.missions().reduce((t, m) => t.map((v, k) => v + m.troops[k]), [0, 0, 0, 0, 0, 0]));
      const r = this.s.autoAssault(cible);
      if (!r.ok) throw new Error(r.reason);
      while (this.s.missions().length > 0) this.s.advance(20, 20);
      if (r.report.victory) return envoyes;
    }
    throw new Error(`lieu ${site.id} (tier ${site.tier}) imprenable`);
  }
  restants(kind: SiteKind): Site[] {
    const { world, siteState } = this.s.state;
    return world.sites.filter((x) => x.kind === kind && siteState[x.id] < SiteState.Acquis).sort((a, b) => a.tier - b.tier || this.dist(caseDe(a)) - this.dist(caseDe(b)));
  }
}

const jouer = (config: WorldConfig): Conquerant => new Conquerant(createGame(generateWorld(config), DATA, undefined, { spawnEra }));
const montrer = (c: Conquerant): void => {
  if (process.env.CONQUETE) console.log(c.journal.join('\n'));
};

const MONDES: [string, WorldConfig][] = [
  ['8 capitales', { seed: 42, villages: 400, camps: 60, capitals: 8 }],
  ['1 capitale', { seed: 7, villages: 50, camps: 60, capitals: 1 }],
  ['20 capitales', { seed: 2024, villages: 300, camps: 140, capitals: 20 }],
];

describe('du château au couronnement, par les armes', () => {
  it.each(MONDES)('%s', (_, config) => {
    const c = jouer(config);
    const { s } = c;
    try {
      // 1. La milice au bois : espionner, puis prendre un camp facile.
      c.monter(1);
      const camp = c.restants(SiteKind.Camp).filter((x) => !x.island && x.tier <= 2).sort((a, b) => c.dist(caseDe(a)) - c.dist(caseDe(b)))[0];
      c.approcher(camp);
      c.casernes(1);
      const tir = noyau(s).etat.buildings.type.indexOf(type('camp-de-tir'));
      expect(c.debit(Res.Pain, 15) && c.debit(Res.ArmesBois, 12)).toBe(true);
      expect(s.train(tir, 'eclaireur', 10, 1).ok).toBe(true);
      s.advance(60, 60);
      const cible = { kind: 'site', siteId: camp.id } as const;
      for (let k = 0; k < 8 && !s.siteIntel(camp.id); k++) {
        if (compte(s.garrisons()[0].troops) === 0) s.train(tir, 'eclaireur', 10, 1);
        while (s.trainQueue().length) s.advance(5, 5);
        expect(s.sendMission('espionnage', [1], cible).ok).toBe(true);
        while (s.missions().length) s.advance(10, 10);
      }
      expect(s.siteIntel(camp.id)).not.toBeNull();
      c.noter(`camp de tier ${camp.tier} espionné : ${compte(s.siteIntel(camp.id)!.troops)} défenseurs`);
      s.dismiss(1, s.garrisons()[0].troops);
      expect(s.weaponTier().tier).toBe(1);
      c.noter(`camp de tier ${camp.tier} pris avec ${c.prendre(camp)} miliciens`);

      // 2. Monter en puissance, puis un fort, une capitale par terre, toutes les autres.
      c.monter(4);
      c.casernes(8);
      for (let k = 0; k < 6; k++) c.poser(type('infirmerie'));
      c.loger(2500);
      c.armer(2500);
      const fort = c.restants(SiteKind.Fort).filter((x) => !x.island)[0];
      c.noter(`fort de tier ${fort.tier} pris avec ${c.prendre(fort)} soldats, armes ${s.weaponTier().tier}`);
      const capitales = c.restants(SiteKind.Capitale).sort((a, b) => Number(a.island) - Number(b.island));
      expect(capitales).toHaveLength(config.capitals);
      for (const k of capitales) {
        const n = c.prendre(k);
        c.noter(`capitale de tier ${k.tier}${k.island ? ' (île)' : ''} prise avec ${n} soldats, armes ${s.weaponTier().tier}, héros niveau ${s.hero().level}`);
      }
      expect(s.state.crowned).toBe(true);
      expect(s.state.capitalsSubdued).toBe(config.capitals);
      c.noter('COURONNEMENT');
      expect(recomputeAll(s)).toEqual([]);

      // 3. Une Ère.
      const e = s.startEra();
      if (!e.ok) throw new Error(e.reason);
      const rivales = e.siteIds.map((id) => s.state.world.sites[id]).filter((x) => x.kind === SiteKind.Capitale);
      c.noter(`Ère 1 : ${rivales.length} capitale(s), tier ${rivales.map((x) => x.tier).join()} + ${DATA.eras[0].tierBonus}`);
      for (const k of rivales) c.noter(`capitale d'Ère prise avec ${c.prendre(k)} soldats, armes ${s.weaponTier().tier}`);
      expect(s.eraStatus()).toMatchObject({ era: 1, remainingInEra: 0 });
      expect(s.summary().eras).toBe(1);
      expect(s.state.cheat.autoWin).toBe(false);
      expect(recomputeAll(s)).toEqual([]);
    } finally {
      montrer(c);
    }
  }, 600_000);
});

describe('du château au couronnement, sans aucune bataille', () => {
  it('tout contre de l’or', () => {
    const c = jouer(MONDES[0][1]);
    const { s } = c;
    try {
      c.monter(4);
      let depense = 0;
      for (const k of [...c.restants(SiteKind.Camp).filter((x) => !x.island).slice(0, 3), ...c.restants(SiteKind.Fort).filter((x) => !x.island).slice(0, 2), ...c.restants(SiteKind.Capitale)]) {
        c.approcher(k);
        const prix = s.bribeCost(k.id);
        if (!s.reachSite(k.id).via && !k.island) c.couloir((i) => [i - 1, i + 1, i - MAP_SIZE, i + MAP_SIZE].some((j) => s.state.world.guardOf[j] === k.id));
        if (!s.reachSite(k.id).via) c.naviguer(caseDe(k));
        expect(s.reachSite(k.id).via, `lieu ${k.id}`).not.toBeNull();
        expect(s.bribeSite(k.id)).toEqual({ ok: true });
        depense += prix;
        c.noter(`${['', 'camp', 'fort', 'capitale'][k.kind]} de tier ${k.tier}${k.island ? ' (île)' : ''} soumis pour ${Math.round(prix).toLocaleString('fr')} or`);
      }
      c.noter(`COURONNEMENT, ${Math.round(depense).toLocaleString('fr')} or en soumissions`);
      expect(s.state.crowned).toBe(true);
      expect(s.summary()).toMatchObject({ battlesWon: 0, battlesLost: 0, capitals: 8 });
      expect(recomputeAll(s)).toEqual([]);
    } finally {
      montrer(c);
    }
  }, 600_000);
});
