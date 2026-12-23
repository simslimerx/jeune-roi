/** Feuilles : panneaux qui montent du bas sur téléphone, latéraux sur PC. Une seule à la fois. */
import { bouton, boutonIcone, h, icone, trace } from './dom';
import { T } from './textes.fr';

export interface Panneau {
  /** Identité du panneau : rouvrir la même clé le referme. */
  cle: string;
  titre: string;
  icone?: string;
  /** Contenu haut (recherches, catalogue) plutôt qu'ajusté au texte. */
  taille?: 'fiche' | 'haut' | 'plein';
  corps: HTMLElement;
  /** Reconstruit le contenu après un changement du jeu. Jamais appelé pendant un appui. */
  rafraichir?(): void;
  /** Quatre fois par seconde au plus : petites mises à jour. */
  tic?(): void;
  fermer?(): void;
}

export class Feuilles {
  readonly racine = h('section', 'feuille');
  private readonly entete = h('header', 'feuille-tete');
  private readonly corps = h('div', 'feuille-corps');
  private appui = false;
  private sale = false;
  actuel: Panneau | null = null;

  constructor(private readonly surChange: () => void) {
    this.racine.hidden = true;
    this.racine.setAttribute('role', 'dialog');
    this.racine.append(this.entete, this.corps);
    this.racine.addEventListener('pointerdown', () => { this.appui = true; });
    for (const ev of ['pointerup', 'pointercancel']) {
      // Après le clic : reconstruire plus tôt avalerait l'appui en cours.
      addEventListener(ev, () => { if (this.appui) setTimeout(() => { this.appui = false; }, 60); });
    }
    this.brancherGlissement();
  }

  /** Tirer l'en-tête vers le bas referme la feuille. */
  private brancherGlissement(): void {
    let y0 = -1;
    const fin = (e: PointerEvent, valide: boolean): void => {
      if (y0 < 0) return;
      const dy = e.clientY - y0;
      y0 = -1;
      this.racine.style.transform = '';
      if (valide && dy > 70) this.fermer();
    };
    this.entete.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button') || e.pointerType === 'mouse') return;
      y0 = e.clientY;
      this.entete.setPointerCapture(e.pointerId);
    });
    this.entete.addEventListener('pointermove', (e) => {
      if (y0 >= 0) this.racine.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`;
    });
    this.entete.addEventListener('pointerup', (e) => fin(e, true));
    this.entete.addEventListener('pointercancel', (e) => fin(e, false));
  }

  ouvrir(p: Panneau, retour?: () => void): void {
    if (this.actuel) this.actuel.fermer?.();
    this.actuel = p;
    this.sale = false;
    this.racine.className = `feuille feuille-${p.taille ?? 'fiche'}`;
    this.racine.setAttribute('aria-label', p.titre);
    this.entete.replaceChildren(
      ...(retour ? [boutonIcone('rond', T.retour, retour, trace('retour'))] : []),
      ...(p.icone ? [icone(p.icone, p.titre, 'feuille-ico')] : []),
      h('h2', '', p.titre),
      boutonIcone('rond feuille-fermer', T.fermer, () => this.fermer(), trace('croix')),
    );
    this.corps.replaceChildren(p.corps);
    this.racine.hidden = false;
    this.corps.scrollTop = 0; // sans effet tant que la feuille est cachée
    this.surChange();
  }
  fermer(): void {
    const p = this.actuel;
    if (!p) return;
    this.actuel = null;
    this.racine.hidden = true;
    p.fermer?.();
    this.corps.replaceChildren();
    this.surChange();
  }
  salir(): void { this.sale = true; }
  tic(): void {
    const p = this.actuel;
    if (!p || this.appui) return;
    // Une liste déroulante ou un champ ouvert se refermerait sous le doigt.
    const actif = document.activeElement;
    if (actif && this.corps.contains(actif) && actif.matches('select, input:not([type="range"], [type="checkbox"])')) return;
    if (this.sale) {
      this.sale = false;
      const y = this.corps.scrollTop;
      p.rafraichir?.();
      this.corps.scrollTop = y;
    }
    p.tic?.();
  }
}

/** Question au milieu de l'écran. Répond faux si on touche à côté ou Échap. */
export function confirmer(titre: string, texte: string, oui: string, danger = false): Promise<boolean> {
  return dialogue<boolean>(titre, (repondre) => [
    h('p', '', texte),
    h('div', 'rangee-boutons',
      bouton('btn', () => repondre(false), T.annuler),
      bouton(`btn ${danger ? 'btn-danger' : 'btn-or'}`, () => repondre(true), oui)),
  ], false);
}

export function demanderTexte(titre: string, valeur: string, max = 24): Promise<string | null> {
  return dialogue<string | null>(titre, (repondre) => {
    const champ = h('input', 'champ');
    champ.value = valeur;
    champ.maxLength = max;
    champ.setAttribute('aria-label', titre);
    const f = h('form', '', champ, h('div', 'rangee-boutons', bouton('btn', () => repondre(null), T.annuler), bouton('btn btn-or', () => f.requestSubmit(), T.valider)));
    f.addEventListener('submit', (e) => { e.preventDefault(); repondre(champ.value.trim() || null); });
    setTimeout(() => champ.select(), 50);
    return [f];
  }, null);
}

/** Dialogues ouverts, du plus ancien au plus récent : de quoi refermer le dernier. */
const ouverts: (() => void)[] = [];
/** Referme le dialogue du dessus (bouton retour). Faux s'il n'y en a pas. */
export function fermerDialogue(): boolean {
  const f = ouverts[ouverts.length - 1];
  f?.();
  return f !== undefined;
}

export function dialogue<R>(titre: string, contenu: (repondre: (r: R) => void) => Node[], sinon: R, classe = ''): Promise<R> {
  return new Promise((ok) => {
    const avant = document.activeElement;
    const voile = h('div', 'voile');
    const touche = (e: KeyboardEvent): void => {
      e.stopPropagation();
      if (e.key === 'Escape' && ouverts[ouverts.length - 1] === annuler) repondre(sinon);
    };
    const annuler = (): void => repondre(sinon);
    const repondre = (r: R): void => {
      if (!ouverts.includes(annuler)) return;
      ouverts.splice(ouverts.indexOf(annuler), 1);
      removeEventListener('keydown', touche, true);
      voile.remove();
      if (avant instanceof HTMLElement) avant.focus({ preventScroll: true });
      ok(r);
    };
    ouverts.push(annuler);
    const boite = h('div', `dialogue ${classe}`, h('h2', '', titre), ...contenu(repondre));
    boite.setAttribute('role', 'alertdialog');
    boite.setAttribute('aria-modal', 'true');
    boite.setAttribute('aria-label', titre);
    boite.tabIndex = -1;
    voile.append(boite);
    voile.addEventListener('click', (e) => { if (e.target === voile) repondre(sinon); });
    addEventListener('keydown', touche, true);
    document.body.append(voile);
    boite.focus({ preventScroll: true });
  });
}
