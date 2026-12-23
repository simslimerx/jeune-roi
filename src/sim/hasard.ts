/**
 * Hasard sans état : un nombre 0..1 qui ne dépend que de la graine du monde et de
 * la question posée (« raid n° 12 »). Rien à enregistrer, et une partie rechargée
 * connaît le même sort.
 */
import type { Jeu } from './etat';

export function graine(jeu: Jeu, ...cles: number[]): number {
  let h = jeu.monde.seed | 0;
  for (const c of cles) {
    h = Math.imul(h ^ (c | 0) ^ (h >>> 15), 0x9e3779b1);
    h ^= h >>> 13;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function hasard(jeu: Jeu, ...cles: number[]): number {
  return graine(jeu, ...cles) / 2 ** 32;
}

/** Sujets, pour que deux questions de même numéro ne se répondent pas pareil. */
export const SUJET = { bataille: 1, espion: 2, objet: 3, raidDate: 4, raidVient: 5, raidCase: 6, raidTier: 7, raidSort: 8 } as const;
