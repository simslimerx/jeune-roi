// Point d'entrée des images du jeu. Tout est dessiné par code, en SVG (64 unités = une case).
// Pour ajouter une image : une entrée dans la famille concernée, rien d'autre.
import type { ArtApi, Terrain } from '../contracts';
import { construireAtlas, versDataUrl } from './atlas';
import { BATIMENTS } from './batiments';
import { DECORS } from './decors-animes';
import { HEROS } from './heros';
import { ICONES } from './icones';
import { GISEMENTS, LIEUX } from './lieux';
import { MOTIFS } from './motifs';
import { documentSvg, type Dessin } from './outils';
import { JOUEUR_COULEUR, PALETTE, ROYAUME_COULEURS, TERRAIN_COULEURS } from './palette';
import { REMPARTS } from './remparts';
import { ROUTES } from './routes';
import { SOLS_PEINTS } from './sols';
import { TERRAINS } from './terrains';
import { BATEAUX, UNITES } from './unites';

const CATALOGUE = new Map<string, Dessin>(
  [TERRAINS, SOLS_PEINTS, MOTIFS, GISEMENTS, BATIMENTS, LIEUX, UNITES, BATEAUX, REMPARTS, ROUTES, HEROS, DECORS, ICONES].flatMap((f) => Object.entries(f)),
);
const cache = new Map<string, string>();
const urls = new Map<string, string>();

const keys = (): string[] => [...CATALOGUE.keys()];

function svg(key: string): string {
  let s = cache.get(key);
  if (s === undefined) {
    const d = CATALOGUE.get(key);
    if (!d) return '';
    s = documentSvg(d);
    cache.set(key, s);
  }
  return s;
}

/** URL data: d'une image, gardée en mémoire (l'encodage coûte autant que le dessin). */
function dataUrl(key: string): string {
  let u = urls.get(key);
  if (u === undefined) {
    u = versDataUrl(svg(key));
    if (u) urls.set(key, u);
  }
  return u;
}

/**
 * Taille et ancrage d'une image, en unités (64 = une case). (ax, ay) est le point à poser
 * sur le milieu du bord bas de la case (ou sur le pied choisi, pour un motif semé).
 */
export function ancre(key: string): { w: number; h: number; ax: number; ay: number } | null {
  const d = CATALOGUE.get(key);
  return d ? { w: d.w, h: d.h, ax: d.ax, ay: d.ay } : null;
}
/** Table de tous les ancrages. */
export const ancres: Readonly<Record<string, { w: number; h: number; ax: number; ay: number }>> = Object.fromEntries(keys().map((k) => [k, ancre(k)!]));

/** Clés commençant par un des préfixes : pour des atlas partiels, ex. clesPar('g.', 'm.'). */
export const clesPar = (...prefixes: string[]): string[] => keys().filter((k) => prefixes.some((p) => k.startsWith(p)));

export const ART: ArtApi = {
  palette: PALETTE,
  terrainColor: (t: Terrain) => TERRAIN_COULEURS[t] ?? 0xff00ff,
  realmColor: (realm: number) => (realm < 0 ? JOUEUR_COULEUR : ROYAUME_COULEURS[realm % ROYAUME_COULEURS.length]!),
  keys,
  svg,
  dataUrl,
  buildAtlas: (opts) => construireAtlas(opts?.keys ?? keys(), (k) => CATALOGUE.get(k), svg, opts?.tileSize ?? 64),
};

export { verifierArt } from './verif';
