/**
 * Carte d'Autorité (0..100 par case).
 *
 * Choix (le contrat ne fixe pas la forme) : chaque bâtiment rayonne à 100 sur
 * sa case et décroît en ligne droite jusqu'au bord de son rayon ; les
 * rayonnements s'ajoutent et la case plafonne à 100. Chaque niveau au-delà du
 * premier renforce le rayonnement de 30 % sans changer le rayon, si bien que le
 * rabais plein couvre plus de terrain. Tout est en nombres entiers : ajouter
 * puis retirer un bâtiment remet la carte exactement comme avant.
 */
import { MAP_SIZE, SiteKind, SiteState } from '../contracts';
import type { BuildingDef, Site } from '../contracts';
import { LIBRE } from './etat';
import type { Jeu } from './etat';

/** Ajoute (signe 1) ou retire (signe -1) un rayonnement. Réutilisable pour les lieux soumis. */
export function rayonner(jeu: Jeu, tile: number, rayon: number, force: number, signe: 1 | -1): void {
  const { autoriteSomme } = jeu;
  const { authority } = jeu.etat;
  const cx = tile % MAP_SIZE;
  const cy = (tile / MAP_SIZE) | 0;
  const r2 = rayon * rayon;
  const y1 = Math.min(MAP_SIZE - 1, cy + rayon);
  const x1 = Math.min(MAP_SIZE - 1, cx + rayon);
  for (let y = Math.max(0, cy - rayon); y <= y1; y++) {
    for (let x = Math.max(0, cx - rayon); x <= x1; x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const i = y * MAP_SIZE + x;
      const s = autoriteSomme[i] + signe * Math.round(force * (1 - Math.sqrt(d2) / (rayon + 1)));
      autoriteSomme[i] = s;
      authority[i] = s > 100 ? 100 : s;
    }
  }
}

/** Ajoute ou retire le rayonnement d'un bâtiment à un niveau donné. */
export function rayonnerBatiment(jeu: Jeu, def: BuildingDef, niveau: number, tile: number, signe: 1 | -1): void {
  if (def.authorityRadius <= 0) return;
  rayonner(jeu, tile, def.authorityRadius + jeu.mult.rayonAutorite, 100 * (1 + 0.3 * (niveau - 1)), signe);
}

/** Refait toute la carte (rayon modifié par un effet, chargement). */
export function refaireAutorite(jeu: Jeu): void {
  jeu.autoriteSomme.fill(0);
  jeu.etat.authority.fill(0);
  const b = jeu.etat.buildings;
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] !== LIBRE) rayonnerBatiment(jeu, jeu.data.buildings[b.type[id]], b.level[id], b.tile[id], 1);
  }
  for (const s of jeu.monde.sites) if (s.guardRadius > 0 && jeu.etat.siteState[s.id] >= SiteState.Acquis) rayonnerLieu(jeu, s);
}

/**
 * Points de score d'un lieu soumis. Les données n'en fixent pas : on reprend ceux
 * de nos propres places fortes (camp -> campement, fort -> camp fortifié, capitale -> forteresse royale).
 */
export function autoriteLieu(jeu: Jeu, genre: SiteKind): number {
  const { campLevels, castleLevels } = jeu.bal;
  if (genre === SiteKind.Camp) return campLevels[0].authority;
  if (genre === SiteKind.Fort) return campLevels[1].authority;
  return genre === SiteKind.Capitale ? castleLevels[castleLevels.length - 1].authority : 0;
}

/** Un lieu soumis rayonne sur son ancienne zone gardée. */
export function rayonnerLieu(jeu: Jeu, s: Site): void {
  rayonner(jeu, s.y * MAP_SIZE + s.x, s.guardRadius, 100, 1);
}

/** Points de score d'un bâtiment à un niveau (tables propres au château et aux camps). */
export function pointsAutorite(jeu: Jeu, def: BuildingDef, niveau: number): number {
  if (def.military === 'camp') {
    const table = def.id === 'chateau' ? jeu.bal.castleLevels : jeu.bal.campLevels;
    return table[Math.min(niveau, table.length) - 1].authority;
  }
  return def.authorityScore * niveau;
}

/** Rabais sur le prix d'une case : l'effet 'authorityPower' élargit la zone de plein rabais sans dépasser le maximum. */
export function rabais(jeu: Jeu, tile: number): number {
  const a = Math.min(100, jeu.etat.authority[tile] * jeu.mult.puissanceAutorite);
  return (jeu.bal.authorityMaxDiscount * a) / 100;
}
