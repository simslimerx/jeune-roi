// Boîte à peinture SVG : couleurs, dégradés partagés et formes « peintes ».
//
// Une forme reçoit une couleur de base ; le peintre en tire un dégradé (lumière en
// haut à gauche) et un contour fin de la même teinte, assombrie. Aucun filtre SVG :
// les ombres douces sont des dégradés radiaux, peu coûteux à rastériser.

export type Pt = readonly [number, number];
export type Rng = () => number;

/** Arrondi court : garde les chaînes SVG légères. */
export const n = (v: number): string => String(Math.round(v * 10) / 10);

// ── Couleurs ──

const lire = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Mélange de deux couleurs '#rrggbb', t = part de b. */
export const mel = (a: string, b: string, t: number): string => {
  const x = lire(a), y = lire(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('');
};
export const eclaire = (c: string, t: number): string => mel(c, '#fff3cf', t);
/** Ombre chaude, légèrement violacée : jamais de gris plat. */
export const fonce = (c: string, t: number): string => mel(c, '#23152a', t);
/** Contour de la teinte locale. */
export const contour = (c: string): string => mel(fonce(c, 0.5), '#2a1608', 0.4);

// ── Définitions partagées (dégradés, découpes) ──
// L'identifiant dépend du contenu : deux images d'une même feuille peuvent partager
// un identifiant sans jamais se contredire.

const ids = new Map<string, string>();
const utilisees = new Map<string, string>();

function definir(balise: string, attrs: string, corps: string): string {
  const cle = balise + attrs + corps;
  let id = ids.get(cle);
  if (!id) ids.set(cle, (id = 'd' + ids.size.toString(36)));
  utilisees.set(id, `<${balise} id="${id}" ${attrs}>${corps}</${balise}>`);
  return `url(#${id})`;
}

/** Arrêts : [position, couleur, opacité?]. */
export type Arret = readonly [number, string, number?];
const arrets = (a: readonly Arret[]): string => a.map(([o, c, p]) => `<stop offset="${o}" stop-color="${c}"${p === undefined ? '' : ` stop-opacity="${p}"`}/>`).join('');
export const lineaire = (x1: number, y1: number, x2: number, y2: number, ...a: Arret[]): string => definir('linearGradient', `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`, arrets(a));
export const vertical = (...a: Arret[]): string => lineaire(0, 0, 0, 1, ...a);
export const horizontal = (...a: Arret[]): string => lineaire(0, 0, 1, 0, ...a);
/** Tache douce, opaque au centre et nulle au bord. */
export const doux = (c: string, o: number): string => {
  const u = definir('radialGradient', '', arrets([[0, c, o], [0.55, c, o * 0.6], [1, c, 0]]));
  sansTrait.add(u);
  return u;
};
/** Remplissages fondus : jamais de contour, même dans un groupe qui en impose un. */
const sansTrait = new Set<string>();
export const decoupe = (d: string, contenu: string): string => `<g clip-path="${definir('clipPath', '', `<path d="${d}"/>`)}">${contenu}</g>`;

/** Dégradé de volume d'une couleur : clair en haut à gauche, sombre en bas à droite. */
export const volume = (c: string): string => lineaire(0, 0, 0.75, 1, [0, eclaire(c, 0.34)], [0.45, c], [1, fonce(c, 0.34)]);

// ── Formes ──

/** Sans contour (reflets et ombres intérieurs), couleur telle quelle. */
export const SC = 'stroke="none"';

/** Attributs de peinture : volume et contour local, sauf si `a` fixe un trait. */
function peinture(fill: string, a: string): string {
  if (sansTrait.has(fill)) return `fill="${fill}" ${SC} ${a}`;
  if (!/^#[0-9a-f]{6}$/i.test(fill) || a.includes(SC)) return `fill="${fill}" ${a}`;
  return `fill="${volume(fill)}" ${a.includes('stroke="') ? '' : `stroke="${contour(fill)}" `}${a}`;
}

export const chaine = (p: readonly Pt[]): string => 'M' + p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z';
export const chemin = (d: string, fill: string, a = ''): string => `<path d="${d}" ${peinture(fill, a)}/>`;
export const poly = (p: readonly Pt[], fill: string, a = ''): string => chemin(chaine(p), fill, a);
export const rect = (x: number, y: number, w: number, h: number, fill: string, a = ''): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" ${peinture(fill, a)}/>`;
export const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, a = ''): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" ${peinture(fill, a)}/>`;
export const cercle = (x: number, y: number, r: number, fill: string, a = ''): string => ellipse(x, y, r, r, fill, a);
/** Trait seul (sans remplissage), extrémités rondes. */
export const trait = (d: string, couleur: string, ep: number, a = ''): string =>
  `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${n(ep)}" stroke-linecap="round" stroke-linejoin="round" ${a}/>`;
/** Hampe, manche, mât : contour, corps, filet de lumière. */
export const baton = (d: string, c: string, ep: number): string =>
  trait(d, contour(c), ep + 1.8) + trait(d, c, ep) + trait(d, eclaire(c, 0.4), ep * 0.35, 'transform="translate(-.5 -.4)"');

/** Groupe au contour fin commun (sert aux formes au remplissage translucide ou nul). */
export const encre = (contenu: string, ep = 1.3): string => `<g stroke="#3a2214" stroke-width="${n(ep)}" stroke-linejoin="round" stroke-linecap="round">${contenu}</g>`;
export const groupe = (contenu: string, transform: string): string => `<g transform="${transform}">${contenu}</g>`;

/** Ombre portée douce, étirée vers la droite (lumière en haut à gauche). */
export const ombreSol = (x: number, y: number, rx: number, ry: number, o = 0.5): string => ellipse(x + rx * 0.16, y, rx, ry, doux('#1c1420', o));

/** Contour fermé organique autour d'une ellipse. */
export function tache(x: number, y: number, rx: number, ry: number, r: Rng, nb = 9, ecart = 0.22): string {
  const p: Pt[] = [];
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * 2 * Math.PI;
    const k = 1 - ecart / 2 + (r() - 0.5) * ecart * 2;
    p.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  const m = (i: number): Pt => [(p[i % nb]![0] + p[(i + 1) % nb]![0]) / 2, (p[i % nb]![1] + p[(i + 1) % nb]![1]) / 2];
  let d = `M${n(m(0)[0])} ${n(m(0)[1])}`;
  for (let i = 1; i <= nb; i++) d += `Q${n(p[i % nb]![0])} ${n(p[i % nb]![1])} ${n(m(i)[0])} ${n(m(i)[1])}`;
  return d + 'Z';
}

export const rond = (x: number, y: number, r: number): string => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;

/** Silhouette claire glissée sous le dessin : icônes lisibles sur fond sombre. */
export function lisere(contenu: string, couleur = '#fbe9bd', ep = 3): string {
  return (
    contenu
      .replace(/<[a-z]+ [^>]*stroke="none"[^>]*\/>/g, '')
      .replace(/fill="(?!none)[^"]*"/g, `fill="${couleur}"`)
      .replace(/stroke="[^"]*"/g, `stroke="${couleur}"`)
      .replace(/stroke-dasharray="[^"]*"/g, '')
      .replace(/stroke-width="([\d.]+)"/g, (_, w: string) => `stroke-width="${n(Number(w) + ep)}"`) + contenu
  );
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function hasard(graine: number): Rng {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Images ──

/** Une image : taille en unités (64 = une case), point d'ancrage au sol, dessin paresseux. */
export interface Dessin { w: number; h: number; ax: number; ay: number; dessin: () => string }
export type Famille = Record<string, Dessin>;

/** Image de w × h, ancrée en bas au centre par défaut. */
export const image = (w: number, h: number, dessin: () => string, ax = w / 2, ay = h): Dessin => ({ w, h, ax, ay, dessin });
export const carre = (dessin: () => string): Dessin => image(64, 64, dessin);

/** Document SVG complet, avec seulement les définitions utilisées. */
export function documentSvg(i: Dessin): string {
  utilisees.clear();
  const corps = i.dessin();
  const defs = utilisees.size ? `<defs>${[...utilisees.values()].join('')}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${i.w}" height="${i.h}" viewBox="0 0 ${i.w} ${i.h}">${defs}${corps}</svg>`;
}
