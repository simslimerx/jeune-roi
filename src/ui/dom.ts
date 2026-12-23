/** Petits outils DOM partagés par toute l'interface. */
import { ART } from '../art';

export type Enfant = Node | string | null | undefined | false;

/** Apostrophes courbes et espaces insécables, à l'affichage seulement. */
export const typo = (s: string): string =>
  s.replace(/'/g, '\u2019').replace(/ (?=[%;:!?»])/g, '\u00a0').replace(/« /g, '«\u00a0');

export function h<K extends keyof HTMLElementTagNameMap>(balise: K, classe = '', ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  for (const e of enfants) if (e) el.append(typeof e === 'string' ? typo(e) : e);
  return el;
}

export function bouton(classe: string, action: (e: MouseEvent) => void, ...enfants: Enfant[]): HTMLButtonElement {
  const b = h('button', classe, ...enfants);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
/** Bouton sans texte visible : l'étiquette sert aux lecteurs d'écran et au survol. */
export function boutonIcone(classe: string, etiquette: string, action: (e: MouseEvent) => void, ...enfants: Enfant[]): HTMLButtonElement {
  const b = bouton(classe, action, ...enfants);
  b.setAttribute('aria-label', etiquette);
  b.title = etiquette;
  return b;
}

const urls = new Map<string, string>();
/** URL d'une image du jeu, '' si elle n'est pas encore dessinée. */
export function urlImage(cle: string): string {
  let u = urls.get(cle);
  if (u === undefined) urls.set(cle, (u = ART.dataUrl(cle)));
  return u;
}

/** Image du jeu ; à défaut, l'initiale du nom dans une pastille. */
export function image(cle: string, nom: string, classe = 'ico'): HTMLElement {
  const u = urlImage(cle);
  if (!u) {
    const p = h('span', `${classe} pastille`, nom.slice(0, 1).toUpperCase());
    p.setAttribute('aria-hidden', 'true');
    return p;
  }
  const i = h('img', classe);
  i.src = u;
  i.alt = '';
  i.draggable = false;
  i.decoding = 'async';
  return i;
}
export const icone = (nom: string, etiquette = '', classe = 'ico'): HTMLElement => image(`i.${nom}`, etiquette || nom, classe);

/** Clé du bâtiment au niveau voulu, ou au plus proche niveau dessiné en dessous. */
export function cleBatiment(id: string, niveau = 1): string {
  // Les remparts ont leur propre famille d'images, un segment droit suffit à les montrer.
  const mur = { rempart: '10', porte: 'porte.h', 'tour-rempart': 'tour' }[id];
  if (mur) return `w.${Math.min(3, niveau)}.${mur}`;
  for (let n = niveau; n >= 2; n--) if (urlImage(`b.${id}@${n}`)) return `b.${id}@${n}`;
  return `b.${id}`;
}

/** Traits d'interface (aucun équivalent dans ART). */
const TRACES = {
  croix: 'M6 6l12 12M18 6L6 18', retour: 'M15 5l-7 7 7 7', suivant: 'M9 5l7 7-7 7', bas: 'M6 9l6 6 6-6', valider: 'M5 12.5l5 5 9-11', moins: 'M6 12h12', plus: 'M6 12h12M12 6v12',
  pause: 'M8 5v14M16 5v14', lecture: 'M8 5l11 7-11 7z', des: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01',
  grille: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', crayon: 'M5 19l1-4L16 5l3 3L9 18z',
} as const;
export function trace(nom: keyof typeof TRACES): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'trait');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', TRACES[nom]);
  s.append(p);
  return s;
}

/** Retire les trous d'une liste d'enfants facultatifs. */
export const pleins = (...l: (HTMLElement | null)[]): HTMLElement[] => l.filter((x): x is HTMLElement => x !== null);

/** N'écrit que si le texte change : aucun recalcul de mise en page inutile. */
export function ecrire(el: HTMLElement, texte: string): void {
  if (el.textContent !== texte) el.textContent = texte;
}

export function jauge(valeur: number, cible: number): HTMLElement {
  const r = cible > 0 ? Math.min(1, Math.max(0, valeur / cible)) : 1;
  const plein = h('span');
  plein.style.width = `${r * 100}%`;
  const j = h('span', `jauge${r >= 1 ? ' pleine' : ''}`, plein);
  return j;
}

/** Interrupteur accessible, zone tactile de toute la ligne. */
export function interrupteur(nom: string, actif: boolean, changer: (on: boolean) => void): HTMLElement {
  const c = h('input');
  c.type = 'checkbox';
  c.setAttribute('role', 'switch');
  c.checked = actif;
  c.addEventListener('change', () => changer(c.checked));
  return h('label', 'inter', h('span', '', nom), c, h('i'));
}
