/**
 * Bouton retour d'Android (et du navigateur) : referme ce qui est ouvert, au
 * lieu de quitter le jeu.
 *
 * Chrome saute les entrées d'historique ajoutées sans geste du joueur : on en
 * pose donc plusieurs d'avance à chaque appui, et chaque retour en consomme une.
 * Le catalogue a sa propre pile (état `catPile`) : tant qu'il est ouvert et qu'il
 * lui reste des fiches, le retour est pour lui.
 */
const RESERVE = 6;

export function gererRetour(o: { catalogueOuvert(): boolean; reculer(): void }): void {
  interface Etat { garde?: number; catPile?: number }
  const etat = (): Etat => (history.state as Etat | null) ?? {};
  /** Entrée d'où part le prochain retour. */
  let avant = etat();
  addEventListener('pointerdown', () => {
    if (o.catalogueOuvert()) return;
    for (let k = (etat().garde ?? 0) + 1; k <= RESERVE; k++) history.pushState({ garde: k }, '', location.pathname + location.search);
    avant = etat();
  }, true);
  // Après les gestionnaires du catalogue, qui empilent au clic.
  addEventListener('click', () => { avant = etat(); });
  addEventListener('popstate', () => {
    const duCatalogue = o.catalogueOuvert() && avant.catPile !== undefined;
    avant = etat();
    if (!duCatalogue) o.reculer();
  });
}
