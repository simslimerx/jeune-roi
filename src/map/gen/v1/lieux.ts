/** Placement des lieux : capitales, forts, camps, cratères, villages, légendes, trésors. */
import { Deposit, SiteKind, Terrain } from '../../../contracts';
import type { Rng, Site, WorldConfig } from '../../../contracts';
import { MondeRefuse, N, T, borner, entier, entre } from './outils';

export interface Lieux {
  sites: Site[];
  siteAt: Int16Array;
  guardOf: Int16Array;
}

/** Aucune zone gardée à moins de 30 cases du départ. */
export const DISTANCE_SURE = 30;

export const estSolide = (t: number): boolean =>
  t !== Terrain.Mer && t !== Terrain.Lac && t !== Terrain.Riviere && t !== Terrain.Fleuve;
/** Terrain où l'on pose une place forte ou un village. */
export const estHabitable = (t: number): boolean =>
  t === Terrain.Plaine || t === Terrain.Prairie || t === Terrain.Foret || t === Terrain.Colline || t === Terrain.Cote;

/** Difficulté 1..10 selon la distance au départ. */
export const rangDe = (d: number): number => borner(1 + Math.floor((d - 45) / 30), 1, 10);

/** Inscrit la zone gardée d'un lieu : toutes les cases du disque, sauf la Mer (jamais achetable). */
export function marquerGarde(guardOf: Int16Array, terrain: Uint8Array, s: Pick<Site, 'id' | 'x' | 'y' | 'guardRadius'>): void {
  const r = s.guardRadius;
  for (let y = Math.max(0, s.y - r); y <= Math.min(T - 1, s.y + r); y++) {
    for (let x = Math.max(0, s.x - r); x <= Math.min(T - 1, s.x + r); x++) {
      if ((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) > r * r) continue;
      const i = y * T + x;
      if (terrain[i] !== Terrain.Mer) guardOf[i] = s.id;
    }
  }
}

/** Part du disque (dans la carte) qui appartient à la même masse de terre que son centre. */
export function partTerre(landmass: Uint16Array, x: number, y: number, r: number): number {
  const lm = landmass[y * T + x];
  let n = 0;
  let t = 0;
  for (let dy = -r; dy <= r; dy += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      if (dx * dx + dy * dy > r * r) continue;
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= T || yy >= T) continue;
      t++;
      if (landmass[yy * T + xx] === lm) n++;
    }
  }
  return n / t;
}

export function placerLieux(
  alea: Rng, config: WorldConfig, terrain: Uint8Array, depot: Uint8Array, landmass: Uint16Array, tailles: number[], sx: number, sy: number,
): Lieux {
  const sites: Site[] = [];
  const siteAt = new Int16Array(N).fill(-1);
  const guardOf = new Int16Array(N).fill(-1);
  const gardes: Site[] = [];
  const dist = (x: number, y: number): number => Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy));

  // Cases utilisables, par masse de terre.
  const solides: number[] = [];
  const habitables: number[] = [];
  const parIle: number[][] = tailles.map(() => []);
  const continent: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!estSolide(terrain[i])) continue;
    solides.push(i);
    if (!estHabitable(terrain[i])) continue;
    habitables.push(i);
    if (landmass[i] === 1) continent.push(i);
    else parIle[landmass[i]].push(i);
  }
  const auHasard = (l: number[]): number => l[Math.floor(alea() * l.length)];

  const ajouter = (kind: SiteKind, x: number, y: number, guardRadius: number, realm: number, legendId: number): Site => {
    const i = y * T + x;
    const s: Site = {
      id: sites.length, kind, x, y, guardRadius, tier: rangDe(dist(x, y)), island: landmass[i] >= 2, realm, legendId, era: 0,
    };
    sites.push(s);
    siteAt[i] = s.id;
    if (guardRadius > 0) {
      gardes.push(s);
      marquerGarde(guardOf, terrain, s);
      depot[i] = Deposit.Aucun; // la place forte occupe la case
    }
    return s;
  };
  /** Écart entre deux zones gardées (bord à bord) ; négatif = chevauchement. */
  const jeu = (x: number, y: number, r: number, liste: { x: number; y: number; guardRadius: number }[]): number => {
    let m = 1e9;
    for (const g of liste) {
      const d = Math.sqrt((g.x - x) * (g.x - x) + (g.y - y) * (g.y - y)) - g.guardRadius - r;
      if (d < m) m = d;
    }
    return m;
  };

  // ── 1. Capitales ──
  const nbCap = config.capitals;
  const rCap = nbCap <= 8 ? 10 : nbCap <= 14 ? 9 : 8;
  const caps: { x: number; y: number; guardRadius: number }[] = [];
  const grandesIles: number[] = [];
  for (let lm = 2; lm < tailles.length; lm++) if (tailles[lm] >= 700) grandesIles.push(lm);
  const nbIle = nbCap >= 2 ? Math.max(1, Math.min(Math.floor(nbCap / 5), grandesIles.length)) : 0;
  if (nbIle > 0 && grandesIles.length === 0) throw new MondeRefuse('aucune île assez grande pour une capitale');
  for (let k = 0; k < nbIle; k++) {
    // Une île différente à chaque fois, les plus grandes d'abord (avec un peu de hasard).
    const lm = grandesIles.splice(Math.floor(alea() * Math.min(3, grandesIles.length)), 1)[0];
    let mieux = -1;
    let bx = 0;
    let by = 0;
    for (let essai = 0; essai < 250; essai++) {
      const c = auHasard(parIle[lm]);
      const x = c % T;
      const y = (c - x) / T;
      if (dist(x, y) - rCap < DISTANCE_SURE + 20) continue;
      if (jeu(x, y, rCap, caps) < 20) continue;
      const p = partTerre(landmass, x, y, rCap);
      if (p > mieux) {
        mieux = p;
        bx = x;
        by = y;
      }
    }
    if (mieux < 0.5) throw new MondeRefuse('capitale insulaire impossible');
    caps.push({ x: bx, y: by, guardRadius: rCap });
  }
  {
    let ecart = 0.98 * Math.sqrt(continent.length / Math.max(1, nbCap - nbIle));
    const minDepart = nbCap <= 10 ? 105 : 85;
    for (let essai = 0; caps.length < nbCap; essai++) {
      if (essai > 20000) throw new MondeRefuse('capitales impossibles à placer');
      if (essai % 60 === 59) ecart *= 0.97;
      const c = auHasard(continent);
      const x = c % T;
      const y = (c - x) / T;
      const d = dist(x, y);
      if (d < Math.min(minDepart, Math.max(ecart, 60)) || (nbCap === 1 && (d < 170 || d > 260))) continue;
      if (x < rCap || y < rCap || x > T - 1 - rCap || y > T - 1 - rCap) continue;
      if (jeu(x, y, rCap, caps) < Math.max(4, ecart - 2 * rCap)) continue;
      if (partTerre(landmass, x, y, rCap) < 0.8) continue;
      caps.push({ x, y, guardRadius: rCap });
    }
  }
  // Rang des royaumes : du plus proche au plus lointain.
  caps.sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y) || a.x - b.x);
  caps.forEach((c, k) => ajouter(SiteKind.Capitale, c.x, c.y, rCap, k, -1));

  const royaume = (x: number, y: number): number => {
    let m = 0;
    let bd = 1e12;
    caps.forEach((c, k) => {
      const d = (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y);
      if (d < bd) {
        bd = d;
        m = k;
      }
    });
    return m;
  };

  // ── 2. Forts : 3 à 4 par capitale (6 à 45 en tout), en couronne autour de la leur ──
  const nbForts = borner(Math.round(nbCap * 3.75), 6, 45);
  const quota = caps.map((_, k) => Math.floor(nbForts / nbCap) + (k < nbForts % nbCap ? 1 : 0));
  let forts = 0;
  const poserFort = (k: number, dMax: number, essais: number): boolean => {
    const c = caps[k];
    const lm = landmass[c.y * T + c.x];
    for (let e = 0; e < essais; e++) {
      const x = Math.round(c.x + entre(alea, -dMax, dMax));
      const y = Math.round(c.y + entre(alea, -dMax, dMax));
      if (x < 8 || y < 8 || x > T - 9 || y > T - 9) continue;
      const i = y * T + x;
      const r = entier(alea, 5, 6);
      // Un fort peut se dresser en montagne ; les forts d'une capitale insulaire restent sur son île au début.
      if (!estSolide(terrain[i]) || terrain[i] === Terrain.Marais || (e < essais / 2 && landmass[i] !== lm)) continue;
      if (dist(x, y) - r < DISTANCE_SURE + 12 || royaume(x, y) !== k) continue;
      if (jeu(x, y, r, gardes) < (e < essais / 2 ? 9 : 3) || partTerre(landmass, x, y, r) < 0.7) continue;
      ajouter(SiteKind.Fort, x, y, r, k, -1);
      forts++;
      return true;
    }
    return false;
  };
  for (let k = 0; k < nbCap; k++) for (let n = 0; n < quota[k]; n++) if (!poserFort(k, 62, 260)) break;
  for (let essai = 0; forts < nbForts && essai < 300; essai++) poserFort(Math.floor(alea() * nbCap), 110, 60);
  if (forts < Math.min(nbForts, 6) || forts < nbForts * 0.8) throw new MondeRefuse('forts impossibles à placer');

  // ── 3. Camps ──
  let camps = 0;
  if (config.camps > 0) {
    // Un premier camp facile, à 35-55 cases du départ.
    for (let essai = 0; essai < 3000 && camps === 0; essai++) {
      const x = Math.round(sx + entre(alea, -52, 52));
      const y = Math.round(sy + entre(alea, -52, 52));
      const d = dist(x, y);
      const i = y * T + x;
      if (d < 38 || d > 52 || landmass[i] !== 1 || !estHabitable(terrain[i]) || jeu(x, y, 3, gardes) < 2) continue;
      ajouter(SiteKind.Camp, x, y, 3, -1, -1);
      camps++;
    }
    if (camps === 0) throw new MondeRefuse('pas de premier camp');
    let ecart = 0.8 * Math.sqrt(habitables.length / config.camps);
    for (let essai = 0; camps < config.camps && essai < 60000; essai++) {
      if (essai % 150 === 149) ecart *= 0.95;
      const c = auHasard(habitables);
      const x = c % T;
      const y = (c - x) / T;
      const r = alea() < 0.55 ? 3 : 4;
      if (dist(x, y) - r < DISTANCE_SURE + 8 || tailles[landmass[c]] < 200) continue;
      if (jeu(x, y, r, gardes) < 2) continue;
      const e2 = ecart * ecart;
      if (gardes.some((g) => g.kind === SiteKind.Camp && (g.x - x) * (g.x - x) + (g.y - y) * (g.y - y) < e2)) continue;
      ajouter(SiteKind.Camp, x, y, r, -1, -1);
      camps++;
    }
  }

  // ── 4. Cratères : dans une zone gardée lointaine ou sur une île reculée ──
  const nbCrat = entier(alea, 5, 8);
  const crat: Site[] = [];
  const poserCratere = (i: number): boolean => {
    const x = i % T;
    const y = (i - x) / T;
    if (!estSolide(terrain[i]) || terrain[i] === Terrain.Cote || siteAt[i] !== -1) return false;
    if (crat.some((c) => (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < 60 * 60)) return false;
    crat.push(ajouter(SiteKind.Cratere, x, y, 0, -1, crat.length));
    depot[i] = Deposit.Celeste;
    return true;
  };
  const reculees: number[] = [];
  for (let lm = 2; lm < tailles.length; lm++) {
    const l = parIle[lm];
    if (tailles[lm] >= 90 && l.length > 0 && l.every((i) => dist(i % T, Math.floor(i / T)) > 210)) reculees.push(lm);
  }
  const nbCratIle = Math.min(reculees.length, Math.max(2, Math.floor(nbCrat / 2)));
  for (let k = 0; k < nbCratIle; k++) {
    const lm = reculees.splice(Math.floor(alea() * reculees.length), 1)[0];
    for (let e = 0; e < 60; e++) if (poserCratere(auHasard(parIle[lm]))) break;
  }
  for (let essai = 0; crat.length < nbCrat && essai < 4000; essai++) {
    const fortes = gardes.filter((g) => g.kind !== SiteKind.Camp && dist(g.x, g.y) > (essai < 2000 ? 170 : 120));
    if (fortes.length === 0) continue;
    const g = fortes[Math.floor(alea() * fortes.length)];
    const dx = entier(alea, -(g.guardRadius - 2), g.guardRadius - 2);
    const dy = entier(alea, -(g.guardRadius - 2), g.guardRadius - 2);
    const d2 = dx * dx + dy * dy;
    if (d2 < 5 || d2 > (g.guardRadius - 1) * (g.guardRadius - 1)) continue;
    const x = g.x + dx;
    const y = g.y + dy;
    if (x < 1 || y < 1 || x > T - 2 || y > T - 2 || landmass[y * T + x] === 0) continue;
    poserCratere(y * T + x);
  }
  if (crat.length < 5) throw new MondeRefuse('cratères impossibles à placer');

  // ── 5. Lieux libres : villages, légendes, trésors (grille de proximité) ──
  const CEL = 8;
  const GL = Math.ceil(T / CEL);
  const grille: number[][] = [];
  for (let k = 0; k < GL * GL; k++) grille.push([]);
  const ranger = (s: Site): void => void grille[Math.floor(s.y / CEL) * GL + Math.floor(s.x / CEL)].push(s.id);
  sites.forEach(ranger);
  /** Vrai si aucun lieu à moins de `tous`, ni aucun lieu du même type à moins de `meme`. */
  const degage = (x: number, y: number, tous: number, kind: SiteKind, meme: number): boolean => {
    const m = Math.max(tous, meme);
    const x0 = Math.max(0, Math.floor((x - m) / CEL));
    const x1 = Math.min(GL - 1, Math.floor((x + m) / CEL));
    const y0 = Math.max(0, Math.floor((y - m) / CEL));
    const y1 = Math.min(GL - 1, Math.floor((y + m) / CEL));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        for (const id of grille[gy * GL + gx]) {
          const s = sites[id];
          const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
          if (d2 < tous * tous || (s.kind === kind && d2 < meme * meme)) return false;
        }
      }
    }
    return true;
  };
  const poserLibre = (kind: SiteKind, i: number, tous: number, meme: number, legendId: number, minDepart: number): boolean => {
    const x = i % T;
    const y = (i - x) / T;
    if (siteAt[i] !== -1 || guardOf[i] !== -1 || depot[i] !== 0 || dist(x, y) < minDepart) return false;
    if (!degage(x, y, tous, kind, meme)) return false;
    ranger(ajouter(kind, x, y, 0, -1, legendId));
    return true;
  };

  // Légendes d'abord (elles choisissent leur place), puis trésors, puis villages.
  {
    let n = 0;
    let ecart = 95;
    for (let essai = 0; n < 20; essai++) {
      if (essai > 40000) throw new MondeRefuse('légendes impossibles à placer');
      if (essai % 100 === 99) ecart *= 0.95;
      if (poserLibre(SiteKind.Legende, auHasard(solides), 5, ecart, n, n === 0 ? 30 : 45)) n++;
    }
  }
  {
    const total = entier(alea, 14, 16);
    const iles: number[] = [];
    for (let lm = 2; lm < tailles.length; lm++) if (tailles[lm] >= 30 && parIle[lm].length > 0) iles.push(lm);
    let n = 0;
    const surIles = Math.min(11, iles.length * 2);
    for (let essai = 0; essai < 600 && n < surIles && iles.length > 0; essai++) {
      const lm = iles[(n + (essai > 300 ? essai : 0)) % iles.length];
      if (poserLibre(SiteKind.Tresor, auHasard(parIle[lm]), 3, 14, -1, 60)) n++;
    }
    for (let essai = 0; essai < 8000 && n < total; essai++) {
      if (poserLibre(SiteKind.Tresor, auHasard(continent), 5, 60, -1, 70)) n++;
    }
  }
  {
    const but = config.villages;
    let n = 0;
    // Deux ou trois voisins proches du départ : il y a toujours un premier but, même avec peu de villages.
    for (let essai = 0; essai < 4000 && n < 3; essai++) {
      const x = Math.round(sx + entre(alea, -34, 34));
      const y = Math.round(sy + entre(alea, -34, 34));
      const d = dist(x, y);
      if (d < 11 + n * 6 || d > 18 + n * 8) continue;
      const i = y * T + x;
      if (landmass[i] === 1 && estHabitable(terrain[i]) && poserLibre(SiteKind.Village, i, 4, 13, -1, 9)) n++;
    }
    // Chaque île assez grande a son village.
    const quotaIles = Math.floor(but / 5);
    let k = 0;
    for (let lm = 2; lm < tailles.length && k < quotaIles; lm++) {
      if (tailles[lm] < 200 || parIle[lm].length === 0) continue;
      for (let e = 0; e < 80; e++) {
        if (poserLibre(SiteKind.Village, auHasard(parIle[lm]), 3, 6, -1, 9)) {
          n++;
          k++;
          break;
        }
      }
    }
    let ecart = 0.86 * Math.sqrt(habitables.length / but);
    for (let essai = 0; n < but && essai < 200000; essai++) {
      if (essai % (but * 3) === but * 3 - 1) ecart *= 0.94;
      if (poserLibre(SiteKind.Village, auHasard(habitables), Math.min(4, ecart), ecart, -1, 9)) n++;
    }
  }
  return { sites, siteAt, guardOf };
}
