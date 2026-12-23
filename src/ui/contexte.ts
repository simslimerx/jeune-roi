/** Ce que chaque panneau et chaque outil reçoit : la partie en cours et les services de l'interface. */
import type { GameSim, GameSpeed, MapView, WorldData } from '../contracts';
import type { Bandeau } from './bandeau';
import type { Feuilles } from './feuille';
import type { Sauvegardes } from './stockage';
import type { Toasts } from './toasts';

/** Un outil prend la main sur la carte jusqu'à ce qu'on le ferme. */
export interface Outil {
  readonly nom: 'achat' | 'case' | 'construction' | 'trace' | 'mer';
  toucher(tile: number, x: number, y: number): void;
  survoler?(tile: number): void;
  peindre?(phase: 'debut' | 'suite' | 'fin', x: number, y: number, annule: boolean): void;
  /** La caméra a bougé, ou le jeu a changé (au plus 4 fois par seconde). */
  tic(raison: { camera: boolean; jeu: boolean }): void;
  /** Touche 1 à 4. */
  touche?(n: number): void;
  fermer(): void;
}

export interface Contexte {
  readonly sim: GameSim;
  readonly vue: MapView;
  readonly monde: WorldData;
  readonly conteneur: HTMLElement;
  readonly feuilles: Feuilles;
  readonly bandeau: Bandeau;
  readonly toasts: Toasts;
  readonly sauvegardes: Sauvegardes;
  readonly identite: { slot: string; royaume: string; roi: string };
  outil: Outil | null;
  prendreOutil(o: Outil | null): void;
  vitesse: GameSpeed;
  changerVitesse(v: GameSpeed): void;
  /** Appui ordinaire sur la carte, sans outil. */
  toucherCarte(tile: number): void;
  sauver(): Promise<boolean>;
  /** Le dernier appui venait d'une souris : un clic peut agir tout de suite. */
  readonly souris: boolean;
  /** Amène une case dans la partie visible de la carte (entre la barre et la feuille). */
  montrerCase(tile: number): void;
}
