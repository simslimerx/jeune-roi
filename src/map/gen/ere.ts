/** Les Ères : place de nouveaux rivaux sur les terres libres après le couronnement (CONCEPTION §7 bis). */
import { MAX_ADDED_SITES, SiteKind, Terrain, TileFlag } from '../../contracts';
import type { Rng, Site, WorldData } from '../../contracts';
import { estHabitable, estSolide, partTerre, rangDe } from './lieux';
import { N, T, borner, creerAlea, distanceA, entier, entre, melanger } from './outils';
import { massesAtteignables } from './verification';

/** D'où viennent les rivaux : ils choisissent des terres différentes. */
export type OrigineEre = 'rebelles' | 'mer' | 'lointains';
const ORIGINES: OrigineEre[] = ['rebelles', 'mer', 'lointains'];
/** Sans indication, l'origine alterne : 1 rebelles, 2 mer, 3 royaumes lointains, 4 rebelles... */
export const origineParDefaut = (era: number): OrigineEre => ORIGINES[(((era - 1) % 3) + 3) % 3];

/** Cases libres entre le bord d'une nouvelle zone gardée et la case possédée la plus proche. */
export const ECART_ROYAUME = 12;
/** Cases libres entre deux zones gardées. */
const ECART_ZONES = 1.5;
const CAPITALES_ACTIVES_MAX = 20;

/**
 * Pure et déterministe (graine = world.seed + era). Les zones encore actives
 * sont lues dans `world.guardOf` : le moteur doit y remettre -1 à la soumission.
 */
export function spawnEra(
  world: WorldData, tileFlags: Uint8Array, era: number, capitals: number, origine: OrigineEre = origineParDefaut(era),
): Site[] {
  const { terrain, landmass, waterBody, guardOf, siteAt, sites, startX, startY } = world;
  const active = (s: Site): boolean => s.guardRadius > 0 && guardOf[s.y * T + s.x] === s.id;
  const actives = sites.filter((s) => s.kind === SiteKind.Capitale && active(s)).length;
  const voulu = Math.min(borner(Math.floor(capitals), 0, 5), CAPITALES_ACTIVES_MAX - actives);
  let marge = MAX_ADDED_SITES - sites.filter((s) => (s.era ?? 0) > 0).length;
  if (voulu <= 0 || marge <= 0) return [];
  const alea: Rng = creerAlea(melanger(world.seed, 0xe7a + era));

  // Distance au royaume (cases possédées, et château) et aux zones encore gardées.
  const m = new Uint8Array(N);
  for (let i = 0; i < N; i++) m[i] = tileFlags[i] & TileFlag.Owned ? 1 : 0;
  m[startY * T + startX] = 1;
  const dRoyaume = distanceA(m);
  for (let i = 0; i < N; i++) m[i] = guardOf[i] !== -1 ? 1 : 0;
  const dGarde = distanceA(m);

  const atteint = massesAtteignables(world);
  const nouveaux: Site[] = [];
  let realm = sites.reduce((a, s) => Math.max(a, s.realm), -1) + 1;

  const convient = (x: number, y: number, r: number): boolean => {
    if (x < 3 || y < 3 || x > T - 4 || y > T - 4) return false;
    const i = y * T + x;
    if (dRoyaume[i] < r + ECART_ROYAUME || dGarde[i] < r + ECART_ZONES || siteAt[i] !== -1 || !atteint.has(landmass[i])) return false;
    return nouveaux.every((s) => {
      const e = r + s.guardRadius + ECART_ZONES;
      return (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) > e * e;
    });
  };
  const distDepart = (x: number, y: number): number => Math.sqrt((x - startX) * (x - startX) + (y - startY) * (y - startY));
  /** Chaque Ère est plus difficile que la précédente, quelle que soit la distance. */
  const rang = (x: number, y: number): number => borner(Math.max(rangDe(distDepart(x, y)), 5 + era), 1, 10);
  const ajouter = (kind: SiteKind, x: number, y: number, r: number, roy: number): void => {
    nouveaux.push({
      id: sites.length + nouveaux.length, kind, x, y, guardRadius: r, tier: rang(x, y),
      island: landmass[y * T + x] >= 2, realm: roy, legendId: -1, era,
    });
  };

  /** Au bord de l'eau navigable, ou sur une île : là où débarquent les envahisseurs. */
  const maritime = (x: number, y: number): boolean => {
    if (landmass[y * T + x] >= 2) return true;
    for (let dy = -12; dy <= 12; dy += 3) {
      for (let dx = -12; dx <= 12; dx += 3) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < T && yy < T && terrain[yy * T + xx] === Terrain.Mer && waterBody[yy * T + xx] === 1) return true;
      }
    }
    return false;
  };

  // Rayon de garde plein, puis réduit si la place manque.
  for (const r of [8, 6]) {
    const lieux: number[] = [];
    for (let i = 0; i < N; i++) {
      if (dRoyaume[i] >= r + ECART_ROYAUME && dGarde[i] >= r + ECART_ZONES && estHabitable(terrain[i]) && terrain[i] !== Terrain.Cote) lieux.push(i);
    }
    if (lieux.length === 0) continue;
    let ecart = 150;
    const nbCaps = (): number => nouveaux.filter((s) => s.kind === SiteKind.Capitale).length;
    for (let essai = 0; essai < 1400 && nbCaps() < voulu && marge > 0; essai++) {
      if (essai % 40 === 39) ecart = Math.max(2 * r + 3, ecart * 0.88);
      // Le meilleur de quelques tirages selon l'origine.
      let c = -1;
      let note = -1e9;
      for (let k = 0; k < 4; k++) {
        const j = lieux[Math.floor(alea() * lieux.length)];
        const x = j % T;
        const y = (j - x) / T;
        const v = origine === 'mer' ? (maritime(x, y) ? 1000 : 0) + alea() : origine === 'lointains' ? dRoyaume[j] : -dRoyaume[j];
        if (v > note) {
          note = v;
          c = j;
        }
      }
      const x = c % T;
      const y = (c - x) / T;
      if (origine === 'mer' && essai < 900 && note < 1000) continue;
      if (!convient(x, y, r) || partTerre(landmass, x, y, r) < (essai < 700 ? 0.75 : 0.5)) continue;
      if (nouveaux.some((s) => s.kind === SiteKind.Capitale && (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < ecart * ecart)) continue;
      const roy = realm++;
      ajouter(SiteKind.Capitale, x, y, r, roy);
      marge--;
      // Escorte : 1 à 3 forts, 1 à 3 camps, sur la même terre, si la place le permet.
      const escorte = (kind: SiteKind, nb: number, rayon: number, dMax: number): void => {
        let n = 0;
        for (let e = 0; e < 160 && n < nb && marge > 0; e++) {
          const xx = Math.round(x + entre(alea, -dMax, dMax));
          const yy = Math.round(y + entre(alea, -dMax, dMax));
          if (!convient(xx, yy, rayon)) continue;
          const j = yy * T + xx;
          if (landmass[j] !== landmass[c] || !estSolide(terrain[j]) || terrain[j] === Terrain.Marais) continue;
          if (partTerre(landmass, xx, yy, rayon) < 0.6) continue;
          ajouter(kind, xx, yy, rayon, kind === SiteKind.Fort ? roy : -1);
          marge--;
          n++;
        }
      };
      escorte(SiteKind.Fort, entier(alea, 1, 3), 5, 40);
      escorte(SiteKind.Camp, entier(alea, 1, 3), 3, 46);
    }
    if (nbCaps() >= voulu) break;
  }
  return nouveaux;
}
