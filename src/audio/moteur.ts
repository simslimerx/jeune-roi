/**
 * Moteur en direct. Rien n'est créé avant `unlock()` ; sans Web Audio (Node, vieux navigateur),
 * tous les appels sont sans effet.
 */
import type { AudioApi, Rng, SfxName } from '../contracts';
import { creerAlea } from './alea';
import { LimiteurDebit, REGLES } from './debit';
import { jouerEffet } from './effets';
import { Couche, Graphe } from './graphe';
import { cleHumeur, type Humeur } from './humeurs';
import { Pupitre } from './pupitre';

/** Battement du planificateur, et avance prise sur l'horloge audio (absorbe les à-coups du jeu). */
const BATTEMENT_MS = 100;
const AVANCE = 0.35;
const GESTES = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/** Un curseur de volume se règle à l'oreille : la courbe suit la perception. */
export function courbeVolume(v: number): number {
  const x = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  return x ** 1.6;
}

type FabriqueContexte = new (options?: AudioContextOptions) => AudioContext;

function trouverFabrique(): FabriqueContexte | null {
  const g = globalThis as { AudioContext?: FabriqueContexte; webkitAudioContext?: FabriqueContexte };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

export class MoteurAudio implements AudioApi {
  private ctx: AudioContext | null = null;
  private graphe: Graphe | null = null;
  private pupitreEffets: Pupitre | null = null;
  private sortieBruitages: GainNode | null = null;
  private couches: Couche[] = [];
  private minuteur: ReturnType<typeof setInterval> | null = null;
  private mise: ReturnType<typeof setTimeout> | null = null;
  private humeur: Humeur = { kind: 'silence' };
  private humeurJouee = 'silence';
  private volMusique = 0.7;
  private volEffets = 0.8;
  private cache = false; // onglet caché : suspend() demandé
  private gestesArmes = false;
  private demarrage = 0;
  private graine = 0;
  private readonly debit = new LimiteurDebit();
  private rng: Rng = Math.random;
  /** Mesure du temps de calcul du planificateur (page de démonstration et preuves). */
  readonly mesure = { battements: 0, totalMs: 0, maxMs: 0 };

  unlock(): void {
    try {
      if (!this.ctx) this.creer();
      this.reveiller();
    } catch {
      /* le jeu continue sans son */
    }
  }

  private creer(): void {
    const Fabrique = trouverFabrique();
    if (!Fabrique) return;
    const ctx = new Fabrique({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.demarrage = Date.now();
    this.graine = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    this.rng = creerAlea(this.graine ^ 0x5f3759df);
    const g = (this.graphe = new Graphe(ctx));
    g.musique.viser(courbeVolume(this.volMusique), 0.01);
    g.effets.viser(courbeVolume(this.volEffets), 0.01);
    this.pupitreEffets = new Pupitre(g.banque, g.effets.sec, g.effets.envoi);
    this.sortieBruitages = ctx.createGain();
    this.pupitreEffets.sortir(this.sortieBruitages, 0, 0.18);
    ctx.onstatechange = () => {
      if (ctx.state === 'running') this.appliquer();
      else if (this.doitTourner()) this.armerGestes(); // appel téléphonique, verrouillage (iOS)...
    };
    // Safari iOS : un son vide joué dans le geste ouvre vraiment la sortie.
    const vide = ctx.createBufferSource();
    vide.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    vide.connect(ctx.destination);
    vide.start();
  }

  private doitTourner(): boolean {
    return !this.cache && (this.volMusique > 0 || this.volEffets > 0);
  }

  /** Met le contexte dans l'état voulu : en marche, ou suspendu (aucun calcul). */
  private reveiller(): void {
    const { ctx, graphe } = this;
    if (!ctx || !graphe) return;
    if (this.mise) clearTimeout(this.mise);
    this.mise = null;
    if (this.doitTourner()) {
      graphe.maitre.gain.cancelScheduledValues(ctx.currentTime);
      graphe.maitre.gain.setTargetAtTime(1, ctx.currentTime, 0.03);
      if (ctx.state !== 'running') {
        this.armerGestes();
        ctx.resume().catch(() => {});
      }
      this.appliquer();
    } else {
      this.arreterMinuteur();
      // Court fondu, puis arrêt complet du calcul audio.
      graphe.maitre.gain.cancelScheduledValues(ctx.currentTime);
      graphe.maitre.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      this.mise = setTimeout(() => {
        this.mise = null;
        if (!this.doitTourner()) ctx.suspend().catch(() => {});
      }, 70);
    }
  }

  /**
   * Certains navigateurs refusent le premier geste (un simple appui tactile ne compte pas toujours) ou
   * coupent le son plus tard : on réessaie alors à chaque geste, jusqu'à ce que le contexte tourne.
   */
  private armerGestes(): void {
    if (this.gestesArmes || typeof document === 'undefined') return;
    this.gestesArmes = true;
    const essai = () => {
      const ctx = this.ctx;
      if (ctx && ctx.state !== 'running' && this.doitTourner()) {
        this.demarrage = Date.now();
        ctx.resume().catch(() => {});
        return;
      }
      for (const g of GESTES) document.removeEventListener(g, essai, true);
      this.gestesArmes = false;
    };
    for (const g of GESTES) document.addEventListener(g, essai, { capture: true, passive: true });
  }

  setMusicVolume(v: number): void {
    const avant = this.volMusique;
    this.volMusique = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    if (!this.ctx || !this.graphe || avant === this.volMusique) return;
    this.graphe.musique.viser(courbeVolume(this.volMusique), 0.04);
    this.reveiller();
  }

  setSfxVolume(v: number): void {
    const avant = this.volEffets;
    this.volEffets = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    if (!this.ctx || !this.graphe || avant === this.volEffets) return;
    this.graphe.effets.viser(courbeVolume(this.volEffets), 0.02);
    this.reveiller();
  }

  setMood(mood: Humeur): void {
    this.humeur = mood;
    this.appliquer();
  }

  /** Rapproche ce qui joue de ce qui est demandé (humeur, volume). */
  private appliquer(): void {
    const { ctx, graphe } = this;
    if (!ctx || !graphe || this.cache) return;
    const voulue: Humeur = this.volMusique > 0 ? this.humeur : { kind: 'silence' };
    const cle = cleHumeur(voulue);
    if (cle !== this.humeurJouee) {
      const vite = this.volMusique === 0 ? 0.3 : voulue.kind === 'bataille' || voulue.kind === 'couronnement' ? 1.4 : 4;
      const t = ctx.currentTime;
      const suivaitQuelqueChose = this.couches.length > 0;
      for (const c of this.couches) c.sortir(t, vite);
      // Changements d'humeur en rafale : on ne garde que les deux couches les plus récentes.
      while (this.couches.length > 2) this.couches.shift()!.demonter();
      if (voulue.kind !== 'silence') {
        const attente = suivaitQuelqueChose ? vite * 0.45 : 0.05;
        this.graine = (this.graine + 0x9e3779b9) >>> 0;
        this.couches.push(new Couche(graphe, voulue, this.graine, t + attente, Math.min(vite, 2.5)));
      }
      this.humeurJouee = cle;
    }
    if (this.couches.length > 0) this.lancerMinuteur();
  }

  private lancerMinuteur(): void {
    if (this.minuteur !== null) return;
    this.minuteur = setInterval(() => this.battre(), BATTEMENT_MS);
    this.battre();
  }

  private arreterMinuteur(): void {
    if (this.minuteur !== null) clearInterval(this.minuteur);
    this.minuteur = null;
  }

  private battre(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const debut = performance.now();
    const t = ctx.currentTime;
    this.couches = this.couches.filter((c) => {
      if (t < c.finie) return true;
      c.demonter();
      return false;
    });
    for (const c of this.couches) c.avancer(t, t + AVANCE);
    if (this.couches.length === 0) this.arreterMinuteur();
    const ms = performance.now() - debut;
    this.mesure.battements++;
    this.mesure.totalMs += ms;
    this.mesure.maxMs = Math.max(this.mesure.maxMs, ms);
  }

  sfx(name: SfxName): void {
    const { ctx, graphe, pupitreEffets, sortieBruitages } = this;
    if (!ctx || !graphe || !pupitreEffets || !sortieBruitages || this.cache || this.volEffets === 0) return;
    // Contexte pas encore ouvert : on n'accepte que le son du geste qui l'ouvre, sans rien empiler.
    if (ctx.state !== 'running' && Date.now() - this.demarrage > 400) return;
    const d = this.debit.demander(name, performance.now() / 1000);
    if (!d) return;
    try {
      jouerEffet(pupitreEffets, sortieBruitages, d.nom, ctx.currentTime + 0.012, d.force, this.rng);
      const { efface, duree } = REGLES[d.nom];
      if (efface && this.volMusique > 0) {
        const plein = courbeVolume(this.volMusique);
        graphe.musique.viser(plein * (1 - efface), 0.06);
        graphe.musique.viser(plein, 0.5, ctx.currentTime + duree * 0.75, false);
      }
    } catch {
      /* un effet manqué ne doit jamais gêner le jeu */
    }
  }

  suspend(): void {
    this.cache = true;
    this.reveiller();
  }

  resume(): void {
    this.cache = false;
    this.reveiller();
  }

  /** État interne, pour la page de démonstration et les preuves. */
  diagnostic(): { etat: string; temps: number; couches: number; voix: number; minuteur: boolean; ctx: AudioContext | null; graphe: Graphe | null } {
    return {
      etat: this.ctx?.state ?? 'absent',
      temps: this.ctx?.currentTime ?? 0,
      couches: this.couches.length,
      voix: this.couches.reduce((n, c) => n + c.pupitre.voix, this.pupitreEffets?.voix ?? 0),
      minuteur: this.minuteur !== null,
      ctx: this.ctx,
      graphe: this.graphe,
    };
  }
}
