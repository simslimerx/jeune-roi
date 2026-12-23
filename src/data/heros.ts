/**
 * Objets du héros : 4 emplacements, 6 objets chacun (2 communs, 2 rares, 1
 * épique, 1 légendaire). Arme et armure renforcent l'armée qu'il mène ; monture
 * et talisman touchent surtout les missions et le royaume.
 */
import type { Effect, HeroItemDef, HeroSlot, UnitId } from '../contracts';

const unite = (stat: 'pv' | 'attaque' | 'vitesse' | 'portee' | 'armure', value: number, unit: UnitId | '*' = '*'): Effect => ({ kind: 'unitStat', unit, stat, value });
function ob(slot: HeroSlot, id: string, rarity: HeroItemDef['rarity'], minTier: number, ...effects: Effect[]): HeroItemDef {
  return { id, slot, rarity, effects, minTier };
}

export const OBJETS_HEROS: HeroItemDef[] = [
  ob('arme', 'epee-de-famille', 1, 1, unite('attaque', 0.05)),
  ob('arme', 'pique-du-berger', 1, 1, unite('attaque', 0.1, 'lancier')),
  ob('arme', 'arc-de-l-if-noir', 2, 3, unite('attaque', 0.15, 'archer'), unite('portee', 0.05, 'archer')),
  ob('arme', 'masse-du-geolier', 2, 4, unite('attaque', 0.1)),
  ob('arme', 'lame-aux-trois-serments', 3, 6, unite('attaque', 0.16), unite('attaque', 0.1, 'epeiste')),
  ob('arme', 'tranche-aurore', 4, 8, unite('attaque', 0.25)),

  ob('armure', 'gambison-rapiece', 1, 1, unite('pv', 0.05)),
  ob('armure', 'casque-cabosse', 1, 2, unite('armure', 1)),
  ob('armure', 'broigne-du-passeur', 2, 3, unite('pv', 0.1)),
  ob('armure', 'bouclier-au-herisson', 2, 4, unite('armure', 2, 'lancier'), unite('pv', 0.05)),
  ob('armure', 'plastron-des-orages', 3, 6, unite('pv', 0.12), unite('armure', 2)),
  ob('armure', 'manteau-du-premier-roi', 4, 8, unite('pv', 0.2), { kind: 'woundedShare', value: 0.1 }),

  ob('monture', 'mule-obstinee', 1, 1, { kind: 'lootMult', value: 0.1 }),
  ob('monture', 'jument-grise', 1, 2, { kind: 'marchSpeed', value: 0.08 }),
  ob('monture', 'cheval-de-poste', 2, 3, { kind: 'marchSpeed', value: 0.15 }),
  ob('monture', 'poney-des-cols', 2, 4, { kind: 'marchSpeed', value: 0.1 }, { kind: 'lootMult', value: 0.1 }),
  ob('monture', 'destrier-de-braise', 3, 6, { kind: 'marchSpeed', value: 0.2 }, unite('attaque', 0.12, 'cavalier')),
  ob('monture', 'coureur-de-brume', 4, 8, { kind: 'marchSpeed', value: 0.35 }, { kind: 'spyPower', value: 0.3 }),

  ob('talisman', 'sifflet-d-os', 1, 1, { kind: 'spyPower', value: 0.15 }),
  ob('talisman', 'trefle-seche', 1, 2, { kind: 'heroXp', value: 0.1 }),
  ob('talisman', 'fiole-de-la-rebouteuse', 2, 3, { kind: 'healSpeed', value: 0.2 }),
  ob('talisman', 'bourse-sans-fond', 2, 4, { kind: 'lootMult', value: 0.2 }),
  ob('talisman', 'cle-des-sept-portes', 3, 6, { kind: 'costMult', target: 'soumission', value: -0.05 }, { kind: 'spyPower', value: 0.2 }),
  ob('talisman', 'larme-du-ciel', 4, 8, { kind: 'heroXp', value: 0.3 }, { kind: 'authorityPower', value: 0.1 }),
];
