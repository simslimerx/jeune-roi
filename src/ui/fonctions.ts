/**
 * Fonctions branchées sur leur moteur : routes, remparts, entrepôts, bateaux.
 * L'armée attend le sien.
 *
 * `moteurPret` pose à la simulation une question sans effet (rien à bâtir, id
 * inexistant) : un bouchon répond toujours « verrouille », un vrai moteur
 * répond autre chose. Pour brancher une fonction : écrire son panneau ou son
 * outil dans src/ui et remplir `ouvrir`. Le bouton s'allume alors tout seul.
 */
import type { GameSim, Result } from '../contracts';
import { texteRang } from '../data';
import { OutilTrace } from './carte/trace';
import type { Contexte } from './contexte';
import { panneauEntrepots } from './panneaux/entrepots';
import { panneauBatiment } from './panneaux/ficheBatiment';
import { panneauPorts } from './panneaux/ports';
import { T } from './textes.fr';

export interface Fonction {
  id: keyof typeof T.fonctions;
  icone: string;
  moteurPret(sim: GameSim): boolean;
  ouvrir: ((c: Contexte) => void) | null;
}
const pret = (r: Result<object>): boolean => r.ok || r.reason !== 'verrouille';

export const ouvrirRoutes = (c: Contexte): void => c.prendreOutil(new OutilTrace(c, 'route'));
function ouvrirRemparts(c: Contexte): void {
  const mur = c.sim.data.buildings.find((d) => d.wall === 'mur')!;
  if (c.sim.maxWallLevel() > 0) c.prendreOutil(new OutilTrace(c, 'rempart'));
  else c.toasts.montrer({ texte: T.rangRequis(texteRang(mur.unlockRank).nom), image: 'i.rempart' });
}
const ouvrirEntrepots = (c: Contexte): void =>
  c.feuilles.ouvrir(panneauEntrepots(c, (id) => c.feuilles.ouvrir(panneauBatiment(c, id), () => ouvrirEntrepots(c))));

export const FONCTIONS: Fonction[] = [
  { id: 'routes', icone: 'route', moteurPret: (s) => pret(s.removeRoad([])), ouvrir: ouvrirRoutes },
  { id: 'entrepots', icone: 'entrepot', moteurPret: (s) => pret(s.setWarehouse(-1, [])), ouvrir: ouvrirEntrepots },
  { id: 'ports', icone: 'bateau', moteurPret: (s) => pret(s.closeSeaRoute(-1)), ouvrir: (c) => c.feuilles.ouvrir(panneauPorts(c)) },
  { id: 'remparts', icone: 'rempart', moteurPret: (s) => pret(s.buildWall([], 0)), ouvrir: ouvrirRemparts },
  { id: 'armee', icone: 'armee', moteurPret: (s) => pret(s.recallMission(-1)), ouvrir: null },
];
export const utilisable = (f: Fonction, sim: GameSim): boolean => f.ouvrir !== null && f.moteurPret(sim);
