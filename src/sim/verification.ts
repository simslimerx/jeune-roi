/**
 * Recalcul complet, à partir des seules données premières (cases possédées, routes,
 * type/niveau/mode/ressources/case de chaque bâtiment, lieux, routes maritimes). Sert
 * aux tests : la liste des écarts avec l'état tenu au fil du jeu doit rester vide.
 */
import { SiteKind, SiteState, TILE_COUNT, TileFlag } from '../contracts';
import type { BuildingStore } from '../contracts';
import { garnisonsDe, majEntretien, tableCamp } from './armee';
import { refaireAutorite } from './autorite';
import { compterVoisins, fixerMult, refaireMultLocaux } from './batiments';
import { combosAutour, memesCombos } from './combos';
import { calculerDebits, calculerOr, inscrire, touchesDe } from './debits';
import { preparerEffets, recalculerEffets } from './effets';
import { listerEntrepots, listerRoyaux } from './entrepots';
import { LIBRE, nouveauJeu } from './etat';
import type { Jeu } from './etat';
import { majMer } from './mer';
import { majEnceintes } from './remparts';
import { majReseau } from './reseau';
import { calculerPopulation } from './taille';

export function recalculerTout(jeu: Jeu): string[] {
  const ecarts: string[] = [];
  const egal = (nom: string, a: number, b: number, tolerance = 0): void => {
    if (!(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b)))) ecarts.push(`${nom} : ${a} au lieu de ${b}`);
  };
  const tableau = (nom: string, a: ArrayLike<number>, b: ArrayLike<number>, tolerance = 0): void => {
    let n = 0;
    let premier = -1;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (Math.abs(a[i] - b[i]) <= tolerance * Math.max(1, Math.abs(a[i]), Math.abs(b[i]))) continue;
      if (n++ === 0) premier = i;
    }
    if (n > 0) ecarts.push(`${nom} : ${n} écart(s), dont [${premier}] ${a[premier]} au lieu de ${b[premier]}`);
  };
  const { etat, monde } = jeu;
  const b = etat.buildings;

  // Un jeu témoin, rempli d'un coup au lieu de suivre l'histoire de la partie.
  const t = nouveauJeu(monde, jeu.data, {});
  const copie = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'number' ? v : v.slice()])) as unknown as BuildingStore;
  t.etat.rank = etat.rank;
  for (const r of jeu.recherches) t.recherches.add(r);
  t.etat.siteState.set(etat.siteState);
  t.etat.villageLevel.set(etat.villageLevel);
  // L'armée est une donnée première ; seuls son entretien et ses camps se vérifient.
  t.armee = structuredClone(jeu.armee);
  for (const s of monde.sites) {
    if (etat.siteState[s.id] < SiteState.Acquis) continue;
    t.lieuxAcquis[s.kind]++;
    if (s.kind === SiteKind.Village) t.villages.push(s.id);
  }
  t.reservations.set(jeu.reservations);
  t.etat.tileFlags.set(etat.tileFlags);
  t.etat.roadLevel.set(etat.roadLevel);
  t.etat.buildingAt.set(etat.buildingAt);
  for (let i = 0; i < TILE_COUNT; i++) {
    const f = etat.tileFlags[i];
    if (f === 0) continue;
    t.etat.tileFlags[i] &= ~TileFlag.RoadLinked;
    if (f & TileFlag.Road) t.casesRoute.add(i);
    if (((f & TileFlag.Road) !== 0) !== etat.roadLevel[i] > 0) ecarts.push(`route ${i} : bit et niveau en désaccord`);
    if (!(f & TileFlag.Owned)) continue;
    t.etat.ownedCount++;
    t.casesParTerrain[monde.terrain[i]]++;
    t.casesParMasse[monde.landmass[i]]++;
    if (!(f & TileFlag.Revealed)) ecarts.push(`case ${i} possédée mais cachée`);
  }
  for (const r of jeu.routesMer.values()) t.routesMer.set(r.id, r);

  preparerEffets(t);
  Object.assign(t.etat, { buildings: copie });
  copie.linked.fill(0);
  for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE && jeu.data.buildings[b.type[id]].category === 'entrepot') t.idsEntrepots.add(id);
  t.entrepots = listerEntrepots(t);
  t.royaux = listerRoyaux(t.entrepots);
  t.combosActifs = [...new Set(t.entrepots.map((w) => w.combo))].sort((x, y) => x.cle - y.cle);
  for (const s of t.villages) t.touchesVillages.set(s, combosAutour(t, monde.sites[s].y * monde.size + monde.sites[s].x));
  let occupees = 0;
  for (let i = 0; i < TILE_COUNT; i++) if (etat.buildingAt[i] >= 0) occupees++;
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE) continue;
    t.nbBatiments++;
    const def = jeu.data.buildings[b.type[id]];
    egal(`case du bâtiment ${id}`, etat.buildingAt[b.tile[id]], id);
    t.nbParType[def.type]++;
    t.nbParNiveau[def.type * 16 + b.level[id]]++;
    t.voisins[id] = compterVoisins(t, def, b.tile[id]);
    const l = combosAutour(t, b.tile[id]);
    if (l.length > 0) t.touches.set(id, l);
    fixerMult(t, id);
    inscrire(t, id);
  }
  const camps = t.armee.camps.map((c) => c.id).sort((x, y) => x - y).join();
  const batis: number[] = [];
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE || jeu.data.buildings[b.type[id]].military !== 'camp') continue;
    batis.push(id);
    egal(`garnisons du camp ${id}`, garnisonsDe(t, id).length, tableCamp(t, id).garrisons);
  }
  if (camps !== batis.join()) ecarts.push(`camps ${camps} au lieu de ${batis.join()}`);
  for (const g of jeu.armee.garnisons) {
    if (g.missionId >= 0 !== jeu.armee.missions.some((m) => m.id === g.missionId && m.garnisonId === g.id)) ecarts.push(`mission de la garnison ${g.id}`);
    if ([...g.troops, ...g.blesses, ...g.renforts].some((n) => !Number.isInteger(n) || n < 0)) ecarts.push(`effectifs de la garnison ${g.id}`);
  }
  for (const s of monde.sites) {
    const libre = etat.siteState[s.id] >= SiteState.Acquis;
    if (s.guardRadius > 0 && (monde.guardOf[s.y * monde.size + s.x] === s.id) === libre) ecarts.push(`zone du lieu ${s.id}`);
  }
  majMer(t);
  majReseau(t);
  majEnceintes(t);
  majEntretien(t);
  calculerDebits(t, () => refaireMultLocaux(t));
  recalculerEffets(t);
  refaireAutorite(t);
  const pop = calculerPopulation(t);
  t.etat.population = pop.total;
  calculerOr(t);

  egal('cases bâties', occupees, t.nbBatiments);
  egal('nombre de bâtiments', jeu.nbBatiments, t.nbBatiments);
  egal('cases possédées', etat.ownedCount, t.etat.ownedCount);
  egal('cases de route', jeu.casesRoute.size, t.casesRoute.size);
  for (const nom of ['voisins', 'multBase', 'poids', 'casesParTerrain', 'casesParMasse', 'nbParType', 'nbParNiveau', 'lieuxAcquis', 'autoriteSomme', 'routesReliees'] as const) {
    tableau(nom, jeu[nom], t[nom]);
  }
  for (const nom of ['tileFlags', 'authority'] as const) tableau(nom, etat[nom], t.etat[nom]);
  const nl = monde.sites.length;
  tableau('siteState', etat.siteState.subarray(0, nl), t.etat.siteState.subarray(0, nl));
  tableau('localMult', b.localMult, copie.localMult);
  tableau('linked', b.linked, copie.linked);
  tableau('villages', jeu.villages, t.villages);
  egal('villages reliés', jeu.villagesRelies, t.villagesRelies);
  egal('bâtiments reliés', jeu.batimentsRelies, t.batimentsRelies);
  tableau('têtes de pont', [...jeu.tetesDePont].sort((x, y) => x - y), [...t.tetesDePont].sort((x, y) => x - y));

  // Les combinaisons sont des objets propres à chaque jeu : on compare leurs clés.
  const cles = (l: { cle: number }[]): string => l.map((c) => c.cle).join();
  if (cles(jeu.royaux) !== cles(t.royaux)) ecarts.push('recettes de royaume');
  for (let id = 0; id < b.count; id++) if (cles(touchesDe(jeu, id)) !== cles(touchesDe(t, id))) ecarts.push(`recettes reçues par ${id}`);
  for (const s of t.villages) if (!memesCombos(jeu.touchesVillages.get(s) ?? [], (t.touchesVillages.get(s) ?? []).map((c) => jeu.combos.get(c.cle)!))) ecarts.push(`recettes reçues par le village ${s}`);
  egal('nombre de groupes', jeu.groupes.size, t.groupes.size);
  for (const g of t.groupesTries) {
    const h = jeu.groupes.get(g.cle);
    egal(`groupe ${g.cle} : nombre`, h?.nombre ?? -1, g.nombre);
    egal(`groupe ${g.cle} : conso`, h?.conso ?? -1, g.conso);
    egal(`groupe ${g.cle} : poids`, h?.poids ?? -1, g.poids);
    const resume = (x: typeof g | undefined): string => JSON.stringify(x?.touches.map((y) => [y.combo.cle, y.nombre, y.poids, y.conso]));
    if (resume(h) !== resume(g)) ecarts.push(`groupe ${g.cle} : touches ${resume(h)} au lieu de ${resume(g)}`);
  }
  if (JSON.stringify(jeu.armee.postes) !== JSON.stringify(t.armee.postes)) ecarts.push('soldats postés');
  if (JSON.stringify(jeu.enceintes) !== JSON.stringify(t.enceintes)) ecarts.push('enceintes');
  if (JSON.stringify([...jeu.iles]) !== JSON.stringify([...t.iles])) ecarts.push('îles');

  egal('Population', etat.population, pop.total);
  tableau('produit', jeu.produit, t.produit, 1e-12);
  tableau('entretien', jeu.entretien, t.entretien, 1e-12);
  tableau('utilisé', jeu.utilise, t.utilise, 1e-12);
  tableau('ratio', jeu.ratio, t.ratio, 1e-12);
  egal('or par minute', jeu.or.total, t.or.total, 1e-12);
  egal('score d\'Autorité', etat.authorityScore, t.etat.authorityScore, 1e-12);
  return ecarts;
}
