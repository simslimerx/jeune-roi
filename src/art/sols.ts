// Sols 'g.<terrain>.<v>' : texture peinte sans objets, 64 × 64, opaque.
//
// Raccords : tout ce qui touche un bord vient d'un tirage COMMUN aux 4 variantes et
// se répète de l'autre côté ; ce qui change d'une variante à l'autre reste à l'intérieur.
import { Terrain } from '../contracts';
import { TERRAIN_COULEURS, hex } from './palette';
import { SC, carre, doux, eclaire, ellipse, fonce, hasard, mel, n, rect, trait, type Famille, type Rng } from './outils';

const VARIANTES = 4;

type Touche = 'herbe' | 'herbeSeche' | 'mousse' | 'sable' | 'roche' | 'terre' | 'eau' | 'vase';
interface Sol { touche: Touche; clair: string; sombre: string; accent: string }

const S = (t: number, touche: Touche, accent: string, contraste: number): Sol => {
  const b = hex(TERRAIN_COULEURS[t]!);
  return { touche, clair: eclaire(b, contraste * 1.3), sombre: fonce(b, contraste), accent };
};
const SOLS: Record<number, Sol> = {
  [Terrain.Mer]: S(0, 'eau', '#3f78a6', 0.14),
  [Terrain.Cote]: S(1, 'sable', '#b8935a', 0.09),
  [Terrain.Lac]: S(2, 'eau', '#6cbcc4', 0.12),
  [Terrain.Riviere]: S(3, 'eau', '#c4e6f0', 0.12),
  [Terrain.Plaine]: S(4, 'herbeSeche', '#a98f3a', 0.12),
  [Terrain.Prairie]: S(5, 'herbe', '#a9cc68', 0.13),
  [Terrain.Foret]: S(6, 'mousse', '#5d8a48', 0.16),
  [Terrain.Colline]: S(7, 'terre', '#8f9648', 0.13),
  [Terrain.Montagne]: S(8, 'roche', '#84907a', 0.14),
  [Terrain.Marais]: S(9, 'vase', '#4f6b66', 0.15),
  [Terrain.Fleuve]: S(10, 'eau', '#82b9e2', 0.13),
};
const DENSITE: Record<Touche, number> = { herbe: 60, mousse: 60, vase: 46, herbeSeche: 48, sable: 60, roche: 26, terre: 34, eau: 9 };
const EPAISSEUR: Record<Touche, number> = { herbe: 0.8, mousse: 0.9, vase: 0.9, herbeSeche: 0.8, sable: 1, roche: 1, terre: 0.9, eau: 0.9 };

/** Appelle `f` pour la position et ses copies de l'autre côté des bords touchés. */
function enBoucle(x: number, y: number, m: number, f: (x: number, y: number) => void): void {
  for (const dx of [-64, 0, 64]) for (const dy of [-64, 0, 64]) {
    const X = x + dx, Y = y + dy;
    if (X > -m && X < 64 + m && Y > -m && Y < 64 + m) f(X, Y);
  }
}

/** Une touche de pinceau minuscule, en morceau de chemin. */
function coup(t: Touche, x: number, y: number, r: Rng): string {
  const k = 0.6 + r() * 0.8;
  switch (t) {
    case 'herbe': case 'mousse': case 'vase': return `M${n(x)} ${n(y)}l${n((r() - 0.5) * 1.6)} ${n(-2 * k)}`;
    case 'herbeSeche': return `M${n(x)} ${n(y)}l${n(1 + r())} ${n(-2.2 * k)}`;
    case 'eau': return `M${n(x)} ${n(y)}q${n(2.5 * k)} ${n(-1.2 * k)} ${n(5 * k)} 0`;
    case 'sable': return `M${n(x)} ${n(y)}h.1`;
    default: return `M${n(x)} ${n(y)}l${n(1.8 * k)} ${n((r() - 0.3) * 1.2)}`;
  }
}

function sol(t: number, v: number): string {
  const { touche, clair, sombre, accent } = SOLS[t]!;
  const base = hex(TERRAIN_COULEURS[t]!);
  const eau = touche === 'eau';
  const commun = hasard(500 + t * 31);
  const propre = hasard(9000 + t * 131 + v * 17);
  let s = rect(-1, -1, 66, 66, base, SC);
  // Lavis communs à cheval sur les bords, puis lavis propres à la variante.
  // Les lavis communs restent très légers : ils reviennent à chaque case.
  const lavis = (x: number, y: number, a: number, i: number): string =>
    ellipse(x, y, a * (eau ? 1.5 : 1.15), a * (eau ? 0.5 : 0.75), doux([clair, sombre, clair, sombre, mel(base, accent, 0.6)][i % 5]!, eau ? 0.26 : 0.3));
  for (let i = 0; i < 9; i++) {
    const long = commun() * 64, bord = (commun() - 0.5) * 10, a = 9 + commun() * 11;
    const [x, y] = i % 2 ? [long, bord] : [bord, long];
    enBoucle(x!, y!, 30, (X, Y) => (s += lavis(X, Y, a, i)));
  }
  for (let i = 0; i < 10; i++) {
    const a = 5 + propre() * 9, rx = a * 1.15, ry = a * (eau ? 0.45 : 0.8);
    s += ellipse(rx + propre() * (64 - 2 * rx), ry + propre() * (64 - 2 * ry), rx, ry, doux(i % 2 ? sombre : clair, eau ? 0.4 : 0.42));
  }
  // Touches de pinceau, en trois tons.
  const d = ['', '', ''];
  const dense = DENSITE[touche];
  for (let i = 0; i < dense; i++) {
    const x = commun() * 64, y = commun() * 64, g = 1 + Math.floor(commun() * 1e6);
    if (x > 6 && x < 58 && y > 6 && y < 58) continue; // seules les touches de bord sont communes
    enBoucle(x, y, 7, (X, Y) => (d[i % 3] += coup(touche, X, Y, hasard(g))));
  }
  for (let i = 0; i < dense; i++) d[i % 3] += coup(touche, 6 + propre() * (eau ? 46 : 51), 7 + propre() * 50, propre);
  [clair, sombre, accent].forEach((c, i) => (s += trait(d[i]!, c, EPAISSEUR[touche], `stroke-opacity="${eau ? 0.55 : 0.75}"`)));
  // Quelques cailloux, à l'intérieur seulement.
  if (touche === 'roche' || touche === 'terre' || touche === 'sable')
    for (let i = 0; i < (touche === 'roche' ? 7 : 3); i++) {
      const x = 8 + propre() * 48, y = 8 + propre() * 48, a = 0.9 + propre() * 1.3;
      s += ellipse(x + 0.4, y + 0.5, a * 1.2, a * 0.8, sombre, SC) + ellipse(x, y, a, a * 0.7, eclaire(base, 0.3), SC);
    }
  return s;
}

export const SOLS_PEINTS: Famille = {};
TERRAIN_COULEURS.forEach((_, t) => {
  for (let v = 0; v < VARIANTES; v++) SOLS_PEINTS[`g.${t}.${v}`] = carre(() => sol(t, v));
});
