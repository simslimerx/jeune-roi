/** Vérification de jouabilité (CONCEPTION §2) : liste des défauts, vide si le monde est bon. */
import { Deposit, SiteKind, Terrain } from '../../../contracts';
import type { Site, WorldData } from '../../../contracts';
import { DISTANCE_SURE } from './lieux';
import { N, T } from './outils';

/**
 * Masses de terre atteignables depuis celle du départ : par terre (la même) ou
 * par mer (leurs côtes touchent, de proche en proche, un même plan d'eau navigable).
 */
export function massesAtteignables(w: Pick<WorldData, 'landmass' | 'waterBody' | 'startX' | 'startY'>): Set<number> {
  const { landmass, waterBody } = w;
  const liens = new Set<number>(); // plan d'eau * 65536 + masse
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      const e = waterBody[i];
      if (!e) continue;
      if (landmass[i]) liens.add(e * 65536 + landmass[i]); // lac ou fleuve : dans sa propre masse
      else {
        if (x > 0 && landmass[i - 1]) liens.add(e * 65536 + landmass[i - 1]);
        if (x < T - 1 && landmass[i + 1]) liens.add(e * 65536 + landmass[i + 1]);
        if (y > 0 && landmass[i - T]) liens.add(e * 65536 + landmass[i - T]);
        if (y < T - 1 && landmass[i + T]) liens.add(e * 65536 + landmass[i + T]);
      }
    }
  }
  const atteint = new Set([landmass[w.startY * T + w.startX]]);
  const eaux = new Set<number>();
  for (let change = true; change; ) {
    change = false;
    for (const l of liens) {
      const e = Math.floor(l / 65536);
      const m = l % 65536;
      if (atteint.has(m) && !eaux.has(e)) {
        eaux.add(e);
        change = true;
      } else if (eaux.has(e) && !atteint.has(m)) {
        atteint.add(m);
        change = true;
      }
    }
  }
  return atteint;
}

/** Nombre minimal de cases de chaque gisement sur des terres atteignables. */
const MINIMUM: [Deposit, number][] = [
  [Deposit.Fer, 200],
  [Deposit.Charbon, 200],
  [Deposit.Argile, 200],
  [Deposit.Sel, 100],
  [Deposit.Pierre, 200],
  [Deposit.Argent, 60],
  [Deposit.Gemmes, 40],
  [Deposit.Diamants, 12],
];

export function verifier(w: WorldData): string[] {
  const d: string[] = [];
  const { terrain, landmass, deposit, sites, config } = w;
  const atteint = massesAtteignables(w);
  const okSite = (s: Site): boolean => atteint.has(landmass[s.y * T + s.x]);

  const nbTerrain = new Array<number>(16).fill(0);
  const nbDepot = new Array<number>(16).fill(0);
  let continent = 0;
  for (let i = 0; i < N; i++) {
    nbTerrain[terrain[i]]++;
    if (landmass[i] === 1) continent++;
    if (deposit[i] && atteint.has(landmass[i])) nbDepot[deposit[i]]++;
  }
  const depart = w.startY * T + w.startX;
  if (landmass[depart] !== 1 || terrain[depart] !== Terrain.Plaine) d.push('départ mal placé');
  if (continent < 0.55 * N) d.push('continent trop petit');
  const terre = N - nbTerrain[Terrain.Mer];
  if (terre < 0.62 * N || terre > 0.8 * N) d.push('part de terre hors limites');
  for (let t = 0; t <= Terrain.Fleuve; t++) if (nbTerrain[t] < 100) d.push(`terrain ${t} absent`);
  for (const [dep, min] of MINIMUM) if (nbDepot[dep] < min) d.push(`gisement ${dep} insuffisant`);

  // Abords du départ.
  const pres = new Array<number>(16).fill(0);
  for (let dy = -25; dy <= 25; dy++)
    for (let dx = -25; dx <= 25; dx++) if (dx * dx + dy * dy <= 625) pres[terrain[(w.startY + dy) * T + w.startX + dx]]++;
  for (const t of [Terrain.Foret, Terrain.Plaine, Terrain.Prairie, Terrain.Colline]) if (pres[t] < 20) d.push(`terrain ${t} absent du départ`);
  if (pres[Terrain.Lac] + pres[Terrain.Riviere] + pres[Terrain.Fleuve] + pres[Terrain.Mer] < 5) d.push("pas d'eau au départ");
  let mont = false;
  for (let dy = -59; dy <= 59 && !mont; dy++)
    for (let dx = -59; dx <= 59; dx++)
      if (dx * dx + dy * dy < 3600 && terrain[(w.startY + dy) * T + w.startX + dx] === Terrain.Montagne) mont = true;
  if (!mont) d.push('montagne trop loin du départ');

  // Les cinq gisements de base à moins de 80 cases, trois villages à moins de 40.
  const vus = new Set<number>();
  for (let dy = -79; dy <= 79; dy++)
    for (let dx = -79; dx <= 79; dx++) if (dx * dx + dy * dy < 6400) vus.add(deposit[(w.startY + dy) * T + w.startX + dx]);
  for (const g of [Deposit.Fer, Deposit.Charbon, Deposit.Argile, Deposit.Sel, Deposit.Pierre]) if (!vus.has(g)) d.push(`gisement ${g} loin du départ`);
  const voisins = sites.filter(
    (s) => s.kind === SiteKind.Village && (s.x - w.startX) * (s.x - w.startX) + (s.y - w.startY) * (s.y - w.startY) < 1600,
  );
  if (voisins.length < 3) d.push('villages trop loin du départ');

  // Lieux.
  const nb = (k: SiteKind): number => sites.filter((s) => s.kind === k).length;
  if (nb(SiteKind.Capitale) !== config.capitals) d.push('nombre de capitales');
  if (nb(SiteKind.Village) < config.villages) d.push('nombre de villages');
  if (nb(SiteKind.Camp) < config.camps) d.push('nombre de camps');
  if (!sites.filter((s) => s.kind === SiteKind.Capitale).every(okSite)) d.push('capitale inaccessible');
  if (sites.filter((s) => s.kind === SiteKind.Cratere && okSite(s)).length < 3) d.push('cratères inaccessibles');
  for (const s of sites) {
    if (s.guardRadius === 0) continue;
    const e = Math.sqrt((s.x - w.startX) * (s.x - w.startX) + (s.y - w.startY) * (s.y - w.startY));
    if (e - s.guardRadius < DISTANCE_SURE) d.push('zone gardée trop proche du départ');
  }
  return d;
}
