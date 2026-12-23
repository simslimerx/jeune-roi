/** Remparts : pose en ligne, portes automatiques, enceintes fermées ou non. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, Res, SiteKind, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameSim } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { createGame, noyau, recomputeAll } from '../src/sim';
import { prendreCases } from '../src/sim/cases';
import { finir } from '../src/sim/cycle';

const monde = generateWorld({ seed: 42, villages: 400, camps: 60, capitals: 8 });
const X = monde.startX;
const Y = monde.startY;
const i = (dx: number, dy: number): number => (Y + dy) * MAP_SIZE + X + dx;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
/** Contour d'un carré de demi-côté r, dans l'ordre du tracé. */
function anneau(r: number, cx = 0, cy = 0): number[] {
  const l: number[] = [];
  for (let k = -r; k < r; k++) l.push(i(cx + k, cy - r));
  for (let k = -r; k < r; k++) l.push(i(cx + r, cy + k));
  for (let k = r; k > -r; k--) l.push(i(cx + k, cy + r));
  for (let k = r; k > -r; k--) l.push(i(cx - r, cy + k));
  return l;
}
function riche(rayon = 35, rang = 6): GameSim {
  const s = createGame(monde, DATA);
  s.enableCheats();
  s.cheatAddGold(1e12);
  if (rang === 6) s.cheatUnlockAll();
  else noyau(s).etat.rank = rang as 1;
  const l: number[] = [];
  for (let t = 0; t < TILE_COUNT; t++) {
    const d = Math.hypot((t % MAP_SIZE) - X, Math.floor(t / MAP_SIZE) - Y);
    if (d <= rayon && monde.terrain[t] !== Terrain.Mer && monde.guardOf[t] < 0 && !(s.state.tileFlags[t] & TileFlag.Owned)) l.push(t);
  }
  prendreCases(noyau(s), l);
  noyau(s).sale.effets = true;
  finir(noyau(s));
  return s;
}

describe('pose en ligne', () => {
  it('chiffre, pose, met une porte sur les routes', () => {
    const s = riche(20, 1);
    expect(s.maxWallLevel()).toBe(1);
    s.buildRoad([1, 2, 3, 4, 5, 6].map((k) => i(k, 0)), 1);
    const l = anneau(5);
    const q = s.quoteWall([...l, l[0]], 1);
    expect(q.tiles.length).toBe(40);
    expect(q.gates).toBe(1);
    const mur = DATA.buildings[type('rempart')].levelDefs![0];
    const porte = DATA.buildings[type('porte')].levelDefs![0];
    expect(q.totalCost).toBe(39 * mur.cost + porte.cost);
    expect(q.missingFlows).toHaveLength(1); // les planches de l'entretien manquent
    expect(q.missingFlows[0].res).toBe(Res.Planches);
    expect(q.missingFlows[0].perMin).toBeCloseTo(39 * mur.consumes[0].perMin + porte.consumes[0].perMin);
    let changes = 0;
    s.on('enceintesChanged', () => void changes++);
    expect(s.buildWall(l, 1)).toEqual({ ok: true, built: 40, cost: q.totalCost });
    expect(changes).toBe(1);
    // La route passe toujours par la porte.
    expect(s.state.tileFlags[i(5, 0)] & TileFlag.RoadLinked).toBeTruthy();
    expect(s.state.tileFlags[i(6, 0)] & TileFlag.RoadLinked).toBeTruthy();
    expect(s.removeRoad([i(5, 0)])).toEqual({ ok: false, reason: 'invalide' });
    expect(s.buildWall(l, 1)).toEqual({ ok: false, reason: 'occupe' });
    expect(s.buildWall(l, 2)).toEqual({ ok: false, reason: 'verrouille' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('améliore les segments existants et compte une pose directe au niveau 3', () => {
    const s = riche(20);
    expect(s.maxWallLevel()).toBe(3);
    const l = [i(3, 5), i(4, 5), i(5, 5)];
    const direct = s.quoteWall(l, 3).totalCost;
    s.buildWall(l.slice(0, 2), 1);
    const a = s.quoteWall(l.slice(0, 2), 3).totalCost;
    s.buildWall(l, 3);
    const e = s.enceintes()[0];
    expect(e).toMatchObject({ segments: 3, gates: 0, towers: 0, level: 3, closed: false });
    expect(a).toBeLessThan((direct * 2) / 3);
    const plein = [...l].map((t) => s.state.buildingAt[t]);
    for (const id of plein) expect(s.state.buildings.level[id]).toBe(3);
    // Une tour prend la place d'un segment.
    const t = s.build(type('tour-rempart'), l[2]);
    expect(t).toMatchObject({ ok: true });
    expect(s.enceintes()[0]).toMatchObject({ segments: 2, towers: 1, level: 1 });
    expect(s.canBuild(type('ferme'), l[0])).toEqual({ ok: false, reason: 'occupe' });
    expect(recomputeAll(s)).toEqual([]);
  });

  it('une porte seule ouvre un passage', () => {
    const s = riche(20);
    s.build(type('porte'), i(1, 0));
    expect(s.state.tileFlags[i(1, 0)] & TileFlag.RoadLinked).toBeTruthy();
    expect(recomputeAll(s)).toEqual([]);
  });
});

describe('enceintes', () => {
  it('se ferme, protège le château, s’ouvre si on retire un segment', () => {
    const s = riche(20);
    const score = s.state.authorityScore;
    const l = anneau(4);
    s.buildWall(l.slice(0, -1), 1);
    expect(s.enceintes()).toHaveLength(1);
    expect(s.enceintes()[0].closed).toBe(false);
    expect(s.state.authorityScore).toBe(score);
    s.buildWall(l, 1);
    const [e] = s.enceintes();
    expect(e).toMatchObject({ id: Math.min(...l), closed: true, enclosesCastle: true, enclosedTiles: 49, segments: 32, level: 1, linkedCamp: s.state.buildingAt[i(0, 0)] });
    expect(e.slots).toBe(Math.floor(32 * DATA.buildings[type('rempart')].garrisonSlots * (1 + s.effectSum('wallSlots'))));
    expect(e.authorityBonus).toBe(DATA.balance.wallAuthority.chateau[0]);
    expect(s.state.authorityScore).toBeCloseTo(score + e.authorityBonus * (1 + s.effectSum('authorityPower')));
    expect(s.enceinteAt(l[3])).toBe(e.id);
    expect(s.enceinteAt(i(0, 0))).toBe(-1);
    s.demolish(s.state.buildingAt[l[10]]);
    expect(s.enceintes()[0].closed).toBe(false);
    expect(s.state.authorityScore).toBe(score);
    expect(recomputeAll(s)).toEqual([]);
  });

  it('un angle qui ne se touche qu’en diagonale laisse passer', () => {
    const s = riche(20);
    s.buildWall(anneau(4).filter((t) => t !== i(4, 4)), 1);
    expect(s.enceintes().some((e) => e.closed)).toBe(false);
  });

  it('compte chaque village une fois, au meilleur rempart', () => {
    const s = riche(35);
    const v = monde.sites.filter((q) => q.kind === SiteKind.Village && q.guardRadius === 0).sort((a, b) => Math.hypot(a.x - X, a.y - Y) - Math.hypot(b.x - X, b.y - Y));
    const dehors = v.find((q) => {
      const [cx, cy] = [q.x - X, q.y - Y];
      return anneau(2, cx, cy).concat(anneau(4, cx, cy)).every((t) => s.quoteWall([t], 1).tiles.length === 1);
    })!;
    const [cx, cy] = [dehors.x - X, dehors.y - Y];
    s.buildWall(anneau(4, cx, cy), 1);
    const b = DATA.balance.wallAuthority.village;
    expect(s.enceintes()[0].enclosedVillages).toContain(dehors.id);
    expect(s.enceintes().map((e) => e.authorityBonus)).toEqual([b[0] * s.enceintes()[0].enclosedVillages.length]);
    s.buildWall(anneau(2, cx, cy), 2);
    const [grand, petit] = s.enceintes();
    expect(petit.level).toBe(2);
    expect(petit.authorityBonus).toBe(b[1]);
    expect(grand.authorityBonus).toBe(b[0] * (grand.enclosedVillages.length - 1));
    expect(recomputeAll(s)).toEqual([]);
  });

  it('reste rapide avec une muraille de 1 000 éléments', () => {
    const s = riche(200);
    const l = anneau(125).filter((t) => s.quoteWall([t], 1).tiles.length);
    s.buildWall(l, 1);
    const t = performance.now();
    const id = s.state.buildingAt[l[100]];
    s.demolish(id);
    s.buildWall([l[100]], 1);
    const ms = (performance.now() - t) / 2;
    console.log(`${l.length} éléments : ${ms.toFixed(1)} ms par changement`);
    expect(ms).toBeLessThan(30);
  });
});
