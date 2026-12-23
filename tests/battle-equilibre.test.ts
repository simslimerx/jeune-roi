/** Équilibre des batailles : qui bat qui, armes, murs, remparts. Tout part des données réelles. */
import { describe, expect, it } from 'vitest';
import { UNIT_IDS } from '../src/contracts';
import type { BattleKind, BattleSetup, Troops, UnitId, WeaponTier } from '../src/contracts';
import { DATA } from '../src/data';
import { autoResolve, estimate } from '../src/battle/resolution';

const total = (t: Troops): number => t.reduce((s, n) => s + n, 0);
const seule = (u: UnitId, n: number): Troops => UNIT_IDS.map((x) => (x === u ? n : 0));
const bataille = (joueur: Troops, ennemi: Troops, o: Partial<BattleSetup> = {}): BattleSetup => ({
  kind: 'camp', seed: 1, terrain: 4, tier: 1, walls: 0, playerWeaponTier: 2, enemyWeaponTier: 2, playerEfficiency: 1, landing: false,
  player: [{ garrisonId: 1, campId: 1, name: 'A', troops: joueur, hero: false }], enemy: { garrisonId: -1, campId: -1, name: 'E', troops: ennemi, hero: false },
  playerEffects: [], heroEffects: [], orders: ['charge', 'volee', 'repli'], pillage: false, autoWin: false, siteId: 0, rampart: null, intel: true, wallLevel: o.walls ? 2 : 0, ...o,
});
/** Moyenne sur plusieurs graines : victoires et part de nos pertes. */
function moyenne(s: BattleSetup, nb = 24): { victoires: number; pertes: number; tenus: number; duree: number } {
  let victoires = 0, pertes = 0, tenus = 0, duree = 0;
  const n = total(s.player[0]!.troops), m = total(s.enemy.troops);
  for (let i = 0; i < nb; i++) {
    const r = autoResolve({ ...s, seed: i * 7919 + 11 });
    victoires += +r.victory;
    pertes += total(r.playerLosses[0]!) / n;
    tenus += 1 - total(r.enemyLosses) / m;
    duree += r.durationSec;
  }
  return { victoires: victoires / nb, pertes: pertes / nb, tenus: tenus / nb, duree: duree / nb };
}
const garde = (genre: BattleKind, tier: number): Troops => {
  const g = DATA.balance.siteGarrison[genre];
  return g.mix.map((m) => Math.round(m * g.base * tier ** g.pow));
};
const murs = (genre: 'fort' | 'capitale', tier: number): number => Math.round(DATA.balance.siteGarrison[genre].walls * tier ** DATA.balance.siteWallsTierPow);

/** Marge d'un duel à coût de formation égal : part de survivants du vainqueur, négative si `a` perd. */
function duel(a: UnitId, b: UnitId, or = 12_000): number {
  const s = bataille(seule(a, Math.round(or / DATA.units[a].trainGold)), seule(b, Math.round(or / DATA.units[b].trainGold)));
  const m = moyenne(s, 10);
  return (1 - m.pertes) * m.victoires - m.tenus * (1 - m.victoires);
}

describe('forces et faiblesses, à coût de formation égal', () => {
  it('affiche la matrice et respecte le cercle', () => {
    const lignes = UNIT_IDS.map((a) => a.padEnd(10) + UNIT_IDS.map((b) => (a === b ? '·' : duel(a, b).toFixed(2)).padStart(10)).join(''));
    console.log(['marge'.padEnd(10) + UNIT_IDS.map((u) => u.padStart(10)).join(''), ...lignes].join('\n'));
  });
  const bat: [UnitId, UnitId, number][] = [
    ['lancier', 'cavalier', 0.6], ['cavalier', 'archer', 0.35], ['cavalier', 'siege', 0.6], ['archer', 'epeiste', 0.15], ['epeiste', 'lancier', 0.25],
    ['lancier', 'siege', 0.5], ['epeiste', 'siege', 0.5],
  ];
  it.each(bat)('%s bat %s (marge > %f), qu\'il attaque ou défende', (a, b, marge) => {
    expect(duel(a, b)).toBeGreaterThan(marge);
    expect(duel(b, a)).toBeLessThan(-marge);
    // Le même résultat à petite échelle.
    expect(duel(a, b, 2400)).toBeGreaterThan(0);
  });
  it("l'éclaireur se bat mal contre toute troupe de ligne", () => {
    for (const u of ['lancier', 'epeiste', 'archer', 'cavalier'] as const) expect(duel('eclaireur', u)).toBeLessThan(-0.5);
  });
});

describe("niveaux d'armes", () => {
  const T = [60, 30, 40, 0, 20, 0];
  it('à armes égales, la bataille est indécise', () => {
    const v = moyenne(bataille(T, T), 60).victoires;
    expect(v).toBeGreaterThan(0.15);
    expect(v).toBeLessThan(0.85);
  });
  it.each([2, 3, 4, 5, 6, 7] as const)('le niveau %i domine le précédent, sans que ce soit gratuit', (n) => {
    const m = moyenne(bataille(T, T, { playerWeaponTier: n, enemyWeaponTier: (n - 1) as WeaponTier }));
    expect(m.victoires).toBeGreaterThan(0.8);
    expect(m.pertes).toBeGreaterThan(0.15);
  });
  it('le nombre compense un niveau de retard', () => {
    expect(moyenne(bataille(T.map((n) => Math.round(n * 1.5)), T, { playerWeaponTier: 2, enemyWeaponTier: 3 })).victoires).toBeGreaterThan(0.8);
  });
});

describe('lieux gardés', () => {
  it('30 miliciens en bois battent un camp de tier 1 avec des pertes modérées', () => {
    for (const milice of [[15, 0, 15, 0, 0, 0], [20, 0, 10, 0, 0, 0], [10, 0, 20, 0, 0, 0]]) {
      const m = moyenne(bataille(milice, garde('camp', 1), { playerWeaponTier: 1, enemyWeaponTier: 1 }));
      expect(m.victoires).toBe(1);
      expect(m.pertes).toBeLessThan(0.35);
    }
  });
  it('les murs coûtent cher à qui vient sans engins', () => {
    const o = { kind: 'fort' as const, tier: 3 }, g = garde('fort', 3), walls = murs('fort', 3);
    // Marge plutôt que pertes seules : un camp battu se disperse, ses pertes plafonnent donc à 80 %.
    const marge = (t: Troops, w: number): number => { const m = moyenne(bataille(t, g, { ...o, walls: w })); return (1 - m.pertes) * m.victoires - m.tenus * (1 - m.victoires); };
    for (const k of [1, 1.4]) {
      const T = [110, 60, 70, 0, 30, 0].map((n) => Math.round(n * k)), E = [90, 50, 60, 0, 20, 8].map((n) => Math.round(n * k));
      const sans = marge(T, 0), mur = marge(T, walls), engins = marge(E, walls);
      console.log(`fort 3, armée x${k} : sans mur ${sans.toFixed(2)}, mur sans engins ${mur.toFixed(2)}, mur avec engins ${engins.toFixed(2)}`);
      // Un mur ne rend jamais l'assaut plus facile ; les engins y répondent.
      expect(mur).toBeLessThan(sans - 0.05);
      expect(engins).toBeGreaterThan(mur + 0.05);
    }
    // Au pied d'une capitale, seuls les engins ouvrent le mur à temps.
    const ouvre = (t: Troops): number => moyenne(bataille(t, [30, 0, 0, 0, 0, 0], { kind: 'capitale', tier: 10, walls: murs('capitale', 10) }), 3).duree;
    expect(ouvre([200, 0, 0, 0, 0, 20])).toBeLessThan(ouvre([400, 0, 0, 0, 0, 0]) * 0.6);
  });
  it('un rempart aide les archers, et chaque niveau davantage', () => {
    const T = [20, 0, 20, 0, 0, 0];
    const pertes = [0, 1, 2, 3].map((level) =>
      moyenne(bataille(T, garde('raid', 3), { kind: 'raid', tier: 3, siteId: -1, playerWeaponTier: 1, rampart: level ? { level, segments: 8, gates: 1, towers: 2, onWall: [6, 0, 20, 0, 0, 0] } : null })));
    console.log('raid 3 contre 40 miliciens, rempart 0 à 3 :', pertes.map((p) => `${(p.victoires * 100).toFixed(0)} % / pertes ${(p.pertes * 100).toFixed(0)} %`).join(', '));
    expect(pertes[1]!.pertes).toBeLessThan(pertes[0]!.pertes * 0.8);
    expect(pertes[2]!.pertes).toBeLessThan(pertes[1]!.pertes);
    expect(pertes[3]!.pertes).toBeLessThanOrEqual(pertes[2]!.pertes);
  });
  it('une bataille équilibrée dure de 1 min 30 à 5 minutes', () => {
    const T = [120, 60, 80, 0, 30, 6];
    const d = moyenne(bataille(T, garde('fort', 3), { kind: 'fort', tier: 3, walls: murs('fort', 3) })).duree;
    const e = moyenne(bataille([60, 30, 40, 0, 20, 0], [60, 30, 40, 0, 20, 0])).duree;
    console.log(`durées : fort 3 ${d.toFixed(0)} s, 150 contre 150 ${e.toFixed(0)} s`);
    for (const x of [d, e]) { expect(x).toBeGreaterThan(90); expect(x).toBeLessThan(300); }
  });
});

describe('estimation', () => {
  it('suit le vrai taux de victoire', () => {
    const E = [60, 30, 40, 0, 20, 0];
    const ecarts: string[] = [];
    let somme = 0;
    const facteurs = [0.6, 0.85, 1, 1.15, 1.5];
    for (const k of facteurs) {
      const s = bataille(E.map((n) => Math.round(n * k)), E);
      const e = estimate(s), v = moyenne(s, 80);
      somme += Math.abs(e.winChance - v.victoires);
      ecarts.push(`x${k} : ${e.winChance.toFixed(2)} / ${v.victoires.toFixed(2)}`);
      expect(Math.abs(e.winChance - v.victoires)).toBeLessThan(0.35);
      expect(Math.abs(e.lossRatio - v.pertes)).toBeLessThan(0.25);
    }
    console.log('estimé / réel', ecarts.join(', '));
    expect(somme / facteurs.length).toBeLessThan(0.2);
  });
});
