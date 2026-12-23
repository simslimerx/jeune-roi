/** Classement des terres en grands ensembles, nettoyage, plages, choix du départ. */
import { Terrain } from '../../../contracts';
import type { Rng } from '../../../contracts';
import type { Avance } from './monde';
import { Bruit, MondeRefuse, N, T, distanceA, entre, melanger, seuilHaut } from './outils';
import type { Eaux } from './eaux';
import type { Relief, Terres } from './relief';

export function construireBiomes(graine: number, t: Terres, r: Relief, e: Eaux, avance: Avance): Uint8Array {
  const { terre, dMer } = t;
  const { mont } = r;
  const { eau } = e;
  const terrain = new Uint8Array(N);
  const mouille = new Uint8Array(N);
  for (let i = 0; i < N; i++) mouille[i] = !terre[i] || eau[i] ? 1 : 0;
  const dEau = distanceA(mouille);
  for (let i = 0; i < N; i++) mouille[i] = eau[i] ? 1 : 0;
  const dDouce = distanceA(mouille);

  const bh = new Bruit(melanger(graine, 51));
  const bf = new Bruit(melanger(graine, 52));
  const bc = new Bruit(melanger(graine, 53));
  const bm = new Bruit(melanger(graine, 54));
  const humide = new Float32Array(N);
  const foret = new Float32Array(N);
  const relief = new Float32Array(N);
  const marais = new Float32Array(N);
  for (let y = 0; y < T; y++) {
    if (y % 175 === 0) avance(0.15 + (0.6 * y) / T);
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      if (!terre[i]) continue;
      const pres = 10 / (10 + dEau[i]);
      humide[i] = bh.fbm(x / 150, y / 150, 4) + 0.12 * pres;
      foret[i] = bf.fbm(x / 72, y / 72, 4) + 0.45 * humide[i] + 0.25 * Math.min(0.4, mont[i]);
      // Le piémont entoure les chaînes ; quelques collines isolées ailleurs.
      relief[i] = 0.8 * Math.min(0.62, mont[i]) + 0.5 * bc.fbm(x / 58, y / 58, 4);
      const douce = 9 / (9 + dDouce[i]);
      const plat = mont[i] < 0.13 ? 0 : -1;
      const bas = 25 / (25 + dMer[i]);
      marais[i] = dMer[i] > 2 ? 0.9 * bm.fbm(x / 40, y / 40, 3) + 0.4 * humide[i] + 0.55 * douce + 0.25 * bas + plat : -2;
    }
  }
  const sec = (i: number): boolean => terre[i] !== 0 && eau[i] === 0;
  const sMont = seuilHaut(mont, sec, 0.105);
  const sColl = seuilHaut(relief, (i) => sec(i) && mont[i] < sMont, 0.155);
  const sMar = seuilHaut(marais, sec, 0.032);
  const autre = (i: number): boolean => sec(i) && mont[i] < sMont && relief[i] < sColl && marais[i] < sMar;
  const sFor = seuilHaut(foret, autre, 0.37);
  const sHum = seuilHaut(humide, (i) => autre(i) && foret[i] < sFor, 0.48);
  for (let i = 0; i < N; i++) {
    if (!terre[i]) continue;
    if (eau[i]) terrain[i] = eau[i];
    else if (mont[i] >= sMont) terrain[i] = Terrain.Montagne;
    else if (marais[i] >= sMar) terrain[i] = Terrain.Marais;
    else if (relief[i] >= sColl) terrain[i] = Terrain.Colline;
    else if (foret[i] >= sFor) terrain[i] = Terrain.Foret;
    else terrain[i] = humide[i] >= sHum ? Terrain.Prairie : Terrain.Plaine;
  }
  avance(0.9);
  lisser(terrain);
  lisser(terrain);
  absorberPetites(terrain, 26);
  return terrain;
}

const estEau = (t: number): boolean => t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Riviere || t === Terrain.Fleuve;

/** Filtre majoritaire 5×5 : bords de biomes propres, sans poussière. */
function lisser(terrain: Uint8Array): void {
  const avant = terrain.slice();
  const nb = new Int32Array(16);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      const t0 = avant[i];
      if (estEau(t0)) continue;
      if (x < 2 || y < 2 || x > T - 3 || y > T - 3) {
        // Bord terrestre : même filtre, sur les seules cases qui existent.
        nb.fill(0);
        for (let yy = Math.max(0, y - 2); yy <= Math.min(T - 1, y + 2); yy++)
          for (let xx = Math.max(0, x - 2); xx <= Math.min(T - 1, x + 2); xx++) nb[avant[yy * T + xx]]++;
        let m = t0;
        nb[t0]++;
        for (let k = Terrain.Plaine; k <= Terrain.Marais; k++) if (nb[k] > nb[m]) m = k;
        terrain[i] = m;
        continue;
      }
      // Intérieur d'un ensemble : rien à faire (cas de loin le plus fréquent).
      if (avant[i - 2] === t0 && avant[i + 2] === t0 && avant[i - 2 * T] === t0 && avant[i + 2 * T] === t0) continue;
      nb.fill(0);
      for (let dy = -2; dy <= 2; dy++) {
        const o = i + dy * T;
        nb[avant[o - 2]]++;
        nb[avant[o - 1]]++;
        nb[avant[o]]++;
        nb[avant[o + 1]]++;
        nb[avant[o + 2]]++;
      }
      let m = t0;
      nb[t0]++; // léger avantage au terrain en place
      for (let k = Terrain.Plaine; k <= Terrain.Marais; k++) if (nb[k] > nb[m]) m = k;
      terrain[i] = m;
    }
  }
}

/** Fond les régions minuscules dans leur voisinage dominant. */
function absorberPetites(terrain: Uint8Array, mini: number): void {
  const vu = new Uint8Array(N);
  const nb = new Int32Array(16);
  const file = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (vu[s] || estEau(terrain[s])) continue;
    const t0 = terrain[s];
    let long = 1;
    file[0] = s;
    vu[s] = 1;
    nb.fill(0);
    for (let k = 0; k < long; k++) {
      const c = file[k];
      const x = c % T;
      for (let d = 0; d < 4; d++) {
        const j = d === 0 ? (x > 0 ? c - 1 : -1) : d === 1 ? (x < T - 1 ? c + 1 : -1) : d === 2 ? c - T : c + T;
        if (j < 0 || j >= N) continue;
        if (terrain[j] === t0) {
          if (!vu[j]) {
            vu[j] = 1;
            file[long++] = j;
          }
        } else if (!estEau(terrain[j])) nb[terrain[j]]++;
      }
    }
    if (long >= mini) continue;
    let m = -1;
    for (let k = Terrain.Plaine; k <= Terrain.Marais; k++) if (nb[k] > 0 && (m < 0 || nb[k] > nb[m])) m = k;
    if (m >= 0) for (let k = 0; k < long; k++) terrain[file[k]] = m;
  }
}

/** Plages : toute terre sèche qui touche la mer (8 voisins). */
export function poserPlages(terrain: Uint8Array): void {
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const i = y * T + x;
      if (estEau(terrain[i])) continue;
      if (x === 0 || y === 0 || x === T - 1 || y === T - 1) {
        for (let yy = Math.max(0, y - 1); yy <= Math.min(T - 1, y + 1); yy++)
          for (let xx = Math.max(0, x - 1); xx <= Math.min(T - 1, x + 1); xx++) if (terrain[yy * T + xx] === Terrain.Mer) terrain[i] = Terrain.Cote;
        continue;
      }
      if (
        !terrain[i - 1] || !terrain[i + 1] || !terrain[i - T] || !terrain[i + T] ||
        !terrain[i - T - 1] || !terrain[i - T + 1] || !terrain[i + T - 1] || !terrain[i + T + 1]
      ) terrain[i] = Terrain.Cote;
    }
  }
}

/** Besoins du départ : nombre minimal de cases de chaque terrain dans un rayon de 25. */
export const RAYON_DEPART = 25;
const BESOINS: [Terrain, number][] = [
  [Terrain.Foret, 90],
  [Terrain.Plaine, 220],
  [Terrain.Prairie, 90],
  [Terrain.Colline, 60],
];

/** Choisit la case du château, et retouche au besoin les abords (bosquet, pré, butte manquants). */
export function choisirDepart(alea: Rng, terrain: Uint8Array): [number, number] {
  const m = new Uint8Array(N);
  for (let i = 0; i < N; i++) m[i] = terrain[i] === Terrain.Montagne ? 1 : 0;
  const dMont = distanceA(m);
  const nb = new Int32Array(16);
  const compter = (x: number, y: number): void => {
    nb.fill(0);
    for (let dy = -24; dy <= 24; dy++)
      for (let dx = -24; dx <= 24; dx++) if (dx * dx + dy * dy <= 24 * 24) nb[terrain[(y + dy) * T + x + dx]]++;
  };
  let mieux = -1e9;
  let bx = -1;
  let by = -1;
  for (let y = T / 2 - 66; y <= T / 2 + 66; y += 3) {
    for (let x = T / 2 - 66; x <= T / 2 + 66; x += 3) {
      const i = y * T + x;
      const d = Math.sqrt((x - T / 2) * (x - T / 2) + (y - T / 2) * (y - T / 2));
      const pre = terrain[i] === Terrain.Prairie; // à défaut de plaine : la clairière y sera défrichée
      if (d > 66 || (terrain[i] !== Terrain.Plaine && !pre) || dMont[i] > 55 || dMont[i] < 9) continue;
      let ok = true;
      for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) if (estEau(terrain[i + dy * T + dx])) ok = false;
      if (!ok) continue;
      compter(x, y);
      const eau = nb[Terrain.Lac] + nb[Terrain.Riviere] + nb[Terrain.Fleuve] + nb[Terrain.Mer];
      if (eau < 10) continue;
      let s = -d / 40 - (pre ? 2.5 : 0) - nb[Terrain.Marais] / 150 - nb[Terrain.Montagne] / 500;
      for (const [te, min] of BESOINS) s += nb[te] >= min ? 3 : (3 * nb[te]) / min - 1;
      if (s > mieux) {
        mieux = s;
        bx = x;
        by = y;
      }
    }
  }
  if (bx < 0) throw new MondeRefuse('aucun départ convenable');

  // Il manque un terrain : on en peint un petit ensemble à 14-18 cases, là où la plaine domine.
  compter(bx, by);
  const manques = BESOINS.filter(([te, min]) => nb[te] < min).map(([te]) => te);
  const b = new Bruit(melanger(bx, by));
  for (const te of manques) {
    let fx = bx;
    let fy = by;
    let score = -1;
    for (let essai = 0; essai < 160; essai++) {
      const x = Math.round(bx + entre(alea, -17, 17));
      const y = Math.round(by + entre(alea, -17, 17));
      const d2 = (x - bx) * (x - bx) + (y - by) * (y - by);
      if (d2 < 13 * 13 || d2 > 17 * 17) continue;
      let s = 0;
      for (let dy = -6; dy <= 6; dy++)
        for (let dx = -6; dx <= 6; dx++) {
          const q = terrain[(y + dy) * T + x + dx];
          if (q === te) s += 3;
          else if (!manques.includes(q) && !estEau(q) && (q !== Terrain.Plaine || nb[Terrain.Plaine] > 400)) s++;
        }
      if (s > score) {
        score = s;
        fx = x;
        fy = y;
      }
    }
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -12; dx <= 12; dx++) {
        const x = fx + dx;
        const y = fy + dy;
        const i = y * T + x;
        const q = Math.sqrt(dx * dx + dy * dy) / 8 + 0.9 * b.fbm(x / 9, y / 9 + te * 7, 2);
        const loin = (x - bx) * (x - bx) + (y - by) * (y - by) > 5 * 5;
        if (q < 0.95 && loin && !estEau(terrain[i]) && !manques.some((a) => a !== te && terrain[i] === a)) terrain[i] = te;
      }
    }
  }
  // Clairière du château.
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) terrain[(by + dy) * T + bx + dx] = Terrain.Plaine;
  return [bx, by];
}
