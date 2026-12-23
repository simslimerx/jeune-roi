/** Intégrité et cohérence des données du jeu (src/data). */
import { describe, expect, it } from 'vitest';
import { Deposit, RES_CATEGORIES, RES_COUNT, RES_KEYS, Res, SHIP_IDS, SiteKind, TERRAIN_COUNT, Terrain, UNIT_COUNT, UNIT_IDS } from '../src/contracts';
import type { Effect, Flow, ResearchDef, Site } from '../src/contracts';
import {
  DATA, INVENTAIRE_TEXTES, nomDeGarnison, nomDeSite, nomIle, nomRessource, recitCratere, recitLegende, royaume, texteBateau, texteBatiment, texteEre,
  texteMode, texteNiveauArmes, texteNiveauCamp, texteNiveauRempart, texteObjectif, texteObjet, texteRang, texteRecette, texteRecherche, texteRessource,
  texteRoute, texteUnite,
} from '../src/data';

const { resources, buildings, recipes, research, ranks, units, ships, balance: q, objectives, legendEffects, eras, heroItems } = DATA;
const bat = (id: string) => {
  const d = buildings.find((b) => b.id === id);
  if (!d) throw new Error(`bâtiment inconnu : ${id}`);
  return d;
};
const uniques = (l: readonly unknown[]) => new Set(l).size === l.length;
const phrases = (t: string) => t.split(/[.!?»](?:\s|$)/).filter((x) => x.trim().length > 2).length;

const rangs: Effect[] = ranks.flatMap((r) => r.effects);
const recherches: Effect[] = research.flatMap((r) => r.effects);
const tousLesEffets: Effect[] = [
  ...rangs, ...recherches, ...recipes.flatMap((r) => r.effects), ...legendEffects.flat(), ...eras.flatMap((e) => e.reward.effects),
  ...heroItems.flatMap((h) => h.effects), ...q.heroPerLevel, q.warehouseGenericEffect,
];
const debloque = new Set([...rangs, ...recherches].flatMap((e) => (e.kind === 'unlock' ? [e.what] : [])));

/** Toutes les listes de débits qui CONSOMMENT ou EXIGENT une ressource, hors recettes. */
const usages: Flow[][] = [
  ...buildings.flatMap((b) => [b.consumes, ...b.modes.map((m) => m.consumes), ...(b.levelDefs ?? []).map((l) => l.consumes)]),
  ...q.regionGates.map((g) => g.needs),
  ...q.weaponTiers.map((w) => w.upkeep),
  ...UNIT_IDS.map((u) => units[u].upkeep),
  q.flowBonuses.map((f) => ({ res: f.res, perMin: f.perUnit })),
  [{ res: Res.Vivres, perMin: Math.max(...q.weaponTiers.map((w) => w.vivresPer100)) }],
];

describe('ressources', () => {
  it('compte 32 ressources dans l’ordre de Res, sur les 7 rangs', () => {
    expect(RES_COUNT).toBe(32);
    expect(resources.map((r) => r.res)).toEqual([...Array(32).keys()]);
    expect(resources.map((r) => r.key)).toEqual([...RES_KEYS]);
    expect(new Set(resources.map((r) => r.unlockRank))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
    expect(new Set(resources.map((r) => r.category))).toEqual(new Set(RES_CATEGORIES));
  });

  it('produit chaque ressource, au plus tard au rang où elle apparaît', () => {
    for (const r of resources) {
      const p = buildings.filter((b) => [b.produces, ...b.modes.map((m) => m.produces)].some((l) => l.some((f) => f.res === r.res)));
      expect(p.length, r.key).toBeGreaterThan(0);
      expect(Math.min(...p.map((b) => b.unlockRank)), r.key).toBe(r.unlockRank);
    }
  });

  it('donne au moins deux usages à chaque ressource, dont une recette', () => {
    for (const r of resources) {
      const enRecette = recipes.filter((x) => x.resources.includes(r.res)).length;
      const ailleurs = usages.filter((l) => l.some((f) => f.res === r.res)).length;
      expect(enRecette, `${r.key} en recette`).toBeGreaterThan(0);
      expect(enRecette + ailleurs, r.key).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('bâtiments', () => {
  it('a des types stables, des ids uniques et des valeurs saines', () => {
    buildings.forEach((b, i) => expect(b.type).toBe(i));
    expect(uniques(buildings.map((b) => b.id))).toBe(true);
    expect(buildings.length).toBeGreaterThanOrEqual(45);
    expect(buildings.length).toBeLessThan(255); // 255 = emplacement libre
    for (const b of buildings) {
      expect(b.cost, b.id).toBeGreaterThan(0);
      expect(b.terrains.length, b.id).toBeGreaterThan(0);
      expect(b.terrains, b.id).not.toContain(Terrain.Mer);
      expect(b.maxLevel, b.id).toBeGreaterThanOrEqual(1);
      for (const f of [...b.produces, ...b.consumes]) expect(f.perMin, b.id).toBeGreaterThan(0);
      if (b.depositOptional) expect(b.deposit, b.id).not.toBe(Deposit.Aucun);
    }
  });

  it('ne consomme jamais une ressource inconnue au rang du bâtiment', () => {
    for (const b of buildings) for (const f of b.consumes) expect(resources[f.res]!.unlockRank, `${b.id} / ${RES_KEYS[f.res]}`).toBeLessThanOrEqual(b.unlockRank);
  });

  it('fige le niveau maximal des bâtiments à tables ou uniques', () => {
    expect(buildings.filter((b) => b.fixedMaxLevel).map((b) => b.id).sort()).toEqual(['camp', 'chateau', 'forge-celeste', 'porte', 'rempart', 'tour-rempart']);
  });

  it('garde les niveaux 4 et 5 intéressants', () => {
    for (const b of buildings.filter((x) => x.category === 'commerce')) {
      // Le niveau 5 ne coûte pas plus, par or gagné, que le 160e étal ou le 25e grand commerce.
      const nieme = b.levelCostMult ** 4 / b.countCostStep;
      expect(nieme, b.id).toBeLessThan(b.unlockRank === 0 ? 160 : b.unlockRank >= 4 ? 45 : 130);
    }
    for (const b of buildings.filter((x) => x.category === 'recolte' || x.category === 'transformation')) if (!b.fixedMaxLevel) expect(b.levelCostMult ** 4, b.id).toBeLessThanOrEqual(16);
  });

  it('impose les règles du mandat', () => {
    expect(bat('chateau')).toMatchObject({ limit: 1, maxLevel: 3, military: 'camp' });
    expect(bat('forge-celeste')).toMatchObject({ limit: 1, needsUnlock: true });
    expect(bat('forge-celeste').consumes.map((f) => f.res).sort()).toEqual([Res.Damas, Res.Celeste]);
    expect(bat('mine-diamants')).toMatchObject({ deposit: Deposit.Diamants, depositOptional: false });
    expect(bat('extracteur')).toMatchObject({ deposit: Deposit.Celeste, depositOptional: false });
    expect(bat('atelier-bois').consumes.map((f) => f.res)).toEqual([Res.Planches]);
    expect(bat('ferme').adjacency?.tags).toContain('rucher');
    expect(bat('ecurie').consumes.map((f) => f.res)).toEqual([Res.Ble]);
    const j = bat('joaillier');
    const rendement = (p: Flow[], c: Flow[]) => p[0]!.perMin / c.reduce((s, f) => s + f.perMin, 0);
    expect(rendement(j.modes[0]!.produces, j.modes[0]!.consumes)).toBeGreaterThan(rendement(j.produces, j.consumes));
    for (const id of ['port', 'chantier', 'phare']) expect(bat(id)).toMatchObject({ needsNavigable: true, naval: id });
  });

  it('a un bâtiment par rôle militaire', () => {
    expect(bat('camp')).toMatchObject({ military: 'camp', maxLevel: 3 });
    const roles = new Set(buildings.map((b) => b.military));
    for (const r of ['camp', 'caserne', 'tir', 'ecurie', 'siege', 'infirmerie']) expect(roles.has(r as never), r).toBe(true);
    for (const u of UNIT_IDS) expect(roles.has(units[u].trainedIn), u).toBe(true);
  });

  it('définit les remparts sur 3 niveaux', () => {
    const murs = buildings.filter((b) => b.wall);
    expect(murs.map((b) => b.wall).sort()).toEqual(['mur', 'porte', 'tour']);
    for (const b of murs) {
      expect(b).toMatchObject({ maxLevel: 3, countCostStep: 0, population: 0, unlockRank: 1, needsUnlock: false });
      expect(b.levelDefs!.map((l) => l.unlock)).toEqual([null, 'f:mur-pierre', 'f:muraille']);
      expect(b.levelDefs!.map((l) => l.consumes.map((f) => f.res))).toEqual([[Res.Planches], [Res.Pierre], [Res.Pierre, Res.Briques, Res.Fer]]);
      expect(b.garrisonSlots).toBeGreaterThan(0);
      expect(b.levelDefs![0]!.cost).toBe(b.cost);
    }
    for (const b of buildings.filter((x) => !x.wall)) expect(b).toMatchObject({ garrisonSlots: 0, levelDefs: null });
  });

  it('n’emploie que des familles existantes dans le voisinage et les effets', () => {
    const cibles = new Set(['*', ...buildings.flatMap((b) => [b.id, ...b.tags])]);
    for (const b of buildings) for (const t of b.adjacency?.tags ?? []) expect(cibles.has(t), `${b.id} -> ${t}`).toBe(true);
    for (const e of tousLesEffets) if (e.kind === 'prodMult' || e.kind === 'upkeepMult') expect(cibles.has(e.target), e.target).toBe(true);
  });

  it('équilibre les chaînes : un producteur alimente entre 1/2 et 3 transformateurs', () => {
    for (const b of buildings.filter((x) => x.category === 'transformation' && x.produces.length)) {
      for (const f of b.consumes) {
        const sortie = Math.max(...buildings.flatMap((p) => p.produces.filter((x) => x.res === f.res).map((x) => x.perMin)));
        expect(sortie / f.perMin, `${b.id} / ${RES_KEYS[f.res]}`).toBeGreaterThanOrEqual(0.5);
        expect(sortie / f.perMin, `${b.id} / ${RES_KEYS[f.res]}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('atteint ~50 000 de Population avec 5 000 bâtiments, donc toute la terre', () => {
    const p = q.population;
    expect(p).toMatchObject({ tilesBase: 400, tilesPerPop: 8, soldiersBase: 100, soldiersPerPop: 2, campsBase: 1, campsSqrtDiv: 3 });
    // Royaume type : seulement des bâtiments courants (ni uniques, ni remparts, ni gisements rares), niveau 1, sans variété.
    const courants = buildings.filter((b) => !b.wall && b.limit === 0 && b.unlockRank <= 4);
    const moyenne = courants.reduce((s, b) => s + b.population, 0) / courants.length;
    expect(moyenne).toBeGreaterThan(9);
    expect(moyenne).toBeLessThan(13);
    expect(5000 * moyenne).toBeGreaterThanOrEqual(50_000);
    expect(p.tilesBase + p.tilesPerPop * 5000 * moyenne).toBeGreaterThan(350_000);
    // Assez de niveaux pour le niveau maximal possible.
    const plus = [...rangs, ...recherches].reduce((s, e) => s + (e.kind === 'buildingMaxLevel' ? e.value : 0), 0);
    expect(plus).toBe(2);
    expect(p.populationLevelMult.length).toBe(5);
    for (const b of buildings.filter((x) => !x.fixedMaxLevel)) expect(b.maxLevel + plus, b.id).toBe(5);
    // Cinq niveaux réduisent beaucoup le nombre de bâtiments nécessaires : 1 000 au niveau 5 permettent déjà ~350 000 cases.
    expect(p.tilesPerPop * 1000 * moyenne * p.populationLevelMult[4]!).toBeGreaterThan(330_000);
  });
});

describe('recettes', () => {
  it('en compte au moins 45, toutes distinctes, de 2 à 4 ressources', () => {
    expect(recipes.length).toBeGreaterThanOrEqual(45);
    expect(uniques(recipes.map((r) => r.id))).toBe(true);
    for (const r of recipes) {
      expect(r.resources.length, r.id).toBeGreaterThanOrEqual(2);
      expect(r.resources.length, r.id).toBeLessThanOrEqual(4);
      expect(uniques(r.resources), r.id).toBe(true);
      expect(r.effects.length, r.id).toBeGreaterThan(0);
      expect(r.rank, r.id).toBe(Math.max(bat('entrepot').unlockRank, ...r.resources.map((x) => resources[x]!.unlockRank)));
    }
    expect(uniques(recipes.map((r) => [...r.resources].sort((a, b) => a - b).join()))).toBe(true);
    const connues = recipes.filter((r) => r.known).length / recipes.length;
    expect(connues).toBeGreaterThan(0.25);
    expect(connues).toBeLessThan(0.42);
  });

  it('contient les 8 recettes imposées', () => {
    const attendues: [string, Res[]][] = [
      ['festin', [Res.Pain, Res.Biere]], ['grand-chantier', [Res.Planches, Res.Pierre, Res.Outils]],
      ['campagne-militaire', [Res.Armes, Res.Vivres, Res.Etoffe]], ['foire', [Res.Laine, Res.Sel]],
      ['haut-fourneau', [Res.Briques, Res.Fer, Res.Charbon]], ['banquet-royal', [Res.Vin, Res.Miel, Res.Pain]],
      ['chevalerie', [Res.Chevaux, Res.Cuir, Res.Armes]], ['milice', [Res.ArmesBois, Res.Pain, Res.Laine]],
    ];
    for (const [id, l] of attendues) expect(new Set(recipes.find((r) => r.id === id)!.resources), id).toEqual(new Set(l));
    expect(recipes.find((r) => r.id === 'festin')!.effects).toEqual([{ kind: 'goldMult', source: 'villages', value: 0.15 }]);
    expect(recipes.find((r) => r.id === 'grand-chantier')!.effects).toEqual([{ kind: 'costMult', target: 'batiments', value: -0.2 }]);
    expect(recipes.find((r) => r.id === 'haut-fourneau')!.effects).toEqual([{ kind: 'prodMult', target: 'forge', value: 0.25 }]);
  });

  it('réserve la portée « rayon » aux effets locaux et varie les effets', () => {
    const locaux = ['prodMult', 'upkeepMult', 'goldMult', 'villageGrowth'];
    for (const r of recipes.filter((x) => x.scope === 'rayon')) for (const e of r.effects) expect(locaux, r.id).toContain(e.kind);
    expect(new Set(recipes.flatMap((r) => r.effects.map((e) => e.kind))).size).toBeGreaterThanOrEqual(18);
  });
});

describe('recherches', () => {
  const parId = new Map<string, ResearchDef>(research.map((r) => [r.id, r]));

  it('en compte au moins 130, dont 24 par branche, sur 7 rangs', () => {
    expect(research.length).toBeGreaterThanOrEqual(130);
    expect(parId.size).toBe(research.length);
    for (const b of ['agriculture', 'industrie', 'commerce', 'autorite', 'armee']) expect(research.filter((r) => r.branch === b).length, b).toBeGreaterThanOrEqual(24);
    expect(new Set(research.map((r) => r.rank)).size).toBe(7);
  });

  it('forme un arbre sans cycle, aux rangs croissants', () => {
    const visiter = (id: string, pile: string[]): void => {
      expect(pile, `cycle : ${[...pile, id].join(' > ')}`).not.toContain(id);
      for (const p of parId.get(id)!.requires) {
        expect(parId.has(p), `${id} exige ${p}`).toBe(true);
        expect(parId.get(p)!.rank, `${id} / ${p}`).toBeLessThanOrEqual(parId.get(id)!.rank);
        if (parId.get(p)!.branch === parId.get(id)!.branch) expect(parId.get(p)!.col).toBeLessThan(parId.get(id)!.col);
        visiter(p, [...pile, id]);
      }
    };
    for (const r of research) visiter(r.id, []);
    expect(uniques(research.map((r) => `${r.branch}/${r.col}/${r.row}`))).toBe(true);
  });

  it('débloque des choses qui existent, et débloque tout ce qui est verrouillé', () => {
    const fonctions = ['f:achat-auto', 'f:mur-pierre', 'f:muraille', 'f:route-pierre', 'f:voie-royale'];
    for (const w of debloque) {
      const [genre, nom] = w.split(':') as [string, string];
      const ok = genre === 'b' ? buildings.some((b) => b.id === nom && b.needsUnlock)
        : genre === 'u' ? UNIT_IDS.some((u) => units[u].unlock === w)
          : genre === 'o' ? ['charge', 'volee', 'repli'].includes(nom)
            : genre === 's' ? nom in ships
              : genre === 'sl' ? ['2', '3'].includes(nom)
                : genre === 'armes' ? q.weaponTiers.some((t) => t.unlock === w)
                  : fonctions.includes(w);
      expect(ok, w).toBe(true);
    }
    const exiges = [
      ...buildings.filter((b) => b.needsUnlock).map((b) => `b:${b.id}`),
      ...buildings.flatMap((b) => (b.levelDefs ?? []).map((l) => l.unlock)),
      ...UNIT_IDS.map((u) => units[u].unlock), ...q.weaponTiers.map((t) => t.unlock), ...q.roadLevels.map((r) => r.unlock),
      ...SHIP_IDS.map((s) => `s:${s}`), 'sl:2', 'sl:3', 'o:charge', 'o:volee', 'o:repli', 'f:achat-auto',
    ];
    for (const w of exiges) if (w) expect(debloque.has(w), w).toBe(true);
    // Un bâtiment verrouillé n'est jamais débloqué avant son rang.
    for (const r of research) for (const e of r.effects) if (e.kind === 'unlock' && e.what.startsWith('b:')) expect(r.rank, e.what).toBeGreaterThanOrEqual(bat(e.what.slice(2)).unlockRank);
  });

  it('mène à 4 cases d’entrepôt et ne rend rien gratuit', () => {
    const somme = (l: Effect[], f: (e: Effect) => boolean) => l.reduce((s, e) => s + (f(e) && 'value' in e ? e.value : 0), 0);
    expect(somme([...rangs, ...recherches], (e) => e.kind === 'warehouseSlots')).toBe(2);
    for (const cible of ['cases', 'batiments', 'routes', 'recherches', 'soumission', 'ameliorations']) expect(somme(tousLesEffets, (e) => e.kind === 'costMult' && e.target === cible), cible).toBeGreaterThan(-0.9);
    for (const k of ['armyUpkeep', 'trainCost']) expect(somme(tousLesEffets, (e) => e.kind === k), k).toBeGreaterThan(-0.6);
  });
});

describe('rangs', () => {
  it('a 7 rangs croissants', () => {
    expect(ranks.map((r) => r.rank)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (let i = 1; i < 7; i++) {
      for (const k of ['needAuthority', 'needPopulation', 'needTiles'] as const) expect(ranks[i]![k], `${i} ${k}`).toBeGreaterThan(ranks[i - 1]![k]);
      expect(ranks[i]!.needVillages).toBeGreaterThanOrEqual(ranks[i - 1]!.needVillages);
      expect(ranks[i]!.needCapitalShare).toBeGreaterThanOrEqual(ranks[i - 1]!.needCapitalShare);
      // La Population exigée permet au moins les cases exigées : jamais de blocage.
      expect(q.population.tilesBase + q.population.tilesPerPop * ranks[i]!.needPopulation, `rang ${i}`).toBeGreaterThanOrEqual(ranks[i]!.needTiles);
    }
    // Avec une seule capitale, toute part > 0 fermerait du contenu jusqu'au couronnement.
    expect(ranks.every((r) => r.needCapitalShare === 0)).toBe(true);
  });
});

describe('armée et bateaux', () => {
  it('définit 6 unités aux forces nettes', () => {
    expect(Object.keys(units).sort()).toEqual([...UNIT_IDS].sort());
    for (const u of UNIT_IDS) {
      expect(units[u].id).toBe(u);
      expect(Object.keys(units[u].versus).length).toBe(UNIT_COUNT);
      expect(units[u].upkeep.some((f) => f.res === Res.Pain), u).toBe(true);
      expect(units[u].trainSec * 50, u).toBeLessThanOrEqual(25 * 60);
    }
    for (const u of ['lancier', 'archer', 'eclaireur'] as const) {
      expect(units[u].unlock).toBeNull();
      expect(units[u].upkeep.map((f) => f.res)).toEqual([Res.Pain]);
    }
    for (const [a, b] of [['lancier', 'cavalier'], ['cavalier', 'archer'], ['archer', 'epeiste'], ['epeiste', 'lancier']] as const) expect(units[a].versus[b] / units[b].versus[a], `${a} > ${b}`).toBeGreaterThan(1.1);
    expect(units.cavalier.upkeep.some((f) => f.res === Res.Chevaux)).toBe(true);
    expect(units.eclaireur.espion).toBeGreaterThan(0);
  });

  it('définit 7 niveaux d’armes croissants', () => {
    const w = q.weaponTiers;
    expect(w.map((t) => t.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(w.map((t) => t.key)).toEqual(['bois', 'fer', 'cuir', 'acier', 'argent', 'damas', 'celeste']);
    expect(w[0]).toMatchObject({ units: ['lancier', 'archer', 'eclaireur'], unlock: null, vivresPer100: 0 });
    expect(w[0]!.upkeep.map((f) => f.res)).toEqual([Res.ArmesBois]);
    expect(w.map((t) => t.trainCostMult)).toEqual([1, 1.5, 2, 3, 4.5, 6, 8]);
    expect(w[6]).toMatchObject({ building: 'forge-celeste', special: 'eclat-celeste' });
    expect(w[6]!.upkeep.map((f) => f.res)).toEqual([Res.Armes, Res.Damas, Res.Celeste]);
    for (let i = 1; i < 7; i++) {
      expect(w[i]!.attaque).toBeGreaterThan(w[i - 1]!.attaque);
      expect(w[i]!.pv).toBeGreaterThan(w[i - 1]!.pv);
      expect(w[i]!.unlock).toBe(`armes:${i + 1}`);
    }
  });

  it('laisse 30 miliciens battre un camp de tier 1', () => {
    // Lanchester quadratique simplifié : puissance = Σ dps × PV, à effectif au carré.
    const force = (n: number[], tier: number): number => {
      const t = q.weaponTiers[tier - 1]!;
      const total = n.reduce((a, b) => a + b, 0);
      const dps = UNIT_IDS.reduce((s, u, i) => s + n[i]! * units[u].attaque * units[u].cadence, 0) * t.attaque;
      const pv = UNIT_IDS.reduce((s, u, i) => s + n[i]! * units[u].pv, 0) * t.pv;
      return total ? dps * pv : 0;
    };
    const camp = (tier: number) => q.siteGarrison.camp.mix.map((m) => m * q.siteGarrison.camp.base * tier ** q.siteGarrison.camp.pow);
    expect(force([20, 0, 10, 0, 0, 0], 1)).toBeGreaterThan(2 * force(camp(1), q.siteWeaponTier[0]!));
    expect(force([20, 0, 10, 0, 0, 0], 1)).toBeLessThan(force(camp(3), q.siteWeaponTier[2]!));
    // Leur entretien tient dans un atelier et une boulangerie de niveau 1.
    expect(0.3 * q.weaponTiers[0]!.upkeep[0]!.perMin).toBeLessThan(bat('atelier-bois').produces[0]!.perMin);
    expect(0.3 * units.lancier.upkeep[0]!.perMin).toBeLessThan(bat('boulangerie').produces[0]!.perMin);
  });

  it('a des tables cohérentes', () => {
    for (const [k, s] of Object.entries(q.siteGarrison)) {
      expect(s.mix.length, k).toBe(UNIT_COUNT);
      expect(s.mix.reduce((a, b) => a + b, 0), k).toBeCloseTo(1);
    }
    for (const l of [q.campLevels, q.castleLevels]) {
      expect(l.map((x) => x.garrisons)).toEqual([1, 1, 3]);
      for (let i = 1; i < 3; i++) for (const k of ['capacity', 'protectRadius', 'authority', 'walls'] as const) expect(l[i]![k]).toBeGreaterThan(l[i - 1]![k]);
    }
    for (const l of [q.wallSlotsLevelMult, q.wallRaidReduction, q.wallAutoTier, q.wallAuthority.chateau, q.wallAuthority.village, q.wallBattle.pv, q.wallBattle.porteeArchers, q.wallBattle.protection]) expect(l.length).toBe(3);
    expect(q.flowBonuses.some((f) => f.res === Res.ArmesBois && f.apply === 'garnison')).toBe(true);
  });

  it('arme les lieux gardés du bois au Damas, jamais en céleste', () => {
    expect(q.siteWeaponTier.length).toBe(10);
    expect(q.siteWeaponTier[0]).toBe(1);
    expect(q.siteWeaponTier[9]).toBe(6);
    for (let i = 1; i < 10; i++) expect(q.siteWeaponTier[i]!).toBeGreaterThanOrEqual(q.siteWeaponTier[i - 1]!);
    expect(q.siteWallsTierPow).toBeGreaterThan(0);
  });

  it('a 24 objets de héros ou plus, sur 4 emplacements et 4 raretés', () => {
    expect(heroItems.length).toBeGreaterThanOrEqual(24);
    expect(uniques(heroItems.map((h) => h.id))).toBe(true);
    for (const s of ['arme', 'armure', 'monture', 'talisman']) for (const r of [1, 2, 3, 4]) expect(heroItems.some((h) => h.slot === s && h.rarity === r), `${s} ${r}`).toBe(true);
  });

  it('a 3 bateaux, dont un seul transporte l’armée', () => {
    expect(Object.keys(ships).sort()).toEqual([...SHIP_IDS].sort());
    for (const s of SHIP_IDS) expect(ships[s].id).toBe(s);
    expect(SHIP_IDS.filter((s) => ships[s].troops > 0)).toEqual(['guerre']);
  });
});

describe('équilibrage', () => {
  it('a un tableau de 11 valeurs par terrain', () => {
    for (const t of [q.tileBasePrice, q.tileTaxPerMin, q.roadCost]) expect(t.length).toBe(TERRAIN_COUNT);
    expect(q.tileBasePrice[Terrain.Mer]).toBe(Infinity);
    expect(q.tileBasePrice.slice(1).every((p) => p > 0 && Number.isFinite(p))).toBe(true);
    expect(q.roadCost[Terrain.Fleuve]).toBeGreaterThan(q.roadCost[Terrain.Riviere]!);
  });

  it('laisse acheter 5 cases, une ferme et un étal dès le départ', () => {
    const prix = 5 * q.tileBasePrice[Terrain.Plaine]! * (1 + (4 / q.tileDistScale) ** q.tileDistPow);
    expect(prix + bat('ferme').cost + bat('etal').cost).toBeLessThan(q.startGold);
    expect(bat('chateau').goldPerMin).toBeGreaterThan(0);
  });

  it('n’exige aux paliers de région que des débits produits partout, de plus en plus loin', () => {
    for (let i = 1; i < q.regionGates.length; i++) expect(q.regionGates[i]!.minDist).toBeGreaterThan(q.regionGates[i - 1]!.minDist);
    for (const g of q.regionGates) for (const n of g.needs) expect(resources[n.res]!.unlockRank).toBeLessThanOrEqual(4);
  });

  it('ne rend pas rentable de paver toutes les cases', () => {
    // Au pire : tous les rabais et tous les bonus d'or des routes à la fois.
    const somme = (f: (e: Effect) => boolean) => tousLesEffets.reduce((t, e) => t + (f(e) && 'value' in e ? e.value : 0), 0);
    const rabais = 1 + somme((e) => e.kind === 'costMult' && e.target === 'routes');
    const chevaux = q.flowBonuses.find((x) => x.apply === 'routes')!.max;
    const bonus = 1 + chevaux + somme((e) => e.kind === 'goldMult' && (e.source === 'routes' || e.source === 'tout'));
    for (const r of q.roadLevels) expect((q.roadCost[Terrain.Plaine]! * r.costMult * rabais) / (q.roadGoldPerMinPerTile * r.goldMult * bonus), r.key).toBeGreaterThan(90);
    expect(q.brushBase).toBeGreaterThanOrEqual(1);
  });

  it('a 3 niveaux de route croissants', () => {
    expect(q.roadLevels.map((r) => r.unlock)).toEqual([null, 'f:route-pierre', 'f:voie-royale']);
    for (let i = 1; i < 3; i++) for (const k of ['costMult', 'prodBonus', 'marchBonus', 'goldMult'] as const) expect(q.roadLevels[i]![k]).toBeGreaterThan(q.roadLevels[i - 1]![k]);
  });

  it('fait payer la soumission, sans jamais la rendre rentable', () => {
    const somme = (k: 'costMult' | 'lootMult') => tousLesEffets.reduce((t, e) => t + (e.kind === k && (e.kind === 'lootMult' || e.target === 'soumission') ? e.value : 0), 0);
    expect(somme('costMult')).toBeGreaterThanOrEqual(-0.5001);
    for (const g of ['camp', 'fort', 'capitale'] as const) {
      for (let tier = 1; tier <= 10; tier++) {
        const prix = q.bribeCost[g] * tier ** q.bribeTierPow;
        expect(prix, `${g} ${tier}`).toBeGreaterThan(q.lootGold[g] * tier);
        if (tier >= 3) expect(prix * (1 + somme('costMult')), `${g} ${tier}`).toBeGreaterThan(q.lootGold[g] * tier * (1 + somme('lootMult')));
        // Coût d'une armée régulière aussi nombreuse que la défense : nettement moins cher.
        const s = q.siteGarrison[g];
        const armee = s.mix.reduce((t, m, u) => t + m * s.base * tier ** s.pow * units[UNIT_IDS[u]!].trainGold, 0) * q.weaponTiers[q.siteWeaponTier[tier - 1]! - 1]!.trainCostMult;
        expect(prix / armee, `${g} ${tier}`).toBeGreaterThan(2);
      }
    }
  });

  it('garde les raids légers et les constantes de l’armée saines', () => {
    const r = q.siteGarrison.raid;
    expect(r.mix[UNIT_IDS.indexOf('cavalier')]).toBeLessThanOrEqual(0.2);
    expect(r.base * 3 ** r.pow).toBeLessThan(32);
    expect(q.subdued.capitale.goldPerMin).toBe(q.villageGold[4]);
    expect(q.subdued.capitale.authority).toBe(q.castleLevels[2]!.authority);
    expect(q.heroXp.capitale).toBeGreaterThan(q.heroXp.fort);
    for (const p of [q.raidUndefendedOdds, q.noBedDeathShare, q.spy.minOdds, q.spy.maxOdds, q.spy.lossShare, q.heroXp.defeatShare]) {
      expect(p).toBeGreaterThan(0);
      expect(p).toBeLessThan(1);
    }
    expect(q.spy.minOdds).toBeLessThan(q.spy.maxOdds);
  });

  it('a 5 niveaux de village et un premier raid après une heure', () => {
    expect(q.villageGold.length).toBe(5);
    expect(q.villageGrowSec.length).toBe(4);
    expect(q.raidGraceSec).toBe(3600);
  });

  it('garde les recettes de fer céleste à portée d’un seul extracteur', () => {
    const x = bat('extracteur');
    expect(x.produces[0]!.perMin * x.maxLevel).toBeGreaterThanOrEqual(q.warehouseFlowPerSlot);
  });
});

describe('objectifs, légendes et Ères', () => {
  it('a au moins 60 objectifs réalisables, le premier en un achat', () => {
    expect(objectives.length).toBeGreaterThanOrEqual(60);
    expect(uniques(objectives.map((o) => o.id))).toBe(true);
    expect(objectives[0]!.goal).toEqual({ kind: 'tiles', count: (2 * q.startRadius + 1) ** 2 + 1 });
    let rang = 0;
    for (const o of objectives) {
      const g = o.goal;
      expect(o.rewardGold).toBeGreaterThan(0);
      if (g.kind === 'build') expect(bat(g.building).unlockRank, o.id).toBeLessThanOrEqual(rang);
      if (g.kind === 'flow') expect(resources[g.res]!.unlockRank, o.id).toBeLessThanOrEqual(rang);
      if (g.kind === 'recipes') expect(g.count).toBeLessThanOrEqual(recipes.length);
      if (g.kind === 'rank') {
        expect(g.rank).toBe(rang + 1);
        rang = g.rank;
      }
    }
    expect(rang).toBe(6);
  });

  it('a 20 effets de légende et au moins 8 Ères de plus en plus dures', () => {
    expect(legendEffects.length).toBe(20);
    for (const e of legendEffects) expect(e.length).toBeGreaterThan(0);
    expect(eras.length).toBeGreaterThanOrEqual(8);
    expect(uniques(eras.map((e) => e.key))).toBe(true);
    expect(new Set(eras.map((e) => e.origin)).size).toBe(3);
    expect(new Set(eras.map((e) => e.reward.kind)).size).toBe(3);
    eras.forEach((e, i) => {
      expect(e.capitals).toBeGreaterThanOrEqual(1);
      expect(e.capitals).toBeLessThanOrEqual(5);
      expect(e.reward.effects.length).toBeGreaterThan(0);
      if (i) {
        expect(e.tierBonus).toBeGreaterThan(eras[i - 1]!.tierBonus);
        expect(e.enemyWeaponTier).toBeGreaterThanOrEqual(eras[i - 1]!.enemyWeaponTier);
      }
    });
  });
});

describe('textes', () => {
  it('nomme chaque id, sans texte orphelin', () => {
    const t = INVENTAIRE_TEXTES;
    const paires: [string[], string[]][] = [
      [t.ids.batiments, buildings.map((b) => b.id)], [t.ids.recettes, recipes.map((r) => r.id)], [t.ids.recherches, research.map((r) => r.id)],
      [t.ids.objectifs, objectives.map((o) => o.id)], [t.ids.eres, eras.map((e) => e.key)], [t.ids.objets, heroItems.map((h) => h.id)],
    ];
    for (const [textes, ids] of paires) expect([...textes].sort()).toEqual([...ids].sort());
    expect(t).toMatchObject({ ressources: 32, terrains: 11, gisements: 10, rangs: 7, niveauxArmes: 7, legendes: 20, crateres: 8, royaumes: 20 });
  });

  it('ne laisse aucun texte vide et garde des descriptions courtes', () => {
    const tous = [
      ...resources.map((r) => texteRessource(r.res)), ...buildings.map((b) => texteBatiment(b.id)), ...recipes.map((r) => texteRecette(r.id)),
      ...research.map((r) => texteRecherche(r.id)), ...objectives.map((o) => texteObjectif(o.id)), ...ranks.map((r) => texteRang(r.rank)),
      ...UNIT_IDS.map(texteUnite), ...SHIP_IDS.map(texteBateau), ...q.weaponTiers.map((w) => texteNiveauArmes(w.tier)), ...heroItems.map((h) => texteObjet(h.id)),
      ...q.roadLevels.map((r) => texteRoute(r.key)), ...bat('rempart').levelDefs!.map((l) => texteNiveauRempart(l.key)),
      ...[1, 2, 3].flatMap((n) => [texteNiveauCamp(n), texteNiveauCamp(n, true)]), texteMode(''), ...bat('joaillier').modes.map((m) => texteMode(m.key)),
      ...eras.flatMap((e) => [texteEre(e.key), texteEre(e.key).recompense]),
    ];
    for (const x of tous) {
      expect(x.nom.length).toBeGreaterThan(1);
      expect(x.desc.length, x.nom).toBeGreaterThan(5);
      expect(x.desc.length, x.nom).toBeLessThanOrEqual(100);
    }
    for (const r of recipes) expect(texteRecette(r.id).indice.length, r.id).toBeGreaterThan(10);
    expect(uniques(recipes.map((r) => texteRecette(r.id).nom))).toBe(true);
    expect(uniques(research.map((r) => texteRecherche(r.id).nom))).toBe(true);
    expect(uniques(buildings.map((b) => texteBatiment(b.id).nom))).toBe(true);
  });

  it('ne livre pas une ressource par son nom dans l’indice d’une recette cachée', () => {
    for (const r of recipes.filter((x) => !x.known)) {
      const indice = texteRecette(r.id).indice.toLowerCase();
      for (const x of r.resources) expect(indice.includes(nomRessource(x).toLowerCase()), `${r.id} : ${nomRessource(x)}`).toBe(false);
    }
  });

  it('raconte des récits de la bonne longueur', () => {
    for (let i = 0; i < 20; i++) {
      const n = phrases(recitLegende(i).texte);
      expect(n, recitLegende(i).titre).toBeGreaterThanOrEqual(3);
      expect(n, recitLegende(i).titre).toBeLessThanOrEqual(6);
    }
    for (let i = 0; i < 8; i++) expect(recitCratere(i).texte.length).toBeGreaterThan(60);
    for (const e of eras) {
      expect(texteEre(e.key).annonce.length).toBeGreaterThan(10);
      expect(phrases(texteEre(e.key).recit), e.key).toBeGreaterThanOrEqual(3);
    }
    expect(uniques([...Array(20).keys()].map((i) => royaume(i).capitale))).toBe(true);
  });

  it('nomme les lieux de façon déterministe et variée', () => {
    const lieu = (id: number, kind: SiteKind, realm = -1): Site => ({ id, kind, x: 0, y: 0, guardRadius: 0, tier: 1, island: false, realm, legendId: kind === SiteKind.Legende || kind === SiteKind.Cratere ? id % 8 : -1 });
    const noms = [...Array(400).keys()].map((i) => nomDeSite(lieu(i, SiteKind.Village), 1234));
    expect(noms).toEqual([...Array(400).keys()].map((i) => nomDeSite(lieu(i, SiteKind.Village), 1234)));
    expect(new Set(noms).size).toBeGreaterThan(370);
    expect(nomDeSite(lieu(3, SiteKind.Village), 99)).not.toBe(noms[3]);
    for (let k = 0; k <= 6; k++) expect(nomDeSite(lieu(5, k as SiteKind, 2), 7).length).toBeGreaterThan(3);
    expect(nomDeSite(lieu(1, SiteKind.Capitale, 4), 7)).toBe(royaume(4).capitale);
    expect(nomDeSite(lieu(1, SiteKind.Capitale, 24), 7)).not.toBe(royaume(4).capitale);
    expect(nomIle(2, 7)).toBe(nomIle(2, 7));
    expect(nomDeGarnison(2, 'Ormeval')).toBe('2e garnison d\'Ormeval');
    expect(nomDeGarnison(1, 'Longueval')).toBe('1re garnison de Longueval');
  });
});
