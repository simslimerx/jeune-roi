/**
 * Recherches, rangs, objectifs.
 *
 * Interprétations retenues :
 *  - recherche déjà acquise : motif 'niveau-max' ;
 *  - `nextRank().def` est une COPIE dont `needVillages` est déjà borné à 60 % des
 *    villages de la carte ; les nombres à côté sont les valeurs ACTUELLES ;
 *  - seuls les 3 objectifs affichés se valident (en cascade), donc aucune
 *    récompense ne tombe pour un but que le joueur n'a jamais vu.
 */
import { SiteKind } from '../contracts';
import type { FailReason, ObjectiveDef, ObjectiveStatus, Rank, RankDef, ResearchDef, Result } from '../contracts';
import { gagner, payer, peutPayer } from './etat';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import { campsBatis } from './taille';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

// ── Recherches ──

function chercher(jeu: Jeu, id: string): ResearchDef | undefined {
  return jeu.data.research.find((r) => r.id === id);
}

export function coutRecherche(jeu: Jeu, id: string): number {
  const r = chercher(jeu, id);
  return r ? Math.max(1, Math.round(r.cost * jeu.mult.coutRecherches)) : Infinity;
}

export function peutRechercher(jeu: Jeu, id: string): Result {
  const r = chercher(jeu, id);
  if (!r) return non('invalide');
  if (jeu.recherches.has(id)) return non('niveau-max');
  if (jeu.etat.rank < r.rank || !r.requires.every((x) => jeu.recherches.has(x))) return non('verrouille');
  if (!peutPayer(jeu, coutRecherche(jeu, id))) return non('or');
  return { ok: true };
}

export function rechercher(jeu: Jeu, id: string): Result {
  const r = peutRechercher(jeu, id);
  if (!r.ok) return r;
  payer(jeu, coutRecherche(jeu, id));
  jeu.recherches.add(id);
  jeu.sale.effets = true;
  annoncer(jeu, 'researchBought', { id });
  return { ok: true };
}

// ── Rangs ──

export function villagesRelies(jeu: Jeu): number {
  return jeu.villagesRelies;
}

function villagesExiges(jeu: Jeu, def: RankDef): number {
  return Math.min(def.needVillages, Math.floor(0.6 * jeu.lieuxParGenre[SiteKind.Village]));
}

function conditionsRemplies(jeu: Jeu, d: RankDef): boolean {
  const e = jeu.etat;
  return (
    e.authorityScore >= d.needAuthority - 1e-6 &&
    e.population >= d.needPopulation &&
    e.ownedCount >= d.needTiles &&
    villagesRelies(jeu) >= villagesExiges(jeu, d) &&
    e.capitalsSubdued >= Math.ceil(d.needCapitalShare * e.capitalsTotal - 1e-9)
  );
}

/** Monte d'un rang si possible. Retourne vrai si le rang a changé. */
export function promouvoir(jeu: Jeu): boolean {
  const d = jeu.data.ranks[jeu.etat.rank + 1];
  if (!d || !conditionsRemplies(jeu, d)) return false;
  jeu.etat.rank = d.rank as Rank;
  jeu.sale.effets = true;
  annoncer(jeu, 'rankUp', { rank: d.rank });
  return true;
}

export function rangSuivant(jeu: Jeu): { def: RankDef; authority: number; population: number; tiles: number; villages: number; capitals: number } | null {
  const e = jeu.etat;
  const d = jeu.data.ranks[e.rank + 1];
  if (!d) return null;
  return {
    def: { ...d, needVillages: villagesExiges(jeu, d) },
    authority: e.authorityScore, population: e.population, tiles: e.ownedCount, villages: villagesRelies(jeu), capitals: e.capitalsSubdued,
  };
}

// ── Objectifs ──

type But = ObjectiveDef['goal'];

/**
 * Buts dont la mécanique n'existe pas encore dans ce moteur (armée) :
 * on les saute pour ne pas bloquer une des 3 places. Chaque phase retire les siens.
 */
const EN_ATTENTE: ReadonlySet<But['kind']> = new Set<But['kind']>([
  'soldiers', 'missions', 'weaponTier', 'heroLevel',
]);
const SITES_EN_ATTENTE: ReadonlySet<string> = new Set(['camp', 'fort', 'capitale']);

const GENRES = {
  camp: SiteKind.Camp, fort: SiteKind.Fort, capitale: SiteKind.Capitale,
  legende: SiteKind.Legende, tresor: SiteKind.Tresor, cratere: SiteKind.Cratere,
} as const;

/** Cible bornée à ce que la carte permet ; 0 = impossible (ou pas encore) dans cette partie. */
function cibleDe(jeu: Jeu, b: But): number {
  if (EN_ATTENTE.has(b.kind)) return 0;
  switch (b.kind) {
    case 'tiles':
      return Math.min(b.count, jeu.etat.conquerableCount);
    case 'build':
      return jeu.data.buildings.some((d) => d.id === b.building) ? b.count : 0;
    case 'flow':
      return b.produced;
    case 'gold':
      return b.amount;
    case 'rank':
      return b.rank;
    case 'research':
      return Math.min(b.count, jeu.data.research.length);
    case 'villages':
      return Math.min(b.count, jeu.lieuxParGenre[SiteKind.Village]);
    case 'sites':
      return SITES_EN_ATTENTE.has(b.site) ? 0 : Math.min(b.count, jeu.lieuxParGenre[GENRES[b.site]]);
    case 'islands':
      return Math.min(b.count, jeu.nbIles);
    case 'recipes':
      return Math.min(b.count, jeu.data.recipes.length);
    case 'enceinte':
      return b.closed;
    case 'camps':
    case 'population':
    case 'upgrade':
    case 'roads':
    case 'linked':
    case 'searoutes':
      return b.count;
    default:
      return 0;
  }
}

function avancement(jeu: Jeu, b: But): number {
  const e = jeu.etat;
  switch (b.kind) {
    case 'tiles':
      return e.ownedCount;
    case 'build':
      return jeu.nbParType[jeu.data.buildings.findIndex((d) => d.id === b.building)];
    case 'flow':
      return jeu.produit[b.res];
    case 'gold':
      return e.gold;
    case 'rank':
      return e.rank;
    case 'research':
      return jeu.recherches.size;
    case 'villages':
      return villagesRelies(jeu);
    case 'sites':
      return jeu.lieuxAcquis[GENRES[b.site]];
    case 'camps':
      return campsBatis(jeu);
    case 'population':
      return e.population;
    case 'upgrade':
      return jeu.stats.ameliorations;
    case 'roads':
      return jeu.casesRoute.size;
    case 'linked':
      return jeu.batimentsRelies;
    case 'recipes':
      return jeu.recettesFaites.size;
    case 'searoutes':
      return jeu.routesMer.size;
    case 'islands':
      return ilesPossedees(jeu);
    case 'enceinte':
      return jeu.enceintes.reduce((n, e) => n + (e.closed ? 1 : 0), 0);
    default:
      return 0;
  }
}

/** Les 3 premiers objectifs possibles et non accomplis. */
export function objectifs(jeu: Jeu): ObjectiveStatus[] {
  const l: ObjectiveStatus[] = [];
  for (const def of jeu.data.objectives) {
    if (jeu.objectifsFaits.has(def.id)) continue;
    const target = cibleDe(jeu, def.goal);
    if (target <= 0) continue;
    l.push({ def, target, progress: Math.min(target, avancement(jeu, def.goal)) });
    if (l.length === 3) break;
  }
  return l;
}

/** Valide les objectifs affichés, en cascade. */
export function validerObjectifs(jeu: Jeu): void {
  for (let encore = true; encore; ) {
    encore = false;
    for (const o of objectifs(jeu)) {
      if (o.progress < o.target * (1 - 1e-9)) continue;
      jeu.objectifsFaits.add(o.def.id);
      gagner(jeu, o.def.rewardGold);
      annoncer(jeu, 'objectiveDone', { id: o.def.id, rewardGold: o.def.rewardGold });
      encore = true;
    }
  }
}

/** Temps de jeu auquel un objectif « amasser de l'or » sera atteint (Infinity sinon). */
export function prochainObjectifOr(jeu: Jeu): number {
  let t = Infinity;
  if (jeu.or.total <= 0) return t;
  for (const o of objectifs(jeu)) {
    if (o.def.goal.kind === 'gold') t = Math.min(t, jeu.etat.gameTime + (Math.max(0, o.target - jeu.etat.gold) * 60) / jeu.or.total);
  }
  return t;
}

// ── Bilan ──

/** Îles où l'on possède au moins une case. */
export function ilesPossedees(jeu: Jeu): number {
  let n = 0;
  for (let m = 1; m <= jeu.nbIles + 1; m++) if (m !== jeu.masse && jeu.casesParMasse[m] > 0) n++;
  return n;
}
