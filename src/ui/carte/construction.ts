/** Pose de bâtiments, à la suite : fantôme, cases valides, effet du voisinage, prix. */
import type { BuildingDef } from '../../contracts';
import { nomRessource, texteBatiment, texteTerrain } from '../../data';
import type { Contexte, Outil } from '../contexte';
import { cleBatiment } from '../dom';
import { bonus, complet, debit, duree } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T } from '../textes.fr';
import { convient, emplacements, emplacementsAAcheter, plusProche, possedee, revelee, secteur, xDe, yDe } from './cases';
import { OutilAchat } from './achat';

const VERT = 0x58d05a, DORE = 0xffd84a;

/** « une forêt ou une colline », ou « toute terre ferme ». */
export const listeTerrains = (d: BuildingDef): string =>
  d.terrains.length >= 6 ? T.touteTerre : d.terrains.map((t) => texteTerrain(t).nom.toLowerCase()).join(', ');

export class OutilConstruction implements Outil {
  readonly nom = 'construction';
  /** Case sous le fantôme, -1 si aucune. */
  cible = -1;
  /** Aucune case libre ne convient : on montre celles à acheter. */
  sansPlace = false;
  aAcheter: number[] = [];
  valides: number[] = [];
  /** Où chercher quand rien ne convient à l'écran. */
  private piste: ReturnType<typeof plusProche> = null;
  private dernier = 0;
  private readonly def: BuildingDef;

  constructor(private readonly c: Contexte, readonly type: number, tile = -1) {
    this.def = c.sim.data.buildings[type]!;
    c.vue.setDragMode('pan');
    this.surligner();
    if (tile >= 0) this.viser(tile);
    else this.afficher();
  }

  toucher(tile: number): void {
    const { sim } = this.c;
    if (this.sansPlace && !possedee(this.c, tile) && revelee(this.c, tile) && convient(this.c, this.type, tile)) {
      // On achète la bonne case, puis on revient à la pose.
      const achat = new OutilAchat(this.c, true);
      const type = this.type;
      this.c.prendreOutil(achat);
      achat.viser(tile);
      reprise = { type, tile };
      return;
    }
    const r = sim.canBuild(this.type, tile);
    if (r.ok && (tile === this.cible || this.c.souris)) {
      this.cible = tile;
      return this.batir();
    }
    this.viser(tile);
  }
  survoler(tile: number): void {
    if (tile >= 0) this.viser(tile);
  }

  private viser(tile: number): void {
    this.cible = tile;
    const r = this.c.sim.canBuild(this.type, tile);
    this.c.vue.setGhost({ type: this.type, tile, valid: r.ok || r.reason === 'or' });
    const rayon = this.def.authorityRadius ? this.def.authorityRadius + this.c.sim.effectSum('authorityRadius') : this.def.guardRadius;
    this.c.vue.setRing(rayon ? { x: xDe(tile), y: yDe(tile), radius: rayon, color: 0xe8b93c } : null);
    this.afficher();
  }

  private batir(): void {
    const { sim, vue, toasts } = this.c;
    const r = sim.build(this.type, this.cible);
    if (!r.ok) {
      jouerSon('erreur');
      return this.afficher();
    }
    jouerSon('construction');
    toasts.montrer({ texte: T.bati(texteBatiment(this.def.id).nom), image: cleBatiment(this.def.id), duree: 1600 });
    this.cible = -1;
    vue.setGhost(null);
    vue.setRing(null);
    if (this.def.limit > 0) return this.c.prendreOutil(null);
    this.surligner();
    this.afficher();
  }

  private afficher(): void {
    const { sim, bandeau } = this.c;
    const d = this.def;
    const prix = sim.buildCost(this.type);
    const manque = prix - sim.state.gold;
    const cher = manque > 0 && !sim.state.cheat.infiniteGold;
    const lignes: { texte: string; genre?: 'refus' | 'bon' | 'doux' }[] = [];
    const r = this.cible >= 0 ? sim.canBuild(this.type, this.cible) : null;
    const posable = !!r && (r.ok || r.reason === 'or');
    if (posable) {
      const m = sim.previewLocalMult(this.type, this.cible);
      if (d.produces.length) {
        const total = d.produces.map((f) => `+${T.debit(debit(f.perMin * m), nomRessource(f.res).toLowerCase())}`).join(', ');
        lignes.push({ texte: m > 1.001 ? `${total} (${T.voisinage(bonus(m - 1))})` : total, genre: 'bon' });
      }
      if (d.goldPerMin) lignes.push({ texte: `+${T.orMin(debit(d.goldPerMin * m))}`, genre: 'bon' });
      const flux = sim.flows();
      for (const f of d.consumes) if (flux[f.res]!.free < f.perMin) lignes.push({ texte: T.manqueEntree(nomRessource(f.res), debit(flux[f.res]!.free)), genre: 'refus' });
    } else if (r && !r.ok) lignes.push({ texte: RAISONS[r.reason] + (r.reason === 'terrain' ? ` (${T.surTerrains(listeTerrains(d)).toLowerCase()})` : ''), genre: 'refus' });
    if (cher) {
      const rythme = sim.goldRate().total;
      lignes.push({ texte: T.manqueOr(complet(Math.ceil(manque))) + (rythme > 0 ? `, ${T.dansTemps(duree((manque * 60) / rythme))}` : ''), genre: 'refus' });
    }
    if (this.sansPlace) {
      const p = this.piste;
      const dir = p ? T.directions[secteur(this.c, p.tile)]! : '';
      const { startX, startY } = this.c.monde;
      const conseil = this.aAcheter.length ? T.acheterDoree : !p ? T.aucuneEnVue : p.vue ? T.dejaVue(dir)
        : T.rumeur(dir, Math.max(5, Math.round(Math.hypot(xDe(p.tile) - startX, yDe(p.tile) - startY) / 5) * 5));
      lignes.push({ texte: T.aucuneCase(listeTerrains(d)), genre: 'refus' }, { texte: conseil, genre: 'doux' });
    } else if (!posable) lignes.push({ texte: T.choisirCase, genre: 'doux' });
    bandeau.montrer({
      image: cleBatiment(d.id), titre: texteBatiment(d.id).nom, prix: T.prix(complet(prix)), cher, lignes,
      actions: [
        { nom: T.terminer, id: 'terminer', faire: () => this.c.prendreOutil(null) },
        this.sansPlace && !this.aAcheter.length && this.piste?.vue
          ? { nom: T.voir, id: 'voir', genre: 'or' as const, faire: () => this.c.vue.setCamera(xDe(this.piste!.tile) + 0.5, yDe(this.piste!.tile) + 0.5, Math.max(20, this.c.vue.camera.zoom), true) }
          : { nom: T.batir, id: 'batir', genre: 'or' as const, faire: () => this.batir(), inactif: !r?.ok },
      ],
    }, null);
  }

  private surligner(): void {
    this.dernier = performance.now();
    this.valides = emplacements(this.c, this.type);
    this.sansPlace = this.valides.length === 0;
    this.aAcheter = this.sansPlace ? emplacementsAAcheter(this.c, this.type) : [];
    this.piste = this.sansPlace && !this.aAcheter.length ? plusProche(this.c, this.type) : null;
    this.c.vue.setOverlay(0, this.valides, VERT, 0.4);
    this.c.vue.setOverlay(1, this.aAcheter, DORE, 0.5);
  }
  tic({ camera, jeu }: { camera: boolean; jeu: boolean }): void {
    if (camera || jeu) this.surligner();
    else if (performance.now() - this.dernier < 450) return;
    this.dernier = performance.now();
    this.afficher();
  }
  fermer(): void {
    const { vue, bandeau } = this.c;
    vue.setGhost(null);
    vue.setRing(null);
    vue.setOverlay(0, null);
    vue.setOverlay(1, null);
    bandeau.cacher();
  }
}

/** Pose interrompue le temps d'acheter le bon terrain. */
let reprise: { type: number; tile: number } | null = null;
/** À appeler quand un outil laisse la main : retourne à la pose interrompue, sur la case si elle vient d'être achetée. */
export function reprendreConstruction(c: Contexte): OutilConstruction | null {
  const r = reprise;
  reprise = null;
  return r ? new OutilConstruction(c, r.type, possedee(c, r.tile) ? r.tile : -1) : null;
}
export function oublierReprise(): void { reprise = null; }
