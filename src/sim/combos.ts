/**
 * Combinaisons d'entrepôt : reconnaissance des recettes et portée.
 *
 * Interprétations retenues :
 *  - le contrat ne dit pas ce qu'apporte un niveau d'entrepôt (il réserve n fois
 *    plus) : chaque niveau au-delà du premier renforce l'effet de 25 % ;
 *  - non-cumul : pour un bâtiment (ou un village, une case) touché par plusieurs
 *    entrepôts de même recette, seul le plus haut niveau compte. Tous les mélanges
 *    sans recette comptent comme UNE même recette « générique » ;
 *  - un effet de rayon 'goldMult marches' ou 'tout' vaut pour les commerces du rayon.
 */
import { MAP_SIZE, RES_COUNT } from '../contracts';
import type { Effect, RecipeDef } from '../contracts';
import { sommePourType } from './effets';
import type { Combo, Jeu } from './etat';

const BONUS_NIVEAU = 0.25;
/** Les codes tiennent en 21 bits (33^4). */
const BASE = 33;

/** Code des ressources d'un entrepôt, indépendant de l'ordre ; 0 s'il y en a moins de deux. */
export function codeRessources(res: ArrayLike<number>): number {
  const l = Array.from(res).filter((r) => r < RES_COUNT).sort((a, b) => a - b);
  if (l.length < 2) return 0;
  return l.reduce((c, r) => c * BASE + r + 1, 0);
}

export function ressourcesDe(jeu: Jeu, id: number): number[] {
  return Array.from(jeu.etat.buildings.slots.subarray(id * 4, id * 4 + 4)).filter((r) => r < RES_COUNT);
}

export function decoder(code: number): number[] {
  const l: number[] = [];
  for (; code > 0; code = Math.floor(code / BASE)) l.unshift((code % BASE) - 1);
  return l;
}

const recettesParCode = new WeakMap<RecipeDef[], Map<number, RecipeDef>>();
export function recetteDe(jeu: Jeu, code: number): RecipeDef | null {
  let m = recettesParCode.get(jeu.data.recipes);
  if (!m) recettesParCode.set(jeu.data.recipes, (m = new Map(jeu.data.recipes.map((r) => [codeRessources(r.resources), r]))));
  return m.get(code) ?? null;
}

function renforcer(effets: Effect[], k: number): Effect[] {
  return effets.map((e) => (e.kind === 'unlock' ? e : { ...e, value: e.value * k }));
}

export function comboDe(jeu: Jeu, code: number, niveau: number): Combo {
  const cle = code * 8 + niveau;
  let c = jeu.combos.get(cle);
  if (c) return c;
  const recette = recetteDe(jeu, code);
  const effets = renforcer(recette ? recette.effects : [jeu.bal.warehouseGenericEffect], 1 + BONUS_NIVEAU * (niveau - 1));
  const royaume = recette?.scope === 'royaume';
  const n = jeu.data.buildings.length;
  const somme = (kind: Effect['kind'], ok: (e: Effect) => boolean = () => true): number =>
    effets.reduce((v, e) => (e.kind === kind && e.kind !== 'unlock' && ok(e) ? v + e.value : v), 0);
  const or = (...sources: string[]): number => somme('goldMult', (e) => e.kind === 'goldMult' && sources.includes(e.source));
  c = {
    cle, code, niveau, recette, royaume, effets,
    ressources: decoder(code),
    prod: new Float64Array(n),
    conso: new Float64Array(n),
    orVillages: royaume ? 0 : or('villages', 'tout'),
    croissance: royaume ? 0 : somme('villageGrowth'),
    impots: royaume ? 0 : or('impots', 'tout'),
    voisinage: somme('adjacencyMult'),
    capacite: somme('shipCapacity'),
    entretien: somme('armyUpkeep'),
    e: 1,
  };
  for (const d of jeu.data.buildings) {
    // L'or d'une recette de royaume passe par la liste générale des effets.
    c.prod[d.type] = sommePourType(effets, 'prodMult', d) + (!royaume && d.category === 'commerce' ? or('marches', 'tout') : 0);
    c.conso[d.type] = sommePourType(effets, 'upkeepMult', d);
  }
  jeu.combos.set(cle, c);
  return c;
}

/** Vrai si a l'emporte sur b, deux combinaisons de même recette (ou deux génériques). */
export function lemporte(a: Combo, b: Combo): boolean {
  return a.niveau !== b.niveau ? a.niveau > b.niveau : a.code < b.code;
}

const AUCUN: Combo[] = [];

/** Combinaisons de rayon qui touchent une case (celle de l'entrepôt exclue), une par recette, triées. */
export function combosAutour(jeu: Jeu, tile: number): Combo[] {
  let l = AUCUN;
  const x = tile % MAP_SIZE;
  const y = (tile / MAP_SIZE) | 0;
  const r2 = jeu.mult.rayonEntrepot ** 2;
  for (const w of jeu.entrepots) {
    if (w.combo.royaume) continue;
    const d2 = ((w.tile % MAP_SIZE) - x) ** 2 + (((w.tile / MAP_SIZE) | 0) - y) ** 2;
    if (d2 === 0 || d2 > r2) continue;
    if (l === AUCUN) l = [];
    const k = l.findIndex((c) => c.recette === w.combo.recette);
    if (k < 0) l.push(w.combo);
    else if (lemporte(w.combo, l[k])) l[k] = w.combo;
  }
  return l.length > 1 ? l.sort((a, b) => a.cle - b.cle) : l;
}

export function memesCombos(a: Combo[], b: Combo[]): boolean {
  return a.length === b.length && a.every((c, k) => c === b[k]);
}
