/**
 * Système d'effets : la somme des Effect actifs (rangs, recherches, légendes ;
 * les recettes de royaume, Ères et reliques s'ajouteront dans `rassembler`).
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

const PLANCHER = 0.1;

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

function sommePourType(jeu: Jeu, kind: 'prodMult' | 'upkeepMult', def: BuildingDef): number {
  let v = 0;
  for (const e of jeu.effets) {
    if (e.kind === kind && (e.target === '*' || e.target === def.id || def.tags.includes(e.target))) v += e.value;
  }
  return v;
}

const reduit = (v: number): number => Math.max(PLANCHER, 1 + v);

export function multCout(jeu: Jeu, target: Extract<Effect, { kind: 'costMult' }>['target']): number {
  return reduit(sommeEffets(jeu, 'costMult', target));
}

/** Refait la liste des effets et tous les multiplicateurs qui en dépendent. */
export function recalculerEffets(jeu: Jeu): void {
  jeu.effets = rassembler(jeu);
  jeu.memoEffets.clear();
  jeu.deblocages.clear();
  for (const e of jeu.effets) if (e.kind === 'unlock') jeu.deblocages.add(e.what);

  const m = jeu.mult;
  for (const d of jeu.data.buildings) {
    m.prod[d.type] = reduit(sommePourType(jeu, 'prodMult', d));
    m.conso[d.type] = reduit(sommePourType(jeu, 'upkeepMult', d));
  }
  m.coutCases = multCout(jeu, 'cases');
  m.coutBatiments = multCout(jeu, 'batiments');
  m.coutAmeliorations = multCout(jeu, 'ameliorations');
  m.coutRecherches = multCout(jeu, 'recherches');
  m.voisinage = Math.max(0, 1 + sommeEffets(jeu, 'adjacencyMult'));
  m.rayonAutorite = sommeEffets(jeu, 'authorityRadius');
  m.puissanceAutorite = Math.max(0, 1 + sommeEffets(jeu, 'authorityPower'));
  m.brouillard = jeu.bal.fogRadius + sommeEffets(jeu, 'fogRadius');
}
