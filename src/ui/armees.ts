/** Logique pure de l'armée : comptes, tris, choix des garnisons, quantité maximale à former. */
import { MAP_SIZE, UNIT_IDS } from '../contracts';
import type { CampInfo, GameData, Garrison, Mission, MissionState, Troops, UnitId } from '../contracts';

export const compte = (t: Troops): number => t.reduce((n, x) => n + x, 0);
export type EtatGarnison = 'camp' | MissionState;
export type TriGarnisons = 'camp' | 'force' | 'etat';
const ORDRE_ETAT: EtatGarnison[] = ['sur-place', 'aller', 'retour', 'camp'];

/** Force approchée d'une troupe : soldats pondérés par ce qu'ils frappent et encaissent. */
export function force(t: Troops, d: GameData): number {
  return t.reduce((f, n, u) => {
    const x = d.units[UNIT_IDS[u]!];
    return f + n * Math.sqrt(x.pv * x.attaque * x.cadence);
  }, 0);
}

export interface LigneGarnison { g: Garrison; mission: Mission | null; etat: EtatGarnison; camp: CampInfo | undefined; force: number }
export function lignesGarnisons(l: readonly Garrison[], missions: readonly Mission[], camps: readonly CampInfo[], d: GameData, tri: TriGarnisons): LigneGarnison[] {
  const parMission = new Map(missions.map((m) => [m.id, m]));
  const rangCamp = new Map(camps.map((c, i) => [c.id, i]));
  const lignes = l.map((g): LigneGarnison => {
    const mission = parMission.get(g.missionId) ?? null;
    return { g, mission, etat: mission?.state ?? 'camp', camp: camps[rangCamp.get(g.campId) ?? -1], force: force(g.troops, d) };
  });
  const parCamp = (a: LigneGarnison, b: LigneGarnison): number => (rangCamp.get(a.g.campId) ?? 0) - (rangCamp.get(b.g.campId) ?? 0) || a.g.id - b.g.id;
  return lignes.sort((a, b) =>
    (tri === 'force' ? b.force - a.force : tri === 'etat' ? ORDRE_ETAT.indexOf(a.etat) - ORDRE_ETAT.indexOf(b.etat) : 0) || parCamp(a, b));
}

export const distance = (a: number, b: number): number => Math.hypot((a % MAP_SIZE) - (b % MAP_SIZE), Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));

/** Plus grand lot que l'or, les places, la Population et la taille d'un lot permettent. */
export function lotMax(o: { or: number; prixUnitaire: number; places: number; taille: number; soldatsLibres: number; lot: number }): number {
  const parOr = o.prixUnitaire > 0 ? Math.floor(o.or / o.prixUnitaire + 1e-9) : Infinity;
  return Math.max(0, Math.min(o.lot, parOr, Math.floor(o.places / o.taille), o.soldatsLibres));
}

export const aEclaireur = (t: Troops, d: GameData): boolean => UNIT_IDS.some((u: UnitId, k) => t[k]! > 0 && d.units[u].espion > 0);
