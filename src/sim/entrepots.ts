/**
 * Entrepôts et recettes : assignation, portée, découverte. Voir combos.ts pour
 * les règles de non-cumul et de niveau, debits.ts pour l'efficacité.
 *
 * Interprétations retenues :
 *  - une recette se découvre quand son entrepôt REÇOIT vraiment quelque chose de
 *    chaque ressource : essayer des mélanges sans rien produire ne révèle rien ;
 *  - `discoveredRecipes()` liste les recettes réalisées au moins une fois ; celles
 *    connues d'avance (RecipeDef.known) n'y sont qu'après avoir servi ;
 *  - `setWarehouse(id, [])` vide l'entrepôt ; plus de ressources que de cases
 *    débloquées : 'verrouille' ; doublon, une seule ressource : 'invalide' ;
 *  - `effective` est faux si tout ce que l'entrepôt touche l'est déjà par un
 *    meilleur de même recette (ou, en royaume, si un autre est retenu).
 */
import { MAP_SIZE, RES_COUNT } from '../contracts';
import type { ActiveRecipe, FailReason, GameSim, Res, Result } from '../contracts';
import { autour, defDe, existe, fixerMult } from './batiments';
import { codeRessources, comboDe, combosAutour, lemporte, memesCombos, ressourcesDe } from './combos';
import { desinscrire, inscrire, touchesDe } from './debits';
import { sommeEffets } from './effets';
import type { Combo, EntrepotActif, Jeu } from './etat';
import { annoncer } from './evenements';
import { majTouchesVillage } from './villages';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

export function casesEntrepot(jeu: Jeu): number {
  return Math.min(4, Math.floor(2 + sommeEffets(jeu, 'warehouseSlots') + 1e-9));
}

export function assigner(jeu: Jeu, id: number, ressources: Res[]): Result {
  if (!existe(jeu, id) || defDe(jeu, id).category !== 'entrepot') return non('invalide');
  const l = [...ressources].sort((a, b) => a - b);
  if (l.length === 1 || l.length > 4 || l.some((r, k) => !Number.isInteger(r) || r < 0 || r >= RES_COUNT || r === l[k - 1])) return non('invalide');
  if (l.length > casesEntrepot(jeu)) return non('verrouille');
  desinscrire(jeu, id);
  const { slots, tile } = jeu.etat.buildings;
  slots.fill(255, id * 4, id * 4 + 4);
  slots.set(ressources, id * 4);
  inscrire(jeu, id);
  jeu.centresSales.add(tile[id]);
  jeu.sale.entrepots = true;
  jeu.batimentsModifies.add(id);
  return { ok: true };
}

/** Liste des entrepôts en service, dans l'ordre des emplacements. */
export function listerEntrepots(jeu: Jeu): EntrepotActif[] {
  const b = jeu.etat.buildings;
  const l: EntrepotActif[] = [];
  for (const id of [...jeu.idsEntrepots].sort((x, y) => x - y)) {
    const code = codeRessources(ressourcesDe(jeu, id));
    if (code > 0) l.push({ id, tile: b.tile[id], combo: comboDe(jeu, code, b.level[id]) });
  }
  return l;
}

/** Recettes de royaume retenues : une par recette, la plus haute. */
export function listerRoyaux(l: EntrepotActif[]): Combo[] {
  const m = new Map<unknown, Combo>();
  for (const { combo } of l) {
    if (!combo.royaume) continue;
    const a = m.get(combo.recette);
    if (!a || lemporte(combo, a)) m.set(combo.recette, combo);
  }
  return [...m.values()].sort((a, b) => a.cle - b.cle);
}

/** Répercute les entrepôts modifiés sur les bâtiments et les villages à portée. */
export function majEntrepots(jeu: Jeu): void {
  jeu.sale.entrepots = false;
  jeu.entrepots = listerEntrepots(jeu);
  jeu.royaux = listerRoyaux(jeu.entrepots);
  jeu.combosActifs = [...new Set(jeu.entrepots.map((w) => w.combo))].sort((a, b) => a.cle - b.cle);
  const vus = new Set<number>();
  for (const c of jeu.centresSales) autour(jeu, c, jeu.mult.rayonEntrepot, (id) => vus.add(id));
  for (const id of vus) {
    const l = combosAutour(jeu, jeu.etat.buildings.tile[id]);
    if (memesCombos(l, touchesDe(jeu, id))) continue;
    desinscrire(jeu, id);
    if (l.length > 0) jeu.touches.set(id, l);
    else jeu.touches.delete(id);
    fixerMult(jeu, id);
    inscrire(jeu, id);
    jeu.batimentsModifies.add(id);
  }
  if (jeu.centresSales.size > 0) for (const s of jeu.villages) majTouchesVillage(jeu, s);
  jeu.centresSales.clear();
  jeu.sale.debits = jeu.sale.impots = true;
}

/** Inscrit au livre les recettes qui tournent pour la première fois. */
export function decouvrir(jeu: Jeu): void {
  for (const c of jeu.combosActifs) {
    if (!c.recette || c.e <= 0 || jeu.recettesFaites.has(c.recette.id)) continue;
    jeu.recettesFaites.add(c.recette.id);
    annoncer(jeu, 'recipeDiscovered', { recipeId: c.recette.id });
  }
}

function recettesActives(jeu: Jeu): ActiveRecipe[] {
  const R = jeu.mult.rayonEntrepot;
  const pris = new Set<Combo>();
  return jeu.entrepots.map((w) => {
    const c = w.combo;
    let effective: boolean;
    if (c.royaume) {
      // À recette et niveau égaux, le premier emplacement est retenu.
      effective = jeu.royaux.includes(c) && !pris.has(c);
      pris.add(c);
    } else {
      const rivaux = jeu.entrepots.filter((v) => v !== w && !v.combo.royaume && v.combo.recette === c.recette
        && (v.combo === c ? v.id < w.id : lemporte(v.combo, c)));
      const couvert = (tile: number): boolean => rivaux.some((v) => {
        const d2 = distance2(v.tile, tile);
        return d2 > 0 && d2 <= R * R;
      });
      let touche = 0;
      let utile = 0;
      autour(jeu, w.tile, R, (id) => {
        const type = jeu.etat.buildings.type[id];
        if (c.prod[type] === 0 && c.conso[type] === 0) return;
        touche++;
        if (!couvert(jeu.etat.buildings.tile[id])) utile++;
      });
      if (c.orVillages !== 0 || c.croissance !== 0) for (const s of jeu.villages) {
        const v = jeu.monde.sites[s];
        const tile = v.y * MAP_SIZE + v.x;
        if (distance2(tile, w.tile) > R * R) continue;
        touche++;
        if (!couvert(tile)) utile++;
      }
      effective = touche > 0 ? utile > 0 : !couvert(w.tile);
    }
    return { buildingId: w.id, recipeId: c.recette?.id ?? null, effective };
  });
}

function distance2(a: number, b: number): number {
  return ((a % MAP_SIZE) - (b % MAP_SIZE)) ** 2 + (((a / MAP_SIZE) | 0) - ((b / MAP_SIZE) | 0)) ** 2;
}

export function methodesEntrepots(jeu: Jeu, finirSiOk: <T extends { ok: boolean }>(a: () => T) => T): Pick<
  GameSim, 'setWarehouse' | 'activeRecipes' | 'discoveredRecipes' | 'warehouseSlots'
> {
  return {
    setWarehouse(id, resources) {
      const avant = new Set(jeu.recettesFaites);
      const r = finirSiOk(() => assigner(jeu, id, resources));
      if (!r.ok) return r;
      const recette = jeu.entrepots.find((w) => w.id === id)?.combo.recette?.id ?? null;
      return { ok: true, recipeId: recette, discovered: recette !== null && !avant.has(recette) && jeu.recettesFaites.has(recette) };
    },
    activeRecipes: () => recettesActives(jeu),
    discoveredRecipes: () => jeu.data.recipes.filter((r) => jeu.recettesFaites.has(r.id)).map((r) => r.id),
    warehouseSlots: () => casesEntrepot(jeu),
  };
}
