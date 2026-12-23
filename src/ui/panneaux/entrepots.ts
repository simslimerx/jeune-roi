/**
 * Entrepôts : mélange d'un entrepôt, liste, et livre des recettes.
 * Une recette n'est nommée que si le joueur la connaît (donnée d'avance ou
 * découverte) : la simulation, elle, en rend l'id dès que le mélange est posé.
 */
import { RES_KEYS } from '../../contracts';
import type { RecipeDef, Res } from '../../contracts';
import { nomRessource, texteRecette } from '../../data';
import { bouton, h, icone } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { debit } from '../format';
import { visible } from '../ressources';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';

const contenu = (c: Contexte, id: number): Res[] => [...c.sim.state.buildings.slots.subarray(id * 4, id * 4 + 4)].filter((r) => r !== 255);
const connues = (c: Contexte): Set<string> => new Set([...c.sim.data.recipes.filter((r) => r.known).map((r) => r.id), ...c.sim.discoveredRecipes()]);
const puceRes = (r: Res): HTMLElement => h('span', 'puce', icone(RES_KEYS[r]!, nomRessource(r)), nomRessource(r));

/** Ce que donne l'entrepôt, sans jamais trahir une recette inconnue. */
function resultat(c: Contexte, id: number, savoir: Set<string>): { nom: string; desc: string; bon: boolean } {
  if (!contenu(c, id).length) return { nom: T.entrepotVide, desc: T.aideEntrepot, bon: false };
  const a = c.sim.activeRecipes().find((x) => x.buildingId === id);
  if (!a?.recipeId) return { nom: T.sansRecette, desc: '', bon: false };
  if (!savoir.has(a.recipeId)) return { nom: T.recettePressentie, desc: T.recettePressentieAide, bon: true };
  return { ...texteRecette(a.recipeId), bon: true };
}

/** Choix en cours, gardés quand la fiche se redessine. */
let brouillon: { id: number; choix: Res[] } | null = null;

/** Bloc de la fiche d'un entrepôt. */
export function blocEntrepot(c: Contexte, id: number, redessiner: () => void): HTMLElement {
  const { sim } = c;
  const pose = contenu(c, id);
  const choix = brouillon?.id === id ? brouillon.choix : pose;
  const max = sim.warehouseSlots();
  const flux = sim.flows();
  const actif = sim.activeRecipes().find((a) => a.buildingId === id);
  const savoir = connues(c);
  const res = resultat(c, id, savoir);
  const change = choix.length !== pose.length || choix.some((r) => !pose.includes(r));
  const choisir = (l: Res[]): void => { brouillon = { id, choix: l }; redessiner(); };

  const valider = bouton('btn btn-or', () => {
    const r = sim.setWarehouse(id, choix);
    jouerSon(r.ok ? 'amelioration' : 'erreur');
    if (!r.ok) return void c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
    brouillon = null;
    // Une découverte a sa propre fête (événement recipeDiscovered).
    if (!r.discovered) c.toasts.montrer({ texte: resultat(c, id, connues(c)).nom, image: 'i.entrepot' });
    redessiner();
  }, T.valider);
  valider.disabled = !change || choix.length === 1;
  valider.dataset.action = 'melanger';

  const cases = Array.from({ length: max }, (_, k) => {
    const r = choix[k];
    if (r === undefined) return h('span', 'case-res vide', '+');
    const b = bouton('case-res', () => choisir(choix.filter((x) => x !== r)), icone(RES_KEYS[r]!, nomRessource(r)), h('small', '', nomRessource(r)));
    b.setAttribute('aria-label', `${T.retirer} : ${nomRessource(r)}`);
    return b;
  });
  const possibles = sim.data.resources.filter((d) => visible(d, sim.state.rank, flux[d.res]));
  return h('div', 'bloc',
    h('h3', '', T.melange), h('div', 'cases-res', ...cases),
    change ? null : h('p', res.bon ? 'bon' : 'doux', res.nom), !change && res.desc ? h('p', 'doux', res.desc) : null,
    !change && actif && !actif.effective ? h('p', 'rouge', T.recetteEnDouble) : null,
    h('div', 'rangee-boutons', valider),
    h('small', 'doux', T.reserveEntrepot(debit(sim.data.balance.warehouseFlowPerSlot * sim.state.buildings.level[id]!))),
    h('div', 'grille-res', ...possibles.map((d) => {
      const pris = choix.includes(d.res);
      const rare = flux[d.res]!.free <= 0 && !pose.includes(d.res);
      const b = bouton('res-choix', () => choisir(pris ? choix.filter((r) => r !== d.res) : [...choix, d.res].slice(-max)), icone(d.key, nomRessource(d.res)), h('small', '', nomRessource(d.res)));
      b.setAttribute('aria-pressed', String(pris));
      b.classList.toggle('rare', rare);
      b.dataset.melange = d.key;
      return b;
    })),
    h('details', 'plus-tard', h('summary', '', icone('livre'), T.recettesConnues),
      ...sim.data.recipes.filter((r) => savoir.has(r.id) && r.resources.every((x) => visible(sim.data.resources[x]!, sim.state.rank, flux[x]))).map((r) => {
        const b = bouton('btn-recette', () => choisir([...r.resources]), h('strong', '', texteRecette(r.id).nom), h('span', 'puces', ...r.resources.map(puceRes)));
        b.disabled = r.resources.length > max;
        return b;
      })));
}

export function panneauEntrepots(c: Contexte, voir: (id: number) => void): Panneau {
  const { sim } = c;
  const corps = h('div', 'liste');
  const fiche = (r: RecipeDef, su: boolean, faite: boolean): HTMLElement => {
    const t = texteRecette(r.id);
    return h('div', `bloc${su ? '' : ' fermee'}`,
      h('div', 'carte-tete', h('strong', '', su ? t.nom : T.recetteSecrete), faite ? icone('valider') : null),
      su ? h('span', 'puces', ...r.resources.map(puceRes)) : h('span', 'puces', puceRes(r.resources[0]!), h('span', 'doux', T.autresIngredients(r.resources.length - 1))),
      h('p', su ? '' : 'recit', su ? t.desc : t.indice));
  };
  const rendre = (): void => {
    const b = sim.state.buildings;
    const ids = [...Array(b.count).keys()].filter((i) => b.type[i] !== 255 && sim.data.buildings[b.type[i]!]!.category === 'entrepot');
    const savoir = connues(c);
    const faites = new Set(sim.discoveredRecipes());
    const l = sim.data.recipes.filter((r) => r.rank <= sim.state.rank || faites.has(r.id))
      .sort((a, z) => Number(savoir.has(z.id)) - Number(savoir.has(a.id)) || a.rank - z.rank);
    corps.replaceChildren(
      h('p', 'doux', ids.length ? T.introEntrepots : T.aucunEntrepot),
      ...ids.map((id, n) => {
        const r = resultat(c, id, savoir);
        return bouton('carte-bat', () => voir(id), icone('entrepot', T.fonctions.entrepots, 'carte-img petit'), h('span', 'carte-corps', h('strong', '', T.entrepotNumero(n + 1)),
          h('span', r.bon ? 'bon' : 'doux', r.nom), h('span', 'puces', ...contenu(c, id).map(puceRes))));
      }),
      h('h3', '', T.livre(faites.size, sim.data.recipes.length)),
      ...l.map((r) => fiche(r, savoir.has(r.id), faites.has(r.id))));
  };
  rendre();
  return { cle: 'entrepots', titre: T.fonctions.entrepots, icone: 'entrepot', taille: 'haut', corps, rafraichir: rendre };
}
