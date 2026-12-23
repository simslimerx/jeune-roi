/** Arbre du savoir : 5 branches, une liste par branche rangée de l'accessible au lointain. */
import type { Branch, Rank, ResearchDef } from '../../contracts';
import { nomBranche, texteRang, texteRecherche } from '../../data';
import { bouton, h, icone } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { complet } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';
import { majCouts, marquerCout } from './commun';

const BRANCHES: Branch[] = ['agriculture', 'industrie', 'commerce', 'autorite', 'armee'];
let branche: Branch = 'agriculture';

export function panneauRecherches(c: Contexte): Panneau {
  const { sim } = c;
  const corps = h('div', 'savoir');
  /** Rangs dépliés ou repliés à la main. */
  const ouverts = new Map<string, boolean>();
  const ouverte = (r: ResearchDef): boolean => sim.state.rank >= r.rank && r.requires.every((x) => sim.hasResearch(x));

  const carte = (r: ResearchDef): HTMLElement => {
    const t = texteRecherche(r.id);
    const cout = sim.researchCost(r.id);
    const faite = sim.hasResearch(r.id);
    const possible = !faite && ouverte(r);
    const manquants = r.requires.filter((x) => !sim.hasResearch(x)).map((x) => texteRecherche(x).nom);
    let achat: HTMLElement | null = null;
    if (possible) {
      achat = marquerCout(bouton('btn btn-or btn-prix', () => {
        const x = sim.buyResearch(r.id);
        jouerSon(x.ok ? 'recherche' : 'erreur');
        c.toasts.montrer(x.ok ? { texte: T.rechercheFaite(t.nom), detail: t.desc, image: 'i.recherche' } : { texte: RAISONS[x.reason], erreur: true });
        if (x.ok) rendre();
      }, icone('or'), complet(cout)), cout);
      achat.setAttribute('aria-label', `${t.nom}, ${T.acheterPour(complet(cout))}`);
      achat.dataset.recherche = r.id;
    } else if (!faite) achat = h('span', 'prix doux', icone('or'), complet(cout));
    return h('div', `bloc recherche${faite ? ' faite' : possible ? '' : ' fermee'}`,
      h('div', 'recherche-texte', h('strong', '', t.nom), h('p', '', t.desc), manquants.length ? h('small', 'doux', T.prerequis(manquants.join(', '))) : null),
      faite ? icone('valider', '', 'ico') : achat);
  };

  const rendre = (): void => {
    const or = sim.state.cheat.infiniteGold ? Infinity : sim.state.gold;
    const toutes = sim.data.research;
    const onglets = h('div', 'branches', ...BRANCHES.map((k) => {
      const n = toutes.filter((r) => r.branch === k && !sim.hasResearch(r.id) && ouverte(r) && sim.researchCost(r.id) <= or).length;
      const b = bouton('branche', () => { branche = k; rendre(); corps.parentElement!.scrollTop = 0; }, icone(k, nomBranche(k)), h('span', '', nomBranche(k)), n ? h('b', 'compte', String(n)) : null);
      b.setAttribute('aria-pressed', String(k === branche));
      b.dataset.branche = k;
      return b;
    }));
    const l = toutes.filter((r) => r.branch === branche);
    const reste = l.filter((r) => !sim.hasResearch(r.id));
    const prets = reste.filter(ouverte).sort((a, b) => a.cost - b.cost);
    const faites = l.filter((r) => sim.hasResearch(r.id));
    const plusTard: HTMLElement[] = [];
    for (let k = 0; k <= 6; k++) {
      const x = reste.filter((r) => r.rank === k && !ouverte(r));
      if (!x.length) continue;
      const d = h('details', 'plus-tard', h('summary', '', icone(`rang.${k}`), T.plusTard(texteRang(k as Rank).nom), h('b', '', String(x.length))), ...x.sort((a, b) => a.col - b.col || a.row - b.row).map(carte));
      const cle = `${branche}${k}`;
      d.open = ouverts.get(cle) ?? k <= sim.state.rank;
      d.addEventListener('toggle', () => ouverts.set(cle, d.open));
      plusTard.push(d);
    }
    corps.replaceChildren(onglets,
      h('h3', '', T.disponibles), ...(prets.length ? prets.map(carte) : [h('p', 'doux', T.rienDisponible)]),
      ...plusTard,
      ...(faites.length ? [h('details', 'plus-tard', h('summary', '', icone('valider'), T.acquises(faites.length)), ...faites.map(carte))] : []));
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
  };
  rendre();
  return { cle: 'recherches', titre: T.recherches, icone: 'recherche', taille: 'haut', corps, rafraichir: rendre, tic: () => majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold) };
}
