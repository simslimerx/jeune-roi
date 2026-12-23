// Minerais, pierres taillées et éclats, communs aux gisements, icônes et bâtiments.
import { rocher } from './motifs';
import { SC, cercle, contour, doux, eclaire, ellipse, groupe, hasard, n, poly, trait, type Pt } from './outils';

/** Tas de minerai : gangue de roche, pépites de la couleur du gisement. */
export function tas(c: string, pepite: string, eclat = false): string {
  const r = hasard(Math.round(parseInt(c.slice(1), 16)));
  const p = (x: number, y: number, t: number): string => poly([[x - t, y], [x - t * 0.4, y - t * 0.9], [x + t * 0.6, y - t * 0.7], [x + t, y + t * 0.2], [x, y + t * 0.7]], pepite, 'stroke-width=".8"') + trait(`M${n(x - t * 0.5)} ${n(y - t * 0.3)}L${n(x + t * 0.1)} ${n(y - t * 0.5)}`, '#fff8e0', 0.9, 'stroke-opacity=".85"');
  return ellipse(33, 50, 29, 9, doux('#1c1420', 0.5)) + rocher(33, 32, 13, c, r) + rocher(18, 45, 13, c, r) + rocher(44, 45, 12.5, c, r) + rocher(32, 53, 8, eclaire(c, 0.08), r) + p(15, 38, 3.8) + p(23, 45, 2.8) + p(31, 24, 3.4) + p(42, 38, 4) + p(49, 43, 3) + p(31, 49, 2.8) + (eclat ? etincelle(50, 18, 7) + etincelle(12, 25, 4.5) : '');
}
export function taille(x: number, y: number, t: number, base: string, clair: string, sombre: string): string {
  const forme: Pt[] = [[-8, -10], [8, -10], [15, -2], [0, 14], [-15, -2]];
  return groupe(
    poly(forme, base, `stroke="${contour(sombre)}" stroke-width="${n(1.5 / t)}" stroke-linejoin="round"`) + poly([[-8, -10], [-4, -2], [-15, -2]], clair, SC) + poly([[-15, -2], [-4, -2], [0, 14]], eclaire(base, 0.18), SC) + poly([[8, -10], [15, -2], [4, -2]], base, SC) + poly([[15, -2], [0, 14], [4, -2]], sombre, SC) +
    poly([[-8, -10], [8, -10], [4, -2], [-4, -2]], eclaire(clair, 0.5), SC) + trait('M-14 -2H14M-4 -2L0 13L4 -2M-8 -10L-4 -2L0 -10L4 -2L8 -10', contour(sombre), 0.5 / t, 'stroke-opacity=".6"'),
    `translate(${x} ${y}) scale(${t})`);
}
export function etincelle(x: number, y: number, t: number, c = '#ffffff'): string {
  const p: Pt[] = [];
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = i % 2 ? t * 0.26 : t; p.push([x + Math.cos(a) * l, y + Math.sin(a) * l]); }
  return cercle(x, y, t * 1.1, doux(c, 0.55)) + poly(p, c, 'stroke="#5a5060" stroke-width=".6"');
}
export const cube = (x: number, y: number, t: number): string =>
  poly([[x, y - t], [x + t, y - t / 2], [x, y], [x - t, y - t / 2]], '#ffffff', 'stroke="#6f8494" stroke-width=".9"') + poly([[x - t, y - t / 2], [x, y], [x, y + t], [x - t, y + t / 2]], '#dfe9ee', 'stroke="#6f8494" stroke-width=".9"') + poly([[x + t, y - t / 2], [x, y], [x, y + t], [x + t, y + t / 2]], '#9fb6c4', 'stroke="#6f8494" stroke-width=".9"') + trait(`M${n(x - t * 0.6)} ${n(y - t * 0.1)}v${n(t * 0.5)}`, '#ffffff', 1.4);
