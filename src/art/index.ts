// Point d'entrée des images du jeu. Tout est dessiné par code, en SVG de 64 × 64 unités.
// Pour ajouter une image : une entrée dans la famille concernée, rien d'autre.
import type { ArtApi, Terrain } from '../contracts';
import { construireAtlas, versDataUrl } from './atlas';
import { BATIMENTS } from './batiments';
import { ICONES } from './icones';
import { GISEMENTS, LIEUX } from './lieux';
import { JOUEUR_COULEUR, PALETTE, ROYAUME_COULEURS, TERRAIN_COULEURS } from './palette';
import { REMPARTS } from './remparts';
import { TERRAINS } from './terrains';
import { BATEAUX, UNITES } from './unites';

const CATALOGUE = new Map<string, () => string>(
  [TERRAINS, GISEMENTS, BATIMENTS, LIEUX, UNITES, BATEAUX, REMPARTS, ICONES].flatMap((f) => Object.entries(f)),
);
const cache = new Map<string, string>();

const keys = (): string[] => [...CATALOGUE.keys()];

function svg(key: string): string {
  let s = cache.get(key);
  if (s === undefined) {
    const dessin = CATALOGUE.get(key);
    if (!dessin) return '';
    s = dessin();
    cache.set(key, s);
  }
  return s;
}

export const ART: ArtApi = {
  palette: PALETTE,
  terrainColor: (t: Terrain) => TERRAIN_COULEURS[t] ?? 0xff00ff,
  realmColor: (realm: number) => (realm < 0 ? JOUEUR_COULEUR : ROYAUME_COULEURS[realm % ROYAUME_COULEURS.length]!),
  keys,
  svg,
  dataUrl: (key: string) => versDataUrl(svg(key)),
  buildAtlas: (opts) => construireAtlas(opts?.keys ?? keys(), svg, opts?.tileSize ?? 64),
};
