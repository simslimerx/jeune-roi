/**
 * Cases : prix, devis, achat, brouillard, lieux acquis avec leur case.
 *
 * Interprétations retenues :
 *  - les prix sont arrondis à l'or entier (au moins 1) ;
 *  - les paliers de région se cumulent (à 100 cases, ceux de 45 ET de 85) ;
 *  - une case encore sous le brouillard peut être achetée dans un lot si celui-ci
 *    la rejoint de proche en proche (aucun motif de refus du contrat ne la vise) ;
 *  - `missingFlows` donne ce qui MANQUE (exigé − libre), pas le total exigé ;
 *  - un doublon dans la liste est ignoré sans être compté comme un refus.
 */
import { Deposit, MAP_SIZE, SiteKind, SiteState, TILE_COUNT, Terrain, TileFlag } from '../contracts';
import type { FailReason, Flow, PurchaseQuote, Result, Site } from '../contracts';
import { rabais } from './autorite';
import { aLibre, libre } from './debits';
import { estCase, gagner, payer, peutPayer } from './etat';
import type { Jeu } from './etat';
import { annoncer, salirCases } from './evenements';
import { ravagee } from './raids';
import { rallier } from './villages';

export function possedee(jeu: Jeu, i: number): boolean {
  return (jeu.etat.tileFlags[i] & TileFlag.Owned) !== 0;
}

export function prixCase(jeu: Jeu, i: number): number {
  const { bal, monde } = jeu;
  const base = bal.tileBasePrice[monde.terrain[i]];
  if (!Number.isFinite(base)) return Infinity;
  const dx = (i % MAP_SIZE) - monde.startX;
  const dy = ((i / MAP_SIZE) | 0) - monde.startY;
  let p = base * (1 + (Math.sqrt(dx * dx + dy * dy) / bal.tileDistScale) ** bal.tileDistPow);
  p *= (1 - rabais(jeu, i)) * jeu.mult.coutCases;
  if (monde.deposit[i] !== Deposit.Aucun) p *= bal.depositTileMult;
  const s = monde.siteAt[i];
  if (s >= 0 && monde.sites[s].kind === SiteKind.Village) p *= bal.villageTileMult;
  return Math.max(1, Math.round(p));
}

/** Vrai si un lieu non soumis garde la case. */
export function gardee(jeu: Jeu, i: number): boolean {
  const g = jeu.monde.guardOf[i];
  return g >= 0 && jeu.etat.siteState[g] < SiteState.Acquis;
}

/** Vrai si la case touche le territoire ou porte une tête de pont. */
function touche(jeu: Jeu, i: number): boolean {
  const f = jeu.etat.tileFlags;
  const x = i % MAP_SIZE;
  return (
    (x > 0 && (f[i - 1] & TileFlag.Owned) !== 0) ||
    (x < MAP_SIZE - 1 && (f[i + 1] & TileFlag.Owned) !== 0) ||
    (i >= MAP_SIZE && (f[i - MAP_SIZE] & TileFlag.Owned) !== 0) ||
    (i < TILE_COUNT - MAP_SIZE && (f[i + MAP_SIZE] & TileFlag.Owned) !== 0) ||
    jeu.tetesDePont.has(i)
  );
}

function distance2(jeu: Jeu, i: number): number {
  return ((i % MAP_SIZE) - jeu.monde.startX) ** 2 + (((i / MAP_SIZE) | 0) - jeu.monde.startY) ** 2;
}

/** Carré de la distance à partir de laquelle un palier de région n'est pas rempli. */
function limiteDebit2(jeu: Jeu): number {
  let d = Infinity;
  for (const g of jeu.bal.regionGates) if (g.minDist < d && !g.needs.every((f) => aLibre(jeu, f))) d = g.minDist;
  return d * d;
}

/** Débits qui manquent pour acheter à cette distance. */
function debitsManquants(jeu: Jeu, dist2: number): Flow[] {
  const besoins = new Map<number, number>();
  for (const g of jeu.bal.regionGates) {
    if (g.minDist * g.minDist >= dist2) continue;
    for (const f of g.needs) if (!aLibre(jeu, f)) besoins.set(f.res, Math.max(besoins.get(f.res) ?? 0, f.perMin - libre(jeu, f.res)));
  }
  return [...besoins].map(([res, perMin]) => ({ res, perMin }));
}

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

export function peutAcheterCase(jeu: Jeu, i: number): Result {
  if (!estCase(i)) return non('invalide');
  if (possedee(jeu, i)) return non('deja-possede');
  if (jeu.monde.terrain[i] === Terrain.Mer) return non('mer');
  if (gardee(jeu, i)) return non('garde');
  if (!touche(jeu, i)) return non('non-adjacent');
  if (distance2(jeu, i) > limiteDebit2(jeu)) return non('debit');
  if (jeu.etat.ownedCount >= jeu.etat.tileCap) return non('population');
  if (!peutPayer(jeu, prixCase(jeu, i))) return non('or');
  return { ok: true };
}

/** Tas binaire de cases, la moins chère au sommet ; à prix égal, le plus petit index. */
class TasDeCases {
  private readonly t: number[] = [];
  constructor(private readonly prix: Float64Array) {}
  get taille(): number {
    return this.t.length;
  }
  private avant(a: number, b: number): boolean {
    return this.prix[a] < this.prix[b] || (this.prix[a] === this.prix[b] && a < b);
  }
  ajouter(v: number): void {
    const t = this.t;
    let i = t.length;
    t.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.avant(v, t[p])) break;
      t[i] = t[p];
      i = p;
    }
    t[i] = v;
  }
  retirer(): number {
    const t = this.t;
    const haut = t[0];
    const v = t.pop()!;
    const n = t.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let e = 2 * i + 1;
        if (e >= n) break;
        if (e + 1 < n && this.avant(t[e + 1], t[e])) e++;
        if (!this.avant(t[e], v)) break;
        t[i] = t[e];
        i = e;
      }
      t[i] = v;
    }
    return haut;
  }
}

export function devis(jeu: Jeu, cases: ArrayLike<number>, limiterOr = false): PurchaseQuote {
  const { etat, monde, marque, prixTampon } = jeu;
  const refus: Partial<Record<FailReason, number>> = {};
  const refuser = (r: FailReason, n = 1): void => {
    if (n > 0) refus[r] = (refus[r] ?? 0) + n;
  };
  const capLeft = Math.max(0, etat.tileCap - etat.ownedCount);
  const limite2 = limiteDebit2(jeu);
  let loin2 = 0;

  // 1. Tri : `marque` vaut CANDIDATE pour une case à atteindre, VUE une fois traitée.
  const VUE = (jeu.generation += 2);
  const CANDIDATE = VUE + 1;
  jeu.generation++;
  const file = new Int32Array(cases.length);
  let fin = 0;
  let candidates = 0;
  for (let k = 0; k < cases.length; k++) {
    const i = cases[k];
    if (!estCase(i)) {
      refuser('invalide');
      continue;
    }
    if (marque[i] >= VUE) continue; // doublon
    marque[i] = VUE;
    if (etat.tileFlags[i] & TileFlag.Owned) refuser('deja-possede');
    else if (monde.terrain[i] === Terrain.Mer) refuser('mer');
    else if (gardee(jeu, i)) refuser('garde');
    else {
      const d2 = distance2(jeu, i);
      if (d2 > limite2) {
        refuser('debit');
        if (d2 > loin2) loin2 = d2;
      } else {
        candidates++;
        if (touche(jeu, i)) file[fin++] = i;
        else marque[i] = CANDIDATE;
      }
    }
  }

  // 2. Parcours depuis la frontière : chaque case touche le territoire ou une précédente.
  const departs = fin;
  for (let t = 0; t < fin; t++) {
    const i = file[t];
    const x = i % MAP_SIZE;
    if (x > 0 && marque[i - 1] === CANDIDATE) marque[(file[fin++] = i - 1)] = VUE;
    if (x < MAP_SIZE - 1 && marque[i + 1] === CANDIDATE) marque[(file[fin++] = i + 1)] = VUE;
    if (i >= MAP_SIZE && marque[i - MAP_SIZE] === CANDIDATE) marque[(file[fin++] = i - MAP_SIZE)] = VUE;
    if (i < TILE_COUNT - MAP_SIZE && marque[i + MAP_SIZE] === CANDIDATE) marque[(file[fin++] = i + MAP_SIZE)] = VUE;
  }
  refuser('non-adjacent', candidates - fin);

  let retenues: Int32Array;
  let total = 0;
  if (!limiterOr || etat.cheat.infiniteGold) {
    const n = Math.min(fin, capLeft);
    retenues = file.slice(0, n);
    for (let t = 0; t < n; t++) total += prixCase(jeu, retenues[t]);
    refuser('population', fin - n);
  } else {
    // 3. Budget limité : on prend toujours la case la moins chère parmi celles
    // que l'on touche, jusqu'à ce que même elle dépasse l'or restant.
    const CHOISIR = ++jeu.generation;
    for (let t = 0; t < fin; t++) {
      marque[file[t]] = CHOISIR;
      prixTampon[file[t]] = prixCase(jeu, file[t]);
    }
    const tas = new TasDeCases(prixTampon);
    const viser = (i: number): void => {
      if (marque[i] !== CHOISIR) return;
      marque[i] = VUE;
      tas.ajouter(i);
    };
    for (let t = 0; t < departs; t++) viser(file[t]);
    const choix = new Int32Array(fin);
    let n = 0;
    while (tas.taille > 0 && n < capLeft) {
      const i = tas.retirer();
      if (total + prixTampon[i] > etat.gold) break;
      total += prixTampon[i];
      choix[n++] = i;
      const x = i % MAP_SIZE;
      if (x > 0) viser(i - 1);
      if (x < MAP_SIZE - 1) viser(i + 1);
      if (i >= MAP_SIZE) viser(i - MAP_SIZE);
      if (i < TILE_COUNT - MAP_SIZE) viser(i + MAP_SIZE);
    }
    retenues = choix.slice(0, n);
    refuser(n >= capLeft ? 'population' : 'or', fin - n);
  }

  return {
    tiles: retenues,
    totalCost: total,
    rejected: refus,
    missingFlows: loin2 > 0 ? debitsManquants(jeu, loin2) : [],
    affordable: peutPayer(jeu, total),
    capLeft,
  };
}

export function acheterCases(jeu: Jeu, cases: ArrayLike<number>, limiterOr = false): Result<{ bought: number; cost: number }> {
  const d = devis(jeu, cases, limiterOr);
  if (d.tiles.length === 0) {
    // Motif le plus fréquent ; une case déjà possédée n'explique rien si autre chose bloque.
    let raison: FailReason = 'invalide';
    let max = 0;
    for (const [r, n] of Object.entries(d.rejected) as [FailReason, number][]) {
      const poids = r === 'deja-possede' ? 0.5 : n;
      if (poids > max) {
        max = poids;
        raison = r;
      }
    }
    return non(raison);
  }
  if (!d.affordable) return non('or');
  payer(jeu, d.totalCost);
  prendreCases(jeu, d.tiles);
  return { ok: true, bought: d.tiles.length, cost: d.totalCost };
}

/** Donne ces cases au joueur : possession, impôt, lieux, brouillard. */
export function prendreCases(jeu: Jeu, cases: ArrayLike<number>): void {
  const { etat, monde } = jeu;
  const f = etat.tileFlags;
  for (let k = 0; k < cases.length; k++) {
    const i = cases[k];
    f[i] |= TileFlag.Owned;
    if (jeu.armee.raids.malus.length > 0 && ravagee(jeu, i)) f[i] |= TileFlag.Raided;
    etat.ownedCount++;
    jeu.casesParTerrain[monde.terrain[i]]++;
    jeu.casesParMasse[monde.landmass[i]]++;
    jeu.tetesDePont.delete(i);
    const x = i % MAP_SIZE;
    const y = (i / MAP_SIZE) | 0;
    salirCases(jeu, x, y, x, y);
  }
  jeu.sale.or = jeu.sale.impots = true;
  for (let k = 0; k < cases.length; k++) devoilerAutour(jeu, cases[k]);
  for (let k = 0; k < cases.length; k++) {
    const s = monde.siteAt[cases[k]];
    if (s >= 0) acquerirAvecCase(jeu, monde.sites[s]);
  }
  if (!etat.worldVictory && etat.ownedCount >= etat.conquerableCount) {
    etat.worldVictory = true;
    annoncer(jeu, 'worldVictory', {});
  }
}

// ── Brouillard ──

/** Demi-largeur du disque de rayon r à chaque écart vertical. */
const demiLargeurs = new Map<number, Int32Array>();
function disque(r: number): Int32Array {
  let d = demiLargeurs.get(r);
  if (!d) {
    d = new Int32Array(r + 1);
    for (let dy = 0; dy <= r; dy++) d[dy] = Math.floor(Math.sqrt(r * r - dy * dy));
    demiLargeurs.set(r, d);
  }
  return d;
}

/**
 * Lève le brouillard autour d'une case possédée. Une case entourée de cases
 * possédées n'a rien à lever : tout ce qu'elle voit est vu par une case du bord
 * plus proche. Un achat de 10 000 cases ne coûte donc que son périmètre.
 */
function devoilerAutour(jeu: Jeu, i: number): void {
  const f = jeu.etat.tileFlags;
  const cx = i % MAP_SIZE;
  const cy = (i / MAP_SIZE) | 0;
  const O = TileFlag.Owned;
  const interieur =
    (cx === 0 || (f[i - 1] & O) !== 0) && (cx === MAP_SIZE - 1 || (f[i + 1] & O) !== 0) &&
    (cy === 0 || (f[i - MAP_SIZE] & O) !== 0) && (cy === MAP_SIZE - 1 || (f[i + MAP_SIZE] & O) !== 0);
  if (interieur) {
    devoiler(jeu, cx, cx, cy);
    return;
  }
  devoilerDisque(jeu, i, jeu.mult.brouillard);
}

export function devoilerDisque(jeu: Jeu, i: number, r: number): void {
  const cx = i % MAP_SIZE;
  const cy = (i / MAP_SIZE) | 0;
  const d = disque(r);
  for (let y = Math.max(0, cy - r); y <= Math.min(MAP_SIZE - 1, cy + r); y++) {
    const l = d[Math.abs(y - cy)];
    devoiler(jeu, Math.max(0, cx - l), Math.min(MAP_SIZE - 1, cx + l), y);
  }
}

/** Dévoile les cases x0..x1 de la ligne y, et les lieux qui s'y trouvent. */
function devoiler(jeu: Jeu, x0: number, x1: number, y: number): void {
  const f = jeu.etat.tileFlags;
  const { siteAt } = jeu.monde;
  let a = -1;
  let b = -1;
  for (let x = x0, i = y * MAP_SIZE + x0; x <= x1; x++, i++) {
    if (f[i] & TileFlag.Revealed) continue;
    f[i] |= TileFlag.Revealed;
    if (a < 0) a = x;
    b = x;
    if (siteAt[i] >= 0) voirLieu(jeu, jeu.monde.sites[siteAt[i]], true);
  }
  if (a >= 0) salirCases(jeu, a, y, b, y);
}

function voirLieu(jeu: Jeu, s: Site, recit: boolean): void {
  if (jeu.etat.siteState[s.id] !== SiteState.Cache) return;
  jeu.etat.siteState[s.id] = SiteState.Vu;
  annoncer(jeu, 'siteChanged', { siteId: s.id, state: SiteState.Vu });
  if (recit && s.kind === SiteKind.Cratere) annoncer(jeu, 'craterFound', { siteId: s.id, legendId: s.legendId });
}

/** Rayon de brouillard agrandi par un effet : on repart de toutes les cases possédées. */
export function redevoiler(jeu: Jeu): void {
  const f = jeu.etat.tileFlags;
  for (let i = 0; i < TILE_COUNT; i++) if (f[i] & TileFlag.Owned) devoilerAutour(jeu, i);
}

/** Triche : toute la carte. Les récits de cratère ne s'enchaînent pas (`craterFound` n'est pas émis). */
export function toutDevoiler(jeu: Jeu): void {
  const f = jeu.etat.tileFlags;
  for (let i = 0; i < TILE_COUNT; i++) f[i] |= TileFlag.Revealed;
  for (const s of jeu.monde.sites) voirLieu(jeu, s, false);
  salirCases(jeu, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1);
}

// ── Lieux acquis en achetant leur case ──

function acquerirAvecCase(jeu: Jeu, s: Site): void {
  const { etat } = jeu;
  // Les lieux gardés se soumettent (phase 4) avant que leur case nous revienne.
  if (etat.siteState[s.id] >= SiteState.Acquis || s.guardRadius > 0) return;
  etat.siteState[s.id] = SiteState.Acquis;
  jeu.lieuxAcquis[s.kind]++;
  if (s.kind === SiteKind.Village) rallier(jeu, s.id);
  annoncer(jeu, 'siteChanged', { siteId: s.id, state: SiteState.Acquis });
  if (s.kind === SiteKind.Tresor) {
    const gold = jeu.bal.treasureGold * s.tier;
    gagner(jeu, gold);
    annoncer(jeu, 'treasureFound', { siteId: s.id, gold });
  } else if (s.kind === SiteKind.Legende) {
    jeu.sale.effets = true;
    annoncer(jeu, 'legendFound', { siteId: s.id, legendId: s.legendId });
  }
}
