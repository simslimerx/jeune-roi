/**
 * Remparts : pose en ligne, enceintes, soldats postés.
 *
 * Interprétations retenues :
 *  - l'id d'une enceinte EST l'index de sa plus petite case ;
 *  - le rempart se ferme par ses côtés (4 voisins), comme le dessin : deux segments
 *    qui ne se touchent qu'en diagonale laissent passer ;
 *  - seuls les éléments de l'enceinte elle-même l'enferment (pas ceux d'une autre) ;
 *  - le château et chaque village ne donnent leur bonus d'Autorité qu'une fois :
 *    à l'enceinte du plus haut niveau (la plus petite case départage) ;
 *  - tracer sur un segment d'un niveau inférieur l'améliore jusqu'au niveau voulu ;
 *  - camp relié : dans l'enceinte, ou à 2 cases au plus d'un élément ; s'il y en a
 *    plusieurs, le premier bâti (le château d'abord) ;
 *  - des soldats postés dont le rempart disparaît, ou n'a plus assez de places, rentrent d'eux-mêmes ;
 *  - `missingFlows` = ce qui manque de débit libre pour l'entretien ajouté ; c'est un
 *    avertissement, la pose reste permise (la pénurie ralentit, elle ne bloque pas).
 */
import { MAP_SIZE, SiteKind, SiteState, TileFlag, UNIT_COUNT, UNIT_IDS, WALL_UNITS } from '../contracts';
import type { BuildingDef, Enceinte, Flow, GameSim, Result, Troops } from '../contracts';
import { garnison, garnisonsDe, rejoindre } from './armee';
import { debloque, defDe, lieuBloque, niveauMax, passerNiveau, poser } from './batiments';
import { possedee } from './cases';
import { aLibre, libre } from './debits';
import { sommeEffets } from './effets';
import { LIBRE, estCase, payer, peutPayer } from './etat';
import type { Jeu, Poste } from './etat';
import { annoncer } from './evenements';
import { aucune, compte, limiter, places, plus } from './troupes';

const typeMur = (jeu: Jeu, wall: 'mur' | 'porte'): BuildingDef | undefined => jeu.data.buildings.find((d) => d.wall === wall);

export function niveauRempartMax(jeu: Jeu): number {
  const d = typeMur(jeu, 'mur');
  return d && debloque(jeu, d.type) ? niveauMax(jeu, d.type) : 0;
}

interface Pose { tile: number; def: BuildingDef; id: number; de: number; prix: number }

function preparer(jeu: Jeu, cases: ArrayLike<number>, niveau: number): Pose[] {
  const mur = typeMur(jeu, 'mur');
  const porte = typeMur(jeu, 'porte');
  if (!mur || !porte || !Number.isInteger(niveau) || niveau < 1 || niveau > niveauRempartMax(jeu)) return [];
  const { etat, monde, mult } = jeu;
  const vues = new Set<number>();
  const l: Pose[] = [];
  for (let k = 0; k < cases.length; k++) {
    const tile = cases[k];
    if (!estCase(tile) || vues.has(tile) || !possedee(jeu, tile)) continue;
    vues.add(tile);
    const id = etat.buildingAt[tile];
    let def: BuildingDef;
    let de = 0;
    if (id >= 0) {
      def = defDe(jeu, id);
      de = etat.buildings.level[id];
      if (!def.wall || !def.levelDefs || de >= niveau) continue;
    } else {
      def = etat.tileFlags[tile] & TileFlag.Road ? porte : mur;
      if (!def.levelDefs || lieuBloque(jeu, tile)) continue;
      if (!def.terrains.includes(monde.terrain[tile]) && def === mur) continue;
    }
    let prix = 0;
    for (let n = de; n < niveau; n++) prix += Math.max(1, Math.round(def.levelDefs![n].cost * (n === 0 ? mult.coutBatiments : mult.coutAmeliorations)));
    l.push({ tile, def, id, de, prix });
  }
  return l;
}

export function devisRempart(jeu: Jeu, cases: ArrayLike<number>, niveau: number): ReturnType<GameSim['quoteWall']> {
  const l = preparer(jeu, cases, niveau);
  const ajout = new Map<number, number>();
  for (const p of l) {
    const conso = Math.max(0.1, jeu.mult.conso[p.def.type]);
    for (const f of p.def.levelDefs![niveau - 1].consumes) ajout.set(f.res, (ajout.get(f.res) ?? 0) + f.perMin * conso);
    if (p.de > 0) for (const f of p.def.levelDefs![p.de - 1].consumes) ajout.set(f.res, (ajout.get(f.res) ?? 0) - f.perMin * conso);
  }
  const missingFlows: Flow[] = [];
  for (const [res, perMin] of ajout) if (perMin > 1e-9 && !aLibre(jeu, { res, perMin })) missingFlows.push({ res, perMin: perMin - libre(jeu, res) });
  const totalCost = l.reduce((v, p) => v + p.prix, 0);
  return {
    tiles: Int32Array.from(l, (p) => p.tile),
    gates: l.filter((p) => p.id < 0 && p.def.wall === 'porte').length,
    totalCost, affordable: peutPayer(jeu, totalCost), missingFlows,
  };
}

export function construireRempart(jeu: Jeu, cases: ArrayLike<number>, niveau: number): Result<{ built: number; cost: number }> {
  if (niveau > niveauRempartMax(jeu)) return { ok: false, reason: 'verrouille' };
  const l = preparer(jeu, cases, niveau);
  if (l.length === 0) {
    const possible = Array.from(cases).some((i) => estCase(i) && possedee(jeu, i));
    return { ok: false, reason: possible ? 'occupe' : 'non-possede' };
  }
  const cost = l.reduce((v, p) => v + p.prix, 0);
  if (!peutPayer(jeu, cost)) return { ok: false, reason: 'or' };
  for (const p of l) {
    const paye = payer(jeu, p.prix);
    if (p.id < 0) jeu.investi[poser(jeu, p.def.type, p.tile, niveau)] = paye;
    else {
      jeu.investi[p.id] += paye;
      jeu.stats.ameliorations++;
      passerNiveau(jeu, p.id, niveau);
    }
  }
  return { ok: true, built: l.length, cost };
}

// ── Enceintes ──

const COTES = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** Cases enfermées : ce qu'une marche (diagonales permises) partie de l'extérieur n'atteint pas. */
export function interieur(tiles: ArrayLike<number> & Iterable<number>): number[] {
  let x0 = MAP_SIZE;
  let y0 = MAP_SIZE;
  let x1 = 0;
  let y1 = 0;
  for (const i of tiles) {
    x0 = Math.min(x0, i % MAP_SIZE);
    x1 = Math.max(x1, i % MAP_SIZE);
    y0 = Math.min(y0, (i / MAP_SIZE) | 0);
    y1 = Math.max(y1, (i / MAP_SIZE) | 0);
  }
  // Une boucle demande au moins 8 éléments et 3 cases de côté.
  if (tiles.length < 8 || x1 - x0 < 2 || y1 - y0 < 2) return [];
  // Une marge tout autour, même hors de la carte : le bord ne ferme rien.
  const l = x1 - x0 + 3;
  const h = y1 - y0 + 3;
  const grille = new Uint8Array(l * h); // 1 = mur, 2 = dehors
  for (const i of tiles) grille[(((i / MAP_SIZE) | 0) - y0 + 1) * l + (i % MAP_SIZE) - x0 + 1] = 1;
  const file = new Int32Array(l * h);
  let fin = 1;
  grille[0] = 2;
  for (let k = 0; k < fin; k++) {
    const x = file[k] % l;
    const y = (file[k] / l) | 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
      for (let xx = Math.max(0, x - 1); xx <= Math.min(l - 1, x + 1); xx++) {
        if (grille[yy * l + xx] !== 0) continue;
        grille[yy * l + xx] = 2;
        file[fin++] = yy * l + xx;
      }
    }
  }
  if (fin + tiles.length === l * h) return [];
  const dedans: number[] = [];
  for (let k = 0; k < grille.length; k++) if (grille[k] === 0) dedans.push((((k / l) | 0) + y0 - 1) * MAP_SIZE + (k % l) + x0 - 1);
  return dedans;
}

/** Composantes de remparts, de la plus petite case à la plus grande. */
export function composerEnceintes(jeu: Jeu): Enceinte[] {
  const { etat, monde, bal } = jeu;
  const b = etat.buildings;
  const murs: number[] = [];
  for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE && defDe(jeu, id).wall) murs.push(b.tile[id]);
  murs.sort((x, y) => x - y);
  const estMur = new Set(murs);
  const vues = new Set<number>();
  const l: Enceinte[] = [];
  const castle = monde.startY * MAP_SIZE + monde.startX;
  for (const depart of murs) {
    if (vues.has(depart)) continue;
    const tiles = [depart];
    vues.add(depart);
    for (let k = 0; k < tiles.length; k++) {
      const x = tiles[k] % MAP_SIZE;
      for (const [dx, dy] of COTES) {
        const j = tiles[k] + dy * MAP_SIZE + dx;
        if (x + dx < 0 || x + dx >= MAP_SIZE || vues.has(j) || !estMur.has(j)) continue;
        vues.add(j);
        tiles.push(j);
      }
    }
    tiles.sort((x, y) => x - y);
    const e: Enceinte = {
      id: depart, tiles: Int32Array.from(tiles), segments: 0, gates: 0, towers: 0, level: 9, slots: 0,
      linkedCamp: -1, posted: new Array<number>(UNIT_COUNT).fill(0), postedFrom: -1, defenders: new Array<number>(UNIT_COUNT).fill(0),
      closed: false, enclosesCastle: false, enclosedVillages: [], enclosedTiles: 0, authorityBonus: 0,
    };
    for (const i of tiles) {
      const id = etat.buildingAt[i];
      const d = defDe(jeu, id);
      if (d.wall === 'mur') e.segments++;
      else if (d.wall === 'porte') e.gates++;
      else e.towers++;
      e.level = Math.min(e.level, b.level[id]);
      e.slots += d.garrisonSlots * bal.wallSlotsLevelMult[b.level[id] - 1];
    }
    const dedans = interieur(tiles);
    e.closed = dedans.length > 0;
    e.enclosedTiles = dedans.length;
    for (const i of dedans) {
      if (i === castle) e.enclosesCastle = true;
      const s = monde.siteAt[i];
      if (s >= 0 && monde.sites[s].kind === SiteKind.Village && etat.siteState[s] >= SiteState.Acquis) e.enclosedVillages.push(s);
    }
    e.enclosedVillages.sort((x, y) => x - y);
    const la = new Set(dedans);
    e.linkedCamp = jeu.armee.camps.map((c) => c.id).find((id) => la.has(b.tile[id]) || tiles.some((i) => distance2(i, b.tile[id]) <= 4)) ?? -1;
    l.push(e);
  }
  // Bonus : le meilleur rempart de chaque lieu, une seule fois.
  const pris = new Set<number>();
  for (const e of [...l].sort((x, y) => y.level - x.level || x.id - y.id)) {
    if (e.enclosesCastle && !pris.has(-1)) {
      pris.add(-1);
      e.authorityBonus += bal.wallAuthority.chateau[e.level - 1];
    }
    for (const s of e.enclosedVillages) {
      if (pris.has(s)) continue;
      pris.add(s);
      e.authorityBonus += bal.wallAuthority.village[e.level - 1];
    }
  }
  return l;
}

export function majEnceintes(jeu: Jeu): void {
  jeu.sale.enceintes = false;
  const avant = jeu.enceintes.length;
  jeu.enceintes = composerEnceintes(jeu);
  jeu.enceinteDe.clear();
  for (const e of jeu.enceintes) for (const i of e.tiles) jeu.enceinteDe.set(i, e.id);
  rapatrier(jeu);
  jeu.sale.or = true;
  if (avant > 0 || jeu.enceintes.length > 0) annoncer(jeu, 'enceintesChanged', {});
}

// ── Soldats sur le mur ──

function distance2(a: number, b: number): number {
  return ((a % MAP_SIZE) - (b % MAP_SIZE)) ** 2 + (((a / MAP_SIZE) | 0) - ((b / MAP_SIZE) | 0)) ** 2;
}

const placesTotales = (jeu: Jeu, e: Enceinte): number => Math.floor(e.slots * (1 + sommeEffets(jeu, 'wallSlots')) + 1e-9);
const postesDe = (jeu: Jeu, id: number): Poste[] => jeu.armee.postes.filter((p) => jeu.enceinteDe.get(p.tile) === id);
const postesTroupes = (l: Poste[]): Troops => l.reduce((t, p) => plus(t, p.troops), aucune());

/** Places encore libres pour des soldats postés. */
export function placesEnceinte(jeu: Jeu, e: Enceinte): number {
  return placesTotales(jeu, e) - places(jeu, postesTroupes(postesDe(jeu, e.id)));
}

/** Défenseurs effectifs : soldats postés, puis ceux du camp relié, dans la limite des places (archers d'abord). */
export function defenseursEnceinte(jeu: Jeu, e: Enceinte): Troops {
  const postes = postesTroupes(postesDe(jeu, e.id));
  if (e.linkedCamp < 0) return postes;
  const camp = garnisonsDe(jeu, e.linkedCamp).reduce((t, g) => (g.missionId < 0 ? plus(t, g.troops) : t), aucune());
  const surMur = camp.map((n, u) => (WALL_UNITS.includes(UNIT_IDS[u]) ? n : 0));
  return plus(postes, limiter(jeu, surMur, placesTotales(jeu, e) - places(jeu, postes), [2, 0, 1, 3, 4, 5]));
}

/** L'enceinte du plus haut niveau qui protège une case : fermée autour d'elle, ou garnie et toute proche. */
export function protegeEnceinte(jeu: Jeu, tile: number): Enceinte | null {
  let mieux: Enceinte | null = null;
  const R2 = jeu.bal.wallProtectRadius ** 2;
  for (const e of jeu.enceintes) {
    if (mieux && mieux.level >= e.level) continue;
    const proche = compte(defenseursEnceinte(jeu, e)) > 0 && e.tiles.some((i) => distance2(i, tile) <= R2);
    if (proche || (e.closed && interieur(e.tiles).includes(tile))) mieux = e;
  }
  return mieux;
}

function rappeler(jeu: Jeu, l: Poste[]): void {
  jeu.armee.postes = jeu.armee.postes.filter((p) => !l.includes(p));
  for (const p of l) {
    const g = garnison(jeu, p.garnisonId);
    if (g) rejoindre(jeu, g, p.troops);
  }
}

/** Après un changement des murs : rentrent les soldats sans rempart, ou en trop. */
function rapatrier(jeu: Jeu): void {
  rappeler(jeu, jeu.armee.postes.filter((p) => !jeu.enceinteDe.has(p.tile)));
  for (const e of jeu.enceintes) {
    for (let l = postesDe(jeu, e.id); l.length > 0 && placesEnceinte(jeu, e) < 0; l = postesDe(jeu, e.id)) rappeler(jeu, [l[l.length - 1]]);
  }
}

function rappelerEnceinte(jeu: Jeu, id: number): Result {
  const l = postesDe(jeu, id);
  if (l.length === 0) return { ok: false, reason: jeu.enceintes.some((e) => e.id === id) ? 'troupes' : 'invalide' };
  rappeler(jeu, l);
  annoncer(jeu, 'enceintesChanged', {});
  return { ok: true };
}

export function methodesRemparts(jeu: Jeu, finirSiOk: <T extends { ok: boolean }>(a: () => T) => T): Pick<
  GameSim, 'quoteWall' | 'buildWall' | 'maxWallLevel' | 'enceintes' | 'enceinteAt' | 'recallEnceinte'
> {
  return {
    quoteWall: (tiles, level) => devisRempart(jeu, tiles, level),
    buildWall: (tiles, level) => finirSiOk(() => construireRempart(jeu, tiles, level)),
    maxWallLevel: () => niveauRempartMax(jeu),
    enceintes: () => jeu.enceintes.map((e) => {
      const l = postesDe(jeu, e.id);
      return {
        ...e, slots: placesTotales(jeu, e), posted: postesTroupes(l), postedFrom: l.length > 0 ? (garnison(jeu, l[0].garnisonId)?.campId ?? -1) : -1,
        defenders: defenseursEnceinte(jeu, e),
      };
    }),
    enceinteAt: (tile) => jeu.enceinteDe.get(tile) ?? -1,
    recallEnceinte: (id) => finirSiOk(() => rappelerEnceinte(jeu, id)),
  };
}
