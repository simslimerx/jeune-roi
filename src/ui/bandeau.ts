/** Bandeau du bas : ce qu'on est en train de faire, son prix, et les boutons pour décider. */
import { bouton, ecrire, h, image } from './dom';

export interface Action { nom: string; faire: () => void; genre?: 'or' | 'danger' | 'discret'; inactif?: boolean; id?: string }
export interface ContenuBandeau {
  image?: string;
  titre: string;
  /** Prix total, en gros. */
  prix?: string;
  cher?: boolean;
  lignes?: { texte: string; genre?: 'refus' | 'bon' | 'doux' }[];
  actions: Action[];
}

export class Bandeau {
  readonly racine = h('div', 'bandeau');
  private readonly outils = h('div', 'bandeau-outils');
  private readonly info = h('div', 'bandeau-info');
  private empreinte = '';

  constructor(private readonly surChange: () => void) {
    this.racine.hidden = true;
    this.racine.append(this.outils, this.info);
  }
  /** `outils` : rangée d'outils au-dessus du texte (gardée telle quelle d'un affichage à l'autre). */
  montrer(c: ContenuBandeau, outils?: HTMLElement | null): void {
    if (outils === null) this.outils.replaceChildren();
    else if (outils && this.outils.firstChild !== outils) this.outils.replaceChildren(outils);
    this.outils.hidden = !this.outils.firstChild;
    // Même contenu : on ne remplace que les fonctions, pas les boutons sous le doigt.
    const e = JSON.stringify([c.image, c.titre, c.prix, c.cher, c.lignes, c.actions.map((a) => [a.nom, a.genre, a.inactif, a.id])]);
    this.actions = c.actions;
    if (e !== this.empreinte) {
      const memeForme = this.info.firstChild && this.forme === c.actions.map((a) => a.id ?? a.nom).join() + (c.image ?? '');
      this.empreinte = e;
      if (memeForme) this.reecrire(c);
      else this.construire(c);
    }
    const cache = this.racine.hidden;
    this.racine.hidden = false;
    if (cache) this.surChange();
  }
  cacher(): void {
    if (this.racine.hidden) return;
    this.racine.hidden = true;
    this.empreinte = '';
    this.forme = '';
    this.outils.replaceChildren();
    this.info.replaceChildren();
    this.surChange();
  }
  get visible(): boolean { return !this.racine.hidden; }

  private actions: Action[] = [];
  private forme = '';
  private eTitre = h('strong');
  private ePrix = h('span', 'bandeau-prix');
  private eLignes = h('div', 'bandeau-lignes');
  private eBoutons: HTMLButtonElement[] = [];

  private construire(c: ContenuBandeau): void {
    this.forme = c.actions.map((a) => a.id ?? a.nom).join() + (c.image ?? '');
    this.eTitre = h('strong');
    this.ePrix = h('span', 'bandeau-prix');
    this.eLignes = h('div', 'bandeau-lignes');
    this.eBoutons = c.actions.map((_, i) => bouton('btn', () => this.actions[i]?.faire()));
    this.info.replaceChildren(
      h('div', 'bandeau-tete', c.image ? image(c.image, c.titre, 'bandeau-image') : null, h('div', 'bandeau-texte', h('div', 'bandeau-titre', this.eTitre, this.ePrix), this.eLignes)),
      h('div', 'rangee-boutons', ...this.eBoutons),
    );
    this.reecrire(c);
  }
  private reecrire(c: ContenuBandeau): void {
    ecrire(this.eTitre, c.titre);
    ecrire(this.ePrix, c.prix ?? '');
    this.ePrix.hidden = !c.prix;
    this.ePrix.classList.toggle('cher', !!c.cher);
    this.eLignes.replaceChildren(...(c.lignes ?? []).map((l) => h('span', l.genre ?? '', l.texte)));
    c.actions.forEach((a, i) => {
      const b = this.eBoutons[i]!;
      ecrire(b, a.nom);
      b.className = `btn${a.genre ? ` btn-${a.genre}` : ''}`;
      b.disabled = !!a.inactif;
      if (a.id) b.dataset.action = a.id;
    });
  }
}
