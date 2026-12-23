/** Logique pure de l'interface : nombres, durées, regroupement des ressources, tracés. */
import { describe, expect, it } from 'vitest';
import { DATA } from '../src/data';
import { RES_COUNT, Res } from '../src/contracts';
import type { FailReason, FlowLine } from '../src/contracts';
import { escalier } from '../src/ui/carte/lignes';
import { abrege, complet, debit, duree, signe } from '../src/ui/format';
import { grouper, tientEnLigne } from '../src/ui/ressources';
import { RAISONS } from '../src/ui/textes.fr';

const plat = (s: string): string => s.replace(/[\u00a0\u202f]/g, ' ').replace('\u2212', '-');

describe('nombres', () => {
  it('abrège sans jamais arrondir au-dessus', () => {
    expect([0, 840, 999.9, 9840, 12_449, 12_000, 999_999, 3_290_000, 1e9, Infinity].map((n) => plat(abrege(n))))
      .toEqual(['0', '840', '999', '9 840', '12,4 k', '12 k', '999 k', '3,2 M', '1 Md', '∞']);
    expect(plat(abrege(-12_449))).toBe('-12,4 k');
    expect(plat(abrege(-0.4))).toBe('0');
    expect(plat(abrege(1148, 1000))).toBe('1,1 k');
  });
  it('écrit les entiers, débits et durées', () => {
    expect(plat(complet(1_234_567))).toBe('1 234 567');
    expect([0.04, 1.25, 9.96, 14.4, 1200].map((n) => plat(debit(n)))).toEqual(['0', '1,3', '10', '14', '1 200']);
    expect([plat(signe(12)), plat(signe(-3.5)), signe(0)]).toEqual(['+12', '-3,5', '0']);
    expect([5, 75, 600, 3600, 5400].map((s) => plat(duree(s)))).toEqual(['5 s', '1 min 15 s', '10 min', '1 h', '1 h 30']);
  });
});

const flux = (change: Partial<Record<Res, Partial<FlowLine>>> = {}): FlowLine[] =>
  Array.from({ length: RES_COUNT }, (_, res) => ({ res, produced: 0, used: 0, free: 0, ratio: 1, ...change[res as Res] }));

describe('ressources de la barre', () => {
  it('montre celles du rang, puis les 32', () => {
    const debut = grouper(DATA.resources, 0, flux());
    expect(debut.flatMap((g) => g.lignes).length).toBe(DATA.resources.filter((r) => r.unlockRank === 0).length);
    const fin = grouper(DATA.resources, 6, flux());
    expect(fin.map((g) => g.categorie)).toEqual(['vivres', 'materiaux', 'metaux', 'artisanat', 'luxe', 'guerre']);
    expect(fin.flatMap((g) => g.lignes)).toHaveLength(32);
    expect(tientEnLigne(debut, 378)).toBe(true);
    expect(tientEnLigne(fin, 378)).toBe(false);
  });
  it('montre une ressource utilisée avant son rang, et compte les pénuries', () => {
    const g = grouper(DATA.resources, 0, flux({ [Res.Fer]: { used: 5, free: -5, ratio: 0 }, [Res.Ble]: { used: 10, produced: 5, free: -5, ratio: 0.5 } }));
    expect(g.find((x) => x.categorie === 'metaux')?.penuries).toBe(1);
    expect(g.find((x) => x.categorie === 'vivres')?.lignes[0]).toMatchObject({ res: Res.Ble, libre: -5, ratio: 0.5 });
  });
});

describe('tracés', () => {
  it('avance par les côtés, sans trou', () => {
    for (const [x, y] of [[5, 2], [-3, 7], [0, -4], [6, -6]] as const) {
      const l = escalier({ x: 0, y: 0 }, { x, y });
      expect(l).toHaveLength(Math.abs(x) + Math.abs(y));
      let [a, b] = [0, 0];
      for (const [u, v] of l) { expect(Math.abs(u - a) + Math.abs(v - b)).toBe(1); [a, b] = [u, v]; }
      expect([a, b]).toEqual([x, y]);
    }
    expect(escalier({ x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([]);
  });
});

it('chaque motif de refus a sa phrase', () => {
  const tous: FailReason[] = ['or', 'non-adjacent', 'deja-possede', 'mer', 'garde', 'debit', 'terrain', 'gisement', 'eau', 'occupe', 'non-possede', 'verrouille', 'navigable', 'portee', 'pas-de-trajet', 'transport', 'population', 'capacite', 'troupes', 'heros', 'occupe-mission', 'limite', 'niveau-max', 'invalide'];
  for (const r of tous) expect(RAISONS[r]?.length, r).toBeGreaterThan(5);
});
