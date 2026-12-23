/**
 * Modèle du catalogue : transforme DATA et les textes du jeu en fiches reliées
 * entre elles. Fonctions pures, sans DOM ni images (seulement des clés d'ART).
 * Rien n'est recopié : une donnée ajoutée dans src/data apparaît toute seule.
 */
import { DEPOSIT_COUNT, NAVIGABLE, RES_CATEGORIES, TERRAIN_COUNT, UNIT_IDS, SHIP_IDS, WORLD_CONFIG_LIMITS, Deposit, Terrain } from '../contracts';
import type { BuildingDef, Flow, GameData, Rank, RecipeDef, Res, ResearchDef, UnitId } from '../contracts';
import {
  DATA, nomBranche, nomCategorie, nomCategorieBatiment, nomGisement, nomNiveauVillage, nomRessource, texteBateau, texteBatiment, texteEffetSpecial, texteMode,
  texteNiveauArmes, texteNiveauCamp, texteNiveauRempart, texteRang, texteRecette, texteRecherche, texteRessource, texteRoute, texteTerrain, texteUnite,
} from '../data';
import { NOMS_ACQUIS, NOMS_SECTIONS, T, duree, nombre, pourcent, signe, texteEffet } from './textes.fr';

export type SectionId = 'ressources' | 'batiments' | 'terrains' | 'villages' | 'routes' | 'bateaux' | 'armee' | 'recettes' | 'rangs' | 'lieux';
export const SECTIONS: SectionId[] = ['ressources', 'batiments', 'terrains', 'villages', 'routes', 'bateaux', 'armee', 'recettes', 'rangs', 'lieux'];

/** Image d'une fiche. `pile` : dessins superposés ; `rangee` : côte à côte ; `signe` : médaillon de texte, sans dessin. */
export type Visuel = { genre: 'pile' | 'rangee'; cles: string[]; /** Sol peint sous le dessin, dans les grandes vignettes. */ fond?: string } | { genre: 'signe'; texte: string };
export interface Vue { visuel: Visuel; legende: string }
/** Lien vers une fiche (`vers` = son id) ; `vers` null pour ce qui n'en a pas (l'or). */
export interface Lien { vers: string | null; visuel: Visuel; nom: string; detail: string }
export interface Fait { label: string; valeur: string; icone?: string }
export interface Flux { titre: string; liens: Lien[] }
/** Un niveau d'un bâtiment ou d'un bateau : on le choisit en touchant son image. */
export interface Niveau { nom: string; desc: string; visuel: Visuel; faits: Fait[]; flux: Flux[] }
export interface Bloc { titre: string; liens: Lien[]; lignes: string[] }
export interface Fiche {
  /** Aussi l'ancre de la page : 'b/scierie', 'r/planches'. */
  id: string;
  section: SectionId;
  categorie: string;
  nom: string;
  desc: string;
  /** Rang où la chose devient réellement accessible (recherche comprise), ou null. */
  rang: Rank | null;
  vignette: Visuel;
  /** Images présentées en tête quand la fiche n'a pas de niveaux à choisir. */
  vues: Vue[];
  niveaux: Niveau[];
  faits: Fait[];
  blocs: Bloc[];
  secrete: boolean;
}
export interface Categorie { id: string; nom: string }
export interface Catalogue {
  fiches: Fiche[];
  parId: Map<string, Fiche>;
  categories: Record<SectionId, Categorie[]>;
  /** Toutes les clés d'images que le catalogue montre. */
  cles: string[];
}

export const sansAccents = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s: string): string => sansAccents(s).replace(/ /g, '-');

const pile = (...cles: string[]): Visuel => ({ genre: 'pile', cles });
const rangee = (cles: string[]): Visuel => ({ genre: 'rangee', cles });
const cleRes = (d: GameData, r: Res): string => `i.${d.resources[r]!.key}`;
const max = (...l: number[]): Rank => Math.max(...l) as Rank;
const bloc = (titre: string, liens: Lien[], lignes: string[] = []): Bloc => ({ titre, liens, lignes });
/** Images affichées par bâtiment, au plus. */
const STADES = 5;

/**
 * Terrains où un gisement se trouve vraiment, pour ceux que leur mine accepte partout
 * (le terrain du bâtiment ne dit alors rien). src/data n'a pas cette table et le
 * générateur garde la sienne privée : tests/catalogue.test.ts compare celle-ci à un
 * monde généré. Fer céleste : aucun terrain, seulement les cratères.
 */
const TERRAINS_GISEMENT: Partial<Record<Deposit, Terrain[]>> = {
  [Deposit.Argile]: [Terrain.Plaine, Terrain.Prairie, Terrain.Marais],
  [Deposit.Sel]: [Terrain.Cote, Terrain.Plaine, Terrain.Colline],
  [Deposit.Diamants]: [Terrain.Montagne],
  [Deposit.Gemmes]: [Terrain.Colline, Terrain.Montagne],
  [Deposit.Celeste]: [],
};
export function terrainsGisement(g: Deposit, d: GameData = DATA): Terrain[] {
  return TERRAINS_GISEMENT[g] ?? [...new Set(d.buildings.filter((b) => b.deposit === g).flatMap((b) => b.terrains))].sort((a, z) => a - z);
}

/** Seuils de lecture du tableau des forces (UnitDef.versus). */
const FORT = 1.3;
const FAIBLE = 0.7;

export function construireCatalogue(opts: { discoveredRecipes?: readonly string[] } = {}, d: GameData = DATA): Catalogue {
  const q = d.balance;
  const fiches: Fiche[] = [];
  const cles = new Set<string>();

  // ── Déblocages ──
  const recherchePour = (quoi: string | null): ResearchDef | undefined =>
    quoi ? d.research.find((r) => r.effects.some((e) => e.kind === 'unlock' && e.what === quoi)) : undefined;
  /** Rang qui ouvre une clé d'unlock (par une recherche ou par le rang lui-même). */
  const rangUnlock = (quoi: string | null): number =>
    quoi ? recherchePour(quoi)?.rank ?? d.ranks.find((r) => r.effects.some((e) => e.kind === 'unlock' && e.what === quoi))?.rank ?? 0 : 0;
  const faitsRecherche = (quoi: string | null): Fait[] => faitsDe(recherchePour(quoi));
  const faitsDe = (r: ResearchDef | undefined): Fait[] => {
    return r ? [{ label: T.recherche, valeur: `${texteRecherche(r.id).nom} (${T.rechercheDetail(nomBranche(r.branch), texteRang(r.rank).nom, nombre(r.cost))})`, icone: `i.${r.branch}` }] : [];
  };
  const rangBatiment = (b: BuildingDef): Rank => max(b.unlockRank, b.needsUnlock ? rangUnlock(`b:${b.id}`) : 0);
  const rangFlux = (l: Flow[]): number => Math.max(0, ...l.map((f) => d.resources[f.res]!.unlockRank));

  // ── Liens ──
  const lRes = (r: Res, detail = ''): Lien => ({ vers: `r/${d.resources[r]!.key}`, visuel: pile(cleRes(d, r)), nom: nomRessource(r), detail });
  const lFlux = (l: Flow[], k = 1): Lien[] => l.map((f) => lRes(f.res, T.parMin(nombre(f.perMin * k))));
  const vignetteBat = (b: BuildingDef, n = 1): Visuel => {
    if (b.wall === 'mur') return pile(`w.${n}.10`);
    if (b.wall === 'porte') return pile(`w.${n}.porte.v`);
    if (b.wall === 'tour') return pile(`w.${n}.10`, `w.${n}.tour`);
    return pile(n === 1 ? `b.${b.id}` : `b.${b.id}@${n}`);
  };
  /** Sol de la vignette : celui du bâtiment s'il a le sien, sinon une prairie. */
  const surSol = (v: Visuel, terrains: Terrain[] = [Terrain.Prairie]): Visuel =>
    v.genre === 'signe' ? v : { ...v, fond: `g.${terrains.includes(Terrain.Prairie) ? Terrain.Prairie : terrains[0] ?? Terrain.Prairie}.0` };
  const lBat = (b: BuildingDef, detail = ''): Lien => ({ vers: `b/${b.id}`, visuel: vignetteBat(b), nom: texteBatiment(b.id).nom, detail });
  const idTerrain = (t: Terrain): string => `t/${slug(texteTerrain(t).nom)}`;
  const lTerrain = (t: Terrain, detail = ''): Lien => ({ vers: idTerrain(t), visuel: pile(`t.${t}.0`), nom: texteTerrain(t).nom, detail });
  const idGisement = (g: Deposit): string => `d/${slug(nomGisement(g))}`;
  const lGisement = (g: Deposit, detail = ''): Lien => ({ vers: idGisement(g), visuel: pile(`d.${g}`), nom: nomGisement(g), detail });
  const lUnite = (u: UnitId, detail = '', tier = 1): Lien => ({ vers: `u/${u}`, visuel: pile(`u.${u}.0.${tier}`), nom: texteUnite(u).nom, detail });
  const uniteVue = (u: UnitId): number => q.weaponTiers.find((w) => !w.units || w.units.includes(u))?.tier ?? 1;
  const lArmes = (tier: number, detail = ''): Lien => {
    const w = q.weaponTiers[tier - 1]!;
    return { vers: `a/${w.key}`, visuel: pile(`u.${UNIT_IDS[0]}.0.${tier}`), nom: texteNiveauArmes(w.tier).nom, detail };
  };
  const orLien = (n: number): Lien => ({ vers: null, visuel: pile('i.or'), nom: T.or, detail: T.parMin(nombre(n)) });
  const nomCible = (c: string): string => {
    if (NOMS_ACQUIS[c]) return NOMS_ACQUIS[c]!;
    const [prefixe, reste] = c.split(':');
    if (prefixe === 's' && SHIP_IDS.some((s) => s === reste)) return texteBateau(reste as (typeof SHIP_IDS)[number]).nom;
    const id = prefixe === 'b' ? reste! : c;
    if (d.buildings.some((b) => b.id === id)) return texteBatiment(id).nom;
    if (UNIT_IDS.some((u) => u === id)) return texteUnite(id as UnitId).nom;
    return c;
  };

  const ajoute = (f: Partial<Fiche> & Pick<Fiche, 'id' | 'section' | 'nom' | 'desc' | 'vignette'>): void => {
    const complet: Fiche = { categorie: '', rang: null, vues: [], niveaux: [], faits: [], blocs: [], secrete: false, ...f };
    complet.blocs = complet.blocs.filter((b) => b.liens.length || b.lignes.length);
    fiches.push(complet);
  };

  // ── Recettes : seules les connues exposent leurs ressources ──
  const decouvertes = new Set(opts.discoveredRecipes ?? []);
  const connue = (r: RecipeDef): boolean => r.known || decouvertes.has(r.id);
  const connues = d.recipes.filter(connue);
  const lRecette = (r: RecipeDef, detail = ''): Lien => ({ vers: `c/${r.id}`, visuel: rangee(r.resources.map((x) => cleRes(d, x))), nom: texteRecette(r.id).nom, detail });

  // ═════════ Ressources ═════════
  const tousFlux = (b: BuildingDef): { consumes: Flow[]; produces: Flow[] }[] => [
    { consumes: b.consumes, produces: b.produces }, ...b.modes, ...(b.levelDefs ?? []).slice(1).map((l) => ({ consumes: l.consumes, produces: [] })),
  ];
  const debit = (l: Flow[], r: Res): number => l.find((f) => f.res === r)?.perMin ?? 0;
  const producteurs = (r: Res): BuildingDef[] => d.buildings.filter((b) => tousFlux(b).some((f) => debit(f.produces, r)));
  const consommateurs = (r: Res): BuildingDef[] => d.buildings.filter((b) => tousFlux(b).some((f) => debit(f.consumes, r)));
  const etendue = (b: BuildingDef, r: Res, cote: 'consumes' | 'produces'): string => {
    const v = [...new Set(tousFlux(b).map((f) => debit(f[cote], r)).filter((x) => x > 0))].sort((a, z) => a - z);
    return T.parMin(v.length > 1 ? `${nombre(v[0]!)} à ${nombre(v.at(-1)!)}` : nombre(v[0] ?? 0));
  };

  for (const r of [...d.resources].sort((a, b) => RES_CATEGORIES.indexOf(a.category) - RES_CATEGORIES.indexOf(b.category) || a.unlockRank - b.unlockRank)) {
    const t = texteRessource(r.res);
    const visuel = pile(`i.${r.key}`);
    const ingredients = new Map<Res, string[]>();
    for (const b of producteurs(r.res)) for (const f of tousFlux(b)) if (debit(f.produces, r.res)) for (const c of f.consumes) {
      const l = ingredients.get(c.res) ?? [];
      const texte = T.parAtelier(nombre(c.perMin), texteBatiment(b.id).nom);
      if (!l.includes(texte)) l.push(texte);
      ingredients.set(c.res, l);
    }
    const vivres = q.weaponTiers.filter((w) => w.vivresPer100 > 0);
    // Seule ressource que WeaponTierDef exige par un champ à part (vivresPer100).
    const estVivres = r.key === 'vivres';
    ajoute({
      id: `r/${r.key}`, section: 'ressources', categorie: r.category, nom: t.nom, desc: t.desc, rang: r.unlockRank as Rank, vignette: visuel,
      vues: [{ visuel, legende: '' }],
      faits: [
        { label: T.rang, valeur: texteRang(r.unlockRank as Rank).nom },
        { label: T.categorie, valeur: nomCategorie(r.category) },
        { label: T.nature, valeur: r.raw ? T.brute : T.transformee },
      ],
      blocs: [
        bloc(T.produitPar, producteurs(r.res).map((b) => lBat(b, etendue(b, r.res, 'produces')))),
        bloc(T.fabriqueAvecRes, [...ingredients].map(([c, l]) => lRes(c, l.join(' ; ')))),
        bloc(T.sertABatiments, consommateurs(r.res).map((b) => lBat(b, etendue(b, r.res, 'consumes')))),
        bloc(T.sertASoldats, UNIT_IDS.filter((u) => debit(d.units[u].upkeep, r.res)).map((u) => lUnite(u, T.parCent(nombre(debit(d.units[u].upkeep, r.res))), uniteVue(u)))),
        bloc(T.sertAArmes, estVivres
          ? vivres.map((w) => lArmes(w.tier, T.parCent(nombre(w.vivresPer100))))
          : q.weaponTiers.filter((w) => debit(w.upkeep, r.res)).map((w) => lArmes(w.tier, T.parCent(nombre(debit(w.upkeep, r.res)))))),
        bloc(T.sertARecettes, connues.filter((c) => c.resources.includes(r.res)).map((c) => lRecette(c, texteRecette(c.id).desc))),
        bloc(T.sertAussi, [], [
          ...q.regionGates.flatMap((g) => g.needs.filter((n) => n.res === r.res).map((n) => T.region(nombre(n.perMin), nombre(g.minDist)))),
          ...q.flowBonuses.filter((f) => f.res === r.res).map((f) => {
            const n = f.apply === 'or' || f.apply === 'autorite' ? nombre : signe;
            return T.bonusLibre[f.apply](n(f.perUnit), n(f.max));
          }),
        ]),
      ],
    });
  }

  // ═════════ Bâtiments ═════════
  // Une entrée par niveau gagné, dans l'ordre où les recherches s'achètent.
  const niveauxEnPlus: ResearchDef[] = [...d.research].sort((a, b) => a.rank - b.rank || a.cost - b.cost)
    .flatMap((r) => r.effects.flatMap((e) => (e.kind === 'buildingMaxLevel' ? Array<ResearchDef>(e.value).fill(r) : [])));
  /** Terrains utiles : une mine qui exige son gisement ne se bâtit que là où il se trouve. */
  const terrainsDe = (b: BuildingDef): Terrain[] =>
    b.deposit !== Deposit.Aucun && !b.depositOptional ? b.terrains.filter((t) => terrainsGisement(b.deposit, d).includes(t)) : b.terrains;
  const voisinsDe = (b: BuildingDef): BuildingDef[] => (b.adjacency ? d.buildings.filter((v) => v.tags.some((t) => b.adjacency!.tags.includes(t))) : []);
  const lienGisement = (b: BuildingDef): string => (b.depositOptional ? T.bonusGisement(signe(b.depositBonus)) : T.exige);
  const primeRoute = `${signe(q.roadLevels[0]!.prodBonus)} à ${signe(q.roadLevels.at(-1)!.prodBonus)}`;

  const niveauBatiment = (b: BuildingDef, n: number): Niveau => {
    const chateau = b.military === 'camp' && b.category === 'royal';
    const camp = b.military === 'camp' ? (chateau ? q.castleLevels : q.campLevels)[n - 1] : undefined;
    const mur = b.levelDefs?.[n - 1];
    const texte = camp ? texteNiveauCamp(n, chateau) : mur ? texteNiveauRempart(mur.key) : { nom: T.niveau(n), desc: '' };
    const cout = mur ? mur.cost : b.cost * b.levelCostMult ** (n - 1);
    const pop = b.population * (q.population.populationLevelMult[n - 1] ?? 1);
    const garde = camp?.protectRadius ?? b.guardRadius;
    const score = camp?.authority ?? b.authorityScore * n;
    const faits: Fait[] = [
      chateau && n === 1 ? { label: T.cout, valeur: T.offert } : { label: n === 1 ? T.cout : T.coutAmelioration, valeur: T.orVal(nombre(cout)), icone: 'i.or' },
      ...(mur ? faitsRecherche(mur.unlock) : []),
      ...(n > b.maxLevel ? faitsDe(niveauxEnPlus[n - b.maxLevel - 1]) : []),
    ];
    if (pop) faits.push({ label: T.population, valeur: `+${nombre(pop)}`, icone: 'i.population' });
    if (score) faits.push({ label: T.autorite, valeur: T.autoriteVal(nombre(score), nombre(b.authorityRadius)), icone: 'i.autorite' });
    if (garde) faits.push({ label: T.protection, valeur: T.rayonVal(nombre(garde)), icone: 'i.armee' });
    if (camp) faits.push({ label: T.garnisons, valeur: T.garnisonsVal(camp.garrisons, nombre(camp.capacity)) }, { label: T.murs, valeur: nombre(camp.walls) });
    if (b.garrisonSlots) faits.push({ label: T.defenseurs, valeur: nombre(b.garrisonSlots * (q.wallSlotsLevelMult[n - 1] ?? 1)) });
    if (UNIT_IDS.some((u) => d.units[u].trainedIn === b.military)) faits.push({ label: T.formations, valeur: String(n) });
    if (b.military === 'infirmerie') faits.push({ label: T.lits, valeur: nombre(q.infirmaryBeds * n) }, { label: T.guerison, valeur: T.parMinVal(nombre(q.infirmaryHealPerMin * n)) });
    if (b.naval === 'port') faits.push({ label: T.routesMer, valeur: nombre(q.routesPerPortLevel * n) });
    if (b.category === 'entrepot') faits.push({ label: T.entrepotCases, valeur: T.parMin(nombre(q.warehouseFlowPerSlot * n)) }, { label: T.entrepotRayon, valeur: T.casesVal(nombre(q.warehouseRadius)) });

    const flux: Flux[] = [];
    const ajouterFlux = (consumes: Flow[], produces: Flow[], or: number, suffixe = ''): void => {
      const sorties = [...lFlux(produces, n), ...(or ? [orLien(or * n)] : [])];
      const entrees = lFlux(consumes, mur ? 1 : n);
      if (entrees.length) flux.push({ titre: (sorties.length ? T.fabriqueAvec : T.entretien) + suffixe, liens: entrees });
      if (sorties.length) flux.push({ titre: T.produit + suffixe, liens: sorties });
    };
    const nomMode = (cle: string): string => (b.modes.length ? ` · ${T.autreMode(texteMode(cle).nom)}` : '');
    ajouterFlux(mur ? mur.consumes : b.consumes, b.produces, b.goldPerMin, nomMode(''));
    for (const m of b.modes) ajouterFlux(m.consumes, m.produces, 0, nomMode(m.key));
    return { nom: texte.nom, desc: texte.desc, visuel: surSol(vignetteBat(b, n), b.terrains), faits, flux };
  };

  const categoriesBat = [...new Set(d.buildings.map((b) => b.category))];
  for (const b of [...d.buildings].sort((x, y) => categoriesBat.indexOf(x.category) - categoriesBat.indexOf(y.category))) {
    const t = texteBatiment(b.id);
    const produits = [...new Set(tousFlux(b).flatMap((f) => f.produces.map((p) => p.res)))];
    const adj = b.adjacency;
    const gagnes = b.fixedMaxLevel ? [] : niveauxEnPlus;
    const plafond = b.maxLevel + gagnes.length;
    ajoute({
      id: `b/${b.id}`, section: 'batiments', categorie: b.category, nom: t.nom, desc: t.desc, rang: rangBatiment(b), vignette: surSol(vignetteBat(b), b.terrains),
      niveaux: Array.from({ length: Math.min(STADES, plafond) }, (_, i) => niveauBatiment(b, i + 1)),
      faits: [
        { label: T.rang, valeur: texteRang(rangBatiment(b)).nom },
        ...(b.needsUnlock ? faitsRecherche(`b:${b.id}`) : []),
        gagnes.length
          ? { label: T.niveauxRecherche(b.maxLevel + 1, plafond), valeur: T.parRecherche([...new Set(gagnes)].map((r) => texteRecherche(r.id).nom)) }
          : { label: T.niveaux, valeur: String(plafond) },
        ...(b.limit ? [{ label: T.limite, valeur: b.limit === 1 ? T.unique : T.limiteVal(b.limit) }] : []),
        ...(b.countCostStep && b.limit !== 1 ? [{ label: T.coutExemplaire, valeur: T.coutExemplaireVal(signe(b.countCostStep)) }] : []),
      ],
      blocs: [
        bloc(T.forme, UNIT_IDS.filter((u) => d.units[u].trainedIn === b.military).map((u) => lUnite(u, T.formationVal(nombre(d.units[u].trainGold), duree(d.units[u].trainSec)), uniteVue(u)))),
        bloc(T.ouConstruire, [...(b.deposit !== Deposit.Aucun ? [lGisement(b.deposit, lienGisement(b))] : []), ...terrainsDe(b).map((x) => lTerrain(x))], [
          ...(b.deposit === Deposit.Diamants ? [T.aussiIles] : []),
          ...(b.needsNavigable ? [T.eauNavigable] : b.needsWater ? [T.eau] : []),
          ...(b.produces.length ? [T.relie(primeRoute)] : []),
        ]),
        bloc(T.voisinage, voisinsDe(b).map((v) => lBat(v)), adj ? [T.voisinageVal(signe(adj.bonus), adj.radius, adj.max, signe(adj.bonus * adj.max))] : []),
        bloc(T.aideVoisins, d.buildings.filter((v) => v.adjacency?.tags.some((x) => b.tags.includes(x))).map((v) => lBat(v, signe(v.adjacency!.bonus)))),
        ...produits.map((r) => bloc(`${T.sertA} : ${nomRessource(r)}`, consommateurs(r).map((v) => lBat(v, etendue(v, r, 'consumes'))))),
        bloc(T.exigePar, q.weaponTiers.filter((w) => w.building === b.id).map((w) => lArmes(w.tier))),
        ...(b.category === 'entrepot' ? [
          bloc(T.recettesConnues, connues.map((r) => lRecette(r, texteRecette(r.id).desc)), [
            T.recettesSecretes(d.recipes.length - connues.length), T.generique(texteEffet(q.warehouseGenericEffect, nomCible)),
          ]),
        ] : []),
        bloc(T.bateauxLies, b.naval ? SHIP_IDS.map((s) => ({ vers: `n/${s}`, visuel: pile(`n.${s}`), nom: texteBateau(s).nom, detail: '' })) : []),
      ],
    });
  }

  // ═════════ Terrains et gisements ═════════
  for (let i = 0; i < TERRAIN_COUNT; i++) {
    const t = i as Terrain;
    const txt = texteTerrain(t);
    const prix = q.tileBasePrice[i]!;
    const achetable = Number.isFinite(prix);
    const batis = d.buildings.filter((b) => terrainsDe(b).includes(t));
    const gisements = Array.from({ length: DEPOSIT_COUNT - 1 }, (_, k) => (k + 1) as Deposit).filter((g) => terrainsGisement(g, d).includes(t));
    ajoute({
      id: idTerrain(t), section: 'terrains', categorie: 'terrains', nom: txt.nom, desc: txt.desc, vignette: pile(`t.${i}.0`),
      vues: [0, 1, 2, 3].map((v) => ({ visuel: pile(`t.${i}.${v}`), legende: '' })),
      faits: [
        { label: T.prixCase, valeur: achetable ? T.orVal(nombre(prix)) : T.pasAchetable, icone: 'i.or' },
        ...(achetable ? [{ label: T.impot, valeur: T.orMin(nombre(q.tileTaxPerMin[i]!)) }] : []),
        { label: T.routeCase, valeur: Number.isFinite(q.roadCost[i]!) ? T.orCase(nombre(q.roadCost[i]!)) : T.impossible, icone: 'i.route' },
        { label: T.navigable, valeur: NAVIGABLE.includes(t) ? T.oui : T.non },
      ],
      blocs: [
        bloc(T.onYBatit, batis.map((b) => lBat(b, b.deposit !== Deposit.Aucun && !b.depositOptional ? nomGisement(b.deposit) : ''))),
        bloc(T.gisementsPossibles, gisements.map((g) => lGisement(g))),
        bloc(T.regles, [], achetable ? [T.prixDistance] : []),
      ],
    });
  }
  for (let i = 1; i < DEPOSIT_COUNT; i++) {
    const g = i as Deposit;
    const batis = d.buildings.filter((b) => b.deposit === g);
    ajoute({
      id: idGisement(g), section: 'terrains', categorie: 'gisements', nom: nomGisement(g), desc: T.gisementDesc, vignette: pile(`d.${i}`),
      vues: [{ visuel: pile(`d.${i}`), legende: '' }],
      faits: [{ label: T.prixGisement, valeur: T.prixGisementVal(nombre(q.depositTileMult)), icone: 'i.or' }],
      blocs: [
        bloc(T.ouTrouver, g === Deposit.Celeste ? [{ vers: 'l/cratere', visuel: pile('s.cratere.0'), nom: T.lieux.cratere![0], detail: '' }] : terrainsGisement(g, d).map((t) => lTerrain(t)),
          g === Deposit.Celeste ? [T.seulementCratere] : g === Deposit.Diamants ? [T.aussiIles] : []),
        bloc(T.exploitePar, batis.map((b) => lBat(b, lienGisement(b)))),
        bloc(T.produit, [...new Set(batis.flatMap((b) => b.produces.map((p) => p.res)))].map((r) => lRes(r))),
      ],
    });
  }

  // ═════════ Villages ═════════
  const vuesVillage: Vue[] = [0, ...q.villageGold.map((_, i) => i + 1)].map((n) => ({ visuel: surSol(pile(`s.village.${n}`)), legende: n ? nomNiveauVillage(n) : T.villageAbandonne }));
  const idVillage = (n: number): string => `v/${n ? slug(nomNiveauVillage(n)) : 'abandonne'}`;
  const stades = (autreQue: number): Bloc =>
    bloc(T.prochain, autreQue < q.villageGold.length ? [{ vers: idVillage(autreQue + 1), visuel: vuesVillage[autreQue + 1]!.visuel, nom: nomNiveauVillage(autreQue + 1), detail: '' }] : [], []);
  ajoute({
    id: idVillage(0), section: 'villages', nom: T.villageAbandonne, desc: T.villageAbandonneDesc, vignette: vuesVillage[0]!.visuel, vues: vuesVillage,
    faits: [{ label: T.prixVillage, valeur: T.prixVillageVal(nombre(q.villageTileMult)), icone: 'i.or' }],
    blocs: [stades(0), bloc(T.regles, [], [T.villageRegle])],
  });
  q.villageGold.forEach((or, i) => {
    const n = i + 1;
    const attente = q.villageGrowSec[i];
    ajoute({
      id: idVillage(n), section: 'villages', nom: nomNiveauVillage(n), desc: T.villageDesc[i] ?? '', vignette: vuesVillage[n]!.visuel, vues: [vuesVillage[n]!],
      faits: [
        { label: T.orVillage, valeur: T.orMin(nombre(or)), icone: 'i.or' },
        { label: T.prochain, valeur: attente ? T.prochainVal(duree(attente), nomNiveauVillage(n + 1)) : T.dernierStade },
      ],
      blocs: [
        stades(n),
        bloc(T.regles, q.flowBonuses.filter((f) => f.apply === 'villes' && n >= 4).map((f) => lRes(f.res, T.villageLibre)), [T.villageRegle]),
      ],
    });
  });

  // ═════════ Routes ═════════
  q.roadLevels.forEach((r, i) => {
    const n = i + 1;
    const t = texteRoute(r.key);
    ajoute({
      id: `o/${r.key}`, section: 'routes', nom: t.nom, desc: t.desc, rang: rangUnlock(r.unlock) as Rank, vignette: pile(`r.${n}.10`),
      vues: [
        { visuel: pile(`r.${n}.10`), legende: T.routeSegment }, { visuel: pile(`r.${n}.pont.h`), legende: T.pont }, { visuel: pile(`r.${n}.grandpont.h`), legende: T.grandPont },
      ],
      faits: [
        { label: T.rang, valeur: texteRang(rangUnlock(r.unlock) as Rank).nom }, ...faitsRecherche(r.unlock),
        { label: T.routeProd, valeur: T.routeProdVal(signe(r.prodBonus)) }, { label: T.routeMarche, valeur: T.routeMarcheVal(signe(r.marchBonus)) },
        { label: T.routePeage, valeur: T.routePeageVal(nombre(q.roadGoldPerMinPerTile * r.goldMult)), icone: 'i.or' },
      ],
      blocs: [
        bloc(T.routePrix, q.roadCost.flatMap((c, x) => (Number.isFinite(c) ? [lTerrain(x as Terrain, T.orVal(nombre(c * r.costMult)))] : []))),
        bloc(T.regles, [], [T.routeRegle]),
      ],
    });
  });

  // ═════════ Bateaux ═════════
  const ports = d.buildings.filter((b) => b.naval);
  const rangPort = Math.max(0, ...ports.filter((b) => b.naval === 'port').map(rangBatiment));
  for (const s of SHIP_IDS) {
    const b = d.ships[s];
    const t = texteBateau(s);
    const rang = max(rangPort, rangUnlock(`s:${s}`));
    const visuel = pile(`n.${s}`);
    ajoute({
      id: `n/${s}`, section: 'bateaux', nom: t.nom, desc: t.desc, rang, vignette: visuel,
      niveaux: Array.from({ length: b.maxLevel }, (_, i): Niveau => {
        const m = b.levelMult ** i;
        return {
          nom: T.niveau(i + 1), desc: '', visuel, flux: [],
          faits: [
            i === 0
              ? { label: T.ouverture, valeur: T.ouvertureVal(nombre(b.cost), nombre(b.costPerTile)), icone: 'i.or' }
              : { label: T.coutAmelioration, valeur: T.orVal(nombre(b.cost * b.levelCostMult ** i)), icone: 'i.or' },
            ...faitsRecherche(i === 0 ? null : `sl:${i + 1}`),
            { label: T.capacite, valeur: T.capaciteVal(nombre(b.capacity * m)) },
            { label: T.commerce, valeur: T.commerceVal(nombre(b.goldPer10Tiles * m)) },
            { label: T.soldatsABord, valeur: b.troops ? nombre(b.troops * m) : T.aucun },
          ],
        };
      }),
      faits: [{ label: T.rang, valeur: texteRang(rang).nom }, ...faitsRecherche(`s:${s}`), { label: T.portee, valeur: T.casesVal(nombre(b.range)) }],
      blocs: [bloc(T.bateauxLies, ports.map((p) => lBat(p)))],
    });
  }

  // ═════════ Armée ═════════
  for (const u of UNIT_IDS) {
    const x = d.units[u];
    const t = texteUnite(u);
    const lieux = d.buildings.filter((b) => b.military === x.trainedIn);
    const rang = max(rangUnlock(x.unlock), ...lieux.map(rangBatiment));
    ajoute({
      id: `u/${u}`, section: 'armee', categorie: 'unites', nom: t.nom, desc: t.desc, rang, vignette: pile(`u.${u}.0.${uniteVue(u)}`),
      vues: q.weaponTiers.map((w) => ({ visuel: pile(`u.${u}.0.${w.tier}`), legende: texteNiveauArmes(w.tier).nom })),
      faits: [
        { label: T.rang, valeur: texteRang(rang).nom }, ...faitsRecherche(x.unlock),
        { label: T.formation, valeur: T.formationVal(nombre(x.trainGold), duree(x.trainSec)), icone: 'i.or' },
        { label: T.pv, valeur: nombre(x.pv) }, { label: T.attaque, valeur: T.attaqueVal(nombre(x.attaque), nombre(x.cadence)) }, { label: T.armure, valeur: nombre(x.armure) },
        { label: T.porteeUnite, valeur: x.portee < 2 ? T.melee : nombre(x.portee) }, { label: T.vitesse, valeur: nombre(x.vitesse) },
        { label: T.marche, valeur: T.marcheVal(nombre(x.marche)) }, { label: T.place, valeur: nombre(x.size) }, { label: T.portage, valeur: T.orVal(nombre(x.portage)) },
        { label: T.murFort, valeur: T.foisVal(nombre(x.versusMurs)) }, ...(x.espion ? [{ label: T.espion, valeur: T.oui }] : []),
      ],
      blocs: [
        bloc(T.fortContre, UNIT_IDS.filter((v) => x.versus[v] >= FORT).map((v) => lUnite(v, T.degats(nombre(x.versus[v])), uniteVue(v)))),
        bloc(T.craint, UNIT_IDS.filter((v) => d.units[v].versus[u] >= FORT).map((v) => lUnite(v, T.subit(nombre(d.units[v].versus[u])), uniteVue(v)))),
        bloc(T.frappeMal, UNIT_IDS.filter((v) => x.versus[v] <= FAIBLE).map((v) => lUnite(v, T.degats(nombre(x.versus[v])), uniteVue(v)))),
        bloc(T.formeDans, lieux.map((b) => lBat(b))),
        bloc(T.entretien100, lFlux(x.upkeep), [T.penurie(pourcent(q.armyMinEfficiency))]),
        bloc(T.equipement, q.weaponTiers.filter((w) => !w.units || w.units.includes(u)).map((w) => ({
          ...lArmes(w.tier, T.bonusVal(nombre(w.attaque), nombre(w.pv))), visuel: pile(`u.${u}.0.${w.tier}`),
        }))),
      ],
    });
  }
  const idVivres = d.resources.find((r) => r.key === 'vivres')!.res;
  for (const w of q.weaponTiers) {
    const t = texteNiveauArmes(w.tier);
    const permises = w.units ?? UNIT_IDS;
    const rang = max(rangUnlock(w.unlock), rangFlux(w.upkeep));
    const lieu = d.buildings.find((b) => b.id === w.building);
    const special = w.special ? texteEffetSpecial(w.special) : null;
    ajoute({
      id: `a/${w.key}`, section: 'armee', categorie: 'armes', nom: t.nom, desc: t.desc, rang, vignette: pile(`u.${UNIT_IDS[0]}.0.${w.tier}`),
      vues: permises.map((u) => ({ visuel: pile(`u.${u}.0.${w.tier}`), legende: texteUnite(u).nom })),
      faits: [
        { label: T.positionArmes, valeur: T.rangNumero(w.tier, q.weaponTiers.length) }, { label: T.rang, valeur: texteRang(rang).nom }, ...faitsRecherche(w.unlock),
        { label: T.bonus, valeur: T.bonusVal(nombre(w.attaque), nombre(w.pv)) }, { label: T.armure, valeur: T.armureVal(nombre(w.armure)) },
        ...(special ? [{ label: T.effetSpecial, valeur: `${special.nom}. ${special.desc}` }] : []),
      ],
      blocs: [
        bloc(T.entretienArmes, [...lFlux(w.upkeep), ...(w.vivresPer100 ? [lRes(idVivres, T.parMin(nombre(w.vivresPer100)))] : [])], [T.painEnPlus]),
        bloc(T.batimentExige, lieu ? [lBat(lieu)] : [], lieu ? [T.facultatif] : []),
        bloc(T.unitesPermises, permises.map((u) => lUnite(u, '', w.tier))),
      ],
    });
  }

  // ═════════ Recettes ═════════
  const entrepots = d.buildings.filter((b) => b.category === 'entrepot').map((b) => lBat(b));
  // Numéro stable : position dans la liste complète, connue ou non.
  const ordre = d.recipes.map((r, i) => ({ r, numero: i + 1 })).sort((a, b) => a.r.rank - b.r.rank);
  for (const { r } of ordre.filter((o) => connue(o.r))) {
    const t = texteRecette(r.id);
    const visuel = rangee(r.resources.map((x) => cleRes(d, x)));
    ajoute({
      id: `c/${r.id}`, section: 'recettes', categorie: 'connues', nom: t.nom, desc: t.desc, rang: r.rank, vignette: visuel, vues: [{ visuel, legende: '' }],
      faits: [
        { label: T.rangConseille, valeur: texteRang(r.rank).nom },
        { label: T.porteeRecette, valeur: r.scope === 'rayon' ? T.porteeRayon(nombre(q.warehouseRadius)) : T.porteeRoyaume },
      ],
      blocs: [bloc(T.ingredients, r.resources.map((x) => lRes(x, T.recetteDebit(nombre(q.warehouseFlowPerSlot))))), bloc(T.regles, entrepots, [T.recetteRegle])],
    });
  }
  for (const { r, numero } of ordre.filter((o) => !connue(o.r))) {
    // Ni nom, ni effet, ni id, ni ressources : l'indice et leur nombre seulement.
    ajoute({
      id: `c/secret-${numero}`, section: 'recettes', categorie: 'secretes', nom: T.recetteSecrete(numero), desc: texteRecette(r.id).indice, rang: r.rank,
      vignette: { genre: 'signe', texte: '?'.repeat(r.resources.length) }, vues: [{ visuel: { genre: 'signe', texte: '?'.repeat(r.resources.length) }, legende: '' }], secrete: true,
      faits: [{ label: T.rangConseille, valeur: texteRang(r.rank).nom }, { label: T.nbRessources, valeur: String(r.resources.length) }],
      blocs: [bloc(T.regles, entrepots, [T.recetteSecreteRegle])],
    });
  }

  // ═════════ Lieux ═════════
  const lieu = (cle: string, faits: Fait[], blocs: Bloc[]): void => {
    const [nom, desc] = T.lieux[cle]!;
    ajoute({
      id: `l/${cle}`, section: 'lieux', nom, desc, vignette: surSol(pile(`s.${cle}.0`)),
      vues: [{ visuel: surSol(pile(`s.${cle}.0`)), legende: T.etatNeutre }, { visuel: surSol(pile(`s.${cle}.1`)), legende: T.etatSoumis }], faits, blocs,
    });
  };
  const tiers = q.siteWeaponTier;
  for (const cle of ['camp', 'fort', 'capitale'] as const) {
    const g = q.siteGarrison[cle];
    const limite = cle === 'camp' ? WORLD_CONFIG_LIMITS.camps : cle === 'capitale' ? WORLD_CONFIG_LIMITS.capitals : null;
    const arme = (i: number): string => texteNiveauArmes(tiers[i]!).nom;
    lieu(cle, [
      ...(limite ? [{ label: T.nombreParDefaut, valeur: T.nombreParDefautVal(nombre(limite.def)) }] : []),
      { label: T.gardiens, valeur: T.gardiensVal(nombre(Math.round(g.base)), nombre(Math.round(g.base * tiers.length ** g.pow))), icone: 'i.armee' },
      { label: T.armesEnnemies, valeur: T.armesEnnemiesVal(arme(0), arme(tiers.length - 1)) },
      { label: T.soumissionOr, valeur: T.aPartirDe(nombre(q.bribeCost[cle])), icone: 'i.or' },
      { label: T.butin, valeur: T.butinVal(nombre(q.lootGold[cle])), icone: 'i.or' },
      { label: T.objetHeros, valeur: T.chance(pourcent(q.heroItemChance[cle])) },
    ], [
      bloc(T.gardiens, UNIT_IDS.flatMap((u, i) => (g.mix[i] ? [lUnite(u, pourcent(g.mix[i]!), uniteVue(u))] : []))),
      bloc(T.regles, [], [T.lieuGarde]),
    ]);
  }
  lieu('legende', [{ label: T.bienfaits, valeur: T.bienfaitsVal(nombre(d.legendEffects.length)) }], []);
  lieu('tresor', [{ label: T.butin, valeur: T.butinVal(nombre(q.treasureGold)), icone: 'i.or' }], []);
  const auCratere = d.buildings.filter((b) => b.deposit === Deposit.Celeste);
  lieu('cratere', [], [bloc(T.pieces, [lGisement(Deposit.Celeste), ...auCratere.map((b) => lBat(b)), ...auCratere.flatMap((b) => b.produces.map((p) => lRes(p.res)))])]);

  // ═════════ Rangs : « débloque » se lit sur toutes les fiches déjà faites ═════════
  const avant = [...fiches];
  for (const r of d.ranks) {
    const t = texteRang(r.rank);
    const visuel: Visuel = { genre: 'signe', texte: String(r.rank + 1) };
    const besoins: [string, number, string][] = [
      [T.besoinAutorite, r.needAuthority, 'i.autorite'], [T.besoinPopulation, r.needPopulation, 'i.population'], [T.besoinCases, r.needTiles, ''], [T.besoinVillages, r.needVillages, ''],
    ];
    const conditions: Fait[] = besoins.filter(([, v]) => v > 0).map(([label, v, icone]) => ({ label, valeur: nombre(v), ...(icone ? { icone } : {}) }));
    if (r.needCapitalShare) conditions.push({ label: T.besoinCapitales, valeur: T.besoinCapitalesVal(pourcent(r.needCapitalShare)) });
    const recherches = d.research.filter((x) => x.rank === r.rank).length;
    ajoute({
      id: `g/${r.key}`, section: 'rangs', nom: t.nom, desc: t.desc, rang: r.rank, vignette: visuel, vues: [{ visuel, legende: '' }],
      faits: [{ label: T.position, valeur: T.rangNumero(r.rank + 1, d.ranks.length) }, ...conditions],
      blocs: [
        bloc(T.conditions, [], conditions.length ? [] : [T.depart]),
        bloc(T.accorde, [], r.effects.map((e) => texteEffet(e, nomCible))),
        ...SECTIONS.filter((s) => s !== 'recettes').map((s) =>
          bloc(T.debloque(NOMS_SECTIONS[s].toLowerCase()), avant.filter((f) => f.section === s && f.rang === r.rank).map((f) => ({ vers: f.id, visuel: f.vignette, nom: f.nom, detail: '' })))),
        bloc(T.regles, [], recherches ? [T.recherches(recherches)] : []),
      ],
    });
  }

  // ── Assemblage ──
  const parId = new Map(fiches.map((f) => [f.id, f]));
  const noter = (v: Visuel): void => { if (v.genre !== 'signe') { for (const c of v.cles) cles.add(c); if (v.fond) cles.add(v.fond); } };
  for (const f of fiches) {
    noter(f.vignette);
    for (const v of f.vues) noter(v.visuel);
    for (const n of f.niveaux) { noter(n.visuel); for (const x of n.faits) if (x.icone) cles.add(x.icone); for (const x of n.flux) for (const l of x.liens) noter(l.visuel); }
    for (const x of f.faits) if (x.icone) cles.add(x.icone);
    for (const b of f.blocs) for (const l of b.liens) noter(l.visuel);
  }
  const vide: Categorie[] = [];
  return {
    fiches, parId, cles: [...cles],
    categories: {
      ressources: RES_CATEGORIES.map((c) => ({ id: c, nom: nomCategorie(c) })),
      batiments: categoriesBat.map((c) => ({ id: c, nom: nomCategorieBatiment(c) })),
      terrains: [{ id: 'terrains', nom: T.catTerrains }, { id: 'gisements', nom: T.catGisements }],
      villages: vide, routes: vide, bateaux: vide,
      armee: [{ id: 'unites', nom: T.catUnites }, { id: 'armes', nom: T.catArmes }],
      recettes: [{ id: 'connues', nom: T.catConnues }, { id: 'secretes', nom: T.catSecretes }],
      rangs: vide, lieux: vide,
    },
  };
}

// ───────────────────────── Recherche plein texte ─────────────────────────

export interface Filtre { section?: SectionId | null; categorie?: string | null; rang?: Rank | null; texte?: string }

const index = new WeakMap<Fiche, { nom: string; tout: string }>();
function indexDe(f: Fiche): { nom: string; tout: string } {
  let i = index.get(f);
  if (!i) {
    const nom = ` ${sansAccents(f.nom)}`;
    index.set(f, i = { nom, tout: `${nom} ${sansAccents(f.desc)}` });
  }
  return i;
}
/** 0 = ne correspond pas ; plus c'est haut, plus la fiche est pertinente. Chaque mot doit commencer un mot du texte. */
function pertinence(f: Fiche, mots: string[]): number {
  const i = indexDe(f);
  if (!mots.every((m) => i.tout.includes(` ${m}`))) return 0;
  const requete = mots.join(' ');
  if (i.nom === ` ${requete}`) return 4;
  if (`${i.nom} `.includes(` ${requete} `)) return 3;
  return mots.every((m) => i.nom.includes(` ${m}`)) ? 2 : 1;
}

/** Fiches retenues : dans l'ordre du catalogue, ou par pertinence s'il y a un texte. */
export function filtrer(cat: Catalogue, filtre: Filtre): Fiche[] {
  const base = cat.fiches.filter((f) =>
    (!filtre.section || f.section === filtre.section) && (!filtre.categorie || f.categorie === filtre.categorie) && (filtre.rang == null || f.rang === filtre.rang));
  const mots = sansAccents(filtre.texte ?? '').split(' ').filter(Boolean);
  if (!mots.length) return base;
  return base.map((f) => ({ f, p: pertinence(f, mots) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).map((x) => x.f);
}
