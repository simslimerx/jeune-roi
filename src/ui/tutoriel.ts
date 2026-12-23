/**
 * Conseils en jouant : une bulle à la fois, accrochée à ce qu'il faut toucher.
 * L'étape se déduit de l'état du jeu à chaque passage : rien à mémoriser, et une
 * action faite dans un autre ordre ne bloque jamais la suite.
 */
import { MAP_SIZE, SiteKind, SiteState } from '../contracts';
import { DATA, texteBatiment } from '../data';
import type { Contexte } from './contexte';
import { OutilConstruction } from './carte/construction';
import { frontiere, plusProche, xDe, yDe } from './carte/cases';
import { centreCase } from './carte/achat';
import { bouton, boutonIcone, ecrire, h, trace } from './dom';
import { complet } from './format';
import { viserCategorie } from './panneaux/batir';
import { reglages, regler } from './reglages';
import { T, TA } from './textes.fr';

type Ancre = HTMLElement | number | null;
interface Etape { texte: string; ancre: Ancre; fin?: boolean; /** Conseil à cocher comme lu ; sinon 'base'. */ id?: string }

const SUITE = ['ferme', 'etal', 'bucheron'];

export class Tutoriel {
  readonly racine = h('div', 'bulle');
  private readonly texte = h('p');
  private readonly ok: HTMLButtonElement;
  private etape: Etape | null = null;
  private surligne = false;
  private conseil: Etape | null = null;
  private dernierExamen = 0;

  constructor(private readonly c: Contexte, private readonly hud: HTMLElement) {
    this.ok = bouton('btn btn-petit btn-or', () => this.couper(), T.compris);
    this.racine.append(this.texte, this.ok, boutonIcone('bulle-fermer', T.fermer, () => this.couper(), trace('croix')));
    this.racine.setAttribute('role', 'status');
    this.racine.hidden = true;
  }
  private couper(): void {
    regler('vus', [...new Set([...reglages.vus, this.etape?.id ?? 'base'])]);
    this.tic();
  }

  /** Nouveautés : une bulle quand la chose devient possible, si elle n'est pas déjà faite. */
  private nouveaute(): Etape | null {
    const { sim, monde, outil, feuilles } = this.c;
    if (outil || feuilles.actuel) return null;
    const maintenant = performance.now();
    if (maintenant - this.dernierExamen < 1500) return this.conseil;
    this.dernierExamen = maintenant;
    this.conseil = null;
    const { buildings: b, siteState } = sim.state;
    const presents = new Set<string>();
    let relies = 0;
    for (let i = 0; i < b.count; i++) if (b.type[i] !== 255) { presents.add(DATA.buildings[b.type[i]!]!.id); relies += b.linked[i]! > 0 ? 1 : 0; }
    const ouvert = (id: string): boolean => sim.isBuildingUnlocked(DATA.buildings.findIndex((d) => d.id === id)) && !presents.has(id);
    const batir = this.$('[data-onglet="batir"]');
    const lu = (id: string): boolean => reglages.vus.includes(id);
    const examens: [string, () => Ancre | undefined][] = [
      ['route', () => (presents.size > 3 && relies <= 1 ? batir : undefined)],
      ['bandits', () => {
        const s = monde.sites.find((x) => x.kind === SiteKind.Camp && siteState[x.id] === SiteState.Vu);
        if (!s || sim.reports().length || sim.missions().length) return undefined;
        const p = centreCase(this.c, s.y * MAP_SIZE + s.x);
        const dedans = p.x > 20 && p.x < innerWidth - 20 && p.y > 120 && p.y < innerHeight - 90;
        return dedans ? s.y * MAP_SIZE + s.x : this.$('[data-onglet="armee"]');
      }],
      ['milice', () => (ouvert('caserne') ? batir : undefined)],
      ['entrepot', () => (ouvert('entrepot') ? batir : undefined)],
      ['port', () => (ouvert('port') && plusProche(this.c, DATA.buildings.findIndex((d) => d.id === 'port'), 40)?.vue ? batir : undefined)],
    ];
    for (const [id, f] of examens) {
      if (lu(id)) continue;
      const ancre = f();
      if (ancre === undefined) continue;
      this.conseil = { id, texte: TA.conseils[id as keyof typeof TA.conseils], ancre, fin: true };
      break;
    }
    return this.conseil;
  }
  /** Bâtiment que le tutoriel attend, ou null. */
  private attendu(): number {
    const { type, count } = this.c.sim.state.buildings;
    const vus = new Set(type.subarray(0, count));
    for (const id of SUITE) {
      const t = DATA.buildings.findIndex((d) => d.id === id);
      if (!vus.has(t)) return t;
    }
    return -1;
  }
  private $(s: string): HTMLElement | null { return this.hud.querySelector<HTMLElement>(s); }

  /** Case la plus proche du château, plutôt vers le haut : la bulle et le pouce n'y gênent pas. */
  private proche(l: readonly number[]): number | null {
    const { startX, startY } = this.c.monde;
    let mieux = -1, d = Infinity;
    for (const i of l) {
      const v = (xDe(i) - startX) ** 2 + (yDe(i) - startY) ** 2 + (yDe(i) > startY ? 0.5 : 0);
      if (v < d) { d = v; mieux = i; }
    }
    return mieux < 0 ? null : mieux;
  }

  private chercher(): Etape | null {
    const { sim, outil, feuilles } = this.c;
    if (!reglages.tutoriel) return null;
    if (sim.state.rank > 0 || reglages.vus.includes('base')) return this.nouveaute();
    const or = sim.state.cheat.infiniteGold ? Infinity : sim.state.gold;
    const acheter = this.$('[data-action="acheter"]:not(:disabled)');
    const enAchat = outil?.nom === 'achat' || outil?.nom === 'case';
    if (enAchat && acheter) return sim.state.ownedCount < 12 ? { texte: T.tuto.confirmer, ancre: acheter } : null;
    const feuille = feuilles.actuel?.cle ?? '';

    if (sim.state.ownedCount <= 9) {
      if (feuille || outil instanceof OutilConstruction) return null;
      const f = this.proche(frontiere(this.c).achetables);
      return f === null ? null : { texte: T.tuto.acheter, ancre: f };
    }
    const type = this.attendu();
    if (type >= 0) {
      const d = DATA.buildings[type]!;
      const nom = texteBatiment(d.id).nom;
      viserCategorie(d.category);
      if (outil instanceof OutilConstruction) {
        if (outil.type !== type) return null;
        const batir = this.$('[data-action="batir"]:not(:disabled)');
        if (batir) return { texte: T.tuto.poserConfirmer, ancre: batir };
        if (outil.sansPlace) {
          const p = this.proche(outil.aAcheter);
          return p === null ? { texte: T.tuto.explorer, ancre: this.$('[data-onglet="cases"]') } : { texte: T.tuto.acheterDoree, ancre: p };
        }
        const p = this.proche(outil.valides);
        return p === null ? null : { texte: T.tuto.poser, ancre: p };
      }
      if (outil) return null;
      if (feuille === 'batir') return { texte: T.tuto.choisir(nom), ancre: this.$(`[data-batiment="${d.id}"]`) };
      if (feuille) return null;
      const manque = sim.buildCost(type) - or;
      if (manque > 0) return { texte: T.tuto.attendreOr(complet(Math.ceil(manque))), ancre: this.$('.jeton-or') };
      return { texte: T.tuto.ouvrirBatir(nom), ancre: this.$('[data-onglet="batir"]') };
    }
    if (outil) return null;
    if (sim.researchCount() === 0) {
      if (feuille === 'recherches') return { texte: T.tuto.rechercheAcheter, ancre: this.$('[data-recherche]:not(.cher)') };
      if (feuille) return null;
      const moins = Math.min(...DATA.research.filter((r) => r.rank === 0 && !r.requires.length).map((r) => sim.researchCost(r.id)));
      return moins > or ? { texte: T.tuto.attendreOr(complet(Math.ceil(moins - or))), ancre: this.$('.jeton-or') } : { texte: T.tuto.recherche, ancre: this.$('[data-onglet="recherches"]') };
    }
    return feuille ? null : { texte: T.tuto.objectifs, ancre: this.$('.carte-objectifs'), fin: true };
  }

  tic(): void {
    const e = this.chercher();
    this.etape = e;
    // Avant le tout premier achat, les cases à vendre sont déjà en vert.
    const montrer = !this.c.outil && !this.c.feuilles.actuel && this.c.sim.state.ownedCount <= 9 && e !== null;
    if (montrer) this.c.vue.setOverlay(0, frontiere(this.c).achetables, 0x58d05a, 0.4);
    else if (this.surligne && !this.c.outil) this.c.vue.setOverlay(0, null);
    this.surligne = montrer;
    if (e) {
      ecrire(this.texte, e.texte);
      this.ok.hidden = !e.fin;
    }
    this.placer();
  }

  /** Pose la bulle contre son accroche, sans jamais la recouvrir ni sortir de l'écran. */
  placer(): void {
    const e = this.etape;
    let r: { x: number; y0: number; y1: number } | null = null;
    if (e && typeof e.ancre === 'number') {
      const p = centreCase(this.c, e.ancre);
      const demi = this.c.vue.camera.zoom / 2;
      r = { x: p.x, y0: p.y - demi, y1: p.y + demi };
    } else if (e?.ancre instanceof HTMLElement) {
      const b = e.ancre.getBoundingClientRect();
      // Un bouton du bandeau : la bulle se pose au-dessus du bandeau entier, le prix reste lisible.
      const haut = e.ancre.closest('.bandeau')?.getBoundingClientRect().top ?? b.top;
      if (b.width) r = { x: b.left + b.width / 2, y0: haut, y1: b.bottom };
    }
    const haut = this.hud.querySelector('.barre')!.getBoundingClientRect().bottom;
    const bas = innerHeight;
    if (!r || r.y1 < 0 || r.y0 > bas || r.x < 0 || r.x > innerWidth) {
      this.racine.hidden = true;
      return;
    }
    this.racine.hidden = false;
    const l = this.racine.offsetWidth, h2 = this.racine.offsetHeight;
    const dessus = r.y0 - h2 - 12 > Math.min(haut, r.y0 - 1);
    const x = Math.max(8, Math.min(innerWidth - l - 8, r.x - l / 2));
    const y = dessus ? r.y0 - h2 - 12 : r.y1 + 12;
    this.racine.classList.toggle('dessous', !dessus);
    this.racine.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    this.racine.style.setProperty('--fleche', `${Math.round(Math.max(18, Math.min(l - 18, r.x - x)))}px`);
  }
}
