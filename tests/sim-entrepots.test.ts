/** Entrepôts : recettes, découverte, portée, non-cumul, efficacité. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameSim, SaveData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';

const monde = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
const depart = monde.startY * MAP_SIZE + monde.startX;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const distance = (a: number, b: number): number => Math.hypot((a % MAP_SIZE) - (b % MAP_SIZE), Math.floor(a / MAP_SIZE) - Math.floor(b / MAP_SIZE));
const R = DATA.balance.warehouseRadius;
const PART = DATA.balance.warehouseFlowPerSlot;
const GENERIQUE = (DATA.balance.warehouseGenericEffect as { value: number }).value;
/** Valeur d'un effet d'une recette, lue dans les données. */
const valeur = (recette: string, quoi: string): number =>
  DATA.recipes.find((r) => r.id === recette)!.effects.reduce((v, e) => ([e.kind, (e as { target?: string }).target, (e as { source?: string }).source].includes(quoi) ? v + (e as { value: number }).value : v), 0);
const SEMAILLES = valeur('semailles', 'champ');

/** Partie riche (rayon 40) ; toutes les ressources coulent à flots, sauf mention contraire. */
function riche(abondance = true): GameSim {
  const s = createGame(monde, DATA);
  s.enableCheats();
  s.cheatAddGold(1e12);
  const l: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    if (distance(i, depart) <= 40 && monde.terrain[i] !== Terrain.Mer && monde.guardOf[i] < 0 && !(s.state.tileFlags[i] & TileFlag.Owned)) l.push(i);
  }
  prendreCases(noyau(s), l);
  const j = noyau(s);
  j.etat.rank = 2; // entrepôts et tavernes, sans aucune recherche
  j.sale.effets = true;
  if (abondance) j.reservations.fill(-10_000);
  finir(j);
  return s;
}
/** Pose le bâtiment au plus près de `centre`, à au moins `min` cases. */
function pres(s: GameSim, id: string, centre: number, min = 1): number {
  let mieux = -1;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (!(s.state.tileFlags[i] & TileFlag.Owned) || distance(i, centre) < min) continue;
    if ((mieux < 0 || distance(i, centre) < distance(mieux, centre)) && s.canBuild(type(id), i).ok) mieux = i;
  }
  const r = s.build(type(id), mieux);
  if (!r.ok) throw new Error(r.reason);
  return r.id;
}
const lm = (s: GameSim, id: number): number => s.state.buildings.localMult[id];
const ou = (s: GameSim, id: number): number => s.state.buildings.tile[id];

describe('assignation', () => {
  it('reconnaît la recette sans ordre, la découvre une fois, réserve les débits', () => {
    const s = riche();
    const w = pres(s, 'entrepot', depart);
    const decouvertes: string[] = [];
    s.on('recipeDiscovered', (e) => decouvertes.push(e.recipeId));
    const avant = s.flows()[Res.Miel].used;
    expect(s.setWarehouse(w, [Res.Miel, Res.Ble])).toEqual({ ok: true, recipeId: 'semailles', discovered: true });
    expect(s.setWarehouse(w, [Res.Ble, Res.Miel])).toEqual({ ok: true, recipeId: 'semailles', discovered: false });
    expect(decouvertes).toEqual(['semailles']);
    expect(s.discoveredRecipes()).toEqual(['semailles']);
    expect([...s.state.buildings.slots.slice(w * 4, w * 4 + 4)]).toEqual([Res.Ble, Res.Miel, 255, 255]);
    expect(s.flows()[Res.Miel].used - avant).toBeCloseTo(PART);
    s.upgrade(w);
    expect(s.flows()[Res.Miel].used - avant).toBeCloseTo(2 * PART);
    expect(s.setWarehouse(w, [])).toEqual({ ok: true, recipeId: null, discovered: false });
    expect(s.flows()[Res.Miel].used).toBe(avant);
    expect(s.activeRecipes()).toEqual([]);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('refuse les mauvaises listes et suit les cases débloquées', () => {
    const s = riche();
    const w = pres(s, 'entrepot', depart);
    const f = pres(s, 'ferme', depart);
    const non = { ok: false, reason: 'invalide' };
    expect(s.setWarehouse(f, [Res.Ble, Res.Miel])).toEqual(non);
    expect(s.setWarehouse(w, [Res.Ble])).toEqual(non);
    expect(s.setWarehouse(w, [Res.Ble, Res.Ble])).toEqual(non);
    expect(s.setWarehouse(w, [Res.Ble, 99 as Res])).toEqual(non);
    expect(s.warehouseSlots()).toBe(2);
    expect(s.setWarehouse(w, [Res.Bois, Res.Planches, Res.Pierre])).toEqual({ ok: false, reason: 'verrouille' });
    s.cheatUnlockAll();
    expect(s.warehouseSlots()).toBe(4);
    expect(s.setWarehouse(w, [Res.Bois, Res.Planches, Res.Pierre])).toMatchObject({ ok: true, recipeId: 'bornage' });
  });

  it('ne révèle rien tant que l’entrepôt ne reçoit rien', () => {
    const s = riche(false);
    const w = pres(s, 'entrepot', depart);
    expect(s.setWarehouse(w, [Res.Ble, Res.Miel])).toMatchObject({ discovered: false });
    expect(s.efficiency(w)).toBe(0);
    const decouvertes: string[] = [];
    s.on('recipeDiscovered', (e) => decouvertes.push(e.recipeId));
    for (const id of ['ferme', 'ferme', 'rucher', 'bucheron', 'scierie']) pres(s, id, depart, 20);
    expect(decouvertes).toEqual(['semailles']);
  });
});

describe('portée et non-cumul', () => {
  it('recette de rayon : dedans oui, dehors non, jamais deux fois', () => {
    const s = riche();
    const w1 = pres(s, 'entrepot', depart);
    const dedans = pres(s, 'ferme', ou(s, w1), 2);
    const dehors = pres(s, 'ferme', ou(s, w1), R + 1);
    const base = lm(s, dedans);
    s.setWarehouse(w1, [Res.Ble, Res.Miel]);
    expect(lm(s, dedans)).toBeCloseTo(base * (1 + SEMAILLES), 5);
    expect(lm(s, dehors)).toBeCloseTo(1, 5);
    expect(s.previewLocalMult(type('ferme'), ou(s, dedans))).toBeCloseTo(lm(s, dedans), 5);
    // Un second entrepôt identique ne change rien pour cette ferme.
    const w2 = pres(s, 'entrepot', ou(s, w1));
    s.setWarehouse(w2, [Res.Miel, Res.Ble]);
    expect(lm(s, dedans)).toBeCloseTo(base * (1 + SEMAILLES), 5);
    expect(s.activeRecipes()[0]).toEqual({ buildingId: w1, recipeId: 'semailles', effective: true });
    expect(s.activeRecipes()[1].recipeId).toBe('semailles');
    // Mieux : le plus haut niveau l'emporte (+25 % d'effet), l'autre ne sert plus à rien ici.
    s.upgrade(w2);
    expect(lm(s, dedans)).toBeCloseTo(base * (1 + 1.25 * SEMAILLES), 5);
    // Une recette différente, elle, s'ajoute.
    const w3 = pres(s, 'entrepot', ou(s, w1));
    s.setWarehouse(w3, [Res.Bois, Res.Farine]);
    expect(s.activeRecipes()[2]).toMatchObject({ recipeId: null });
    expect(lm(s, dedans)).toBeCloseTo(base * (1 + 1.25 * SEMAILLES + GENERIQUE), 5);
    expect(recomputeAll(s)).toEqual([]);
    s.demolish(w2);
    expect(lm(s, dedans)).toBeCloseTo(base * (1 + SEMAILLES + GENERIQUE), 5);
    s.demolish(w1);
    s.demolish(w3);
    expect(lm(s, dedans)).toBeCloseTo(base, 5);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('un entrepôt entièrement couvert par un meilleur n’est pas « effective »', () => {
    const s = riche();
    const w1 = pres(s, 'entrepot', depart);
    const w2 = pres(s, 'entrepot', ou(s, w1));
    pres(s, 'ferme', ou(s, w1), 2);
    s.upgrade(w2);
    for (const w of [w1, w2]) s.setWarehouse(w, [Res.Ble, Res.Miel]);
    // Tout ce qui est bâti est près des deux.
    expect(s.activeRecipes().map((a) => a.effective)).toEqual([false, true]);
  });

  it('deux mélanges génériques ne se cumulent pas', () => {
    const s = riche();
    const w = pres(s, 'entrepot', depart);
    const f = pres(s, 'ferme', ou(s, w), 2);
    const base = lm(s, f);
    s.setWarehouse(w, [Res.Bois, Res.Farine]);
    expect(lm(s, f)).toBeCloseTo(base * (1 + GENERIQUE), 5);
    const w2 = pres(s, 'entrepot', ou(s, w));
    s.setWarehouse(w2, [Res.Bois, Res.Poisson]);
    expect(lm(s, f)).toBeCloseTo(base * (1 + GENERIQUE), 5);
  });

  it('recette de royaume : une fois en tout, dans les effets', () => {
    const s = riche();
    const i = depart + 60;
    const prix = s.tilePrice(i);
    s.cheatUnlockAll();
    const e0 = s.effectSum('costMult', 'cases');
    const w1 = pres(s, 'entrepot', depart);
    const w2 = pres(s, 'entrepot', depart, 30);
    s.setWarehouse(w1, [Res.Bois, Res.Planches, Res.Pierre]);
    expect(s.effectSum('costMult', 'cases')).toBeCloseTo(e0 + valeur('bornage', 'cases'));
    s.setWarehouse(w2, [Res.Pierre, Res.Planches, Res.Bois]);
    expect(s.effectSum('costMult', 'cases')).toBeCloseTo(e0 + valeur('bornage', 'cases'));
    expect(s.activeRecipes().map((a) => a.effective)).toEqual([true, false]);
    expect(s.tilePrice(i)).toBeLessThan(prix);
    s.demolish(w1);
    expect(s.activeRecipes().map((a) => a.effective)).toEqual([true]);
    s.demolish(w2);
    expect(s.effectSum('costMult', 'cases')).toBeCloseTo(e0);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('sert l’or des commerces, des villages et des impôts du rayon', () => {
    const s = riche();
    const v = monde.sites.filter((x) => x.kind === SiteKind.Village).map((x) => ({ x, d: distance(x.y * MAP_SIZE + x.x, depart) })).sort((a, b) => a.d - b.d)[0].x;
    const iv = v.y * MAP_SIZE + v.x;
    s.buildRoad(s.routeRoad(depart, iv, 1)!.tiles, 1);
    const w = pres(s, 'entrepot', iv, 2);
    const e = pres(s, 'etal', ou(s, w), 2);
    const or = s.goldRate();
    const base = lm(s, e);
    s.setWarehouse(w, [Res.Farine, Res.Miel]); // pain d'épices : +10 % villages, +10 % marchés
    expect(lm(s, e)).toBeCloseTo(base * (1 + valeur('pain-epices', 'marches')), 5);
    expect(s.goldRate().marches).toBeCloseTo(or.marches * (1 + valeur('pain-epices', 'marches')), 4);
    expect(s.goldRate().villages).toBeCloseTo(or.villages * (1 + valeur('pain-epices', 'villages')), 4);
    s.setWarehouse(w, [Res.Bois, Res.Laine]); // veillées : impôts +20 % autour, villages plus vite
    let taxe = 0;
    for (let i = 0; i < TILE_COUNT; i++) if (s.state.tileFlags[i] & TileFlag.Owned && distance(i, ou(s, w)) <= R) taxe += DATA.balance.tileTaxPerMin[monde.terrain[i]];
    expect(s.goldRate().impots).toBeCloseTo(or.impots + valeur('veillees', 'impots') * taxe, 4);
    const w2 = pres(s, 'entrepot', ou(s, w));
    const avant = s.goldRate().impots;
    s.setWarehouse(w2, [Res.Bois, Res.Laine]);
    // Le second n'ajoute que le croissant qu'il est seul à couvrir.
    expect(s.goldRate().impots - avant).toBeLessThan(valeur('veillees', 'impots') * taxe * 0.25);
    s.advance(DATA.balance.villageGrowSec[0] / (1 + valeur('veillees', 'villageGrowth')) - 1, 0);
    expect(s.state.villageLevel[v.id]).toBe(1);
    s.advance(2, 0);
    expect(s.state.villageLevel[v.id]).toBe(2);
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('pénurie', () => {
  it('un entrepôt à moitié servi donne un demi-effet', () => {
    const s = riche();
    const j = noyau(s);
    const w = pres(s, 'entrepot', depart);
    const f = pres(s, 'ferme', ou(s, w), 2);
    const seul = s.flows()[Res.Ble].produced;
    s.setWarehouse(w, [Res.Ble, Res.Miel]);
    const plein = s.flows()[Res.Ble].produced;
    j.reservations[Res.Miel] = 0;
    const r = pres(s, 'rucher', depart, 25);
    s.demolish(r);
    expect(s.efficiency(w)).toBe(0);
    expect(s.flows()[Res.Ble].produced).toBeCloseTo(seul, 6);
    pres(s, 'rucher', depart, 25);
    expect(s.efficiency(w)).toBe(1);
    expect(s.flows()[Res.Ble].produced).toBeCloseTo(plein, 6);
    const w2 = pres(s, 'entrepot', depart, 30);
    s.setWarehouse(w2, [Res.Bois, Res.Miel]);
    const e = s.efficiency(w);
    expect(e).toBeCloseTo(s.flows()[Res.Miel].produced / (2 * PART), 9);
    expect(s.flows()[Res.Ble].produced).toBeCloseTo(seul + (plein - seul) * e, 6);
    expect(lm(s, f)).toBeCloseTo(plein / DATA.buildings[type('ferme')].produces[0].perMin, 5); // le multiplicateur affiché reste « hors pénurie »
    expect(recomputeAll(s)).toEqual([]);
  });

  it('une recette de royaume s’affaiblit aussi, sans osciller', () => {
    const s = riche();
    s.cheatUnlockAll();
    const j = noyau(s);
    const w = pres(s, 'entrepot', depart);
    const v0 = s.effectSum('adjacencyMult');
    // Loupes : voisinage +25 %, dont dépend la production d'outils qu'elle consomme.
    j.reservations[Res.Outils] = 0;
    pres(s, 'fonderie', depart, 25);
    const forge = pres(s, 'forge-outils', ou(s, s.state.buildings.count - 1));
    for (let k = 0; k < 2; k++) pres(s, 'entrepot', depart, 30);
    s.setWarehouse(w, [Res.Diamants, Res.Outils]);
    for (let k = 0; k < 3; k++) if (s.efficiency(w) >= 1) for (const id of ['halle', 'halle', 'atelier-de-siege']) pres(s, id, depart, 30);
    const e = s.efficiency(w);
    expect(e).toBeGreaterThan(0);
    expect(e).toBeLessThan(1);
    expect(s.effectSum('adjacencyMult')).toBeCloseTo(v0 + valeur('loupes', 'adjacencyMult') * e, 9);
    expect(lm(s, forge)).toBeGreaterThan(1);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('se recharge à l’identique', () => {
    const s = riche(false);
    s.cheatUnlockAll();
    for (const id of ['ferme', 'ferme', 'bucheron', 'bucheron', 'scierie', 'rucher', 'carriere', 'moulin', 'etal']) pres(s, id, depart, 3);
    const l = [0, 1, 2, 3].map(() => pres(s, 'entrepot', depart, 4));
    s.setWarehouse(l[0], [Res.Ble, Res.Miel]);
    s.setWarehouse(l[1], [Res.Bois, Res.Planches, Res.Pierre]);
    s.setWarehouse(l[2], [Res.Ble, Res.Farine]);
    s.advance(50, 50);
    const t = createGame(monde, DATA, JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData);
    expect(t.flows()).toEqual(s.flows());
    expect(t.goldRate()).toEqual(s.goldRate());
    expect(t.activeRecipes()).toEqual(s.activeRecipes());
    expect(t.discoveredRecipes()).toEqual(s.discoveredRecipes());
    expect(t.discoveredRecipes().length).toBeGreaterThan(0);
    expect(recomputeAll(t)).toEqual([]);
  });
});
