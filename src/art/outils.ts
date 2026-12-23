// Petites fonctions d'aide SVG. Tous les dessins vivent dans un carré de 64 × 64 unités.
import { ENCRE } from './palette';

export type Pt = readonly [number, number];

/** Arrondi court : garde les chaînes SVG légères. */
export const n = (v: number): string => String(Math.round(v * 10) / 10);

const pts = (p: readonly Pt[]): string => p.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');

/** `a` = attributs supplémentaires, ex. 'stroke="none"'. */
export const poly = (p: readonly Pt[], fill: string, a = ''): string => `<polygon points="${pts(p)}" fill="${fill}" ${a}/>`;
export const rect = (x: number, y: number, w: number, h: number, fill: string, a = ''): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${a}/>`;
export const cercle = (x: number, y: number, r: number, fill: string, a = ''): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${a}/>`;
export const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, a = ''): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${a}/>`;
export const chemin = (d: string, fill: string, a = ''): string => `<path d="${d}" fill="${fill}" ${a}/>`;
/** Trait seul (sans remplissage), extrémités rondes. */
export const trait = (d: string, couleur: string, ep: number, a = ''): string =>
  `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${n(ep)}" stroke-linecap="round" stroke-linejoin="round" ${a}/>`;

/** Trait doublé d'un contour d'encre : manches, mâts, hampes. */
export const baton = (d: string, couleur: string, ep: number): string => trait(d, ENCRE, ep + 3) + trait(d, couleur, ep);

/** Groupe au contour d'encre net : le style commun à tout ce qui se pose sur la carte. */
export const encre = (contenu: string, ep = 2.2): string =>
  `<g stroke="${ENCRE}" stroke-width="${n(ep)}" stroke-linejoin="round" stroke-linecap="round">${contenu}</g>`;

export const groupe = (contenu: string, transform: string): string => `<g transform="${transform}">${contenu}</g>`;

/** Sans contour (reflets et ombres intérieurs). */
export const SC = 'stroke="none"';

export const document64 = (contenu: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${contenu}</svg>`;

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Une famille d'images : clé -> dessin (chaîne SVG complète). */
export type Famille = Record<string, () => string>;
