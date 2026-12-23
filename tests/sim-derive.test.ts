/** Aucune dérive : 3 000 opérations au hasard, routes, entrepôts, remparts, villages, armée, raids, temps et sauvegardes compris. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, RES_COUNT, Res, TileFlag } from '../src/contracts';
import type { GameSim, SaveData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { finir } from '../src/sim/cycle';

const monde = generateWorld({ seed: 42, villages: 800, camps: 60, capitals: 8 });
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);

function creerHasard(g: number): (n: number) => number {
  return (n) => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n);
  };
}

describe('aucune dérive', () => {
  it.each([1, 2])('après 3 000 opérations (tirage %i)', (graine) => {
    const hasard = creerHasard(graine);
    let s: GameSim = createGame(monde, DATA);
    s.enableCheats();
    s.cheatAddGold(1e13);
    s.cheatUnlockAll();
    s.cheatRevealMap();
    // Quelques ressources coulent d'elles-mêmes : entrepôts tantôt servis, tantôt à court.
    const amorcer = (): void => {
      const j = noyau(s);
      for (let r = 0; r < RES_COUNT; r++) j.reservations[r] = r % 3 === 0 ? 0 : -40;
      j.reservations[Res.Planches] = -500; // sans planches, aucun entrepôt ne tourne
      j.sale.debits = true;
      finir(j);
    };
    amorcer();
    s.buyTiles(Array.from({ length: 41 * 41 }, (_, k) => (monde.startY - 20 + Math.floor(k / 41)) * MAP_SIZE + monde.startX - 20 + (k % 41)));
    const reussies: Record<string, number> = {};
    const noter = (nom: string, r: { ok: boolean }): void => void (r.ok && (reussies[nom] = (reussies[nom] ?? 0) + 1));
    const R = 26;
    const au = (): number => (monde.startY - R + hasard(2 * R + 1)) * MAP_SIZE + monde.startX - R + hasard(2 * R + 1);
    const possedee = (): number => {
      for (;;) {
        const i = au();
        if (s.state.tileFlags[i] & TileFlag.Owned) return i;
      }
    };
    const ligne = (): number[] => {
      const d = [1, -1, MAP_SIZE, -MAP_SIZE][hasard(4)];
      const i = possedee();
      return Array.from({ length: 2 + hasard(9) }, (_, k) => i + k * d);
    };
    for (let k = 0; k < 3000; k++) {
      const id = hasard(s.state.buildings.count);
      const t = hasard(112);
      if (t >= 100) {
        const g = s.garrisons()[hasard(s.garrisons().length)];
        const b = s.state.buildings;
        const camps = s.camps();
        if (t < 105) {
          let id = hasard(b.count);
          for (let n = 0; n < b.count && s.trainable(id).length === 0; n++) id = (id + 1) % b.count;
          const u = s.trainable(id);
          if (u.length) noter('formation', s.train(id, u[hasard(u.length)], 1 + hasard(30), g.id));
        } else if (t < 107) {
          const cibles = monde.sites.filter((x) => x.guardRadius > 0 && s.state.siteState[x.id] === 1);
          noter('mission', s.sendMission((['attaque', 'pillage', 'espionnage'] as const)[hasard(3)], [g.id], { kind: 'site', siteId: cibles[hasard(cibles.length)].id }));
        } else if (t < 109) {
          const e = s.enceintes();
          const c = camps[hasard(camps.length)];
          noter('renfort', s.sendMission('renfort', [g.id], e.length && hasard(2) ? { kind: 'enceinte', enceinteId: e[hasard(e.length)].id } : { kind: 'camp', campId: c.id }));
        } else if (t < 110) {
          const m = s.missions();
          if (m.length) noter('rappel', s.recallMission(m[hasard(m.length)].id));
        } else {
          for (const a of s.pendingAssaults()) noter('assaut', s.autoAssault(a.target));
        }
      } else if (t < 7) noter('cases', s.buyTiles(ligne(), hasard(2) === 0));
      else if (t < 28) noter('pose', s.build(hasard(4) === 0 ? type('entrepot') : hasard(DATA.buildings.length), possedee()));
      else if (t < 36) noter('niveau', s.upgrade(id));
      else if (t < 48) noter('démolition', s.demolish(id));
      else if (t < 60) noter('route', s.buildRoad(ligne(), 1 + hasard(3)));
      else if (t < 66) noter('route retirée', s.removeRoad(ligne()));
      else if (t < 70) {
        const r = s.routeRoad(possedee(), possedee(), 1);
        if (r) noter('tracé', s.buildRoad(r.tiles, 1));
      } else if (t < 71) {
        for (const l of s.proposeLinks(1, 5).links) noter('relier tout', s.buildRoad(l.tiles, 1));
      } else if (t < 90) {
        const w = [...noyau(s).idsEntrepots];
        if (w.length === 0) continue;
        const recette = DATA.recipes[hasard(DATA.recipes.length)].resources;
        const melange = Array.from({ length: 2 }, () => hasard(RES_COUNT) as Res);
        noter('entrepôt', s.setWarehouse(w[hasard(w.length)], hasard(8) === 0 ? [] : hasard(3) === 0 ? melange : recette));
      } else if (t < 96) noter('rempart', s.buildWall(ligne(), 1 + hasard(3)));
      else if (t < 98) s.advance(hasard(900), hasard(400));
      else if (t < 99) noter('mode', s.setBuildingMode(id, hasard(2)));
      else if (hasard(4) === 0) {
        s = createGame(monde, DATA, JSON.parse(JSON.stringify(s.serialize('a', 'b'))) as SaveData);
        amorcer();
        noter('rechargement', { ok: true });
      }
      if (k % 150 === 0) expect(recomputeAll(s), `opération ${k}`).toEqual([]);
    }
    expect(recomputeAll(s)).toEqual([]);
    console.log(reussies, { villages: s.connectedVillages(), recettes: s.discoveredRecipes().length, relies: noyau(s).batimentsRelies });
    expect(s.discoveredRecipes().length).toBeGreaterThan(15);
    expect(reussies.formation).toBeGreaterThan(10);
    expect(reussies.mission).toBeGreaterThan(3);
    for (const nom of ['cases', 'pose', 'niveau', 'démolition', 'route', 'route retirée', 'entrepôt', 'rempart']) expect(reussies[nom], nom).toBeGreaterThan(30);
  }, 60_000);
});
