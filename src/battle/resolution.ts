/** Calcul automatique et estimation : le même moteur, sans affichage. */
import type { BattleEstimate, BattleResult, BattleSetup } from '../contracts';
import { Bataille } from './moteur';

export function autoResolve(setup: BattleSetup): BattleResult {
  return new Bataille(setup).terminer();
}

/** Écart de force final, en part de la force de départ, qui sépare un doute d'une certitude. */
const DOUTE = 0.09;

/**
 * Quelques résolutions avec des graines dérivées, dont on adoucit le résultat
 * par la marge de victoire : 6 tirages suffisent alors à donner une chance
 * graduée. `precise` vaut toujours vrai ici : l'appelant qui n'a que le tier du
 * lieu (pas de rapport d'éclaireurs) doit le passer à faux.
 */
export function estimate(setup: BattleSetup): BattleEstimate {
  let gagne = 0, pertes = 0, envoyes = 0;
  for (const a of setup.player) for (const n of a.troops) envoyes += n;
  if (!envoyes) return { winChance: 0, lossRatio: 0, precise: true };
  const base = Math.imul(setup.seed ^ 0x5bd1e995, 0x9e3779b1);
  // Beaucoup de garnisons : pas plus grands et moins de tirages, pour tenir le délai.
  const nombreuses = setup.player.length > 2;
  const prevus = nombreuses ? 3 : 6;
  for (let tirages = 0; tirages < prevus; tirages++) {
    const b = new Bataille({ ...setup, seed: (base + Math.imul(tirages, 0x85ebca6b)) | 0 }, nombreuses ? 0.5 : undefined);
    const f0 = b.force(0, true), f1 = b.force(1, true);
    const r = b.terminer();
    const marge = r.victory ? Math.max(0.01, b.force(0) / f0) : -Math.max(0.01, b.force(1) / (f1 || 1));
    gagne += 1 / (1 + Math.exp(-marge / DOUTE));
    for (const a of r.playerLosses) for (const n of a) pertes += n;
  }
  return { winChance: gagne / prevus, lossRatio: pertes / prevus / envoyes, precise: true };
}
