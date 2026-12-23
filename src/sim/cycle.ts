/**
 * Fin d'opération : remet les totaux d'aplomb dans le bon ordre, fait monter le
 * rang, valide les objectifs, puis distribue les événements. Chaque méthode
 * publique qui modifie l'état passe par `finir`, jamais par les modules eux-mêmes.
 */
import { refaireAutorite } from './autorite';
import { refaireMultLocaux } from './batiments';
import { redevoiler } from './cases';
import { calculerDebits, calculerOr } from './debits';
import { recalculerEffets } from './effets';
import type { Jeu } from './etat';
import { annoncer, distribuer } from './evenements';
import { promouvoir, validerObjectifs } from './progression';
import { majTaille } from './taille';

/** Recalcule ce qui est marqué comme périmé. */
export function mettreAJour(jeu: Jeu): void {
  const { sale, mult } = jeu;
  if (sale.effets) {
    const { voisinage, rayonAutorite, brouillard } = mult;
    recalculerEffets(jeu);
    sale.effets = false;
    if (mult.voisinage !== voisinage) refaireMultLocaux(jeu);
    if (mult.rayonAutorite !== rayonAutorite) refaireAutorite(jeu);
    if (mult.brouillard > brouillard) redevoiler(jeu);
    sale.debits = sale.taille = true;
  }
  if (sale.taille) majTaille(jeu);
  if (sale.debits) calculerDebits(jeu);
  if (sale.or) calculerOr(jeu);
}

export function finir(jeu: Jeu): void {
  const { etat, sale } = jeu;
  const or = jeu.or.total;
  const { population, tileCap } = etat;
  let debits = false;
  let effets = false;
  do {
    debits ||= sale.debits || sale.effets;
    effets ||= sale.effets;
    mettreAJour(jeu);
  } while (promouvoir(jeu));
  validerObjectifs(jeu);

  if (debits) annoncer(jeu, 'flowsChanged', {});
  if (jeu.or.total !== or) annoncer(jeu, 'goldRateChanged', {});
  // Un effet peut aussi changer le nombre de camps permis.
  if (effets || etat.population !== population || etat.tileCap !== tileCap) annoncer(jeu, 'kingdomSizeChanged', {});
  distribuer(jeu);
}
