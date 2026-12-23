/**
 * Lieux gardés : soumission (par les armes ou contre de l'or) et ses suites. Les villages,
 * trésors, légendes et cratères s'acquièrent en achetant leur case : voir cases.ts.
 *
 * Interprétations retenues :
 *  - la case du lieu nous revient même au-dessus du plafond de cases ;
 *  - l'or trouvé dans un lieu soumis est versé tout de suite, y compris quand on l'a payé ;
 *  - une capitale soumise devient une cité vassale (or : debits.ts ; Autorité : autorite.ts) ;
 *  - 'mer' : un navire que l'on possède peut accoster dans la zone gardée ou, si
 *    le lieu est sur une autre terre que le port, n'importe où sur cette terre.
 */
import { MAP_SIZE, SiteKind, SiteState, TileFlag } from '../contracts';
import type { FailReason, GameSim, Result, Site } from '../contracts';
import { rayonnerLieu } from './autorite';
import { possedee, prendreCases } from './cases';
import { defense, genreGarde, rapporter, tierDe } from './combats';
import { multCout } from './effets';
import { LIBRE, gagner, payer, peutPayer } from './etat';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import { bateaux, portee, voguerVers } from './mer';
import { villagesRelies } from './progression';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });
export const caseLieu = (s: Site): number => s.y * MAP_SIZE + s.x;

/** Appelle fn pour chaque case du disque d'un lieu. */
export function zone(s: Site, fn: (i: number) => void): void {
  const r = Math.ceil(s.guardRadius);
  for (let y = Math.max(0, s.y - r); y <= Math.min(MAP_SIZE - 1, s.y + r); y++) {
    for (let x = Math.max(0, s.x - r); x <= Math.min(MAP_SIZE - 1, s.x + r); x++) {
      if ((x - s.x) ** 2 + (y - s.y) ** 2 <= s.guardRadius ** 2) fn(y * MAP_SIZE + x);
    }
  }
}

/** Un lieu gardé, vu et pas encore soumis ? */
export function gardeActif(jeu: Jeu, siteId: number): Site | null {
  const s = jeu.monde.sites[siteId];
  return s && genreGarde(s) && jeu.etat.siteState[siteId] === SiteState.Vu ? s : null;
}

/** Le lieu nous revient : zone libérée, case, Autorité, couronnement. Retourne l'or trouvé. */
export function soumettre(jeu: Jeu, s: Site): number {
  const { etat, monde } = jeu;
  const or = defense(jeu, s).loot;
  etat.siteState[s.id] = SiteState.Acquis;
  jeu.lieuxAcquis[s.kind]++;
  zone(s, (i) => {
    if (monde.guardOf[i] === s.id) monde.guardOf[i] = -1;
  });
  rayonnerLieu(jeu, s);
  if (!possedee(jeu, caseLieu(s))) prendreCases(jeu, [caseLieu(s)]);
  gagner(jeu, or);
  delete jeu.armee.renseignements[s.id];
  delete jeu.armee.pertesLieux[s.id];
  jeu.sale.or = true;
  annoncer(jeu, 'siteChanged', { siteId: s.id, state: SiteState.Acquis });
  if (s.kind === SiteKind.Capitale) {
    etat.activeCapitals--;
    if (!s.era) {
      etat.capitalsSubdued++;
      annoncer(jeu, 'capitalSubdued', { siteId: s.id, remaining: etat.capitalsTotal - etat.capitalsSubdued });
      if (!etat.crowned && etat.capitalsSubdued >= etat.capitalsTotal) {
        etat.crowned = true;
        annoncer(jeu, 'coronation', {});
      }
    } else annoncer(jeu, 'capitalSubdued', { siteId: s.id, remaining: capitalesRestantes(jeu, s.era) });
  }
  return or;
}

export function capitalesRestantes(jeu: Jeu, era: number): number {
  return jeu.monde.sites.filter((s) => s.era === era && s.kind === SiteKind.Capitale && jeu.etat.siteState[s.id] < SiteState.Acquis).length;
}

function atteindre(jeu: Jeu, siteId: number): 'terre' | 'mer' | null {
  const s = gardeActif(jeu, siteId);
  if (!s) return null;
  const { tileFlags, buildings: b } = jeu.etat;
  const { guardOf, landmass } = jeu.monde;
  let terre = false;
  zone(s, (i) => {
    const x = i % MAP_SIZE;
    if ((x > 0 && tileFlags[i - 1] & TileFlag.Owned) || (x < MAP_SIZE - 1 && tileFlags[i + 1] & TileFlag.Owned)
      || tileFlags[i - MAP_SIZE] & TileFlag.Owned || tileFlags[i + MAP_SIZE] & TileFlag.Owned) terre = true;
  });
  if (terre) return 'terre';
  const flotte = bateaux(jeu);
  if (flotte.length === 0) return null;
  const cible = landmass[caseLieu(s)];
  for (const d of jeu.data.buildings) {
    if (d.naval !== 'port' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) {
      if (b.type[id] === LIBRE || b.type[id] !== d.type) continue;
      const ailleurs = landmass[b.tile[id]] !== cible;
      const max = Math.max(...flotte.map((n) => portee(jeu, id, n)));
      if (voguerVers(jeu, b.tile[id], max, (i) => guardOf[i] === s.id || (ailleurs && landmass[i] === cible))) return 'mer';
    }
  }
  return null;
}

function prixSoumission(jeu: Jeu, siteId: number): number {
  const s = jeu.monde.sites[siteId];
  const genre = genreGarde(s);
  return genre ? Math.round(jeu.bal.bribeCost[genre] * tierDe(jeu, s) ** jeu.bal.bribeTierPow * multCout(jeu, 'soumission')) : Infinity;
}

function soudoyer(jeu: Jeu, siteId: number): Result {
  const s = gardeActif(jeu, siteId);
  if (!s) return non('invalide');
  if (!atteindre(jeu, siteId)) return non('non-adjacent');
  const prix = prixSoumission(jeu, siteId);
  if (!peutPayer(jeu, prix)) return non('or');
  payer(jeu, prix);
  jeu.stats.lieuxSoudoyes++;
  const enemyWeaponTier = defense(jeu, s).weaponTier;
  rapporter(jeu, { kind: 'soumission', enemyWeaponTier, siteId, tile: caseLieu(s), victory: true, loot: soumettre(jeu, s) });
  return { ok: true };
}

export function methodesLieux(jeu: Jeu, tenter: <T extends { ok: boolean }>(a: () => T) => T): Pick<
  GameSim, 'reachSite' | 'bribeCost' | 'bribeSite' | 'siteIntel' | 'connectedVillages'
> {
  return {
    reachSite: (id) => ({ via: atteindre(jeu, id) }),
    bribeCost: (id) => prixSoumission(jeu, id),
    bribeSite: (id) => tenter(() => soudoyer(jeu, id)),
    siteIntel: (id) => jeu.armee.renseignements[id] ?? null,
    connectedVillages: () => villagesRelies(jeu),
  };
}
