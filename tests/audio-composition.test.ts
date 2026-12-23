import { describe, expect, it } from 'vitest';
import type { Rank } from '../src/contracts';
import { creerAlea } from '../src/audio/alea';
import { creerCompositeur, type Bloc } from '../src/audio/composition';
import type { Humeur, Instrument } from '../src/audio/humeurs';
import { RANGS } from '../src/audio/humeurs';
import { Planificateur } from '../src/audio/planificateur';
import { cordePincee, partiels, reponseSalle } from '../src/audio/synthese';
import { MODES, PROGRESSIONS, frequence, midiDeDegre, plusProcheDansAccord, type Mode } from '../src/audio/theorie';

const HUMEURS: Humeur[] = [
  ...[0, 1, 2, 3, 4, 5, 6].map((r): Humeur => ({ kind: 'rang', rank: r as Rank })),
  { kind: 'bataille' },
  { kind: 'couronnement' },
];
const SANS_HAUTEUR = new Set<Instrument>(['tambourin', 'tambour']);

function blocs(h: Humeur, graine: number, secondes: number): Bloc[] {
  const c = creerCompositeur(h, graine)!;
  const sortie: Bloc[] = [];
  for (let t = 0; t < secondes; ) {
    const b = c.suivant();
    sortie.push(b);
    t += b.duree;
  }
  return sortie;
}
const instruments = (h: Humeur, s = 1200) => new Set(blocs(h, 5, s).flatMap((b) => b.notes.map((n) => n.instr)));

describe('théorie', () => {
  it('les degrés montent sur la gamme, octaves et négatifs compris', () => {
    expect([0, 1, 2, 7, -1].map((d) => midiDeDegre(50, 'dorien', d))).toEqual([50, 52, 53, 62, 48]);
    expect(frequence(69)).toBe(440);
  });
  it('aucun accord des progressions n’a une quinte diminuée, hors phrygien', () => {
    for (const mode of ['dorien', 'mixolydien', 'eolien', 'ionien'] as Mode[])
      for (const suite of Object.values(PROGRESSIONS[mode]).flat())
        for (const d of suite) expect(midiDeDegre(0, mode, d + 4) - midiDeDegre(0, mode, d)).toBe(7);
  });
  it('trouve la note d’accord la plus proche', () => {
    expect(plusProcheDansAccord(4, 0)).toBe(4);
    expect([2, 4]).toContain(plusProcheDansAccord(3, 0));
    expect(plusProcheDansAccord(-1, 0)).toBe(0);
  });
});

describe('composition', () => {
  it('est déterministe par graine et change avec elle', () => {
    for (const h of HUMEURS) {
      expect(blocs(h, 42, 300)).toEqual(blocs(h, 42, 300));
      expect(blocs(h, 42, 300)).not.toEqual(blocs(h, 43, 300));
    }
  });

  it('donne des notes valides, triées, sans aigu perçant', () => {
    for (const h of HUMEURS) for (let g = 0; g < 8; g++) for (const b of blocs(h, g, 900)) {
      expect(b.duree).toBeGreaterThan(1);
      b.notes.forEach((n, i) => {
        expect(n.t).toBeGreaterThanOrEqual(i ? b.notes[i - 1]!.t : 0);
        expect(n.t).toBeLessThan(b.duree);
        expect(n.duree).toBeGreaterThan(0);
        expect(n.force).toBeGreaterThan(0);
        expect(n.force).toBeLessThanOrEqual(1);
        if (!SANS_HAUTEUR.has(n.instr)) {
          expect(Number.isInteger(n.midi)).toBe(true);
          expect(n.midi).toBeGreaterThanOrEqual(33);
          expect(n.midi).toBeLessThanOrEqual(84);
        }
      });
    }
  });

  it('ouvre chaque rang dans sa première couleur, sans note étrangère au mode', () => {
    RANGS.forEach((r, rang) => {
      const { tonique, mode } = r.couleurs[0]!;
      const gamme = new Set(MODES[mode].map((x) => (x + tonique) % 12));
      for (const n of blocs({ kind: 'rang', rank: rang as Rank }, 3, 25).flatMap((b) => b.notes))
        if (!SANS_HAUTEUR.has(n.instr)) expect(gamme.has(n.midi % 12)).toBe(true);
    });
  });

  it('enrichit l’orchestre avec le rang', () => {
    expect([...instruments({ kind: 'rang', rank: 0 })].sort()).toEqual(['bourdon', 'luth']);
    expect(instruments({ kind: 'rang', rank: 1 })).toContain('flute');
    expect(instruments({ kind: 'rang', rank: 2 })).toContain('tambourin');
    expect(instruments({ kind: 'rang', rank: 3 })).toContain('viele');
    expect(instruments({ kind: 'rang', rank: 4 })).toContain('psalterion');
    expect(instruments({ kind: 'rang', rank: 4 })).not.toContain('cor');
    for (const i of ['nappe', 'cloche', 'cor'] as const) expect(instruments({ kind: 'rang', rank: 6 })).toContain(i);
    for (const i of ['ostinato', 'cor', 'tambour', 'timbale'] as const) expect(instruments({ kind: 'bataille' })).toContain(i);
  });

  it('ne se répète pas en trois heures et laisse des silences', () => {
    for (let rang = 0; rang < 7; rang++) {
      const tous = blocs({ kind: 'rang', rank: rang as Rank }, 11, 3 * 3600);
      const chants = tous.filter((b) => b.notes.length > 8).map((b) => b.notes.map((n) => `${n.instr}${n.midi}@${n.t.toFixed(1)}`).join());
      expect(new Set(chants).size).toBe(chants.length);
      const pauses = tous.filter((b) => b.duree - Math.max(...b.notes.map((n) => n.t)) > 5).length;
      expect(pauses).toBeGreaterThan(60);
    }
  });

  it('le couronnement commence par une seule fanfare, puis un hymne sans tambour', () => {
    const [fanfare, ...hymne] = blocs({ kind: 'couronnement' }, 1, 1200);
    expect(fanfare!.notes.filter((n) => n.instr === 'cor').length).toBeGreaterThan(8);
    expect(hymne.some((b) => b.notes.some((n) => n.instr === 'timbale' || n.instr === 'tambour'))).toBe(false);
  });

  it('le silence n’a pas de compositeur', () => {
    expect(creerCompositeur({ kind: 'silence' }, 1)).toBeNull();
  });
});

describe('planificateur', () => {
  it('rend les mêmes notes quel que soit le découpage, sans perte ni doublon', () => {
    const h: Humeur = { kind: 'rang', rank: 4 };
    const unCoup = new Planificateur(creerCompositeur(h, 9)!, 10).prendre(130);
    const p = new Planificateur(creerCompositeur(h, 9)!, 10);
    const parTranches = [];
    for (let k = 1; k <= 1200; k++) {
      const horizon = 10 + k / 10;
      const lot = p.prendre(horizon);
      for (const n of lot) {
        expect(n.t).toBeLessThan(horizon);
        expect(n.t).toBeGreaterThanOrEqual(horizon - 0.1 - 1e-9);
      }
      parTranches.push(...lot);
    }
    expect(parTranches).toEqual(unCoup);
    expect(unCoup.length).toBeGreaterThan(100);
  });

  it('après un gel, décale au lieu de tout jouer d’un coup', () => {
    const p = new Planificateur(creerCompositeur({ kind: 'bataille' }, 2)!, 0);
    p.prendre(1);
    expect(p.recaler(1, 0.25)).toBe(0);
    expect(p.recaler(61, 0.25)).toBeGreaterThan(59);
    expect(p.prendre(61.35).length).toBeLessThan(12);
  });
});

describe('synthèse', () => {
  const sr = 44100;
  /** Fréquence par corrélation fine autour de la période attendue. */
  function mesurerFrequence(x: Float32Array, attendue: number): number {
    const debut = 8000, n = 12000;
    const tours = Math.floor((attendue * 1500) / sr);
    const centre = (tours * sr) / attendue;
    const corr = (d: number) => {
      let s = 0;
      for (let i = debut; i < debut + n; i++) s += x[i]! * x[i + d]!;
      return s;
    };
    let m = Math.round(centre), max = -Infinity;
    // Fenêtre plus étroite qu'une période, sinon on accrocherait la voisine.
    const marge = (0.45 * sr) / attendue;
    for (let d = Math.floor(centre - marge); d <= centre + marge; d++) {
      const c = corr(d);
      if (c > max) { max = c; m = d; }
    }
    const [a, b, c] = [corr(m - 1), corr(m), corr(m + 1)];
    return (tours * sr) / (m + (a - c) / (2 * (a - 2 * b + c)));
  }

  it('les cordes pincées sont justes à moins de 5 cents, finissent à zéro et s’éteignent', () => {
    const timbre = { t60: 3, douceur: 0.7, position: 0.2, amorti: 0.4 };
    for (let midi = 45; midi <= 84; midi += 3) {
      const f = frequence(midi);
      const x = cordePincee(f, sr, 2, timbre, creerAlea(midi));
      expect(Math.abs(1200 * Math.log2(mesurerFrequence(x, f) / f)), `midi ${midi}`).toBeLessThan(5);
      expect(Math.abs(x[0]!)).toBeLessThan(1e-6);
      expect(Math.abs(x[x.length - 1]!)).toBeLessThan(1e-6);
      expect(Math.max(...x.subarray(0, 4000))).toBeGreaterThan(Math.max(...x.subarray(60000, 64000)) * 3);
    }
  });

  it('les partiels restent finis et bornés, la salle a une énergie unitaire', () => {
    const p = partiels(sr, 1, [{ f: 440, amp: 1, t60: 0.5 }, { f: 30000, amp: 9, t60: 1 }], 0.002, creerAlea(1));
    expect(p.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.9001)).toBe(true);
    const e = reponseSalle(sr, 1.7, creerAlea(1)).reduce((s, v) => s + v * v, 0);
    expect(e).toBeGreaterThan(0.95);
    expect(e).toBeLessThan(1.05);
  });
});
