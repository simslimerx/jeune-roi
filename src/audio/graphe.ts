/** Table de mixage : bus musique et effets, salle, limiteur. Sert en direct comme hors ligne. */
import { Banque } from './banque';
import { gainHumeur, creerCompositeur } from './composition';
import type { Humeur } from './humeurs';
import { Planificateur } from './planificateur';
import { Pupitre } from './pupitre';

/** Couple son direct / envoi vers la salle, réglé ensemble. */
export class Bus {
  readonly sec: GainNode;
  readonly envoi: GainNode;

  constructor(private readonly ctx: BaseAudioContext, sec: AudioNode, envoi: AudioNode, niveau: number) {
    this.sec = ctx.createGain();
    this.envoi = ctx.createGain();
    this.sec.gain.value = niveau;
    this.envoi.gain.value = niveau;
    this.sec.connect(sec);
    this.envoi.connect(envoi);
  }

  /** Va vers un niveau en douceur (constante de temps en secondes). */
  viser(niveau: number, constante: number, quand = this.ctx.currentTime, effacer = true): void {
    for (const p of [this.sec.gain, this.envoi.gain]) {
      if (effacer) p.cancelScheduledValues(quand);
      p.setTargetAtTime(niveau, quand, constante);
    }
  }

  debrancher(): void {
    this.sec.disconnect();
    this.envoi.disconnect();
  }
}

/** Droite jusqu'à 0,7 puis arrondi : le signal ne peut pas dépasser 0,95. */
function courbeDouce(): Float32Array<ArrayBuffer> {
  const n = 4097;
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    y[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  }
  return y;
}

export class Graphe {
  readonly banque: Banque;
  readonly musique: Bus;
  readonly effets: Bus;
  /** Dernier nœud avant la sortie, pour couper en douceur et pour mesurer. */
  readonly maitre: GainNode;

  /** `limiter = false` ne sert qu'aux mesures : on voit alors la marge réelle avant limiteur. */
  constructor(readonly ctx: BaseAudioContext, limiter = true) {
    this.banque = new Banque(ctx);
    this.maitre = ctx.createGain();
    const somme = ctx.createGain();
    if (limiter) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 6;
      comp.ratio.value = 12;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      // Les navigateurs ajoutent un gain de rattrapage (norme Web Audio) : on le retire ici.
      const rattrapage = ctx.createGain();
      rattrapage.gain.value = 0.5;
      const doux = ctx.createWaveShaper();
      doux.curve = courbeDouce();
      somme.connect(comp).connect(rattrapage).connect(this.maitre).connect(doux).connect(ctx.destination);
    } else {
      somme.connect(this.maitre).connect(ctx.destination);
    }
    const salle = ctx.createConvolver();
    salle.normalize = false;
    salle.buffer = this.banque.salle();
    const retour = ctx.createGain();
    retour.gain.value = 0.8;
    salle.connect(retour).connect(somme);
    this.musique = new Bus(ctx, somme, salle, 1);
    this.effets = new Bus(ctx, somme, salle, 1);
  }
}

/** Une humeur en train de jouer : sa partition, ses instruments et son fondu. */
export class Couche {
  readonly bus: Bus;
  readonly pupitre: Pupitre;
  private readonly plan: Planificateur | null;
  private readonly gain: number;
  /** Instant où la couche, en fondu de sortie, pourra être démontée. */
  finie = Infinity;

  constructor(graphe: Graphe, humeur: Humeur, graine: number, depart: number, fondu: number) {
    this.bus = new Bus(graphe.ctx, graphe.musique.sec, graphe.musique.envoi, 0);
    this.gain = gainHumeur(humeur);
    this.bus.viser(this.gain, Math.max(0.01, fondu / 3), depart);
    this.pupitre = new Pupitre(graphe.banque, this.bus.sec, this.bus.envoi);
    const c = creerCompositeur(humeur, graine);
    this.plan = c && new Planificateur(c, depart + 0.05);
  }

  /** Programme les notes jusqu'à `horizon`. */
  avancer(maintenant: number, horizon: number): void {
    if (!this.plan || this.finie !== Infinity) return;
    this.plan.recaler(maintenant, 0.25);
    for (const n of this.plan.prendre(horizon)) {
      // Une note un peu en retard part tout de suite plutôt que d'être tronquée à l'attaque.
      if (n.t < maintenant) n.t = maintenant + 0.005;
      this.pupitre.jouer(n);
    }
  }

  sortir(maintenant: number, fondu: number): void {
    const fin = maintenant + fondu * 1.6;
    if (fin >= this.finie) return; // déjà en train de sortir, et plus vite
    this.bus.viser(0, fondu / 4, maintenant);
    this.finie = fin;
  }

  demonter(): void {
    this.pupitre.arreter();
    this.bus.debrancher();
  }
}
