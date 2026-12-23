/** Bloc de la fiche d'un rempart : l'enceinte entière dont il fait partie. */
import { nomDeSite } from '../../data';
import type { Contexte } from '../contexte';
import { bouton, h } from '../dom';
import { OutilTrace } from '../carte/trace';
import { complet } from '../format';
import { T } from '../textes.fr';
import { ligneValeur } from './commun';

export function blocEnceinte(c: Contexte, tile: number): HTMLElement | null {
  const { sim, monde } = c;
  const id = sim.enceinteAt(tile);
  const e = sim.enceintes().find((x) => x.id === id);
  if (!e) return null;
  const dedans = [e.enclosesCastle ? T.leChateau : '', ...e.enclosedVillages.map((s) => nomDeSite(monde.sites[s]!, monde.seed))].filter(Boolean);
  return h('div', 'bloc', h('h3', '', T.enceinte),
    ligneValeur(T.longueur, T.nCases(complet(e.tiles.length), e.tiles.length)),
    ligneValeur(T.portesEtTours, `${e.gates} · ${e.towers}`),
    ligneValeur(T.niveauEnceinte, String(e.level)),
    ligneValeur(T.placesTroupes, complet(e.slots)),
    ligneValeur(T.enceinteFermee, e.closed ? T.enferme(complet(e.enclosedTiles)) : T.non, e.closed ? 'vert' : ''),
    dedans.length ? ligneValeur(T.protegeLieux, dedans.join(', ')) : null,
    e.authorityBonus > 0 ? ligneValeur(T.cAutorite, `+${complet(e.authorityBonus)}`, 'vert') : h('p', 'doux', T.aideEnceinte),
    h('div', 'rangee-boutons', bouton('btn', () => { c.feuilles.fermer(); c.prendreOutil(new OutilTrace(c, 'rempart')); }, T.prolonger)));
}
