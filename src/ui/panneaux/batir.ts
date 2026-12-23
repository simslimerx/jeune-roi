/** Menu de construction : bâtiments débloqués, par catégorie. */
import type { BuildingCategory } from '../../contracts';
import { Deposit } from '../../contracts';
import { nomCategorieBatiment, nomGisement, texteBatiment, texteTerrain } from '../../data';
import { bouton, cleBatiment, h, icone, image } from '../dom';
import type { Contexte } from '../contexte';
import { convient } from '../carte/cases';
import { OutilConstruction, listeTerrains } from '../carte/construction';
import { OutilTrace } from '../carte/trace';
import type { Panneau } from '../feuille';
import { bonus, complet } from '../format';
import { T } from '../textes.fr';
import { majCouts, prixOr, puceFlux, puceOr } from './commun';

const ORDRE: BuildingCategory[] = ['recolte', 'transformation', 'commerce', 'royal', 'militaire', 'entrepot', 'maritime'];
let categorie: BuildingCategory = 'recolte';

/** `tile` : ne montre que ce qui peut se bâtir sur cette case. */
export function panneauBatir(c: Contexte, tile = -1): Panneau {
  const { sim } = c;
  const corps = h('div', 'batir');

  const carte = (type: number): HTMLElement => {
    const d = sim.data.buildings[type]!;
    const t = texteBatiment(d.id);
    const l = sim.state.buildings;
    let n = 0;
    for (let i = 0; i < l.count; i++) if (l.type[i] === type) n++;
    const conditions = [
      T.surTerrains(listeTerrains(d)),
      d.deposit === Deposit.Aucun ? '' : d.depositOptional ? T.gisementDouble(nomGisement(d.deposit), bonus(d.depositBonus)) : T.exigeGisement(nomGisement(d.deposit).toLowerCase()),
      d.needsNavigable ? T.presNavigable : d.needsWater ? T.presEau : '',
    ].filter(Boolean).join(' · ');
    const b = bouton('carte-bat', () => {
      c.feuilles.fermer();
      c.prendreOutil(new OutilConstruction(c, type, tile));
    },
      image(cleBatiment(d.id), t.nom, 'carte-img'),
      h('span', 'carte-corps',
        h('span', 'carte-tete', h('strong', '', t.nom), prixOr(sim.buildCost(type))),
        h('span', 'puces',
          ...(d.levelDefs ? [] : d.produces.map((f) => h('span', 'puce-plus', puceFlux(f)))),
          d.goldPerMin ? h('span', 'puce-plus', puceOr(d.goldPerMin)) : null,
          ...(d.levelDefs?.[0]?.consumes ?? d.consumes).map((f) => h('span', 'puce-moins', puceFlux(f)))),
        h('small', '', [d.population ? T.populationPlus(String(d.population)) : '', d.authorityScore ? T.autoritePlus(String(d.authorityScore), d.authorityRadius) : '', d.guardRadius && !d.authorityScore ? T.protege(d.guardRadius) : '', n ? T.dejaBatis(n) : ''].filter(Boolean).join(' · ')),
        h('small', 'doux', conditions)));
    b.dataset.batiment = d.id;
    return b;
  };

  const tracer = (genre: 'route' | 'rempart'): HTMLElement => {
    const b = bouton('btn', () => { c.feuilles.fermer(); c.prendreOutil(new OutilTrace(c, genre)); }, icone(genre), genre === 'route' ? T.tracer.routes : T.tracer.remparts);
    b.dataset.trace = genre;
    return b;
  };

  const rendre = (): void => {
    const ouverts = sim.data.buildings.filter((d) =>
      sim.isBuildingUnlocked(d.type) && d.id !== 'chateau' && (tile < 0 || convient(c, d.type, tile)));
    const cats = ORDRE.filter((k) => ouverts.some((d) => d.category === k));
    if (!cats.includes(categorie)) categorie = cats[0] ?? 'recolte';
    const onglets = h('div', 'puces-choix', ...cats.map((k) => {
      const b = bouton('choix', () => { categorie = k; rendre(); corps.parentElement!.scrollTop = 0; }, nomCategorieBatiment(k));
      b.setAttribute('aria-pressed', String(k === categorie));
      b.dataset.categorie = k;
      return b;
    }));
    corps.replaceChildren(
      ...(tile >= 0 ? [h('p', 'doux', T.batirSur(texteTerrain(c.monde.terrain[tile]!).nom))] : []),
      ...(tile < 0 ? [tracer('route')] : []),
      ...(cats.length ? [onglets] : [h('p', '', T.rienABatir)]),
      ...(tile < 0 && categorie === 'militaire' && sim.maxWallLevel() > 0 ? [tracer('rempart')] : []),
      ...ouverts.filter((d) => d.category === categorie).sort((a, b) => a.unlockRank - b.unlockRank || a.cost - b.cost).map((d) => carte(d.type)));
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
  };
  rendre();
  return { cle: 'batir', titre: T.batir, icone: 'construire', taille: 'haut', corps, rafraichir: rendre, tic: () => majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold) };
}
/** Le tutoriel ouvre la bonne catégorie avant de montrer la carte à choisir. */
export function viserCategorie(k: BuildingCategory): void { categorie = k; }
