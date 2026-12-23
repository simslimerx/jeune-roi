/**
 * Achat de cases : une à une, zone glissée, pinceau, « tout ce que je peux ici ».
 * Sans rangée d'outils (`discret`), c'est la proposition qui suit un appui ordinaire.
 *
 * Calques : 0 vert = achetable, 1 ambre = trop cher, 2 = choisi, 3 rouge = refusé.
 */
import { Deposit } from '../../contracts';
import type { FailReason, PurchaseQuote } from '../../contracts';
import { nomGisement, nomRessource, texteTerrain } from '../../data';
import { boutonIcone, bouton, ecrire, h, icone, trace } from '../dom';
import type { Contexte, Outil } from '../contexte';
import { complet, debit, duree } from '../format';
import { jouerSon } from '../sons';
import { RAISONS_LOT, T } from '../textes.fr';
import { caseDe, cheminVers, frontiere, possedee, rectVisible, revelee, xDe, yDe } from './cases';

export type ModeAchat = 'clic' | 'zone' | 'pinceau' | 'tout';
const MODES: ModeAchat[] = ['clic', 'zone', 'pinceau', 'tout'];
const ICONES: Record<Exclude<ModeAchat, 'clic'>, string> = { zone: 'zone', pinceau: 'pinceau', tout: 'pillage' };

const VERT = 0x58d05a, AMBRE = 0xf0b030, CHOIX = 0x2fe04a, ROUGE = 0xe8402c;

/** Retenus d'une ouverture à l'autre. */
let dernierMode: ModeAchat = 'clic';
let taille = 3;

export class OutilAchat implements Outil {
  readonly nom: 'achat' | 'case';
  private mode: ModeAchat;
  private choix = new Set<number>();
  /** Cases de la zone cachées par le brouillard : comptées, jamais proposées. */
  private cachees = 0;
  private devis: PurchaseQuote | null = null;
  private depart: { x: number; y: number } | null = null;
  private precedent: { x: number; y: number } | null = null;
  private attente = 0;
  private dernierCalcul = 0;
  private visee = -1;
  private readonly rangee: HTMLElement;
  private readonly boutons = new Map<ModeAchat, HTMLButtonElement>();
  private readonly reglage: HTMLElement;
  private readonly eTaille = h('span', 'pinceau-taille');

  constructor(private readonly c: Contexte, private readonly discret = false) {
    this.nom = discret ? 'case' : 'achat';
    this.mode = discret ? 'clic' : dernierMode;
    for (const m of MODES) {
      const b = bouton('outil', () => this.changer(m), m === 'clic' ? trace('plus') : icone(ICONES[m], T.outils[m]), h('span', '', T.outils[m]));
      b.dataset.outil = m;
      this.boutons.set(m, b);
    }
    this.reglage = h('div', 'pinceau',
      boutonIcone('rond', T.moins, () => this.changerTaille(-1), trace('moins')), this.eTaille,
      boutonIcone('rond', T.plus, () => this.changerTaille(1), trace('plus')));
    this.rangee = h('div', '', h('div', 'outils', ...this.boutons.values(), boutonIcone('rond outil-fermer', T.fermer, () => c.prendreOutil(null), trace('croix'))), this.reglage);
    if (discret) return;
    this.appliquerMode();
    this.surligner();
  }

  // ── Modes ──

  private get tailleMax(): number {
    return Math.max(1, Math.round(this.c.sim.data.balance.brushBase + this.c.sim.effectSum('brushSize')));
  }
  changer(m: ModeAchat): void {
    dernierMode = this.mode = m;
    this.vider();
    this.appliquerMode();
  }
  touche(n: number): void { if (MODES[n - 1] && !this.discret) this.changer(MODES[n - 1]!); }
  private changerTaille(d: number): void {
    taille = Math.max(1, Math.min(this.tailleMax, taille + d));
    this.afficherTaille();
  }
  private afficherTaille(): void {
    taille = Math.min(taille, this.tailleMax);
    ecrire(this.eTaille, T.taillePinceau(taille));
    const [a, b] = this.reglage.querySelectorAll('button');
    a!.disabled = taille <= 1;
    b!.disabled = taille >= this.tailleMax;
  }
  private appliquerMode(): void {
    for (const [m, b] of this.boutons) b.setAttribute('aria-pressed', String(m === this.mode));
    this.reglage.hidden = this.mode !== 'pinceau';
    this.afficherTaille();
    this.c.vue.setDragMode(this.mode === 'zone' || this.mode === 'pinceau' ? 'paint' : 'pan');
    if (this.mode === 'tout') this.toutIci();
    else this.afficher();
  }

  // ── Choix des cases ──

  private ajouter(x: number, y: number): void {
    const i = caseDe(x, y);
    if (possedee(this.c, i) || this.choix.has(i)) return;
    if (revelee(this.c, i)) this.choix.add(i);
    else this.cachees++;
  }
  private rectangle(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(699, Math.max(y0, y1)); y++) {
      for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(699, Math.max(x0, x1)); x++) this.ajouter(x, y);
    }
  }
  private tamponner(x: number, y: number): void {
    const a = x - ((taille - 1) >> 1), b = y - ((taille - 1) >> 1);
    this.rectangle(a, b, a + taille - 1, b + taille - 1);
  }

  toucher(tile: number, x: number, y: number): void {
    if (this.mode === 'pinceau') {
      this.tamponner(x, y);
      this.calculer();
      return;
    }
    if (this.mode === 'tout') return this.toutIci();
    if (this.mode === 'clic' && tile === this.visee && this.devis?.affordable && this.devis.tiles.length) return this.acheter();
    // Un appui ordinaire ailleurs que sur une case à vendre suit son cours normal.
    if (this.discret && (possedee(this.c, tile) || !revelee(this.c, tile) || this.c.monde.siteAt[tile]! >= 0)) {
      this.c.prendreOutil(null);
      // Une pose interrompue peut avoir repris la main.
      if (this.c.outil) this.c.outil.toucher(tile, x, y);
      else this.c.toucherCarte(tile);
      return;
    }
    this.viser(tile);
  }

  /** Vise une case ; si elle ne touche pas le domaine, propose aussi le chemin qui y mène. */
  viser(tile: number): void {
    this.vider(false);
    this.visee = tile;
    if (!revelee(this.c, tile)) this.cachees = 1;
    else for (const i of cheminVers(this.c, tile) ?? [tile]) this.choix.add(i);
    this.calculer();
  }

  peindre(phase: 'debut' | 'suite' | 'fin', x: number, y: number, annule: boolean): void {
    if (phase === 'debut') {
      this.depart = this.precedent = { x, y };
      if (this.mode === 'zone') this.vider(false);
    }
    if (annule) {
      this.vider();
      return;
    }
    if (!this.depart) return;
    if (this.mode === 'zone') {
      this.choix.clear();
      this.cachees = 0;
      this.rectangle(this.depart.x, this.depart.y, x, y);
    } else {
      // Entre deux positions du doigt, on remplit la ligne.
      const p = this.precedent!;
      const n = Math.max(1, Math.abs(x - p.x), Math.abs(y - p.y));
      for (let k = 0; k <= n; k++) this.tamponner(Math.round(p.x + ((x - p.x) * k) / n), Math.round(p.y + ((y - p.y) * k) / n));
      this.precedent = { x, y };
    }
    if (phase === 'fin') {
      this.depart = null;
      this.calculer();
    } else if (!this.attente) this.attente = requestAnimationFrame(() => { this.attente = 0; this.calculer(); });
  }

  private toutIci(): void {
    this.choix.clear();
    this.cachees = 0;
    const r = rectVisible(this.c, 0);
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        const i = caseDe(x, y);
        if (revelee(this.c, i) && !possedee(this.c, i)) this.choix.add(i);
      }
    }
    this.calculer();
  }

  private vider(afficher = true): void {
    this.choix.clear();
    this.cachees = 0;
    this.devis = null;
    this.visee = -1;
    this.c.vue.setOverlay(2, null);
    this.c.vue.setOverlay(3, null);
    if (!this.discret) this.surligner();
    if (afficher) this.afficher();
  }

  // ── Devis ──

  private calculer(): void {
    this.dernierCalcul = performance.now();
    this.devis = this.choix.size ? this.c.sim.quoteTiles(Int32Array.from(this.choix), this.mode === 'tout') : null;
    const d = this.devis;
    const { vue } = this.c;
    if (!this.discret) this.surligner();
    vue.setOverlay(2, d?.tiles.length ? d.tiles : null, d?.affordable ? CHOIX : AMBRE, 0.52);
    if (d && d.tiles.length < this.choix.size && this.mode !== 'tout') {
      const bons = new Set(d.tiles);
      vue.setOverlay(3, [...this.choix].filter((i) => !bons.has(i)), ROUGE, 0.45);
    } else vue.setOverlay(3, null);
    this.afficher();
  }

  private lignesRefus(d: PurchaseQuote): { texte: string; genre: 'refus' }[] {
    const l: { texte: string; genre: 'refus' }[] = [];
    for (const [r, n] of Object.entries(d.rejected) as [FailReason, number][]) {
      const raison = RAISONS_LOT[r];
      // « Tout ici » ratisse large : seuls les vrais blocages intéressent le joueur.
      if (!raison || (this.mode === 'tout' && r !== 'debit' && r !== 'population' && r !== 'garde')) continue;
      l.push({ texte: T.refus(complet(n), n, raison), genre: 'refus' });
      if (r === 'debit') {
        const flux = this.c.sim.flows();
        for (const f of d.missingFlows) {
          const libre = flux[f.res]!.free;
          l.push({ texte: T.besoinDebit(debit(f.perMin + libre), nomRessource(f.res).toLowerCase(), debit(libre)), genre: 'refus' });
        }
      }
      if (r === 'population') l.push({ texte: T.besoinPopulation(complet(this.c.sim.kingdomSize().tiles.max)), genre: 'refus' });
    }
    if (this.cachees && this.mode !== 'tout') l.push({ texte: T.refusBrouillard(complet(this.cachees), this.cachees), genre: 'refus' });
    return l;
  }

  private afficher(): void {
    const { bandeau, sim, monde } = this.c;
    const rangee = this.discret ? null : this.rangee;
    const d = this.devis;
    const annuler = { nom: T.annuler, id: 'annuler', faire: () => (this.discret ? this.c.prendreOutil(null) : this.vider()) };
    if (!d || !d.tiles.length) {
      const vide = this.choix.size > 0 || this.cachees > 0;
      bandeau.montrer({
        titre: vide ? (this.mode === 'tout' && (d?.rejected.or ?? 0) > 0 ? T.rienPourLOr : T.rienIci) : T.achat,
        lignes: vide ? (d ? this.lignesRefus(d) : [{ texte: T.brouillard, genre: 'refus' }]) : [{ texte: T.aideOutil[this.mode], genre: 'doux' }],
        actions: vide && this.mode !== 'tout' ? [annuler] : [],
      }, rangee);
      return;
    }
    const n = d.tiles.length;
    const lignes: { texte: string; genre?: 'refus' | 'bon' | 'doux' }[] = [];
    let titre: string = T.nCases(complet(n), n);
    if (this.visee >= 0) {
      const t = texteTerrain(monde.terrain[this.visee]!).nom;
      titre = n > 1 ? T.cheminJusqua(t, n - 1) : T.caseSeule(t);
      const g = monde.deposit[this.visee]!;
      if (g !== Deposit.Aucun) lignes.push({ texte: nomGisement(g), genre: 'bon' });
    }
    lignes.push(...this.lignesRefus(d));
    const principale = { nom: T.acheter as string, id: 'acheter', genre: 'or' as const, faire: () => this.acheter(), inactif: false };
    if (!d.affordable) {
      const manque = d.totalCost - sim.state.gold;
      const rythme = sim.goldRate().total;
      lignes.unshift({ texte: T.manqueOr(complet(Math.ceil(manque))) + (rythme > 0 ? `, ${T.dansTemps(duree((manque * 60) / rythme))}` : ''), genre: 'refus' });
      const partiel = n > 1 ? sim.quoteTiles(d.tiles, true) : null;
      if (partiel?.tiles.length) {
        principale.nom = T.acheterPartie(T.nCases(complet(partiel.tiles.length), partiel.tiles.length), complet(partiel.totalCost));
        principale.faire = () => this.acheter(partiel);
      } else principale.inactif = true;
    }
    bandeau.montrer({ titre, prix: T.prix(complet(d.totalCost)), cher: !d.affordable, lignes, actions: this.mode === 'tout' ? [principale] : [annuler, principale] }, rangee);
  }

  private acheter(d: PurchaseQuote | null = this.devis): void {
    if (!d?.tiles.length) return;
    const r = this.c.sim.buyTiles(d.tiles);
    if (!r.ok) {
      jouerSon('erreur');
      this.calculer();
      return;
    }
    jouerSon(r.bought > 1 ? 'achat-lot' : 'achat');
    if (r.bought > 1) this.c.toasts.montrer({ texte: T.achatFait(complet(r.bought), r.bought, complet(r.cost)), image: 'i.zone', duree: 1800 });
    if (this.discret) {
      this.c.prendreOutil(null);
      return;
    }
    this.vider(this.mode !== 'tout');
    if (this.mode === 'tout') this.toutIci();
  }

  // ── Suivi ──

  private surligner(): void {
    // Pendant un choix, seul le choix se voit.
    if (this.choix.size || this.depart) {
      this.c.vue.setOverlay(0, null);
      this.c.vue.setOverlay(1, null);
      return;
    }
    const f = frontiere(this.c);
    this.c.vue.setOverlay(0, f.achetables, VERT, 0.38);
    this.c.vue.setOverlay(1, f.cheres, AMBRE, 0.3);
  }
  tic({ camera, jeu }: { camera: boolean; jeu: boolean }): void {
    if (this.depart) return;
    const vieux = performance.now() - this.dernierCalcul > 900;
    if (!this.discret && (camera || jeu || vieux)) this.surligner();
    if (this.mode === 'tout' && (camera || jeu || vieux)) this.toutIci();
    else if (this.choix.size && (jeu || (vieux && !this.devis?.affordable && this.choix.size < 5000))) this.calculer();
  }
  fermer(): void {
    if (this.attente) cancelAnimationFrame(this.attente);
    for (let k = 0; k < 4; k++) this.c.vue.setOverlay(k, null);
    this.c.vue.setDragMode('pan');
    this.c.bandeau.cacher();
  }
}

/** Milieu d'une case, pour l'accroche du tutoriel. */
export const centreCase = (c: Contexte, i: number): { x: number; y: number } => c.vue.tileToScreen(xDe(i) + 0.5, yDe(i) + 0.5);
