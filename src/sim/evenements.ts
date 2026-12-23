/** File d'événements : ils ne partent qu'une fois l'état redevenu cohérent. */
import { MAP_SIZE } from '../contracts';
import type { SimEvents } from '../contracts';
import type { Jeu } from './etat';

export function ecouter<K extends keyof SimEvents>(jeu: Jeu, ev: K, fn: (p: SimEvents[K]) => void): () => void {
  let s = jeu.ecouteurs.get(ev);
  if (!s) jeu.ecouteurs.set(ev, (s = new Set()));
  s.add(fn as (p: never) => void);
  return () => void s.delete(fn as (p: never) => void);
}

/** Met un événement en file. */
export function annoncer<K extends keyof SimEvents>(jeu: Jeu, ev: K, p: SimEvents[K]): void {
  jeu.fil.push({ ev, p } as Jeu['fil'][number]);
}

/** Étend le rectangle des cases modifiées. */
export function salirCases(jeu: Jeu, x0: number, y0: number, x1: number, y1: number): void {
  const r = jeu.rect;
  if (x0 < r.x0) r.x0 = x0;
  if (y0 < r.y0) r.y0 = y0;
  if (x1 > r.x1) r.x1 = x1;
  if (y1 > r.y1) r.y1 = y1;
}

/**
 * Distribue la file. Un écouteur peut lancer une autre opération : ses
 * événements s'ajoutent à la file et partent dans l'ordre.
 */
export function distribuer(jeu: Jeu): void {
  const r = jeu.rect;
  if (r.x1 >= 0) {
    // En tête : les autres écouteurs voient alors une carte déjà à jour.
    jeu.fil.unshift({ ev: 'tilesChanged', p: { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 } });
    r.x0 = r.y0 = MAP_SIZE;
    r.x1 = r.y1 = -1;
  }
  if (jeu.batimentsModifies.size > 0) {
    annoncer(jeu, 'buildingsChanged', { ids: [...jeu.batimentsModifies] });
    jeu.batimentsModifies.clear();
  }
  if (jeu.enDistribution) return;
  jeu.enDistribution = true;
  try {
    for (let e = jeu.fil.shift(); e; e = jeu.fil.shift()) {
      const s = jeu.ecouteurs.get(e.ev);
      if (s) for (const fn of [...s]) (fn as (p: unknown) => void)(e.p);
    }
  } finally {
    jeu.enDistribution = false;
  }
}
