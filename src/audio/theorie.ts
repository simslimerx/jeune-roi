/** Modes anciens, degrés et progressions. Tout est pur. */

export type Mode = 'dorien' | 'mixolydien' | 'eolien' | 'phrygien' | 'ionien';

export const MODES: Record<Mode, readonly number[]> = {
  ionien: [0, 2, 4, 5, 7, 9, 11],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  phrygien: [0, 1, 3, 5, 7, 8, 10],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  eolien: [0, 2, 3, 5, 7, 8, 10],
};

/** Hauteur MIDI d'un degré (0 = tonique, 7 = octave, négatifs admis). */
export function midiDeDegre(tonique: number, mode: Mode, degre: number): number {
  const octave = Math.floor(degre / 7);
  return tonique + 12 * octave + MODES[mode][degre - 7 * octave]!;
}

export function frequence(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export type Cadence = 'ouverte' | 'fermee';

/**
 * Suites de quatre accords (degré de la fondamentale, un par mesure).
 * « Ouverte » : la phrase reste en suspens ; « fermée » : elle revient à la tonique.
 * Les degrés dont la quinte serait diminuée sont évités.
 */
export const PROGRESSIONS: Record<Mode, Record<Cadence, readonly (readonly number[])[]>> = {
  dorien: {
    ouverte: [[0, 3, 0, 4], [0, 6, 3, 4], [0, 0, 6, 4], [0, 2, 3, 4]],
    fermee: [[0, 3, 6, 0], [0, 6, 4, 0], [3, 0, 6, 0], [2, 6, 4, 0]],
  },
  mixolydien: {
    ouverte: [[0, 6, 3, 4], [0, 3, 0, 4], [0, 6, 0, 3], [0, 1, 3, 4]],
    fermee: [[0, 6, 3, 0], [3, 0, 6, 0], [0, 4, 6, 0], [1, 3, 6, 0]],
  },
  eolien: {
    ouverte: [[0, 5, 6, 4], [0, 3, 0, 4], [0, 6, 5, 4], [0, 2, 3, 4]],
    fermee: [[0, 5, 6, 0], [3, 0, 6, 0], [0, 6, 4, 0], [5, 2, 6, 0]],
  },
  phrygien: {
    ouverte: [[0, 1, 0, 6], [0, 5, 1, 6]],
    fermee: [[0, 1, 6, 0], [0, 6, 1, 0]],
  },
  ionien: {
    ouverte: [[0, 3, 0, 4], [0, 5, 3, 4]],
    fermee: [[0, 3, 4, 0], [5, 3, 4, 0]],
  },
};

/** Note de l'accord (fondamentale, tierce, quinte) la plus proche d'un degré. */
export function plusProcheDansAccord(degre: number, fondamentale: number): number {
  let meilleur = degre;
  let ecart = Infinity;
  for (let d = degre - 4; d <= degre + 4; d++) {
    const r = (((d - fondamentale) % 7) + 7) % 7;
    if (r !== 0 && r !== 2 && r !== 4) continue;
    const e = Math.abs(d - degre);
    if (e < ecart) {
      ecart = e;
      meilleur = d;
    }
  }
  return meilleur;
}
