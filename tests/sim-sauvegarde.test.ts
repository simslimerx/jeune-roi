/** Sauvegarde, chargement et performances à grande échelle, sur un seul monde. */
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_COUNT, Terrain, TileFlag } from '../src/contracts';
import type { GameSim, SaveData } from '../src/contracts';
import { DATA } from '../src/data';
import { generateWorld } from '../src/map/gen';
import { SAVE_VERSION, SIM, configOfSave, createGame, migrateSave, noyau, recomputeAll } from '../src/sim';
import { finir } from '../src/sim/cycle';
import { prendreCases } from '../src/sim/cases';

const config = { seed: 42, villages: 400, camps: 60, capitals: 8 };
const monde = generateWorld(config);
const depart = monde.startY * MAP_SIZE + monde.startX;
const type = (id: string): number => DATA.buildings.findIndex((d) => d.id === id);
const passerJson = (s: SaveData): SaveData => JSON.parse(JSON.stringify(s)) as SaveData;
const chrono = (fn: () => void): number => {
  const t = performance.now();
  fn();
  return performance.now() - t;
};
/** Meilleur de n essais : on mesure le code, pas les autres programmes de la machine. */
const meilleur = (n: number, fn: () => void): number => Math.min(...Array.from({ length: n }, () => chrono(fn)));

/** Les n cases achetables les plus proches du château, de proche en proche. */
function proches(n: number): number[] {
  const vues = new Uint8Array(TILE_COUNT);
  const l = [depart];
  vues[depart] = 1;
  for (let k = 0; k < l.length && l.length < n; k++) {
    for (const j of [l[k] - 1, l[k] + 1, l[k] - MAP_SIZE, l[k] + MAP_SIZE]) {
      if (j < 0 || j >= TILE_COUNT || vues[j] || monde.terrain[j] === Terrain.Mer || monde.guardOf[j] >= 0) continue;
      vues[j] = 1;
      l.push(j);
    }
  }
  return l;
}

/** Un grand royaume : cases données d'office, bâtiments posés par l'interface publique. */
function grandRoyaume(cases: number, batiments: number): GameSim {
  const s = createGame(monde, DATA);
  s.enableCheats();
  s.cheatSet('infiniteGold', true);
  s.cheatUnlockAll();
  // Territoire troué exprès (une case sur cinq manque) : le pire cas pour des suites répétées.
  const lot = proches(cases * 1.3)
    .filter((i) => !(s.state.tileFlags[i] & TileFlag.Owned) && (Math.imul(i, 2654435761) >>> 0) % 5 !== 0)
    .slice(0, cases - s.state.ownedCount);
  prendreCases(noyau(s), lot);
  finir(noyau(s));
  let k = 0;
  for (let t = 0; noyau(s).nbBatiments < batiments; t++) {
    const i = lot[(t * 7) % lot.length];
    const possibles = DATA.buildings.filter((d) => d.wall === null && s.canBuild(d.type, i).ok);
    if (possibles.length > 0) {
      const r = s.build(possibles[k++ % possibles.length].type, i);
      if (r.ok) noyau(s).investi[r.id] = 1000 + ((r.id * 7919) % 3_000_000); // comme si tout avait été payé
    }
  }
  return s;
}

function memeEtat(a: GameSim, b: GameSim): void {
  const x = a.state;
  const y = b.state;
  // toEqual élément par élément est lent sur 490 000 cases : on compare les octets.
  const memes = (n: string, u: ArrayBufferView, v: ArrayBufferView): void =>
    expect(Buffer.compare(Buffer.from(u.buffer, u.byteOffset, u.byteLength), Buffer.from(v.buffer, v.byteOffset, v.byteLength)), n).toBe(0);
  memes('tileFlags', x.tileFlags, y.tileFlags);
  memes('buildingAt', x.buildingAt, y.buildingAt);
  memes('roadLevel', x.roadLevel, y.roadLevel);
  memes('authority', x.authority, y.authority);
  memes('siteState', x.siteState, y.siteState);
  memes('villageLevel', x.villageLevel, y.villageLevel);
  expect(y.buildings.count).toBe(x.buildings.count);
  for (const c of ['type', 'level', 'tile', 'localMult', 'slots', 'mode', 'linked'] as const) memes(c, x.buildings[c], y.buildings[c]);
  memes('investi', noyau(a).investi, noyau(b).investi);
  const nombres = (s: GameSim): unknown => {
    const { world, tileFlags, buildingAt, roadLevel, authority, buildings, siteState, villageLevel, ...reste } = s.state;
    return reste;
  };
  expect(nombres(b)).toEqual(nombres(a));
  expect(b.flows()).toEqual(a.flows());
  expect(b.goldRate()).toEqual(a.goldRate());
  expect(b.kingdomSize()).toEqual(a.kingdomSize());
  expect(b.objectives()).toEqual(a.objectives());
  expect(b.summary()).toEqual(a.summary());
  expect(DATA.research.map((r) => b.hasResearch(r.id))).toEqual(DATA.research.map((r) => a.hasResearch(r.id)));
}

describe('sauvegarde', () => {
  it('rend exactement le même état, et la suite de la partie est la même', () => {
    const s = createGame(monde, DATA);
    s.enableCheats();
    s.cheatAddGold(12_345.678);
    const carre: number[] = [];
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) carre.push(depart + y * MAP_SIZE + x);
    s.buyTiles(carre);
    let trou = -1;
    for (const i of carre) {
      const r = s.build(i % 3 === 0 ? type('ferme') : i % 3 === 1 ? type('etal') : type('tour'), i);
      if (r.ok && trou < 0) trou = r.id;
      if (r.ok && r.id % 4 === 0) s.upgrade(r.id);
      if (s.state.gold < 500) break;
    }
    s.demolish(trou);
    s.buyResearch('agri.jachere');
    s.buyResearch('aut.vigies');
    s.setEraMode('paix');
    s.cheatSet('raidsOff', true);
    s.advance(37.3, 12.1);

    const save = passerJson(s.serialize('un', 'Ma partie'));
    expect(save.meta).toMatchObject({ slot: 'un', name: 'Ma partie', config, genVersion: monde.genVersion, cheated: true, version: SAVE_VERSION, ownedCount: s.state.ownedCount });
    const copie = JSON.stringify(save);
    const t = createGame(monde, DATA, save);
    expect(JSON.stringify(save)).toBe(copie);
    memeEtat(s, t);
    expect(recomputeAll(t)).toEqual([]);

    // Mêmes gestes des deux côtés : même emplacement réutilisé, même résultat.
    for (const x of [s, t]) {
      x.advance(60, 60);
      const libre = carre.find((i) => x.canBuild(type('ferme'), i).ok)!;
      expect(x.build(type('ferme'), libre)).toEqual({ ok: true, id: trou });
      x.advance(60, 60);
    }
    memeEtat(s, t);
  });

  it('recharge une partie toute neuve', () => {
    const s = createGame(monde, DATA);
    const t = createGame(monde, DATA, passerJson(s.serialize('a', 'b')));
    memeEtat(s, t);
  });

  it('lit les réglages du monde, avec des valeurs par défaut pour une vieille sauvegarde', () => {
    const save = createGame(monde, DATA).serialize('a', 'b');
    expect(configOfSave(save)).toEqual(config);
    const vieille = { version: 1, meta: { slot: 'x', seed: 99 }, body: {} } as unknown as SaveData;
    expect(configOfSave(vieille)).toEqual({ seed: 99, villages: 400, camps: 60, capitals: 8 });
  });

  it('refuse clairement ce qui ne va pas', () => {
    const save = passerJson(createGame(monde, DATA).serialize('a', 'b'));
    expect(migrateSave(save)).toEqual(save);
    expect(() => migrateSave({ ...save, version: SAVE_VERSION + 1 })).toThrow(/plus récente/);
    expect(() => migrateSave({} as SaveData)).toThrow(/sauvegarde/);
    expect(() => createGame(monde, DATA, { ...save, meta: { ...save.meta, config: { ...config, seed: 1 } } })).toThrow(/monde/);
    expect(SIM.SAVE_VERSION).toBe(SAVE_VERSION);
  });
});

describe('performances', () => {
  const mesures: Record<string, string> = {};
  const noter = (nom: string, v: number, unite = 'ms'): number => {
    mesures[nom] = `${v.toFixed(2)} ${unite}`;
    return v;
  };

  it('devis de 10 000 cases en moins de 50 ms, même avec 270 000 cases possédées (tout le continent)', () => {
    const sansPalier = { ...DATA, balance: { ...DATA.balance, regionGates: [] } };
    const libre = createGame(monde, sansPalier);
    const lot = proches(10_009).filter((i) => !(libre.state.tileFlags[i] & TileFlag.Owned));
    libre.enableCheats();
    libre.cheatAddGold(1e12);
    noyau(libre).etat.tileCap = 1e6; // les plafonds ne sont pas le sujet ici
    expect(libre.quoteTiles(lot).tiles.length).toBe(10_000);
    expect(noter('devis 10 000 cases', meilleur(5, () => libre.quoteTiles(lot)))).toBeLessThan(50);
    expect(noter('devis limité à l’or', meilleur(5, () => libre.quoteTiles(lot, true)))).toBeLessThan(50);
    expect(noter('achat 10 000 cases', chrono(() => expect(libre.buyTiles(lot).ok).toBe(true)))).toBeLessThan(150);

    const toutes = proches(TILE_COUNT);
    const immense = createGame(monde, sansPalier);
    immense.enableCheats();
    immense.cheatAddGold(1e15);
    const donnees = toutes.slice(0, 280_000).filter((i) => !(immense.state.tileFlags[i] & TileFlag.Owned));
    prendreCases(noyau(immense), donnees.slice(0, 270_000));
    finir(noyau(immense));
    noyau(immense).etat.tileCap = 1e6;
    const suite = donnees.slice(270_000);
    expect(immense.state.ownedCount).toBeGreaterThan(269_000);
    expect(immense.quoteTiles(suite).tiles.length).toBe(suite.length);
    expect(noter(`devis ${suite.length} cases, 270 000 possédées`, meilleur(5, () => immense.quoteTiles(suite, true)))).toBeLessThan(50);
  }, 60_000);

  it('100 000 cases et 5 000 bâtiments : moins de 300 ko, chargés en moins de 300 ms', () => {
    const s = grandRoyaume(100_000, 5000);
    expect(s.state.ownedCount).toBe(100_000);
    let texte = '';
    noter('sauvegarde', meilleur(3, () => (texte = JSON.stringify(s.serialize('a', 'b')))));
    expect(noter('taille', texte.length / 1024, 'ko')).toBeLessThan(300);
    let t = s;
    expect(noter('chargement', meilleur(3, () => (t = createGame(monde, DATA, JSON.parse(texte) as SaveData))))).toBeLessThan(300);
    memeEtat(s, t);
    expect(recomputeAll(t)).toEqual([]);

    // Coûts par action et par image dans ce grand royaume.
    const i = proches(2000).find((x) => t.canBuild(type('etal'), x).ok)!;
    noter('pose + démolition', meilleur(20, () => {
      const r = t.build(type('etal'), i);
      if (r.ok) t.demolish(r.id);
    }));
    expect(noter('1 000 advance', meilleur(3, () => {
      for (let k = 0; k < 1000; k++) t.advance(1.6, 0.016);
    }))).toBeLessThan(100);
    console.log(mesures);
  }, 120_000);
});
