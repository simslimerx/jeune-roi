/** Mode triche. Rien n'agit tant que `activer` n'a pas été appelé ; la marque est définitive. */
import type { Rank } from '../contracts';
import { toutDevoiler } from './cases';
import { gagner } from './etat';
import type { Jeu } from './etat';
import { annoncer } from './evenements';

export function activer(jeu: Jeu): void {
  if (jeu.etat.cheat.enabled) return;
  jeu.etat.cheat.enabled = true;
  annoncer(jeu, 'cheatEnabled', {});
}

export function ajouterOr(jeu: Jeu, montant: number): void {
  if (jeu.etat.cheat.enabled && Number.isFinite(montant) && montant > 0) gagner(jeu, montant);
}

export function regler(jeu: Jeu, option: 'infiniteGold' | 'autoWin' | 'raidsOff', on: boolean): void {
  if (jeu.etat.cheat.enabled) jeu.etat.cheat[option] = on;
}

/** Rang Couronne et toutes les recherches (elles ouvrent tout ce qui est verrouillé). Un seul `rankUp`. */
export function toutDebloquer(jeu: Jeu): void {
  if (!jeu.etat.cheat.enabled) return;
  for (const r of jeu.data.research) jeu.recherches.add(r.id);
  const dernier = jeu.data.ranks[jeu.data.ranks.length - 1].rank as Rank;
  if (jeu.etat.rank !== dernier) {
    jeu.etat.rank = dernier;
    annoncer(jeu, 'rankUp', { rank: dernier });
  }
  jeu.sale.effets = true;
}

export function revelerCarte(jeu: Jeu): void {
  if (jeu.etat.cheat.enabled) toutDevoiler(jeu);
}
