// Routes 'r.<niveau>.<masque>' : rubans sur fond transparent. Chaque bras part du milieu du
// bord ; tout motif est tracé du bord vers le centre, donc identique des deux côtés du raccord.
import { carre, chemin, eclaire, fonce, hasard, n, rond, SC, trait, type Famille, type Pt } from './outils';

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

/** Niveau 1 : chemin de terre. Les niveaux 2 et 3 viendront avec le catalogue. */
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

export const ROUTES: Famille = {};
for (let m = 0; m < 16; m++) ROUTES[`r.1.${m}`] = carre(() => chemin1(m));
