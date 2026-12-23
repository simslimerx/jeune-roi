/**
 * Versions du générateur. Une sauvegarde ne contient que les réglages et le
 * numéro de version : un monde déjà joué doit rester identique pour toujours.
 *
 * Pour changer le monde produit (règle, seuil, ordre d'un tirage au hasard) :
 *   1. copier `v1/` en `v2/` et modifier la copie, jamais l'original ;
 *   2. l'ajouter à GENERATEURS et passer GEN_VERSION à 2 ;
 *   3. ajouter ses empreintes au test « les mondes publiés ne changent jamais ».
 */
import type { GenProgress, WorldConfig, WorldData } from '../../contracts';
import { genererV1 } from './v1/monde';

type Generateur = (config: WorldConfig, onProgress?: (p: GenProgress) => void) => WorldData;

const GENERATEURS: Record<number, Generateur> = { 1: genererV1 };

/** Version utilisée pour les nouvelles parties. */
export const GEN_VERSION = 1;

/** Déterministe et pur : mêmes config et version => mêmes tableaux, octet pour octet. */
export function generateWorld(
  config: WorldConfig,
  onProgress?: (p: GenProgress) => void,
  genVersion: number = GEN_VERSION,
): WorldData {
  if (!Object.hasOwn(GENERATEURS, genVersion)) {
    throw new Error(
      `Version ${genVersion} du générateur de carte inconnue (connues : ${Object.keys(GENERATEURS).join(', ')}). ` +
        'Cette partie vient peut-être d\'une version plus récente du jeu.',
    );
  }
  return GENERATEURS[genVersion](config, onProgress);
}
