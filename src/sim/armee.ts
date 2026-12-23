/**
 * Armée : camps, garnisons, formation, entretien, niveau d'armes, blessés.
 *
 * Interprétations retenues :
 *  - une garnison en mission garde ses soldats dans `troops` ; ceux qui sont formés
 *    ou guéris entre-temps l'attendent au camp et s'y joignent à son retour ;
 *  - soldats en formation, blessés et postés sur un rempart gardent leur place ;
 *  - une caserne ou une infirmerie à court de débits travaille au ralenti, jamais
 *    sous `armyMinEfficiency` ;
 *  - un bâtiment de formation mène de front autant de lots que son niveau ; les autres attendent ;
 *  - lits : ceux du château (`castleBeds`) et des infirmeries. Au-delà, une part des
 *    blessés succombe (`noBedDeathShare`) ;
 *  - le prix d'un lot est celui du niveau d'armes choisi au moment de l'ordre ;
 *  - monter de niveau d'armes rééquipe tout le monde : on paie la différence de prix de
 *    formation (effet 'trainCost' compris) des vivants ET des soldats en formation, sinon il
 *    suffirait de lancer les lots au prix du bois. Descendre est gratuit et ne rembourse rien. Si le bâtiment exigé disparaît,
 *    l'armée redescend au meilleur niveau encore permis ;
 *  - un camp qui a des soldats ou un lot en route : 'occupe' ; une mission : 'occupe-mission'.
 */
import { RES_COUNT, Res, UNIT_IDS } from '../contracts';
import type { CampInfo, FailReason, Flow, GameSim, Garrison, Result, TrainOrder, Troops, UnitId, WeaponTier, WeaponTierDef } from '../contracts';
import { defDe, existe } from './batiments';
import { groupeDe } from './debits';
import { sommeEffets } from './effets';
import { LIBRE, payer, peutPayer } from './etat';
import type { Formation, Garnison, Jeu } from './etat';
import { annoncer } from './evenements';
import type { SourceEvenements } from './temps';
import { aucune, compte, contient, moins, places, plus, valides } from './troupes';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });
const EPS = 1e-9;

// ── Camps et garnisons ──

export function estCamp(jeu: Jeu, id: number): boolean {
  return existe(jeu, id) && defDe(jeu, id).military === 'camp';
}
export const estChateau = (jeu: Jeu, id: number): boolean => existe(jeu, id) && defDe(jeu, id).id === 'chateau';

export function tableCamp(jeu: Jeu, id: number): Jeu['bal']['campLevels'][number] {
  const t = estChateau(jeu, id) ? jeu.bal.castleLevels : jeu.bal.campLevels;
  return t[Math.min(jeu.etat.buildings.level[id], t.length) - 1];
}

/** Donne à un camp les garnisons de son niveau (pose, amélioration). */
export function garnir(jeu: Jeu, campId: number): void {
  const a = jeu.armee;
  const voulu = tableCamp(jeu, campId).garrisons;
  if (!a.camps.some((c) => c.id === campId)) a.camps.push({ id: campId, numero: a.camps.length === 0 ? 0 : a.prochainCamp++ });
  for (let n = a.garnisons.filter((g) => g.campId === campId).length; n < voulu; n++) {
    const id = a.prochaineGarnison++;
    a.garnisons.push({ id, campId, nom: id === 1 ? '1re garnison' : `${id}e garnison`, troops: aucune(), renforts: aucune(), blesses: aucune(), missionId: -1 });
    if (a.heros.garnisonId < 0) a.heros.garnisonId = id;
  }
  jeu.sale.armee = true;
}

export function garnison(jeu: Jeu, id: number): Garnison | undefined {
  return jeu.armee.garnisons.find((g) => g.id === id);
}
export const garnisonsDe = (jeu: Jeu, campId: number): Garnison[] => jeu.armee.garnisons.filter((g) => g.campId === campId);

export function postes(jeu: Jeu, garnisonId: number): Troops {
  return jeu.armee.postes.filter((p) => p.garnisonId === garnisonId).reduce((t, p) => plus(t, p.troops), aucune());
}
/** Tous les vivants d'une garnison : valides, renforts, blessés, postés. */
export function vivants(jeu: Jeu, g: Garnison): Troops {
  return plus(plus(plus(g.troops, g.renforts), g.blesses), postes(jeu, g.id));
}
function enFormation(jeu: Jeu, garnisonId?: number): Troops {
  const t = aucune();
  for (const f of jeu.armee.formations) if (garnisonId === undefined || f.garnisonId === garnisonId) t[f.unite] += f.nombre - f.faits;
  return t;
}
export function capacite(jeu: Jeu, campId: number): number {
  return Math.floor(tableCamp(jeu, campId).capacity * (1 + sommeEffets(jeu, 'campCapacity')) + EPS);
}
export function placesPrises(jeu: Jeu, g: Garnison): number {
  return places(jeu, plus(vivants(jeu, g), enFormation(jeu, g.id)));
}
export const placesLibres = (jeu: Jeu, g: Garnison): number => Math.max(0, capacite(jeu, g.campId) - placesPrises(jeu, g));

export function totalVivants(jeu: Jeu): Troops {
  return jeu.armee.garnisons.reduce((t, g) => plus(t, vivants(jeu, g)), aucune());
}
/** Soldats comptés dans le plafond : les vivants et ceux que l'on forme. */
export function soldatsComptes(jeu: Jeu): number {
  return compte(totalVivants(jeu)) + compte(enFormation(jeu));
}
export function soldatsMax(jeu: Jeu): number {
  const p = jeu.bal.population;
  return Math.floor(p.soldiersBase + p.soldiersPerPop * jeu.etat.population);
}

/** Ajoute des soldats valides (sortis de la caserne, guéris, rappelés). */
export function rejoindre(jeu: Jeu, g: Garnison, t: Troops): void {
  if (g.missionId >= 0) g.renforts = plus(g.renforts, t);
  else g.troops = plus(g.troops, t);
  jeu.sale.armee = true;
}

/** Peut-on démolir ce camp ? */
export function campLibre(jeu: Jeu, campId: number): Result {
  const l = garnisonsDe(jeu, campId);
  if (l.some((g) => g.missionId >= 0) || jeu.armee.missions.some((m) => m.cible.kind === 'camp' && m.cible.campId === campId)) return non('occupe-mission');
  if (l.some((g) => placesPrises(jeu, g) > 0)) return non('occupe');
  return { ok: true };
}

/** Avant la démolition d'un bâtiment militaire : garnisons vides retirées, lots remboursés. */
export function oublierBatiment(jeu: Jeu, id: number): void {
  const a = jeu.armee;
  if (estCamp(jeu, id)) {
    a.garnisons = a.garnisons.filter((g) => g.campId !== id);
    a.camps = a.camps.filter((c) => c.id !== id);
    if (!garnison(jeu, a.heros.garnisonId)) a.heros.garnisonId = a.garnisons[0]?.id ?? -1;
    jeu.sale.enceintes = true;
  }
  for (const f of a.formations.filter((x) => x.batimentId === id)) annulerFormation(jeu, f.id);
  jeu.sale.armee = true;
}

function nomCamp(jeu: Jeu, id: number): string {
  const n = jeu.armee.camps.find((c) => c.id === id)?.numero ?? 0;
  return n === 0 ? 'Château' : `Camp ${n}`;
}

export function infoCamp(jeu: Jeu, id: number): CampInfo {
  return {
    id, tile: jeu.etat.buildings.tile[id], isCastle: estChateau(jeu, id), level: jeu.etat.buildings.level[id], name: nomCamp(jeu, id),
    garrisons: garnisonsDe(jeu, id).map((g) => g.id),
    protectRadius: tableCamp(jeu, id).protectRadius,
    enceintes: jeu.enceintes.filter((e) => e.linkedCamp === id).map((e) => e.id),
  };
}

function versGarrison(jeu: Jeu, g: Garnison): Garrison {
  return {
    id: g.id, campId: g.campId, name: g.nom, troops: [...g.troops], wounded: [...g.blesses],
    capacity: capacite(jeu, g.campId), used: placesPrises(jeu, g), missionId: g.missionId, hero: jeu.armee.heros.garnisonId === g.id,
  };
}

function deplacer(jeu: Jeu, de: number, vers: number, t: Troops): Result {
  const a = garnison(jeu, de);
  const b = garnison(jeu, vers);
  if (!a || !b || a === b || a.campId !== b.campId || !valides(t) || compte(t) === 0) return non('invalide');
  if (a.missionId >= 0 || b.missionId >= 0) return non('occupe-mission');
  if (!contient(a.troops, t)) return non('troupes');
  if (places(jeu, t) > placesLibres(jeu, b)) return non('capacite');
  a.troops = moins(a.troops, t);
  b.troops = plus(b.troops, t);
  jeu.sale.armee = true;
  return { ok: true };
}

function licencier(jeu: Jeu, id: number, t: Troops): Result {
  const g = garnison(jeu, id);
  if (!g || !valides(t) || compte(t) === 0) return non('invalide');
  if (g.missionId >= 0) return non('occupe-mission');
  if (!contient(g.troops, t)) return non('troupes');
  g.troops = moins(g.troops, t);
  jeu.sale.armee = true;
  return { ok: true };
}

// ── Niveau d'armes et entretien ──

export const defArmes = (jeu: Jeu, tier: number): WeaponTierDef => jeu.bal.weaponTiers[tier - 1];

function armesPermises(jeu: Jeu, d: WeaponTierDef): Result {
  if (d.unlock && !jeu.deblocages.has(d.unlock)) return non('verrouille');
  if (!d.building) return { ok: true };
  const b = jeu.data.buildings.find((x) => x.id === d.building)!;
  return jeu.groupesTries.some((g) => g.type === b.type && g.efficacite > 0) ? { ok: true } : non('verrouille');
}

/** Or à payer pour passer l'armée à ce niveau (0 pour descendre ou rester). */
export function prixArmes(jeu: Jeu, tier: number): number {
  const d = defArmes(jeu, tier);
  if (!d) return Infinity;
  const ecart = d.trainCostMult - defArmes(jeu, jeu.armee.armes).trainCostMult;
  if (tier <= jeu.armee.armes || ecart <= 0) return 0;
  const or = plus(totalVivants(jeu), enFormation(jeu)).reduce((a, n, u) => a + n * jeu.data.units[UNIT_IDS[u]].trainGold, 0);
  return Math.ceil(or * ecart * Math.max(0.1, 1 + sommeEffets(jeu, 'trainCost')) - EPS);
}

function choisirArmes(jeu: Jeu, tier: WeaponTier): Result {
  const d = defArmes(jeu, tier);
  if (!d) return non('invalide');
  const r = armesPermises(jeu, d);
  if (!r.ok) return r;
  if (jeu.armee.armes === tier) return r;
  const prix = prixArmes(jeu, tier);
  if (!peutPayer(jeu, prix)) return non('or');
  if (prix > 0 && payer(jeu, prix) > 0) {
    // Le supplément d'un lot en cours se rembourse avec lui.
    const parOr = (d.trainCostMult - defArmes(jeu, jeu.armee.armes).trainCostMult) * Math.max(0.1, 1 + sommeEffets(jeu, 'trainCost'));
    for (const f of jeu.armee.formations) f.paye += f.nombre * jeu.data.units[UNIT_IDS[f.unite]].trainGold * parOr;
  }
  jeu.armee.armes = tier;
  jeu.sale.armee = true;
  annoncer(jeu, 'weaponTierChanged', { tier });
  return r;
}

/** Bâtiment exigé par le niveau d'armes disparu : on redescend. */
export function verifierArmes(jeu: Jeu): void {
  const d = defArmes(jeu, jeu.armee.armes);
  if (!d.building || jeu.nbParType[jeu.data.buildings.find((x) => x.id === d.building)!.type] > 0) return;
  let t = jeu.armee.armes - 1;
  while (t > 1 && (defArmes(jeu, t).building || !armesPermises(jeu, defArmes(jeu, t)).ok)) t--;
  jeu.armee.armes = t as WeaponTier;
  jeu.sale.armee = true;
  annoncer(jeu, 'weaponTierChanged', { tier: t as WeaponTier });
}

/** Entretien brut de ces effectifs (avant l'effet 'armyUpkeep'). */
function entretienDe(jeu: Jeu, t: Troops): Float64Array {
  const l = new Float64Array(RES_COUNT);
  t.forEach((n, u) => {
    for (const f of jeu.data.units[UNIT_IDS[u]].upkeep) l[f.res] += (f.perMin * n) / 100;
  });
  const n = compte(t) / 100;
  const d = defArmes(jeu, jeu.armee.armes);
  for (const f of d.upkeep) l[f.res] += f.perMin * n;
  l[Res.Vivres] += d.vivresPer100 * n;
  return l;
}

/** Effectifs modifiés : l'entretien suit. */
export function majEntretien(jeu: Jeu): void {
  jeu.sale.armee = false;
  jeu.entretien.set(entretienDe(jeu, totalVivants(jeu)));
  jeu.sale.debits = true;
  annoncer(jeu, 'armyChanged', {});
}

const enFlux = (l: ArrayLike<number>, k: number): Flow[] => Array.from(l, (v, res) => ({ res, perMin: v * k })).filter((f) => f.perMin > 0);
const multEntretien = (jeu: Jeu): number => Math.max(0.1, 1 + sommeEffets(jeu, 'armyUpkeep'));

/** Efficacité au combat : le débit d'entretien le plus en retard décide. */
export function efficaciteArmee(jeu: Jeu): number {
  let e = 1;
  for (let r = 0; r < RES_COUNT; r++) if (jeu.entretien[r] > 0) e = Math.min(e, jeu.ratio[r]);
  return jeu.bal.armyMinEfficiency + (1 - jeu.bal.armyMinEfficiency) * e;
}

// ── Formation ──

const debloquee = (jeu: Jeu, u: UnitId): boolean => {
  const { unlock } = jeu.data.units[u];
  return !unlock || jeu.deblocages.has(unlock);
};

function formables(jeu: Jeu, batimentId: number): UnitId[] {
  if (!existe(jeu, batimentId)) return [];
  const lieu = defDe(jeu, batimentId).military;
  const permises = defArmes(jeu, jeu.armee.armes).units;
  return UNIT_IDS.filter((u) => jeu.data.units[u].trainedIn === lieu && debloquee(jeu, u) && (!permises || permises.includes(u)));
}

const prixFormation = (jeu: Jeu, u: UnitId, n: number): number => Math.ceil(jeu.data.units[u].trainGold * n * defArmes(jeu, jeu.armee.armes).trainCostMult * Math.max(0.1, 1 + sommeEffets(jeu, 'trainCost')) - EPS);
const vitesseFormation = (jeu: Jeu): number => Math.max(0.1, 1 + sommeEffets(jeu, 'trainSpeed'));

function ralenti(jeu: Jeu, batimentId: number): number {
  const e = groupeDe(jeu, batimentId)?.efficacite ?? 1;
  return jeu.bal.armyMinEfficiency + (1 - jeu.bal.armyMinEfficiency) * e;
}

function former(jeu: Jeu, batimentId: number, unit: UnitId, n: number, garnisonId: number): Result<{ id: number }> {
  const g = garnison(jeu, garnisonId);
  if (!existe(jeu, batimentId) || !g || !UNIT_IDS.includes(unit) || !Number.isInteger(n) || n <= 0) return non('invalide');
  if (defDe(jeu, batimentId).military !== jeu.data.units[unit].trainedIn) return non('invalide');
  if (!formables(jeu, batimentId).includes(unit)) return non('verrouille');
  if (n > jeu.bal.trainBatchMax) return non('limite');
  if (n * jeu.data.units[unit].size > placesLibres(jeu, g)) return non('capacite');
  if (soldatsComptes(jeu) + n > soldatsMax(jeu)) return non('population');
  const prix = prixFormation(jeu, unit, n);
  if (!peutPayer(jeu, prix)) return non('or');
  const paye = payer(jeu, prix);
  const id = jeu.armee.prochaineFormation++;
  jeu.armee.formations.push({ id, batimentId, unite: UNIT_IDS.indexOf(unit), nombre: n, faits: 0, garnisonId, paye, avance: 0, depuis: jeu.etat.gameTime, vitesse: 0 });
  jeu.sale.armee = true;
  return { ok: true, id };
}

export function annulerFormation(jeu: Jeu, id: number): Result<{ refund: number }> {
  const f = jeu.armee.formations.find((x) => x.id === id);
  if (!f) return non('invalide');
  const refund = Math.floor((f.paye * (f.nombre - f.faits)) / f.nombre);
  jeu.armee.formations = jeu.armee.formations.filter((x) => x !== f);
  jeu.etat.gold += refund;
  jeu.sale.armee = true;
  return { ok: true, refund };
}

const dureeSoldat = (jeu: Jeu, f: Formation): number => jeu.data.units[UNIT_IDS[f.unite]].trainSec;
/** Date de sortie du prochain soldat. */
const sortie = (jeu: Jeu, f: Formation): number => (f.vitesse > 0 ? f.depuis + (dureeSoldat(jeu, f) - f.avance) / f.vitesse : Infinity);

function vitesseLot(jeu: Jeu, f: Formation): number {
  const rang = jeu.armee.formations.filter((x) => x.batimentId === f.batimentId).indexOf(f);
  return rang < jeu.etat.buildings.level[f.batimentId] ? vitesseFormation(jeu) * ralenti(jeu, f.batimentId) : 0;
}

/** File de formation, avec l'attente des lots qui n'ont pas encore de place. */
function filePublique(jeu: Jeu): TrainOrder[] {
  const t = jeu.etat.gameTime;
  const libres = new Map<number, number[]>();
  return jeu.armee.formations.map((f) => {
    let l = libres.get(f.batimentId);
    if (!l) libres.set(f.batimentId, (l = new Array<number>(jeu.etat.buildings.level[f.batimentId]).fill(0)));
    const v = f.vitesse > 0 ? f.vitesse : vitesseFormation(jeu) * ralenti(jeu, f.batimentId);
    const debut = Math.min(...l);
    const nextSec = debut + (f.vitesse > 0 ? Math.max(0, sortie(jeu, f) - t) : dureeSoldat(jeu, f) / v);
    const totalSec = nextSec + ((f.nombre - f.faits - 1) * dureeSoldat(jeu, f)) / v;
    l[l.indexOf(debut)] = totalSec;
    return { id: f.id, buildingId: f.batimentId, unit: UNIT_IDS[f.unite], count: f.nombre, done: f.faits, garrisonId: f.garnisonId, nextSec, totalSec };
  });
}

// ── Blessés ──

const totalBlesses = (jeu: Jeu): number => jeu.armee.garnisons.reduce((n, g) => n + compte(g.blesses), 0);

/** Lits, et soldats guéris par minute. */
export function infirmerie(jeu: Jeu): { lits: number; parMin: number } {
  const b = jeu.etat.buildings;
  let lits = jeu.bal.castleBeds;
  let parMin = jeu.bal.baseHealPerMin;
  for (const d of jeu.data.buildings) {
    if (d.military !== 'infirmerie' || jeu.nbParType[d.type] === 0) continue;
    for (let id = 0; id < b.count; id++) {
      if (b.type[id] === LIBRE || b.type[id] !== d.type) continue;
      lits += jeu.bal.infirmaryBeds * b.level[id];
      parMin += jeu.bal.infirmaryHealPerMin * b.level[id] * ralenti(jeu, id);
    }
  }
  return { lits, parMin: parMin * Math.max(0.1, 1 + sommeEffets(jeu, 'healSpeed')) };
}

/**
 * Pertes d'une garnison : retire les soldats hors de combat et les répartit entre
 * morts et blessés. `retirer` ôte les soldats de là où ils se battaient.
 */
export function subirPertes(jeu: Jeu, g: Garnison, pertes: Troops, victoire: boolean): { morts: Troops; blesses: Troops } {
  const part = Math.min(0.95, Math.max(0, jeu.bal.woundedShare[victoire ? 'victoire' : 'defaite'] + sommeEffets(jeu, 'woundedShare')));
  let blesses = pertes.map((n) => Math.round(n * part));
  const libres = Math.max(0, infirmerie(jeu).lits - totalBlesses(jeu));
  const n = compte(blesses);
  if (n > libres) {
    const garde = (libres + (n - libres) * (1 - jeu.bal.noBedDeathShare)) / n;
    blesses = blesses.map((x) => Math.floor(x * garde));
  }
  g.blesses = plus(g.blesses, blesses);
  jeu.sale.armee = true;
  return { morts: moins(pertes, blesses), blesses };
}

const guerison = (jeu: Jeu): number => {
  const s = jeu.armee.soins;
  return s.vitesse > 0 ? s.depuis + (1 - s.avance) / s.vitesse : Infinity;
};

// ── Le temps ──

function rythmer(p: { avance: number; depuis: number; vitesse: number }, t: number, v: number): void {
  if (v === p.vitesse) return;
  p.avance += (t - p.depuis) * p.vitesse;
  p.depuis = t;
  p.vitesse = v;
}

/** À la fin de chaque opération : nouvelles vitesses de formation et de guérison. */
export function majRythmes(jeu: Jeu): void {
  const t = jeu.etat.gameTime;
  for (const f of jeu.armee.formations) rythmer(f, t, vitesseLot(jeu, f));
  const s = jeu.armee.soins;
  const n = totalBlesses(jeu);
  if (n === 0) Object.assign(s, { avance: 0, depuis: t, vitesse: 0 });
  else rythmer(s, t, infirmerie(jeu).parMin / 60);
}

export const FORMATION: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => jeu.armee.formations.reduce((d, f) => Math.min(d, sortie(jeu, f)), Infinity),
  traiter(jeu) {
    const t = jeu.etat.gameTime;
    for (const f of [...jeu.armee.formations]) {
      if (sortie(jeu, f) > t + EPS) continue;
      f.faits++;
      f.avance = 0;
      f.depuis = t;
      const g = garnison(jeu, f.garnisonId)!;
      const un = aucune();
      un[f.unite] = 1;
      rejoindre(jeu, g, un);
      if (f.faits < f.nombre) continue;
      jeu.armee.formations = jeu.armee.formations.filter((x) => x !== f);
      annoncer(jeu, 'trainingDone', { orderId: f.id, unit: UNIT_IDS[f.unite], count: f.nombre, garrisonId: f.garnisonId });
    }
  },
};

export const SOINS: SourceEvenements = {
  horloge: 'jeu',
  prochain: guerison,
  traiter(jeu) {
    const s = jeu.armee.soins;
    s.avance = 0;
    s.depuis = jeu.etat.gameTime;
    for (const g of jeu.armee.garnisons) {
      const u = g.blesses.findIndex((n) => n > 0);
      if (u < 0) continue;
      g.blesses[u]--;
      const un = aucune();
      un[u] = 1;
      rejoindre(jeu, g, un);
      return;
    }
  },
};

// ── Interface publique ──

type Tenter = <T extends { ok: boolean }>(a: () => T) => T;

export function methodesArmee(jeu: Jeu, tenter: Tenter): Pick<
  GameSim,
  | 'camps' | 'garrisons' | 'renameGarrison' | 'moveTroops' | 'unlockedUnits' | 'trainable' | 'trainCost' | 'train' | 'trainQueue'
  | 'cancelTrain' | 'dismiss' | 'armyStatus' | 'weaponTier' | 'weaponTierCost' | 'setWeaponTier'
> {
  return {
    camps: () => jeu.armee.camps.map((c) => infoCamp(jeu, c.id)),
    garrisons: () => jeu.armee.garnisons.map((g) => versGarrison(jeu, g)),
    renameGarrison: (id, name) => tenter(() => {
      const g = garnison(jeu, id);
      const nom = String(name).trim().slice(0, 40);
      if (!g || !nom) return non('invalide');
      g.nom = nom;
      annoncer(jeu, 'armyChanged', {});
      return { ok: true };
    }),
    moveTroops: (de, vers, t) => tenter(() => deplacer(jeu, de, vers, t)),
    unlockedUnits: () => UNIT_IDS.filter((u) => debloquee(jeu, u)),
    trainable: (id) => formables(jeu, id),
    trainCost(unit, count) {
      const t = aucune();
      t[UNIT_IDS.indexOf(unit)] = count;
      return {
        gold: prixFormation(jeu, unit, count),
        sec: (jeu.data.units[unit].trainSec * count) / vitesseFormation(jeu),
        upkeep: enFlux(entretienDe(jeu, t), multEntretien(jeu)),
      };
    },
    train: (b, unit, n, g) => tenter(() => former(jeu, b, unit, n, g)),
    trainQueue: () => filePublique(jeu),
    cancelTrain: (id) => tenter(() => annulerFormation(jeu, id)),
    dismiss: (id, t) => tenter(() => licencier(jeu, id, t)),
    armyStatus() {
      const total = totalVivants(jeu);
      const { garnisons } = jeu.armee;
      const somme = (f: (g: Garnison) => Troops): Troops => garnisons.reduce((t, g) => plus(t, f(g)), aucune());
      const soin = infirmerie(jeu);
      const missing: Res[] = [];
      for (let r = 0; r < RES_COUNT; r++) if (jeu.entretien[r] > 0 && jeu.ratio[r] < 1) missing.push(r);
      return {
        total,
        ready: somme((g) => (g.missionId < 0 ? plus(g.troops, postes(jeu, g.id)) : g.renforts)),
        wounded: somme((g) => g.blesses),
        away: somme((g) => (g.missionId >= 0 ? g.troops : aucune())),
        capacity: garnisons.reduce((n, g) => n + capacite(jeu, g.campId), 0),
        used: garnisons.reduce((n, g) => n + placesPrises(jeu, g), 0),
        upkeep: enFlux(jeu.entretien, multEntretien(jeu)),
        efficiency: efficaciteArmee(jeu),
        missing,
        infirmaryBeds: soin.lits,
        healPerMin: soin.parMin,
      };
    },
    weaponTier: () => ({
      tier: jeu.armee.armes,
      tiers: jeu.bal.weaponTiers.map((def) => ({ def, unlocked: !def.unlock || jeu.deblocages.has(def.unlock) })),
    }),
    weaponTierCost: (tier) => prixArmes(jeu, tier),
    setWeaponTier: (tier) => tenter(() => choisirArmes(jeu, tier)),
  };
}
