/** Une partie complète du robot, du premier clic à la fin demandée. */
import type { WorldConfig } from '../../src/contracts';
import { autoResolve, estimate } from '../../src/battle/resolution';
import { DATA } from '../../src/data';
import { generateWorld, spawnEra } from '../../src/map/gen';
import { createGame } from '../../src/sim';
import { Robot } from './robot';
import type { Options } from './robot';

export const NORMAL = { villages: 400, camps: 60, capitals: 8 };

export function nouvellePartie(monde: WorldConfig, o: Options): Robot {
  return new Robot(createGame(generateWorld(monde), DATA, undefined, { spawnEra, battle: { autoResolve, estimate } }), o);
}
export function jouerPartie(monde: WorldConfig, o: Options): Robot {
  const r = nouvellePartie(monde, o);
  r.jouer();
  return r;
}
