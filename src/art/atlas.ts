// Rastérisation des SVG dans un atlas (navigateur seulement : utilise Image).
import type { ArtAtlas, AtlasFrame } from '../contracts';

/** Pixels dupliqués autour de chaque image : évite les coutures à l'échantillonnage. */
const EXTRUSION = 2;

export const versDataUrl = (svg: string): string => (svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : '');

/** Fixe la taille de rendu : le navigateur trace alors le SVG net à cette taille. */
const aTaille = (svg: string, t: number): string => svg.replace('width="64" height="64"', `width="${t}" height="${t}"`);

function charger(cle: string, svg: string): Promise<HTMLImageElement> {
  return new Promise((ok, echec) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => echec(new Error(`Image illisible : ${cle}`));
    img.src = versDataUrl(svg);
  });
}

export async function construireAtlas(cles: readonly string[], svg: (cle: string) => string, tileSize: number): Promise<ArtAtlas> {
  const connues = [...new Set(cles)].filter((k) => svg(k) !== '');
  const images = await Promise.all(connues.map((k) => charger(k, aTaille(svg(k), tileSize))));

  const pas = tileSize + 2 * EXTRUSION;
  const cols = Math.max(1, Math.ceil(Math.sqrt(connues.length)));
  const canvas = document.createElement('canvas');
  canvas.width = cols * pas;
  canvas.height = Math.max(1, Math.ceil(connues.length / cols)) * pas;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Chaque image passe par un petit canevas, dont on recopie ensuite les bords.
  const petit = document.createElement('canvas');
  petit.width = petit.height = tileSize;
  const pctx = petit.getContext('2d', { willReadFrequently: true })!;

  const E = EXTRUSION;
  const T = tileSize;
  /** Par axe : [source, longueur source, destination, longueur destination]. */
  const bandes = (o: number): [number, number, number, number][] => [[0, 1, o - E, E], [0, T, o, T], [T - 1, 1, o + T, E]];

  const frames: Record<string, AtlasFrame> = {};
  connues.forEach((cle, i) => {
    pctx.clearRect(0, 0, T, T);
    pctx.drawImage(images[i]!, 0, 0, T, T);
    const x = (i % cols) * pas + E;
    const y = Math.floor(i / cols) * pas + E;
    for (const [sx, sw, dx, dw] of bandes(x)) for (const [sy, sh, dy, dh] of bandes(y)) ctx.drawImage(petit, sx, sy, sw, sh, dx, dy, dw, dh);
    frames[cle] = { x, y, w: T, h: T };
  });
  return { canvas, tileSize, frames };
}
