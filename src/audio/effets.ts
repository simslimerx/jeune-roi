/** Les vingt effets du jeu. Notes choisies dans ré-mi-sol-la-si-do, pour rester d'accord avec la musique. */
import type { Rng, SfxName } from '../contracts';
import { entre } from './alea';
import type { Percussion } from './banque';
import type { Instrument } from './humeurs';
import type { Pupitre } from './pupitre';

/** Équilibre entre effets : le quotidien reste discret, les grands moments portent. */
const NIVEAUX: Record<SfxName, number> = {
  clic: 0.34, achat: 0.34, 'achat-lot': 0.42, construction: 0.5, demolition: 0.6, amelioration: 1.1, recherche: 1.2,
  decouverte: 1.1, rang: 1.2, objectif: 1.35, erreur: 0.95, route: 0.5, village: 1.1, raid: 1.3,
  victoire: 1.25, defaite: 1.5, couronnement: 1.3, epee: 0.36, fleche: 0.55, charge: 0.75,
};

class Atelier {
  /** Sortie directe des bruitages. */
  private readonly entree: GainNode;

  constructor(private readonly p: Pupitre, private readonly t0: number, private readonly g: number, private readonly h: number, readonly rng: Rng, entree: GainNode) {
    this.entree = entree;
  }

  /** Percussion calculée, avec hauteur et force. */
  coup(p: Percussion, dt: number, force: number, hauteur = 1): void {
    const v = hauteur * this.h * entre(this.rng, 0.97, 1.03);
    this.p.echantillon(this.p.banque.percussion(p), v, this.t0 + dt, force * this.g, this.entree);
  }

  note(instr: Instrument, midi: number, dt: number, duree: number, force: number): void {
    this.p.jouer({ t: this.t0 + dt, duree, instr, midi, force: Math.min(1.2, force * this.g) });
  }

  /** Bruit filtré dont la fréquence glisse de f0 à f1. */
  souffle(dt: number, duree: number, type: BiquadFilterType, f0: number, f1: number, q: number, force: number, montee = 0.3): void {
    const { ctx, banque } = this.p;
    const t = this.t0 + dt;
    const s = ctx.createBufferSource();
    s.buffer = banque.bruit();
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0 * this.h, t);
    f.frequency.exponentialRampToValueAtTime(f1 * this.h, t + duree);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(force * this.g, t + duree * montee);
    g.gain.linearRampToValueAtTime(0, t + duree);
    s.connect(f).connect(g).connect(this.entree);
    this.p.lancer(s, t, t + duree + 0.01, g, this.rng() * 1.2);
  }
}

const EFFETS: Record<SfxName, (a: Atelier) => void> = {
  // Petit choc de bois, très bref.
  clic: (a) => a.coup('bois', 0, 0.7, 1.7),

  // Deux pièces qui se touchent.
  achat: (a) => {
    a.coup('piece', 0, 0.6, 0.9);
    a.coup('piece', 0.07, 0.75, 1.12);
  },

  // Une bourse versée sur la table.
  'achat-lot': (a) => {
    a.coup('dum', 0, 0.5, 1.2);
    let t = 0.02;
    for (let i = 0; i < 8; i++) {
      a.coup('piece', t, 0.65 - i * 0.055, entre(a.rng, 0.82, 1.2));
      t += entre(a.rng, 0.04, 0.08);
    }
  },

  // Trois coups de marteau, le dernier plus ferme.
  construction: (a) => {
    a.coup('bois', 0, 0.7);
    a.coup('bois', 0.16, 0.75, 1.04);
    a.coup('bois', 0.34, 1, 0.92);
    a.coup('dum', 0.34, 0.35, 0.9);
  },

  // Craquement, puis gravats qui retombent.
  demolition: (a) => {
    a.coup('bois', 0, 0.8, 0.7);
    a.coup('tambour', 0.05, 0.7, 0.9);
    a.souffle(0.03, 0.8, 'lowpass', 1500, 220, 0.6, 0.75, 0.08);
    for (let i = 0; i < 6; i++) a.coup(i % 2 ? 'pierre' : 'bois', 0.14 + i * entre(a.rng, 0.08, 0.11), 0.5 - i * 0.06, entre(a.rng, 0.6, 0.9));
  },

  // Harpe qui monte, une cloche douce au sommet.
  amelioration: (a) => {
    [62, 67, 69, 74].forEach((m, i) => a.note('harpe', m, i * 0.085, 0.5, 0.75));
    a.note('cloche', 81, 0.34, 1, 0.4);
  },

  // Plume qui gratte, puis deux notes d'idée.
  recherche: (a) => {
    for (let i = 0; i < 3; i++) a.souffle(i * 0.11, 0.09, 'bandpass', 2400 + i * 200, 3000, 1.6, 0.3, 0.4);
    a.note('psalterion', 69, 0.34, 0.4, 0.75);
    a.note('psalterion', 76, 0.47, 0.6, 0.75);
  },

  // Parchemin déroulé, puis carillon.
  decouverte: (a) => {
    a.souffle(0, 0.22, 'bandpass', 1500, 2800, 0.9, 0.3, 0.7);
    a.souffle(0.17, 0.26, 'bandpass', 2600, 1700, 0.9, 0.26, 0.3);
    [74, 79, 81, 86].forEach((m, i) => a.note('cloche', m, 0.34 + i * 0.15, 1, 0.5 + i * 0.04));
    a.note('harpe', 62, 0.34, 1, 0.6);
  },

  // Cors en quintes montantes, peau et cloche.
  rang: (a) => {
    a.note('cor', 57, 0, 0.26, 0.62);
    a.note('cor', 62, 0.3, 0.26, 0.68);
    a.note('cor', 69, 0.6, 1.3, 0.75);
    a.note('cor', 62, 0.6, 1.3, 0.5);
    a.note('timbale', 50, 0, 1, 0.5);
    a.note('timbale', 50, 0.6, 1, 0.8);
    a.note('cloche', 74, 0.6, 2, 0.6);
    a.note('cloche', 81, 0.85, 2, 0.4);
  },

  // Trois notes claires : c'est fait.
  objectif: (a) => {
    a.note('psalterion', 74, 0, 0.3, 0.75);
    a.note('psalterion', 79, 0.1, 0.3, 0.75);
    a.note('psalterion', 81, 0.2, 0.7, 0.85);
    a.note('cloche', 81, 0.2, 1, 0.35);
  },

  // Deux cordes graves étouffées qui descendent : un refus poli.
  erreur: (a) => {
    a.note('luth', 52, 0, 0.02, 0.85);
    a.note('luth', 48, 0.13, 0.02, 0.85);
    a.coup('tac', 0, 0.25, 0.7);
  },

  // Pavés posés et tassés.
  route: (a) => {
    a.souffle(0, 0.12, 'bandpass', 900, 600, 0.8, 0.35, 0.2);
    a.coup('pierre', 0.02, 0.75);
    a.coup('pierre', 0.14, 0.65, 0.85);
    a.coup('dum', 0.27, 0.65, 0.85);
    a.coup('pierre', 0.27, 0.4, 0.7);
  },

  // Cloche du village et trois notes de flûte.
  village: (a) => {
    a.note('cloche', 69, 0, 2, 0.6);
    a.note('cloche', 74, 0.5, 2, 0.5);
    a.note('flute', 74, 0.2, 0.22, 0.6);
    a.note('flute', 76, 0.45, 0.22, 0.65);
    a.note('flute', 81, 0.7, 0.7, 0.65);
  },

  // Cor d'alarme sur deux notes, tambour sourd.
  raid: (a) => {
    for (const t of [0, 0.95]) {
      a.note('cor', 55, t, 0.24, 0.75);
      a.note('cor', 60, t + 0.28, 0.5, 0.85);
      a.note('tambour', 48, t, 0.5, 0.7);
      a.note('tambour', 46, t + 0.28, 0.5, 0.6);
      a.note('tambour', 46, t + 0.56, 0.5, 0.45);
    }
  },

  // Fanfare brève à trois cors.
  victoire: (a) => {
    for (const [m, t, d, f] of [[62, 0, 0.2, 0.7], [62, 0.24, 0.12, 0.6], [67, 0.4, 0.3, 0.75], [69, 0.74, 0.3, 0.75], [74, 1.1, 1.5, 0.85], [69, 1.1, 1.5, 0.55], [62, 1.1, 1.5, 0.5]] as const) {
      a.note('cor', m, t, d, f);
    }
    a.note('timbale', 50, 0, 1, 0.7);
    a.note('timbale', 45, 0.74, 1, 0.55);
    a.note('timbale', 50, 1.1, 1, 0.9);
    a.note('cloche', 74, 1.1, 2, 0.6);
    a.note('cloche', 81, 1.35, 2, 0.45);
  },

  // Vièle qui descend, tambour voilé. Triste, jamais punitif.
  defaite: (a) => {
    a.note('viele', 69, 0, 0.6, 0.75);
    a.note('viele', 67, 0.65, 0.6, 0.7);
    a.note('viele', 64, 1.3, 0.55, 0.65);
    a.note('viele', 62, 1.9, 1, 0.6);
    a.note('viele', 57, 1.9, 1, 0.45);
    a.note('tambour', 43, 0, 0.6, 0.45);
    a.note('tambour', 43, 1.9, 0.6, 0.4);
  },

  // Volée de cloches, roulement de timbales, accord de cordes. Pas de cor : la fanfare de l'humeur s'en charge.
  couronnement: (a) => {
    for (let i = 0; i < 10; i++) a.note('timbale', 50, i * 0.085, 0.4, 0.2 + i * 0.05);
    a.note('timbale', 50, 0.9, 1.2, 0.9);
    [74, 81, 79, 76, 74, 81].forEach((m, i) => a.note('cloche', m, 0.9 + i * 0.36, 2, 0.6 - i * 0.04));
    for (const m of [50, 57, 62, 69]) a.note('nappe', m, 0.9, 2.6, 0.8);
  },

  // Deux lames qui se croisent.
  epee: (a) => {
    a.souffle(0, 0.09, 'bandpass', 1200, 3200, 1, 0.35, 0.8);
    a.coup('lame', 0.05, 0.85, entre(a.rng, 0.88, 1.08));
    a.coup('tac', 0.05, 0.35);
  },

  // Corde d'arc, sifflement, impact.
  fleche: (a) => {
    a.note('luth', 57, 0, 0.02, 0.5);
    a.souffle(0.03, 0.2, 'bandpass', 2300, 1100, 2.2, 0.75, 0.25);
    a.coup('bois', 0.23, 0.6, 1.15);
  },

  // Galop qui se rapproche.
  charge: (a) => {
    a.souffle(0, 1.7, 'lowpass', 160, 420, 0.7, 0.55, 0.75);
    let t = 0;
    for (let i = 0; i < 6; i++) {
      const f = 0.35 + i * 0.1;
      const pas = 0.095 - i * 0.004;
      a.coup('sabot', t, f * 0.7, 1.1);
      a.coup('sabot', t + pas, f * 0.75);
      a.coup('sabot', t + pas * 2, f, 0.85);
      t += pas * 3 + 0.02;
    }
  },
};

/** Joue un effet. `entree` est la sortie des bruitages, commune à tous les effets. */
export function jouerEffet(p: Pupitre, entree: GainNode, nom: SfxName, t: number, force: number, rng: Rng): void {
  // Hauteur des bruitages : ±4 %. Les notes d'instruments, elles, restent justes.
  EFFETS[nom](new Atelier(p, t, NIVEAUX[nom] * force, entre(rng, 0.96, 1.04), rng, entree));
}

export const NOMS_EFFETS = Object.keys(EFFETS) as SfxName[];
