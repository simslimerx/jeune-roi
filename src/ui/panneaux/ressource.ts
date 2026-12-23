/** Détail d'une ressource : produit, utilisé, libre, qui en manque et qui la fabrique. */
import { RES_KEYS } from '../../contracts';
import type { BuildingDef, Res } from '../../contracts';
import { nomRessource, texteBatiment, texteRang, texteRessource } from '../../data';
import { bouton, cleBatiment, h, image, pleins } from '../dom';
import type { Contexte } from '../contexte';
import { OutilConstruction } from '../carte/construction';
import type { Panneau } from '../feuille';
import { debit, pourcent, signe } from '../format';
import { T } from '../textes.fr';
import { ligneValeur } from './commun';

export function panneauRessource(c: Contexte, res: Res): Panneau {
  const { sim } = c;
  const t = texteRessource(res);
  const corps = h('div', 'fiche');
  const touche = (d: BuildingDef, sens: 'produces' | 'consumes'): boolean =>
    [d, ...d.modes].some((m) => m[sens].some((f) => f.res === res)) || (sens === 'consumes' && !!d.levelDefs?.some((l) => l.consumes.some((f) => f.res === res)));

  const vignette = (d: BuildingDef): HTMLElement => {
    const ouvert = sim.isBuildingUnlocked(d.type);
    const nom = texteBatiment(d.id).nom;
    const note = ouvert ? '' : sim.state.rank < d.unlockRank ? T.rangRequis(texteRang(d.unlockRank).nom) : T.rechercheRequise;
    const b = bouton('vignette', () => {
      c.feuilles.fermer();
      c.prendreOutil(new OutilConstruction(c, d.type));
    }, image(cleBatiment(d.id), nom, 'vignette-img'), h('span', '', nom), note ? h('small', '', note) : null);
    b.disabled = !ouvert;
    return b;
  };

  const rendre = (): void => {
    const f = sim.flows()[res]!;
    const p = sim.shortages().find((x) => x.res === res);
    const faits = sim.data.buildings.filter((d) => touche(d, 'produces'));
    const uses = sim.data.buildings.filter((d) => touche(d, 'consumes'));
    corps.replaceChildren(...pleins(
      h('p', 'doux', t.desc),
      h('div', 'trois',
        h('div', '', h('span', '', T.detailProduit), h('b', '', debit(f.produced))),
        h('div', '', h('span', '', T.detailUtilise), h('b', '', debit(f.used))),
        h('div', f.free < -0.001 ? 'rouge' : 'vert', h('span', '', T.detailLibre), h('b', '', signe(f.free)))),
      p ? h('div', 'bloc alerte', h('p', '', T.penurie(nomRessource(res).toLowerCase(), pourcent(p.ratio))),
        ligneValeur(T.ralentis, p.consumers.map((x) => texteBatiment(sim.data.buildings[x]!.id).nom).join(', '))) : h('p', 'doux', T.libreUtile),
      h('h3', '', T.fabriquePar), h('div', 'vignettes', ...faits.map(vignette)),
      uses.length ? h('h3', '', T.utilisePar) : null, uses.length ? h('div', 'vignettes', ...uses.map(vignette)) : null,
    ));
  };
  rendre();
  return { cle: `res${res}`, titre: t.nom, icone: RES_KEYS[res], corps, rafraichir: rendre };
}
