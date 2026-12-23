/** Logique pure de la Place d'armes. */
import { describe, expect, it } from 'vitest';
import { DATA } from '../src/data';
import type { CampInfo, Garrison, Mission } from '../src/contracts';
import { aEclaireur, compte, distance, force, lignesGarnisons, lotMax } from '../src/ui/armees';

const g = (id: number, campId: number, lanciers: number, missionId = -1): Garrison =>
  ({ id, campId, name: `g${id}`, troops: [lanciers, 0, 0, 0, 0, 0], wounded: [0, 0, 0, 0, 0, 0], capacity: 100, used: lanciers, missionId, hero: false });
const camps = [{ id: 7 }, { id: 3 }] as CampInfo[];
const missions = [{ id: 1, state: 'aller' }, { id: 2, state: 'sur-place' }] as Mission[];

describe('garnisons', () => {
  const l = [g(1, 3, 50), g(2, 7, 10, 1), g(3, 7, 90), g(4, 3, 20, 2)];
  const ids = (tri: 'camp' | 'force' | 'etat'): number[] => lignesGarnisons(l, missions, camps, DATA, tri).map((x) => x.g.id);
  it('se trient par camp, par force, par état', () => {
    expect(ids('camp')).toEqual([2, 3, 1, 4]);
    expect(ids('force')).toEqual([3, 1, 4, 2]);
    expect(ids('etat')).toEqual([4, 2, 3, 1]);
    expect(l.map((x) => x.id)).toEqual([1, 2, 3, 4]);
  });
  it('en gère des centaines', () => {
    const beaucoup = Array.from({ length: 800 }, (_, i) => g(i, i % 2 ? 3 : 7, i % 97));
    const t = performance.now();
    expect(lignesGarnisons(beaucoup, [], camps, DATA, 'force')).toHaveLength(800);
    expect(performance.now() - t).toBeLessThan(200);
  });
});
it('compte et compare les troupes', () => {
  expect(compte([1, 2, 0, 3, 0, 0])).toBe(6);
  expect(force([0, 10, 0, 0, 0, 0], DATA)).toBeGreaterThan(force([10, 0, 0, 0, 0, 0], DATA));
  expect(aEclaireur([5, 0, 0, 0, 0, 0], DATA)).toBe(false);
  expect(aEclaireur([0, 0, 0, 1, 0, 0], DATA)).toBe(true);
  expect(distance(0, 3 + 4 * 700)).toBe(5);
});
it('plafonne un lot par ce qui manque le plus', () => {
  const o = { or: 1000, prixUnitaire: 8, places: 300, taille: 1, soldatsLibres: 250, lot: 200 };
  expect(lotMax(o)).toBe(125);
  expect(lotMax({ ...o, or: Infinity })).toBe(200);
  expect(lotMax({ ...o, or: Infinity, places: 50, taille: 4 })).toBe(12);
  expect(lotMax({ ...o, soldatsLibres: 3 })).toBe(3);
  expect(lotMax({ ...o, soldatsLibres: -5 })).toBe(0);
});
