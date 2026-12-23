/**
 * Simulation du jeu : entrée publique (voir SimApi et GameSim dans les contrats).
 *
 *   etat.ts          l'objet Jeu : état public, agrégats, tampons
 *   cases.ts         prix, devis, achat, brouillard       autorite.ts   carte et score d'Autorité
 *   batiments.ts     pose, niveaux, voisinage             debits.ts     débits, pénuries, or par minute
 *   effets.ts        somme des effets actifs              taille.ts     Population et plafonds
 *   progression.ts   recherches, rangs, objectifs         temps.ts      avance et événements datés
 *   sauvegarde.ts    format, migrations (codage.ts)       triche.ts
 *   reseau.ts        connexité depuis le château          routes.ts     tracés et « Relier tout » (tas.ts)
 *   villages.ts      ralliement, croissance               mer.ts        routes maritimes, îles
 *   combos.ts        recettes et non-cumul                entrepots.ts  assignation, découverte
 *   remparts.ts      pose en ligne, enceintes
 *   cycle.ts         fin d'opération                      verification.ts  recalcul complet (tests)
 *   armee.ts         camps, garnisons, formation, soins    missions.ts   trajets (trajets.ts), assauts, renforts
 *   combats.ts       défense des lieux, rapports           combatSimple.ts  résolveur de secours
 *   lieux.ts         soumission                            raids.ts, heros.ts, eres.ts
 *   hasard.ts        tirages sans état                     troupes.ts    calculs d'effectifs
 *
 * createGame modifie `world` en cours de partie (zones libérées, lieux des Ères) et
 * le remet à neuf au départ : un même objet peut resservir, mais pas à deux parties à la fois.
 */
import { MAP_SIZE, Terrain } from '../contracts';
import type { GameSim, SimApi } from '../contracts';
import { methodesArmee } from './armee';
import {
  ameliorer, batir, changerMode, coutAmelioration, coutConstruction, debloque, demolir, existe, multLocalPrevu, niveauMax, peutBatir, poser,
} from './batiments';
import { acheterCases, devis, gardee, peutAcheterCase, prendreCases, prixCase } from './cases';
import { finir, mettreAJour } from './cycle';
import { groupeDe, lignes, penuries } from './debits';
import { sommeEffets } from './effets';
import { methodesEntrepots } from './entrepots';
import { methodesEres, remettreANeuf } from './eres';
import { estCase, nouveauJeu } from './etat';
import type { Jeu } from './etat';
import { ecouter } from './evenements';
import { methodesHeros } from './heros';
import { methodesLieux } from './lieux';
import { majExploration, methodesMer } from './mer';
import { methodesMissions } from './missions';
import { coutRecherche, objectifs, peutRechercher, rangSuivant, rechercher } from './progression';
import { methodesRaids } from './raids';
import { methodesRemparts } from './remparts';
import { methodesRoutes } from './routes';
import { SAVE_VERSION, configOfSave, enregistrer, migrateSave, restaurer } from './sauvegarde';
import { tailleRoyaume } from './taille';
import { avancer } from './temps';
import * as triche from './triche';
import { recalculerTout } from './verification';
import { reprendreCroissance } from './villages';

export { SAVE_VERSION, configOfSave, migrateSave };

/** Accès interne pour les tests : partie publique -> noyau. */
const noyaux = new WeakMap<GameSim, Jeu>();

function installerDepart(jeu: Jeu): void {
  const { monde, bal, etat } = jeu;
  mettreAJour(jeu); // effets du rang 0
  etat.gold = bal.startGold;
  const cases: number[] = [];
  const r = bal.startRadius;
  for (let y = Math.max(0, monde.startY - r); y <= Math.min(MAP_SIZE - 1, monde.startY + r); y++) {
    for (let x = Math.max(0, monde.startX - r); x <= Math.min(MAP_SIZE - 1, monde.startX + r); x++) {
      const i = y * MAP_SIZE + x;
      if (monde.terrain[i] !== Terrain.Mer && !gardee(jeu, i)) cases.push(i);
    }
  }
  prendreCases(jeu, cases);
  poser(jeu, jeu.data.buildings.findIndex((d) => d.id === 'chateau'), monde.startY * MAP_SIZE + monde.startX);
}

export const createGame: SimApi['createGame'] = (world, data, save, deps = {}) => {
  remettreANeuf(world);
  const jeu = nouveauJeu(world, data, deps);
  if (save) restaurer(jeu, save);
  else installerDepart(jeu);
  mettreAJour(jeu);
  reprendreCroissance(jeu);
  majExploration(jeu, true);
  // Personne n'écoute encore : ce qui précède n'est pas une nouvelle.
  jeu.fil.length = 0;
  jeu.batimentsModifies.clear();
  Object.assign(jeu.rect, { x0: MAP_SIZE, y0: MAP_SIZE, x1: -1, y1: -1 });
  // Fait revérifier rang et objectifs au premier `advance` (équilibrage changé entre deux versions).
  jeu.sale.or = true;

  /** Exécute une action, puis remet tout d'aplomb et distribue les événements. */
  const agir = <T>(action: () => T): T => {
    const r = action();
    finir(jeu);
    return r;
  };
  /** Pour les actions à Result : rien à finir si elles sont refusées. */
  const tenter = <T extends { ok: boolean }>(action: () => T): T => {
    const r = action();
    if (r.ok) finir(jeu);
    return r;
  };

  const sim: GameSim = {
    state: jeu.etat,
    data,
    on: (ev, fn) => ecouter(jeu, ev, fn),
    advance: (gameDt, realDt) => avancer(jeu, gameDt, realDt),

    tilePrice: (tile) => (estCase(tile) ? prixCase(jeu, tile) : Infinity),
    canBuyTile: (tile) => peutAcheterCase(jeu, tile),
    quoteTiles: (tiles, limitToGold) => devis(jeu, tiles, limitToGold),
    buyTiles: (tiles, limitToGold) => tenter(() => acheterCases(jeu, tiles, limitToGold)),

    isBuildingUnlocked: (type) => debloque(jeu, type),
    buildCost: (type) => coutConstruction(jeu, type),
    canBuild: (type, tile) => peutBatir(jeu, type, tile),
    build: (type, tile) => tenter(() => batir(jeu, type, tile)),
    upgradeCost: (id) => coutAmelioration(jeu, id),
    upgrade: (id) => tenter(() => ameliorer(jeu, id)),
    demolish: (id) => tenter(() => demolir(jeu, id)),
    setBuildingMode: (id, mode) => tenter(() => changerMode(jeu, id, mode)),
    previewLocalMult: (type, tile) => multLocalPrevu(jeu, type, tile),
    maxLevel: (type) => niveauMax(jeu, type),

    flows: () => lignes(jeu),
    goldRate: () => ({ ...jeu.or }),
    shortages: () => penuries(jeu),
    efficiency: (id) => (existe(jeu, id) ? (groupeDe(jeu, id)?.efficacite ?? 0) : 0),

    canBuyResearch: (id) => peutRechercher(jeu, id),
    researchCost: (id) => coutRecherche(jeu, id),
    buyResearch: (id) => tenter(() => rechercher(jeu, id)),
    hasResearch: (id) => jeu.recherches.has(id),
    researchCount: () => jeu.recherches.size,
    objectives: () => objectifs(jeu),
    nextRank: () => rangSuivant(jeu),
    kingdomSize: () => tailleRoyaume(jeu),
    hasUnlock: (what) => jeu.deblocages.has(what),
    effectSum: (kind, target) => sommeEffets(jeu, kind, target),

    ...methodesRemparts(jeu, tenter),
    ...methodesRoutes(jeu, tenter),
    ...methodesMer(jeu, tenter),
    ...methodesEntrepots(jeu, tenter),
    ...methodesLieux(jeu, tenter),
    ...methodesEres(jeu, tenter, agir),
    ...methodesArmee(jeu, tenter),
    ...methodesHeros(jeu, tenter),
    ...methodesMissions(jeu, tenter, agir),
    ...methodesRaids(jeu, tenter),

    enableCheats: () => agir(() => triche.activer(jeu)),
    cheatAddGold: (amount) => agir(() => triche.ajouterOr(jeu, amount)),
    cheatSet: (flag, on) => agir(() => triche.regler(jeu, flag, on)),
    cheatUnlockAll: () => agir(() => triche.toutDebloquer(jeu)),
    cheatRevealMap: () => agir(() => triche.revelerCarte(jeu)),

    serialize: (slot, name) => enregistrer(jeu, slot, name),
  };
  noyaux.set(sim, jeu);
  return sim;
};

/** Le noyau d'une partie. Réservé aux tests. */
export function noyau(sim: GameSim): Jeu {
  return noyaux.get(sim)!;
}

/** Recalcule tout et liste les écarts avec les totaux tenus au fil du jeu (liste vide = aucune dérive). */
export function recomputeAll(sim: GameSim): string[] {
  return recalculerTout(noyau(sim));
}

export const SIM: SimApi = { SAVE_VERSION, createGame, migrateSave, configOfSave };
