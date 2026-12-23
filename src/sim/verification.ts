/**
 * Recalcul complet, à partir des seules données premières (cases possédées,
 * type/niveau/mode/case de chaque bâtiment, lieux). Sert aux tests : la liste
 * des écarts avec les totaux tenus au fil du jeu doit rester vide.
 */
import { MAP_SIZE, SiteState, TILE_COUNT, TileFlag } from '../contracts';
import { rayonnerBatiment } from './autorite';
import { compterVoisins, multLocalPrevu } from './batiments';
import { calculerDebits, calculerOr, poidsProduction } from './debits';
import { recalculerEffets } from './effets';
import { LIBRE, nouveauJeu } from './etat';
import type { Jeu } from './etat';
import { calculerPopulation } from './taille';

export function recalculerTout(jeu: Jeu): string[] {
  const ecarts: string[] = [];
  const egal = (nom: string, a: number, b: number, tolerance = 0): void => {
    if (!(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b)))) ecarts.push(`${nom} : ${a} au lieu de ${b}`);
  };
  const { etat, monde } = jeu;
  const b = etat.buildings;

  // Un jeu témoin, rempli sans passer par les mises à jour incrémentales.
  const t = nouveauJeu(monde, jeu.data, {});
  t.etat.rank = etat.rank;
  for (const r of jeu.recherches) t.recherches.add(r);
  t.etat.siteState.set(etat.siteState);
  for (const s of monde.sites) {
    if (etat.siteState[s.id] >= SiteState.Acquis) t.lieuxAcquis[s.kind]++;
    if (etat.siteState[s.id] === SiteState.Relie) t.villagesParNiveau[etat.villageLevel[s.id]]++;
  }
  t.reservations.set(jeu.reservations);
  recalculerEffets(t);

  for (let i = 0; i < TILE_COUNT; i++) {
    if (!(etat.tileFlags[i] & TileFlag.Owned)) continue;
    t.etat.ownedCount++;
    t.casesParTerrain[monde.terrain[i]]++;
    t.casesParMasse[monde.landmass[i]]++;
    if (!(etat.tileFlags[i] & TileFlag.Revealed)) ecarts.push(`case ${i} possédée mais cachée`);
  }
  t.etat.buildingAt.set(etat.buildingAt);
  Object.assign(t.etat, { buildings: b });
  let nb = 0;
  for (let id = 0; id < b.count; id++) {
    if (b.type[id] === LIBRE) continue;
    nb++;
    const def = jeu.data.buildings[b.type[id]];
    egal(`case du bâtiment ${id}`, etat.buildingAt[b.tile[id]], id);
    t.nbParType[def.type]++;
    t.nbParNiveau[def.type * 16 + b.level[id]]++;
    egal(`voisins de ${id}`, jeu.voisins[id], compterVoisins(t, def, b.tile[id]));
    egal(`localMult de ${id}`, b.localMult[id], Math.fround(multLocalPrevu(t, def.type, b.tile[id])));
    rayonnerBatiment(t, def, b.level[id], b.tile[id], 1);
    // Regroupement direct, dans l'ordre des emplacements.
    const palier = def.levelDefs ? b.level[id] : 0;
    const zone = monde.landmass[b.tile[id]] <= 1 ? 0 : monde.landmass[b.tile[id]];
    const cle = ((def.type * 16 + b.mode[id]) * 16 + palier) * 65536 + zone;
    const g = t.groupes.get(cle) ?? { cle, type: def.type, mode: b.mode[id], palier, zone, nombre: 0, niveaux: 0, poids: 0, efficacite: 1 };
    g.nombre++;
    g.niveaux += b.level[id];
    g.poids += poidsProduction(t, id);
    t.groupes.set(cle, g);
  }
  t.groupesTries = [...t.groupes.values()].sort((x, y) => x.cle - y.cle);
  let occupees = 0;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) if (etat.buildingAt[i] >= 0) occupees++;
  egal('cases bâties', occupees, nb);
  egal('nombre de bâtiments', jeu.nbBatiments, nb);
  egal('cases possédées', etat.ownedCount, t.etat.ownedCount);
  jeu.casesParTerrain.forEach((v, k) => egal(`cases de terrain ${k}`, v, t.casesParTerrain[k]));
  jeu.casesParMasse.forEach((v, k) => egal(`cases de la masse ${k}`, v, t.casesParMasse[k]));
  jeu.nbParType.forEach((v, k) => egal(`exemplaires du type ${k}`, v, t.nbParType[k]));
  jeu.nbParNiveau.forEach((v, k) => egal(`exemplaires par niveau ${k}`, v, t.nbParNiveau[k]));
  jeu.lieuxAcquis.forEach((v, k) => egal(`lieux acquis ${k}`, v, t.lieuxAcquis[k]));
  let ecartAutorite = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (jeu.autoriteSomme[i] !== t.autoriteSomme[i] || etat.authority[i] !== Math.min(100, t.autoriteSomme[i])) ecartAutorite++;
  }
  egal('cases à l\'Autorité fausse', ecartAutorite, 0);

  egal('nombre de groupes', jeu.groupes.size, t.groupes.size);
  for (const g of t.groupesTries) {
    const h = jeu.groupes.get(g.cle);
    egal(`groupe ${g.cle} : nombre`, h?.nombre ?? -1, g.nombre);
    egal(`groupe ${g.cle} : niveaux`, h?.niveaux ?? -1, g.niveaux);
    egal(`groupe ${g.cle} : poids`, h?.poids ?? -1, g.poids);
  }

  const pop = calculerPopulation(t);
  egal('Population', etat.population, pop.total);
  t.etat.population = pop.total;
  calculerDebits(t);
  calculerOr(t);
  jeu.produit.forEach((v, r) => egal(`produit ${r}`, v, t.produit[r], 1e-12));
  jeu.utilise.forEach((v, r) => egal(`utilisé ${r}`, v, t.utilise[r], 1e-12));
  jeu.ratio.forEach((v, r) => egal(`ratio ${r}`, v, t.ratio[r], 1e-12));
  egal('or par minute', jeu.or.total, t.or.total, 1e-12);
  egal('score d\'Autorité', etat.authorityScore, t.etat.authorityScore, 1e-12);
  return ecarts;
}
