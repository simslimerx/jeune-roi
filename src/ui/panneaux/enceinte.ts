/** Blocs militaires des fiches : l'enceinte d'un rempart, les garnisons d'un camp. */
import { nomDeSite } from '../../data';
import type { Contexte } from '../contexte';
import { compte } from '../armees';
import { bouton, h, icone } from '../dom';
import { OutilTrace } from '../carte/trace';
import { complet } from '../format';
import { T, TA } from '../textes.fr';
import { panneauArmee, panneauGarnison } from './armee';
import { ligneValeur } from './commun';
import { panneauMission } from './mission';
import { nomCamp, puceTroupes } from './troupes';

export function blocCamp(c: Contexte, id: number): HTMLElement {
  const { tier } = c.sim.weaponTier();
  return h('div', 'bloc', h('h3', '', TA.garnisonsDuCamp), ...c.sim.garrisons().filter((g) => g.campId === id).map((g) =>
    bouton('garnison-fiche', () => c.feuilles.ouvrir(panneauGarnison(c, g.id), () => c.feuilles.ouvrir(panneauArmee(c, 'garnisons'))),
      h('span', 'carte-tete', h('strong', '', g.name), h('small', '', T.rapport(complet(g.used), complet(g.capacity)))), puceTroupes(g.troops, tier))));
}

export function blocEnceinte(c: Contexte, tile: number, redessiner: () => void): HTMLElement | null {
  const { sim, monde } = c;
  const id = sim.enceinteAt(tile);
  const e = sim.enceintes().find((x) => x.id === id);
  if (!e) return null;
  const dedans = [e.enclosesCastle ? T.leChateau : '', ...e.enclosedVillages.map((s) => nomDeSite(monde.sites[s]!, monde.seed))].filter(Boolean);
  const { tier } = sim.weaponTier();
  const poster = bouton('btn btn-or', () => c.feuilles.ouvrir(panneauMission(c, { kind: 'enceinte', enceinteId: e.id })), icone('renfort'), TA.poster);
  poster.dataset.action = 'poster';
  return h('div', 'bloc', h('h3', '', T.enceinte),
    ligneValeur(T.longueur, T.nCases(complet(e.tiles.length), e.tiles.length)),
    ligneValeur(T.portesEtTours, `${e.gates} · ${e.towers}`),
    ligneValeur(T.niveauEnceinte, String(e.level)),
    ligneValeur(T.placesTroupes, complet(e.slots)),
    ligneValeur(T.enceinteFermee, e.closed ? T.enferme(complet(e.enclosedTiles)) : T.non, e.closed ? 'vert' : ''),
    dedans.length ? ligneValeur(T.protegeLieux, dedans.join(', ')) : null,
    e.authorityBonus > 0 ? ligneValeur(T.cAutorite, `+${complet(e.authorityBonus)}`, 'vert') : h('p', 'doux', T.aideEnceinte),
    ligneValeur(TA.campRelie, e.linkedCamp >= 0 ? nomCamp(c, sim.camps().find((x) => x.id === e.linkedCamp)) : TA.aucunCamp),
    e.linkedCamp >= 0 ? h('p', 'doux', TA.aideCampRelie) : null,
    h('div', 'ligne', h('span', '', TA.defenseursMur), puceTroupes(e.defenders, tier)),
    compte(e.posted) ? h('div', 'ligne', h('span', '', TA.postes), puceTroupes(e.posted, tier)) : null,
    h('div', 'rangee-boutons', poster, compte(e.posted) ? bouton('btn', () => {
      if (sim.recallEnceinte(e.id).ok) c.toasts.montrer({ texte: TA.rappelMur, image: 'i.renfort' });
      redessiner();
    }, TA.rappelerMur) : null),
    h('div', 'rangee-boutons', bouton('btn', () => { c.feuilles.fermer(); c.prendreOutil(new OutilTrace(c, 'rempart')); }, T.prolonger)));
}
