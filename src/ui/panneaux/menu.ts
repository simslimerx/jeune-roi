/** Menu : tout ce qui n'a pas son onglet. */
import { bouton, h, icone } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { FONCTIONS } from '../fonctions';
import { T } from '../textes.fr';

export interface EntreeMenu { id: string; nom: string; icone: string; ouvrir: () => void }
export function panneauMenu(c: Contexte, entrees: EntreeMenu[]): Panneau {
  const tuile = (e: EntreeMenu): HTMLElement => {
    const b = bouton('tuile', e.ouvrir, icone(e.icone, e.nom, 'tuile-ico'), h('span', '', e.nom));
    b.dataset.menu = e.id;
    return b;
  };
  const outils = FONCTIONS.map((f) => ({ id: f.id, nom: T.fonctions[f.id], icone: f.icone, ouvrir: () => { c.feuilles.fermer(); f.ouvrir(c); } }));
  return { cle: 'menu', titre: T.menu, icone: 'livre', corps: h('div', 'tuiles', ...[...entrees, ...outils].map(tuile)) };
}
