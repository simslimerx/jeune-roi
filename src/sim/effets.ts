/**
 * Système d'effets : la somme des Effect actifs (rangs, recherches, légendes,
 * Ères terminées, objets du héros, recettes de royaume).
 *
 * Deux temps, car une recette de royaume vaut selon l'efficacité de son
 * entrepôt, qui dépend des débits, qui dépendent des effets : `preparerEffets`
 * calcule ce dont les débits ont besoin, sans ces recettes ; debits.ts les y ajoute
 * lui-même ; `recalculerEffets` fait ensuite la liste complète pour tout le reste.
 *
 * Choix : les valeurs d'un même genre s'additionnent (contrat). Un bâtiment
 * reçoit une seule fois chaque effet dont la cible est '*', son id ou une de ses
 * familles. Une réduction ne descend jamais sous 10 % du prix ou de la
 * consommation d'origine : rien ne devient gratuit.
 *
 * L'ordre des effets est celui des données, jamais celui des achats : une
 * partie rechargée retrouve exactement les mêmes nombres.
 */
import { SiteKind, SiteState } from '../contracts';
import type { BuildingDef, Effect } from '../contracts';
import type { Jeu } from './etat';

export const PLANCHER = 0.1;

function rassembler(jeu: Jeu): Effect[] {
  const { data, etat, monde } = jeu;
  const l: Effect[] = [];
  for (const r of data.ranks) if (r.rank <= etat.rank) l.push(...r.effects);
  for (const r of data.research) if (jeu.recherches.has(r.id)) l.push(...r.effects);
  if (jeu.lieuxAcquis[SiteKind.Legende] > 0) {
    const acquises = monde.sites
      .filter((s) => s.kind === SiteKind.Legende && etat.siteState[s.id] >= SiteState.Acquis)
      .sort((a, b) => a.legendId - b.legendId);
    for (const s of acquises) l.push(...(data.legendEffects[s.legendId] ?? []));
  }
  // Récompenses des Ères terminées, et objets du héros (leurs 'unitStat' ne valent que pour l'armée qu'il mène).
  for (const n of [...jeu.armee.eres.finies].sort((a, b) => a - b)) l.push(...data.eras[Math.min(n, data.eras.length) - 1].reward.effects);
  for (const o of data.heroItems) if (jeu.armee.heros.equipes[o.slot] === o.id) l.push(...o.effects.filter((e) => e.kind !== 'unitStat'));
  return l;
}

/** Cible d'un effet, telle que `effectSum` la compare. */
function cible(e: Effect): string {
  switch (e.kind) {
    case 'prodMult':
    case 'costMult':
    case 'upkeepMult':
      return e.target;
    case 'goldMult':
      return e.source;
    case 'unitStat':
      return `${e.unit}.${e.stat}`;
    case 'unlock':
      return e.what;
    default:
      return '';
  }
}

/**
 * Somme des effets actifs d'un genre. `target` compare la cible EXACTE (tag,
 * id, source d'or, 'lancier.pv'...) : '*' n'est pas ajouté d'office. Sans
 * `target`, tout est additionné. Un déblocage compte pour 1.
 */
export function sommeEffets(jeu: Jeu, kind: Effect['kind'], target?: string): number {
  const cle = target === undefined ? kind : `${kind}|${target}`;
  let v = jeu.memoEffets.get(cle);
  if (v === undefined) {
    v = 0;
    for (const e of jeu.effets) {
      if (e.kind === kind && (target === undefined || cible(e) === target)) v += e.kind === 'unlock' ? 1 : e.value;
    }
    jeu.memoEffets.set(cle, v);
  }
  return v;
}

export function sommePourType(effets: Effect[], kind: 'prodMult' | 'upkeepMult', def: BuildingDef): number {
  let v = 0;
  for (const e of effets) {
    if (e.kind === kind && (e.target === '*' || e.target === def.id || def.tags.includes(e.target))) v += e.value;
  }
  return v;
}

const reduit = (v: number): number => Math.max(PLANCHER, 1 + v);

export function multCout(jeu: Jeu, target: Extract<Effect, { kind: 'costMult' }>['target']): number {
  return reduit(sommeEffets(jeu, 'costMult', target));
}

function additionner(l: Effect[], kind: Effect['kind']): number {
  let v = 0;
  for (const e of l) if (e.kind === kind && e.kind !== 'unlock') v += e.value;
  return v;
}

/** Multiplicateurs de base des débits, sans les recettes de royaume. */
export function preparerEffets(jeu: Jeu): void {
  jeu.effets = rassembler(jeu);
  const m = jeu.mult;
  for (const d of jeu.data.buildings) {
    m.prod[d.type] = 1 + sommePourType(jeu.effets, 'prodMult', d);
    m.conso[d.type] = 1 + sommePourType(jeu.effets, 'upkeepMult', d);
  }
  m.voisinageBase = 1 + additionner(jeu.effets, 'adjacencyMult');
  m.entretienBase = 1 + additionner(jeu.effets, 'armyUpkeep');
  m.capaciteBase = 1 + additionner(jeu.effets, 'shipCapacity');
  m.rayonEntrepot = Math.floor(jeu.bal.warehouseRadius + additionner(jeu.effets, 'warehouseRadius'));
}

/** Refait la liste complète des effets et tous les autres multiplicateurs. */
export function recalculerEffets(jeu: Jeu): void {
  jeu.effets = rassembler(jeu);
  for (const c of jeu.royaux) for (const e of c.effets) if (e.kind !== 'unlock') jeu.effets.push({ ...e, value: e.value * c.e });
  jeu.memoEffets.clear();
  jeu.deblocages.clear();
  for (const e of jeu.effets) if (e.kind === 'unlock') jeu.deblocages.add(e.what);

  const m = jeu.mult;
  m.coutRoutes = multCout(jeu, 'routes');
  m.croissance = Math.max(PLANCHER, 1 + sommeEffets(jeu, 'villageGrowth'));
  m.coutCases = multCout(jeu, 'cases');
  m.coutBatiments = multCout(jeu, 'batiments');
  m.coutAmeliorations = multCout(jeu, 'ameliorations');
  m.coutRecherches = multCout(jeu, 'recherches');
  m.rayonAutorite = Math.floor(sommeEffets(jeu, 'authorityRadius') + 1e-9);
  m.puissanceAutorite = Math.max(0, 1 + sommeEffets(jeu, 'authorityPower'));
  m.brouillard = Math.floor(jeu.bal.fogRadius + sommeEffets(jeu, 'fogRadius') + 1e-9);
}
