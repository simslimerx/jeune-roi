/**
 * Les 6 unités. Cercle principal : lancier > cavalier > archer > épéiste >
 * lancier. L'éclaireur espionne et se bat mal. L'engin ouvre les murs mais craint
 * tout ce qui l'approche.
 *
 * Repères : portée 1 = mêlée ; `vitesse` en unités de terrain par seconde ;
 * `marche` en cases par minute (un camp à 45 cases : ~3 min à pied) ; formation
 * de 3 à 8 s par soldat (un lot de 50 lanciers : 2 min 30), 25 s par engin.
 */
import { Res } from '../contracts';
import type { Flow, UnitDef, UnitId } from '../contracts';

const pain = (perMin: number): Flow => ({ res: Res.Pain, perMin });

export const UNITES: Record<UnitId, UnitDef> = {
  lancier: {
    id: 'lancier', trainedIn: 'caserne', unlock: null, trainGold: 8, trainSec: 3, upkeep: [pain(10)], size: 1,
    pv: 60, attaque: 9, cadence: 0.9, portee: 1.6, vitesse: 2.4, marche: 14, armure: 2, portage: 20,
    versus: { lancier: 1, epeiste: 0.7, archer: 1.1, eclaireur: 1.2, cavalier: 2, siege: 1.2 }, versusMurs: 0.3, espion: 0,
  },
  epeiste: {
    id: 'epeiste', trainedIn: 'caserne', unlock: 'u:epeiste', trainGold: 20, trainSec: 5, upkeep: [pain(12)], size: 1,
    pv: 80, attaque: 13, cadence: 1, portee: 1, vitesse: 2.1, marche: 12, armure: 4, portage: 15,
    versus: { lancier: 1.7, epeiste: 1, archer: 1.2, eclaireur: 1.3, cavalier: 0.8, siege: 1.4 }, versusMurs: 0.5, espion: 0,
  },
  archer: {
    id: 'archer', trainedIn: 'tir', unlock: null, trainGold: 10, trainSec: 3.5, upkeep: [pain(10)], size: 1,
    pv: 38, attaque: 8, cadence: 0.7, portee: 11, vitesse: 2.5, marche: 14, armure: 0, portage: 15,
    versus: { lancier: 1.1, epeiste: 1.4, archer: 1, eclaireur: 1.2, cavalier: 0.6, siege: 0.6 }, versusMurs: 0.1, espion: 0,
  },
  eclaireur: {
    id: 'eclaireur', trainedIn: 'tir', unlock: null, trainGold: 12, trainSec: 3, upkeep: [pain(8)], size: 1,
    pv: 35, attaque: 5, cadence: 1, portee: 1, vitesse: 3.6, marche: 26, armure: 0, portage: 10,
    versus: { lancier: 0.7, epeiste: 0.6, archer: 1.2, eclaireur: 1, cavalier: 0.6, siege: 1.4 }, versusMurs: 0.05, espion: 1,
  },
  cavalier: {
    id: 'cavalier', trainedIn: 'ecurie', unlock: 'u:cavalier', trainGold: 60, trainSec: 8, upkeep: [pain(12), { res: Res.Chevaux, perMin: 10 }], size: 2,
    pv: 120, attaque: 20, cadence: 0.8, portee: 1.2, vitesse: 4.8, marche: 24, armure: 3, portage: 60,
    versus: { lancier: 0.55, epeiste: 1.1, archer: 2, eclaireur: 1.6, cavalier: 1, siege: 2.2 }, versusMurs: 0.1, espion: 0,
  },
  siege: {
    id: 'siege', trainedIn: 'siege', unlock: 'u:siege', trainGold: 400, trainSec: 25, upkeep: [pain(20), { res: Res.Planches, perMin: 20 }], size: 4,
    pv: 220, attaque: 60, cadence: 0.2, portee: 16, vitesse: 1.1, marche: 8, armure: 2, portage: 0,
    versus: { lancier: 0.8, epeiste: 0.7, archer: 0.9, eclaireur: 0.5, cavalier: 0.4, siege: 1 }, versusMurs: 6, espion: 0,
  },
};
