/** Menu : tout ce qui n'a pas son onglet, et les fonctions à venir. */
import { bouton, h, icone } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { FONCTIONS, utilisable } from '../fonctions';
import { T } from '../textes.fr';

export function panneauMenu(c: Contexte, entrees: { id: string; nom: string; icone: string; ouvrir: () => void }[]): Panneau {
  const tuile = (id: string, nom: string, ico: string, ouvrir: (() => void) | null): HTMLElement => {
    const b = bouton('tuile', () => ouvrir?.(), icone(ico, nom, 'tuile-ico'), h('span', '', nom), ouvrir ? null : h('small', '', T.bientot));
    b.disabled = !ouvrir;
    b.dataset.menu = id;
    return b;
  };
  const pretes = FONCTIONS.filter((f) => utilisable(f, c.sim));
  const futures = FONCTIONS.filter((f) => !utilisable(f, c.sim));
  const corps = h('div', 'liste',
    h('div', 'tuiles', ...entrees.map((e) => tuile(e.id, e.nom, e.icone, e.ouvrir)), ...pretes.map((f) => tuile(f.id, T.fonctions[f.id], f.icone, () => { c.feuilles.fermer(); f.ouvrir!(c); }))),
    ...(futures.length ? [h('h3', '', T.bientot), h('div', 'tuiles tuiles-futures', ...futures.map((f) => tuile(f.id, T.fonctions[f.id], f.icone, null))), h('p', 'doux', T.plusTardPhrase)] : []));
  return { cle: 'menu', titre: T.menu, icone: 'livre', corps };
}
