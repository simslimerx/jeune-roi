/** Lacs, rivières et fleuves : l'eau naît en montagne et descend toujours jusqu'à la mer. */
import { Terrain } from '../../../contracts';
import type { Rng } from '../../../contracts';
import type { Avance } from './monde';
import { Bruit, N, T, Tas, direction, entier, entre, melanger } from './outils';
import type { Relief, Terres } from './relief';

export interface Eaux {
  /** 0 (sec) ou Terrain.Lac, Riviere, Fleuve. */
  eau: Uint8Array;
  /** Altitude comblée : l'eau y descend sans jamais remonter jusqu'à la mer. */
  comble: Float32Array;
  nbFleuves: number;
}

export function construireEaux(alea: Rng, graine: number, t: Terres, r: Relief, avance: Avance): Eaux {
  const { terre, dMer } = t;
  const { alt, mont } = r;
  const eau = new Uint8Array(N);
  const lacs = creuserLacs(alea, graine, t, r, eau);

  // ── Comblement par priorité (priority-flood) depuis la mer ──
  const comble = new Float32Array(N);
  const vers = new Int32Array(N).fill(-1); // case aval
  const vu = new Uint8Array(N);
  const ordre = new Int32Array(N);
  let nOrdre = 0;
  const tas = new Tas(N);
  // Pente des cuvettes comblées : inégale, pour que l'eau y serpente au lieu de filer tout droit.
  const bp = new Bruit(melanger(graine, 42));
  const pente = (j: number): number => {
    const x = j % T;
    const y = (j - x) / T;
    const v = 0.5 + 0.9 * bp.val(x / 8.7, y / 8.7) + 0.45 * bp.val(x / 4.1 + 30, y / 4.1);
    return 2e-6 + (v > 0 ? 6e-5 * v * v : 0);
  };
  for (let i = 0; i < N; i++) {
    if (terre[i]) continue;
    vu[i] = 1;
    const x = i % T;
    const y = (i - x) / T;
    for (let k = 0; k < 8; k++) {
      const xx = x + VX[k];
      const yy = y + VY[k];
      if (xx < 0 || yy < 0 || xx >= T || yy >= T) continue;
      const j = yy * T + xx;
      if (terre[j] && !vu[j]) {
        vu[j] = 1;
        comble[j] = alt[j];
        vers[j] = i;
        tas.ajouter(alt[j], j);
      }
    }
  }
  // Une vallée peut sortir par un bord terrestre : un exutoire au plus par côté, au point le plus bas.
  for (let c = 0; c < 4; c++) {
    const garde = alea() < 0.45;
    let bas = -1;
    for (let k = 60; k < T - 60; k++) {
      const i = c === 0 ? k * T : c === 1 ? k * T + T - 1 : c === 2 ? k : (T - 1) * T + k;
      if (terre[i] && dMer[i] > 70 && (bas < 0 || alt[i] < alt[bas])) bas = i;
    }
    if (!garde || bas < 0 || vu[bas]) continue;
    vu[bas] = 1;
    comble[bas] = alt[bas];
    tas.ajouter(alt[bas], bas); // vers[bas] reste -1 : hors de la carte
  }
  while (tas.taille > 0) {
    const c = tas.retirer();
    ordre[nOrdre++] = c;
    const cadre = auCadre(c);
    for (let k = 0; k < 8; k++) {
      if (cadre && dehors(c, VX[k], VY[k])) continue;
      const j = c + VX[k] + VY[k] * T;
      if (vu[j]) continue;
      vu[j] = 1;
      comble[j] = Math.max(alt[j], comble[c] + pente(j));
      vers[j] = c;
      tas.ajouter(comble[j], j);
    }
  }
  avance(0.6);
  // Écoulement : plus forte pente sur la surface comblée.
  for (let n = 0; n < nOrdre; n++) {
    const c = ordre[n];
    if (!terre[vers[c]]) continue;
    let mieux = 0;
    const cadre = auCadre(c);
    for (let k = 0; k < 8; k++) {
      if (cadre && dehors(c, VX[k], VY[k])) continue;
      const j = c + VX[k] + VY[k] * T;
      const p = (comble[c] - comble[j]) * (k < 4 ? 1 : 0.7071);
      if (terre[j] && p > mieux) {
        mieux = p;
        vers[c] = j;
      }
    }
  }
  // Débit : pluie cumulée vers l'aval, plus forte en montagne.
  const debit = new Float32Array(N);
  for (let n = nOrdre - 1; n >= 0; n--) {
    const c = ordre[n];
    debit[c] += 1 + 5 * mont[c];
    if (terre[vers[c]]) debit[vers[c]] += debit[c];
  }

  avance(0.85);
  // ── Tracé des rivières depuis des sources ──
  const lit = new Uint8Array(N); // cases du réseau (axe)
  const aval = new Int32Array(N).fill(-1); // case suivante sur le réseau, -2 = mer
  const embouchures: number[] = [];
  const tracer = (source: number, mini: number): boolean => {
    const chemin: number[] = [];
    const mien = new Set<number>();
    let c = source;
    let joint = -2;
    for (;;) {
      chemin.push(c);
      mien.add(c);
      // Un cours existant tout proche et plus bas : on s'y jette (pas de rivières parallèles collées).
      let rejoint = -1;
      if (chemin.length > 3) {
        let bas = comble[c] + 1e-6;
        const x = c % T;
        const y = (c - x) / T;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dehors(c, dx, dy)) continue;
            const j = (y + dy) * T + x + dx;
            if (lit[j] && !mien.has(j) && comble[j] < bas) {
              bas = comble[j];
              rejoint = j;
            }
          }
        }
      }
      if (rejoint >= 0) {
        // Raccord en ligne droite, 2 cases au plus.
        const xr = rejoint % T;
        const yr = (rejoint - xr) / T;
        const mx = Math.round(((c % T) + xr) / 2);
        const my = Math.round((Math.floor(c / T) + yr) / 2);
        const m = my * T + mx;
        if (m !== c && m !== rejoint && !lit[m] && terre[m]) chemin.push(m);
        joint = rejoint;
        break;
      }
      const s = vers[c];
      if (!terre[s]) break;
      if (lit[s]) {
        joint = s;
        break;
      }
      c = s;
    }
    if (chemin.length < mini) return false;
    for (let k = 0; k < chemin.length; k++) {
      lit[chemin[k]] = 1;
      aval[chemin[k]] = k + 1 < chemin.length ? chemin[k + 1] : joint;
    }
    if (joint === -2) embouchures.push(chemin[chemin.length - 1]);
    return true;
  };

  // Sources en montagne, espacées. Les grandes chaînes donnent plusieurs rivières.
  const sources: number[] = [];
  const candidats: number[] = [];
  for (let i = 0; i < N; i++) if (mont[i] > 0.5 && mont[i] < 0.85 && dMer[i] > 9) candidats.push(i);
  for (let essai = 0; candidats.length && essai < 5000 && sources.length < 58; essai++) {
    const s = candidats[Math.floor(alea() * candidats.length)];
    const x = s % T;
    const y = (s - x) / T;
    const e = terre[s] === 2 ? 22 : 34;
    if (sources.every((o) => ((o % T) - x) * ((o % T) - x) + (Math.floor(o / T) - y) * (Math.floor(o / T) - y) > e * e)) sources.push(s);
  }
  // Les plus gros bassins d'abord : ils forment les troncs que les autres rejoignent.
  sources.sort((a, b) => comble[b] - comble[a] || a - b);
  for (const s of sources) tracer(s, terre[s] === 2 ? 10 : 26);
  // Chaque lac assez grand se déverse vers la mer.
  for (const l of lacs) if (l.r >= 7) tracer(l.centre, l.r + 4);

  // ── Fleuves : cours inférieur des plus grands bassins ──
  const tronc = (emb: number): number[] => {
    const ch = [emb];
    let c = emb;
    for (;;) {
      let mieux = -1;
      const x = c % T;
      const y = (c - x) / T;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dehors(c, dx, dy)) continue;
          const j = (y + dy) * T + x + dx;
          if (lit[j] && aval[j] === c && (mieux < 0 || debit[j] > debit[mieux])) mieux = j;
        }
      }
      if (mieux < 0) return ch;
      ch.push(mieux);
      c = mieux;
    }
  };
  const troncs = embouchures.map(tronc).filter((c) => terre[c[0]] === 1 && c.length >= 75);
  troncs.sort((a, b) => debit[b[0]] * b.length - debit[a[0]] * a.length || a[0] - b[0]);
  const voulus = Math.min(troncs.length, entier(alea, 7, 9));

  // Rivières : une case de large, reliées par les côtés (4 voisins).
  for (let i = 0; i < N; i++) {
    if (!lit[i]) continue;
    if (!eau[i]) eau[i] = Terrain.Riviere;
    const j = aval[i] === -2 ? vers[i] : aval[i];
    if (j < 0) continue; // sort de la carte
    const xi = i % T;
    const xj = j % T;
    const yi = (i - xi) / T;
    const yj = (j - xj) / T;
    if (xi !== xj && yi !== yj) {
      const a = yi * T + xj;
      const b = yj * T + xi;
      const c = terre[a] && (!terre[b] || comble[a] <= comble[b]) ? a : b;
      if (terre[c] && !eau[c]) eau[c] = Terrain.Riviere;
    }
  }
  for (let k = 0; k < voulus; k++) {
    const ch = troncs[k];
    const long = Math.min(ch.length - 25, Math.max(45, Math.floor(ch.length * entre(alea, 0.5, 0.66))));
    for (let n = 0; n < long; n++) {
      const c = ch[n];
      const peindre = (dx: number, dy: number): void => {
        if (dehors(c, dx, dy)) return;
        const j = c + dx + dy * T;
        if (terre[j] && eau[j] !== Terrain.Lac) eau[j] = Terrain.Fleuve;
      };
      // 2 cases de large, puis 3 en approchant de la mer.
      peindre(0, 0);
      peindre(1, 0);
      peindre(0, 1);
      peindre(1, 1);
      if (n < long * 0.55) {
        peindre(-1, 0);
        peindre(0, -1);
      }
      if (n < 5) {
        peindre(-1, -1);
        peindre(1, -1);
        peindre(-1, 1);
      }
    }
  }
  return { eau, comble, nbFleuves: voulus };
}

const auCadre = (c: number): boolean => c < T || c >= N - T || c % T === 0 || c % T === T - 1;
/** Le voisin (dx, dy) de la case c tombe-t-il hors de la carte ? */
function dehors(c: number, dx: number, dy: number): boolean {
  const x = (c % T) + dx;
  const y = Math.floor(c / T) + dy;
  return x < 0 || y < 0 || x >= T || y >= T;
}

const VX = [1, -1, 0, 0, 1, -1, 1, -1];
const VY = [0, 0, 1, -1, 1, 1, -1, -1];

/** Creuse des cuvettes aux rives irrégulières, dont une près du centre (eau douce pour le départ). */
function creuserLacs(alea: Rng, graine: number, t: Terres, r: Relief, eau: Uint8Array): { centre: number; r: number }[] {
  const { terre, dMer } = t;
  const { alt, mont } = r;
  const b = new Bruit(melanger(graine, 41));
  const lacs: { centre: number; r: number; x: number; y: number }[] = [];
  const poser = (x: number, y: number, ray: number, ecart: number): boolean => {
    const i = y * T + x;
    if (!terre[i] || dMer[i] < ray * 1.6 + 5 || mont[i] > 0.2) return false;
    for (const l of lacs) {
      const d = Math.sqrt((l.x - x) * (l.x - x) + (l.y - y) * (l.y - y));
      if (d < l.r + ray + ecart) return false;
    }
    const [ux, uy] = direction(alea);
    const etire = entre(alea, 1.05, 1.55);
    const dec = entre(alea, 0, 100);
    const ech = Math.max(4.5, ray * 0.7);
    const cases: number[] = [];
    let bas = 1e9;
    const R = Math.ceil(ray * 2);
    for (let yy = y - R; yy <= y + R; yy++) {
      for (let xx = x - R; xx <= x + R; xx++) {
        if (xx < 0 || yy < 0 || xx >= T || yy >= T) continue;
        const j = yy * T + xx;
        const u = ((xx - x) * ux + (yy - y) * uy) / etire;
        const v = (-(xx - x) * uy + (yy - y) * ux) * etire;
        const q = Math.sqrt(u * u + v * v) / ray + 1.15 * b.fbm(u / ech + dec, v / ech, 2);
        if (q < 0.95 && dMer[j] > 5 && mont[j] < 0.5) {
          cases.push(j);
          if (alt[j] < bas) bas = alt[j];
        }
      }
    }
    if (cases.length < ray * ray * 1.2) return false;
    for (const j of cases) {
      eau[j] = Terrain.Lac;
      alt[j] = Math.max(0.003, bas - 0.05);
    }
    lacs.push({ centre: cases[cases.length >> 1], r: ray, x, y });
    return true;
  };
  for (let essai = 0; essai < 200; essai++) {
    const [dx, dy] = direction(alea);
    const d = entre(alea, 20, 42);
    if (poser(Math.round(T / 2 + dx * d), Math.round(T / 2 + dy * d), entre(alea, 7, 10), 0)) break;
  }
  const poserAuHasard = (nb: number, ile: boolean, a: number, z: number, ecart: number): void => {
    let faits = 0;
    for (let essai = 0; essai < 2500 && faits < nb; essai++) {
      const x = entier(alea, 20, T - 21);
      const y = entier(alea, 20, T - 21);
      if (terre[y * T + x] !== (ile ? 2 : 1)) continue;
      if (poser(x, y, entre(alea, a, z), ecart)) faits++;
    }
  };
  poserAuHasard(3, false, 17, 25, 80);
  poserAuHasard(6, false, 9, 15, 45);
  poserAuHasard(8, false, 4, 7, 30);
  poserAuHasard(4, true, 3.5, 7, 25);
  return lacs;
}
