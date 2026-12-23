/** Réglages extrêmes du monde : 1 capitale, aucun camp, 50 villages. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, SiteKind } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { configOfSave, createGame, noyau, recomputeAll } from '../src/sim';

const monde = generateWorld({ seed: 7, villages: 50, camps: 0, capitals: 1 });

describe('monde minimal', () => {
  it('se joue, se sauvegarde, et adapte ses conditions', () => {
    const s = createGame(monde, DATA);
    expect(s.state.capitalsTotal).toBe(1);
    expect(s.state.activeCapitals).toBe(1);
    const depart = monde.startY * MAP_SIZE + monde.startX;
    expect(s.buyTiles([depart + 2, depart - 2]).ok).toBe(true);
    expect(s.build(DATA.buildings.findIndex((d) => d.id === 'ferme'), depart + 1).ok).toBe(true);
    s.advance(600, 600);
    expect(s.goldRate().total).toBeGreaterThan(0);
    expect(recomputeAll(s)).toEqual([]);
    const save = s.serialize('a', 'b');
    expect(createGame(generateWorld(configOfSave(save)), DATA, save).state.gold).toBe(s.state.gold);
  });

  it('n’affiche aucun objectif impossible, jusqu’au dernier rang', () => {
    const s = createGame(monde, DATA);
    s.enableCheats();
    s.cheatUnlockAll();
    const faits = noyau(s).objectifsFaits;
    for (let k = 0; k < DATA.objectives.length; k++) {
      const l = s.objectives();
      for (const o of l) {
        expect(o.target).toBeGreaterThan(0);
        if (o.def.goal.kind === 'sites') expect(o.def.goal.site).not.toBe('camp');
      }
      if (l.length === 0) break;
      faits.add(l[0].def.id);
    }
    expect(s.objectives()).toEqual([]);
  });

  it('paie davantage chaque village quand il y en a peu', () => {
    const s = createGame(monde, DATA);
    const j = noyau(s);
    expect(j.lieuxParGenre[SiteKind.Village]).toBe(50);
    j.villagesParNiveau[1] = 1;
    j.sale.or = true;
    s.advance(1, 1);
    expect(s.goldRate().villages).toBeCloseTo(DATA.balance.villageGold[0] * 2.5);
  });
});
