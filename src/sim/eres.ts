/**
 * Ères d'après le couronnement, et bilan de la partie.
 *
 * Interprétations retenues :
 *  - une Ère s'achève quand toutes SES capitales sont soumises ; on peut en lancer une
 *    autre avant (plusieurs récompenses restent alors à gagner) ;
 *  - mode 'auto' : `eraAutoDelaySec` secondes de jeu après le couronnement, la fin de la dernière Ère ou le
 *    passage en 'auto' ; faute de place, nouvel essai après le même délai ;
 *  - aucune place libre : 'limite'. Le numéro d'Ère n'avance que si des rivaux arrivent.
 */
import { SiteKind, SiteState, TileFlag, Terrain } from '../contracts';
import type { EraMode, FailReason, GameSim, Result, Site, WorldData } from '../contracts';
import { defEre } from './combats';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import { capitalesRestantes, caseLieu, zone } from './lieux';
import { ilesPossedees } from './progression';
import type { SourceEvenements } from './temps';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });
const CAPITALES_MAX = 20;

/** Inscrit un lieu dans le monde : liste, case, zone gardée (tout le disque sauf la Mer et les autres zones). */
export function inscrireLieu(monde: WorldData, s: Site): void {
  monde.sites[s.id] = s;
  monde.siteAt[caseLieu(s)] = s.id;
  garder(monde, s);
}

export function garder(monde: WorldData, s: Site): void {
  if (s.guardRadius <= 0) return;
  zone(s, (i) => {
    if (monde.guardOf[i] < 0 && monde.terrain[i] !== Terrain.Mer) monde.guardOf[i] = s.id;
  });
}

/**
 * Rend au monde son état d'origine : une partie précédente jouée sur le même objet a pu
 * y ajouter des lieux (Ères) ou libérer des zones.
 */
export function remettreANeuf(monde: WorldData): void {
  for (let k = monde.sites.length - 1; k >= 0 && monde.sites[k].era; k--) {
    const s = monde.sites[k];
    if (monde.siteAt[caseLieu(s)] === s.id) monde.siteAt[caseLieu(s)] = -1;
    zone(s, (i) => {
      if (monde.guardOf[i] === s.id) monde.guardOf[i] = -1;
    });
    monde.sites.pop();
  }
  for (const s of monde.sites) if (s.guardRadius > 0 && monde.guardOf[caseLieu(s)] < 0) garder(monde, s);
}

const possibles = (jeu: Jeu): number => Math.min(defEre(jeu, jeu.etat.era + 1).capitals, CAPITALES_MAX - jeu.etat.activeCapitals);

function peutCommencer(jeu: Jeu): boolean {
  const { etat } = jeu;
  return etat.crowned && etat.eraMode !== 'paix' && !etat.worldVictory && !!jeu.deps.spawnEra && possibles(jeu) > 0;
}

function commencer(jeu: Jeu): Result<{ era: number; siteIds: number[] }> {
  if (!peutCommencer(jeu)) return non('verrouille');
  const { etat, monde } = jeu;
  const era = etat.era + 1;
  const def = defEre(jeu, era);
  const l = jeu.deps.spawnEra!(monde, etat.tileFlags, era, possibles(jeu), def.origin);
  if (l.length === 0) return non('limite');
  for (const s of l) {
    inscrireLieu(monde, s);
    jeu.lieuxParGenre[s.kind]++;
    if (s.kind === SiteKind.Capitale) etat.activeCapitals++;
    if (etat.tileFlags[caseLieu(s)] & TileFlag.Revealed) etat.siteState[s.id] = SiteState.Vu;
  }
  etat.era = era;
  jeu.armee.eres.prochaine = -1;
  const siteIds = l.map((s) => s.id);
  annoncer(jeu, 'sitesAdded', { siteIds });
  annoncer(jeu, 'eraStarted', { era, def, siteIds });
  return { ok: true, era, siteIds };
}

/** Fin d'opération : Ères achevées, et rendez-vous du mode auto. */
export function majEres(jeu: Jeu): void {
  const { etat } = jeu;
  if (!etat.crowned) return;
  const e = jeu.armee.eres;
  for (let n = 1; n <= etat.era; n++) {
    if (e.finies.includes(n) || capitalesRestantes(jeu, n) > 0) continue;
    e.finies.push(n);
    jeu.sale.effets = true;
    annoncer(jeu, 'eraCompleted', { era: n, def: defEre(jeu, n) });
  }
  if (etat.eraMode !== 'auto' || etat.worldVictory) e.prochaine = -1;
  else if (e.prochaine < 0 && e.finies.length === etat.era && jeu.deps.spawnEra) e.prochaine = etat.gameTime + jeu.bal.eraAutoDelaySec;
}

export const ARRIVEES: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => (jeu.armee.eres.prochaine < 0 ? Infinity : jeu.armee.eres.prochaine),
  traiter(jeu) {
    if (!commencer(jeu).ok) jeu.armee.eres.prochaine = jeu.etat.gameTime + jeu.bal.eraAutoDelaySec;
  },
};

export function methodesEres(jeu: Jeu, tenter: <T extends { ok: boolean }>(a: () => T) => T, agir: <T>(a: () => T) => T): Pick<
  GameSim, 'eraStatus' | 'startEra' | 'setEraMode' | 'summary'
> {
  const { etat, stats } = jeu;
  return {
    eraStatus: () => ({
      era: etat.era, mode: etat.eraMode, canStart: peutCommencer(jeu), nextCapitals: Math.max(0, possibles(jeu)),
      activeCapitals: etat.activeCapitals, remainingInEra: etat.era > 0 ? capitalesRestantes(jeu, etat.era) : 0,
    }),
    startEra: () => tenter(() => commencer(jeu)),
    setEraMode: (mode: EraMode) => agir(() => void (etat.eraMode = mode)),
    summary: () => ({
      gameTime: etat.gameTime,
      realTime: etat.realTime,
      tiles: etat.ownedCount,
      buildings: jeu.nbBatiments,
      goldEarned: stats.orGagne,
      goldSpent: stats.orDepense,
      villages: jeu.lieuxAcquis[SiteKind.Village],
      capitals: jeu.lieuxAcquis[SiteKind.Capitale],
      battlesWon: stats.bataillesGagnees,
      battlesLost: stats.bataillesPerdues,
      sitesBribed: stats.lieuxSoudoyes,
      recipes: jeu.recettesFaites.size,
      research: jeu.recherches.size,
      islands: ilesPossedees(jeu),
      eras: jeu.armee.eres.finies.length,
      cheated: etat.cheat.enabled,
    }),
  };
}
