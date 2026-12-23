/** Échantillons calculés à la demande et gardés en mémoire pour un contexte audio donné. */
import { creerAlea } from './alea';
import { bruitBlanc, cordePincee, membrane, partiels, reponseSalle, type TimbreCorde } from './synthese';
import { frequence } from './theorie';

export type Corde = 'luth' | 'harpe' | 'psalterion';

const CORDES: Record<Corde, TimbreCorde & { duree: number }> = {
  luth: { t60: 2.6, douceur: 0.72, position: 0.22, amorti: 0.4, duree: 2 },
  harpe: { t60: 4.2, douceur: 0.86, position: 0.42, amorti: 0.3, duree: 2.8 },
  psalterion: { t60: 3.4, douceur: 0.6, position: 0.14, amorti: 0.24, duree: 2.2 },
};

export type Percussion = 'dum' | 'tac' | 'grelots' | 'tambour' | 'timbale' | 'bois' | 'pierre' | 'piece' | 'lame' | 'sabot';
type Onde = 'flute' | 'viele' | 'cordes' | 'bourdon';

/** Harmoniques relatives, donc sans aigu inutile ni repliement. */
const HARMONIQUES: Record<Onde, readonly number[]> = {
  flute: [1, 0.28, 0.12, 0.03],
  viele: [1, 0.75, 0.6, 0.34, 0.3, 0.16, 0.14, 0.08, 0.05, 0.03],
  cordes: [1, 0.55, 0.36, 0.24, 0.15, 0.1, 0.06, 0.03],
  bourdon: [1, 0.6, 0.35, 0.28, 0.12, 0.08],
};

export class Banque {
  private readonly tampons = new Map<string, AudioBuffer>();
  private readonly ondes = new Map<Onde, PeriodicWave>();
  private readonly rng = creerAlea(0x1a7e);

  constructor(readonly ctx: BaseAudioContext) {}

  private garder(cle: string, calcul: () => Float32Array<ArrayBuffer>): AudioBuffer {
    let b = this.tampons.get(cle);
    if (!b) {
      const x = calcul();
      b = this.ctx.createBuffer(1, x.length, this.ctx.sampleRate);
      b.copyToChannel(x, 0);
      this.tampons.set(cle, b);
    }
    return b;
  }

  /** Un échantillon tous les trois demi-tons ; l'écart restant (±1) se règle par la vitesse de lecture. */
  corde(corde: Corde, midi: number): { tampon: AudioBuffer; vitesse: number } {
    const racine = Math.round(midi / 3) * 3;
    const c = CORDES[corde];
    const tampon = this.garder(`${corde}${racine}`, () => cordePincee(frequence(racine), this.ctx.sampleRate, c.duree, c, this.rng));
    return { tampon, vitesse: 2 ** ((midi - racine) / 12) };
  }

  /** Cloche calculée une fois au ré 5, puis transposée. */
  cloche(midi: number): { tampon: AudioBuffer; vitesse: number } {
    const f = frequence(74);
    const tampon = this.garder('cloche', () =>
      partiels(this.ctx.sampleRate, 4, [
        { f: f * 0.5, amp: 0.5, t60: 5 }, { f, amp: 0.9, t60: 3.6 }, { f: f * 1.003, amp: 0.4, t60: 3.4 },
        { f: f * 1.19, amp: 0.3, t60: 2.4 }, { f: f * 1.5, amp: 0.22, t60: 2 }, { f: f * 2, amp: 0.32, t60: 1.6 },
        { f: f * 2.74, amp: 0.12, t60: 0.9 }, { f: f * 3.76, amp: 0.06, t60: 0.5 },
      ], 0.004, this.rng));
    return { tampon, vitesse: 2 ** ((midi - 74) / 12) };
  }

  percussion(p: Percussion): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const r = this.rng;
    return this.garder(p, () => {
      switch (p) {
        case 'dum': return membrane(sr, 0.45, 210, 128, 0.5, 0.25, r);
        case 'tac': return membrane(sr, 0.16, 460, 330, 0.12, 0.9, r);
        case 'grelots': {
          const f = [3100, 3650, 4300, 5100, 5900];
          return partiels(sr, 0.22, f.map((x) => ({ f: x * (0.97 + r() * 0.06), amp: 0.3 + r() * 0.3, t60: 0.16 + r() * 0.1 })), 0.006, r);
        }
        case 'tambour': return membrane(sr, 0.6, 180, 92, 0.6, 0.45, r);
        case 'timbale': return membrane(sr, 1.4, 118, 110, 1.6, 0.3, r); // accordée au la 2 (110 Hz)
        case 'bois': return partiels(sr, 0.2, [
          { f: 190, amp: 0.7, t60: 0.14 }, { f: 415, amp: 0.9, t60: 0.1 }, { f: 760, amp: 0.5, t60: 0.07 }, { f: 1310, amp: 0.25, t60: 0.04 }, { f: 2150, amp: 0.12, t60: 0.02 },
        ], 0.0015, r);
        case 'pierre': return partiels(sr, 0.14, [
          { f: 520, amp: 0.6, t60: 0.06 }, { f: 1130, amp: 0.6, t60: 0.05 }, { f: 1870, amp: 0.35, t60: 0.035 }, { f: 2900, amp: 0.15, t60: 0.02 },
        ], 0.0015, r);
        case 'piece': return partiels(sr, 0.5, [
          { f: 1760, amp: 0.5, t60: 0.32 }, { f: 2637, amp: 0.6, t60: 0.4 }, { f: 3530, amp: 0.3, t60: 0.24 }, { f: 4710, amp: 0.14, t60: 0.14 },
        ], 0.002, r);
        case 'lame': return partiels(sr, 0.6, [
          { f: 1130, amp: 0.4, t60: 0.3 }, { f: 1790, amp: 0.6, t60: 0.42 }, { f: 2460, amp: 0.5, t60: 0.36 }, { f: 2495, amp: 0.4, t60: 0.36 },
          { f: 3370, amp: 0.3, t60: 0.25 }, { f: 4480, amp: 0.15, t60: 0.15 },
        ], 0.0015, r);
        case 'sabot': return membrane(sr, 0.18, 260, 150, 0.13, 0.7, r);
      }
    });
  }

  bruit(): AudioBuffer {
    return this.garder('bruit', () => bruitBlanc(this.ctx.sampleRate, 1.5, this.rng));
  }

  salle(): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const g = reponseSalle(sr, 1.7, this.rng);
    const d = reponseSalle(sr, 1.7, this.rng);
    const b = this.ctx.createBuffer(2, g.length, sr);
    b.copyToChannel(g, 0);
    b.copyToChannel(d, 1);
    return b;
  }

  onde(nom: Onde): PeriodicWave {
    let o = this.ondes.get(nom);
    if (!o) {
      const h = HARMONIQUES[nom];
      const imag = new Float32Array(h.length + 1);
      h.forEach((v, i) => (imag[i + 1] = v));
      o = this.ctx.createPeriodicWave(new Float32Array(h.length + 1), imag);
      this.ondes.set(nom, o);
    }
    return o;
  }
}
