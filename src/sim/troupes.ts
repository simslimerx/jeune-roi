/** Petites opérations sur les effectifs (Troops). */
import { UNIT_COUNT, UNIT_IDS } from '../contracts';
import type { Troops } from '../contracts';
import type { Jeu } from './etat';

export const aucune = (): Troops => new Array<number>(UNIT_COUNT).fill(0);
export const compte = (t: Troops): number => t.reduce((a, n) => a + n, 0);
export const plus = (a: Troops, b: Troops): Troops => a.map((n, u) => n + b[u]);
export const moins = (a: Troops, b: Troops): Troops => a.map((n, u) => n - b[u]);
export const contient = (a: Troops, b: Troops): boolean => a.every((n, u) => n >= b[u]);
export const valides = (t: unknown): t is Troops => Array.isArray(t) && t.length === UNIT_COUNT && t.every((n) => Number.isInteger(n) && n >= 0);
/** Places prises (somme des UnitDef.size). */
export const places = (jeu: Jeu, t: Troops): number => t.reduce((a, n, u) => a + n * jeu.data.units[UNIT_IDS[u]].size, 0);

/** Ce qui tient dans `libre` places, dans l'ordre des unités donné. */
export function limiter(jeu: Jeu, t: Troops, libre: number, ordre: readonly number[] = [0, 1, 2, 3, 4, 5]): Troops {
  const l = aucune();
  for (const u of ordre) {
    const s = jeu.data.units[UNIT_IDS[u]].size;
    l[u] = Math.min(t[u], Math.max(0, Math.floor(libre / s + 1e-9)));
    libre -= l[u] * s;
  }
  return l;
}
