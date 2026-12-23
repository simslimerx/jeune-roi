/** Relais vers src/audio : volumes, effets, musique selon le moment. */
import { AUDIO } from '../audio';
import type { Rank, SfxName } from '../contracts';
import { reglages } from './reglages';

export function appliquerVolumes(): void {
  AUDIO.setMusicVolume(reglages.musique);
  AUDIO.setSfxVolume(reglages.effets);
}
/** Au premier geste : les navigateurs refusent tout son avant. */
export function deverrouillerSon(): void {
  AUDIO.unlock();
  appliquerVolumes();
}
export const jouerSon = (nom: SfxName): void => AUDIO.sfx(nom);
export const ambiance = (rank: Rank): void => AUDIO.setMood({ kind: 'rang', rank });
export const ambianceBataille = (): void => AUDIO.setMood({ kind: 'bataille' });
export const ambianceCouronnement = (): void => AUDIO.setMood({ kind: 'couronnement' });
export const suspendreSon = (oui: boolean): void => (oui ? AUDIO.suspend() : AUDIO.resume());
