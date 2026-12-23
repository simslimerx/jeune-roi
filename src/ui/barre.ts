/** Barre du haut : or, taille du royaume, rang, pause, puis les ressources débloquées. */
import type { GameSim, Res, ResCategory } from '../contracts';
import { nomCategorie, nomRessource, texteRang } from '../data';
import { bouton, boutonIcone, ecrire, h, icone, trace } from './dom';
import { abrege, complet, signe } from './format';
import { grouper, tientEnLigne, type GroupeRessources } from './ressources';
import { T } from './textes.fr';

export interface ActionsBarre { royaume(): void; ressource(r: Res): void; pause(): void }

interface CaseRessource { el: HTMLElement; valeur: HTMLElement }

const rythme = (n: number): string => (Math.abs(n) < 1000 ? signe(n) : (n > 0 ? '+' : '') + abrege(n, 1000));

export class Barre {
  readonly racine = h('header', 'barre');
  private readonly or = h('b');
  private readonly orMin = h('span');
  private readonly pop = h('b');
  private readonly cases = h('span');
  private readonly rang = h('span', 'barre-rang');
  private readonly boutonPause: HTMLButtonElement;
  private readonly bandeRes = h('div', 'ressources');
  private readonly tiroir = h('div', 'tiroir');
  private ouverte: ResCategory | null = null;
  private forme = '';
  private readonly parRes = new Map<Res, CaseRessource>();
  private readonly parCategorie = new Map<ResCategory, { el: HTMLElement; compte: HTMLElement }>();
  private orAffiche = -1;

  constructor(private readonly sim: GameSim, private readonly a: ActionsBarre) {
    const bOr = bouton('jeton jeton-or', a.royaume, icone('or', T.or), h('span', 'deux', this.or, this.orMin));
    bOr.setAttribute('aria-label', T.or);
    const bPop = bouton('jeton jeton-pop', a.royaume, icone('population', T.population), h('span', 'deux', this.pop, this.cases));
    bPop.setAttribute('aria-label', T.taille);
    const bRang = bouton('jeton jeton-rang', a.royaume, this.rang);
    bRang.setAttribute('aria-label', T.rang);
    this.boutonPause = boutonIcone('jeton jeton-pause', T.pause, a.pause, trace('pause'));
    this.racine.append(h('div', 'barre-haut', bOr, bPop, bRang, this.boutonPause), this.bandeRes, this.tiroir);
    this.tiroir.hidden = true;
  }

  /** Appelé souvent : n'écrit que si le nombre affiché change. */
  defiler(): void {
    const vrai = this.sim.state.cheat.infiniteGold ? Infinity : this.sim.state.gold;
    // Glisse vers la vraie valeur : un gros achat se voit, le rythme aussi.
    const ecart = vrai - this.orAffiche;
    this.orAffiche = this.orAffiche < 0 || !Number.isFinite(vrai) || Math.abs(ecart) < 2 ? vrai : this.orAffiche + ecart * 0.4;
    ecrire(this.or, abrege(this.orAffiche));
  }
  pause(oui: boolean): void {
    this.boutonPause.replaceChildren(trace(oui ? 'lecture' : 'pause'));
    this.boutonPause.title = oui ? T.reprendre : T.pause;
    this.boutonPause.setAttribute('aria-label', oui ? T.reprendre : T.pause);
    this.boutonPause.setAttribute('aria-pressed', String(oui));
  }

  rafraichir(): void {
    const { sim } = this;
    this.defiler();
    ecrire(this.orMin, T.parMin(rythme(sim.goldRate().total)));
    const k = sim.kingdomSize();
    ecrire(this.pop, abrege(k.population));
    ecrire(this.cases, T.rapport(k.tiles.used < 10_000 ? complet(k.tiles.used) : abrege(k.tiles.used), k.tiles.max < 10_000 ? complet(k.tiles.max) : abrege(k.tiles.max)));
    this.cases.classList.toggle('rouge', k.tiles.used >= k.tiles.max);
    const nom = texteRang(sim.state.rank).nom;
    if (this.rang.dataset.rang !== nom) {
      this.rang.dataset.rang = nom;
      this.rang.replaceChildren(icone(`rang.${sim.state.rank}`, nom), h('span', '', nom));
    }
    this.rafraichirRessources();
  }

  private rafraichirRessources(): void {
    const groupes = grouper(this.sim.data.resources, this.sim.state.rank, this.sim.flows());
    const enLigne = tientEnLigne(groupes, this.racine.clientWidth - 12);
    if (enLigne) this.ouverte = null;
    if (this.ouverte && !groupes.some((g) => g.categorie === this.ouverte)) this.ouverte = null;
    const forme = `${enLigne}|${this.ouverte}|${groupes.map((g) => g.categorie + g.lignes.map((l) => l.cle).join()).join()}`;
    if (forme !== this.forme) {
      this.forme = forme;
      this.construire(groupes, enLigne);
    }
    for (const g of groupes) {
      const cat = this.parCategorie.get(g.categorie);
      if (cat) {
        cat.el.classList.toggle('penurie', g.penuries > 0);
        ecrire(cat.compte, g.penuries ? '!' : String(g.lignes.length));
        cat.el.setAttribute('aria-label', T.penuriesCategorie(nomCategorie(g.categorie), g.penuries));
      }
      for (const l of g.lignes) {
        const c = this.parRes.get(l.res);
        if (!c) continue;
        ecrire(c.valeur, signe(l.libre));
        c.el.classList.toggle('penurie', l.ratio < 1);
      }
    }
  }
  private construire(groupes: GroupeRessources[], enLigne: boolean): void {
    this.parRes.clear();
    this.parCategorie.clear();
    const caseRes = (l: GroupeRessources['lignes'][number]): HTMLElement => {
      const valeur = h('b');
      const nom = nomRessource(l.res);
      const el = bouton('res', () => this.a.ressource(l.res), icone(l.cle, nom), valeur);
      el.setAttribute('aria-label', nom);
      el.title = nom;
      el.dataset.res = l.cle;
      this.parRes.set(l.res, { el, valeur });
      return el;
    };
    if (enLigne) this.bandeRes.replaceChildren(...groupes.flatMap((g) => g.lignes.map(caseRes)));
    else {
      this.bandeRes.replaceChildren(...groupes.map((g) => {
        const compte = h('b');
        const el = bouton('res cat', () => { this.ouverte = this.ouverte === g.categorie ? null : g.categorie; this.rafraichirRessources(); }, icone(`cat.${g.categorie}`, nomCategorie(g.categorie)), compte);
        el.setAttribute('aria-expanded', String(this.ouverte === g.categorie));
        el.title = nomCategorie(g.categorie);
        el.dataset.categorie = g.categorie;
        this.parCategorie.set(g.categorie, { el, compte });
        return el;
      }));
    }
    const g = groupes.find((x) => x.categorie === this.ouverte);
    this.tiroir.hidden = !g;
    this.tiroir.replaceChildren(...(g ? g.lignes.map(caseRes) : []));
  }
  /** Replie les ressources quand on touche la carte. */
  replier(): void {
    if (!this.ouverte) return;
    this.ouverte = null;
    this.rafraichirRessources();
  }
}
