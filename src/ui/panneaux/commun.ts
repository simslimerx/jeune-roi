/** Morceaux partagés par les panneaux. */
import type { BuildingDef, Flow } from '../../contracts';
import { nomRessource } from '../../data';
import { h, icone } from '../dom';
import { complet, debit } from '../format';
import { T } from '../textes.fr';
import { RES_KEYS } from '../../contracts';

export const puceFlux = (f: Flow, mult = 1): HTMLElement =>
  h('span', 'puce', icone(RES_KEYS[f.res]!, nomRessource(f.res)), T.debit(debit(f.perMin * mult), nomRessource(f.res).toLowerCase()));
export const puceOr = (n: number): HTMLElement => h('span', 'puce', icone('or'), T.orMin(debit(n)));

/** Bouton de prix : `majCouts` le grise quand l'or manque. */
export function marquerCout<E extends HTMLElement>(el: E, cout: number): E {
  el.dataset.cout = String(cout);
  return el;
}
export function majCouts(racine: ParentNode, or: number, infini: boolean): void {
  for (const el of racine.querySelectorAll<HTMLElement>('[data-cout]')) el.classList.toggle('cher', !infini && Number(el.dataset.cout) > or);
}
export const prixOr = (n: number): HTMLElement => marquerCout(h('span', 'prix', icone('or'), complet(n)), n);

export const ligneValeur = (nom: string, valeur: string | Node, classe = ''): HTMLElement => h('div', `ligne ${classe}`, h('span', '', nom), h('b', '', valeur));

/** Entrées et sorties d'un bâtiment selon son mode et son niveau. */
export function fluxDe(d: BuildingDef, mode: number, niveau: number): { produit: Flow[]; utilise: Flow[] } {
  const m = mode > 0 ? d.modes[mode - 1] : undefined;
  const fois = (l: Flow[]): Flow[] => l.map((f) => ({ res: f.res, perMin: f.perMin * niveau }));
  return {
    produit: fois(m?.produces ?? d.produces),
    utilise: d.levelDefs ? (d.levelDefs[niveau - 1]?.consumes ?? []) : fois(m?.consumes ?? d.consumes),
  };
}
