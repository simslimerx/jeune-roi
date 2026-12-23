/** Les 3 bateaux : la barque explore, le navire marchand relie, le navire de guerre débarque. */
import type { ShipDef, ShipId } from '../contracts';

export const BATEAUX: Record<ShipId, ShipDef> = {
  barque: { id: 'barque', cost: 200, costPerTile: 6, range: 45, capacity: 60, goldPer10Tiles: 8, troops: 0, maxLevel: 3, levelMult: 1.6, levelCostMult: 3 },
  marchand: { id: 'marchand', cost: 6000, costPerTile: 60, range: 160, capacity: 400, goldPer10Tiles: 45, troops: 0, maxLevel: 3, levelMult: 1.8, levelCostMult: 3 },
  guerre: { id: 'guerre', cost: 12_000, costPerTile: 80, range: 220, capacity: 150, goldPer10Tiles: 10, troops: 150, maxLevel: 3, levelMult: 1.5, levelCostMult: 3 },
};
