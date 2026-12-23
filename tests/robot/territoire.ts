/**
 * Ce que le robot voit de la carte : ses cases rangées par usage, les gisements et
 * les lieux découverts, et des chemins d'achat vers eux. Tenu à jour par les
 * événements `tilesChanged`, jamais en regardant sous le brouillard.
 */
import { MAP_SIZE, SiteKind, SiteState, Terrain, TileFlag } from '../../src/contracts';
import type { BuildingDef, GameSim, Site } from '../../src/contracts';

export const N = MAP_SIZE;
export const X = (i: number): number => i % N;
export const Y = (i: number): number => (i / N) | 0;
export const dist = (a: number, b: number): number => Math.hypot(X(a) - X(b), Y(a) - Y(b));
export const caseDe = (s: { x: number; y: number }): number => s.y * N + s.x;

export class Territoire {
  readonly depart: number;
  readonly masse: number;
  /** Cases possédées sur la terre du château, par terrain (celles qui servent encore). */
  readonly parTerrain: number[][] = Array.from({ length: 11 }, () => []);
  /** Cases possédées au bord d'une eau, d'une eau navigable, de la mer. */
  readonly bordEau: number[] = [];
  readonly bordNav: number[] = [];
  readonly bordMer: number[] = [];
  /** Gisements possédés, et découverts mais pas encore à nous, par genre. */
  readonly gisements: number[][] = Array.from({ length: 10 }, () => []);
  readonly gisementsVus: number[][] = Array.from({ length: 10 }, () => []);
  /** Cases vues, pas à nous, sur la terre du château, par terrain (échantillon). */
  readonly vus: number[][] = Array.from({ length: 11 }, () => []);
  readonly merVue: number[] = [];
  /** Dernières cases achetées : la frontière récente. */
  recentes: number[] = [];
  /** Réservé : une ligne sur trois pour les routes, et l'anneau du rempart. */
  readonly anneau = new Set<number>();
  readonly anneauListe: number[] = [];
  private readonly connu = new Uint8Array(N * N);
  private rect = { x0: 0, y0: 0, x1: N - 1, y1: N - 1 };
  private sale = true;
  version = 0;

  constructor(readonly sim: GameSim) {
    const w = sim.state.world;
    this.depart = w.startY * N + w.startX;
    this.masse = w.landmass[this.depart];
    const R = 4;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== R) continue;
      this.anneau.add(this.depart + y * N + x);
    }
    this.anneauListe.push(...this.anneau);
    sim.on('tilesChanged', (r) => {
      const a = this.rect;
      if (!this.sale) Object.assign(a, r);
      else {
        a.x0 = Math.min(a.x0, r.x0);
        a.y0 = Math.min(a.y0, r.y0);
        a.x1 = Math.max(a.x1, r.x1);
        a.y1 = Math.max(a.y1, r.y1);
      }
      this.sale = true;
    });
  }

  touche(i: number, genre: 'eau' | 'nav' | 'mer'): boolean {
    const { terrain } = this.sim.state.world;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = X(i) + dx;
      const y = Y(i) + dy;
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const t = terrain[y * N + x];
      if (t === Terrain.Mer) return true;
      if (genre !== 'mer' && (t === Terrain.Lac || t === Terrain.Fleuve)) return true;
      if (genre === 'eau' && t === Terrain.Riviere) return true;
    }
    return false;
  }

  synchroniser(): void {
    if (!this.sale) return;
    this.sale = false;
    this.version++;
    const { tileFlags, world } = this.sim.state;
    const { x0, y0, x1, y1 } = this.rect;
    const neuves: number[] = [];
    for (let y = y0; y <= y1; y++) for (let i = y * N + x0, fin = y * N + x1; i <= fin; i++) {
      const f = tileFlags[i] & 3;
      if (f === this.connu[i]) continue;
      const avant = this.connu[i];
      this.connu[i] = f;
      const t = world.terrain[i];
      const ici = world.landmass[i] === this.masse;
      if (f & TileFlag.Owned && !(avant & TileFlag.Owned)) {
        neuves.push(i);
        if (world.deposit[i]) this.gisements[world.deposit[i]].push(i);
        if (!ici) continue;
        if (!this.reservee(i)) this.parTerrain[t].push(i);
        if (this.touche(i, 'eau')) {
          this.bordEau.push(i);
          if (this.touche(i, 'nav')) this.bordNav.push(i);
          if (this.touche(i, 'mer')) this.bordMer.push(i);
        }
      } else if (f & TileFlag.Revealed && !(avant & TileFlag.Revealed)) {
        if (t === Terrain.Mer) continue;
        if (world.deposit[i]) this.gisementsVus[world.deposit[i]].push(i);
        if (!ici) continue;
        if (this.vus[t].length < 4000) this.vus[t].push(i);
        if (this.merVue.length < 6000 && this.touche(i, 'mer')) this.merVue.push(i);
      }
    }
    if (neuves.length > 0) {
      // Au plus près du château d'abord : le royaume se bâtit de l'intérieur.
      if (neuves.length > 1) for (const l of this.parTerrain) if (l.length > 1 && l.length < 3000) l.sort((a, b) => dist(a, this.depart) - dist(b, this.depart));
      this.recentes = neuves.length > 400 ? neuves.filter((_, k) => k % Math.ceil(neuves.length / 400) === 0) : [...neuves, ...this.recentes].slice(0, 400);
    }
  }

  possede(i: number): boolean {
    return (this.sim.state.tileFlags[i] & TileFlag.Owned) !== 0;
  }
  vu(i: number): boolean {
    return (this.sim.state.tileFlags[i] & TileFlag.Revealed) !== 0;
  }
  garde(i: number): boolean {
    const g = this.sim.state.world.guardOf[i];
    return g >= 0 && this.sim.state.siteState[g] < SiteState.Acquis;
  }
  /** Libre pour un bâtiment ordinaire : ni bâti, ni route, ni lieu, ni réserve. */
  libre(i: number, reserve = true): boolean {
    const { buildingAt, tileFlags, world } = this.sim.state;
    if (buildingAt[i] >= 0 || tileFlags[i] & TileFlag.Road) return false;
    const s = world.siteAt[i];
    if (s >= 0 && world.sites[s].kind !== SiteKind.Cratere && world.sites[s].kind !== SiteKind.Tresor) return false;
    return !reserve || !this.reservee(i);
  }
  reservee(i: number): boolean {
    return (Y(i) - Y(this.depart) + 3 * N) % 3 === 0 || this.anneau.has(i);
  }

  /** Cases à acheter pour rejoindre une case découverte, dans l'ordre ; null si rien n'y mène. */
  chemin(cible: number, max = 45, brouillard = false): number[] | null {
    if (this.possede(cible)) return [];
    const { world, tileFlags } = this.sim.state;
    if (world.terrain[cible] === Terrain.Mer || this.garde(cible)) return null;
    const avant = new Map<number, number>([[cible, -1]]);
    let file = [cible];
    for (let d = 0; d < max && file.length > 0; d++) {
      const suite: number[] = [];
      for (const i of file) {
        const x = X(i);
        for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
          if (j < 0 || j >= N * N || avant.has(j)) continue;
          if (tileFlags[j] & TileFlag.Owned) {
            const l: number[] = [];
            for (let k = i; k >= 0; k = avant.get(k)!) l.push(k);
            return l;
          }
          if (world.terrain[j] === Terrain.Mer || this.garde(j) || (!brouillard && !(tileFlags[j] & TileFlag.Revealed))) continue;
          avant.set(j, i);
          suite.push(j);
        }
      }
      file = suite;
    }
    return null;
  }

  /** La case découverte la plus proche du château qui convient, dans une liste (nettoyée au passage). */
  plusProche(l: number[], convient: (i: number) => boolean, de = this.depart): number {
    let mieux = -1;
    let min = Infinity;
    let k = 0;
    for (const i of l) {
      if (this.possede(i)) continue;
      l[k++] = i;
      const d = dist(i, de);
      if (d < min && !this.garde(i) && convient(i)) {
        min = d;
        mieux = i;
      }
    }
    l.length = k;
    return mieux;
  }

  /** Cases possédées qui conviennent à ce type de bâtiment, `max` au plus, les plus centrales d'abord. */
  candidates(d: BuildingDef, max: number): number[] {
    const r: number[] = [];
    const puiser = (l: number[]): void => {
      let k = 0;
      for (let n = 0; n < l.length; n++) {
        const i = l[n];
        // Bâtie, pavée ou occupée : elle ne resservira pas.
        if (!this.libre(i, false)) continue;
        l[k++] = i;
        if (!r.includes(i) && convient(i)) r.push(i);
        if (r.length >= max) {
          while (++n < l.length) l[k++] = l[n];
          break;
        }
      }
      l.length = k;
    };
    const convient = (i: number): boolean => {
      const c = this.sim.canBuild(d.type, i);
      return c.ok || c.reason === 'or';
    };
    if (d.deposit) puiser(this.gisements[d.deposit]);
    if (d.deposit && !d.depositOptional) return r;
    if (d.needsNavigable) puiser(this.bordMer), puiser(this.bordNav);
    else if (d.needsWater) puiser(this.bordEau);
    // Le terrain le plus abondant d’abord : la forêt et la colline rares restent à qui en a besoin.
    else for (const t of [...d.terrains].sort((a, b) => this.parTerrain[b].length - this.parTerrain[a].length)) puiser(this.parTerrain[t]);
    return r;
  }

  /** Le lieu est-il en vue et encore à prendre ? */
  aPrendre(s: Site): boolean {
    return this.sim.state.siteState[s.id] === SiteState.Vu;
  }
}
