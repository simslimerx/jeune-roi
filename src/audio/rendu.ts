/** Rendu hors ligne d'une humeur ou d'un effet, pour mesurer niveaux et temps de calcul. Absent du jeu. */
import type { SfxName } from '../contracts';
import { creerAlea } from './alea';
import { jouerEffet } from './effets';
import { Couche, Graphe } from './graphe';
import type { Humeur } from './humeurs';
import { Pupitre } from './pupitre';

export interface Mesure {
  crete: number;
  rmsDb: number;
  /** Même niveau sans les graves sous 300 Hz : à peu près ce que rend un haut-parleur de téléphone. */
  rmsTelDb: number;
  /** Plus grand écart entre deux échantillons voisins : un clic se verrait ici. */
  saut: number;
  /** Énergie au-dessus d'environ 4 kHz, en % du total. */
  aigus: number;
  /** Part du temps presque silencieuse (tranches de 100 ms sous -50 dB), en %. */
  silence: number;
  /** Composante continue. */
  continu: number;
  calculMs: number;
}

/** Les effets partent après une demi-seconde : le compresseur met un instant à s'ouvrir dans un contexte neuf. */
export const DEPART = 0.5;

export async function rendre(quoi: Humeur | SfxName | 'rafale', secondes: number, options: { limiter?: boolean; graine?: number; sr?: number } = {}): Promise<{ tampon: AudioBuffer; mesure: Mesure }> {
  const sr = options.sr ?? 44100;
  const graine = options.graine ?? 7;
  const ctx = new OfflineAudioContext(2, Math.floor(secondes * sr), sr);
  const g = new Graphe(ctx, options.limiter ?? true);
  if (typeof quoi === 'object') {
    // Toute la partition est posée d'un coup : pas de plafond de voix à respecter ici, on passe par tranches.
    const c = new Couche(g, quoi, graine, 0, 0.5);
    const pas = 0.5;
    c.avancer(0, pas);
    for (let t = pas; t < secondes; t += pas) {
      const quand = t;
      void ctx.suspend(quand).then(() => {
        c.avancer(quand, quand + pas + 0.1);
        return ctx.resume();
      });
    }
  } else {
    const p = new Pupitre(g.banque, g.effets.sec, g.effets.envoi);
    const e = ctx.createGain();
    p.sortir(e, 0, 0.18);
    const rng = creerAlea(graine);
    if (quoi === 'rafale') for (let i = 0; i < 8; i++) jouerEffet(p, e, 'achat', DEPART + i * 0.09, 1, rng);
    else jouerEffet(p, e, quoi, DEPART, 1, rng);
  }
  const debut = performance.now();
  const tampon = await ctx.startRendering();
  return { tampon, mesure: mesurer(tampon, performance.now() - debut) };
}

export function mesurer(tampon: AudioBuffer, calculMs: number): Mesure {
  let crete = 0, somme = 0, saut = 0, haut = 0, moyenne = 0, tel = 0, calmes = 0, tranches = 0;
  const sr = tampon.sampleRate;
  const bloc = Math.floor(sr / 10);
  const kt = 1 - Math.exp((-2 * Math.PI * 200) / sr); // deux étages à 200 Hz : -3 dB vers 300 Hz
  const k = 1 - Math.exp((-2 * Math.PI * 4000) / sr);
  for (let c = 0; c < tampon.numberOfChannels; c++) {
    const x = tampon.getChannelData(c);
    let bas = 0, bas2 = 0, g1 = 0, g2 = 0, prec = 0, tranche = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i]!;
      crete = Math.max(crete, Math.abs(v));
      saut = Math.max(saut, Math.abs(v - prec));
      prec = v;
      somme += v * v;
      tranche += v * v;
      moyenne += v;
      bas += (v - bas) * k;
      bas2 += (bas - bas2) * k;
      haut += (v - bas2) ** 2;
      g1 += (v - g1) * kt;
      g2 += (v - g1 - g2) * kt;
      tel += (v - g1 - g2) ** 2;
      if ((i + 1) % bloc === 0) {
        tranches++;
        if (tranche / bloc < 1e-5) calmes++;
        tranche = 0;
      }
    }
  }
  const n = tampon.length * tampon.numberOfChannels;
  return {
    crete, saut, calculMs,
    rmsDb: 10 * Math.log10(somme / n + 1e-12),
    rmsTelDb: 10 * Math.log10(tel / n + 1e-12),
    aigus: (100 * haut) / (somme || 1),
    silence: (100 * calmes) / Math.max(1, tranches),
    continu: moyenne / n,
  };
}
