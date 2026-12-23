// Rastérisation des SVG dans un atlas (navigateur seulement : utilise Image).
import type { ArtAtlas, AtlasFrame } from '../contracts';
import type { Dessin } from './outils';

/** Pixels dupliqués autour de chaque image : évite les coutures à l'échantillonnage. */
const EXTRUSION = 2;
/** Côté maximal sûr d'une texture sur téléphone. */
const COTE_MAX = 4096;

export const versDataUrl = (svg: string): string => (svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : '');

/** Étagères chargées en même temps : borne la mémoire. */
const PARALLELE = 4;

/** Cadre avec point d'ancrage au sol, en pixels de l'atlas depuis le coin du cadre. Une image de
 * `u` unités occupe toujours u / 64 case à l'écran, quelle que soit sa définition dans l'atlas. */
export interface CadreAncre extends AtlasFrame { ax: number; ay: number }

function charger(svg: string): Promise<HTMLImageElement> {
  return new Promise((ok, echec) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => echec(new Error('Bande d’atlas illisible'));
    img.src = versDataUrl(svg);
  });
}

interface Place { cle: string; d: Dessin; w: number; h: number; x: number; y: number }

/** Range les images par étagères de hauteur décroissante ; renvoie la hauteur totale. */
function ranger(p: Place[], largeur: number): number {
  let x = 0, y = 0, rang = 0;
  for (const q of p) {
    const w = q.w + 2 * EXTRUSION, h = q.h + 2 * EXTRUSION;
    if (x + w > largeur) { x = 0; y += rang; rang = 0; }
    q.x = x + EXTRUSION;
    q.y = y + EXTRUSION;
    x += w;
    rang = Math.max(rang, h);
  }
  return y + rang;
}

async function construire(cles: readonly string[], dessin: (c: string) => Dessin | undefined, svg: (c: string) => string, tileSize: number): Promise<ArtAtlas> {
  const places: Place[] = [];
  for (const cle of new Set(cles)) {
    const d = dessin(cle);
    if (d) places.push({ cle, d, w: Math.round((d.w * tileSize) / 64), h: Math.round((d.h * tileSize) / 64), x: 0, y: 0 });
  }
  // Trop d'images pour une texture : on réduit celles qui débordent de la case (bâtiments,
  // lieux, motifs, unités) sans toucher aux tuiles, qui doivent rester à l'échelle exacte.
  const libres = places.filter((p) => !/^[tgrw]\./.test(p.cle));
  const initiales = libres.map((p) => [p.w, p.h] as const);
  let largeur = 0, hauteur = 0;
  for (let k = 1; k > 0.3; k -= 0.07) {
    libres.forEach((p, i) => { p.w = Math.round(initiales[i]![0] * k); p.h = Math.round(initiales[i]![1] * k); });
    places.sort((a, b) => b.h - a.h);
    const surface = places.reduce((s, p) => s + (p.w + 4) * (p.h + 4), 0);
    largeur = Math.min(COTE_MAX, Math.max(...places.map((p) => p.w + 4), 256, Math.ceil(Math.sqrt(surface * 1.05))));
    hauteur = ranger(places, largeur);
    if (hauteur > COTE_MAX) hauteur = ranger(places, (largeur = COTE_MAX));
    if (hauteur <= COTE_MAX) break;
  }
  if (hauteur > COTE_MAX) throw new Error(`Atlas trop grand (${largeur} × ${hauteur}) : réduire tileSize ou le nombre de clés.`);

  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = Math.max(1, hauteur);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const E = EXTRUSION;
  /** Par axe : [source, longueur source, destination, longueur destination]. */
  const bandes = (s: number, o: number, t: number): [number, number, number, number][] => [[s, 1, o - E, E], [s, t, o, t], [s + t - 1, 1, o + t, E]];

  // Un seul document SVG par étagère : ouvrir un document coûte bien plus cher que le
  // tracer. Les identifiants de dégradés dépendent de leur contenu, donc sans conflit.
  const rangs = new Map<number, Place[]>();
  for (const p of places) rangs.set(p.y, [...(rangs.get(p.y) ?? []), p]);
  const etagere = document.createElement('canvas');
  const ectx = etagere.getContext('2d')!;
  const frames: Record<string, CadreAncre> = {};
  const liste = [...rangs.values()];
  for (let i = 0; i < liste.length; i += PARALLELE) {
    const paquet = liste.slice(i, i + PARALLELE);
    const images = await Promise.all(paquet.map((rang) => {
      const h = Math.max(...rang.map((p) => p.h));
      const corps = rang.map((p) => svg(p.cle).replace(/width="[\d.]+" height="[\d.]+"/, `x="${p.x}" y="0" width="${p.w}" height="${p.h}" preserveAspectRatio="none"`)).join('');
      return charger(`<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${h}" viewBox="0 0 ${largeur} ${h}">${corps}</svg>`);
    }));
    paquet.forEach((rang, j) => {
      const img = images[j]!;
      etagere.width = largeur; // efface aussi le canevas
      etagere.height = img.naturalHeight;
      ectx.drawImage(img, 0, 0);
      for (const { cle, d, w, h, x, y } of rang) {
        for (const [sx, sw, dx, dw] of bandes(x, x, w)) for (const [sy, sh, dy, dh] of bandes(0, y, h)) ctx.drawImage(etagere, sx, sy, sw, sh, dx, dy, dw, dh);
        frames[cle] = { x, y, w, h, ax: (d.ax * w) / d.w, ay: (d.ay * h) / d.h };
      }
    });
  }
  return { canvas, tileSize, frames };
}

/** Atlas déjà construits, gardés tant que quelqu'un s'en sert. */
const cache = new Map<string, WeakRef<ArtAtlas>>();
const enCours = new Map<string, Promise<ArtAtlas>>();

export function construireAtlas(cles: readonly string[], dessin: (c: string) => Dessin | undefined, svg: (c: string) => string, tileSize: number): Promise<ArtAtlas> {
  const id = `${tileSize}|${cles.join('|')}`;
  const pret = cache.get(id)?.deref();
  if (pret) return Promise.resolve(pret);
  let p = enCours.get(id);
  if (!p) {
    p = construire(cles, dessin, svg, tileSize).then((a) => (cache.set(id, new WeakRef(a)), a)).finally(() => enCours.delete(id));
    enCours.set(id, p);
  }
  return p;
}
