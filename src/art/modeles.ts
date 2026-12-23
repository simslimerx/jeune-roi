// Modèles de bâtiments : une bâtisse qui grandit en 5 stades, toujours au même endroit.
//   1 abri de fortune · 2 cabane de planches et chaume · 3 colombages, tuiles, cheminée
//   4 grande bâtisse de pierre à étage · 5 établissement prospère, tour, bannière, rives dorées
import { P, banniere, boite, caisse, chaume, cheminee, colombage, corps, cour, faceX, faceY, fenetre, maconnerie, ombre, pan, planches, porte, poteau, semer, surFace, tonneau, tourRonde, tuiles, type Matiere } from './kit';
import { embleme } from './icones';
import { mel } from './outils';
import { C } from './palette';

export type Stade = 1 | 2 | 3 | 4 | 5;
export type Plan = (s: Stade) => string;
/** Valeur propre à chaque stade. */
export const par = <T>(s: Stade, ...v: [T, T, T, T, T]): T => v[s - 1]!;

export interface Bati {
  /** Couleur de toit : la dominante du bâtiment. */
  toit: string;
  /** 'x' : long pan vers la gauche ; 'y' : pignon vers la gauche. */
  axe: 'x' | 'y';
  mur?: string;
  fume?: boolean;
  meuble?: string;
  /** Sans tour au stade 5. */
  sansTour?: boolean;
}

/** Chaume teinté aux couleurs du métier : la dominante se lit dès le stade 1. */
export const chaumeTeinte = (c: string, k = 0.55): Matiere => chaume(mel(C.chaume, c, k));

/** Bâtisse occupant au plus le rectangle (x, y, dx, dy) de la maquette ; le coin avant reste fixe. */
export function batisse(s: Stade, x0: number, y0: number, dx0: number, dy0: number, b: Bati): string {
  const k = par(s, 0.72, 0.78, 0.9, 1, 1);
  const dx = dx0 * k, dy = dy0 * k, x = x0 + (dx0 - dx) * 0.4, y = y0 + (dy0 - dy);
  const t = tuiles(b.toit), pierre = maconnerie(mel(C.pierreClair, b.mur ?? C.pierreClair, 0.35)), pans = colombage(b.mur ?? C.blanc);
  const petit = Math.min(dx, dy), ht = petit * 0.72;
  const omb = ombre(x + dx / 2, y + dy / 2, (dx + dy) * 0.62);
  const long = b.axe === 'x' ? dx : dy;
  const croisees = (w: number, z: number): string => Array.from({ length: Math.max(2, Math.round(w / 8.5)) }, (_, i, a = Math.max(2, Math.round(w / 8.5))) => fenetre((w * (i + 0.5)) / a - 1.3, z)).join('');
  if (s === 1) {
    // Auvent sur poteaux, fond de planches.
    const o = P(x - 1, y - 1, 18);
    const bas = P(x - 1, y + dy + 1, 11.5);
    return omb + boite(x, y, 0, dx, 1.4, 15, planches(C.boisClair)) + poteau(x, y + dy, 11, 1.5) + caisse(x + 2, y + 3, 0, 5) + tonneau(...P(x + dx * 0.68, y + dy * 0.6), 0.75) + poteau(x + dx, y + dy, 11, 1.5) + poteau(x + dx, y, 16, 1.5) +
      pan({ o, u: [(dx + 2) * 0.9, (dx + 2) * 0.45], v: [bas[0] - o[0], bas[1] - o[1]] }, chaumeTeinte(b.toit), false, false);
  }
  if (s === 2)
    return omb + corps(x, y, dx, dy, 9, ht, b.axe, planches(C.boisClair), chaumeTeinte(b.toit), (w, h) => (b.axe === 'x' ? porte(2.6, h, 5, 7.5) + fenetre(w - 5.6, 3) : porte(w / 2 - 2.5, h, 5, 7.5)), (w) => fenetre(w / 2 - 1.4, 3));
  if (s === 3)
    return omb + corps(x, y, dx, dy, 11.5, ht, b.axe, pans, t, (w, h) => (b.axe === 'x' ? porte(2.8, h, 5.4, 8.3) + fenetre(w * 0.52, 3.2) + fenetre(w - 5.4, 3.2) : porte(w / 2 - 2.7, h, 5.4, 8.3) + fenetre(2.2, 3.2) + fenetre(w - 4.8, 3.2) + fenetre(w / 2 - 1.3, -5)), (w) => croisees(w, 3.4)) +
      cheminee(x + 3, y + 3, 12 + ht * 0.35, 9, b.fume ?? false);
  const h1 = par(s, 0, 0, 0, 10, 11), h2 = par(s, 0, 0, 0, 9, 10.5);
  const rive = s === 5 ? C.or : C.boisSombre;
  const tourne = (s === 5 && !b.sansTour ? tourRonde(x + 1, y + 1, 0, 4.8, h1 + h2 + ht * 0.75 + 5, C.pierreClair, b.toit, 13) : '');
  return omb + tourne + boite(x, y, 0, dx, dy, h1, pierre) + surFace(faceY(x, y + dy, 0, dx, h1), (w, h) => porte(w / 2 - 3.2, h, 6.4, h1 - 1.6) + fenetre(2.6, 3) + fenetre(w - 5.4, 3)) + surFace(faceX(x + dx, y, 0, dy, h1), (w) => croisees(w, 3)) +
    corps(x, y, dx, dy, h2, ht, b.axe, s === 5 ? pierre : pans, t, (w) => croisees(w, 3) + (s === 5 ? (b.axe === 'y' ? banniere(w / 2 - 2, -ht * 0.55, 4, 8, b.toit, b.meuble ?? C.orClair) : banniere(w * 0.27, 1.5, 3.4, 8, b.toit, b.meuble ?? C.orClair) + banniere(w * 0.73 - 3.4, 1.5, 3.4, 8, b.toit, b.meuble ?? C.orClair)) : ''),
      (w) => croisees(w, 3) + (s === 5 && b.axe === 'x' ? fenetre(w / 2 - 1.4, -ht * 0.4) : ''), rive, h1) + cheminee(x + long * 0.2 + 2, y + 3, h1 + h2 + ht * 0.4, 10, b.fume ?? false);
}

/** Dépendance simple : cabanon de planches, puis de pierre au stade 5. */
export const annexe = (s: Stade, x: number, y: number, dx: number, dy: number, axe: 'x' | 'y', toit: string): string =>
  ombre(x + dx / 2, y + dy / 2, (dx + dy) * 0.6) + corps(x, y, dx, dy, s === 5 ? 12 : 8.5, Math.min(dx, dy) * 0.65, axe, s >= 5 ? maconnerie(C.pierreClair) : planches(C.boisClair), s >= 3 ? tuiles(toit) : chaumeTeinte(toit), (w, h) => porte(w / 2 - 2.6, h, 5.2, 7), (w) => fenetre(w / 2 - 1.4, 3), s === 5 ? C.or : C.boisSombre);

/** Cour dont la taille suit le stade. */
export const terrainBati = (s: Stade, c = '#b79666'): string => cour(par(s, 33, 36, 41, 45, 47), par(s, 16, 17, 19.5, 21, 22), s === 5 && c === '#b79666' ? '#bba98a' : c);

/** Emblème posé en un point de la maquette ; grandit un peu avec le stade. */
export const enseigne = (nom: string, s: Stade, x = 6, y = 19, k = 1): string => embleme(nom, ...P(x, y), par(s, 0.44, 0.46, 0.49, 0.52, 0.55) * k);

export interface Atelier extends Bati { graine: number }
/** Atelier complet : cour, bâtisse, annexe à partir du stade 3. */
export function maison(s: Stade, a: Atelier): string {
  semer(a.graine * 10 + s);
  const gauche = a.axe === 'y'; // l'annexe se range du côté libre
  const an = s < 3 ? '' : gauche ? annexe(s, -26, -15, 15, 13, 'x', a.toit) : annexe(s, 9, -21, 13, 15, 'y', a.toit);
  return terrainBati(s) + (gauche ? an : '') + (gauche ? batisse(s, -10, -25, 23, 25, a) : an + batisse(s, -21, -23, 28, 20, a));
}
/** Atelier, accessoires par stade, puis emblème devant. */
export const metier = (a: Atelier, nom: string, plus: (s: Stade) => string = () => '', x = 6, y = 19, k = 1): Plan => (s) => maison(s, a) + plus(s) + enseigne(nom, s, x, y, k);
