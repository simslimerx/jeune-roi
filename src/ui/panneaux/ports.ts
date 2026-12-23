/** Bateaux : routes maritimes d'un port ou de tout le royaume, capacité des îles. */
import type { Result, SeaRoute } from '../../contracts';
import { nomDeSite, nomIle, texteBateau } from '../../data';
import { bouton, h, icone, image, urlImage } from '../dom';
import type { Contexte } from '../contexte';
import { OutilMer } from '../carte/mer';
import { confirmer, type Panneau } from '../feuille';
import { complet, debit, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';
import { majCouts, marquerCout } from './commun';

function nomArrivee(c: Contexte, r: SeaRoute): string {
  const { monde } = c;
  const s = monde.siteAt[r.toTile]!;
  if (s >= 0) return nomDeSite(monde.sites[s]!, monde.seed);
  const m = monde.landmass[r.toTile]!;
  return m >= 2 ? nomIle(m, monde.seed) : T.continent;
}

function ligneRoute(c: Contexte, r: SeaRoute, redessiner: () => void): HTMLElement {
  const { sim } = c;
  const agir = (x: Result, son: 'amelioration' | 'demolition'): void => {
    jouerSon(x.ok ? son : 'erreur');
    if (!x.ok) c.toasts.montrer({ texte: RAISONS[x.reason], erreur: true });
    redessiner();
  };
  const fermer = async (): Promise<void> => {
    if (await confirmer(T.fermerRouteQuestion, T.fermerRouteTexte, T.fermerRoute, true)) agir(sim.closeSeaRoute(r.id), 'demolition');
  };
  const cout = sim.upgradeSeaRouteCost(r.id);
  const cle = urlImage(`n.${r.ship}@${r.level}`) ? `n.${r.ship}@${r.level}` : `n.${r.ship}`;
  return h('div', 'bloc',
    h('div', 'partie-tete', image(cle, texteBateau(r.ship).nom, 'partie-ico'), h('div', '', h('strong', '', nomArrivee(c, r)),
      h('small', '', `${texteBateau(r.ship).nom} · ${T.niveau(r.level, sim.data.ships[r.ship].maxLevel)}`),
      h('small', 'bon', `${T.capaciteMer(debit(r.capacity))} · +${T.orMin(debit(r.goldPerMin))}`))),
    h('div', 'rangee-boutons',
      bouton('btn btn-discret', () => void fermer(), T.fermerRoute),
      ...sim.unlockedShips().filter((s) => s !== r.ship).map((s) => bouton('btn', () => agir(sim.setSeaRouteShip(r.id, s), 'amelioration'), texteBateau(s).nom)),
      Number.isFinite(cout) && r.level < sim.maxShipLevel() ? marquerCout(bouton('btn btn-or', () => agir(sim.upgradeSeaRoute(r.id), 'amelioration'), T.ameliorerPour(complet(cout))), cout) : null));
}

function boutonOuvrir(c: Contexte, port: number): HTMLElement {
  const libres = c.sim.portFreeRoutes(port);
  const b = bouton('btn btn-or', () => { c.feuilles.fermer(); c.prendreOutil(new OutilMer(c, port)); }, T.ouvrirRouteMer(libres));
  b.disabled = libres === 0;
  b.dataset.action = 'route-mer';
  return b;
}

/** Îles où l'on produit : capacité des bateaux, saturée ou non. */
const lignesIles = (c: Contexte): HTMLElement[] => c.sim.overseas().map((o) =>
  h('div', `bloc${o.ratio < 1 ? ' alerte' : ''}`, h('div', 'ligne', h('strong', '', nomIle(o.landmass, c.monde.seed)), h('b', '', T.rapport(debit(o.produced), `${debit(o.capacity)}/min`))),
    o.ratio < 1 ? h('p', 'rouge', T.merSaturee(pourcent(o.ratio))) : null));

/** Bloc de la fiche d'un port. */
export function blocPort(c: Contexte, id: number, redessiner: () => void): HTMLElement {
  return h('div', 'liste', h('h3', '', T.routesMer),
    ...c.sim.seaRoutes().filter((r) => r.fromPort === id || r.toPort === id).map((r) => ligneRoute(c, r, redessiner)),
    h('div', 'rangee-boutons', boutonOuvrir(c, id)));
}

export function panneauPorts(c: Contexte): Panneau {
  const { sim } = c;
  const corps = h('div', 'liste');
  const rendre = (): void => {
    const b = sim.state.buildings;
    const ports = [...Array(b.count).keys()].filter((i) => b.type[i] !== 255 && sim.data.buildings[b.type[i]!]!.naval === 'port');
    const libre = ports.find((p) => sim.portFreeRoutes(p) > 0);
    corps.replaceChildren(
      h('p', 'doux', ports.length ? T.introPorts : T.aucunPort),
      ...(libre === undefined ? [] : [h('div', 'rangee-boutons', boutonOuvrir(c, libre))]),
      ...sim.seaRoutes().map((r) => ligneRoute(c, r, rendre)), ...lignesIles(c));
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
  };
  rendre();
  return { cle: 'ports', titre: T.fonctions.ports, icone: 'bateau', taille: 'haut', corps, rafraichir: rendre, tic: () => majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold) };
}

/** L'île de ce bâtiment produit plus que ses bateaux n'emportent : la cause à nommer, ou ''. */
export function saturationMer(c: Contexte, tile: number): string {
  const o = c.sim.overseas().find((x) => x.landmass === c.monde.landmass[tile]);
  return o && o.ratio < 1 ? T.merSaturee(pourcent(o.ratio)) : '';
}
