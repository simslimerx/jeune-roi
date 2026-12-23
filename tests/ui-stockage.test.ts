/** Sauvegardes sur un faux localStorage : liste, renommage, secours, import, partie abîmée. */
import { beforeEach, describe, expect, it } from 'vitest';
import { SIM } from '../src/sim';
import type { SaveData } from '../src/contracts';
import { Sauvegardes, magasinLocal, magasinMemoire, type Enregistrement } from '../src/ui/stockage';

class FauxStorage implements Storage {
  m = new Map<string, string>();
  get length(): number { return this.m.size; }
  key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  setItem(k: string, v: string): void { this.m.set(k, v); }
  removeItem(k: string): void { this.m.delete(k); }
  clear(): void { this.m.clear(); }
}
const partie = (slot: string, savedAt: number, nom = slot): Enregistrement => ({
  slot,
  save: {
    version: SIM.SAVE_VERSION, body: { or: savedAt },
    meta: { slot, name: nom, config: { seed: 1, villages: 400, camps: 60, capitals: 8 }, genVersion: 1, savedAt, gameTime: 12, rank: 0, ownedCount: 9, cheated: false, version: SIM.SAVE_VERSION, ruler: 'Aubin' },
  } as SaveData,
});

let faux: FauxStorage;
let s: Sauvegardes;
beforeEach(() => { faux = new FauxStorage(); s = new Sauvegardes(magasinLocal(faux), faux); });

describe('sauvegardes', () => {
  it('liste de la plus récente à la plus ancienne et relit à l\'identique', async () => {
    await s.ecrire(partie('a', 100));
    await s.ecrire(partie('b', 300));
    await s.ecrire(partie('c', 200));
    expect((await s.lister()).map((f) => f.slot)).toEqual(['b', 'c', 'a']);
    expect(await s.charger('c')).toEqual(partie('c', 200));
  });
  it('une partie illisible reste signalée et ne gêne pas les autres', async () => {
    await s.ecrire(partie('bonne', 100));
    faux.setItem('jeune-roi.partie.cassee', '{oups');
    faux.setItem('autre-jeu', 'x');
    const l = await s.lister();
    expect(l.map((f) => [f.slot, f.meta !== null])).toEqual([['bonne', true], ['cassee', false]]);
    await expect(s.charger('cassee')).rejects.toThrow();
    expect((await s.charger('bonne')).save.meta.name).toBe('bonne');
    await s.supprimer('cassee');
    expect(await s.lister()).toHaveLength(1);
  });
  it('refuse une partie d\'une version future sans la toucher', async () => {
    const p = partie('futur', 1);
    p.save.version = SIM.SAVE_VERSION + 1;
    await s.magasin.ecrire(p);
    await expect(s.charger('futur')).rejects.toThrow(/plus récente/);
    expect(await s.magasin.lire('futur')).toEqual(p);
  });
  it('renomme et supprime', async () => {
    await s.ecrire(partie('a', 1));
    await s.renommer('a', 'Valmoret');
    expect((await s.lister())[0]!.meta!.name).toBe('Valmoret');
    await s.supprimer('a');
    expect(await s.lister()).toEqual([]);
  });
  it('exporte puis importe dans un nouvel emplacement', async () => {
    await s.ecrire(partie('a', 5, 'Belombre'));
    const e = await s.importer(s.exporter(await s.charger('a')));
    expect(e.slot).not.toBe('a');
    expect(e.save.meta.ruler).toBe('Aubin');
    expect((await s.lister()).map((f) => f.meta!.name)).toEqual(['Belombre', 'Belombre']);
    // Une SaveData nue s'importe aussi.
    await s.importer(JSON.stringify(partie('x', 9).save));
    for (const t of ['', 'pas du json', '{}', '{"format":"jeune-roi"}', 'null']) await expect(s.importer(t), t).rejects.toThrow();
    expect(await s.lister()).toHaveLength(3);
  });
  it('garde le nom du roi des parties et des fichiers de la v0.2.0', async () => {
    const p = partie('vieux', 3);
    delete p.save.meta.ruler;
    await s.magasin.ecrire({ ...p, roi: 'Thibaut' });
    expect((await s.lister())[0]!.roi).toBe('Thibaut');
    expect((await s.charger('vieux')).save.meta.ruler).toBe('Thibaut');
    const e = await s.importer(JSON.stringify({ format: 'jeune-roi', roi: 'Loup', save: p.save }));
    expect(e.save.meta.ruler).toBe('Loup');
  });
  it('reprend la copie de secours seulement si elle est plus récente', async () => {
    await s.ecrire(partie('a', 100));
    s.ecrireVite(partie('a', 200));
    await s.reprendreSecours();
    expect((await s.lister())[0]!.meta!.savedAt).toBe(200);
    s.ecrireVite(partie('a', 150));
    await s.reprendreSecours();
    expect((await s.lister())[0]!.meta!.savedAt).toBe(200);
    // Une partie supprimée ne revient pas par sa copie.
    s.ecrireVite(partie('a', 400));
    await s.supprimer('a');
    await s.reprendreSecours();
    expect(await s.lister()).toEqual([]);
  });
  it('se passe de tout stockage', async () => {
    const m = new Sauvegardes(magasinMemoire(), null);
    m.ecrireVite(partie('a', 1));
    await m.ecrire(partie('a', 1));
    expect(m.magasin.durable).toBe(false);
    expect(await m.lister()).toHaveLength(1);
  });
});
