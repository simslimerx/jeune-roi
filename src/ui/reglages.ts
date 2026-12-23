/** Préférences du joueur, communes à toutes les parties. */
export interface Reglages {
  musique: number;
  effets: number;
  tutoriel: boolean;
  animations: boolean;
  miniCarte: boolean | null;
  /** Conseils déjà lus : 'base' (premiers pas), puis un par nouveauté. */
  vus: string[];
}
const CLE = 'jeune-roi.reglages';
const DEFAUT: Reglages = { musique: 0.6, effets: 0.8, tutoriel: true, animations: true, miniCarte: null, vus: [] };

export const reglages: Reglages = lire();

function lire(): Reglages {
  try {
    return { ...DEFAUT, ...(JSON.parse(localStorage.getItem(CLE) ?? '{}') as Partial<Reglages>) };
  } catch {
    return { ...DEFAUT };
  }
}
export function regler<K extends keyof Reglages>(cle: K, valeur: Reglages[K]): void {
  reglages[cle] = valeur;
  try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch { /* stockage refusé : le réglage vaut pour cette visite */ }
}
