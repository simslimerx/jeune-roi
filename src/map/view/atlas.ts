/**
 * Atlas du rendu.
 *  - Les SOLS (et les ponts) sont recopiés dans une grille à large marge
 *    extrudée : ils sont lus en continu, donc sans la moindre couture même
 *    dans les mipmaps.
 *  - Les IMAGES posées (motifs, lieux, bâtiments...) gardent l'atlas fourni par
 *    ArtApi tel quel : tailles et ancrages varient, et une petite texture de
 *    « cadres » les donne au shader. Deux atlas : `decor`, chargé avant
 *    d'afficher la carte, et `bati`, complété en arrière-plan selon ce que la
 *    partie contient.
 */
import { BufferImageSource, CanvasSource } from 'pixi.js';
import { ancre } from '../../art';
import { TERRAIN_COUNT, type ArtApi, type ArtAtlas, type AtlasFrame, type Terrain } from '../../contracts';

/** Taille utile d'un sol dans la grille, en pixels. */
export const TUILE = 96;
/** Marge autour de chaque sol : 16 px, soit encore 1 px au niveau de mipmap 4. */
export const MARGE = 16;
export const CELLULE = TUILE + 2 * MARGE;
export const LOD_MAX = 4;
const COLONNES = 12;
/** Après les 44 sols (4 variantes par terrain) : 4 ponts par niveau de route. */
export const CELLULE_PONT = TERRAIN_COUNT * 4;
const PONTS = ['pont.h', 'pont.v', 'grandpont.h', 'grandpont.v'] as const;

type Ctx = CanvasRenderingContext2D;
const css = (c: number) => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
const origine = (cellule: number): [number, number] => [(cellule % COLONNES) * CELLULE + MARGE, Math.floor(cellule / COLONNES) * CELLULE + MARGE];

/** Recopie une image carrée en prolongeant ses bords dans la marge. */
function copier(ctx: Ctx, src: ArtAtlas, cle: string, cellule: number): boolean {
  const f = src.frames[cle];
  if (!f || f.w <= 0 || f.h <= 0) return false;
  const [x, y] = origine(cellule);
  const img = src.canvas as CanvasImageSource;
  const M = MARGE, T = TUILE;
  ctx.drawImage(img, f.x, f.y, f.w, 1, x, y - M, T, M);
  ctx.drawImage(img, f.x, f.y + f.h - 1, f.w, 1, x, y + T, T, M);
  ctx.drawImage(img, f.x, f.y, 1, f.h, x - M, y, M, T);
  ctx.drawImage(img, f.x + f.w - 1, f.y, 1, f.h, x + T, y, M, T);
  ctx.drawImage(img, f.x, f.y, 1, 1, x - M, y - M, M, M);
  ctx.drawImage(img, f.x + f.w - 1, f.y, 1, 1, x + T, y - M, M, M);
  ctx.drawImage(img, f.x, f.y + f.h - 1, 1, 1, x - M, y + T, M, M);
  ctx.drawImage(img, f.x + f.w - 1, f.y + f.h - 1, 1, 1, x + T, y + T, M, M);
  ctx.drawImage(img, f.x, f.y, f.w, f.h, x, y, T, T);
  return true;
}

/** Pont provisoire : tablier de planches (ou de pierre) entre deux parapets. */
function pontProvisoire(ctx: Ctx, cellule: number, vertical: boolean, grand: boolean, niveau: number): void {
  const [x, y] = origine(cellule);
  const l = grand ? 62 : 50;
  const d = (TUILE - l) / 2;
  const rect = (a: number, b: number, la: number, lb: number) => (vertical ? ctx.fillRect(x + b, y + a, lb, la) : ctx.fillRect(x + a, y + b, la, lb));
  ctx.fillStyle = niveau === 1 ? '#a87a4c' : '#b3ada1';
  rect(-MARGE, d, CELLULE, l);
  ctx.fillStyle = niveau === 1 ? '#7f5631' : '#8b867b';
  for (let a = 0; a < TUILE; a += 16) rect(a, d, 2, l);
  ctx.fillStyle = niveau === 1 ? '#55371d' : '#625d55';
  rect(-MARGE, d - 4, CELLULE, 7);
  rect(-MARGE, d + l - 3, CELLULE, 7);
}

/** Sols et ponts, en grille. */
export async function construireSols(art: ArtApi): Promise<HTMLCanvasElement> {
  const src = await art.buildAtlas({ tileSize: TUILE, keys: art.keys().filter((k) => /^(g\.|r\.\d\.(grand)?pont\.)/.test(k)) });
  const canvas = document.createElement('canvas');
  canvas.width = COLONNES * CELLULE;
  canvas.height = Math.ceil((CELLULE_PONT + 3 * PONTS.length) / COLONNES) * CELLULE;
  const ctx = canvas.getContext('2d')!;
  for (let terrain = 0; terrain < TERRAIN_COUNT; terrain++) {
    for (let v = 0; v < 4; v++) {
      const cellule = terrain * 4 + v;
      if (copier(ctx, src, `g.${terrain}.${v}`, cellule) || copier(ctx, src, `g.${terrain}.0`, cellule)) continue;
      const [x, y] = origine(cellule);
      ctx.fillStyle = css(art.terrainColor(terrain as Terrain));
      ctx.fillRect(x - MARGE, y - MARGE, CELLULE, CELLULE);
    }
  }
  for (let niveau = 1; niveau <= 3; niveau++) {
    PONTS.forEach((p, k) => {
      const cellule = CELLULE_PONT + (niveau - 1) * PONTS.length + k;
      if (!copier(ctx, src, `r.${niveau}.${p}`, cellule)) pontProvisoire(ctx, cellule, k % 2 === 1, k > 1, niveau);
    });
  }
  return canvas;
}

export interface ImageAtlas { cellule: number; images: number }

/** Une image déjà dessinée, avec l'endroit où la reprendre. */
interface Morceau { f: AtlasFrame & { ax?: number; ay?: number }; source: CanvasImageSource }

/** Images dessinées entre deux respirations, en chargement discret. */
const LOT = 8;
/** Côté maximal sûr d'une texture sur téléphone. */
const COTE_MAX = 4096;
/** Écart entre images, pour les mipmaps. */
const JEU = 4;

/**
 * Atlas d'images posées, avec sa table de cadres. Vide au départ (tout en
 * points) ; chaque appel à `ajouter` le complète sans redessiner l'existant.
 */
export class AtlasImages {
  source: CanvasSource;
  /** Deux lignes par image : rectangle, puis ancrage et échelle. */
  cadres: BufferImageSource;
  private morceaux = new Map<string, Morceau>();
  private table = new Map<string, number>();
  private couleurs: Uint32Array = new Uint32Array(0);

  constructor(private readonly art: ArtApi, private readonly tileSize: number) {
    const vide = document.createElement('canvas');
    vide.width = vide.height = 1;
    this.source = this.texture(vide);
    this.cadres = this.textureCadres(new Float32Array(8), 1);
  }

  private texture(resource: HTMLCanvasElement): CanvasSource {
    return new CanvasSource({ resource, scaleMode: 'linear', mipmapFilter: 'linear', autoGenerateMipmaps: true, addressMode: 'clamp-to-edge' });
  }
  private textureCadres(resource: Float32Array<ArrayBuffer>, width: number): BufferImageSource {
    return new BufferImageSource({ resource, width, height: 2, format: 'rgba32float', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
  }

  /**
   * Dessine les images demandées qui manquent. Avec `souffler`, le travail est
   * découpé en petits lots entre lesquels la main est rendue : la carte reste
   * fluide. Retourne faux si rien n'a changé.
   */
  async ajouter(demande: Iterable<string>, souffler?: () => Promise<void>): Promise<boolean> {
    const cles = [...new Set(demande)].filter((k) => !this.morceaux.has(k));
    if (!cles.length) return false;
    const pas = souffler ? LOT : cles.length;
    for (let i = 0; i < cles.length; i += pas) {
      const lot = cles.slice(i, i + pas);
      const a = await this.art.buildAtlas({ tileSize: this.tileSize, keys: lot });
      for (const k of lot) if (a.frames[k]) this.morceaux.set(k, { f: a.frames[k]!, source: a.canvas as CanvasImageSource });
      await souffler?.();
    }
    this.assembler();
    return true;
  }

  /** Range toutes les images dans une seule texture ; les réduit un peu si elles débordent. */
  private assembler(): void {
    const liste = [...this.morceaux].sort((a, b) => b[1].f.h - a[1].f.h);
    let largeur = 0, hauteur = 0, k = 1;
    let places: { x: number; y: number; w: number; h: number }[] = [];
    for (; ; k *= 0.92) {
      const surface = liste.reduce((s, [, m]) => s + (m.f.w * k + JEU) * (m.f.h * k + JEU), 0);
      largeur = Math.min(COTE_MAX, Math.max(256, Math.ceil(Math.sqrt(surface * 1.08))));
      let x = 0, y = 0, rang = 0;
      places = liste.map(([, m]) => {
        const w = Math.round(m.f.w * k), h = Math.round(m.f.h * k);
        if (x + w + JEU > largeur) { x = 0; y += rang; rang = 0; }
        const p = { x: x + JEU / 2, y: y + JEU / 2, w, h };
        x += w + JEU;
        rang = Math.max(rang, h + JEU);
        return p;
      });
      hauteur = y + rang;
      if (hauteur <= COTE_MAX) break;
    }
    const canvas = document.createElement('canvas');
    canvas.width = largeur;
    canvas.height = Math.max(1, hauteur);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    liste.forEach(([cle, m], i) => {
      const p = places[i]!;
      ctx.drawImage(m.source, m.f.x, m.f.y, m.f.w, m.f.h, p.x, p.y, p.w, p.h);
      const q = p.w / m.f.w;
      // Les petits atlas de travail ne sont plus retenus : tout se reprend ici.
      this.morceaux.set(cle, { f: { ...p, ax: (m.f.ax ?? m.f.w / 2) * q, ay: (m.f.ay ?? m.f.h) * q }, source: canvas });
    });

    // Tri naturel : les images d'une même suite (animations, motifs d'un terrain) se suivent.
    const cles = [...this.morceaux.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const n = cles.length;
    const cadres = new Float32Array(n * 8);
    this.table = new Map(cles.map((c, i) => [c, i]));
    cles.forEach((c, i) => {
      const { f } = this.morceaux.get(c)!;
      cadres.set([f.x, f.y, f.w, f.h], i * 4);
      // L'échelle vient de la taille voulue par le dessin, pas de la définition obtenue.
      cadres.set([f.ax!, f.ay!, (ancre(c)?.w ?? (f.w * 64) / this.tileSize) / 64 / f.w, 0], (n + i) * 4);
    });
    this.couleurs = couleursMoyennes(canvas, cles.map((c) => this.morceaux.get(c)!.f));
    this.cadres.destroy();
    this.source.destroy();
    this.cadres = this.textureCadres(cadres, n);
    this.source = this.texture(canvas);
  }

  couleur(cellule: number): number { return this.couleurs[cellule] ?? 0xd8c49a; }

  /** Image d'une clé ; si 'cle.0', 'cle.1'... existent, c'est une animation. */
  image(cle: string): ImageAtlas | null {
    const premiere = this.table.get(cle + '.0');
    if (premiere !== undefined && /^[bx]\./.test(cle)) {
      let images = 1;
      while (this.table.get(`${cle}.${images}`) === premiere + images) images++;
      return { cellule: premiere, images };
    }
    const c = this.table.get(cle);
    return c === undefined ? null : { cellule: c, images: 1 };
  }

  detruire(): void { this.source.destroy(); this.cadres.destroy(); }
}

/** Couleur moyenne de chaque image, pondérée par l'opacité : couleur du point au zoom éloigné. */
function couleursMoyennes(canvas: HTMLCanvasElement, cadres: AtlasFrame[]): Uint32Array {
  const out = new Uint32Array(cadres.length);
  if (!cadres.length) return out;
  const COL = 32;
  const mini = document.createElement('canvas');
  mini.width = COL * 4;
  mini.height = Math.ceil(cadres.length / COL) * 4;
  const ctx = mini.getContext('2d', { willReadFrequently: true })!;
  cadres.forEach((f, i) => {
    ctx.drawImage(canvas, f.x, f.y, f.w, f.h, (i % COL) * 4, Math.floor(i / COL) * 4, 4, 4);
  });
  const px = ctx.getImageData(0, 0, mini.width, mini.height).data;
  cadres.forEach((_, i) => {
    let r = 0, g = 0, b = 0, a = 0;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const k = ((Math.floor(i / COL) * 4 + y) * mini.width + (i % COL) * 4 + x) * 4;
        const al = px[k + 3]!;
        r += px[k]! * al; g += px[k + 1]! * al; b += px[k + 2]! * al; a += al;
      }
    }
    out[i] = a ? (Math.round(r / a) << 16) | (Math.round(g / a) << 8) | Math.round(b / a) : 0xd8c49a;
  });
  return out;
}
