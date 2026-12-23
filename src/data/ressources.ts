/**
 * Les 32 ressources-débits (index = Res). L'or n'en fait pas partie.
 * Déblocage étalé sur les 7 rangs : 4, 6, 7, 7, 4, 3, 1.
 * `raw` : la ressource sort directement de la terre, de l'eau ou de l'élevage
 * (cuir et chevaux compris, même si leurs bêtes mangent du blé).
 */
import { Res, RES_KEYS } from '../contracts';
import type { ResCategory, ResourceDef } from '../contracts';

function r(res: Res, unlockRank: number, raw: boolean, category: ResCategory): ResourceDef {
  return { res, key: RES_KEYS[res]!, unlockRank, raw, category };
}

export const RESSOURCES: ResourceDef[] = [
  r(Res.Bois, 0, true, 'materiaux'),
  r(Res.Pierre, 0, true, 'materiaux'),
  r(Res.Argile, 2, true, 'materiaux'),
  r(Res.Ble, 0, true, 'vivres'),
  r(Res.Houblon, 2, true, 'vivres'),
  r(Res.Laine, 1, true, 'artisanat'),
  r(Res.Poisson, 1, true, 'vivres'),
  r(Res.Sel, 3, true, 'artisanat'),
  r(Res.Minerai, 3, true, 'metaux'),
  r(Res.Charbon, 2, true, 'metaux'),
  r(Res.Planches, 0, false, 'materiaux'),
  r(Res.Briques, 2, false, 'materiaux'),
  r(Res.Farine, 1, false, 'vivres'),
  r(Res.Pain, 1, false, 'vivres'),
  r(Res.Biere, 2, false, 'vivres'),
  r(Res.Etoffe, 2, false, 'artisanat'),
  r(Res.Vivres, 3, false, 'vivres'),
  r(Res.Fer, 3, false, 'metaux'),
  r(Res.Outils, 3, false, 'artisanat'),
  r(Res.Armes, 3, false, 'guerre'),
  r(Res.Diamants, 5, true, 'luxe'),
  r(Res.Argent, 4, true, 'metaux'),
  r(Res.Cuir, 2, true, 'artisanat'),
  r(Res.Acier, 4, false, 'metaux'),
  r(Res.Damas, 5, false, 'metaux'),
  r(Res.Bijoux, 5, false, 'luxe'),
  r(Res.Celeste, 6, true, 'metaux'),
  r(Res.Chevaux, 3, true, 'artisanat'),
  r(Res.Vin, 4, true, 'luxe'),
  r(Res.Miel, 1, true, 'vivres'),
  r(Res.Gemmes, 4, true, 'luxe'),
  r(Res.ArmesBois, 1, false, 'guerre'),
];
