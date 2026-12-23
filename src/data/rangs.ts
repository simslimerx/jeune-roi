/**
 * Les 7 rangs. Conditions en villages volontairement basses (le moteur les
 * plafonne à 60 % des villages de la carte). Aucun rang n'exige de capitale : une
 * part, même petite, vaut 1 dès qu'il n'y a qu'une capitale, et fermerait alors
 * le fer céleste jusqu'au couronnement. Tout le contenu reste donc accessible
 * avant, quel que soit le nombre de capitales choisi.
 */
import type { RankDef } from '../contracts';

export const RANGS: RankDef[] = [
  {
    rank: 0, key: 'hameau', needAuthority: 0, needPopulation: 0, needTiles: 0, needVillages: 0, needCapitalShare: 0,
    // Acquis de départ : un ordre de bataille, un bateau.
    effects: [{ kind: 'unlock', what: 'o:charge' }, { kind: 'unlock', what: 's:barque' }],
  },
  {
    rank: 1, key: 'village', needAuthority: 30, needPopulation: 60, needTiles: 40, needVillages: 0, needCapitalShare: 0,
    effects: [{ kind: 'goldFlat', value: 20 }, { kind: 'fogRadius', value: 1 }],
  },
  { rank: 2, key: 'bourg', needAuthority: 90, needPopulation: 200, needTiles: 250, needVillages: 1, needCapitalShare: 0, effects: [{ kind: 'goldFlat', value: 80 }, { kind: 'brushSize', value: 1 }] },
  { rank: 3, key: 'comte', needAuthority: 350, needPopulation: 650, needTiles: 1500, needVillages: 4, needCapitalShare: 0, effects: [{ kind: 'goldFlat', value: 300 }, { kind: 'campCapacity', value: 0.1 }] },
  { rank: 4, key: 'duche', needAuthority: 1400, needPopulation: 2200, needTiles: 9000, needVillages: 10, needCapitalShare: 0, effects: [{ kind: 'goldMult', source: 'tout', value: 0.05 }, { kind: 'authorityRadius', value: 2 }] },
  { rank: 5, key: 'royaume', needAuthority: 5000, needPopulation: 5500, needTiles: 30_000, needVillages: 22, needCapitalShare: 0, effects: [{ kind: 'goldMult', source: 'tout', value: 0.1 }, { kind: 'healSpeed', value: 0.25 }] },
  { rank: 6, key: 'couronne', needAuthority: 15_000, needPopulation: 12_000, needTiles: 80_000, needVillages: 45, needCapitalShare: 0, effects: [{ kind: 'goldMult', source: 'tout', value: 0.15 }, { kind: 'costMult', target: 'cases', value: -0.1 }] },
];
