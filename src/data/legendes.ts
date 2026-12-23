/** Effet permanent de chaque lieu légendaire (index = legendId, même ordre que les récits de textes.fr.ts). */
import type { Effect } from '../contracts';

export const LEGENDES: Effect[][] = [
  [{ kind: 'villageGrowth', value: 0.15 }], // 0 la cloche engloutie
  [{ kind: 'prodMult', target: 'champ', value: 0.1 }], // 1 le dernier sillon
  [{ kind: 'costMult', target: 'recherches', value: -0.06 }], // 2 la bibliothèque murée
  [{ kind: 'authorityPower', value: 0.1 }], // 3 le trône sous les ronces
  [{ kind: 'prodMult', target: 'forge', value: 0.1 }], // 4 l'enclume qui chante
  [{ kind: 'shipRange', value: 0.15 }], // 5 le navire dans la colline
  [{ kind: 'fogRadius', value: 2 }], // 6 la tour sans porte
  [{ kind: 'raidChance', value: -0.12 }], // 7 le pacte des sept bergers
  [{ kind: 'goldMult', source: 'routes', value: 0.25 }], // 8 le pont du passeur
  [{ kind: 'prodMult', target: 'rucher', value: 0.5 }], // 9 l'abbaye aux abeilles
  [{ kind: 'healSpeed', value: 0.25 }], // 10 la fontaine des blessés
  [{ kind: 'costMult', target: 'soumission', value: -0.08 }], // 11 le traité de pierre
  [{ kind: 'prodMult', target: 'mine', value: 0.1 }], // 12 la lanterne du mineur
  [{ kind: 'goldMult', source: 'marches', value: 0.08 }], // 13 la balance des deux soeurs
  [{ kind: 'unitStat', unit: 'archer', stat: 'attaque', value: 0.15 }], // 14 le verger des archers
  [{ kind: 'costMult', target: 'batiments', value: -0.05 }], // 15 le chantier éternel
  [{ kind: 'goldMult', source: 'impots', value: 0.12 }], // 16 le coffre honnête
  [{ kind: 'luxury', value: 0.12 }], // 17 la vigne du moine
  [{ kind: 'campCount', value: 1 }], // 18 le serment des boucliers
  [{ kind: 'goldMult', source: 'tout', value: 0.05 }], // 19 la première couronne
];
