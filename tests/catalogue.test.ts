/** Catalogue : fiches et liens construits depuis les données (sans DOM). */
import { describe, expect, it } from 'vitest';
import { DEPOSIT_COUNT, Deposit, WORLD_CONFIG_LIMITS } from '../src/contracts';
import { generateWorld } from '../src/map/gen/versions';
import { DATA, nomRessource, texteBatiment, texteRecette, texteRecherche } from '../src/data';
import { SECTIONS, construireCatalogue, filtrer, terrainsGisement } from '../src/catalogue/modele';
import type { Fiche } from '../src/catalogue/modele';

const cat = construireCatalogue();
const liens = (f: Fiche) => [...f.blocs.flatMap((b) => b.liens), ...f.niveaux.flatMap((n) => n.flux.flatMap((x) => x.liens))];

describe('catalogue', () => {
  it('donne une fiche à chaque ressource, bâtiment, recette, rang et niveau d’armes', () => {
    for (const r of DATA.resources) expect(cat.parId.get(`r/${r.key}`)?.nom).toBe(nomRessource(r.res));
    for (const b of DATA.buildings) expect(cat.parId.get(`b/${b.id}`)?.nom).toBe(texteBatiment(b.id).nom);
    const n = (section: string, categorie = '') => cat.fiches.filter((f) => f.section === section && (!categorie || f.categorie === categorie)).length;
    expect(n('recettes')).toBe(DATA.recipes.length);
    expect(n('rangs')).toBe(DATA.ranks.length);
    expect(n('armee', 'armes')).toBe(DATA.balance.weaponTiers.length);
    expect(n('armee', 'unites')).toBe(6);
    expect(n('villages')).toBe(6);
    expect(n('terrains', 'terrains')).toBe(11);
    for (const s of SECTIONS) expect(n(s)).toBeGreaterThan(0);
  });

  it('a des identifiants uniques et des catégories déclarées', () => {
    expect(cat.parId.size).toBe(cat.fiches.length);
    for (const f of cat.fiches) if (f.categorie) expect(cat.categories[f.section].map((c) => c.id)).toContain(f.categorie);
  });

  it('n’a que des liens vers des fiches existantes, et aucun texte manquant', () => {
    for (const f of cat.fiches) {
      for (const l of liens(f)) if (l.vers !== null) expect(cat.parId.has(l.vers), `${f.id} → ${l.vers}`).toBe(true);
      expect(f.nom).not.toBe('');
      expect(JSON.stringify(f)).not.toMatch(/undefined|NaN|Infinity/);
    }
  });

  it('relie dans les deux sens : fabriqué avec, sert à', () => {
    const vers = (id: string) => liens(cat.parId.get(id)!).map((l) => l.vers);
    expect(vers('b/scierie')).toEqual(expect.arrayContaining(['r/bois', 'r/planches', 't/plaine', 'b/bucheron']));
    expect(vers('r/planches')).toEqual(expect.arrayContaining(['b/scierie', 'r/bois', 'b/marche', 'c/grand-chantier', 'u/siege']));
    expect(vers('r/vivres')).toEqual(expect.arrayContaining(['a/fer', 'a/celeste']));
    for (const b of DATA.buildings) for (const p of b.produces) expect(vers(`r/${DATA.resources[p.res]!.key}`)).toContain(`b/${b.id}`);
  });

  it('ne dévoile jamais une recette inconnue', () => {
    const cachees = DATA.recipes.filter((r) => !r.known);
    const secretes = cat.fiches.filter((f) => f.secrete);
    expect(secretes).toHaveLength(cachees.length);
    const tout = JSON.stringify(cat.fiches);
    for (const r of cachees) {
      expect(cat.parId.has(`c/${r.id}`)).toBe(false);
      expect(tout).not.toContain(`"c/${r.id}"`);
      expect(cat.fiches.some((f) => f.section === 'recettes' && f.nom === texteRecette(r.id).nom)).toBe(false);
      const f = secretes.find((x) => x.desc === texteRecette(r.id).indice)!;
      expect(liens(f).filter((l) => l.vers?.startsWith('r/'))).toHaveLength(0);
      expect(JSON.stringify(f)).not.toContain('"i.');
      expect(f.faits.map((x) => x.valeur)).toContain(String(r.resources.length));
    }
  });

  it('montre une recette découverte, et elle seule', () => {
    const r = DATA.recipes.find((x) => !x.known)!;
    const c = construireCatalogue({ discoveredRecipes: [r.id] });
    const f = c.parId.get(`c/${r.id}`)!;
    expect(f.nom).toBe(texteRecette(r.id).nom);
    expect(liens(f).filter((l) => l.vers?.startsWith('r/'))).toHaveLength(r.resources.length);
    expect(c.fiches.filter((x) => x.secrete)).toHaveLength(cat.fiches.filter((x) => x.secrete).length - 1);
  });

  it('cherche sans accents ni majuscules, le nom exact en premier', () => {
    expect(filtrer(cat, { texte: 'scierie' })[0]?.id).toBe('b/scierie');
    expect(filtrer(cat, { texte: 'ble' })[0]?.id).toBe('r/ble');
    expect(filtrer(cat, { texte: 'ÉPÉISTES' })[0]?.id).toBe('u/epeiste');
    expect(filtrer(cat, { texte: 'xyzzy' })).toHaveLength(0);
  });

  it('filtre par section, catégorie et rang', () => {
    const l = filtrer(cat, { section: 'batiments', categorie: 'recolte', rang: 0 });
    expect(l.map((f) => f.id)).toEqual(['b/bucheron', 'b/carriere', 'b/ferme']);
  });

  it('montre chaque niveau atteignable, 5 au plus, et nomme la recherche qui l’ouvre', () => {
    const recherches = DATA.research.filter((r) => r.effects.some((e) => e.kind === 'buildingMaxLevel'));
    const gain = recherches.flatMap((r) => r.effects).reduce((s, e) => s + (e.kind === 'buildingMaxLevel' ? e.value : 0), 0);
    for (const b of DATA.buildings) {
      const f = cat.parId.get(`b/${b.id}`)!;
      expect(f.niveaux, b.id).toHaveLength(Math.min(5, b.fixedMaxLevel ? b.maxLevel : b.maxLevel + gain));
      for (const n of f.niveaux.slice(b.maxLevel)) expect(recherches.some((r) => n.faits.some((x) => x.valeur.startsWith(texteRecherche(r.id).nom)))).toBe(true);
    }
  });

  it('place les gisements là où le générateur les pose', () => {
    const { villages, camps, capitals } = WORLD_CONFIG_LIMITS;
    const m = generateWorld({ seed: 1, villages: villages.def, camps: camps.def, capitals: capitals.def });
    for (let g = 1; g < DEPOSIT_COUNT; g++) {
      const vus = new Map<number, number>();
      let total = 0;
      m.deposit.forEach((x, i) => { if (x === g) { total++; vus.set(m.terrain[i]!, (vus.get(m.terrain[i]!) ?? 0) + 1); } });
      const annonces = terrainsGisement(g as Deposit);
      for (const t of annonces) expect(vus.has(t), `gisement ${g}, terrain ${t}`).toBe(true);
      // Quelques îles font exception : on tolère 5 % ailleurs. Diamants (îles) et fer céleste (cratères) ont leur mention.
      if (g !== Deposit.Diamants && g !== Deposit.Celeste) for (const [t, n] of vus) if (!annonces.includes(t)) expect(n / total, `gisement ${g}, terrain ${t}`).toBeLessThan(0.05);
    }
  }, 30_000);

  it('attend les stades de chaque bâtiment et les 7 niveaux de chaque unité', () => {
    for (const k of ['b.scierie', 'b.scierie@2', 'b.scierie@3', 'u.siege.0.7', 's.village.5', 'w.3.tour']) expect(cat.cles).toContain(k);
  });
});
