/** Relais vers src/audio, qui se branche tout seul dès que le module existe (`export const AUDIO: AudioApi`). */
import type { AudioApi, Rank, SfxName } from '../contracts';
import { reglages } from './reglages';

const module = import.meta.glob<{ AUDIO?: AudioApi }>('../audio/index.ts', { eager: true });
const audio: AudioApi | null = Object.values(module)[0]?.AUDIO ?? null;

export const sonPret = audio !== null;
export function appliquerVolumes(): void {
  audio?.setMusicVolume(reglages.musique);
  audio?.setSfxVolume(reglages.effets);
}
export function deverrouillerSon(): void {
  audio?.unlock();
  appliquerVolumes();
}
export const jouerSon = (nom: SfxName): void => audio?.sfx(nom);
export const ambiance = (rank: Rank): void => audio?.setMood({ kind: 'rang', rank });
export const suspendreSon = (oui: boolean): void => (oui ? audio?.suspend() : audio?.resume());
