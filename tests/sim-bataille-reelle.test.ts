/**
 * La simulation avec le vrai moteur de bataille (src/battle/resolution.ts) : le
 * scénario complet, puis les effectifs nécessaires, comparés au résolveur simple.
 * CONQUETE=1 affiche le journal et le tableau.
 */
import { describe, expect, it } from 'vitest';
import { Terrain, UNIT_IDS } from '../src/contracts';
import type { BattleSetup, Troops, UnitId, WeaponTier } from '../src/contracts';
import { autoResolve, estimate } from '../src/battle/resolution';
import { DATA } from '../src/data';
import { recomputeAll } from '../src/sim';
import { estimerSimple, resoudreSimple } from '../src/sim/combatSimple';
import { compte, couronner, jouer, montrer } from './sim-conquerant';

const B = DATA.balance;

describe('avec le vrai moteur', () => {
  it('va du château au couronnement, île comprise', () => {
    const c = jouer({ seed: 42, villages: 400, camps: 60, capitals: 8 }, { autoResolve, estimate });
    try {
      couronner(c);
      expect(c.s.state.crowned).toBe(true);
      expect(c.s.state.cheat.autoWin).toBe(false);
      expect(c.s.reports().some((r) => r.kind === 'attaque' && r.victory)).toBe(true);
      expect(recomputeAll(c.s)).toEqual([]);
    } finally {
      montrer(c);
      if (process.env.CONQUETE) {
        console.log(c.s.reports().filter((r) => r.kind === 'attaque').reverse().map((r) =>
          `lieu ${r.siteId} ${r.victory ? 'pris' : 'MANQUÉ'} : ${compte(r.sent)} envoyés, ${compte(r.dead)} morts, ${compte(r.wounded)} blessés, face à ${compte(r.enemyBefore)}`).join('\n'));
      }
    }
  }, 600_000);
});

type Genre = 'camp' | 'fort' | 'capitale';
const MILICE: Partial<Record<UnitId, number>> = { lancier: 0.55, archer: 0.45 };
const LIGNE: Partial<Record<UnitId, number>> = { epeiste: 0.42, archer: 0.28, lancier: 0.27, siege: 0.03 };

function assaut(genre: Genre, tier: number, armes: WeaponTier, n: number, seed: number): BattleSetup {
  const g = B.siteGarrison[genre];
  const troupe = (total: number, mix: Partial<Record<UnitId, number>>): Troops => UNIT_IDS.map((u) => Math.round(total * (mix[u] ?? 0)));
  const t = troupe(n, armes === 1 ? MILICE : LIGNE);
  // Des garnisons de 400 soldats au plus, comme dans une vraie partie.
  const k = Math.max(1, Math.ceil(n / 400));
  const player = Array.from({ length: k }, (_, i) => ({
    garrisonId: i + 1, campId: 0, name: '', hero: false, troops: t.map((x) => Math.floor(x / k) + (i < x % k ? 1 : 0)),
  }));
  const walls = Math.round(g.walls * tier ** B.siteWallsTierPow);
  return {
    kind: genre, seed, terrain: Terrain.Plaine, tier, player,
    enemy: { garrisonId: -1, campId: -1, name: '', hero: false, troops: g.mix.map((p) => Math.round(g.base * tier ** g.pow * p)) },
    walls, wallLevel: walls > 0 ? 2 : 0, intel: true, playerWeaponTier: armes, enemyWeaponTier: B.siteWeaponTier[tier - 1], playerEfficiency: 1,
    landing: false, playerEffects: [], heroEffects: [], orders: ['charge', 'volee', 'repli'], pillage: false, autoWin: false, siteId: 0, rampart: null,
  };
}

interface Besoin { soldats: number; pertes: number }
/** Le plus petit effectif qui gagne les `graines` tirages. */
function besoin(genre: Genre, tier: number, armes: WeaponTier, vrai: boolean, graines = 4): Besoin | null {
  const essai = (n: number): number | null => {
    let pertes = 0;
    for (let g = 1; g <= graines; g++) {
      const s = assaut(genre, tier, armes, n, g * 7919);
      const r = vrai ? autoResolve(s) : resoudreSimple(DATA, s);
      if (!r.victory) return null;
      pertes += r.playerLosses.reduce((a, t) => a + compte(t), 0) / s.player.reduce((a, p) => a + compte(p.troops), 0);
    }
    return pertes / graines;
  };
  let haut = 8;
  while (essai(haut) === null) if ((haut *= 1.5) > 60_000) return null;
  let bas = haut / 1.5;
  while (haut - bas > Math.max(1, haut * 0.04)) {
    const m = (haut + bas) / 2;
    if (essai(Math.round(m)) === null) bas = m;
    else haut = m;
  }
  return { soldats: Math.round(haut), pertes: essai(Math.round(haut)) ?? 1 };
}

describe('effectifs nécessaires', () => {
  it('le vrai moteur et le résolveur simple racontent la même histoire', () => {
    const cas: [Genre, number, WeaponTier][] = [['camp', 1, 1], ['camp', 3, 1], ['fort', 5, 1], ['fort', 5, B.siteWeaponTier[4]], ['fort', 5, 4], ['capitale', 7, 4], ['capitale', 10, 4], ['capitale', 10, 5], ['capitale', 10, 6]];
    const tableau = cas.map(([genre, tier, armes]) => {
      const vrai = besoin(genre, tier, armes, true);
      const simple = besoin(genre, tier, armes, false);
      return {
        lieu: `${genre} ${tier}`, armes, ennemis: compte(assaut(genre, tier, armes, 10, 1).enemy.troops),
        vrai: vrai?.soldats ?? Infinity, 'pertes %': Math.round((vrai?.pertes ?? 1) * 100),
        simple: simple?.soldats ?? Infinity, 'pertes simple %': Math.round((simple?.pertes ?? 1) * 100),
      };
    });
    if (process.env.CONQUETE) console.table(tableau);
    // Aucun lieu imprenable, et les deux calculs restent du même ordre de grandeur.
    for (const l of tableau) {
      expect(l.vrai, l.lieu).toBeLessThan(60_000);
      expect(l.vrai / l.simple, l.lieu).toBeGreaterThan(1 / 4);
      expect(l.vrai / l.simple, l.lieu).toBeLessThan(4);
    }
  }, 600_000);

  it('l’estimation annonce l’issue : sûre en surnombre, perdue en infériorité', () => {
    for (const e of [estimate, (s: BattleSetup) => estimerSimple(DATA, s)]) {
      const n = compte(assaut('fort', 5, 4, 10, 1).enemy.troops);
      expect(e(assaut('fort', 5, 4, n * 3, 1)).winChance).toBeGreaterThan(0.85);
      expect(e(assaut('fort', 5, 4, Math.round(n / 5), 1)).winChance).toBeLessThan(0.15);
    }
  }, 60_000);
});
