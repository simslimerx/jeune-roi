/** Outils et panneaux qu'on ouvre depuis le menu ou le clavier. */
import { texteRang } from '../data';
import { OutilTrace } from './carte/trace';
import type { Contexte } from './contexte';
import { panneauEntrepots } from './panneaux/entrepots';
import { panneauBatiment } from './panneaux/ficheBatiment';
import { panneauPorts } from './panneaux/ports';
import { T } from './textes.fr';

export const ouvrirRoutes = (c: Contexte): void => c.prendreOutil(new OutilTrace(c, 'route'));
function ouvrirRemparts(c: Contexte): void {
  const mur = c.sim.data.buildings.find((d) => d.wall === 'mur')!;
  if (c.sim.maxWallLevel() > 0) c.prendreOutil(new OutilTrace(c, 'rempart'));
  else c.toasts.montrer({ texte: T.rangRequis(texteRang(mur.unlockRank).nom), image: 'i.rempart' });
}
const ouvrirEntrepots = (c: Contexte): void =>
  c.feuilles.ouvrir(panneauEntrepots(c, (id) => c.feuilles.ouvrir(panneauBatiment(c, id), () => ouvrirEntrepots(c))));

export const FONCTIONS: { id: keyof typeof T.fonctions; icone: string; ouvrir: (c: Contexte) => void }[] = [
  { id: 'routes', icone: 'route', ouvrir: ouvrirRoutes },
  { id: 'entrepots', icone: 'entrepot', ouvrir: ouvrirEntrepots },
  { id: 'ports', icone: 'bateau', ouvrir: (c) => c.feuilles.ouvrir(panneauPorts(c)) },
  { id: 'remparts', icone: 'rempart', ouvrir: ouvrirRemparts },
];
