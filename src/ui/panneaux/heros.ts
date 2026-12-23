/** Le jeune roi : niveau, blessure, garnison, équipement, objets. */
import type { HeroSlot } from '../../contracts';
import { nomEmplacement, nomRarete, texteHeros, texteObjet } from '../../data';
import type { Contexte } from '../contexte';
import { bouton, h, image, jauge } from '../dom';
import { complet, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { ligneValeur } from './commun';
import { minuteur, nomCamp } from './troupes';

const PLACES: HeroSlot[] = ['arme', 'armure', 'monture', 'talisman'];

export function ongletHeros(c: Contexte, redessiner: () => void): HTMLElement[] {
  const { sim } = c;
  const r = sim.hero();
  const camps = sim.camps();
  const garnisons = sim.garrisons();
  const def = (id: string) => sim.data.heroItems.find((o) => o.id === id);
  const equiper = (id: string | null, slot: HeroSlot): void => {
    const x = sim.equipItem(id, slot);
    jouerSon(x.ok ? 'clic' : 'erreur');
    if (!x.ok) c.toasts.montrer({ texte: RAISONS[x.reason], erreur: true });
    redessiner();
  };
  const choix = h('select', 'champ');
  choix.setAttribute('aria-label', TA.accompagne);
  for (const g of garnisons) {
    const o = h('option', '', TA.optionGarnison(g.name, nomCamp(c, camps.find((x) => x.id === g.campId)), complet(g.used), complet(g.capacity)));
    o.value = String(g.id);
    o.selected = g.id === r.garrisonId;
    o.disabled = g.missionId >= 0 && g.id !== r.garrisonId;
    choix.append(o);
  }
  choix.disabled = r.missionId >= 0 || r.woundedSec > 0;
  choix.addEventListener('change', () => {
    const x = sim.setHeroGarrison(Number(choix.value));
    if (!x.ok) c.toasts.montrer({ texte: RAISONS[x.reason], erreur: true });
    choix.blur();
    redessiner();
  });
  const attaque = r.effects.reduce((s, e) => s + (e.kind === 'unitStat' && e.unit === '*' && e.stat === 'attaque' ? e.value : 0), 0);
  const libres = r.items.filter((id) => !Object.values(r.equipped).includes(id))
    .sort((a, b) => PLACES.indexOf(def(a)!.slot) - PLACES.indexOf(def(b)!.slot) || def(b)!.rarity - def(a)!.rarity);
  const texteRare = (id: string): string => `${nomEmplacement(def(id)!.slot)}, ${nomRarete(def(id)!.rarity).toLowerCase()}`;

  return [
    h('div', 'fiche-tete', image('h.roi', c.identite.roi, 'fiche-img'),
      h('div', 'plein', h('p', 'niveau', TA.roi(c.identite.roi)), h('p', '', TA.niveau(r.level)),
        r.woundedSec > 0 ? h('p', 'rouge', `${TA.roiBlesse} `, minuteur(sim.state.gameTime + r.woundedSec)) : h('p', 'vert', r.missionId >= 0 ? TA.roiEnMission : TA.roiValide))),
    h('div', 'bloc', h('div', 'ligne', h('span', '', TA.prochainNiveau), h('b', '', T.rapport(complet(r.xp), complet(r.xpNext)))), jauge(r.xp, r.xpNext),
      attaque > 0 ? h('p', 'bon', TA.bonusTroupes(pourcent(attaque))) : null),
    h('div', 'bloc', h('div', 'champ-ligne', h('span', '', TA.accompagne), choix), h('p', 'doux', texteHeros().desc)),
    h('h3', '', TA.equipement),
    h('div', 'emplacements', ...PLACES.map((s) => {
      const id = r.equipped[s];
      const b = bouton(`emplacement${id ? '' : ' vide'}`, () => { if (id) equiper(null, s); }, id ? image(`h.${id}`, texteObjet(id).nom, 'carte-img petit') : null,
        h('small', 'doux', nomEmplacement(s)), h('span', '', id ? texteObjet(id).nom : TA.vide), id ? h('small', '', texteObjet(id).desc) : null);
      b.disabled = !id;
      if (id) b.setAttribute('aria-label', `${TA.retirer} : ${texteObjet(id).nom}`);
      return b;
    })),
    h('h3', '', TA.inventaire),
    ...(libres.length ? libres.map((id) => h('div', `bloc objet rare${def(id)!.rarity}`, image(`h.${id}`, texteObjet(id).nom, 'carte-img petit'),
      h('div', 'plein', h('strong', '', texteObjet(id).nom), h('small', 'doux', texteRare(id)), h('small', '', texteObjet(id).desc)), bouton('btn btn-petit', () => equiper(id, def(id)!.slot), TA.porter)))
      : [h('p', 'doux', r.items.length ? TA.vide : TA.aucunObjet)]),
    ligneValeur(TA.inventaire, T.rapport(String(r.items.length), String(sim.data.heroItems.length))),
  ];
}
