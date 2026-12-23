/** Nouvelles discrètes, sous la barre du haut. */
import { bouton, h, image } from './dom';

export interface Nouvelle {
  texte: string;
  detail?: string;
  /** Clé d'image complète, ex. 'i.or'. */
  image?: string;
  action?: { nom: string; faire: () => void };
  /** Petite fête : confettis et cadre doré. */
  fete?: boolean;
  erreur?: boolean;
  duree?: number;
}

const MAX = 3;

export class Toasts {
  readonly racine = h('div', 'toasts');
  constructor() {
    this.racine.setAttribute('role', 'status');
    this.racine.setAttribute('aria-live', 'polite');
  }
  montrer(n: Nouvelle): () => void {
    // Le même message ne s'empile pas : il repart.
    for (const t of [...this.racine.children]) if ((t as HTMLElement).dataset.texte === n.texte) t.remove();
    const retirer = (): void => t.remove();
    const t = h('div', `toast${n.fete ? ' toast-fete' : ''}${n.erreur ? ' toast-erreur' : ''}`,
      n.image ? image(n.image, n.texte) : null,
      h('div', 'toast-texte', h('strong', '', n.texte), n.detail ? h('span', '', n.detail) : null),
      n.action ? bouton('btn btn-petit', (e) => { e.stopPropagation(); retirer(); n.action!.faire(); }, n.action.nom) : null);
    t.dataset.texte = n.texte;
    if (n.fete) t.append(confettis());
    t.addEventListener('click', retirer);
    this.racine.append(t);
    while (this.racine.children.length > MAX) this.racine.firstElementChild!.remove();
    setTimeout(retirer, n.duree ?? (n.action ? 8000 : n.fete ? 4500 : 2800));
    return retirer;
  }
}

function confettis(): HTMLElement {
  const c = h('div', 'confettis');
  for (let i = 0; i < 18; i++) {
    const p = h('i');
    const a = (i / 18) * Math.PI * 2;
    p.style.setProperty('--dx', `${Math.cos(a) * (60 + (i % 4) * 28)}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * (30 + (i % 3) * 22) + 40}px`);
    p.style.setProperty('--t', `${(i * 47) % 360}deg`);
    c.append(p);
  }
  return c;
}
