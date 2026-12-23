/** Le royaume : rang et conditions du suivant, taille, or par minute, bilan. */
import type { Rank } from '../../contracts';
import { texteRang } from '../../data';
import { ecrire, h, icone, jauge, pleins } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { abrege, complet, debit, duree } from '../format';
import { T } from '../textes.fr';
import { ligneValeur } from './commun';
import { blocEres } from './eres';

const barre = (ico: string, nom: string, v: number, cible: number): HTMLElement =>
  h('div', `condition${v >= cible ? ' remplie' : ''}`, icone(ico, nom), h('div', '', h('div', 'ligne', h('span', '', nom), h('b', '', T.rapport(complet(Math.floor(v)), complet(cible)))), jauge(v, cible)));

export function panneauRoyaume(c: Contexte): Panneau {
  const { sim } = c;
  const corps = h('div', 'liste');
  const temps = h('b');
  const gagne = h('b');
  const majTemps = (): void => { ecrire(temps, duree(sim.state.gameTime)); ecrire(gagne, abrege(sim.summary().goldEarned)); };

  const rendre = (): void => {
    const rang = sim.state.rank;
    const t = texteRang(rang);
    const p = sim.nextRank();
    const k = sim.kingdomSize();
    const or = sim.goldRate();
    const b = sim.summary();
    const conditions = p ? [
      ['autorite', T.cAutorite, p.authority, p.def.needAuthority], ['population', T.cPopulation, p.population, p.def.needPopulation],
      ['zone', T.cCases, p.tiles, p.def.needTiles], ['route', T.cVillages, p.villages, p.def.needVillages],
      ['autorite', T.cCapitales, p.capitals, Math.ceil(p.def.needCapitalShare * sim.state.capitalsTotal)],
    ] as [string, string, number, number][] : [];
    corps.replaceChildren(
      h('div', 'fiche-tete', icone(`rang.${rang}`, t.nom, 'fiche-img'), h('div', '', h('p', 'niveau', t.nom), h('p', '', T.roiDe(c.identite.roi, c.identite.royaume)), h('p', 'doux', t.desc))),
      h('div', 'bloc', h('h3', '', p ? T.prochainRang(texteRang(p.def.rank as Rank).nom) : sim.state.crowned ? T.rangCouronne : T.rangMax), ...conditions.filter((x) => x[3] > 0).map((x) => barre(...x))),
      ...pleins(blocEres(c, rendre)),
      h('div', 'bloc', h('h3', '', T.taille), barre('zone', T.cCases, k.tiles.used, k.tiles.max),
        ligneValeur(T.cPopulation, complet(k.population)),
        k.varietyBonus > 0 ? h('p', 'doux', T.variete(k.buildingTypes, complet(k.varietyBonus))) : null,
        ligneValeur(T.soldats, T.rapport(complet(k.soldiers.used), complet(k.soldiers.max))),
        ligneValeur(T.campsMilitaires, T.rapport(complet(k.camps.used), complet(k.camps.max))),
        h('p', 'doux', T.tailleAide)),
      h('div', 'bloc', h('div', 'carte-tete', h('h3', '', T.orMinute), h('b', 'vert', debit(or.total))),
        ...(Object.keys(T.sourcesOr) as (keyof typeof T.sourcesOr)[]).filter((s) => or[s] > 0.005).sort((a, z) => or[z] - or[a]).map((s) => ligneValeur(T.sourcesOr[s], debit(or[s])))),
      h('div', 'bloc', h('h3', '', T.bilan), ligneValeur(T.tempsJeu, temps), ligneValeur(T.batiments, complet(b.buildings)), ligneValeur(T.orGagne, gagne),
        ligneValeur(T.capitalesSoumises, T.rapport(complet(sim.state.capitalsSubdued), complet(sim.state.capitalsTotal)))));
    majTemps();
  };
  rendre();
  return { cle: 'royaume', titre: c.identite.royaume, icone: 'autorite', corps, taille: 'haut', rafraichir: rendre, tic: majTemps };
}
