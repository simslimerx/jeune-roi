/** Réglages musicaux de chaque humeur : ce qui joue, à quel tempo, dans quels modes. */
import type { AudioApi } from '../contracts';
import type { Mode } from './theorie';

export type Humeur = Parameters<AudioApi['setMood']>[0];

export type Instrument =
  | 'luth'
  | 'harpe'
  | 'psalterion'
  | 'flute'
  | 'viele'
  | 'bourdon'
  | 'nappe'
  | 'cor'
  | 'cloche'
  | 'tambourin'
  | 'tambour'
  | 'timbale'
  | 'ostinato';

/** Frappes du tambourin (rangées dans le champ `midi` d'une note). */
export const FRAPPE = { dum: 0, tac: 1, grelots: 2 } as const;

export interface Couleur {
  tonique: number; // MIDI, octave grave (46..57)
  mode: Mode;
}

export interface Reglage {
  tempo: readonly [number, number]; // noires par minute
  temps: readonly number[]; // noires par mesure possibles
  /** La première couleur ouvre toujours l'humeur : toutes partagent les mêmes 7 notes, donc les fondus restent doux. */
  couleurs: readonly Couleur[];
  melodie: readonly Instrument[];
  accompagnement: readonly Instrument[];
  /** Force du bourdon, 0 = absent. */
  bourdon: number;
  /** Probabilités par mouvement ou par phrase. */
  tambourin: number;
  contrechant: number;
  nappe: number;
  cloches: number;
  cor: number;
  /** Chance qu'une phrase laisse la mélodie se taire. */
  respiration: number;
  ornement: number;
  /** Remplissage de l'accompagnement, 0..1. */
  densite: number;
  /** Silence entre deux mouvements, en secondes. */
  silence: readonly [number, number];
  gain: number;
}

const RE_DORIEN: Couleur = { tonique: 50, mode: 'dorien' };
const SOL_MIXO: Couleur = { tonique: 55, mode: 'mixolydien' };
const LA_EOLIEN: Couleur = { tonique: 57, mode: 'eolien' };
const RE_MIXO: Couleur = { tonique: 50, mode: 'mixolydien' };
const SOL_DORIEN: Couleur = { tonique: 55, mode: 'dorien' };
const RE_EOLIEN: Couleur = { tonique: 50, mode: 'eolien' };
const DO_MIXO: Couleur = { tonique: 48, mode: 'mixolydien' };

export const RANGS: readonly Reglage[] = [
  {
    // Hameau : un luth seul, près du feu.
    tempo: [58, 64], temps: [3, 4], couleurs: [RE_DORIEN, LA_EOLIEN, SOL_MIXO, SOL_DORIEN],
    melodie: ['luth'], accompagnement: ['luth'], bourdon: 0.55,
    tambourin: 0, contrechant: 0, nappe: 0, cloches: 0, cor: 0,
    respiration: 0.3, ornement: 0.1, densite: 0.45, silence: [5, 10], gain: 2.1,
  },
  {
    // Village : la harpe accompagne, une flûte répond.
    tempo: [62, 70], temps: [3, 4], couleurs: [SOL_MIXO, RE_DORIEN, DO_MIXO, LA_EOLIEN],
    melodie: ['flute', 'luth'], accompagnement: ['harpe', 'luth'], bourdon: 0.5,
    tambourin: 0, contrechant: 0, nappe: 0, cloches: 0, cor: 0,
    respiration: 0.27, ornement: 0.15, densite: 0.55, silence: [5, 9], gain: 1.35,
  },
  {
    // Bourg : jour de marché, tambourin léger et danse lente.
    tempo: [76, 84], temps: [3], couleurs: [SOL_MIXO, RE_DORIEN, RE_MIXO, SOL_DORIEN],
    melodie: ['flute', 'luth', 'psalterion'], accompagnement: ['luth'], bourdon: 0.5,
    tambourin: 0.8, contrechant: 0.15, nappe: 0, cloches: 0, cor: 0,
    respiration: 0.22, ornement: 0.22, densite: 0.7, silence: [5, 9], gain: 1.45,
  },
  {
    // Comté : la vièle entre dans la grande salle.
    tempo: [68, 76], temps: [4, 3], couleurs: [RE_DORIEN, SOL_MIXO, SOL_DORIEN, RE_EOLIEN],
    melodie: ['viele', 'flute', 'luth'], accompagnement: ['harpe', 'luth'], bourdon: 0.5,
    tambourin: 0.6, contrechant: 0.5, nappe: 0, cloches: 0, cor: 0,
    respiration: 0.22, ornement: 0.2, densite: 0.7, silence: [5, 9], gain: 1.5,
  },
  {
    // Duché : psaltérion et vièle se répondent, premières cordes tenues.
    tempo: [66, 74], temps: [4, 3], couleurs: [LA_EOLIEN, RE_DORIEN, RE_MIXO, SOL_DORIEN],
    melodie: ['psalterion', 'viele', 'flute'], accompagnement: ['luth', 'harpe'], bourdon: 0.45,
    tambourin: 0.55, contrechant: 0.6, nappe: 0.35, cloches: 0.1, cor: 0,
    respiration: 0.2, ornement: 0.22, densite: 0.75, silence: [5, 9], gain: 1.5,
  },
  {
    // Royaume : nappe de cordes, cloches lointaines.
    tempo: [62, 70], temps: [4], couleurs: [RE_DORIEN, SOL_MIXO, RE_MIXO, LA_EOLIEN],
    melodie: ['flute', 'viele', 'psalterion'], accompagnement: ['harpe', 'luth'], bourdon: 0.4,
    tambourin: 0.45, contrechant: 0.55, nappe: 0.85, cloches: 0.35, cor: 0.12,
    respiration: 0.2, ornement: 0.2, densite: 0.75, silence: [5, 8], gain: 1.2,
  },
  {
    // Couronne : tout l'ensemble, ample et lumineux, avec un cor doux.
    tempo: [60, 68], temps: [4, 3], couleurs: [SOL_MIXO, RE_MIXO, RE_DORIEN, DO_MIXO],
    melodie: ['viele', 'flute', 'psalterion'], accompagnement: ['harpe'], bourdon: 0.4,
    tambourin: 0.4, contrechant: 0.6, nappe: 1, cloches: 0.6, cor: 0.35,
    respiration: 0.18, ornement: 0.2, densite: 0.85, silence: [5, 8], gain: 1.3,
  },
];

/** Hymne apaisé qui suit la fanfare du couronnement. */
export const HYMNE: Reglage = {
  tempo: [56, 60], temps: [4], couleurs: [RE_MIXO, SOL_MIXO, DO_MIXO],
  melodie: ['flute', 'viele'], accompagnement: ['harpe'], bourdon: 0.4,
  tambourin: 0, contrechant: 0.5, nappe: 1, cloches: 0.7, cor: 0.3,
  respiration: 0.15, ornement: 0.1, densite: 0.7, silence: [4, 7], gain: 1.1,
};

export const BATAILLE = {
  tempo: [102, 110] as const,
  couleurs: [
    { tonique: 50, mode: 'eolien' },
    { tonique: 50, mode: 'phrygien' },
    { tonique: 52, mode: 'eolien' },
    { tonique: 48, mode: 'dorien' },
  ] as readonly Couleur[],
  gain: 1.7,
};

/** Ramène un rang quelconque dans 0..6. */
export function bornerRang(rang: number): number {
  return Number.isFinite(rang) ? Math.min(6, Math.max(0, Math.round(rang))) : 0;
}

export function cleHumeur(h: Humeur): string {
  return h.kind === 'rang' ? `rang${bornerRang(h.rank)}` : h.kind;
}
