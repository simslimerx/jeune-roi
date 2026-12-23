/** Équilibre des batailles : qui bat qui, armes, murs, remparts. Tout part des données réelles. */
import { describe, expect, it } from 'vitest';
import { UNIT_IDS } from '../src/contracts';
import type { BattleKind, BattleSetup, Troops, UnitId, WeaponTier } from '../src/contracts';
import { DATA } from '../src/data';
import { Bataille } from '../src/battle/moteur';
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

describe('le nombre compte, pas le découpage', () => {
  const LIGNE = [0.27, 0.42, 0.28, 0, 0, 0.03];
  const troupe = (n: number, mix = LIGNE): Troops => mix.map((m) => Math.round(m * n));
  const siege = (n: number, k: number, armes: WeaponTier, tier: number, mix = LIGNE): BattleSetup => {
    const t = troupe(n, mix);
    return {
      ...bataille(t, garde('capitale', tier), { kind: 'capitale', tier, walls: murs('capitale', tier), playerWeaponTier: armes, enemyWeaponTier: DATA.balance.siteWeaponTier[tier - 1]! }),
      player: Array.from({ length: k }, (_, i) => ({ garrisonId: i, campId: i, name: '', hero: false, troops: t.map((x) => Math.floor(x / k) + (i < x % k ? 1 : 0)) })),
    };
  };
  const taux = (s: BattleSetup, resoudre: (x: BattleSetup) => { victory: boolean } = autoResolve, nb = 16): number => {
    let v = 0;
    for (let i = 0; i < nb; i++) v += +resoudre({ ...s, seed: i * 7919 + 1 }).victory;
    return v / nb;
  };
  /** Bataille jouée sans calcul automatique : les garnisons gardent leurs formations à elles. */
  const jouee = (s: BattleSetup): { victory: boolean } => new Bataille(s).terminer();

  it('calcul automatique et estimation : même résultat pour 1, 3, 8 ou 15 garnisons', () => {
    for (const n of [3300, 3600, 4000]) {
      const v = [1, 3, 8, 15].map((k) => taux(siege(n, k, 6, 10))), e = [1, 3, 8, 15].map((k) => estimate(siege(n, k, 6, 10)).winChance);
      expect(Math.max(...v) - Math.min(...v)).toBeLessThan(0.01);
      expect(Math.max(...e) - Math.min(...e)).toBeLessThan(0.01);
    }
  });
  it("à l'écran aussi, le découpage ne change l'effectif nécessaire que de 25 % au plus", () => {
    const besoin = [1, 3, 8, 15].map((k) => [3400, 3600, 3800, 4000, 4200, 4400, 4600, 5000, 5500, 6500].find((n) => taux(siege(n, k, 6, 10), jouee, 8) >= 0.75) ?? Infinity);
    console.log('capitale 10 en Damas, effectif nécessaire à l\'écran pour 1, 3, 8, 15 garnisons :', besoin.join(', '));
    expect(Math.max(...besoin) / Math.min(...besoin)).toBeLessThanOrEqual(1.25);
  });
  it.each([[6, 10, 3500], [5, 10, 4300], [4, 7, 1900], [3, 5, 850]] as [WeaponTier, number, number][])('ajouter des soldats ne diminue jamais les chances (armes %i, capitale %i)', (armes, tier, n) => {
    const v = [0.9, 1, 1.1, 1.2, 1.5, 2].map((k) => taux(siege(Math.round(n * k), 5, armes, tier)));
    const e = [0.9, 1, 1.1, 1.2, 1.5, 2].map((k) => estimate(siege(Math.round(n * k), 5, armes, tier)).winChance);
    console.log(`armes ${armes}, capitale ${tier}, ${n} x 0,9 à 2 : ${v.map((x) => x.toFixed(2)).join(' ')} | estimé ${e.map((x) => x.toFixed(2)).join(' ')}`);
    // Une graine de tolérance : la fortune de chaque bataille varie.
    for (let i = 1; i < v.length; i++) { expect(v[i]!).toBeGreaterThanOrEqual(v[i - 1]! - 0.07); expect(e[i]!).toBeGreaterThanOrEqual(e[i - 1]! - 0.07); }
    expect(v.at(-1)).toBe(1);
  });

  /** Effectif nécessaire, en proportion des défenseurs. */
  const necessaire = (armes: WeaponTier, tier: number, mix: number[], pas = 1.04): number => {
    const d = total(garde('capitale', tier));
    for (let q = 0.4; q < 4; q *= pas) if (taux(siege(Math.round(d * q), 1, armes, tier, mix), autoResolve, 8) >= 0.75) return q;
    return Infinity;
  };
  const engins = (e: number): number[] => [0.28 * (1 - e), 0.43 * (1 - e), 0.29 * (1 - e), 0, 0, e];
  it('contre une capitale, les engins font gagner nettement plus tôt, et sans eux le siège reste possible', () => {
    for (const [armes, tier] of [[5, 10], [6, 10], [4, 7]] as [WeaponTier, number][]) {
      const [sans, peu, bien] = [0, 0.03, 0.1].map((e) => necessaire(armes, tier, engins(e))) as [number, number, number];
      console.log(`capitale ${tier}, armes ${armes} : effectif nécessaire x${sans.toFixed(2)} sans engins, x${peu.toFixed(2)} avec 3 %, x${bien.toFixed(2)} avec 10 %`);
      expect(bien).toBeLessThan(sans * 0.8);
      expect(peu).toBeLessThan(sans);
      expect(sans).toBeLessThan(2.1);
    }
  });
  it("chaque niveau d'armes réduit l'effectif nécessaire d'un cran sensible", () => {
    // Moyenne sur trois capitales : le seuil d'un seul lieu bouge de quelques pour cent selon la manœuvre.
    const q = [2, 3, 4, 5, 6, 7].map((a) => Math.cbrt([5, 7, 10].reduce((p, tier) => p * necessaire(a as WeaponTier, tier, engins(0.06), 1.02), 1)));
    console.log('capitales 5, 7 et 10, effectif nécessaire, armes 2 à 7 :', q.map((x, i) => `x${x.toFixed(2)}${i ? ` (${Math.round((x / q[i - 1]! - 1) * 100)} %)` : ''}`).join(' '));
    for (let i = 1; i < q.length; i++) { expect(q[i]! / q[i - 1]!).toBeLessThan(0.92); expect(q[i]! / q[i - 1]!).toBeGreaterThan(0.6); }
  });
  it('se replier tôt coûte nettement moins cher que se battre jusqu\'au bout', () => {
    const s = bataille([60, 30, 40, 0, 20, 0], [100, 60, 70, 0, 30, 0]);
    const pertes = (quand: number, comment: 'bouton' | 'ordre'): number => {
      let p = 0;
      for (let i = 0; i < 12; i++) {
        const b = new Bataille({ ...s, seed: i });
        // On décroche une fois les premières pertes subies.
        while (!b.fini && b.valides(0) > 150 * (1 - quand)) b.avancer();
        if (!b.fini && comment === 'bouton') b.retraite();
        if (!b.fini) b.ordonner(b.formations.filter((f) => f.camp === 0).map((f) => f.id), 'repli');
        while (!b.fini) b.avancer();
        p += total(b.fini.playerLosses[0]!) / 150;
      }
      return p / 12;
    };
    const fin = pertes(1, 'bouton'), tot = pertes(0.1, 'bouton'), mi = pertes(0.4, 'bouton'), ordre = pertes(0.1, 'ordre');
    console.log(`défaite jusqu'au bout ${(fin * 100).toFixed(0)} %, retraite à 10 % de pertes ${(tot * 100).toFixed(0)} %, à 40 % ${(mi * 100).toFixed(0)} %, ordre de repli à 10 % ${(ordre * 100).toFixed(0)} %`);
    expect(tot).toBeLessThan(0.3);
    expect(mi).toBeLessThan(fin * 0.75);
    expect(ordre).toBeLessThan(fin * 0.75);
  });
});
