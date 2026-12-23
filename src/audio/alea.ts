/** Hasard déterministe (mulberry32) et petites aides de tirage. */
import type { Rng } from '../contracts';

export function creerAlea(graine: number): Rng {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function choisir<T>(rng: Rng, liste: readonly T[]): T {
  return liste[Math.floor(rng() * liste.length)]!;
}

export function entre(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
