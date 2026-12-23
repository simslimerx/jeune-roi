/** Ouvrir une route maritime : choisir un bateau, toucher un port ou une rive découverte. */
import type { ShipId } from '../../contracts';
import { nomDeSite, texteBateau } from '../../data';
import { bouton, boutonIcone, h, image, trace } from '../dom';
import type { Contexte, Outil } from '../contexte';
import { complet, debit } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';
import { xDe, yDe } from './cases';

export class OutilMer implements Outil {
  readonly nom = 'mer';
  private bateau: ShipId;
  private cible = -1;
  private dernier = 0;
  private readonly rangee: HTMLElement;

  constructor(private readonly c: Contexte, private readonly port: number) {
    const { sim } = c;
    const flotte = sim.unlockedShips();
    this.bateau = flotte[0] ?? 'barque';
    const boutons = flotte.map((s) => {
      const b = bouton('outil', () => {
        this.bateau = s;
        for (const x of boutons) x.setAttribute('aria-pressed', String(x === b));
        this.afficher();
      }, image(`n.${s}`, texteBateau(s).nom), h('span', '', texteBateau(s).nom));
      b.setAttribute('aria-pressed', String(s === this.bateau));
      return b;
    });
    this.rangee = h('div', '', h('div', 'outils', ...boutons, boutonIcone('rond outil-fermer', T.fermer, () => c.prendreOutil(null), trace('croix'))));
    const t = sim.state.buildings.tile[port]!;
    // De la hauteur : l'autre rive est souvent loin.
    c.vue.setCamera(xDe(t) + 0.5, yDe(t) + 0.5, Math.min(9, c.vue.camera.zoom), true);
    this.afficher();
  }
  toucher(tile: number): void {
    this.cible = tile;
    this.afficher();
  }
  private afficher(): void {
    const { sim, vue, bandeau, monde } = this.c;
    const q = this.cible >= 0 ? sim.quoteSeaRoute(this.port, this.cible, this.bateau) : null;
    vue.setOverlay(2, q?.ok ? q.path : null, 0xffffff, 0.65);
    vue.setOverlay(3, this.cible >= 0 ? [this.cible] : null, q?.ok ? 0x2fe04a : 0xe8402c, 0.8);
    if (!q?.ok) {
      bandeau.montrer({
        titre: T.nouvelleRouteMer,
        lignes: [q ? { texte: q.reason === 'limite' ? T.portPlein : q.reason === 'mer' ? T.viserRive : RAISONS[q.reason], genre: 'refus' } : { texte: T.aideMer, genre: 'doux' }],
        actions: [],
      }, this.rangee);
      return;
    }
    const s = monde.siteAt[this.cible]!;
    const manque = q.cost - sim.state.gold;
    const cher = manque > 0 && !sim.state.cheat.infiniteGold;
    bandeau.montrer({
      titre: s >= 0 ? nomDeSite(monde.sites[s]!, monde.seed) : T.trajetMer(complet(q.length)), prix: T.prix(complet(q.cost)), cher,
      lignes: [
        { texte: `${T.capaciteMer(debit(q.capacity))} · +${T.orMin(debit(q.goldPerMin))}`, genre: 'bon' },
        ...(cher ? [{ texte: T.manqueOr(complet(Math.ceil(manque))), genre: 'refus' as const }] : []),
      ],
      actions: [
        { nom: T.annuler, id: 'annuler', faire: () => { this.cible = -1; this.afficher(); } },
        { nom: T.ouvrirRoute, id: 'ouvrir-mer', genre: 'or', inactif: cher, faire: () => this.ouvrir() },
      ],
    }, this.rangee);
  }
  private ouvrir(): void {
    const r = this.c.sim.openSeaRoute(this.port, this.cible, this.bateau);
    jouerSon(r.ok ? 'route' : 'erreur');
    this.c.toasts.montrer(r.ok ? { texte: T.routeMerOuverte, detail: T.teteDePont, image: 'i.bateau', fete: true } : { texte: RAISONS[r.reason], erreur: true });
    if (r.ok) this.c.prendreOutil(null);
  }
  tic(): void {
    if (this.cible < 0 || performance.now() - this.dernier < 900) return;
    this.dernier = performance.now();
    this.afficher();
  }
  fermer(): void {
    this.c.vue.setOverlay(2, null);
    this.c.vue.setOverlay(3, null);
    this.c.bandeau.cacher();
  }
}
