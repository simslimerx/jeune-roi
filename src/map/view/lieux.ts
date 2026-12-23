/** Contenu des couches de sprites : bâtiments, lieux, bateaux. */
import {
  MAP_SIZE, SiteKind, SiteState, Terrain, TileFlag,
  UNIT_IDS, type ArtApi, type Enceinte, type GameSim, type GameState, type Mission, type SeaRoute, type WorldData,
} from '../../contracts';
import type { AtlasImages } from './atlas';
import { GENRE } from './shaders';
import type { CoucheSprites } from './sprites';

const VOISINS: readonly [bit: number, dx: number, dy: number][] = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];

const N = MAP_SIZE;

const CLE_LIEU = ['village', 'camp', 'fort', 'capitale', 'legende', 'tresor', 'cratere'] as const;

/** Apparence par genre de lieu : échelle, minimum en px CSS de loin puis de près, couleur du point. */
const STYLE_LIEU: Record<SiteKind, { taille: number; loin: number; pres: number; couleur: number; ordre: number }> = {
  [SiteKind.Village]: { taille: 0.95, loin: 2.8, pres: 17, couleur: 0xf6e7bd, ordre: 0 },
  [SiteKind.Tresor]: { taille: 0.9, loin: 4, pres: 17, couleur: 0xffcf33, ordre: 1 },
  [SiteKind.Legende]: { taille: 1.1, loin: 4.6, pres: 20, couleur: 0x7fe0d0, ordre: 2 },
  [SiteKind.Camp]: { taille: 1.1, loin: 3.8, pres: 20, couleur: 0xe0572e, ordre: 3 },
  [SiteKind.Fort]: { taille: 1.35, loin: 5, pres: 25, couleur: 0x8f2f3f, ordre: 4 },
  [SiteKind.Cratere]: { taille: 1.15, loin: 6, pres: 22, couleur: 0x9b7bff, ordre: 5 },
  [SiteKind.Capitale]: { taille: 1.9, loin: 22, pres: 42, couleur: 0x3a2415, ordre: 6 },
};

/** Réécrit toute la couche des lieux (quelques centaines d'instances, bien moins d'une milliseconde). */
export function remplirLieux(
  couche: CoucheSprites, world: WorldData, state: GameState | null, atlas: AtlasImages, art: ArtApi,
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
    const royaume = art.realmColor(acquis ? -1 : Math.max(0, s.realm) % 20);
    if (s.kind === SiteKind.Cratere) couche.ecrire(n++, x, y, 4.5, 20, 52, 0, -1, 1, GENRE.lueur, phase, 0x7a4dff, 0.8);
    // Capitale : un écusson aux couleurs du royaume, qui la signale de loin et s'efface de près.
    if (s.kind === SiteKind.Capitale) couche.ecrire(n++, x, y, 0.5, st.loin + 3, 20, 0, -1, 1, GENRE.ecusson, 0, royaume);
    // Un bâtiment du joueur posé sur la case remplace l'image du lieu.
    if (state && s.kind !== SiteKind.Capitale && state.buildingAt[s.y * N + s.x]! >= 0) continue;
    const niveau = state ? state.villageLevel[s.id]! : 0;
    const img =
      (s.kind === SiteKind.Village && acquis ? atlas.image(`s.village.${Math.max(1, Math.min(5, niveau))}`) : null) ??
      atlas.image(`s.${cle}.${acquis ? 1 : 0}`) ??
      atlas.image(`s.${cle}.0`);
    couche.ecrire(
      n++, x, y + 0.5, st.taille, st.loin, st.pres, 0,
      img ? img.cellule : -1, 1, GENRE.lieu, phase, s.kind === SiteKind.Village && acquis ? 0xffd75a : st.couleur,
      acquis && s.kind === SiteKind.Tresor ? 0.55 : 1,
    );
    // L'image du lieu soumis porte déjà nos couleurs ; sinon, un drapeau à côté.
    const drapeau = acquis && !atlas.image(`s.${cle}.1`) ? atlas.image('x.drapeau') : null;
    if (drapeau && s.guardRadius > 0) {
      couche.ecrire(n++, x + 0.32 * st.taille, y - 0.1 * st.taille, 0.7, 0, st.pres * 0.5, 0, drapeau.cellule, drapeau.images, GENRE.lieu, phase, royaume);
    } else if (!acquis && (s.kind === SiteKind.Fort || s.kind === SiteKind.Capitale)) {
      couche.ecrire(n++, x, y - 0.35 * st.taille, st.taille * 1.5, st.loin * 1.5, st.pres * 1.35, 0, -1, 1, GENRE.fanion, phase, royaume);
    }
  }
  couche.valider(n);
}

interface ImageBatiment { cellule: number; images: number; couleur: number; niveau: number; /** L'image existe mais n'est pas encore dessinée. */ attendue: boolean }

/** Teinte du trait de mur (zoom éloigné ou image en attente), par niveau. */
const TEINTE_MUR = [0x8a6238, 0x9b958a, 0xb3a89a];

/** Soldats postés : clé d'image selon l'unité (index dans UNIT_IDS), avec repli. */
const GARDES = UNIT_IDS.map((u) => [`w.garde.${u}`, 'w.garde.lancier'] as const);

/**
 * Bâtiments, remparts, soldats postés et fumées, dans UN tampon trié par
 * ordonnée (les images débordent sur la case du dessus). Réécrit seulement
 * quand quelque chose change, jamais quand la caméra bouge.
 */
export class RenduBatiments {
  /** Par type de bâtiment puis par niveau (1..n). */
  private images: ImageBatiment[][] = [];
  private readonly murs: ('mur' | 'porte' | 'tour' | null)[] = [];
  private readonly ids: string[] = [];
  private readonly fume: boolean[] = [];
  /** Dernière case connue de chaque instance : la démolition peut l'effacer de l'état. */
  private readonly cases: number[] = [];
  /** Case de rempart -> index d'unité postée. */
  private readonly gardes = new Map<number, number>();

  constructor(
    private readonly couche: CoucheSprites, private readonly atlas: AtlasImages, sim: GameSim,
    /** Demande une image absente de l'atlas ('b.<id>@<n>', ou 'w.<niveau>' pour un niveau de rempart) ; faux si elle n'existe pas. */
    private readonly reclamer: (cle: string) => boolean,
  ) {
    // `data` peut manquer dans une fausse partie minimale : on dessine alors des pastilles.
    for (const d of (sim as Partial<GameSim>).data?.buildings ?? []) {
      this.murs[d.type] = d.wall ?? null;
      this.ids[d.type] = d.id;
      // Ce qui transforme (forges, fours, brasseries...) a un foyer. Un moulin ou une scierie, non.
      this.fume[d.type] = d.category === 'transformation' && !/moulin|scierie|tissage|atelier-t/.test(d.id);
    }
  }

  /** L'atlas vient d'être chargé : oublier les pastilles provisoires. */
  oublierImages(): void { this.images = []; }

  image(type: number, niveau = 1): ImageBatiment {
    const parNiveau = (this.images[type] ??= []);
    return (parNiveau[niveau] ??= this.chercher(type, niveau));
  }

  private chercher(type: number, niveau: number): ImageBatiment {
    const id = this.ids[type];
    const secours = [0xd9a441, 0x8fb04a, 0xb06a3a, 0xc9b27a, 0x9a4040, 0x8a6a4a, 0x4a86b0][type % 7]!;
    if (id === undefined) return { cellule: -1, images: 1, couleur: secours, niveau: 0, attendue: false };
    // Sans image propre à ce niveau, celle d'en dessous, avec un insigne.
    let demandee = false;
    for (let n = niveau; n >= 1; n--) {
      const cle = n > 1 ? `b.${id}@${n}` : `b.${id}`;
      const im = this.atlas.image(cle);
      if (!im && !demandee) demandee = this.reclamer(cle);
      if (im) return { ...im, couleur: this.atlas.couleur(im.cellule), niveau: n < niveau && !demandee ? niveau : 0, attendue: false };
    }
    return { cellule: -1, images: 1, couleur: secours, niveau: 0, attendue: demandee };
  }

  estPorte(state: GameState, tile: number): boolean {
    const id = state.buildingAt[tile]!;
    return id >= 0 && this.murs[state.buildings.type[id]!] === 'porte';
  }

  private masqueMur(state: GameState, tile: number): number {
    const x = tile % N, y = Math.floor(tile / N);
    let m = 0;
    for (const [bit, dx, dy] of VOISINS) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= N || y + dy >= N) continue;
      const id = state.buildingAt[tile + dy * N + dx]!;
      if (id >= 0 && this.murs[state.buildings.type[id]!]) m |= bit;
    }
    return m;
  }

  /** Répartit les défenseurs de chaque enceinte sur ses segments, à proportion de leur nombre. */
  poster(state: GameState, enceintes: readonly Enceinte[]): void {
    this.gardes.clear();
    for (const e of enceintes) {
      const total = e.defenders.reduce((s, n) => s + n, 0);
      if (!total || !e.tiles.length) continue;
      const n = Math.min(e.tiles.length, Math.max(1, Math.round(e.tiles.length * Math.min(1, total / Math.max(1, e.slots)))));
      for (let k = 0; k < n; k++) {
        const tile = e.tiles[Math.floor(((k + 0.5) * e.tiles.length) / n)]!;
        const id = state.buildingAt[tile]!;
        if (id < 0 || this.murs[state.buildings.type[id]!] !== 'mur') continue;
        // Unité tirée dans la composition, de façon stable.
        let reste = ((k * 0.618) % 1) * total;
        let u = 0;
        while (u < e.defenders.length - 1 && reste >= e.defenders[u]!) reste -= e.defenders[u++]!;
        this.gardes.set(tile, u);
      }
    }
  }

  /** Réécrit la couche. Environ 1 ms pour 5 000 bâtiments. */
  tout(state: GameState, ravagees: ReadonlySet<number>): void {
    const b = state.buildings;
    // Tri par case (donc par ordonnée) : clé = case × 65 536 + id, triée nativement.
    const ordre = new Float64Array(b.count);
    let n = 0;
    for (let i = 0; i < b.count; i++) {
      if (b.type[i] === 255) continue;
      this.cases[i] = b.tile[i]!;
      ordre[n++] = b.tile[i]! * 65536 + i;
    }
    const tri = ordre.subarray(0, n).sort();
    this.couche.reserver(n * 3);
    let k = 0;
    const poser = (tile: number, im: { cellule: number; images: number } | null, echelle: number, couleur: number, phase = 0, genre: number = GENRE.batiment) => {
      this.couche.ecrire(k++, (tile % N) + 0.5, Math.floor(tile / N) + 1, echelle, 0, 0, 0, im ? im.cellule : -1, im ? im.images : 1, genre, phase, couleur);
    };
    const fumees: number[] = [];
    for (const cle of tri) {
      const id = cle % 65536;
      const tile = (cle - id) / 65536;
      const type = b.type[id]!;
      const niveau = Math.max(1, b.level[id]!);
      const mur = this.murs[type];
      if (mur) {
        const m = this.masqueMur(state, tile);
        const nv = Math.min(3, niveau);
        // h : la route passe d'ouest en est, donc dans un mur nord-sud.
        const cle = mur === 'porte' ? `w.${nv}.porte.${(m & 5) !== 0 && (m & 10) !== 10 ? 'h' : 'v'}` : `w.${nv}.${m}`;
        const corps = this.atlas.image(cle);
        if (!corps) this.reclamer(`w.${nv}`);
        poser(tile, corps, 1, TEINTE_MUR[nv - 1]!, m, GENRE.mur);
        const garde = this.gardes.get(tile);
        if (mur === 'tour') {
          const t = this.atlas.image(`w.${nv}.tour`);
          if (t) poser(tile, t, 1, TEINTE_MUR[nv - 1]!, m, GENRE.mur);
        } else if (garde !== undefined) {
          const [cleGarde, repli] = GARDES[garde] ?? GARDES[0]!;
          const g = this.atlas.image(cleGarde) ?? this.atlas.image(repli);
          if (g) poser(tile, g, 1, 0xffffff);
        }
        continue;
      }
      const im = this.image(type, niveau);
      poser(tile, im, this.ids[type] === 'chateau' ? 1.5 : 0.92, im.couleur, im.niveau || (id * 0.618) % 1, im.attendue ? GENRE.chantier : GENRE.batiment);
      if (this.fume[type]) fumees.push(tile);
    }
    const volute = this.atlas.image('x.fumee');
    if (volute) {
      for (const tile of fumees) {
        for (let v = 0; v < 2; v++) {
          this.couche.reserver(k + 1);
          this.couche.ecrire(k++, (tile % N) + 0.62, Math.floor(tile / N) + 0.42, 0.7, 0, 0, 0, volute.cellule, volute.images, GENRE.fumee, ((tile * 0.618) % 1) * 0.5 + v * 0.5, 0xffffff);
        }
      }
    }
    if (volute) {
      // Raid : fumée sombre sur les bâtiments touchés et quelques cases alentour.
      for (const tile of ravagees) {
        if (state.buildingAt[tile]! < 0 && (tile * 2654435761) % 7 > 1) continue;
        this.couche.reserver(k + 1);
        this.couche.ecrire(k++, (tile % N) + 0.35 + ((tile * 0.618) % 1) * 0.3, Math.floor(tile / N) + 0.7, 0.85, 0, 0, 0, volute.cellule, volute.images, GENRE.fumee, (tile * 0.381) % 1, 0x5a4a44);
      }
    }
    this.couche.valider(k);
  }

  /** Images demandées par les bâtiments visibles à l'écran (cadre en cases). */
  clesVisibles(state: GameState, x0: number, y0: number, x1: number, y1: number): string[] {
    const b = state.buildings;
    const out = new Set<string>();
    for (let i = 0; i < b.count; i++) {
      const type = b.type[i]!;
      if (type === 255) continue;
      const x = b.tile[i]! % N, y = Math.floor(b.tile[i]! / N);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const niveau = Math.max(1, b.level[i]!);
      const id = this.ids[type];
      if (this.murs[type]) out.add(`w.${Math.min(3, niveau)}`);
      else if (id !== undefined) for (let n = Math.min(5, niveau); n >= 1; n--) out.add(n > 1 ? `b.${id}@${n}` : `b.${id}`);
    }
    return [...out];
  }

  /** Cases occupées ou quittées par ces bâtiments, à rafraîchir autour. */
  casesDe(state: GameState, ids: Iterable<number>): number[] {
    const b = state.buildings;
    const out: number[] = [];
    for (const i of ids) {
      const t = b.type[i] === 255 ? this.cases[i] : b.tile[i];
      if (t !== undefined && t >= 0 && t < N * N) out.push(t);
    }
    return out;
  }
}

interface Marche { mission: Mission; /** Distance cumulée à chaque case clé. */ cumul: Float32Array; vitesse: number; lu: number }

/** Intervalle entre deux lectures de `sim.missions()`, en ms ; entre-temps, on prolonge le mouvement. */
const LECTURE = 400;

/**
 * Troupes en mission : un pion avance le long du trajet (un navire sur l'eau),
 * campe devant sa cible, puis rentre.
 */
export class RenduTroupes {
  private marches: Marche[] = [];
  private derniereLecture = -Infinity;

  constructor(
    private readonly couche: CoucheSprites, private readonly atlas: AtlasImages, private readonly art: ArtApi, private readonly world: WorldData,
  ) {}

  get presentes(): boolean { return this.marches.length > 0; }

  /** La liste des missions a changé, ou il est temps de relire leur avancement. */
  relire(missions: readonly Mission[], maintenant: number): void {
    const avant = new Map(this.marches.map((m) => [m.mission.id, m]));
    this.marches = missions.filter((m) => m.path.length > 0).map((m) => {
      const a = avant.get(m.id);
      const suite = a && a.mission.state === m.state;
      // Vitesse observée (elle suit la vitesse du jeu) : secondes de jeu par ms réelle.
      const ecoule = suite ? maintenant - a.lu : 0;
      const vitesse = !suite ? 0 : ecoule < 100 ? a.vitesse : Math.max(0, (a.mission.remainingSec - m.remainingSec) / ecoule);
      let cumul = a?.cumul;
      if (!cumul || cumul.length !== m.path.length || !suite) {
        cumul = new Float32Array(m.path.length);
        for (let k = 1; k < m.path.length; k++) {
          const p = m.path[k]!, q = m.path[k - 1]!;
          cumul[k] = cumul[k - 1]! + Math.hypot((p % N) - (q % N), Math.floor(p / N) - Math.floor(q / N));
        }
      }
      return ecoule > 0 && ecoule < 100 ? { mission: a!.mission, cumul, vitesse, lu: a!.lu } : { mission: m, cumul, vitesse, lu: maintenant };
    });
    this.derniereLecture = maintenant;
    if (!this.marches.length) this.couche.valider(0);
  }

  aRelire(maintenant: number): boolean { return this.presentes && maintenant - this.derniereLecture > LECTURE; }

  avancer(maintenant: number): void {
    this.couche.reserver(this.marches.length * 2);
    const pion = this.atlas.image('x.troupe');
    const navire = this.atlas.image('n.guerre') ?? this.atlas.image('n.barque');
    const tente = this.atlas.image('b.camp');
    const devant = new Map<number, number>();
    let i = 0;
    for (const { mission: m, cumul, vitesse, lu } of this.marches) {
      const p = m.path;
      const total = cumul[cumul.length - 1]!;
      const reste = Math.max(0, m.remainingSec - vitesse * (maintenant - lu));
      const part = m.state === 'sur-place' || m.travelSec <= 0 ? 1 : Math.min(1, Math.max(0, 1 - reste / m.travelSec));
      // Le trajet va du camp à la cible ; au retour on le parcourt à l'envers.
      let d = total * (m.state === 'retour' ? 1 - part : part);
      const campe = m.state === 'sur-place';
      if (campe) d = Math.max(0, total - 2.4); // en vue de la cible, pas dessus
      let k = 1;
      while (k < p.length - 1 && cumul[k]! < d) k++;
      const a = p[k - 1] ?? p[0]!, b = p[k] ?? a;
      const l = (cumul[k] ?? 0) - (cumul[k - 1] ?? 0);
      const f = l > 0 ? Math.min(1, Math.max(0, (d - cumul[k - 1]!) / l)) : 0;
      const dx = (b % N) - (a % N), dy = Math.floor(b / N) - Math.floor(a / N);
      let x = (a % N) + 0.5 + dx * f, y = Math.floor(a / N) + 0.5 + dy * f;
      if (campe) {
        // Plusieurs troupes devant la même cible : côte à côte.
        const n = devant.get(b) ?? 0;
        devant.set(b, n + 1);
        x += (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 1.1;
        if (tente) this.couche.ecrire(i++, x + 0.62, y + 0.35, 0.72, 0, 13, 0, tente.cellule, tente.images, GENRE.lieu, 0, 0x8a6a4a);
      }
      const terrain = this.world.terrain[Math.floor(y) * N + Math.floor(x)];
      const surEau = m.viaSea && !campe && (terrain === Terrain.Mer || terrain === Terrain.Lac || terrain === Terrain.Fleuve);
      if (surEau && navire) {
        const sens = m.state === 'retour' ? -1 : 1;
        this.couche.ecrire(i++, x, y, 1.1, 7, 20, Math.atan2(dy * sens, dx * sens) || 1e-6, navire.cellule, 1, GENRE.mobile, 0, 0xffffff);
      } else {
        this.couche.ecrire(i++, x, y + 0.4, 0.85, 7, 20, 0, pion ? pion.cellule : -1, 1, GENRE.lieu, 0, this.art.realmColor(-1));
      }
    }
    this.couche.valider(i);
  }
}

/** Bateaux décoratifs : font l'aller-retour le long des routes maritimes. */
export class RenduBateaux {
  private routes: { px: Float32Array; py: Float32Array; ship: string; n: number }[] = [];
  private total = 0;

  constructor(private readonly couche: CoucheSprites, private readonly atlas: AtlasImages) {}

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
