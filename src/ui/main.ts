/** Point d'entrée du jeu (index.html). */
import './ui.css';
import { demarrer } from './app';

const racine = document.getElementById('jeu')!;
demarrer(racine).catch((e: unknown) => {
  console.error(e);
  racine.textContent = e instanceof Error ? e.message : String(e);
});
