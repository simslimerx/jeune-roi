/** Contenu des couches de sprites : bâtiments, lieux, bateaux. */
import {
  MAP_SIZE, SiteKind, SiteState, TileFlag,
  type ArtApi, type GameSim, type GameState, type Mission, type SeaRoute, type WorldData,
} from '../../contracts';
import type { AtlasCarte } from './atlas';
import { GENRE } from './shaders';
import type { CoucheSprites } from './sprites';

const VOISINS: readonly [bit: number, dx: number, dy: number][] = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];

const N = MAP_SIZE;

const CLE_LIEU = ['village', 'camp', 'fort', 'capitale', 'legende', 'tresor', 'cratere'] as const;

/** Apparence par genre de lieu : taille en cases, minimum en px CSS de loin puis de près, couleur du point. */
const STYLE_LIEU: Record<SiteKind, { taille: number; loin: number; pres: number; couleur: number; ordre: number }> = {
  [SiteKind.Village]: { taille: 1.25, loin: 2.8, pres: 13, couleur: 0xf6e7bd, ordre: 0 },
  [SiteKind.Tresor]: { taille: 1.1, loin: 4, pres: 14, couleur: 0xffcf33, ordre: 1 },
  [SiteKind.Legende]: { taille: 1.6, loin: 4.6, pres: 17, couleur: 0x7fe0d0, ordre: 2 },
  [SiteKind.Camp]: { taille: 1.5, loin: 3.8, pres: 16, couleur: 0xe0572e, ordre: 3 },
  [SiteKind.Fort]: { taille: 2, loin: 5, pres: 20, couleur: 0x8f2f3f, ordre: 4 },
  [SiteKind.Cratere]: { taille: 1.7, loin: 5, pres: 18, couleur: 0x9b7bff, ordre: 5 },
  [SiteKind.Capitale]: { taille: 3, loin: 17, pres: 34, couleur: 0xffffff, ordre: 6 },
};

/** Réécrit toute la couche des lieux (quelques centaines d'instances, bien moins d'une milliseconde). */
export function remplirLieux(
  couche: CoucheSprites, world: WorldData, state: GameState | null, atlas: AtlasCarte, art: ArtApi,
): void {
  const liste = world.sites
    .filter((s) => !state || state.siteState[s.id]! !== SiteState.Cache)
    .sort((a, b) => STYLE_LIEU[a.kind].ordre - STYLE_LIEU[b.kind].ordre || a.y - b.y);
  couche.reserver(liste.length * 3 + 1);
  let n = 0;
  for (const s of liste) {
    const st = STYLE_LIEU[s.kind];
    const x = s.x + 0.5, y = s.y + 0.5;
    const acquis = state !== null && state.siteState[s.id]! >= SiteState.Acquis;
    const cle = CLE_LIEU[s.kind];
    const phase = (s.id * 0.618) % 1;
    if (s.kind === SiteKind.Cratere) {
      couche.ecrire(n++, x, y, 6, 20, 58, 0, -1, 1, GENRE.lueur, phase, 0x7a4dff, 0.95);
    } else if (s.kind === SiteKind.Capitale) {
      const realm = acquis ? -1 : s.realm < 0 ? 0 : s.realm % 20;
      couche.ecrire(n++, x, y, 3.3, st.loin + 5, st.pres + 7, 0, -1, 1, GENRE.ecusson, 0, art.realmColor(realm));
    }
    // Un bâtiment du joueur posé sur la case remplace l'icône du lieu.
    if (state && s.kind !== SiteKind.Capitale && state.buildingAt[s.y * N + s.x]! >= 0) continue;
    const niveau = state ? state.villageLevel[s.id]! : 0;
    const img =
      (s.kind === SiteKind.Village && acquis ? atlas.image(`s.village.${Math.max(1, Math.min(5, niveau))}`) : null) ??
      atlas.image(`s.${cle}.${acquis ? 1 : 0}`) ??
      atlas.image(`s.${cle}.0`);
    const couleur = s.kind === SiteKind.Village && acquis ? 0xffd75a : s.kind === SiteKind.Capitale ? 0x3a2415 : st.couleur;
    couche.ecrire(
      n++, x, y, st.taille, st.loin, st.pres, 0,
      img ? img.cellule : -1, 1, GENRE.lieu, phase, couleur,
      acquis && s.kind === SiteKind.Tresor ? 0.55 : 1,
    );
    if (s.kind === SiteKind.Fort || s.kind === SiteKind.Capitale) {
      const couleurRoyaume = art.realmColor(acquis ? -1 : s.realm < 0 ? 0 : s.realm % 20);
      couche.ecrire(n++, x, y, st.taille * 1.25, st.loin * 1.25, st.pres * 1.25, 0, -1, 1, GENRE.fanion, phase, couleurRoyaume);
    }
  }
  couche.valider(n);
}

interface ImageBatiment { cellule: number; images: number; couleur: number; niveau: number }

/** Bâtiments : l'instance n° i de la couche est le bâtiment n° i de l'état. */
export class RenduBatiments {
  /** Par type de bâtiment puis par niveau (1..n). */
  private readonly images: ImageBatiment[][] = [];
  private readonly murs: ('mur' | 'porte' | 'tour' | null)[] = [];
  private readonly ids: string[] = [];
  private longueur = 0;
  /** Dernière case connue de chaque instance : la démolition peut l'effacer de l'état. */
  private readonly cases: number[] = [];
  private readonly aDesMurs: boolean;

  constructor(
    private readonly couche: CoucheSprites,
    /** Sous les bâtiments : le segment de mur qui passe sous chaque tour de rempart. */
    private readonly socles: CoucheSprites,
    private readonly atlas: AtlasCarte, sim: GameSim,
  ) {
    // `data` peut manquer dans une fausse partie minimale : on dessine alors des pastilles.
    const defs = (sim as Partial<GameSim>).data?.buildings ?? [];
    for (const d of defs) {
      this.murs[d.type] = d.wall ?? null;
      this.ids[d.type] = d.id;
    }
    this.aDesMurs = this.murs.some((m) => m !== null);
  }

  image(type: number, niveau = 1): ImageBatiment {
    const parNiveau = (this.images[type] ??= []);
    return (parNiveau[niveau] ??= this.chercher(type, niveau));
  }

  private chercher(type: number, niveau: number): ImageBatiment {
    const id = this.ids[type];
    const secours = [0xd9a441, 0x8fb04a, 0xb06a3a, 0xc9b27a, 0x9a4040, 0x8a6a4a, 0x4a86b0][type % 7]!;
    if (id === undefined) return { cellule: -1, images: 1, couleur: secours, niveau: 0 };
    // Sans image propre à ce niveau, celle d'en dessous, avec un insigne.
    for (let n = niveau; n >= 1; n--) {
      const im = this.atlas.image(n > 1 ? `b.${id}@${n}` : `b.${id}`);
      if (im) return { ...im, couleur: this.atlas.couleurs[im.cellule]!, niveau: n < niveau ? niveau : 0 };
    }
    return { cellule: -1, images: 1, couleur: secours, niveau: 0 };
  }

  estPorte(state: GameState, tile: number): boolean {
    const id = state.buildingAt[tile]!;
    return id >= 0 && this.murs[state.buildings.type[id]!] === 'porte';
  }

  private mure(state: GameState, x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    const id = state.buildingAt[y * N + x]!;
    return id >= 0 && !!this.murs[state.buildings.type[id]!];
  }

  private masqueMur(state: GameState, x: number, y: number): number {
    let m = 0;
    for (const [bit, dx, dy] of VOISINS) if (this.mure(state, x + dx, y + dy)) m |= bit;
    return m;
  }

  private un(state: GameState, id: number): void {
    const b = state.buildings;
    const type = b.type[id]!;
    if (type === 255) return this.couche.effacer(id);
    const tile = b.tile[id]!;
    const x = tile % N, y = Math.floor(tile / N);
    const niveau = Math.max(1, b.level[id]!);
    const mur = this.murs[type];
    if (mur) {
      const m = this.masqueMur(state, x, y);
      const n = Math.min(3, niveau);
      const cle = mur === 'tour' ? `w.${n}.tour`
        : mur === 'mur' ? `w.${n}.${m}`
        // h : la route passe d'ouest en est, donc dans un mur nord-sud.
        : `w.${n}.porte.${(m & 5) !== 0 && (m & 10) !== 10 ? 'h' : 'v'}`;
      const im = this.atlas.image(cle);
      this.couche.ecrire(id, x + 0.5, y + 0.5, 1, 0, 0, 0, im ? im.cellule : -1, 1, GENRE.batiment, 0, im ? this.atlas.couleurs[im.cellule]! : 0x8a8478);
      return;
    }
    const im = this.image(type, niveau);
    const taille = this.ids[type] === 'chateau' ? 1.9 : 1;
    this.couche.ecrire(
      id, x + 0.5, y + 0.5, taille, 0, 0, 0,
      im.cellule, im.images, GENRE.batiment, im.niveau || ((id * 0.618) % 1), im.couleur,
    );
  }

  private remplirSocles(state: GameState): void {
    if (!this.aDesMurs) return;
    const b = state.buildings;
    let k = 0;
    for (let i = 0; i < b.count; i++) {
      if (this.murs[b.type[i]!] !== 'tour') continue;
      const x = b.tile[i]! % N, y = Math.floor(b.tile[i]! / N);
      const im = this.atlas.image(`w.${Math.max(1, Math.min(3, b.level[i]!))}.${this.masqueMur(state, x, y)}`);
      if (!im) continue;
      this.socles.reserver(k + 1);
      this.socles.ecrire(k++, x + 0.5, y + 0.5, 1, 0, 0, 0, im.cellule, 1, GENRE.batiment, 0, this.atlas.couleurs[im.cellule]!);
    }
    this.socles.valider(k);
  }

  tout(state: GameState): void {
    const n = state.buildings.count;
    this.couche.reserver(n);
    for (let i = 0; i < n; i++) {
      this.un(state, i);
      this.cases[i] = state.buildings.type[i] === 255 ? -1 : state.buildings.tile[i]!;
    }
    this.longueur = n;
    this.couche.valider(n);
    this.remplirSocles(state);
  }

  /** Met à jour ces bâtiments. Retourne les cases qu'ils occupent ou viennent de quitter. */
  quelques(state: GameState, ids: Iterable<number>): number[] {
    const b = state.buildings;
    const n = b.count;
    const cases: number[] = [];
    this.couche.reserver(n);
    let a = Infinity, z = -1;
    const noter = (i: number) => {
      if (i < 0 || i >= n) return;
      this.un(state, i);
      if (i < a) a = i;
      if (i > z) z = i;
    };
    const avecVoisins = (i: number) => {
      noter(i);
      if (i < 0 || i >= n) return;
      const t = b.type[i] === 255 ? this.cases[i]! : b.tile[i]!;
      if (!(t >= 0 && t < N * N)) return;
      cases.push(t);
      this.cases[i] = t;
      // Un bâtiment démoli a perdu son type : dans le doute, ses voisins murés se raccordent à nouveau.
      if (!this.aDesMurs || (b.type[i] !== 255 && !this.murs[b.type[i]!])) return;
      const x = t % N, y = Math.floor(t / N);
      for (const [, dx, dy] of VOISINS) if (this.mure(state, x + dx, y + dy)) noter(state.buildingAt[(y + dy) * N + x + dx]!);
    };
    for (const i of ids) avecVoisins(i);
    for (let i = this.longueur; i < n; i++) avecVoisins(i);
    this.longueur = n;
    this.couche.valider(n, z < 0 ? 0 : a, z + 1);
    if (cases.length) this.remplirSocles(state);
    return cases;
  }
}

/** Troupes en marche : un pion avance le long du trajet de chaque mission. */
export class RenduTroupes {
  constructor(private readonly couche: CoucheSprites, private readonly atlas: AtlasCarte, private readonly art: ArtApi) {}

  avancer(missions: readonly Mission[]): void {
    this.couche.reserver(missions.length);
    const pion = this.atlas.image('x.troupe');
    const navire = this.atlas.image('n.guerre');
    let i = 0;
    for (const m of missions) {
      const p = m.path;
      if (!p || p.length === 0) continue;
      const part = m.state === 'sur-place' || m.travelSec <= 0 ? 1 : Math.min(1, Math.max(0, 1 - m.remainingSec / m.travelSec));
      const t = m.state === 'retour' ? 1 - part : part;
      // `path` donne des cases clés, d'écarts inégaux : on avance à la distance parcourue.
      let total = 0;
      const longueur = (k: number) => Math.hypot((p[k]! % N) - (p[k - 1]! % N), Math.floor(p[k]! / N) - Math.floor(p[k - 1]! / N));
      for (let k = 1; k < p.length; k++) total += longueur(k);
      let reste = total * t;
      let x = (p[0]! % N) + 0.5, y = Math.floor(p[0]! / N) + 0.5;
      for (let k = 1; k < p.length; k++) {
        const l = longueur(k);
        const f = l > 0 ? Math.min(1, reste / l) : 1;
        x = (p[k - 1]! % N) + 0.5 + ((p[k]! % N) - (p[k - 1]! % N)) * f;
        y = Math.floor(p[k - 1]! / N) + 0.5 + (Math.floor(p[k]! / N) - Math.floor(p[k - 1]! / N)) * f;
        if (reste <= l) break;
        reste -= l;
      }
      const im = pion ?? (m.viaSea ? navire : null);
      this.couche.ecrire(i++, x, y, 1.2, 7, 18, 0, im ? im.cellule : -1, 1, GENRE.mobile, 0, this.art.realmColor(-1));
    }
    this.couche.valider(i);
  }
}

/** Bateaux décoratifs : font l'aller-retour le long des routes maritimes. */
export class RenduBateaux {
  private routes: { px: Float32Array; py: Float32Array; ship: string; n: number }[] = [];
  private total = 0;

  constructor(private readonly couche: CoucheSprites, private readonly atlas: AtlasCarte) {}

  charger(routes: readonly SeaRoute[]): void {
    this.routes = [];
    this.total = 0;
    for (const r of routes) {
      const l = r.path.length;
      if (l < 2) continue;
      const px = new Float32Array(l), py = new Float32Array(l);
      // Trajectoire adoucie : moyenne glissante sur 5 cases.
      for (let i = 0; i < l; i++) {
        let sx = 0, sy = 0, n = 0;
        const k = Math.min(2, i, l - 1 - i);
        for (let j = i - k; j <= i + k; j++) {
          sx += (r.path[j]! % N) + 0.5;
          sy += Math.floor(r.path[j]! / N) + 0.5;
          n++;
        }
        px[i] = sx / n;
        py[i] = sy / n;
      }
      const n = Math.min(4, 1 + Math.floor(l / 45));
      this.routes.push({ px, py, ship: r.ship, n });
      this.total += n;
    }
    this.couche.reserver(this.total);
    if (!this.total) this.couche.valider(0);
  }

  get presents(): boolean { return this.total > 0; }

  avancer(temps: number, flags: Uint8Array | null): void {
    if (!this.total) return;
    let i = 0;
    for (const r of this.routes) {
      const l = r.px.length - 1;
      const im = this.atlas.image(`n.${r.ship}`);
      for (let k = 0; k < r.n; k++) {
        const t = (temps * 1.3 + (k * 2 * l) / r.n) % (2 * l);
        const retour = t > l;
        const u = Math.min(l - 1e-3, Math.max(0, retour ? 2 * l - t : t));
        const j = Math.floor(u), f = u - j;
        const x = r.px[j]! + (r.px[j + 1]! - r.px[j]!) * f;
        const y = r.py[j]! + (r.py[j + 1]! - r.py[j]!) * f;
        // Un bateau sous le brouillard ne se montre pas.
        if (flags && !(flags[Math.floor(y) * N + Math.floor(x)]! & TileFlag.Revealed)) continue;
        // Cap visé un peu plus loin, pour des virages souples.
        const a = Math.max(0, j - 1), b = Math.min(l, j + 2);
        const sens = retour ? -1 : 1;
        const cap = Math.atan2((r.py[b]! - r.py[a]!) * sens, (r.px[b]! - r.px[a]!) * sens);
        this.couche.ecrire(i++, x, y, 1.25, 3.5, 15, cap || 1e-6, im ? im.cellule : -1, 1, GENRE.mobile, 0, 0xffffff);
      }
    }
    this.couche.valider(i);
  }
}
