/**
 * Tracés au doigt : routes et remparts.
 *   ligne   glisser le doigt, le tracé suit en escalier (les cases se touchent par un côté) ;
 *           revenir sur ses pas l'efface
 *   relier  toucher un départ puis une arrivée (routes)
 *   tout    « Relier tout » (routes) : chaque liaison proposée, son prix, et ce que l'or permet
 *   retirer passer sur une route pour l'enlever
 * Calques : 0 ambre = pas encore relié, 2 vert = à poser, 3 rouge = à retirer.
 */
import { MAP_SIZE, TileFlag } from '../../contracts';
import { nomRessource, texteNiveauRempart, texteRoute } from '../../data';
import type { Action } from '../bandeau';
import { bouton, boutonIcone, h, icone, trace } from '../dom';
import type { Contexte, Outil } from '../contexte';
import { complet, debit } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';
import { caseDe, possedee, xDe, yDe } from './cases';
import { escalier } from './lignes';

export type GenreTrace = 'route' | 'rempart';
type Mode = 'ligne' | 'relier' | 'tout' | 'retirer';
const MODES: Record<GenreTrace, Mode[]> = { route: ['ligne', 'relier', 'tout', 'retirer'], rempart: ['ligne'] };
const ICONES: Record<Mode, string> = { ligne: 'pinceau', relier: 'route', tout: 'valider', retirer: 'demolir' };
const VERT = 0x2fe04a, AMBRE = 0xf0b030, ROUGE = 0xe8402c;
const niveauChoisi: Record<GenreTrace, number> = { route: 1, rempart: 1 };

export class OutilTrace implements Outil {
  readonly nom = 'trace';
  private mode: Mode = 'ligne';
  private cases: number[] = [];
  private fin: { x: number; y: number } | null = null;
  private depart = -1;
  /** Refus du dernier geste, en clair. */
  private refus = '';
  private propositions: ReturnType<Contexte['sim']['proposeLinks']> | null = null;
  private readonly boutons = new Map<Mode, HTMLButtonElement>();
  private readonly rangee: HTMLElement;
  private readonly liste = h('div', 'liste-liens');
  private listeFaite: unknown = null;
  private dernier = 0;

  constructor(private readonly c: Contexte, readonly genre: GenreTrace) {
    const modes = MODES[genre];
    for (const m of modes) {
      const b = bouton('outil', () => this.changer(m), icone(ICONES[m], T.outilsTrace[m]), h('span', '', T.outilsTrace[m]));
      b.dataset.outil = m;
      this.boutons.set(m, b);
    }
    const max = this.niveauMax;
    niveauChoisi[genre] = Math.max(1, Math.min(max, niveauChoisi[genre]));
    const niveaux = h('div', 'segments');
    for (let n = 1; n <= max; n++) {
      const b = bouton('segment', () => {
        niveauChoisi[genre] = n;
        for (const x of niveaux.children) x.setAttribute('aria-pressed', String(x === b));
        this.propositions = null;
        this.recalculer();
      }, this.nomNiveau(n));
      b.setAttribute('aria-pressed', String(niveauChoisi[genre] === n));
      b.dataset.niveau = String(n);
      niveaux.append(b);
    }
    this.rangee = h('div', '',
      h('div', 'outils', ...(modes.length > 1 ? this.boutons.values() : [h('strong', 'outils-titre', T.fonctions.remparts)]),
        boutonIcone('rond outil-fermer', T.fermer, () => c.prendreOutil(null), trace('croix'))),
      max > 1 ? h('div', 'niveaux-trace', niveaux) : null, this.liste);
    this.appliquer();
  }
  private get niveau(): number { return niveauChoisi[this.genre]; }
  private get niveauMax(): number { return Math.max(1, this.genre === 'route' ? this.c.sim.maxRoadLevel() : this.c.sim.maxWallLevel()); }
  private nomNiveau(n: number): string {
    const { balance, buildings } = this.c.sim.data;
    if (this.genre === 'route') return texteRoute(balance.roadLevels[n - 1]!.key).nom;
    return texteNiveauRempart(buildings.find((d) => d.wall === 'mur')!.levelDefs![n - 1]!.key).nom;
  }

  private changer(m: Mode): void {
    this.mode = m;
    this.vider();
    this.appliquer();
  }
  touche(n: number): void {
    const m = MODES[this.genre][n - 1];
    if (m) this.changer(m);
  }
  private appliquer(): void {
    for (const [m, b] of this.boutons) b.setAttribute('aria-pressed', String(m === this.mode));
    this.c.vue.setDragMode(this.mode === 'ligne' || this.mode === 'retirer' ? 'paint' : 'pan');
    this.montrerNonRelies();
    this.recalculer();
  }
  private vider(): void {
    this.cases = [];
    this.fin = null;
    this.depart = -1;
    this.refus = '';
    this.propositions = null;
  }

  // ── Gestes ──

  peindre(phase: 'debut' | 'suite' | 'fin', x: number, y: number, annule: boolean): void {
    if (annule) this.vider();
    else {
      // Un nouveau trait qui part du bout du précédent le prolonge.
      const suite = this.fin !== null && (phase !== 'debut' || Math.abs(this.fin.x - x) + Math.abs(this.fin.y - y) <= 1);
      if (suite) this.avancer(x, y);
      else if (phase === 'debut') {
        this.vider();
        this.cases = [caseDe(x, y)];
      } else return;
      this.fin = { x, y };
    }
    this.recalculer();
  }
  private avancer(x: number, y: number): void {
    for (const [a, b] of escalier(this.fin!, { x, y })) {
      const i = caseDe(a, b);
      const deja = this.cases.indexOf(i);
      if (deja < 0) this.cases.push(i);
      else if (this.genre === 'route' && this.mode === 'ligne') this.cases.length = deja + 1;
    }
  }
  toucher(tile: number, x: number, y: number): void {
    this.refus = '';
    if (this.mode === 'tout') return;
    if (this.mode === 'relier') {
      if (!possedee(this.c, tile)) this.refus = RAISONS['non-possede'];
      else if (this.depart < 0 || this.cases.length) { this.cases = []; this.depart = tile; }
      else {
        const r = this.c.sim.routeRoad(this.depart, tile, this.niveau);
        if (!r) this.refus = T.pasDeRoute;
        else if (!r.tiles.length) { this.refus = T.dejaRelie; this.depart = -1; }
        else this.cases = [...r.tiles];
      }
    } else {
      this.cases = [tile];
      this.fin = { x, y };
    }
    this.recalculer();
  }

  // ── Devis ──

  private recalculer(): void {
    const { sim, vue, bandeau } = this.c;
    const annuler: Action = { nom: T.annuler, id: 'annuler', faire: () => { this.vider(); this.recalculer(); } };
    const lignes: { texte: string; genre?: 'refus' | 'bon' | 'doux' }[] = this.refus ? [{ texte: this.refus, genre: 'refus' }] : [];
    vue.setOverlay(2, null);
    vue.setOverlay(3, null);
    this.liste.hidden = this.mode !== 'tout';
    if (this.mode === 'tout') return this.relierTout();
    if (this.mode === 'retirer') {
      const l = this.cases.filter((i) => (sim.state.tileFlags[i]! & TileFlag.Road) !== 0 && sim.state.buildingAt[i]! < 0);
      vue.setOverlay(3, l.length ? l : null, ROUGE, 0.6);
      bandeau.montrer({
        titre: l.length ? T.retirerRoutes(complet(l.length), l.length) : T.fonctions.routes,
        lignes: [{ texte: l.length ? T.sansRemboursement : T.aideTrace.retirer, genre: 'doux' }],
        actions: l.length ? [annuler, { nom: T.retirer, id: 'retirer', genre: 'danger', faire: () => { sim.removeRoad(l); this.vider(); this.montrerNonRelies(); this.recalculer(); } }] : [],
      }, this.rangee);
      return;
    }

    const route = this.genre === 'route';
    const q = this.cases.length ? (route ? sim.quoteRoad(this.cases, this.niveau) : sim.quoteWall(this.cases, this.niveau)) : null;
    if (this.depart >= 0 && !this.cases.length) vue.setOverlay(2, [this.depart], VERT, 0.7);
    if (!q?.tiles.length) {
      if (this.cases.length) {
        vue.setOverlay(3, this.cases, ROUGE, 0.45);
        lignes.push({ texte: this.cases.some((i) => possedee(this.c, i)) ? T.rienATracer : RAISONS['non-possede'], genre: 'refus' });
      } else if (!lignes.length) lignes.push({ texte: this.mode === 'relier' ? (this.depart < 0 ? T.aideTrace.relier : T.aideTrace.arrivee) : route ? T.aideTrace.ligne : T.aideTrace.rempart, genre: 'doux' });
      bandeau.montrer({ titre: route ? T.fonctions.routes : T.fonctions.remparts, lignes, actions: this.cases.length ? [annuler] : [] }, this.rangee);
      return;
    }
    vue.setOverlay(2, q.tiles, q.affordable ? VERT : AMBRE, 0.6);
    const refusees = this.cases.filter((i) => !possedee(this.c, i));
    if (refusees.length) {
      vue.setOverlay(3, refusees, ROUGE, 0.5);
      lignes.push({ texte: T.refus(complet(refusees.length), refusees.length, T.horsDomaine), genre: 'refus' });
    }
    if ('bridges' in q && q.bridges) lignes.push({ texte: T.ponts(q.bridges), genre: 'doux' });
    if ('gates' in q && q.gates) lignes.push({ texte: T.portes(q.gates), genre: 'doux' });
    if ('missingFlows' in q) for (const f of q.missingFlows) lignes.push({ texte: T.debitInsuffisant(debit(f.perMin), nomRessource(f.res).toLowerCase()), genre: 'refus' });
    if (!q.affordable) lignes.push({ texte: T.manqueOr(complet(Math.ceil(q.totalCost - sim.state.gold))), genre: 'refus' });
    bandeau.montrer({
      titre: route ? T.casesRoute(complet(q.tiles.length), q.tiles.length) : T.casesRempart(complet(q.tiles.length), q.tiles.length),
      prix: T.prix(complet(q.totalCost)), cher: !q.affordable, lignes,
      actions: [annuler, { nom: T.construire, id: 'tracer', genre: 'or', inactif: !q.affordable, faire: () => this.poser(q.tiles) }],
    }, this.rangee);
  }

  private relierTout(): void {
    const { sim, vue, bandeau } = this.c;
    const p = (this.propositions ??= sim.proposeLinks(this.niveau, 60));
    // Du moins cher au plus cher : on garde tout ce que l'or permet.
    const infini = sim.state.cheat.infiniteGold;
    let n = 0, cout = 0;
    while (n < p.links.length && (infini || cout + p.links[n]!.cost <= sim.state.gold)) cout += p.links[n++]!.cost;
    const tuiles = (l: typeof p.links): number[] => l.flatMap((x) => [...x.tiles]);
    vue.setOverlay(2, tuiles(p.links.slice(0, n)), VERT, 0.6);
    vue.setOverlay(3, tuiles(p.links.slice(n)), AMBRE, 0.5);
    if (this.listeFaite !== p) {
      this.listeFaite = p;
      this.liste.replaceChildren(...p.links.map((x) => bouton('lien', () => {
        const i = x.tiles[x.tiles.length >> 1];
        if (i !== undefined) vue.setCamera(xDe(i) + 0.5, yDe(i) + 0.5, undefined, true);
      }, icone('route'), h('span', '', T.lienDetail(x.buildings, x.sites, x.tiles.length)), h('b', '', T.prix(complet(x.cost))))));
    }
    [...this.liste.children].forEach((e, i) => e.classList.toggle('cher', i >= n));
    if (!p.links.length) {
      const u = sim.unlinked();
      const reste = u.buildings.length + u.sites.length;
      bandeau.montrer({ titre: T.outilsTrace.tout, lignes: [{ texte: reste ? T.resteIsole(reste) : T.toutRelie, genre: reste ? 'refus' : 'bon' }], actions: [] }, this.rangee);
      return;
    }
    const tout = n === p.links.length;
    bandeau.montrer({
      titre: tout ? T.liaisons(n) : T.liaisonsPartie(n, p.links.length), prix: T.prix(complet(n ? cout : p.totalCost)), cher: n === 0,
      lignes: tout ? [] : [{ texte: T.resteARelier(complet(p.totalCost - cout)), genre: 'refus' }],
      actions: [{ nom: tout ? T.outilsTrace.tout : T.relierPossible, id: 'tracer', genre: 'or', inactif: n === 0, faire: () => this.poser(tuiles(p.links.slice(0, n))) }],
    }, this.rangee);
  }

  private poser(tiles: ArrayLike<number>): void {
    const { sim, toasts } = this.c;
    const r = this.genre === 'route' ? sim.buildRoad(tiles, this.niveau) : sim.buildWall(tiles, this.niveau);
    jouerSon(r.ok ? (this.genre === 'route' ? 'route' : 'construction') : 'erreur');
    if (!r.ok) return void toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
    this.vider();
    this.montrerNonRelies();
    this.recalculer();
  }

  private montrerNonRelies(): void {
    if (this.genre !== 'route') return;
    const { sim, monde, vue } = this.c;
    const u = sim.unlinked();
    vue.setOverlay(0, [...u.buildings.map((id) => sim.state.buildings.tile[id]!), ...u.sites.map((s) => monde.sites[s]!.y * MAP_SIZE + monde.sites[s]!.x)], AMBRE, 0.55);
  }
  tic({ jeu }: { camera: boolean; jeu: boolean }): void {
    if (!jeu && performance.now() - this.dernier < 900) return;
    this.dernier = performance.now();
    if (jeu) { this.propositions = null; this.montrerNonRelies(); }
    if (this.cases.length || this.mode === 'tout') this.recalculer();
  }
  fermer(): void {
    for (let k = 0; k < 4; k++) this.c.vue.setOverlay(k, null);
    this.c.vue.setDragMode('pan');
    this.c.bandeau.cacher();
  }
}
