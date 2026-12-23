/**
 * Le temps. Entre deux événements, tous les débits sont constants : l'or gagné
 * vaut débit × durée. `avancer` découpe donc le pas demandé aux événements, et
 * un pas de 100 s donne le même état que 100 pas de 1 s.
 *
 * Pour brancher une mécanique (villages.ts, armee.ts, missions.ts, raids.ts... en donnent des
 * exemples) : ajouter une source à SOURCES. Elle annonce en temps
 * ABSOLU la date de son prochain événement, et le traite quand elle est atteinte.
 */
import type { Jeu } from './etat';
import { finir, perime } from './cycle';
import { prochainObjectifOr } from './progression';
import { FORMATION, SOINS } from './armee';
import { ARRIVEES } from './eres';
import { CONVALESCENCE } from './heros';
import { MARCHES } from './missions';
import { ACCALMIES, RAIDS } from './raids';
import { CROISSANCE } from './villages';

export interface SourceEvenements {
  /** Horloge suivie : temps de jeu (accéléré par la triche) ou temps réel (raids). */
  horloge: 'jeu' | 'reel';
  /** Date du prochain événement, Infinity s'il n'y en a pas. */
  prochain(jeu: Jeu): number;
  /** Traite tout ce qui est dû à la date courante. DOIT repousser `prochain`. */
  traiter(jeu: Jeu): void;
}

export const SOURCES: SourceEvenements[] = [
  // Objectif « amasser de l'or » : validé par `finir` au moment exact où il est atteint.
  { horloge: 'jeu', prochain: prochainObjectifOr, traiter: () => {} },
  CROISSANCE,
  FORMATION,
  SOINS,
  CONVALESCENCE,
  MARCHES,
  ACCALMIES,
  RAIDS,
  ARRIVEES,
];

/** Garde-fou : une source qui ne repousserait pas son événement ne fige pas le jeu. */
const MAX_IMMOBILES = 10_000;

export function avancer(jeu: Jeu, gameDt: number, realDt: number, sources: readonly SourceEvenements[] = SOURCES): void {
  const { etat } = jeu;
  let resteJeu = gameDt > 0 && Number.isFinite(gameDt) ? gameDt : 0;
  let resteReel = realDt > 0 && Number.isFinite(realDt) ? realDt : 0;
  if (perime(jeu)) finir(jeu);

  let immobiles = 0;
  while (resteJeu > 0 || resteReel > 0) {
    // Part du pas restant à parcourir avant le prochain événement.
    let part = 1;
    let dateJeu = Infinity;
    let dateReel = Infinity;
    for (const s of sources) {
      const t = s.prochain(jeu);
      if (s.horloge === 'jeu') dateJeu = Math.min(dateJeu, t);
      else dateReel = Math.min(dateReel, t);
    }
    if (resteJeu > 0 && dateJeu <= etat.gameTime + resteJeu) part = Math.min(part, Math.max(0, (dateJeu - etat.gameTime) / resteJeu));
    if (resteReel > 0 && dateReel <= etat.realTime + resteReel) part = Math.min(part, Math.max(0, (dateReel - etat.realTime) / resteReel));

    const dJeu = resteJeu * part;
    const dReel = resteReel * part;
    const gain = (jeu.or.total * dJeu) / 60;
    etat.gold += gain;
    jeu.stats.orGagne += gain;
    etat.gameTime += dJeu;
    etat.realTime += dReel;
    resteJeu -= dJeu;
    resteReel -= dReel;

    // Tolérance d'arrondi : l'horloge peut s'arrêter un cheveu avant la date visée.
    const duJeu = dateJeu <= etat.gameTime + 1e-9;
    const duReel = dateReel <= etat.realTime + 1e-9;
    if (duJeu || duReel) {
      if (duJeu && etat.gameTime < dateJeu) etat.gameTime = dateJeu;
      if (duReel && etat.realTime < dateReel) etat.realTime = dateReel;
      for (const s of sources) {
        const maintenant = s.horloge === 'jeu' ? etat.gameTime : etat.realTime;
        if (s.prochain(jeu) <= maintenant + 1e-9) s.traiter(jeu);
      }
      finir(jeu);
    }
    if (part > 0) immobiles = 0;
    else if (++immobiles > MAX_IMMOBILES) throw new Error('Simulation : un événement ne se termine jamais.');
    if (part >= 1) break;
  }
}
