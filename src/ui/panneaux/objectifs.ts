/** Objectifs : la carte réduite toujours visible, et le panneau. */
import { texteObjectif } from '../../data';
import type { GameSim, ObjectiveStatus } from '../../contracts';
import { bouton, ecrire, h, icone, jauge } from '../dom';
import type { Panneau } from '../feuille';
import type { Contexte } from '../contexte';
import { abrege, complet } from '../format';
import { T } from '../textes.fr';

const avancement = (o: ObjectiveStatus): string => T.rapport(abrege(o.progress), abrege(o.target));

export class CarteObjectifs {
  readonly racine: HTMLButtonElement;
  private ids = '';
  private valeurs: HTMLElement[] = [];
  constructor(ouvrir: () => void) {
    this.racine = bouton('carte-objectifs', ouvrir);
    this.racine.setAttribute('aria-label', T.objectifs);
  }
  rafraichir(sim: GameSim): void {
    const l = sim.objectives();
    this.racine.hidden = l.length === 0;
    const ids = l.map((o) => o.def.id).join();
    if (ids !== this.ids) {
      this.ids = ids;
      this.valeurs = l.map(() => h('b'));
      this.racine.replaceChildren(...l.map((o, i) => h('span', '', i === 0 ? icone('objectif', T.objectifs) : h('i'), h('span', '', texteObjectif(o.def.id).nom), this.valeurs[i])));
    }
    l.forEach((o, i) => ecrire(this.valeurs[i]!, avancement(o)));
  }
}

export function panneauObjectifs(c: Contexte): Panneau {
  const corps = h('div', 'liste');
  const rendre = (): void => {
    const l = c.sim.objectives();
    corps.replaceChildren(
      h('p', 'doux', l.length ? T.introObjectifs : T.tousFaits),
      ...l.map((o) => {
        const t = texteObjectif(o.def.id);
        return h('div', 'bloc', h('div', 'carte-tete', h('strong', '', t.nom), h('b', '', avancement(o))), h('p', '', t.desc), jauge(o.progress, o.target),
          h('p', 'puce bon', icone('or'), T.recompense(complet(o.def.rewardGold))));
      }));
  };
  rendre();
  return { cle: 'objectifs', titre: T.objectifs, icone: 'objectif', corps, rafraichir: rendre };
}
