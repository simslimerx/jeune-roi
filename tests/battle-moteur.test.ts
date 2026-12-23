/** Règles du moteur de bataille : déterminisme, conservation, ordres, murs, fins possibles, vitesse. */
import { describe, expect, it } from 'vitest';
import { UNIT_IDS } from '../src/contracts';
import type { BattleArmy, BattleSetup, Troops } from '../src/contracts';
import { BATTLE } from '../src/battle';
import { Bataille, DUREE_MAX, PROFONDEUR, REGLAGES, Y_MUR, hasard } from '../src/battle/moteur';

const { autoResolve, estimate } = BATTLE;
const total = (t: Troops): number => t.reduce((s, n) => s + n, 0);
const armee = (troops: Troops, hero = false, i = 0): BattleArmy => ({ garrisonId: i, campId: i, name: `G${i}`, troops, hero });
const setup = (player: BattleArmy[], ennemi: Troops, o: Partial<BattleSetup> = {}): BattleSetup => ({
  kind: 'camp', seed: 5, terrain: 4, tier: 1, walls: 0, playerWeaponTier: 2, enemyWeaponTier: 2, playerEfficiency: 1, landing: false,
  player, enemy: { garrisonId: -1, campId: -1, name: 'E', troops: ennemi, hero: false },
  playerEffects: [], heroEffects: [], orders: ['charge', 'volee', 'repli'], pillage: false, autoWin: false, siteId: 0, rampart: null, intel: true, wallLevel: o.walls ? 2 : 0, ...o,
});
const MIXTE = [60, 30, 40, 0, 20, 0];
const nos = (b: Bataille): number[] => b.formations.filter((f) => f.camp === 0).map((f) => f.id);
const jouer = (b: Bataille, sec: number): void => { for (const fin = b.temps + sec; b.temps < fin && !b.fini;) b.avancer(); };

describe('résolution', () => {
  it('est déterministe, et varie avec la graine', () => {
    const s = setup([armee(MIXTE), armee([40, 0, 40, 5, 0, 2], true, 1)], [100, 60, 80, 0, 30, 2], { walls: 4000 });
    const copie = structuredClone(s);
    expect(autoResolve(s)).toEqual(autoResolve(s));
    expect(s).toEqual(copie);
    const issues = new Set(Array.from({ length: 8 }, (_, i) => JSON.stringify(autoResolve({ ...s, seed: i }))));
    expect(issues.size).toBeGreaterThan(1);
  });

  it('ne perd jamais plus que ce qui a été envoyé, sur 300 batailles au hasard', () => {
    const r = hasard(42);
    const t = (max: number): Troops => UNIT_IDS.map((_, i) => (r() < 0.35 ? 0 : Math.floor(r() * max * (i === 5 ? 0.05 : 1))));
    for (let k = 0; k < 300; k++) {
      const raid = r() < 0.3;
      const player = Array.from({ length: 1 + Math.floor(r() * 9) }, (_, i) => armee(t(k % 3 ? 90 : 900), i === 0 && r() < 0.5, i));
      const s = setup(player, t(300), {
        seed: k, kind: raid ? 'raid' : 'fort', walls: raid || r() < 0.4 ? 0 : 5000, pillage: !raid && r() < 0.3,
        playerWeaponTier: (1 + Math.floor(r() * 7)) as 1, enemyWeaponTier: (1 + Math.floor(r() * 7)) as 1,
        rampart: raid && r() < 0.7 ? { level: 1 + Math.floor(r() * 3), segments: 6, gates: 1, towers: 1, onWall: [10, 5, 40, 0, 0, 0] } : null,
      });
      const res = autoResolve(s);
      expect(res.playerLosses).toHaveLength(player.length);
      res.playerLosses.forEach((p, i) => p.forEach((n, u) => { expect(Number.isInteger(n) && n >= 0 && n <= player[i]!.troops[u]!).toBe(true); }));
      res.enemyLosses.forEach((n, u) => { expect(Number.isInteger(n) && n >= 0 && n <= s.enemy.troops[u]!).toBe(true); });
      expect(res.durationSec).toBeLessThanOrEqual(DUREE_MAX + 1);
      if (res.victory && !s.pillage && !raid) expect(res.enemyLosses).toEqual(s.enemy.troops);
    }
  });

  it("une défense non espionnée rend l'estimation imprécise, sans changer la bataille", () => {
    const s = setup([armee(MIXTE)], MIXTE);
    expect(estimate(s).precise).toBe(true);
    expect(estimate({ ...s, intel: false }).precise).toBe(false);
    expect(autoResolve({ ...s, intel: false })).toEqual(autoResolve(s));
  });
  it("lit le niveau du mur ennemi et l'effet wallHp de notre rempart", () => {
    const mur = (wallLevel: number): Bataille => new Bataille(setup([armee(MIXTE)], MIXTE, { walls: 5000, wallLevel }));
    expect([1, 2, 3].map((n) => mur(n).murs[1]!.niveau)).toEqual([1, 2, 3]);
    const rampart = { level: 1, segments: 3, gates: 1, towers: 0, onWall: [0, 0, 5, 0, 0, 0] };
    const nu = new Bataille(setup([armee(MIXTE)], MIXTE, { kind: 'raid', rampart })), fort = new Bataille(setup([armee(MIXTE)], MIXTE, { kind: 'raid', rampart, playerEffects: [{ kind: 'wallHp', value: 0.5 }] }));
    expect(fort.murs[0]!.pvMax).toBeCloseTo(nu.murs[0]!.pvMax * 1.5);
  });

  it('supporte les cas vides', () => {
    expect(autoResolve(setup([armee([0, 0, 0, 0, 0, 0])], MIXTE)).victory).toBe(false);
    expect(autoResolve(setup([armee(MIXTE)], [0, 0, 0, 0, 0, 0]))).toMatchObject({ victory: true, durationSec: 0 });
    expect(estimate(setup([], MIXTE)).winChance).toBe(0);
  });

  it('résout 20 000 soldats par camp en moins de 30 ms, et estime en moins de 50 ms', () => {
    const grand = setup(Array.from({ length: 67 }, (_, i) => armee([100, 60, 80, 10, 40, 8], i === 0, i)), [6000, 5000, 5000, 400, 3000, 600], { kind: 'capitale', tier: 10, walls: 56_800 });
    const petit = setup([armee(MIXTE)], MIXTE);
    const mesure = (f: () => void): number => { const t: number[] = []; for (let i = 0; i < 9; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } return Math.min(...t); }; // le plus court : les autres mesurent la charge de la machine
    const a = mesure(() => autoResolve(grand)), b = mesure(() => estimate(grand)), c = mesure(() => autoResolve(petit)), d = mesure(() => estimate(petit));
    console.log(`20 000 contre 20 000 : résolution ${a.toFixed(1)} ms, estimation ${b.toFixed(1)} ms ; 150 contre 150 : ${c.toFixed(2)} ms, ${d.toFixed(2)} ms`);
    expect(a).toBeLessThan(30);
    expect(b).toBeLessThan(50);
  });

  it('réunit les garnisons nombreuses en corps, et rend les pertes à chacune', () => {
    const player = Array.from({ length: 20 }, (_, i) => armee([10 + i, 0, 10, 0, 0, 0], i === 3, i));
    const b = new Bataille(setup(player, [150, 50, 100, 0, 20, 0]));
    expect(b.corps.filter((c) => c.camp === 0)).toHaveLength(6);
    expect(b.valides(0)).toBe(player.reduce((s, a) => s + total(a.troops), 0));
    const r = b.terminer();
    expect(total(r.playerLosses.map(total))).toBeGreaterThan(0);
  });
});

describe('murs', () => {
  const s = setup([armee([80, 60, 60, 0, 20, 4])], [40, 20, 40, 0, 0, 0], { kind: 'fort', tier: 3, walls: 6000 });
  it('personne ne passe tant que le mur tient, puis la brèche laisse passer', () => {
    const b = new Bataille(s);
    b.autoJoueur = true;
    let breche = false;
    while (!b.fini) {
      b.avancer();
      const mur = b.murs[1]!;
      if (mur.debout) for (const f of b.formations) if (f.active) { if (f.camp === 0) expect(f.y).toBeGreaterThan(Y_MUR[1]); else if (f.etat === 'melee' && !f.surMur) throw new Error('mêlée à travers le mur'); }
      breche ||= b.faits.some((e) => e.type === 'breche');
      b.faits.length = 0;
    }
    expect(breche).toBe(true);
    expect(b.fini!.victory).toBe(true);
  });
  it('les tireurs du mur sont atteignables et protégés, les fantassins derrière ne le sont pas', () => {
    const b = new Bataille(s);
    const mien = b.formations.find((f) => f.camp === 0 && f.unite === 'archer')!, lance = b.formations.find((f) => f.camp === 0 && f.unite === 'lancier')!;
    const archer = b.formations.find((f) => f.camp === 1 && f.unite === 'archer')!, garde = b.formations.find((f) => f.camp === 1 && f.unite === 'lancier')!;
    expect(archer.surMur).toBe(true);
    expect(b.atteignable(mien, archer)).toBe(true);
    expect(b.atteignable(lance, archer)).toBe(false);
    expect(b.atteignable(mien, garde)).toBe(false);
  });
  it("le pillage s'arrête aux abords : les murs restent debout, les défenseurs de l'intérieur aussi", () => {
    const p = { ...s, pillage: true, player: [armee([120, 60, 80, 0, 30, 0])] };
    const b = new Bataille(p);
    const r = b.terminer();
    expect(r.victory).toBe(true);
    expect(b.murs[1]!.pv).toBe(6000);
    expect(total(r.enemyLosses)).toBeLessThan(total(p.enemy.troops));
    expect(r.durationSec).toBeLessThan(autoResolve({ ...p, pillage: false }).durationSec);
  });
  it('sur notre rempart, les archers tirent plus loin et les postés viennent de nos armées', () => {
    const b = new Bataille(setup([armee([20, 0, 30, 0, 0, 0])], [10, 0, 0, 0, 0, 0], { kind: 'raid', rampart: { level: 3, segments: 5, gates: 1, towers: 2, onWall: [5, 0, 50, 0, 0, 0] } }));
    const postes = b.formations.filter((f) => f.surMur);
    expect(postes.map((f) => [f.unite, f.effectif0])).toEqual([['lancier', 5], ['archer', 30]]);
    expect(b.valides(0)).toBe(50);
    expect(b.murs[0]!.portee).toBe(0.4);
    // Un ordre de marche les fait descendre.
    b.commander([postes[0]!.id], { type: 'aller', x: 10, y: 30 });
    expect(postes[0]!.surMur).toBe(false);
  });
  it('un posté redescendu puis laissé libre remonte sur le mur, et le défenseur dominant sort en finir', () => {
    const b = new Bataille(setup([armee([30, 0, 30, 0, 0, 0])], [40, 0, 40, 0, 0, 0], { kind: 'raid', rampart: { level: 2, segments: 5, gates: 1, towers: 2, onWall: [0, 0, 30, 0, 0, 0] } }));
    const archer = b.formations.find((f) => f.surMur)!;
    b.ordonner([archer.id], 'repli');
    jouer(b, 5);
    expect(archer.surMur).toBe(false);
    b.commander([archer.id], { type: 'auto' });
    jouer(b, 20);
    expect(archer.surMur).toBe(true);
    // Un reste d'archers ennemis ne bloque pas la bataille jusqu'à la nuit.
    expect(autoResolve(setup([armee([30, 0, 30, 0, 0, 0])], [0, 0, 20, 0, 0, 0], { kind: 'raid', rampart: { level: 3, segments: 5, gates: 1, towers: 2, onWall: [10, 0, 10, 0, 0, 0] } })).durationSec).toBeLessThan(200);
  });
});

describe('ordres', () => {
  it('aller, attaquer, charge, volée', () => {
    const b = new Bataille(setup([armee([60, 0, 60, 0, 0, 0])], [60, 0, 0, 0, 0, 0]));
    const [lance, archer] = b.formations.filter((f) => f.camp === 0) as [typeof b.formations[0], typeof b.formations[0]];
    b.commander([lance.id], { type: 'aller', x: 6, y: 40 });
    jouer(b, 20);
    expect(Math.hypot(lance.x - 6, lance.y - 40)).toBeLessThan(1);
    expect(b.ordonner([archer.id], 'charge')).toBe(0);
    expect(b.ordonner([lance.id], 'charge')).toBe(1);
    expect(b.ordonner([lance.id], 'charge')).toBe(0);
    expect(lance.chargeAttente).toBe(REGLAGES.chargeRecharge);
    while (!b.fini && archer.etat !== 'tir') b.avancer();
    expect(b.ordonner(nos(b), 'volee')).toBe(1);
    expect(archer.volee).toBeGreaterThan(0);
  });
  it('un ordre non débloqué est refusé, à la main comme en calcul automatique', () => {
    const b = new Bataille(setup([armee(MIXTE)], MIXTE, { orders: [] }));
    for (const o of ['charge', 'volee', 'repli'] as const) expect(b.ordonner(nos(b), o)).toBe(0);
    b.autoJoueur = true;
    while (!b.fini) { b.avancer(); expect(b.faits.some((e) => (e.type === 'charge' || e.type === 'volee') && b.formations[e.id]!.camp === 0)).toBe(false); b.faits.length = 0; }
  });
  it("charger de flanc avec la cavalerie vaut mieux qu'attendre", () => {
    const issue = (charge: boolean): number => {
      const b = new Bataille(setup([armee([0, 0, 0, 0, 30, 0])], [0, 0, 80, 0, 0, 0]));
      if (charge) { while (!b.fini && !b.formations.some((f) => f.camp === 0 && b.formations.some((e) => e.camp === 1 && Math.hypot(e.x - f.x, e.y - f.y) < 11))) b.avancer(); b.ordonner(nos(b), 'charge'); }
      while (!b.fini) b.avancer();
      return total(b.fini.playerLosses[0]!);
    };
    expect(issue(true)).toBeLessThan(issue(false));
  });
  it('repli de tous : retraite avec les survivants ; repli partiel : la bataille continue', () => {
    const b = new Bataille(setup([armee(MIXTE)], MIXTE));
    jouer(b, 15);
    b.commander([nos(b)[0]!], { type: 'repli' });
    jouer(b, 30);
    expect(b.fini).toBeNull();
    b.ordonner(nos(b), 'repli');
    jouer(b, 120);
    expect(b.fini).toMatchObject({ retreated: true, victory: false });
    expect(b.formations.filter((f) => f.camp === 0 && f.active).every((f) => f.y >= PROFONDEUR - 0.3)).toBe(true);
    expect(total(b.fini!.playerLosses[0]!)).toBeLessThan(total(MIXTE) * 0.6);
  });
  it('reprend à la main puis finit tout seul depuis l\'état courant', () => {
    const b = new Bataille(setup([armee(MIXTE)], [40, 20, 20, 0, 0, 0]));
    jouer(b, 30);
    const t = b.temps, pertes = b.formations.map((f) => f.pv);
    const r = b.terminer();
    expect(r.durationSec).toBeGreaterThan(t);
    b.formations.forEach((f, i) => expect(f.pv).toBeLessThanOrEqual(pertes[i]!));
  });
  it('à la limite de temps, l\'attaquant a échoué', () => {
    const attend = (kind: 'camp' | 'raid'): boolean => {
      const b = new Bataille(setup([armee([10, 0, 0, 0, 0, 0])], kind === 'raid' ? [0, 0, 1, 0, 0, 0] : [10, 0, 0, 0, 0, 0], kind === 'raid' ? { kind, rampart: { level: 3, segments: 4, gates: 0, towers: 0, onWall: [0, 0, 0, 0, 0, 0] } } : {}));
      b.commander(nos(b), { type: 'aller', x: 18, y: 54 });
      while (!b.fini) b.avancer();
      expect(b.temps).toBeGreaterThanOrEqual(DUREE_MAX);
      return b.fini.victory;
    };
    expect(attend('camp')).toBe(false);
    expect(attend('raid')).toBe(true);
  });
});

describe('héros, effets, éclat céleste', () => {
  const taux = (s: BattleSetup, nb = 40): number => { let p = 0; for (let i = 0; i < nb; i++) p += total(autoResolve({ ...s, seed: i }).playerLosses.map(total)); return p / nb; };
  it('le roi aide son armée, ne compte pas comme soldat et peut tomber', () => {
    const E = [70, 30, 40, 0, 20, 0];
    expect(taux(setup([armee(MIXTE, true)], E))).toBeLessThan(taux(setup([armee(MIXTE)], E)));
    const b = new Bataille(setup([armee(MIXTE, true)], E));
    expect(b.valides(0)).toBe(150);
    const ecrase = autoResolve(setup([armee([10, 0, 0, 0, 0, 0], true)], [200, 100, 100, 0, 50, 0]));
    expect(ecrase).toMatchObject({ victory: false, heroDown: true });
    expect(autoResolve(setup([armee([200, 100, 100, 0, 0, 0], true)], [10, 0, 0, 0, 0, 0])).heroDown).toBe(false);
  });
  it("les effets du héros ne valent que pour l'armée qu'il mène", () => {
    const e = [{ kind: 'unitStat', unit: '*', stat: 'pv', value: 0.5 }] as BattleSetup['heroEffects'];
    const b = new Bataille(setup([armee([10, 0, 0, 0, 0, 0], true), armee([10, 0, 0, 0, 0, 0], false, 1)], MIXTE, { heroEffects: e }));
    const [a, c] = b.formations.filter((f) => f.unite === 'lancier' && f.camp === 0);
    expect(a!.pvSoldat).toBeCloseTo(c!.pvSoldat * 1.5);
  });
  it("une armée mal entretenue frappe moins fort", () => {
    const E = [50, 25, 30, 0, 15, 0];
    expect(taux(setup([armee(MIXTE)], E, { playerEfficiency: 0.6 }))).toBeGreaterThan(taux(setup([armee(MIXTE)], E)) * 1.2);
  });
  it("l'éclat céleste étourdit une fois par formation, sans décider seul de la bataille", () => {
    const s = setup([armee(MIXTE)], [90, 50, 60, 0, 30, 0], { playerWeaponTier: 7, enemyWeaponTier: 6 });
    const b = new Bataille(s);
    b.autoJoueur = true;
    let eclats = 0, etourdis = 0;
    while (!b.fini) { b.avancer(); eclats += b.faits.filter((e) => e.type === 'eclat').length; b.faits.length = 0; etourdis = Math.max(etourdis, ...b.formations.map((f) => f.etourdi)); }
    expect(eclats).toBeGreaterThan(0);
    expect(eclats).toBeLessThanOrEqual(4);
    expect(etourdis).toBeLessThanOrEqual(REGLAGES.eclatSec);
    // À nombre inférieur d'un tiers, l'éclat ne suffit pas à rendre la victoire certaine.
    let v = 0;
    for (let i = 0; i < 30; i++) v += +autoResolve({ ...s, enemy: { ...s.enemy, troops: [120, 60, 80, 0, 40, 0] }, seed: i }).victory;
    expect(v).toBeLessThan(15);
  });
});
