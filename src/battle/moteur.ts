/**
 * Moteur de bataille : pur, sans DOM, déterministe par `setup.seed`.
 *
 * Terrain abstrait de LARGEUR × PROFONDEUR unités. Le joueur est du côté des
 * grands `y`, l'ennemi du côté des petits. Chaque garnison devient des
 * formations, une par type de soldat. Une formation est un tout (PV cumulés) :
 * le coût d'un pas dépend du nombre de formations, jamais de l'effectif.
 *
 * Au-delà de CORPS_MAX garnisons, les garnisons sont réunies en corps d'armée
 * pour rester commandables au doigt et rapides à calculer ; les pertes sont
 * ensuite rendues à chaque garnison au prorata. Aucun effectif n'est limité.
 *
 * Toutes les durées sont en secondes affichées (vitesse x1). RYTHME ralentit
 * d'un bloc les déplacements et les coups : c'est le réglage de la durée.
 */
import { UNIT_IDS } from '../contracts';
import type { BattleArmy, BattleOrder, BattleResult, BattleSetup, Effect, Rng, Troops, UnitId } from '../contracts';
import { DATA } from '../data';

export const LARGEUR = 36;
export const PROFONDEUR = 56;
/** Pas fixe du moteur. */
export const DT = 0.25;
const PAS_PAR_SECONDE = Math.round(1 / DT);
export const CORPS_MAX = 6;
/** Limite de temps : au-delà, l'attaquant a échoué. */
export const DUREE_MAX = 600;
/** Ordonnée du mur de chaque camp, et demi-largeur du passage (porte, brèche). */
export const Y_MUR = [42, 16] as const;
export const DEMI_PASSAGE = 4;

/** Réglages du combat. Les forces et faiblesses, elles, viennent toutes de src/data. */
export const REGLAGES = {
  rythme: 0.28,
  /** Dégâts entre soldats (les murs prennent les dégâts pleins). */
  degats: 0.42,
  /** Une flèche ou une pierre qui porte vaut plus qu'un coup d'épée paré. */
  tir: 1.75,
  /** Un point d'armure retire autant que 1/ARMURE de dégâts en plus à encaisser. */
  armure: 14,
  /** Assaillants au contact par soldat attaqué : les autres attendent derrière. */
  front: 1.6,
  /** Tireurs utiles par soldat visé. */
  frontTir: 5,
  /** Distance à laquelle les soldats sans place débordent sur une autre troupe. */
  debord: 6,
  /** Un tireur pris au corps à corps se bat mal. */
  tireurEnMelee: 0.45,
  /** Soldats qui peuvent frapper un mur en même temps. */
  frontMur: 120,
  /** Du haut du mur, un tir porte mieux ; ceux qui sont derrière lapident les assaillants à cette part de leur force. */
  tirDuMur: 1.6, jets: 0.45,
  /** Un assaillant qui se bat dans la brèche est gêné par les gravats. */
  gravats: 0.6, gravatsRayon: 8,
  /** Part d'effectif sous laquelle une formation se disperse. */
  deroute: 0.2,
  chocParUnite: { lancier: 1.2, epeiste: 1.5, archer: 0.4, eclaireur: 0.8, cavalier: 3.2, siege: 0 } as Record<UnitId, number>,
  chargeVitesse: 1.7, chargeSec: 14, chargeRecharge: 30,
  voleeForce: 2.6, voleeSec: 5, voleeRecharge: 24,
  /** Éclat céleste : une onde par formation, à son premier contact. */
  eclatSec: 3.5, eclatRayon: 6,
  auraRayon: 10, auraAttaque: 0.12,
  /** Hasard : fortune de chaque camp pour la bataille, puis variations d'une seconde à l'autre. */
  fortune: 0.09, variation: 0.12,
} as const;

/** Le roi à cheval : il vaut une poignée d'hommes, son aura fait le reste. */
const HEROS = { pv: 700, attaque: 45, cadence: 1, vitesse: 4.2, portee: 1.4, armure: 5 };

export type Etat = 'attente' | 'marche' | 'charge' | 'melee' | 'tir' | 'mur' | 'repli' | 'battue' | 'deroute';
export type Consigne =
  | { type: 'auto' }
  | { type: 'aller'; x: number; y: number }
  | { type: 'attaquer'; cible: number }
  | { type: 'repli' };

export interface Formation {
  id: number;
  camp: 0 | 1;
  /** Indice du corps dans `Bataille.corps`. */
  corps: number;
  unite: UnitId;
  heros: boolean;
  effectif0: number;
  /** Soldats fournis par chaque armée de setup.player. */
  parts: { armee: number; n: number }[];
  pv: number;
  pvSoldat: number;
  attaque: number;
  cadence: number;
  portee: number;
  vitesse: number;
  armure: number;
  tireur: boolean;
  rayon: number;
  x: number; y: number;
  /** Position au pas précédent, pour l'affichage interpolé. */
  px: number; py: number;
  /** Place de départ. */
  x0: number; y0: number;
  consigne: Consigne;
  etat: Etat;
  active: boolean;
  /** Formation visée (ou -1). */
  cible: number;
  /** Vise le mur adverse. */
  viseMur: boolean;
  surMur: boolean;
  /** A sa place sur le mur : il y remonte si on le laisse libre. */
  poste: boolean;
  /** Pillage : défenseur hors des murs. */
  dehors: boolean;
  charge: number; chargeAttente: number;
  volee: number; voleeAttente: number; voleeCible: number;
  etourdi: number;
  eclat: boolean;
  touchee: number;
  alea: number;
  /** Assaillants au contact au pas précédent. */
  presse: number;
}

export interface Corps { camp: 0 | 1; nom: string; armees: number[]; heros: boolean; effectif0: number }
export interface Mur { camp: 0 | 1; pv: number; pvMax: number; niveau: number; debout: boolean; portee: number; protection: number; touche: number }

/** Ce qui vient de se passer, pour l'image et le son. */
export type Fait =
  | { type: 'charge' | 'volee' | 'choc' | 'eclat' | 'battue' | 'deroute' | 'alerte'; id: number }
  | { type: 'breche'; camp: 0 | 1 }
  | { type: 'heros'; id: number };

export function hasard(graine: number): Rng {
  let a = graine | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const total = (t: Troops): number => t.reduce((s, n) => s + n, 0);
const entier = (n: number | undefined): number => Math.max(0, Math.floor(n ?? 0));
/** Math.hypot est dix fois plus lent. */
const norme = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const borner = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

function bonus(effets: Effect[], unite: UnitId): Record<'pv' | 'attaque' | 'vitesse' | 'portee' | 'armure', number> {
  const b = { pv: 0, attaque: 0, vitesse: 0, portee: 0, armure: 0 };
  for (const e of effets) if (e.kind === 'unitStat' && (e.unit === '*' || e.unit === unite)) b[e.stat] += e.value;
  return b;
}

/** Bilan des forces d'une unité contre une autre : > 1 avantage, < 1 désavantage. */
export const rapport = (a: UnitId, b: UnitId): number => DATA.units[a].versus[b] / DATA.units[b].versus[a];

export class Bataille {
  readonly setup: BattleSetup;
  readonly formations: Formation[] = [];
  readonly corps: Corps[] = [];
  /** Indexé par camp. */
  readonly murs: [Mur | null, Mur | null] = [null, null];
  /** Le camp qui attaque : l'ennemi lors d'un raid, sinon le joueur. */
  readonly attaquant: 0 | 1;
  temps = 0;
  fini: BattleResult | null = null;
  /** Vrai : l'IA dirige aussi le joueur et donne ses ordres spéciaux (calcul automatique). */
  autoJoueur = false;
  faits: Fait[] = [];

  private readonly parCamp: [Formation[], Formation[]] = [[], []];
  private readonly rois: Formation[] = [];
  /** Part du corps menée par le roi : son aura en dépend. */
  private readonly partMenee: number[] = [];
  private readonly rng: Rng;
  private readonly fortune: [number, number];
  private pas = 0;
  private alerte: [boolean, boolean];
  /** Le défenseur domine assez pour quitter son mur. */
  private sortie: [boolean, boolean] = [false, false];
  private degats: Float64Array;
  private frappeursMur: [number, number] = [0, 0];
  private presse: Float64Array;

  /**
   * `reunir` : toutes les garnisons se battent en une seule armée (calcul automatique,
   * estimation). Le résultat ne dépend alors que des effectifs par type, pas du découpage.
   */
  constructor(setup: BattleSetup, private readonly reunir = false) {
    this.setup = setup;
    this.rng = hasard(setup.seed);
    const f = REGLAGES.fortune;
    this.fortune = [1 + (this.rng() * 2 - 1) * f, 1 + (this.rng() * 2 - 1) * f];
    this.attaquant = setup.kind === 'raid' ? 1 : 0;
    this.alerte = [this.attaquant === 0, this.attaquant === 1];
    this.poserMurs();
    this.deployerJoueur();
    this.deployerEnnemi();
    for (const x of this.formations) {
      this.parCamp[x.camp].push(x);
      if (x.heros) this.rois.push(x);
    }
    this.degats = new Float64Array(this.formations.length);
    this.presse = new Float64Array(this.formations.length);
    this.verifierFin();
  }

  // ── Mise en place ──

  private poserMurs(): void {
    const { setup } = this;
    const b = DATA.balance.wallBattle;
    if (setup.walls > 0) {
      const niveau = borner(setup.wallLevel, 1, 3);
      this.murs[1] = { camp: 1, pv: setup.walls, pvMax: setup.walls, niveau, debout: true, portee: b.porteeArchers[niveau - 1]!, protection: b.protection[niveau - 1]!, touche: 0 };
    }
    if (setup.rampart) {
      const niveau = borner(setup.rampart.level, 1, 3);
      let mult = 1;
      for (const e of setup.playerEffects) if (e.kind === 'wallHp') mult += e.value;
      const pv = b.pv[niveau - 1]! * mult;
      this.murs[0] = { camp: 0, pv, pvMax: pv, niveau, debout: true, portee: b.porteeArchers[niveau - 1]!, protection: b.protection[niveau - 1]!, touche: 0 };
    }
  }

  private creer(camp: 0 | 1, corps: number, unite: UnitId, parts: { armee: number; n: number }[], effets: Effect[], x: number, y: number, heros = false): Formation {
    const def = DATA.units[unite];
    const { setup } = this;
    const niveau = camp === 0 ? setup.playerWeaponTier : setup.enemyWeaponTier;
    const armes = DATA.balance.weaponTiers[niveau - 1]!;
    const b = bonus(effets, unite);
    const base = heros ? HEROS : def;
    const n = parts.reduce((s, p) => s + p.n, 0);
    const pvSoldat = base.pv * armes.pv * (1 + b.pv);
    const f: Formation = {
      id: this.formations.length, camp, corps, unite, heros, parts, effectif0: n,
      pvSoldat, pv: pvSoldat * n,
      attaque: base.attaque * armes.attaque * Math.max(0.1, 1 + b.attaque) * (camp === 0 ? borner(setup.playerEfficiency, 0.1, 1) : 1),
      cadence: base.cadence * REGLAGES.rythme,
      portee: base.portee * (1 + b.portee),
      vitesse: base.vitesse * (1 + b.vitesse) * REGLAGES.rythme,
      armure: base.armure + armes.armure + b.armure,
      tireur: !heros && def.portee > 4,
      rayon: heros ? 0.8 : 1.3 + 0.55 * Math.log10(Math.max(1, n)),
      x, y, px: x, py: y, x0: x, y0: y,
      consigne: { type: 'auto' }, etat: 'attente', active: true, cible: -1, viseMur: false, surMur: false, poste: false, dehors: true,
      charge: 0, chargeAttente: 0, volee: 0, voleeAttente: 0, voleeCible: -1, etourdi: 0,
      eclat: armes.special === 'eclat-celeste', touchee: 0, alea: 1, presse: 0,
    };
    this.formations.push(f);
    return f;
  }

  /** Une bande du terrain par corps : mêlée devant, tireurs derrière, cavaliers sur l'aile, engins au fond. */
  private placer(camp: 0 | 1, corps: number, rang: number, nb: number, troupes: { armee: number; t: Troops }[], effetsDe: (u: number) => Effect[], recul: number): Formation[] {
    const sens = camp === 0 ? 1 : -1;
    const large = LARGEUR / nb;
    const cx = large * (rang + 0.5);
    const base = (camp === 0 ? 44 : 13) + sens * recul;
    const aile = cx < LARGEUR / 2 - 1 ? -1 : 1;
    const ecart = Math.min(large * 0.25, 4.5);
    const place: Record<UnitId, [number, number]> = {
      lancier: [-ecart, 0], epeiste: [ecart, 0], archer: [-ecart * 0.9, 4.6], eclaireur: [aile * large * 0.42, 5.5], cavalier: [aile * large * 0.4, 1.5], siege: [ecart * 0.9, 6.6],
    };
    // Bande étroite : la cavalerie se forme en seconde ligne, sinon elle recouvre l'infanterie et le doigt ne sait plus qui il touche.
    if (large < 20) place.cavalier = [0, 9.2];
    const somme = (u: number): number => troupes.reduce((s, a) => s + entier(a.t[u]), 0);
    // Une ligne tenue par un seul type se centre.
    if (!somme(0) || !somme(1)) place.lancier[0] = place.epeiste[0] = 0;
    if (!somme(2) || !somme(5)) place.archer[0] = place.siege[0] = 0;
    const sortie: Formation[] = [];
    UNIT_IDS.forEach((u, i) => {
      if (!somme(i)) return;
      const parts = troupes.map((a) => ({ armee: a.armee, n: entier(a.t[i]) })).filter((p) => p.n > 0);
      const [dx, dy] = place[u];
      sortie.push(this.creer(camp, corps, u, parts, effetsDe(i), borner(cx + dx, u === 'cavalier' ? 4 : 3, LARGEUR - (u === 'cavalier' ? 4 : 3)), borner(base + sens * dy, 2, PROFONDEUR - 2)));
    });
    return sortie;
  }

  private deployerJoueur(): void {
    const { setup } = this;
    const armees = setup.player.map((a, i) => ({ a, i })).filter(({ a }) => total(a.troops) > 0 || a.hero);
    const seuls = armees.filter(({ a }) => a.hero);
    const autres = armees.filter(({ a }) => !a.hero);
    const groupes: { a: BattleArmy; i: number }[][] = [];
    const libres = Math.max(1, CORPS_MAX - seuls.length);
    if (this.reunir) groupes.push(armees);
    else if (armees.length <= CORPS_MAX) groupes.push(...armees.map((x) => [x]));
    else {
      groupes.push(...seuls.map((x) => [x]), ...Array.from({ length: libres }, () => []));
      autres.forEach((x, k) => groupes[seuls.length + Math.floor((k * libres) / autres.length)]!.push(x));
    }
    const pleins = groupes.filter((g) => g.length > 0);
    // Les soldats postés sur le rempart sont pris dans les armées, dans l'ordre.
    const reste = setup.rampart ? setup.rampart.onWall.map(entier) : [];
    const recul = this.murs[0] ? 4 : 0;
    const postes: { corps: number; u: number; parts: { armee: number; n: number }[]; effets: Effect[] }[] = [];
    pleins.forEach((g, k) => {
      const heros = g.some(({ a }) => a.hero);
      const menes = g.filter(({ a }) => a.hero);
      // Les effets du roi ne valent que pour ses hommes : réunis à d'autres, chaque type en reçoit sa part.
      const effetsDe = (u: number): Effect[] => {
        const siens = menes.reduce((s, x) => s + entier(x.a.troops[u]), 0), tous = g.reduce((s, x) => s + entier(x.a.troops[u]), 0);
        const part = tous ? siens / tous : 1;
        return heros && part > 0 ? [...setup.playerEffects, ...setup.heroEffects.map((e) => (e.kind === 'unitStat' ? { ...e, value: e.value * part } : e))] : setup.playerEffects;
      };
      const effectif = (l: typeof g): number => l.reduce((s, x) => s + total(x.a.troops.map(entier)), 0);
      if (heros) this.partMenee[k] = effectif(menes) / Math.max(1, effectif(g));
      this.corps.push({ camp: 0, nom: g.length === 1 ? g[0]!.a.name : '', armees: g.map((x) => x.i), heros, effectif0: g.reduce((s, x) => s + total(x.a.troops.map(entier)), 0) });
      const troupes = g.map(({ a, i }) => ({ armee: i, t: a.troops.map(entier) }));
      reste.forEach((n, u) => {
        const parts: { armee: number; n: number }[] = [];
        for (const tr of troupes) {
          const pris = Math.min(n, tr.t[u] ?? 0);
          if (pris <= 0) continue;
          tr.t[u]! -= pris;
          n -= pris;
          parts.push({ armee: tr.armee, n: pris });
        }
        reste[u] = n;
        if (parts.length) postes.push({ corps: k, u, parts, effets: effetsDe(u) });
      });
      this.placer(0, k, k, pleins.length, troupes, effetsDe, recul);
      if (heros) this.creer(0, k, 'cavalier', [{ armee: g.find(({ a }) => a.hero)!.i, n: 1 }], [...setup.playerEffects, ...setup.heroEffects], borner((LARGEUR / pleins.length) * (k + 0.5), 2, LARGEUR - 2), 47 + recul, true);
    });
    postes.forEach((p, k) => {
      const f = this.creer(0, p.corps, UNIT_IDS[p.u]!, p.parts, p.effets, (LARGEUR * (k + 1)) / (postes.length + 1), Y_MUR[0]);
      f.surMur = f.poste = true;
    });
  }

  private deployerEnnemi(): void {
    const { setup } = this;
    const mur = this.murs[1];
    const t = setup.enemy.troops.map(entier);
    const k = this.corps.length;
    // Face à plusieurs garnisons, l'ennemi se déploie en compagnies de taille comparable, au lieu d'un seul bloc débordé de partout.
    const nous = this.corps.reduce((s, c) => s + c.effectif0, 0);
    const bandes = borner(Math.min(Math.round((k * total(t)) / Math.max(1, nous)), Math.floor(total(t) / 40)), 1, k || 1);
    const part = (n: number, i: number): number => Math.floor((n * (i + 1)) / bandes) - Math.floor((n * i) / bandes);
    this.corps.push({ camp: 1, nom: setup.enemy.name, armees: [], heros: setup.enemy.hero, effectif0: total(t) });
    // Pillage d'un lieu muré : cavaliers, éclaireurs et la moitié des fantassins tiennent les abords.
    const dedans = t.map((n, i) => (!mur ? 0 : !setup.pillage ? n : i === 4 || i === 3 ? 0 : i < 2 ? Math.floor(n / 2) : n));
    const dehors = t.map((n, i) => n - dedans[i]!);
    if (mur && total(dehors) === 0 && setup.pillage) for (let i = 0; i < t.length; i++) { dehors[i] = t[i]!; dedans[i] = 0; }
    for (let i = 0; i < bandes; i++) {
      const lot = (n: number): number => part(n, i);
      if (total(dehors)) this.placer(1, k, i, bandes, [{ armee: -1, t: dehors.map(lot) }], () => [], mur ? -9 : 0);
      if (total(dedans))
        for (const f of this.placer(1, k, i, bandes, [{ armee: -1, t: dedans.map(lot) }], () => [], 1.5)) {
          f.dehors = false;
          if (f.unite === 'archer') { f.surMur = f.poste = true; f.y = f.py = f.y0 = Y_MUR[1]; f.x = f.px = f.x0 = (LARGEUR * (i + 0.5)) / bandes; }
        }
    }
    if (setup.enemy.hero) this.creer(1, k, 'cavalier', [{ armee: -1, n: 1 }], [], LARGEUR / 2, 8, true).dehors = !mur;
  }

  // ── Lecture ──

  effectif(f: Formation): number {
    return f.etat === 'battue' ? 0 : Math.min(f.effectif0, Math.max(0, Math.ceil(f.pv / f.pvSoldat - 1e-6)));
  }
  /** Soldats encore au combat dans un camp (le héros n'est pas compté). */
  valides(camp: 0 | 1): number {
    let n = 0;
    for (const f of this.formations) if (f.camp === camp && f.active && !f.heros) n += this.effectif(f);
    return n;
  }
  /** Force restante : PV × attaque de chaque formation, pour la balance et l'estimation. */
  force(camp: 0 | 1, depart = false): number {
    let s = 0;
    for (const f of this.formations) if (f.camp === camp && (depart || f.active)) s += (depart ? f.pvSoldat * f.effectif0 : f.pv) * Math.sqrt(f.attaque * f.cadence / f.pvSoldat);
    return s;
  }
  /** Peut-on atteindre cette formation, ou un mur debout la protège-t-il ? */
  atteignable(f: Formation, cible: Formation): boolean {
    const mur = this.murs[cible.camp];
    if (!mur?.debout || !this.derriere(cible)) return true;
    return cible.surMur && f.tireur;
  }
  private derriere(f: Formation): boolean {
    return f.surMur || (f.camp === 0 ? f.y > Y_MUR[0] : f.y < Y_MUR[1]);
  }
  ordrePossible(f: Formation, ordre: BattleOrder): boolean {
    if (!f.active || !this.setup.orders.includes(ordre)) return false;
    if (ordre === 'charge') return !f.tireur && !f.surMur && f.chargeAttente <= 0;
    if (ordre === 'volee') return f.tireur && f.voleeAttente <= 0;
    return f.consigne.type !== 'repli';
  }

  // ── Ordres du joueur ──

  commander(ids: number[], c: Consigne): void {
    const liste = ids.map((i) => this.formations[i]!).filter((f) => f?.active && f.camp === 0);
    if (c.type === 'aller') {
      // Le groupe garde sa disposition, resserrée si la place manque.
      const mx = liste.reduce((s, f) => s + f.x, 0) / (liste.length || 1), my = liste.reduce((s, f) => s + f.y, 0) / (liste.length || 1);
      const ex = Math.max(1, ...liste.map((f) => Math.abs(f.x - mx))), ey = Math.max(1, ...liste.map((f) => Math.abs(f.y - my)));
      const kx = Math.min(1, 12 / ex), ky = Math.min(1, 6 / ey);
      for (const f of liste) this.consigner(f, { type: 'aller', x: borner(c.x + (f.x - mx) * kx, 1.5, LARGEUR - 1.5), y: borner(c.y + (f.y - my) * ky, 2, PROFONDEUR - 2) });
      return;
    }
    for (const f of liste) this.consigner(f, c);
  }
  private consigner(f: Formation, c: Consigne): void {
    f.consigne = c;
    f.charge = 0;
    f.viseMur = false;
    f.cible = c.type === 'attaquer' ? c.cible : -1;
    // Un tireur posté qui peut atteindre sa cible reste sur le mur ; tout autre déplacement l'en fait descendre.
    if (f.surMur && (c.type === 'aller' || c.type === 'repli' || (c.type === 'attaquer' && !f.tireur))) f.surMur = false;
    this.decider(f);
  }
  /** Un des trois ordres. Retourne le nombre de formations qui l'exécutent. */
  ordonner(ids: number[], ordre: BattleOrder, cible = -1): number {
    let n = 0;
    const liste = ids.map((i) => this.formations[i]!).filter((f) => f && f.camp === 0 && this.ordrePossible(f, ordre));
    // La volée est un tir concentré : une seule cible pour tous ceux qui l'ont à portée.
    const commune = ordre === 'volee' && cible < 0 ? this.meilleureCommune(liste) : cible;
    for (const f of liste) if (this.executer(f, ordre, commune)) n++;
    return n;
  }

  private meilleureCommune(tireurs: Formation[]): number {
    let choix = -1, max = 0;
    for (const c of this.formations) {
      if (!c.active || c.camp === 0) continue;
      let s = 0;
      for (const f of tireurs) if (this.aPortee(f, c)) s += this.nombre(f) * f.attaque * DATA.units[f.unite].versus[c.unite] * this.abri(c);
      if (c.heros) s *= 0.2;
      if (s > max) { max = s; choix = c.id; }
    }
    return choix;
  }

  private executer(f: Formation, ordre: BattleOrder, cible: number): boolean {
    if (ordre === 'repli') { this.consigner(f, { type: 'repli' }); return true; }
    if (ordre === 'charge') {
      let c = cible >= 0 ? this.formations[cible]! : null;
      if (!c?.active || !this.atteignable(f, c)) c = f.cible >= 0 ? this.formations[f.cible]! : null;
      if (!c?.active || !this.atteignable(f, c)) c = this.choisir(f);
      if (!c) return false;
      f.consigne = { type: 'attaquer', cible: c.id };
      f.cible = c.id;
      f.viseMur = false;
      f.charge = REGLAGES.chargeSec;
      f.chargeAttente = REGLAGES.chargeRecharge;
      this.faits.push({ type: 'charge', id: f.id });
      return true;
    }
    let c = cible >= 0 ? this.formations[cible]! : null;
    if (!c?.active || !this.aPortee(f, c)) c = this.meilleureAPortee(f);
    if (!c && !(f.viseMur && f.etat === 'mur')) return false;
    f.voleeCible = c?.id ?? -1;
    f.volee = REGLAGES.voleeSec;
    f.voleeAttente = REGLAGES.voleeRecharge;
    if (f.consigne.type === 'repli') f.consigne = { type: 'auto' };
    this.faits.push({ type: 'volee', id: f.id });
    return true;
  }

  // ── Décisions ──

  private nombre(f: Formation): number { return f.pv / f.pvSoldat; }
  private distance(a: Formation, b: Formation): number { return norme(a.x - b.x, a.y - b.y) - (a.rayon + b.rayon) * 0.75; }
  private auContact(a: Formation, b: Formation): boolean {
    const dy = a.y - b.y, dx = a.x - b.x;
    if (dy > 8 || dy < -8 || dx > 8 || dx < -8 || a.surMur !== b.surMur || this.separes(a, b)) return false;
    return this.distance(a, b) <= Math.max(0.9, a.tireur ? 0.9 : a.portee * 0.7);
  }
  /** Un mur debout passe-t-il entre les deux ? */
  private separes(a: Formation, b: Formation): boolean {
    for (const mur of this.murs) if (mur?.debout && (a.y - Y_MUR[mur.camp]) * (b.y - Y_MUR[mur.camp]) < 0) return true;
    return false;
  }
  private aPortee(f: Formation, c: Formation): boolean {
    if (!f.tireur) return this.auContact(f, c);
    return this.atteignable(f, c) && this.distance(f, c) <= this.porteeDe(f);
  }
  private porteeDe(f: Formation): number {
    const mur = this.murs[f.camp];
    return f.portee * (f.surMur && mur?.debout ? 1 + mur.portee : 1);
  }
  /** Part des dégâts reçus derrière un créneau. */
  private abri(f: Formation): number {
    const mur = this.murs[f.camp];
    return f.surMur && mur?.debout ? 1 - mur.protection : 1;
  }

  private note(f: Formation, c: Formation): number {
    const v = DATA.units[f.unite].versus[c.unite] / Math.sqrt(DATA.units[c.unite].versus[f.unite]);
    return (v * (c.heros ? 0.45 : 1) * (0.4 + 0.6 * this.abri(c))) / (1 + Math.max(0, this.distance(f, c)) / 9);
  }
  private choisir(f: Formation): Formation | null {
    let choix: Formation | null = null, max = 0;
    for (const c of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!c.active || !this.atteignable(f, c)) continue;
      const s = this.note(f, c) * (c.id === f.cible ? 1.35 : 1);
      if (s > max) { max = s; choix = c; }
    }
    return choix;
  }
  private meilleureAPortee(f: Formation): Formation | null {
    let choix: Formation | null = null, max = 0;
    for (const c of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!c.active || !this.aPortee(f, c)) continue;
      const s = this.note(f, c) * (c.id === f.cible ? 1.35 : 1);
      if (s > max) { max = s; choix = c; }
    }
    return choix;
  }
  private quelquun(camp: 0 | 1, test: (f: Formation) => boolean): boolean {
    for (const f of this.parCamp[camp]) if (f.active && test(f)) return true;
    return false;
  }

  /** Met à jour la cible d'une formation selon sa consigne. Sans consigne : le comportement sensé. */
  private decider(f: Formation): void {
    const autre = (1 - f.camp) as 0 | 1;
    const c = f.consigne;
    if (c.type === 'repli') { f.cible = -1; f.viseMur = false; return; }
    if (c.type === 'attaquer') {
      const cible = this.formations[c.cible];
      if (cible?.active) {
        f.viseMur = !this.atteignable(f, cible);
        f.cible = f.viseMur ? -1 : cible.id;
        return;
      }
      f.consigne = { type: 'auto' };
    }
    if (c.type === 'aller') { f.cible = this.meilleureAPortee(f)?.id ?? -1; f.viseMur = false; return; }

    const monMur = this.murs[f.camp], sonMur = this.murs[autre];
    f.viseMur = false;
    if (f.surMur) { f.cible = this.meilleureAPortee(f)?.id ?? -1; return; }
    if (!this.alerte[f.camp]) { f.cible = this.meilleureAPortee(f)?.id ?? -1; return; }
    // Derrière un mur debout, seuls les cavaliers sortent, contre des tireurs ou des engins découverts...
    // sauf si l'assaillant est assez affaibli pour qu'une sortie en finisse.
    if (monMur?.debout && this.derriere(f) && !this.sortie[f.camp]) {
      if (f.poste) { f.cible = -1; return; }
      if (f.tireur) { f.cible = this.meilleureAPortee(f)?.id ?? -1; return; }
      f.cible = (f.heros ? null : f.unite === 'cavalier' ? (this.auPied(f) ? this.proie(f) : null) : this.auPied(f))?.id ?? -1;
      return;
    }
    if (sonMur?.debout) {
      const dehors = this.choisirDehors(f, autre);
      if (f.unite === 'siege') { f.viseMur = !this.setup.pillage || f.camp === 1; f.cible = f.viseMur ? -1 : (dehors?.id ?? -1); return; }
      if (dehors) { f.cible = dehors.id; return; }
      if (this.setup.pillage && f.camp === 0) { f.cible = -1; return; }
      if (this.enginsSuffisent(f.camp)) { f.cible = f.tireur ? (this.meilleureAPortee(f)?.id ?? -1) : -1; return; }
      if (f.tireur) { f.cible = this.choisir(f)?.id ?? -1; f.viseMur = f.cible < 0; return; }
      f.cible = -1;
      f.viseMur = !f.heros;
      return;
    }
    if (f.heros) {
      // Le roi suit ses hommes et ne frappe que ce qui passe près de lui.
      const p = this.choisir(f);
      f.cible = p && (this.distance(f, p) < 6 || !this.compagnon(f)) ? p.id : -1;
      return;
    }
    if (f.unite === 'cavalier' && !this.cavalerieLibre(f)) { f.cible = -1; return; }
    f.cible = this.choisir(f)?.id ?? -1;
  }

  private choisirDehors(f: Formation, camp: 0 | 1): Formation | null {
    let choix: Formation | null = null, max = 0;
    for (const c of this.parCamp[camp]) {
      if (!c.active || this.derriere(c)) continue;
      const s = this.note(f, c);
      if (s > max) { max = s; choix = c; }
    }
    return choix;
  }
  /** L'assaillant le plus proche parmi ceux qui frappent notre mur. */
  private auPied(f: Formation): Formation | null {
    let choix: Formation | null = null, min = Infinity;
    for (const e of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!e.active || e.tireur || e.etat !== 'mur') continue;
      const d = Math.abs(e.x - f.x);
      if (d < min) { min = d; choix = e; }
    }
    return choix;
  }
  /** Fantassins à l'abri de leur mur, face à une troupe qui l'attaque. */
  private lapide(f: Formation, c: Formation): boolean {
    return f.consigne.type === 'auto' && !f.tireur && !f.surMur && f.unite !== 'cavalier' && c.etat === 'mur' && !!this.murs[f.camp]?.debout && this.separes(f, c);
  }
  private proie(f: Formation): Formation | null {
    let choix: Formation | null = null, max = 0;
    for (const c of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!c.active || !c.tireur || !this.atteignable(f, c)) continue;
      const s = this.note(f, c);
      if (s > max) { max = s; choix = c; }
    }
    return choix;
  }
  /** La cavalerie attend que l'infanterie soit aux prises, ou que l'ennemi approche. */
  private cavalerieLibre(f: Formation): boolean {
    if (f.cible >= 0) return true;
    const fantassins = this.quelquun(f.camp, (a) => !a.tireur && !a.heros && a.unite !== 'cavalier' && a.unite !== 'eclaireur');
    if (!fantassins) return true;
    return this.quelquun(f.camp, (a) => a.etat === 'melee') || this.quelquun((1 - f.camp) as 0 | 1, (e) => this.atteignable(f, e) && this.distance(f, e) < 11);
  }
  private compagnon(f: Formation): Formation | null {
    let choix: Formation | null = null, max = 0;
    for (const a of this.formations) {
      if (a.camp !== f.camp || a.corps !== f.corps || !a.active || a.heros || a.surMur) continue;
      const s = this.nombre(a) * (a.tireur ? 0.3 : 1);
      if (s > max) { max = s; choix = a; }
    }
    return choix;
  }
  /** Avec assez d'engins, l'infanterie attend la brèche hors de portée. */
  private enginsSuffisent(camp: 0 | 1): boolean {
    const mur = this.murs[(1 - camp) as 0 | 1];
    if (!mur?.debout) return false;
    let s = 0;
    for (const f of this.formations) if (f.camp === camp && f.active && f.unite === 'siege') s += this.nombre(f) * f.attaque * f.cadence * DATA.units.siege.versusMurs;
    return s > 0 && mur.pv / s < 200;
  }

  /** Ordres spéciaux de l'IA : charge de cavalerie, volées régulières. */
  private ordresIA(f: Formation): void {
    const permis = (o: BattleOrder): boolean => f.camp === 1 || this.setup.orders.includes(o);
    if (f.cible < 0 || f.heros) return;
    const c = this.formations[f.cible]!;
    const d = this.distance(f, c);
    if (!f.tireur && !f.surMur && f.chargeAttente <= 0 && permis('charge') && d > 2 && d < 9 && !(f.unite === 'cavalier' && c.unite === 'lancier')) {
      f.charge = REGLAGES.chargeSec;
      f.chargeAttente = REGLAGES.chargeRecharge;
      this.faits.push({ type: 'charge', id: f.id });
    }
    if (f.tireur && f.voleeAttente <= 0 && permis('volee') && this.aPortee(f, c) && f.etat === 'tir') {
      f.volee = REGLAGES.voleeSec;
      f.voleeAttente = REGLAGES.voleeRecharge;
      f.voleeCible = c.id;
      this.faits.push({ type: 'volee', id: f.id });
    }
  }

  // ── Un pas ──

  avancer(): void {
    if (this.fini) return;
    this.temps += DT;
    const seconde = this.pas++ % PAS_PAR_SECONDE === 0;
    const { formations: fs, degats, presse } = this;
    if (seconde) {
      this.verifierAlerte();
      for (const c of [0, 1] as const) this.sortie[c] = !!this.murs[c]?.debout && this.force(c) > 2 * this.force((1 - c) as 0 | 1);
    }
    degats.fill(0);
    presse.fill(0);
    const { variation } = REGLAGES;
    for (const f of fs) {
      if (!f.active) { f.px = f.x; f.py = f.y; continue; }
      if (seconde) f.alea = 1 + (this.rng() * 2 - 1) * variation;
      if (seconde || (f.cible >= 0 && !fs[f.cible]!.active)) {
        this.decider(f);
        if (f.camp === 1 || this.autoJoueur) this.ordresIA(f);
      }
      f.px = f.x;
      f.py = f.y;
      f.chargeAttente = Math.max(0, f.chargeAttente - DT);
      f.voleeAttente = Math.max(0, f.voleeAttente - DT);
      f.volee = Math.max(0, f.volee - DT);
      f.charge = Math.max(0, f.charge - DT);
      f.etourdi = Math.max(0, f.etourdi - DT);
      f.touchee = Math.max(0, f.touchee - DT);
    }
    for (const f of fs) if (f.active) this.bouger(f);
    this.ecarter();
    for (const f of fs) if (f.active && f.cible >= 0 && f.etat === 'melee') presse[f.cible]! += this.nombre(f);
    for (const f of fs) if (f.active) this.frapper(f);
    this.appliquer();
    this.verifierFin();
  }

  private verifierAlerte(): void {
    for (const camp of [0, 1] as const) {
      if (this.alerte[camp]) continue;
      const vu = this.formations.some((f) => f.camp === camp && f.active && (f.touchee > 0 || this.formations.some((e) => e.camp !== camp && e.active && this.distance(f, e) < 13)));
      if (vu) {
        this.alerte[camp] = true;
        const premier = this.formations.find((f) => f.camp === camp && f.active);
        if (premier) this.faits.push({ type: 'alerte', id: premier.id });
      }
    }
  }

  private aller(f: Formation, x: number, y: number, arret: number, vitesse: number): boolean {
    // Un mur se franchit par sa porte (le nôtre) ou par la brèche (le sien, une fois tombé).
    for (const mur of this.murs) {
      if (!mur || (mur.debout && mur.camp !== f.camp)) continue;
      const ym = Y_MUR[mur.camp];
      if ((f.y - ym) * (y - ym) < 0 && Math.abs(f.x - LARGEUR / 2) > DEMI_PASSAGE - 1) {
        x = LARGEUR / 2 + Math.sign(f.x - LARGEUR / 2) * (DEMI_PASSAGE - 2);
        y = ym + Math.sign(f.y - ym) * 1.5;
        arret = 0.1;
      }
    }
    const dx = x - f.x, dy = y - f.y, d = norme(dx, dy);
    if (d <= arret + 1e-3) return true;
    const p = Math.min(vitesse * DT, d - arret);
    f.x = borner(f.x + (dx / d) * p, 0.5, LARGEUR - 0.5);
    let ny = f.y + (dy / d) * p;
    // Mur adverse debout : on s'arrête à son pied.
    const mur = this.murs[(1 - f.camp) as 0 | 1];
    if (mur?.debout) {
      const pied = f.rayon * 0.5 + 1;
      ny = f.camp === 0 ? Math.max(ny, Y_MUR[1] + pied) : Math.min(ny, Y_MUR[0] - pied);
    }
    f.y = borner(ny, 0.5, PROFONDEUR);
    return false;
  }

  private bouger(f: Formation): void {
    if (f.etourdi > 0) { f.etat = 'attente'; return; }
    const autre = (1 - f.camp) as 0 | 1;
    const mur = this.murs[autre];
    const c = f.consigne;
    if (c.type === 'repli') {
      const y = f.camp === 0 ? PROFONDEUR : 0;
      f.etat = 'repli';
      this.aller(f, f.x, y, 0, f.vitesse * 1.1);
      return;
    }
    if (f.surMur) { f.etat = f.cible >= 0 ? (f.tireur ? 'tir' : 'melee') : 'attente'; return; }
    if (c.type === 'aller') {
      if (!this.aller(f, c.x, c.y, 0.2, f.vitesse)) { f.etat = 'marche'; return; }
      f.etat = f.cible >= 0 ? (f.tireur && !this.enMelee(f) ? 'tir' : 'melee') : 'attente';
      return;
    }
    // Pris au corps à corps par une troupe de mêlée : on lui fait face. Une charge ne s'arrête que sur sa cible ou sur des lances.
    const prise = this.enMelee(f);
    if (prise && prise.id !== f.cible && !(f.charge > 0 && prise.unite !== 'lancier')) { f.cible = prise.id; f.viseMur = false; }
    if (f.viseMur && mur?.debout) {
      const portee = f.tireur ? f.portee + (f.unite === 'siege' ? 5 : 3) : f.rayon * 0.5 + 1.1;
      const ym = Y_MUR[autre], sens = f.camp === 0 ? 1 : -1;
      if (Math.abs(f.y - ym) <= portee) { f.etat = 'mur'; return; }
      this.aller(f, f.x, ym + sens * portee * 0.98, 0, f.vitesse);
      f.etat = 'marche';
      return;
    }
    if (f.cible < 0) {
      this.attendre(f);
      return;
    }
    const cible = this.formations[f.cible]!;
    if (this.lapide(f, cible)) {
      const sens = f.camp === 0 ? 1 : -1;
      const x = cible.x + (f.x0 - LARGEUR / 2) * 0.2, y = Y_MUR[f.camp] + sens * (f.rayon * 0.6 + 0.8);
      // Massés derrière le mur, ils jettent tous par-dessus : inutile d'attendre une place au premier rang.
      if (Math.abs(f.y - Y_MUR[f.camp]) < 6 && Math.abs(f.x - cible.x) < 10) f.etat = 'melee';
      else { this.aller(f, x, y, 0, f.vitesse); f.etat = 'marche'; }
      return;
    }
    if (this.auContact(f, cible)) { f.etat = 'melee'; return; }
    if (f.tireur && this.aPortee(f, cible)) { f.etat = 'tir'; return; }
    if (!this.alerte[f.camp] && c.type === 'auto') { f.etat = 'attente'; return; }
    f.etat = f.charge > 0 ? 'charge' : 'marche';
    const v = f.vitesse * (f.charge > 0 ? REGLAGES.chargeVitesse : 1);
    let x = cible.x, y = cible.y;
    if (f.unite === 'cavalier' && this.barree(f, cible)) {
      // Contourner la ligne par l'aile la plus proche.
      const bord = f.x < LARGEUR / 2 ? 2 : LARGEUR - 2;
      if (Math.abs(f.x - bord) > 1.5) { x = bord; y = f.y + (cible.y - f.y) * 0.25; }
      else { x = bord; }
      this.aller(f, x, y, 0, v);
      return;
    }
    this.aller(f, x, y, 0.3, v);
  }

  /** Sans cible : tenir sa place, suivre sa troupe, ou garder les engins en attendant la brèche. */
  private attendre(f: Formation): void {
    f.etat = 'attente';
    if (f.consigne.type !== 'auto') return;
    if (f.poste && this.murs[f.camp]?.debout && this.derriere(f)) {
      f.etat = 'marche';
      if (this.aller(f, f.x0, Y_MUR[f.camp] + (f.camp === 0 ? 0.4 : -0.4), 0.3, f.vitesse)) { f.surMur = true; f.y = Y_MUR[f.camp]; }
      return;
    }
    if (!this.alerte[f.camp]) return;
    const autre = (1 - f.camp) as 0 | 1;
    if (f.heros) {
      const ami = this.compagnon(f);
      if (ami && this.distance(f, ami) > 2) { this.aller(f, ami.x, ami.y + (f.camp === 0 ? 3 : -3), 0.5, f.vitesse); f.etat = 'marche'; }
      return;
    }
    if (this.murs[f.camp]?.debout && this.derriere(f)) return;
    const sens = f.camp === 0 ? 1 : -1;
    if (this.murs[autre]?.debout) {
      const ligne = Y_MUR[autre] + sens * (f.tireur ? 28 : 24);
      // Poussée vers l'avant par ses voisines, une formation revient hors de portée.
      if (Math.abs(f.y - ligne) > 0.5) { this.aller(f, f.x, ligne, 0, Math.min(f.vitesse, 0.8)); f.etat = 'marche'; }
      return;
    }
    // Cavalerie en réserve : au pas de l'infanterie.
    if (f.unite === 'cavalier') { this.aller(f, f.x, f.y - sens, 0, Math.min(f.vitesse, 2 * REGLAGES.rythme)); f.etat = 'marche'; }
  }

  /** Troupe de mêlée ennemie au contact, la plus proche. */
  private enMelee(f: Formation): Formation | null {
    let choix: Formation | null = null, min = Infinity;
    for (const e of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!e.active || (e.tireur && e.id !== f.cible) || !this.auContact(f, e)) continue;
      const d = this.distance(f, e) + (e.id === f.cible ? -10 : 0);
      if (d < min) { min = d; choix = e; }
    }
    return choix;
  }
  /** Une troupe de mêlée barre-t-elle la route vers une cible à l'abri derrière elle ? */
  private barree(f: Formation, cible: Formation): boolean {
    const dx = cible.x - f.x, dy = cible.y - f.y, d2 = dx * dx + dy * dy;
    for (const e of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!e.active || e.id === cible.id || e.tireur || e.heros) continue;
      const t = ((e.x - f.x) * dx + (e.y - f.y) * dy) / d2;
      if (t < 0.05 || t > 0.95) continue;
      if (norme(f.x + dx * t - e.x, f.y + dy * t - e.y) < e.rayon + f.rayon * 0.8) return true;
    }
    return false;
  }

  /** Les formations d'un même camp ne se superposent pas. */
  private ecarter(): void {
    for (const fs of this.parCamp) for (let i = 0; i < fs.length; i++) {
      const a = fs[i]!;
      if (!a.active || a.surMur) continue;
      for (let j = i + 1; j < fs.length; j++) {
        const b = fs[j]!;
        if (!b.active || b.surMur) continue;
        // Dans la mêlée les rangs se confondent : personne n'est tenu à l'écart du combat par ses voisins.
        const min = (a.rayon + b.rayon) * (a.etat === 'melee' || b.etat === 'melee' ? 0.4 : 0.85);
        let dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dy >= min || dy <= -min || dx >= min || dx <= -min) continue;
        const d = norme(dx, dy);
        if (d >= min) continue;
        if (Math.abs(dx) < 0.05) dx = i % 2 ? 0.05 : -0.05;
        const p = Math.min(0.12, (min - d) * 0.25), n = norme(dx, dy * 0.6);
        // On s'écarte devant les engins ; eux gardent leur route.
        const ka = (a.unite === 'siege' ? 0 : 1) + (b.unite === 'siege' ? 1 : 0), kb = 2 - ka;
        a.x = borner(a.x - (dx / n) * p * ka, 0.5, LARGEUR - 0.5);
        b.x = borner(b.x + (dx / n) * p * kb, 0.5, LARGEUR - 0.5);
        const py = ((dy * 0.6) / n) * p;
        a.y = this.duBonCote(a, a.y - py * ka);
        b.y = this.duBonCote(b, b.y + py * kb);
      }
    }
  }
  /** Une poussée ne fait franchir aucun mur debout. */
  private duBonCote(f: Formation, y: number): number {
    for (const mur of this.murs) {
      if (!mur?.debout) continue;
      const ym = Y_MUR[mur.camp];
      if ((f.y - ym) * (y - ym) <= 0) return f.y;
    }
    return borner(y, 0.5, PROFONDEUR);
  }

  // ── Coups ──

  private multiplicateur(f: Formation): number {
    let m = f.alea * this.fortune[f.camp];
    for (const h of this.rois) if (h.active && h.camp === f.camp && h.corps === f.corps && !f.heros && norme(h.x - f.x, h.y - f.y) < REGLAGES.auraRayon) m *= 1 + REGLAGES.auraAttaque * (f.camp === 0 ? (this.partMenee[f.corps] ?? 1) : 1);
    return m;
  }
  private parCoup(f: Formation, c: Formation): number {
    return f.attaque * DATA.units[f.unite].versus[c.unite] * (REGLAGES.armure / (REGLAGES.armure + Math.max(0, c.armure))) * REGLAGES.degats * this.abri(c);
  }
  /** Assaillants qui trouvent place autour d'une formation. */
  private place(c: Formation): number {
    return c.heros ? 4 : REGLAGES.front * (0.8 * this.nombre(c) + 0.2 * c.effectif0) + 2;
  }

  private frapper(f: Formation): void {
    if (f.etourdi > 0 || f.etat === 'repli' || f.etat === 'marche' || f.etat === 'attente' || f.etat === 'charge') return;
    const n = this.nombre(f);
    const m = this.multiplicateur(f) * f.cadence * DT;
    if (f.etat === 'mur') {
      const autre = (1 - f.camp) as 0 | 1, mur = this.murs[autre];
      if (!mur?.debout) return;
      const k = f.tireur ? n : Math.min(n, (REGLAGES.frontMur + 0.08 * this.frappeursMur[f.camp]) * (n / Math.max(n, this.frappeursMur[f.camp])));
      mur.pv -= k * f.attaque * DATA.units[f.unite].versusMurs * m * (f.volee > 0 ? REGLAGES.voleeForce : 1);
      mur.touche = 0.4;
      return;
    }
    const cible = f.volee > 0 && f.voleeCible >= 0 && this.formations[f.voleeCible]!.active && this.aPortee(f, this.formations[f.voleeCible]!) ? this.formations[f.voleeCible]! : this.formations[f.cible];
    if (!cible?.active) return;
    if (f.etat === 'tir') {
      const k = Math.min(n, cible.heros ? 12 : REGLAGES.frontTir * this.nombre(cible) + 10);
      this.blesser(cible, k * this.parCoup(f, cible) * REGLAGES.tir * (f.surMur ? REGLAGES.tirDuMur : 1) * m * (f.volee > 0 ? REGLAGES.voleeForce : 1));
      return;
    }
    if (f.surMur) {
      // Du haut du mur, lances et épées frappent ceux qui l'attaquent.
      this.blesser(cible, Math.min(n, this.place(cible)) * this.parCoup(f, cible) * m);
      return;
    }
    if (this.separes(f, cible)) {
      if (this.lapide(f, cible)) this.blesser(cible, Math.min(n, this.place(cible)) * this.parCoup(f, cible) * m * REGLAGES.jets);
      return;
    }
    if (f.eclat) this.eclater(f);
    if (f.charge > 0) this.choquer(f, cible, n);
    const force = m * (f.tireur ? REGLAGES.tireurEnMelee : 1) * (this.dansLaBreche(f) ? REGLAGES.gravats : 1);
    const engages = Math.min(n, this.place(cible) * (n / Math.max(n, this.presse[cible.id]!)));
    this.blesser(cible, engages * this.parCoup(f, cible) * force);
    // Ceux qui n'ont pas de place font face aux autres assaillants.
    let reste = n - engages;
    for (const e of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (reste <= 0.5) break;
      if (!e.active || e.id === cible.id || e.cible !== f.id || e.etat !== 'melee' || !this.auContact(e, f)) continue;
      const k = Math.min(reste, this.place(e));
      this.blesser(e, k * this.parCoup(f, e) * force);
      reste -= k;
    }
    if (reste > 0.5) this.deborder(f, cible, reste, m);
  }

  private dansLaBreche(f: Formation): boolean {
    const mur = this.murs[(1 - f.camp) as 0 | 1];
    return !!mur && !mur.debout && Math.abs(f.y - Y_MUR[mur.camp]) < REGLAGES.gravatsRayon;
  }

  /**
   * Une grande troupe n'est jamais clouée tout entière par une petite : les tireurs libres
   * continuent de tirer, les fantassins sans place débordent sur les ennemis voisins.
   * C'est ce qui rend l'issue indépendante du découpage en garnisons.
   */
  private deborder(f: Formation, cible: Formation, reste: number, m: number): void {
    let choix: Formation | null = null, max = 0;
    for (const e of this.parCamp[(1 - f.camp) as 0 | 1]) {
      if (!e.active || e.id === cible.id || !this.atteignable(f, e) || (!f.tireur && this.separes(f, e))) continue;
      if (this.distance(f, e) > (f.tireur ? this.porteeDe(f) : REGLAGES.debord)) continue;
      const note = this.note(f, e);
      if (note > max) { max = note; choix = e; }
    }
    if (!choix) return;
    const k = Math.min(reste, f.tireur ? REGLAGES.frontTir * this.nombre(choix) + 10 : this.place(choix));
    this.blesser(choix, k * this.parCoup(f, choix) * m * (f.tireur ? REGLAGES.tir : 1));
  }

  private choquer(f: Formation, c: Formation, n: number): void {
    f.charge = 0;
    const choc = REGLAGES.chocParUnite[f.unite];
    if (!choc) return;
    this.blesser(c, Math.min(n, this.place(c)) * this.parCoup(f, c) * choc);
    // Des lances pointées brisent une charge de cavalerie.
    if (f.unite === 'cavalier' && c.unite === 'lancier' && !c.etourdi) this.blesser(f, Math.min(this.nombre(c), this.place(f)) * this.parCoup(c, f) * 1.5);
    this.faits.push({ type: 'choc', id: f.id });
  }
  private eclater(f: Formation): void {
    f.eclat = false;
    for (const e of this.formations) if (e.active && e.camp !== f.camp && this.distance(f, e) < REGLAGES.eclatRayon) e.etourdi = Math.max(e.etourdi, REGLAGES.eclatSec);
    this.faits.push({ type: 'eclat', id: f.id });
  }
  private blesser(c: Formation, d: number): void {
    if (!(d > 0)) return;
    this.degats[c.id]! += d;
    c.touchee = 0.5;
  }

  private appliquer(): void {
    this.frappeursMur = [0, 0];
    for (const f of this.formations) {
      if (!f.active) continue;
      if (f.etat === 'mur' && !f.tireur) this.frappeursMur[f.camp] += this.nombre(f);
      f.pv -= this.degats[f.id]!;
      if (f.pv <= 0.02 * f.pvSoldat) {
        f.pv = 0;
        f.active = false;
        f.etat = 'battue';
        this.faits.push(f.heros ? { type: 'heros', id: f.id } : { type: 'battue', id: f.id });
      } else if (!f.heros && f.pv < REGLAGES.deroute * f.pvSoldat * f.effectif0) {
        f.active = false;
        f.etat = 'deroute';
        this.faits.push({ type: 'deroute', id: f.id });
      }
    }
    for (const mur of this.murs) {
      if (!mur?.debout) continue;
      mur.touche = Math.max(0, mur.touche - DT);
      if (mur.pv > 0) continue;
      mur.pv = 0;
      mur.debout = false;
      this.alerte[mur.camp] = true;
      for (const f of this.formations) {
        if (f.camp === mur.camp && f.surMur) { f.surMur = false; f.etourdi = Math.max(f.etourdi, 1.5); }
        if (f.consigne.type === 'attaquer' || f.consigne.type === 'auto') f.viseMur = false;
      }
      this.faits.push({ type: 'breche', camp: mur.camp });
    }
  }

  // ── Fin ──

  private verifierFin(): void {
    const nous = this.valides(0);
    const dehors = this.setup.pillage && this.murs[1]?.debout
      ? this.quelquun(1, (f) => !f.heros && f.dehors)
      : this.valides(1) > 0;
    if (!nous) this.fini = this.resultat(false, false);
    else if (!dehors) this.fini = this.resultat(true, false);
    else if (this.pas > 0 && !this.quelquun(0, (f) => !(f.consigne.type === 'repli' && f.y >= PROFONDEUR - 0.3))) this.fini = this.resultat(false, true);
    else if (this.temps >= DUREE_MAX) this.fini = this.resultat(this.attaquant === 1, false);
  }

  /** Retraite immédiate, décidée par le joueur : l'arrière-garde y laisse des hommes si l'ennemi est au contact. */
  retraite(): BattleResult {
    if (this.fini) return this.fini;
    for (const f of this.formations) if (f.camp === 0 && f.active && f.etat === 'melee') f.pv *= 0.9;
    return (this.fini = this.resultat(false, true));
  }
  /** Triche : l'ennemi se rend. */
  victoire(): BattleResult {
    if (this.fini) return this.fini;
    for (const f of this.formations) if (f.camp === 1) { f.active = false; f.pv = 0; f.etat = 'battue'; }
    return (this.fini = this.resultat(true, false));
  }
  /** Finit la bataille d'une traite, l'IA dirigeant les deux camps. */
  terminer(): BattleResult {
    this.autoJoueur = true;
    for (const f of this.formations) if (f.camp === 0 && f.active && f.consigne.type !== 'auto') { f.consigne = { type: 'auto' }; f.cible = -1; }
    while (!this.fini) {
      this.avancer();
      this.faits.length = 0;
    }
    return this.fini;
  }

  private resultat(victory: boolean, retreated: boolean): BattleResult {
    const pertes = this.setup.player.map((a) => a.troops.map(() => 0));
    const ennemies: Troops = UNIT_IDS.map(() => 0);
    let heroDown = false;
    for (const f of this.formations) {
      const u = UNIT_IDS.indexOf(f.unite);
      if (f.heros) {
        // Le dernier debout d'une armée écrasée ne s'en sort pas indemne : blessé, jamais tué.
        if (f.camp === 0) heroDown ||= !f.active || (!victory && !retreated && !this.quelquun(0, (a) => !a.heros));
        continue;
      }
      // Les ennemis dispersés ne reviendront pas ; les nôtres rentrent au camp.
      const perdus = f.camp === 1 && f.etat === 'deroute' ? f.effectif0 : f.effectif0 - this.effectif(f);
      if (f.camp === 1) ennemies[u]! += perdus;
      else repartir(perdus, f).forEach((n, k) => { pertes[f.parts[k]!.armee]![u]! += n; });
    }
    return { victory, retreated, playerLosses: pertes, enemyLosses: ennemies, heroDown, durationSec: Math.round(this.temps) };
  }
}

/** Pertes rendues à chaque garnison au prorata, sans dépasser ce qu'elle a envoyé. */
function repartir(perdus: number, f: Formation): number[] {
  if (f.parts.length === 1) return [perdus];
  const exact = f.parts.map((p) => (perdus * p.n) / f.effectif0);
  const base = exact.map(Math.floor);
  let reste = perdus - base.reduce((s, n) => s + n, 0);
  const ordre = exact.map((v, i) => i).sort((a, b) => (exact[b]! - base[b]!) - (exact[a]! - base[a]!) || a - b);
  for (const i of ordre) if (reste > 0 && base[i]! < f.parts[i]!.n) { base[i]!++; reste--; }
  return base;
}
