/**
 * Images du catalogue, dessinées seulement quand elles deviennent visibles.
 * Un dessin peut être lourd : la file avance par petites tranches, une par
 * image affichée, pour garder un défilement fluide.
 */
import { ART } from '../art';
import type { Visuel } from './modele';
import { T } from './textes.fr';

const TRANCHE_MS = 8;
const urls = new Map<string, string>();
/** URL d'une clé, '' si l'image n'existe pas encore. */
function url(cle: string): string {
  let u = urls.get(cle);
  if (u === undefined) {
    u = ART.svg(cle) === '' ? '' : ART.dataUrl(cle);
    urls.set(cle, u);
  }
  return u;
}

const existantes = new Set(ART.keys());
/** Vrai si toutes les clés du visuel existent (sans rien dessiner). */
export const dessinee = (v: Visuel): boolean => v.genre === 'signe' || v.cles.every((c) => existantes.has(c));
export function compterImages(cles: string[]): { faites: number; attendues: number } {
  return { faites: cles.filter((c) => existantes.has(c)).length, attendues: cles.length };
}

export interface Peintre {
  /** Boîte carrée où le dessin apparaîtra. `petit` : icône de texte, sans mention « À venir ». */
  boite(v: Visuel, alt: string, petit?: boolean): HTMLElement;
  arreter(): void;
}

export function creerPeintre(): Peintre {
  const visuels = new WeakMap<Element, { v: Visuel; alt: string; petit: boolean }>();
  const file: Element[] = [];
  let rappel = 0;

  function peindre(el: Element): void {
    const x = visuels.get(el);
    if (!x || x.v.genre === 'signe') return;
    visuels.delete(el);
    const trouvees = x.v.cles.map(url);
    // Une pile sans son dessin du dessus n'a pas de sens ; une rangée montre ce qu'elle a.
    const absente = x.v.genre === 'pile' ? trouvees.at(-1) === '' : trouvees.every((u) => u === '');
    if (absente) {
      el.classList.add('cat-avenir');
      el.textContent = x.petit ? '' : T.aVenir;
      return;
    }
    const sol = x.petit || !x.v.fond ? '' : url(x.v.fond);
    if (sol) {
      el.classList.add('cat-sur-sol');
      (el as HTMLElement).style.backgroundImage = `url("${sol}")`;
    }
    trouvees.forEach((u, i) => {
      if (!u) {
        if (x.v.genre === 'rangee') el.append(Object.assign(document.createElement('i'), { className: 'cat-trou' }));
        return;
      }
      const img = document.createElement('img');
      img.decoding = 'async';
      img.alt = i === trouvees.length - 1 ? x.alt : '';
      img.draggable = false;
      img.src = u;
      el.append(img);
    });
  }
  function avancer(): void {
    rappel = 0;
    const fin = performance.now() + TRANCHE_MS;
    while (file.length && performance.now() < fin) {
      const el = file.shift()!;
      if (el.isConnected) peindre(el);
    }
    if (file.length) rappel = requestAnimationFrame(avancer);
  }
  const observateur = new IntersectionObserver((entrees) => {
    for (const e of entrees) if (e.isIntersecting) {
      observateur.unobserve(e.target);
      file.push(e.target);
    }
    if (file.length && !rappel) rappel = requestAnimationFrame(avancer);
    // scrollMargin : sans lui, la marge ne vaut pas dans une zone qui défile.
  }, { rootMargin: '300px', scrollMargin: '300px' } as IntersectionObserverInit);

  return {
    boite(v, alt, petit = false) {
      const el = document.createElement('span');
      el.className = `cat-img cat-img-${v.genre}${petit ? ' cat-petit' : ''}`;
      if (v.genre === 'signe') {
        el.textContent = v.texte;
      } else {
        if (v.genre === 'rangee') el.dataset.n = String(v.cles.length);
        visuels.set(el, { v, alt, petit });
        observateur.observe(el);
      }
      return el;
    },
    arreter() {
      observateur.disconnect();
      cancelAnimationFrame(rappel);
      file.length = 0;
    },
  };
}
