/**
 * Fabrication d'échantillons par calcul (aucun fichier son). Fonctions pures : elles rendent des
 * tableaux de nombres, testables sous Node, que la banque range ensuite dans des AudioBuffer.
 */
import type { Rng } from '../contracts';

export interface TimbreCorde {
  /** Temps d'extinction (s) à 220 Hz ; les notes aiguës s'éteignent plus vite. */
  t60: number;
  /** Douceur de l'attaque, 0 (ongle) à 1 (pouce). */
  douceur: number;
  /** Point de pincement le long de la corde (0..0.5). */
  position: number;
  /** Amortissement des aigus dans la boucle, 0..0.5. */
  amorti: number;
}

function normaliser(x: Float32Array<ArrayBuffer>, crete: number): Float32Array<ArrayBuffer> {
  let max = 0;
  for (const v of x) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < x.length; i++) x[i]! *= crete / max;
  return x;
}

/** Éteint doucement la fin, pour qu'aucun échantillon ne se termine par un clic. */
function fermer(x: Float32Array<ArrayBuffer>, n: number): Float32Array<ArrayBuffer> {
  const m = Math.min(n, x.length);
  for (let i = 0; i < m; i++) x[x.length - 1 - i]! *= i / m;
  return x;
}

/** Corde pincée (Karplus-Strong), accordée finement par un filtre passe-tout. */
export function cordePincee(freq: number, sr: number, duree: number, timbre: TimbreCorde, rng: Rng): Float32Array<ArrayBuffer> {
  const n = Math.floor(sr * duree);
  const y = new Float32Array(n);
  const periode = sr / freq;
  const s = timbre.amorti;
  const entier = Math.floor(periode - s - 0.2);
  const reste = periode - s - entier; // 0.2..1.2 : zone stable du passe-tout
  const c = (1 - reste) / (1 + reste);
  const t60 = timbre.t60 * (220 / freq) ** 0.45;
  const perte = 10 ** ((-3 * periode) / (sr * t60));

  // Excitation : une période de bruit adouci, peignée selon le point de pincement, sans composante continue.
  const exc = new Float32Array(entier);
  let lisse = 0;
  for (let tour = 0; tour < 2; tour++) for (let i = 0; i < entier; i++) {
    const brut = tour === 0 ? (exc[i] = rng() * 2 - 1) : exc[i]!;
    lisse += (brut - lisse) * (1 - timbre.douceur * 0.9);
    if (tour === 1) exc[i] = lisse;
  }
  const decal = Math.max(1, Math.floor(entier * timbre.position));
  const peigne = exc.map((v, i) => v - exc[(i + entier - decal) % entier]!);
  const moyenne = peigne.reduce((a, b) => a + b, 0) / entier;

  let xPrec = 0;
  let yPrec = 0;
  for (let i = 0; i < n; i++) {
    if (i < entier) {
      y[i] = peigne[i]! - moyenne;
      continue;
    }
    const a = y[i - entier]!;
    const b = i > entier ? y[i - entier - 1]! : 0;
    const x = perte * ((1 - s) * a + s * b);
    const sortie = c * x + xPrec - c * yPrec;
    xPrec = x;
    yPrec = sortie;
    y[i] = sortie;
  }
  const montee = Math.floor(sr * 0.002);
  for (let i = 0; i < montee; i++) y[i]! *= i / montee;
  return fermer(normaliser(y, 0.9), Math.floor(sr * 0.12));
}

export interface Partiel {
  f: number;
  amp: number;
  t60: number;
}

/** Somme de partiels amortis : cloches, pièces, lames, bois. */
export function partiels(sr: number, duree: number, liste: readonly Partiel[], montee: number, rng: Rng): Float32Array<ArrayBuffer> {
  const n = Math.floor(sr * duree);
  const y = new Float32Array(n);
  for (const p of liste) {
    if (p.f > sr * 0.45) continue;
    // Oscillateur par récurrence : bien plus rapide que Math.sin à chaque échantillon.
    const w = (2 * Math.PI * p.f) / sr;
    const r = 10 ** (-3 / (p.t60 * sr));
    const phase = rng() * Math.PI * 2;
    let a = p.amp * Math.sin(phase);
    let b = p.amp * Math.sin(phase - w) / r;
    const k1 = 2 * r * Math.cos(w);
    const k2 = r * r;
    for (let i = 0; i < n; i++) {
      y[i]! += a;
      const suite = k1 * a - k2 * b;
      b = a;
      a = suite;
    }
  }
  const m = Math.max(1, Math.floor(sr * montee));
  for (let i = 0; i < m && i < n; i++) y[i]! *= i / m;
  return fermer(normaliser(y, 0.9), Math.floor(sr * 0.05));
}

/** Peau frappée : son grave qui descend, plus un souffle de baguette ou de main. */
export function membrane(sr: number, duree: number, f0: number, f1: number, t60: number, souffle: number, rng: Rng): Float32Array<ArrayBuffer> {
  const n = Math.floor(sr * duree);
  const y = new Float32Array(n);
  let phase = 0;
  let bas = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    phase += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 28))) / sr;
    bas += (rng() * 2 - 1 - bas) * 0.18;
    const env = 10 ** ((-3 * t) / t60) * Math.min(1, t / 0.003);
    y[i] = env * (Math.sin(phase) + 0.35 * Math.sin(phase * 1.59) * Math.exp(-t * 14)) + souffle * bas * Math.exp(-t * 70) * Math.min(1, t / 0.0015);
  }
  return fermer(normaliser(y, 0.9), Math.floor(sr * 0.03));
}

/** Bruit blanc, bouclable. */
export function bruitBlanc(sr: number, duree: number, rng: Rng): Float32Array<ArrayBuffer> {
  return new Float32Array(Math.floor(sr * duree)).map(() => rng() * 2 - 1);
}

/** Réponse d'une petite salle de pierre : bruit amorti dont les aigus meurent plus vite, énergie unitaire. */
export function reponseSalle(sr: number, duree: number, rng: Rng): Float32Array<ArrayBuffer> {
  const n = Math.floor(sr * duree);
  const y = new Float32Array(n);
  const avant = Math.floor(sr * 0.012);
  let lisse = 0;
  let energie = 0;
  for (let i = avant; i < n; i++) {
    const u = (i - avant) / (n - avant);
    lisse += (rng() * 2 - 1 - lisse) * (0.55 - 0.43 * u);
    const v = lisse * 10 ** (-3 * u) * Math.min(1, (i - avant) / (sr * 0.006));
    y[i] = v;
    energie += v * v;
  }
  const g = 1 / Math.sqrt(energie || 1);
  for (let i = 0; i < n; i++) y[i]! *= g;
  return fermer(y, Math.floor(sr * 0.05));
}
