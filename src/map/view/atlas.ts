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
import { BufferImageSource, Texture, TextureSource, type WebGLRenderer } from 'pixi.js';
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

/** Côté maximal sûr d'une texture sur téléphone. */
const COTE_MAX = 4096;
/** Écart entre images, pour les mipmaps. */
const JEU = 4;

const arrondi = (v: number) => Math.ceil(v / 16) * 16;

interface Etagere { y: number; h: number; x: number }

/**
 * Atlas d'images posées, avec sa table de cadres.
 *
 * La texture vit sur le GPU, à la taille prévue pour toutes les clés
 * possibles ; chaque lot d'images y est déposé dans une place libre. Ajouter
 * des images ne redessine et ne renvoie donc jamais les précédentes : pas
 * d'à-coup, même avec des centaines de bâtiments.
 */
export class AtlasImages {
  readonly source: TextureSource;
  /** Deux lignes par image : rectangle, puis ancrage et échelle. */
  readonly cadres: BufferImageSource;
  private readonly rang = new Map<string, number>();
  private readonly pretes = new Set<string>();
  private readonly donnees: Float32Array<ArrayBuffer>;
  private readonly couleurs: Uint32Array;
  private readonly nombre: number;
  private etageres: Etagere[] = [];
  private bande: HTMLCanvasElement | null = null;
  private readonly reduits: HTMLCanvasElement[] = [];
  private mini: CanvasRenderingContext2D | null = null;

  /** `cles` : toutes les images que cet atlas pourra contenir un jour. */
  constructor(private readonly renderer: WebGLRenderer, private readonly art: ArtApi, private readonly tileSize: number, cles: readonly string[]) {
    // Tri naturel : les images d'une même suite (animations, motifs d'un terrain) se suivent.
    const tri = [...cles].sort((a, c) => a.localeCompare(c, 'en', { numeric: true }));
    tri.forEach((c, i) => this.rang.set(c, i));
    this.nombre = Math.max(1, tri.length);
    this.donnees = new Float32Array(this.nombre * 8);
    this.couleurs = new Uint32Array(this.nombre).fill(0xd8c49a);
    let surface = 0;
    for (const c of tri) {
      const a = ancre(c);
      surface += (((a?.w ?? 96) * tileSize) / 64 + JEU) * (((a?.h ?? 104) * tileSize) / 64 + JEU);
    }
    // Marge pour les bouts d'étagère perdus.
    const width = surface < 2e6 ? 2048 : COTE_MAX;
    const height = Math.min(COTE_MAX, Math.max(256, arrondi((surface * 1.4) / width + 260)));
    this.source = new TextureSource({
      width, height, format: 'rgba8unorm', scaleMode: 'linear', mipmapFilter: 'linear', autoGenerateMipmaps: true, addressMode: 'clamp-to-edge',
    });
    this.cadres = new BufferImageSource({
      resource: this.donnees, width: this.nombre, height: 2, format: 'rgba32float', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha',
    });
  }

  /** Dessine un lot et le dépose dans la texture. */
  async ajouter(demande: Iterable<string>): Promise<void> {
    const cles = [...new Set(demande)].filter((k) => this.rang.has(k) && !this.pretes.has(k));
    if (!cles.length) return;
    const src = await this.art.buildAtlas({ tileSize: this.tileSize, keys: cles });
    const images = cles.filter((k) => src.frames[k]).map((k) => ({ cle: k, f: src.frames[k]! as AtlasFrame & { ax?: number; ay?: number } }));
    images.sort((a, c) => c.f.h - a.f.h);

    // Bandes d'une seule rangée, posées chacune sur une étagère de hauteur voisine.
    for (let i = 0; i < images.length;) {
      // Tout est calé sur 16 px : les réductions (mipmaps 1 à 4) tombent alors juste.
      const h = arrondi(images[i]!.f.h + JEU);
      let largeur = 0, n = 0;
      const libre = this.etageres.find((e) => e.h >= h && e.h <= h * 1.25 + 1 && this.source.pixelWidth - e.x >= arrondi(images[i]!.f.w + JEU));
      const place = libre ? this.source.pixelWidth - libre.x : this.source.pixelWidth;
      while (i + n < images.length && largeur + images[i + n]!.f.w + JEU <= place) largeur += images[i + n++]!.f.w + JEU;
      largeur = arrondi(largeur);
      let e = libre;
      if (!e) {
        const y = this.etageres.reduce((m, t) => Math.max(m, t.y + t.h), 0);
        if (y + h > this.source.pixelHeight) { console.warn('Atlas de carte plein'); return; }
        this.etageres.push((e = { y, h, x: 0 }));
      }
      this.deposer(src.canvas as CanvasImageSource, images.slice(i, i + n), e, largeur, h);
      e.x += largeur;
      i += n;
    }
    this.cadres.update();
  }

  private deposer(img: CanvasImageSource, images: { cle: string; f: AtlasFrame & { ax?: number; ay?: number } }[], e: Etagere, largeur: number, hauteur: number): void {
    const bande = (this.bande ??= document.createElement('canvas'));
    bande.width = largeur; // efface aussi
    bande.height = hauteur;
    const ctx = bande.getContext('2d')!;
    if (!this.mini) {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      this.mini = c.getContext('2d', { willReadFrequently: true })!;
    }
    let x = JEU / 2;
    for (const { cle, f } of images) {
      ctx.drawImage(img, f.x, f.y, f.w, f.h, x, JEU / 2, f.w, f.h);
      const i = this.rang.get(cle)!;
      this.donnees.set([e.x + x, e.y + JEU / 2, f.w, f.h], i * 4);
      // L'échelle vient de la taille voulue par le dessin, pas de la définition obtenue.
      this.donnees.set([f.ax ?? f.w / 2, f.ay ?? f.h, (ancre(cle)?.w ?? (f.w * 64) / this.tileSize) / 64 / f.w, 0], (this.nombre + i) * 4);
      this.couleurs[i] = couleurMoyenne(this.mini, img, f);
      this.pretes.add(cle);
      x += f.w + JEU;
    }
    const tex = this.renderer.texture;
    const gl = this.renderer.gl;
    // Passer par une autre texture garantit que l'unité 0 est active avec la nôtre.
    tex.bind(Texture.EMPTY, 0);
    tex.bind(this.source, 0);
    const premultiplie = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, gl.RGBA, gl.UNSIGNED_BYTE, bande);
    // Réductions de cette seule bande : regénérer celles de toute la texture à chaque lot coûterait cher.
    let source = bande;
    for (let n = 1; n <= LOD_MAX; n++) {
      const petit = (this.reduits[n] ??= document.createElement('canvas'));
      petit.width = largeur >> n;
      petit.height = hauteur >> n;
      const c = petit.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.drawImage(source, 0, 0, petit.width, petit.height);
      gl.texSubImage2D(gl.TEXTURE_2D, n, e.x >> n, e.y >> n, gl.RGBA, gl.UNSIGNED_BYTE, petit);
      source = petit;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplie);
  }

  /** Contexte WebGL perdu : la texture est vide. Retourne les clés à redessiner. */
  vider(): string[] {
    const cles = [...this.pretes];
    this.pretes.clear();
    this.etageres = [];
    return cles;
  }

  prete(cle: string): boolean { return this.pretes.has(cle); }
  couleur(cellule: number): number { return this.couleurs[cellule] ?? 0xd8c49a; }

  /** Image d'une clé ; si 'cle.0', 'cle.1'... existent, c'est une animation. */
  image(cle: string): ImageAtlas | null {
    if (/^[bx]\./.test(cle) && this.pretes.has(cle + '.0')) {
      let images = 1;
      while (this.pretes.has(`${cle}.${images}`)) images++;
      return { cellule: this.rang.get(cle + '.0')!, images };
    }
    return this.pretes.has(cle) ? { cellule: this.rang.get(cle)!, images: 1 } : null;
  }

  detruire(): void { this.source.destroy(); this.cadres.destroy(); }
}

/** Couleur moyenne d'une image, pondérée par l'opacité : couleur du point au zoom éloigné. */
function couleurMoyenne(ctx: CanvasRenderingContext2D, img: CanvasImageSource, f: AtlasFrame): number {
  ctx.clearRect(0, 0, 4, 4);
  ctx.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, 4, 4);
  const px = ctx.getImageData(0, 0, 4, 4).data;
  let r = 0, g = 0, b = 0, a = 0;
  for (let k = 0; k < 64; k += 4) {
    const al = px[k + 3]!;
    r += px[k]! * al; g += px[k + 1]! * al; b += px[k + 2]! * al; a += al;
  }
  return a ? (Math.round(r / a) << 16) | (Math.round(g / a) << 8) | Math.round(b / a) : 0xd8c49a;
}
