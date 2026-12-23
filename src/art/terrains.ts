// Tuiles de terrain 't.<terrain>.<v>' : 11 terrains × 4 variantes, carrées et opaques.
//
// Raccords : le fond est un aplat identique pour les 4 variantes. Seules des
// taches de très faible contraste traversent les bords ; elles sont communes aux
// variantes et répétées de l'autre côté. Les motifs nets restent à l'intérieur.
import { Terrain } from '../contracts';
import { TERRAIN_COULEURS, hex } from './palette';
import { cercle, chemin, document64, ellipse, hasard, n, poly, rect, trait, type Famille, type Pt } from './outils';

export const VARIANTES = 4;
type Rng = () => number;

/** Taches communes à cheval sur les bords, répétées pour se raccorder. */
function taches(couleur: string, graine: number, plat = 0.6): string {
  const r = hasard(graine);
  let s = '';
  for (let i = 0; i < 2; i++) {
    const p = 12 + i * 30 + r() * 10;
    const q = 14 + i * 28 + r() * 10;
    const a = 7 + r() * 6;
    const b = a * plat;
    for (const d of [0, 64]) s += ellipse(p, d, a, b, couleur) + ellipse(d, q, a, b, couleur);
  }
  return s;
}

/** Décale légèrement des positions posées à la main. */
const bouge = (p: readonly Pt[], r: Rng, d = 2): Pt[] => p.map(([x, y]) => [x + (r() - 0.5) * 2 * d, y + (r() - 0.5) * 2 * d]);

/** Vaguelette en deux arcs, largeur l. */
const vague = (x: number, y: number, l: number, h: number): string =>
  `M${n(x - l / 2)} ${n(y)}q${n(l / 4)} ${n(-h)} ${n(l / 2)} 0t${n(l / 2)} 0`;

// ── Eaux ──

const POS_EAU: readonly (readonly Pt[])[] = [
  [[20, 16], [45, 33], [19, 50]],
  [[43, 14], [19, 31], [44, 51]],
  [[24, 12], [43, 27], [21, 41], [44, 52]],
  [[42, 19], [22, 46]],
];

function mer(v: number, r: Rng): string {
  let s = taches('#1a4475', 11);
  for (const [x, y] of bouge(POS_EAU[v]!, r, 2)) {
    // Crêtes pointues, comme sur les vieilles cartes marines.
    s += trait(`M${n(x - 14)} ${n(y - 3)}q5 7 9.5 0q4.5 7 9 0q4.5 7 9.5 0`, '#6ba3d8', 2.6);
    s += trait(`M${n(x - 8)} ${n(y + 4)}q4 5 8 0q4 5 8 0`, '#2f629d', 2.2);
  }
  return s;
}

function lac(v: number, r: Rng): string {
  let s = taches('#278ea1', 12, 0.35);
  for (const [x, y] of bouge(POS_EAU[v]!, r, 3)) {
    // Eau calme : reflets plats et horizontaux.
    s += trait(`M${n(x - 11)} ${n(y)}h${n(17 + r() * 5)}`, '#9adfe2', 2.6);
    s += trait(`M${n(x - 4)} ${n(y + 5)}h${n(10 + r() * 4)}`, '#62bccb', 2.2);
  }
  if (v === 3) {
    for (const [x, y] of [[46, 44], [38, 51]] as Pt[])
      s += chemin(`M${x} ${y}L${x + 5} ${y - 3}A6 4.4 0 1 0 ${x + 6} ${y + 1}Z`, '#3f8f4c', 'stroke="#24603a" stroke-width="1.4"');
    s += cercle(39, 48, 2, '#fbe3ee');
  }
  return s;
}

const galet = (x: number, y: number, t: number): string =>
  ellipse(x, y, t, t * 0.75, '#a9b2b4', 'stroke="#4b6a80" stroke-width="1.5"') + ellipse(x - t * 0.25, y - t * 0.25, t * 0.4, t * 0.25, '#dfe6e4');

function riviere(v: number, r: Rng): string {
  let s = taches('#70bbe3', 13, 0.4);
  for (const [x, y] of bouge(POS_EAU[v]!, r, 3)) {
    s += trait(vague(x, y, 24, 7), '#e4f7ff', 2.8);
    s += trait(vague(x + 2, y + 6, 16, 5), '#4b9fd2', 2.2);
  }
  if (v === 1) s += galet(48, 32, 5) + galet(41, 35, 3.5);
  if (v === 3) s += galet(20, 24, 5) + galet(47, 42, 4);
  return s;
}

function fleuve(v: number, r: Rng): string {
  let s = taches('#357ac3', 14, 0.4);
  for (const [x, y] of bouge(POS_EAU[v]!, r, 1.5)) {
    // Courant ample : longues ondulations.
    s += trait(vague(x, y, 28, 8), '#8cc4f4', 3);
    s += trait(vague(x + 1, y + 5, 20, 6), '#2765ab', 2.4);
  }
  return s;
}

// ── Terres basses ──

function cote(v: number, r: Rng): string {
  let s = taches('#e9d197', 21, 0.45);
  for (const [x, y] of bouge(POS_EAU[v]!, r, 3)) s += trait(`M${n(x - 10)} ${n(y)}q10 -6 20 0`, '#cfae6b', 2.2);
  for (let i = 0; i < 9; i++) s += cercle(6 + r() * 52, 6 + r() * 52, 1.1 + r() * 0.5, '#bd9753');
  if (v === 0) {
    // Étoile de mer.
    const b: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - 1.3;
      const l = i % 2 ? 2.8 : 7;
      b.push([44 + Math.cos(a) * l, 17 + Math.sin(a) * l]);
    }
    s += poly(b, '#e5783f', 'stroke="#9a4520" stroke-width="1.5" stroke-linejoin="round"');
  }
  if (v === 2) s += chemin('M14 27a6 6 0 0 1 12 0l-6 5z', '#fdf3e2', 'stroke="#b08050" stroke-width="1.5" stroke-linejoin="round"') + trait('M20 31v-7M20 31l-3 -6M20 31l3 -6', '#d9a987', 1.1);
  if (v === 3) s += galet(44, 40, 4.5) + galet(37, 43, 3);
  return s;
}

const POS_TOUFFES: readonly (readonly Pt[])[] = [
  [[16, 22], [44, 21], [31, 38], [50, 49], [13, 53]],
  [[28, 21], [50, 27], [14, 38], [38, 53]],
  [[13, 21], [36, 25], [52, 42], [22, 48]],
  [[46, 21], [19, 28], [44, 43], [18, 54]],
];

function plaine(v: number, r: Rng): string {
  let s = taches('#d1cd66', 31);
  for (const [x, y] of bouge(POS_TOUFFES[v]!, r)) {
    // Épis blonds : tiges penchées et grains ocre.
    const t = (dx: number, h: number): string =>
      trait(`M${n(x)} ${n(y)}q${n(dx * 0.2)} ${n(-h * 0.6)} ${n(dx)} ${n(-h)}`, '#a48f2f', 1.7) +
      ellipse(x + dx, y - h, 1.8, 3.2, '#c0862a', `transform="rotate(${n(dx * 4)} ${n(x + dx)} ${n(y - h)})"`);
    s += t(-5, 9) + t(5, 9) + t(0, 12);
  }
  for (let i = 0; i < 5; i++) {
    const x = 7 + r() * 45, y = 7 + r() * 50;
    s += trait(`M${n(x)} ${n(y)}h${n(4 + r() * 3)}`, '#bcb850', 1.8);
  }
  return s;
}

function prairie(v: number, r: Rng): string {
  let s = taches('#7cb84e', 32);
  for (const [x, y] of bouge(POS_TOUFFES[v]!, r))
    s += trait(`M${n(x - 5)} ${n(y - 6)}q1 5 4 7M${n(x)} ${n(y - 9)}v10M${n(x + 5)} ${n(y - 6)}q-1 5 -4 7`, '#4b8a32', 2.2);
  const fleurs = ['#fffbe8', '#f7d64a', '#f2a0b8'];
  for (const [x, y] of bouge(POS_TOUFFES[(v + 1) % 4]!, r, 3)) {
    const f = fleurs[Math.floor(r() * 3)]!;
    s += cercle(x, y, 2.5, f) + cercle(x, y, 1, f === fleurs[1] ? '#fffbe8' : '#e09a28');
  }
  return s;
}

const ARBRE = 'stroke="#163a1d" stroke-width="1.8" stroke-linejoin="round"';

function feuillu(x: number, y: number, t: number, c: string): string {
  return (
    ellipse(x + 1.5, y + t * 0.75, t * 0.95, t * 0.45, '#214f28') +
    rect(x - 1.6, y + t * 0.4, 3.2, t * 0.6, '#5b3a1e') +
    chemin(
      `M${n(x - t)} ${n(y)}a${n(t * 0.55)} ${n(t * 0.55)} 0 0 1 ${n(t * 0.45)} ${n(-t * 0.75)}a${n(t * 0.65)} ${n(t * 0.65)} 0 0 1 ${n(t * 1.1)} 0a${n(t * 0.55)} ${n(t * 0.55)} 0 0 1 ${n(t * 0.45)} ${n(t * 0.75)}a${n(t * 0.5)} ${n(t * 0.5)} 0 0 1 ${n(-t * 0.6)} ${n(t * 0.55)}h${n(-t * 0.8)}a${n(t * 0.5)} ${n(t * 0.5)} 0 0 1 ${n(-t * 0.6)} ${n(-t * 0.55)}z`,
      c, ARBRE) +
    ellipse(x - t * 0.3, y - t * 0.5, t * 0.4, t * 0.28, '#7dbb58')
  );
}

function sapin(x: number, y: number, t: number, c: string): string {
  const etage = (dy: number, l: number, h: number): string =>
    poly([[x, y + dy - h], [x + l, y + dy], [x - l, y + dy]], c, ARBRE) +
    poly([[x - 0.5, y + dy - h + 2.5], [x - 0.5, y + dy - 1.5], [x - l + 3, y + dy - 1.5]], '#5a9c55');
  return ellipse(x + 1.5, y + t * 0.85, t * 0.8, t * 0.32, '#214f28') + rect(x - 1.6, y + t * 0.5, 3.2, t * 0.5, '#5b3a1e') + etage(t * 0.65, t * 0.85, t * 1.1) + etage(t * 0.05, t * 0.65, t * 1.1);
}

/** [x, y, taille, essence : 0 feuillu, 1 sapin] */
const PLANS_FORET: readonly (readonly (readonly [number, number, number, 0 | 1])[])[] = [
  [[17, 15, 10, 0], [44, 17, 11, 0], [30, 33, 11, 0], [51, 43, 10, 0], [15, 48, 11, 0]],
  [[15, 18, 12, 1], [36, 15, 12, 1], [51, 28, 10, 1], [23, 40, 13, 1], [45, 48, 12, 1]],
  [[17, 17, 11, 0], [44, 17, 12, 1], [31, 34, 12, 1], [51, 44, 11, 0], [14, 48, 11, 1]],
  [[33, 14, 11, 0], [12, 27, 10, 1], [50, 29, 11, 0], [28, 42, 12, 0], [49, 49, 10, 1]],
];

function foret(v: number, r: Rng): string {
  // Sous-bois plus clair à cheval sur les bords : la forêt reste continue d'une case à l'autre.
  let s = taches('#38783b', 41, 0.75) + taches('#38783b', 47, 0.75);
  const verts = ['#3f8a42', '#4c9747', '#377d40'];
  for (const [x, y, t, e] of PLANS_FORET[v]!) {
    const X = x + (r() - 0.5) * 2, Y = y + (r() - 0.5) * 2;
    s += e ? sapin(X, Y, t, '#34753f') : feuillu(X, Y, t, verts[Math.floor(r() * 3)]!);
  }
  return s;
}

// ── Reliefs ──

/** Butte arrondie : versant éclairé à gauche, ombré à droite. */
function butte(x: number, y: number, l: number, h: number): string {
  return (
    chemin(`M${n(x - l)} ${n(y)}Q${n(x - l * 0.75)} ${n(y - h)} ${n(x)} ${n(y - h)}Q${n(x + l * 0.75)} ${n(y - h)} ${n(x + l)} ${n(y)}Q${n(x)} ${n(y + 5)} ${n(x - l)} ${n(y)}Z`, '#d8a565', 'stroke="#6f431d" stroke-width="2" stroke-linejoin="round"') +
    chemin(`M${n(x + l * 0.1)} ${n(y - h + 1)}Q${n(x + l * 0.7)} ${n(y - h + 1)} ${n(x + l - 1.6)} ${n(y - 0.6)}Q${n(x + l * 0.6)} ${n(y + 2)} ${n(x + l * 0.2)} ${n(y + 1.6)}Q${n(x + l * 0.6)} ${n(y - h * 0.4)} ${n(x + l * 0.1)} ${n(y - h + 1)}Z`, '#96602d') +
    trait(`M${n(x - l * 0.6)} ${n(y - h * 0.3)}q${n(l * 0.15)} ${n(-h * 0.35)} ${n(l * 0.4)} ${n(-h * 0.42)}`, '#f0cb8e', 2)
  );
}

function colline(v: number, r: Rng): string {
  let s = taches('#ae743b', 51);
  const plans: readonly (readonly [number, number, number, number])[][] = [
    [[42, 25, 17, 15], [21, 48, 18, 17]],
    [[20, 24, 15, 14], [41, 50, 20, 19]],
    [[32, 21, 16, 13], [17, 43, 13, 13], [46, 53, 15, 15]],
    [[45, 22, 14, 13], [29, 47, 23, 20]],
  ];
  for (const [x, y, l, h] of plans[v]!) s += butte(x + (r() - 0.5) * 2, y + (r() - 0.5) * 2, l, h);
  for (const [x, y] of [[8, 12], [56, 36], [8, 58]] as Pt[]) s += trait(`M${n(x - 2)} ${n(y)}l-1 -4M${n(x + 1)} ${n(y)}l2 -4`, '#7d8a3a', 1.8);
  return s;
}

/** Pic : face claire, face sombre, sommet enneigé en dents. k décale le sommet. */
function pic(x: number, y: number, l: number, h: number, k: number): string {
  const c = x + k;
  const g = (f: number): number => c + (x - l - c) * f;
  const d = (f: number): number => c + (x + l - c) * f;
  const Y = (f: number): number => y - h + h * f;
  return (
    poly([[c, y - h], [x + l, y], [c + l * 0.1, y + 3], [x - l, y]], '#b9bac2', 'stroke="#45444f" stroke-width="2.2" stroke-linejoin="round"') +
    poly([[c, y - h + 1.5], [x + l - 2, y - 0.6], [c + l * 0.1, y + 1.9], [c + l * 0.22, y - h * 0.45]], '#6e6d7a') +
    poly([[c, y - h], [d(0.4), Y(0.4)], [d(0.2), Y(0.36)], [c + 1, Y(0.52)], [g(0.2), Y(0.36)], [g(0.42), Y(0.42)]], '#fdfbf4', 'stroke="#45444f" stroke-width="1.4" stroke-linejoin="round"') +
    trait(`M${n(g(0.62))} ${n(Y(0.72))}l${n(l * 0.18)} ${n(h * 0.12)}`, '#8c8c98', 1.8)
  );
}

function montagne(v: number, r: Rng): string {
  let s = taches('#8f909a', 61);
  const plans: readonly (readonly [number, number, number, number, number])[][] = [
    [[44, 33, 16, 25, 2], [24, 57, 20, 37, -1]],
    [[20, 32, 16, 25, 0], [40, 58, 21, 39, 2]],
    [[33, 35, 22, 30, -3], [16, 58, 13, 20, 1], [46, 59, 14, 21, 0]],
    [[31, 57, 26, 50, 2], [52, 59, 9, 14, 0]],
  ];
  for (const [x, y, l, h, k] of plans[v]!) s += pic(x + (r() - 0.5), y + (r() - 0.5), l, h, k);
  return s;
}

function marais(v: number, r: Rng): string {
  let s = taches('#647257', 71);
  const flaques: readonly Pt[][] = [
    [[40, 20], [22, 47]],
    [[22, 20], [41, 47]],
    [[36, 15], [19, 35], [43, 52]],
    [[40, 25], [24, 50]],
  ];
  const p = bouge(flaques[v]!, r);
  p.forEach(([x, y], i) => {
    const l = i === 0 ? 15 : 13;
    s += ellipse(x, y, l, 6.5, '#48646a', 'stroke="#3a4a3c" stroke-width="1.8"') + trait(`M${n(x - l * 0.5)} ${n(y - 1)}h${n(l * 0.7)}`, '#93b1ac', 1.9);
  });
  for (const [x, y] of p) {
    // Roseaux à massettes brunes, côté centre de la tuile.
    const q = x > 32 ? -1 : 1;
    const X = x + q * 13;
    s += trait(`M${n(X)} ${n(y + 4)}v-15M${n(X + q * 5)} ${n(y + 5)}v-10M${n(X)} ${n(y + 4)}q${n(-q)} -5 ${n(-q * 5)} -8`, '#3a4a2a', 1.9);
    s += trait(`M${n(X)} ${n(y - 12)}v5M${n(X + q * 5)} ${n(y - 6)}v4`, '#5a3317', 3.8);
  }
  return s;
}

const DESSINS: Record<number, (v: number, r: Rng) => string> = {
  [Terrain.Mer]: mer,
  [Terrain.Cote]: cote,
  [Terrain.Lac]: lac,
  [Terrain.Riviere]: riviere,
  [Terrain.Plaine]: plaine,
  [Terrain.Prairie]: prairie,
  [Terrain.Foret]: foret,
  [Terrain.Colline]: colline,
  [Terrain.Montagne]: montagne,
  [Terrain.Marais]: marais,
  [Terrain.Fleuve]: fleuve,
};

export const TERRAINS: Famille = {};
TERRAIN_COULEURS.forEach((couleur, t) => {
  for (let v = 0; v < VARIANTES; v++) {
    TERRAINS[`t.${t}.${v}`] = () =>
      document64(rect(-1, -1, 66, 66, hex(couleur)) + DESSINS[t]!(v, hasard(1000 + t * 97 + v * 13)));
  }
});
