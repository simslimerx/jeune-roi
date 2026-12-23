/**
 * Villages ralliés : croissance en temps de jeu RELIÉ. Un village qui perd sa
 * route garde son niveau et le temps déjà acquis, il cesse seulement de grandir.
 *
 * La croissance n'est jamais cumulée pas à pas : on retient ce qui était acquis à
 * une date et la vitesse depuis lors. Elle ne change qu'aux opérations et aux
 * événements, d'où le même résultat quel que soit le découpage du temps.
 */
import { SiteState } from '../contracts';
import { combosAutour, memesCombos } from './combos';
import { PLANCHER } from './effets';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import type { SourceEvenements } from './temps';

export function rallier(jeu: Jeu, siteId: number): void {
  jeu.etat.villageLevel[siteId] = 1;
  jeu.villages.push(siteId);
  jeu.villages.sort((a, b) => a - b);
  jeu.croissances.set(siteId, { avance: 0, depuis: jeu.etat.gameTime, vitesse: 0 });
  majTouchesVillage(jeu, siteId);
  jeu.sale.reseau = true;
  if (jeu.enceintes.length > 0) jeu.sale.enceintes = true;
}

export function majTouchesVillage(jeu: Jeu, siteId: number): void {
  const s = jeu.monde.sites[siteId];
  const l = combosAutour(jeu, s.y * jeu.monde.size + s.x);
  const avant = jeu.touchesVillages.get(siteId);
  if (avant && memesCombos(avant, l)) return;
  jeu.touchesVillages.set(siteId, l);
  jeu.sale.or = true;
}

function vitesse(jeu: Jeu, siteId: number): number {
  if (jeu.etat.siteState[siteId] !== SiteState.Relie || jeu.etat.villageLevel[siteId] >= jeu.bal.villageGold.length) return 0;
  let v = jeu.mult.croissance;
  for (const c of jeu.touchesVillages.get(siteId) ?? []) v += c.croissance * c.e;
  return Math.max(PLANCHER, v);
}

function echeance(jeu: Jeu, siteId: number): number {
  const c = jeu.croissances.get(siteId)!;
  if (c.vitesse <= 0) return Infinity;
  return c.depuis + (jeu.bal.villageGrowSec[jeu.etat.villageLevel[siteId] - 1] - c.avance) / c.vitesse;
}

/** À la fin de chaque opération : prend acte des nouvelles vitesses et de la prochaine échéance. */
export function majCroissance(jeu: Jeu): void {
  let date = Infinity;
  for (const s of jeu.villages) {
    const c = jeu.croissances.get(s)!;
    const v = vitesse(jeu, s);
    if (v !== c.vitesse) {
      c.avance += (jeu.etat.gameTime - c.depuis) * c.vitesse;
      c.depuis = jeu.etat.gameTime;
      c.vitesse = v;
    }
    date = Math.min(date, echeance(jeu, s));
  }
  jeu.prochaineCroissance = date;
}

/** Après un chargement : la vitesse d'avant reprend telle quelle depuis la date enregistrée. */
export function reprendreCroissance(jeu: Jeu): void {
  for (const s of jeu.villages) jeu.croissances.get(s)!.vitesse = vitesse(jeu, s);
  majCroissance(jeu);
}

export const CROISSANCE: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => jeu.prochaineCroissance,
  traiter(jeu) {
    const t = jeu.etat.gameTime;
    for (const s of jeu.villages) {
      if (echeance(jeu, s) > t + 1e-9) continue;
      const level = ++jeu.etat.villageLevel[s];
      jeu.croissances.set(s, { avance: 0, depuis: t, vitesse: vitesse(jeu, s) });
      annoncer(jeu, 'villageGrew', { siteId: s, level });
      jeu.sale.or = true;
    }
    majCroissance(jeu);
  },
};
