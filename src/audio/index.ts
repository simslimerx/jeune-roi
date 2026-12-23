/** Son du jeu : musique générative et effets, entièrement synthétisés. Voir `AudioApi` dans les contrats. */
import type { AudioApi } from '../contracts';
import { MoteurAudio } from './moteur';

/** Accès complet, réservé à la page de démonstration (son.html). Le jeu n'utilise que `AUDIO`. */
export const MOTEUR = new MoteurAudio();

export const AUDIO: AudioApi = MOTEUR;
