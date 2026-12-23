// Routes 'r.<niveau>.<masque>' : rubans sur fond transparent. Chaque bras part du milieu du
// bord ; tout motif est tracé du bord vers le centre, donc identique des deux côtés du raccord.
import { C } from './palette';
import { carre, cercle, chemin, eclaire, fonce, hasard, n, poly, rect, rond, SC, trait, type Famille, type Pt } from './outils';

const N = 1, E = 2, S = 4, O = 8;
const BORDS: Record<number, Pt> = { [N]: [32, 0], [E]: [64, 32], [S]: [32, 64], [O]: [0, 32] };

/** Axe du ruban : courbe d'un bord à l'autre, ou bras droits vers le cœur. Quitte toujours le bord à angle droit. */
function axe(m: number): string {
  const bras = [N, E, S, O].filter((d) => m & d).map((d) => BORDS[d]!);
  const vers = ([x, y]: Pt, k: number): Pt => [x + ((32 - x) / 32) * k, y + ((32 - y) / 32) * k];
  const p = ([x, y]: Pt): string => `${n(x)} ${n(y)}`;
  if (bras.length === 2) {
    const [a, b] = bras as [Pt, Pt];
    const droit = a[0] === b[0] || a[1] === b[1];
    // Ligne droite : méandre en S ; virage : arc ample.
    const dx = droit && a[0] === b[0] ? 8 : 0, dy = droit && !dx ? 7 : 0;
    const c1 = vers(a, droit ? 26 : 24), c2 = vers(b, droit ? 26 : 24);
    return `M${p(vers(a, -4))}L${p(vers(a, 5))}C${p([c1[0] + dx, c1[1] + dy])} ${p([c2[0] - dx, c2[1] - dy])} ${p(vers(b, 5))}L${p(vers(b, -4))}`;
  }
  return bras.map((a) => `M${p(vers(a, -4))}L32 32`).join('') || 'M28 32H36';
}

/** Niveau 1 : chemin de terre. */
function chemin1(m: number): string {
  const r = hasard(40 + m);
  const c = '#b8925c';
  const d = axe(m);
  let cailloux = '', herbe = '';
  for (const k of [N, E, S, O]) if (m & k) for (let i = 0; i < 4; i++) {
    const [x, y] = BORDS[k]!, f = 0.25 + r() * 0.65, e = (r() - 0.5) * 13;
    const X = x + (32 - x) * f + (x === 32 ? e : 0), Y = y + (32 - y) * f + (y === 32 ? e : 0);
    if (Math.abs(e) > 5) herbe += `M${n(X)} ${n(Y)}l-.6 -2M${n(X + 1)} ${n(Y)}l.7 -2.3`; else cailloux += rond(X, Y, 0.7);
  }
  return trait(d, fonce(c, 0.42), 17, 'stroke-opacity=".35"') + trait(d, fonce(c, 0.2), 14.5) + trait(d, c, 12.5) + trait(d, eclaire(c, 0.28), 7.5, 'stroke-opacity=".8"') +
    // Deux ornières : un trait large sombre évidé par un trait clair.
    trait(d, fonce(c, 0.3), 6.4, 'stroke-opacity=".5"') + trait(d, eclaire(c, 0.24), 4.4) + chemin(cailloux || 'M0 0', fonce(c, 0.32), SC) + trait(herbe, '#6d8a3c', 0.9);
}

/** Morceaux du bord vers le cœur, pour des motifs symétriques de part et d'autre d'un raccord. */
function troncons(m: number): string[] {
  const d = axe(m);
  const i = d.indexOf('C');
  if (i < 0) return m ? d.split('M').filter(Boolean).map((q) => 'M' + q) : [d];
  return [d];
}

/** Niveau 2 : route de pierre. Deux rangs de pavés, bordure de moellons. */
function route2(m: number): string {
  const d = axe(m), c = '#a39d92';
  const paves = troncons(m).map((q) => trait(q, eclaire(c, 0.3), 11.5, 'stroke-dasharray="3.2 1" stroke-dashoffset="0"').replace(/stroke-linecap="round"/, 'stroke-linecap="butt"') + trait(q, fonce(c, 0.32), 0.9) + trait(q, eclaire(c, 0.12), 6, 'stroke-dasharray="2 2.2"').replace(/stroke-linecap="round"/, 'stroke-linecap="butt"') + trait(q, fonce(c, 0.32), 0.8)).join('');
  return trait(d, '#2a2028', 19, 'stroke-opacity=".28"') + trait(d, fonce(c, 0.45), 16.5) + trait(d, eclaire(c, 0.12), 14.8, 'stroke-dasharray="4.2 .9"').replace(/stroke-linecap="round"/, 'stroke-linecap="butt"') + trait(d, fonce(c, 0.4), 12.2) + paves;
}
/** Niveau 3 : voie royale. Dalles claires, bordure rouge et filet d'or. */
function route3(m: number): string {
  const d = axe(m), c = '#ddd0b2';
  const butt = (s: string): string => s.replace(/stroke-linecap="round"/, 'stroke-linecap="butt"');
  return trait(d, '#2a2028', 22, 'stroke-opacity=".3"') + trait(d, '#4a2a20', 19.5) + trait(d, '#a4473a', 18) + trait(d, C.or, 14.6) + trait(d, fonce(c, 0.4), 13) + troncons(m).map((q) => butt(trait(q, c, 12.2, 'stroke-dasharray="6.2 .8"')) + trait(q, fonce(c, 0.28), 0.7) + butt(trait(q, eclaire(c, 0.6), 3.4, 'stroke-dasharray="6.2 .8"'))).join('') + (m === 0 || [7, 11, 13, 14, 15].includes(m) ? cercle(32, 32, 8.4, C.or, 'stroke-width=".9"') + cercle(32, 32, 6.4, c, 'stroke-width=".8"') + cercle(32, 32, 2.6, '#a4473a', 'stroke-width=".7"') : '');
}

// ── Ponts : dessinés pour une route ouest-est, puis tournés d'un quart de tour ──

const PONT_COULEURS = [
  { tablier: '#a87c4c', garde: C.boisClair, pile: C.bois },
  { tablier: '#b0a99b', garde: '#cbc4b3', pile: '#8f887c' },
  { tablier: '#e0d4b8', garde: '#f0e6cc', pile: '#b9ab8c' },
] as const;
function pont(niveau: number, grand: boolean, vertical: boolean): string {
  const k = PONT_COULEURS[niveau - 1]!, demi = grand ? 13.5 : 11;
  const bois = niveau === 1;
  // Repère : u le long de la route (0..64), v en travers (-demi..demi).
  const R = (u: number, v: number, a: number, b: number, c: string, extra = ''): string => (vertical ? rect(32 + v, u, b, a, c, extra) : rect(u, 32 + v, a, b, c, extra));
  let s = '';
  // Ombre sur l'eau, toujours vers le bas et la droite.
  s += vertical ? rect(32 + demi, -2, 7, 68, '#0d2c42', `${SC} fill-opacity=".35"`) : rect(-2, 32 + demi, 68, grand ? 13 : 8, '#0d2c42', `${SC} fill-opacity=".35"`);
  // Piles : face sud visible sur un pont ouest-est, avant-becs de part et d'autre sinon.
  for (const u of [32]) {
    const l = grand ? 15 : 8;
    if (vertical) s += poly([[32 - demi, u - l / 2], [32 - demi - (grand ? 7 : 4), u], [32 - demi, u + l / 2]], k.pile, 'stroke-width=".9"') + poly([[32 + demi, u - l / 2], [32 + demi + (grand ? 7 : 4), u], [32 + demi, u + l / 2]], fonce(k.pile, 0.25), 'stroke-width=".9"');
    else s += poly([[u - l / 2, 32 - demi], [u, 32 - demi - (grand ? 6 : 3)], [u + l / 2, 32 - demi]], k.pile, 'stroke-width=".9"');
  }
  if (!vertical) {
    // Flanc sud : arches de pierre ou pieux de bois.
    const h = grand ? 12 : 7, y = 32 + demi - 1;
    s += bois
      ? [6, 22, 42, 58].map((u) => rect(u - 2, y, 4, h, k.pile, 'stroke-width=".9"')).join('') + trait(`M-2 ${y + h * 0.5}H66`, fonce(k.pile, 0.3), 1.6)
      : chemin(`M-2 ${y}H66V${y + h}H60Q60 ${y + 3} 50 ${y + 3}T39 ${y + h}H25Q25 ${y + 3} 14 ${y + 3}T4 ${y + h}H-2Z`, k.pile, 'stroke-width=".9"') + trait(`M4 ${y + h}Q4 ${y + 3} 14 ${y + 3}T25 ${y + h}M39 ${y + h}Q39 ${y + 3} 50 ${y + 3}T60 ${y + h}`, eclaire(k.pile, 0.35), 1);
  }
  s += R(-2, -demi, 68, 2 * demi, k.tablier, 'stroke-width=".9"').replace(/fill="url[^"]*"/, `fill="${k.tablier}"`);
  const pas = bois ? 4 : 8;
  for (let u = 0; u < 64; u += pas) s += R(u + 0.3, -demi + 1, pas - 0.6, 2 * demi - 2, (u / pas) % 2 ? eclaire(k.tablier, 0.16) : fonce(k.tablier, 0.05), SC);
  if (niveau === 3) s += R(-2, -3, 68, 6, '#a4473a', SC) + R(-2, -3.6, 68, 0.9, C.or, SC) + R(-2, 2.7, 68, 0.9, C.or, SC);
  const g = bois ? 2.6 : 3.8;
  for (const v of [-demi - g / 2, demi - g / 2]) {
    s += R(-2, v, 68, g, k.garde, 'stroke-width=".9"').replace(/fill="url[^"]*"/, `fill="${k.garde}"`) + R(-2, v + 0.5, 68, 0.9, eclaire(k.garde, 0.5), SC);
    for (const u of bois ? [0, 16, 32, 48, 64] : [0, 32, 64]) s += R(u - (bois ? 1.6 : 2.6), v - 0.9, bois ? 3.2 : 5.2, g + 1.8, bois ? k.pile : eclaire(k.garde, 0.15), 'stroke-width=".8"');
    if (grand && !bois) s += (vertical ? cercle(32 + v + g / 2, 32, 2, C.or, 'stroke-width=".7"') : cercle(32, 32 + v + g / 2, 2, C.or, 'stroke-width=".7"'));
  }
  return s;
}

export const ROUTES: Famille = {};
for (let m = 0; m < 16; m++) {
  ROUTES[`r.1.${m}`] = carre(() => chemin1(m));
  ROUTES[`r.2.${m}`] = carre(() => route2(m));
  ROUTES[`r.3.${m}`] = carre(() => route3(m));
}
for (let niveau = 1; niveau <= 3; niveau++) for (const sens of ['h', 'v'] as const) {
  ROUTES[`r.${niveau}.pont.${sens}`] = carre(() => pont(niveau, false, sens === 'v'));
  ROUTES[`r.${niveau}.grandpont.${sens}`] = carre(() => pont(niveau, true, sens === 'v'));
}
