/**
 * Atlas du rendu. On repart de l'atlas fourni par ArtApi et on recopie chaque
 * image dans une grille régulière de cellules AVEC MARGE : le shader calcule
 * l'adresse d'une image par une simple multiplication, et la marge (extrudée
 * pour les tuiles de terrain) évite toute couture, même dans les mipmaps.
 */
import { TERRAIN_COUNT, type ArtApi, type ArtAtlas, type Terrain } from '../../contracts';

/** Taille utile d'une image, en pixels. */
export const TUILE = 128;
/** Marge autour de chaque image : 16 px, soit encore 1 px au niveau de mipmap 4. */
export const MARGE = 16;
export const CELLULE = TUILE + 2 * MARGE;
/** Niveau de mipmap maximal sans mélange entre cellules voisines. */
export const LOD_MAX = 4;
/** Colonnes de l'atlas de terrain ; celui des sprites s'élargit au besoin (le shader déduit la largeur). */
const COLONNES = 12;

/** Après les 44 sols (4 variantes par terrain) : 4 ponts par niveau de route. */
export const CELLULE_PONT = TERRAIN_COUNT * 4;
const PONTS = ['pont.h', 'pont.v', 'grandpont.h', 'grandpont.v'] as const;
const NB_CELLULES_TERRAIN = CELLULE_PONT + 3 * PONTS.length;

type Ctx = CanvasRenderingContext2D;

function toile(cellules: number, colonnes: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = colonnes * CELLULE;
  canvas.height = Math.max(1, Math.ceil(cellules / colonnes)) * CELLULE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

const css = (c: number) => '#' + (c & 0xffffff).toString(16).padStart(6, '0');

function origine(ctx: Ctx, cellule: number): [number, number] {
  const colonnes = ctx.canvas.width / CELLULE;
  return [(cellule % colonnes) * CELLULE + MARGE, Math.floor(cellule / colonnes) * CELLULE + MARGE];
}

/** Recopie une image ; si `extruder`, prolonge ses bords dans la marge. */
function copier(ctx: Ctx, src: ArtAtlas, cle: string, cellule: number, extruder: boolean): boolean {
  const f = src.frames[cle];
  if (!f || f.w <= 0 || f.h <= 0) return false;
  const [x, y] = origine(ctx, cellule);
  const img = src.canvas as CanvasImageSource;
  if (extruder) {
    const M = MARGE;
    const T = TUILE;
    // Bandes et coins : un pixel de bord étiré sur la marge.
    ctx.drawImage(img, f.x, f.y, f.w, 1, x, y - M, T, M);
    ctx.drawImage(img, f.x, f.y + f.h - 1, f.w, 1, x, y + T, T, M);
    ctx.drawImage(img, f.x, f.y, 1, f.h, x - M, y, M, T);
    ctx.drawImage(img, f.x + f.w - 1, f.y, 1, f.h, x + T, y, M, T);
    ctx.drawImage(img, f.x, f.y, 1, 1, x - M, y - M, M, M);
    ctx.drawImage(img, f.x + f.w - 1, f.y, 1, 1, x + T, y - M, M, M);
    ctx.drawImage(img, f.x, f.y + f.h - 1, 1, 1, x - M, y + T, M, M);
    ctx.drawImage(img, f.x + f.w - 1, f.y + f.h - 1, 1, 1, x + T, y + T, M, M);
  }
  ctx.drawImage(img, f.x, f.y, f.w, f.h, x, y, TUILE, TUILE);
  return true;
}

const COULEUR_GISEMENT = [0, 0xa5502f, 0x26262b, 0xb8683f, 0xf4f4f0, 0x9a9a9a, 0xbdf3ff, 0xd5dde6, 0x9a7bff, 0xd0306a];

/** Marque de gisement provisoire : trois petits éclats de couleur. */
function gisementProvisoire(ctx: Ctx, cellule: number, d: number): void {
  const [x, y] = origine(ctx, cellule);
  ctx.fillStyle = css(COULEUR_GISEMENT[d] ?? 0xff00ff);
  ctx.strokeStyle = 'rgba(30,20,12,.8)';
  ctx.lineWidth = 4;
  for (const [cx, cy, r] of [[44, 74, 15], [76, 82, 18], [66, 50, 13]] as const) {
    ctx.beginPath();
    ctx.moveTo(x + cx, y + cy - r);
    ctx.lineTo(x + cx + r, y + cy);
    ctx.lineTo(x + cx, y + cy + r);
    ctx.lineTo(x + cx - r, y + cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/** Pont provisoire : tablier de planches (ou de pierre) entre deux parapets. */
function pontProvisoire(ctx: Ctx, cellule: number, vertical: boolean, grand: boolean, niveau: number): void {
  const [x, y] = origine(ctx, cellule);
  const l = grand ? 78 : 62;
  const d = (TUILE - l) / 2;
  const rect = (a: number, b: number, la: number, lb: number) => (vertical ? ctx.fillRect(x + b, y + a, lb, la) : ctx.fillRect(x + a, y + b, la, lb));
  ctx.fillStyle = niveau === 1 ? '#9a6b3f' : '#a9a49a';
  rect(-MARGE, d, CELLULE, l);
  ctx.fillStyle = niveau === 1 ? '#6e4727' : '#7d7970';
  for (let a = 0; a < TUILE; a += 16) rect(a, d, 3, l);
  ctx.fillStyle = niveau === 1 ? '#4a2e18' : '#56524b';
  rect(-MARGE, d - 5, CELLULE, 9);
  rect(-MARGE, d + l - 4, CELLULE, 9);
}

export interface AtlasCarte {
  terrain: HTMLCanvasElement;
  sprites: HTMLCanvasElement;
  /** Clé -> cellule de l'atlas des sprites. */
  cellules: Map<string, number>;
  /** Couleur moyenne 0xRRGGBB de chaque cellule de sprite (points au zoom éloigné). */
  couleurs: Uint32Array;
  /** Par terrain : première cellule de motif et nombre de motifs (0 : aucun). */
  motifs: { cellule: number; nombre: number }[];
  /** Suite d'images d'une clé animée : première cellule et nombre d'images. */
  image(cle: string): { cellule: number; images: number } | null;
}

export async function construireAtlas(art: ArtApi): Promise<AtlasCarte> {
  const toutes = art.keys();
  const animation = /^(.+)\.(\d+)$/;
  // Sprites utiles à la carte. Les images d'animation d'un bâtiment doivent se
  // suivre dans la grille : on trie par racine puis par numéro.
  const clesSprites = toutes
    .filter((k) => /^[bsnxwm]\./.test(k))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const clesTerrain = toutes.filter((k) => /^(g\.|d\.|r\.\d\.(grand)?pont\.)/.test(k));
  const src = await art.buildAtlas({ tileSize: TUILE, keys: [...clesTerrain, ...clesSprites] });

  const t = toile(NB_CELLULES_TERRAIN, COLONNES);
  for (let terrain = 0; terrain < TERRAIN_COUNT; terrain++) {
    for (let v = 0; v < 4; v++) {
      const cellule = terrain * 4 + v;
      if (copier(t.ctx, src, `g.${terrain}.${v}`, cellule, true)) continue;
      if (copier(t.ctx, src, `g.${terrain}.0`, cellule, true)) continue;
      // Pas encore de sol peint : couleur plate, le shader y ajoute ses nuances.
      const [x, y] = origine(t.ctx, cellule);
      t.ctx.fillStyle = css(art.terrainColor(terrain as Terrain));
      t.ctx.fillRect(x - MARGE, y - MARGE, CELLULE, CELLULE);
    }
  }
  for (let niveau = 1; niveau <= 3; niveau++) {
    PONTS.forEach((p, k) => {
      const cellule = CELLULE_PONT + (niveau - 1) * PONTS.length + k;
      if (!copier(t.ctx, src, `r.${niveau}.${p}`, cellule, true)) pontProvisoire(t.ctx, cellule, k % 2 === 1, k > 1, niveau);
    });
  }

  // 24 colonnes au plus : 3 840 px, sous la limite de 4 096 des téléphones modestes.
  const NB_GISEMENTS = 9;
  const total = NB_GISEMENTS + clesSprites.length;
  const s = toile(total, total > 25 * COLONNES ? 2 * COLONNES : COLONNES);
  const cellules = new Map<string, number>();
  // Les gisements d'abord : la marque n° d est dans la cellule d - 1.
  for (let d = 1; d <= NB_GISEMENTS; d++) {
    if (!copier(s.ctx, src, `d.${d}`, d - 1, false)) gisementProvisoire(s.ctx, d - 1, d);
  }
  let n = NB_GISEMENTS;
  for (const cle of clesSprites) {
    if (copier(s.ctx, src, cle, n, false)) cellules.set(cle, n++);
  }

  // Couleur moyenne de chaque sprite, pondérée par l'opacité.
  const couleurs = new Uint32Array(Math.max(1, n));
  if (n > 0) {
    const mini = document.createElement('canvas');
    mini.width = 8;
    mini.height = 8 * n;
    const mctx = mini.getContext('2d', { willReadFrequently: true })!;
    for (let i = 0; i < n; i++) {
      const [x, y] = origine(s.ctx, i);
      mctx.drawImage(s.canvas, x, y, TUILE, TUILE, 0, i * 8, 8, 8);
    }
    const px = mctx.getImageData(0, 0, 8, 8 * n).data;
    for (let i = 0; i < n; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = i * 256; k < (i + 1) * 256; k += 4) {
        const al = px[k + 3]!;
        r += px[k]! * al; g += px[k + 1]! * al; b += px[k + 2]! * al; a += al;
      }
      couleurs[i] = a ? (Math.round(r / a) << 16) | (Math.round(g / a) << 8) | Math.round(b / a) : 0xd8c49a;
    }
  }

  const motifs = Array.from({ length: TERRAIN_COUNT }, (_, terrain) => {
    const cellule = cellules.get(`m.${terrain}.0`) ?? -1;
    let nombre = 0;
    while (cellule >= 0 && cellules.get(`m.${terrain}.${nombre}`) === cellule + nombre) nombre++;
    return { cellule, nombre };
  });

  return {
    motifs,
    terrain: t.canvas,
    sprites: s.canvas,
    cellules,
    couleurs,
    image(cle) {
      const premiere = cellules.get(cle + '.0');
      if (premiere !== undefined && /^[bx]\./.test(cle)) {
        let images = 1;
        while (cellules.get(`${cle}.${images}`) === premiere + images) images++;
        return { cellule: premiere, images };
      }
      const c = cellules.get(cle);
      if (c !== undefined) return { cellule: c, images: 1 };
      const m = animation.exec(cle);
      return m && cellules.has(m[1]!) ? { cellule: cellules.get(m[1]!)!, images: 1 } : null;
    },
  };
}
