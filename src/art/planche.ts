// Planche de style : montre le catalogue et un paysage assemblé comme le fera la carte.
import { TERRAIN_COUNT, type ArtAtlas } from '../contracts';
import type { CadreAncre } from './atlas';
import { IDS_BATIMENTS } from './batiments';
import { ART, ancre, clesPar } from './index';
import { hasard } from './outils';
import { ROYAUME_COULEURS, TERRAIN_NOMS, hex } from './palette';

const racine = document.getElementById('planche')!;

function el(tag: string, classe = '', texte = ''): HTMLElement {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}
function section(titre: string, note = ''): HTMLElement {
  const s = el('section');
  s.append(el('h2', '', titre));
  if (note) s.append(el('p', '', note));
  racine.append(s);
  return s;
}
/** Image à l'échelle où une case mesure `t` pixels. */
function image(cle: string, t: number, src = ART.dataUrl(cle)): HTMLImageElement {
  const a = ancre(cle)!;
  const i = new Image((a.w * t) / 64, (a.h * t) / 64);
  i.src = src;
  i.alt = i.title = cle;
  return i;
}
/** Image posée sur un sol peint. */
function pose(cle: string, t: number, terrain: number, v = 0): HTMLElement {
  const d = el('span', 'pose');
  d.style.background = `url("${ART.dataUrl(`g.${terrain}.${v}`)}") 0 0 / ${t}px`;
  d.append(image(cle, t));
  return d;
}
function pastille(nom: string, couleur: string): HTMLElement {
  const d = el('div', 'pastille');
  const c = el('i');
  c.style.background = couleur;
  d.append(c, el('span', '', nom));
  return d;
}
function toile(w: number, h: number, css: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.style.width = `${css}px`;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  return [c, x];
}
const cadre = (a: ArtAtlas, cle: string): CadreAncre | undefined => a.frames[cle] as CadreAncre | undefined;
/** Pose une image : (x, y) = pied, en cases ; k = échelle. */
function poser(ctx: CanvasRenderingContext2D, a: ArtAtlas, cle: string, x: number, y: number, T: number, k = 1, miroir = false): void {
  const f = cadre(a, cle);
  if (!f) return;
  const q = (T / a.tileSize) * k;
  ctx.save();
  ctx.translate(x * T, y * T);
  if (miroir) ctx.scale(-1, 1);
  ctx.drawImage(a.canvas, f.x, f.y, f.w, f.h, -f.ax * q, -f.ay * q, f.w * q, f.h * q);
  ctx.restore();
}

// ── Paysage ──
// 0 mer, 1 côte, 2 lac, 3 rivière, 4 plaine, 5 prairie, 6 forêt, 7 colline, 8 montagne, 9 marais, A fleuve.
const CARTE = [
  '00000000001111100000',
  '00011111116666110000',
  '00114455666667711000',
  '01144455566777881100',
  '01455555667788888100',
  '01455225577888877110',
  '01442222553388776610',
  '01442225533776666610',
  '01444455399955566110',
  '001444A3999955561100',
  '0011AAA4455555110000',
  '000AA111111110000000',
];
const LARG = 20, HAUT = 12;
const terrainEn = (x: number, y: number): number => parseInt(CARTE[Math.max(0, Math.min(HAUT - 1, y))]![Math.max(0, Math.min(LARG - 1, x))]!, 16);
const OBJETS: [number, number, string][] = [
  [6, 4, 'b.chateau@2'], [3, 3, 'b.ferme@3'], [2, 5, 'b.moulin@3'], [8, 2, 'b.bucheron@3'], [2, 10, 'b.port@3'], [5, 8, 's.village.3'], [9, 5, 'b.camp'],
  [13, 9, 's.village.0'], [17, 7, 's.camp.0'], [12, 3, 's.fort.0'], [14, 8, 's.capitale.0'], [16, 2, 's.cratere.0'],
  [13, 5, 'd.1'], [10, 5, 'd.9'], [5, 6, 'n.barque'], [1, 1, 'n.barque'],
];
const ROUTE: [number, number][] = [[2, 6], [2, 7], [3, 7], [3, 8], [4, 8], [5, 8], [3, 9], [2, 9], [2, 10], [3, 4], [4, 4], [5, 4], [6, 4], [3, 5], [2, 5], [3, 3], [7, 4], [8, 4], [8, 3], [8, 2], [8, 5], [9, 5]];
const masque = (x: number, y: number): number => {
  const a = (i: number, j: number): boolean => ROUTE.some(([p, q]) => p === i && q === j);
  return (a(x, y - 1) ? 1 : 0) | (a(x + 1, y) ? 2 : 0) | (a(x, y + 1) ? 4 : 0) | (a(x - 1, y) ? 8 : 0);
};

const EAUX = new Set([0, 2, 3, 10]);
/** Bruit de valeur lissé, déterministe. */
function bruit(x: number, y: number): number {
  const h = (i: number, j: number): number => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b - 0.5;
}

/**
 * Sols fondus, comme le shader de la carte : position déformée par un bruit, poids
 * bilinéaires des 4 cases voisines regroupés par terrain puis durcis, écume entre eau et terre.
 */
function solsFondus(atlas: ArtAtlas, T: number): HTMLCanvasElement {
  const [c, ctx] = toile(LARG * T, HAUT * T, LARG * T);
  const S = atlas.tileSize;
  const src = (atlas.canvas as HTMLCanvasElement).getContext('2d')!;
  const px: Uint8ClampedArray[][] = [];
  for (let t = 0; t < TERRAIN_COUNT; t++) px.push([0, 1, 2, 3].map((v) => { const f = cadre(atlas, `g.${t}.${v}`)!; return src.getImageData(f.x, f.y, S, S).data; }));
  const out = ctx.createImageData(c.width, c.height);
  const poids = new Float32Array(TERRAIN_COUNT);
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const x = i / T, y = j / T;
    const u = x - 0.5 + bruit(x * 1.3, y * 1.3) * 0.6 + bruit(x * 4 + 9, y * 4) * 0.24;
    const v = y - 0.5 + bruit(x * 1.3 + 40, y * 1.3 + 7) * 0.6 + bruit(x * 4, y * 4 + 31) * 0.24;
    const X = Math.floor(u), Y = Math.floor(v), fu = u - X, fv = v - Y;
    poids.fill(0);
    for (const [a, b, w] of [[0, 0, (1 - fu) * (1 - fv)], [1, 0, fu * (1 - fv)], [0, 1, (1 - fu) * fv], [1, 1, fu * fv]] as const) poids[terrainEn(X + a, Y + b)]! += w;
    let eau = 0, total = 0;
    for (let t = 0; t < TERRAIN_COUNT; t++) { if (EAUX.has(t)) eau += poids[t]!; poids[t] = poids[t]! ** 5; total += poids[t]!; }
    const k = ((j % T) * S / T | 0) * S * 4 + ((i % T) * S / T | 0) * 4;
    const va = Math.floor((bruit(Math.floor(x) * 7.3, Math.floor(y) * 5.1) + 0.5) * 3.99);
    let r = 0, g = 0, b = 0;
    for (let t = 0; t < TERRAIN_COUNT; t++) if (poids[t]! > 0.001 * total) { const q = px[t]![va]!, w = poids[t]! / total; r += q[k]! * w; g += q[k + 1]! * w; b += q[k + 2]! * w; }
    // Grandes nappes claires et sombres : cassent la répétition des tuiles.
    const nappe = 1 + bruit(x * 0.55 + 3, y * 0.7) * 0.17;
    r *= nappe; g *= nappe; b *= nappe;
    // Rivage : sable humide, liseré d'écume, hauts-fonds clairs.
    const e = eau + bruit(x * 9, y * 9) * 0.08;
    const mele = (R: number, G: number, B: number, w: number): void => { r += (R - r) * w; g += (G - g) * w; b += (B - b) * w; };
    if (e > 0.3 && e < 0.46) mele(120, 98, 62, ((e - 0.3) / 0.16) * 0.35);
    if (e >= 0.5 && e < 0.93) mele(150, 214, 220, (1 - (e - 0.5) / 0.43) * 0.5);
    if (e >= 0.46 && e < 0.56) mele(250, 250, 240, 0.85 * (1 - Math.abs(e - 0.51) / 0.05));
    const o = (j * c.width + i) * 4;
    out.data[o] = r; out.data[o + 1] = g; out.data[o + 2] = b; out.data[o + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

/** Semis par terrain : nombre moyen par case, échelle. */
const SEMIS: Record<number, [number, number]> = { 0: [0.5, 0.8], 1: [0.4, 0.75], 2: [0.55, 0.75], 3: [0.7, 0.6], 4: [0.95, 0.72], 5: [0.75, 0.8], 6: [2.1, 0.78], 7: [1, 0.86], 8: [1.05, 0.92], 9: [1, 0.85], 10: [0.7, 0.75] };

function paysage(atlas: ArtAtlas, T: number, css: number): HTMLCanvasElement {
  const c = solsFondus(atlas, T);
  c.style.width = `${css}px`;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  for (const [x, y] of ROUTE) poser(ctx, atlas, `r.1.${masque(x, y)}`, x + 0.5, y + 1, T);
  const r = hasard(2024);
  const occupe = new Set([...OBJETS, ...ROUTE].map(([x, y]) => `${x},${y}`));
  const semis: { y: number; f: () => void }[] = [];
  for (let y = 0; y < HAUT; y++) for (let x = 0; x < LARG; x++) {
    const t = terrainEn(x, y);
    const [nb, k] = SEMIS[t]!;
    const combien = Math.floor(nb) + (r() < nb % 1 ? 1 : 0);
    for (let i = 0; i < combien; i++) {
      // Décalage : la grille ne se voit plus, l'espacement reste régulier.
      const px = x + (combien > 1 ? 0.28 + i * 0.46 : 0.5) + (r() - 0.5) * 0.5, py = y + 0.82 + (r() - 0.5) * 0.5 - (i % 2) * 0.34;
      let v = Math.floor(r() * 6);
      if (t === 8 && (v === 3 || v === 4) && r() < 0.4) v = 1;
      const e = k * (0.88 + r() * 0.24), miroir = t !== 8 && t !== 7 && r() < 0.5;
      if (!occupe.has(`${x},${y}`)) semis.push({ y: py, f: () => poser(ctx, atlas, `m.${t}.${v}`, px, py, T, e, miroir) });
    }
  }
  for (const [x, y, cle] of OBJETS) semis.push({ y: y + 0.95, f: () => poser(ctx, atlas, cle, x + 0.5, y + 1, T) });
  for (const s of semis.sort((a, b) => a.y - b.y)) s.f();
  return c;
}

/** Grille de tuiles complètes, sans fondu (catalogue). */
function grille(atlas: ArtAtlas, cols: number, ligs: number, T: number, css: number, cle: (x: number, y: number) => string): HTMLCanvasElement {
  const [c, ctx] = toile(cols * T, ligs * T, css);
  for (let y = 0; y < ligs; y++) for (let x = 0; x < cols; x++) poser(ctx, atlas, cle(x, y), x + 0.5, y + 1, T);
  return c;
}

const NIVEAUX: [string, string, string[]][] = [
  ['chateau', 'Château (3 niveaux)', ['Donjon et enceinte basse', 'Quatre tours, logis et hautes courtines', 'Citadelle royale, châtelet et toit doré']],
  ['camp', 'Camp militaire (3 niveaux)', ['Campement de toile', 'Camp fortifié : palissade et miradors', 'Forteresse de pierre']],
  ['bucheron', 'Bûcheron', ['Souche, hache et premiers rondins', 'Auvent et réserve de bois', 'Cabane de rondins', 'Grande maison forestière', 'Exploitation : hangar, tour et chariot']],
  ['ferme', 'Ferme', ['Abri et lopin de blé', 'Chaumière et champ', 'Colombages et grange', 'Maison à étage, grange de tuiles', 'Domaine, pigeonnier et charrette']],
  ['moulin', 'Moulin', ['Petit moulin sur pivot', 'Moulin sur pivot', 'Moulin-tour', 'Tour de pierre et réserve', 'Grand moulin à galerie']],
  ['port', 'Port', ['Ponton', 'Ponton et cabane', 'Quai, entrepôt et grue', 'Halle à étage', 'Grand port et tour-fanal']],
  ['boulangerie', 'Boulangerie', ['Abri et four', 'Fournil de planches', 'Maison à colombages', 'Boulangerie de pierre à étage', 'Grande boulangerie à tourelle']],
  ['mine-fer', 'Mine de fer', ['Trou étayé', 'Galerie boisée', 'Rails et cabanon', 'Portail de pierre et chevalement', 'Grande mine, tour et bannière']],
];

const stade = (id: string, n: number): string => (n === 1 ? `b.${id}` : `b.${id}@${n}`);

async function main(): Promise<void> {
  const debut = performance.now();
  // La planche n'a besoin que de la carte, des remparts et des routes en atlas.
  const atlas = await ART.buildAtlas({ keys: [...clesPar('t.', 'g.', 'm.', 'd.', 's.', 'w.', 'r.', 'x.', 'n.'), ...['chateau', 'ferme', 'moulin', 'bucheron', 'port', 'camp'].flatMap((i) => clesPar(`b.${i}`))] });
  const duree = Math.round(performance.now() - debut);
  const mobile = window.innerWidth < 700;
  const large = mobile ? 900 : 1168;

  const monde = section('La carte, assemblée comme dans le jeu', 'Sols fondus entre eux, écume au rivage, motifs semés avec décalage et triés de l’arrière vers l’avant. Aucune grille visible.');
  const cad = el('div', 'defile');
  cad.append(paysage(atlas, 64, large));
  monde.append(cad);
  monde.append(el('p', '', 'La même carte, à gauche en tuiles brutes (catalogue), à droite en couleurs plates (zoom éloigné, mini-carte) :'));
  const petits = el('div', 'rang');
  const r7 = hasard(7);
  petits.append(grille(atlas, LARG, HAUT, 40, mobile ? 340 : 560, (x, y) => `t.${terrainEn(x, y)}.${Math.floor(r7() * 4)}`));
  const [plat, pc] = toile(LARG, HAUT, mobile ? 340 : 560);
  plat.className = 'plat';
  for (let y = 0; y < HAUT; y++) for (let x = 0; x < LARG; x++) { pc.fillStyle = hex(ART.terrainColor(terrainEn(x, y))); pc.fillRect(x, y, 1, 1); }
  petits.append(plat);
  monde.append(petits);

  const niv = section('Les niveaux de chaque bâtiment', 'Une ligne par bâtiment, toujours sur le même sol : c’est la structure qui évolue. En petit sous chaque niveau : la taille sur téléphone (cases de 32 et 24 px).');
  for (const [id, nom, etapes] of NIVEAUX) {
    const l = el('div', 'niveaux');
    l.append(el('h3', '', nom));
    etapes.forEach((texte, i) => {
      if (i) l.append(el('span', 'fleche', '→'));
      const cle = stade(id, i + 1);
      const f = el('figure');
      const p = el('div', 'rang');
      p.append(...(mobile && etapes.length > 3 ? [] : [pose(cle, 32, 5)]), pose(cle, 24, 5));
      f.append(pose(cle, etapes.length > 3 ? (mobile ? 36 : 110) : mobile ? 56 : 136, 5), el('figcaption', '', `Niveau ${i + 1}`), el('small', '', texte), p);
      l.append(f);
    });
    niv.append(l);
  }

  const tous = section('Tous les bâtiments', `${IDS_BATIMENTS.length} bâtiments, stades 1 à 5 de gauche à droite (3 pour le château et le camp, 1 pour la Forge céleste).`);
  const gt = el('div', 'cartes serre');
  for (const id of IDS_BATIMENTS) {
    const c = el('div', 'carte');
    const l = el('div', 'bande');
    l.style.background = `url("${ART.dataUrl('g.5.0')}") 0 0 / 40px`;
    for (let n = 1; ancre(stade(id, n)); n++) l.append(image(stade(id, n), mobile ? 40 : 42));
    c.append(el('small', '', id), l);
    gt.append(c);
  }
  tous.append(gt);

  const div = section('Le même bâtiment sur différents terrains', 'Ce ne sont pas des niveaux : la même ferme de niveau 3, posée sur six sols, à 64, 32 et 24 px par case.');
  const gd = el('div', 'rang large');
  for (const t of [4, 5, 6, 7, 8, 1]) {
    const f = el('figure');
    const p = el('div', 'rang');
    p.append(pose('b.ferme@3', 32, t), pose('b.ferme@3', 24, t));
    f.append(pose('b.ferme@3', 64, t), el('figcaption', '', TERRAIN_NOMS[t]!), p);
    gd.append(f);
  }
  div.append(gd);

  const ter = section('Terrains', 'Couleur plate, tuiles complètes, puis un bloc de 6 × 6 sols mélangés pour juger les raccords, et les motifs semés dessus.');
  const g = el('div', 'cartes');
  for (let t = 0; t < TERRAIN_COUNT; t++) {
    const c = el('div', 'carte');
    const vs = el('div', 'rang');
    for (let v = 0; v < 4; v++) vs.append(image(`t.${t}.${v}`, 60));
    const ms = el('div', 'motifs');
    ms.style.background = `url("${ART.dataUrl(`g.${t}.0`)}") 0 0 / 44px`;
    for (const k of clesPar(`m.${t}.`)) ms.append(image(k, 44));
    const rr = hasard(t + 3);
    c.append(pastille(TERRAIN_NOMS[t]!, hex(ART.terrainColor(t))), vs, grille(atlas, 6, 6, 44, 264, () => `g.${t}.${Math.floor(rr() * 4)}`), ms);
    g.append(c);
  }
  ter.append(g);

  const uni = section('Soldats', 'Six unités, niveaux d’armes 1 à 7 : bois, fer, cuir, acier, argent, Damas, fer céleste. À gauche le joueur, à droite l’ennemi. Dessous, à 24 px.');
  const gu = el('div', 'cartes larges');
  for (const u of ['lancier', 'epeiste', 'archer', 'eclaireur', 'cavalier', 'siege']) for (const camp of [0, 1]) {
    const c = el('div', 'carte');
    for (const t of [mobile ? 36 : 58, 24]) {
      const l = el('div', 'rang bas');
      for (let k = 1; k <= 7; k++) l.append(pose(`u.${u}.${camp}.${k}`, u === 'cavalier' || u === 'siege' ? t * 0.85 : t, 5));
      c.append(l);
    }
    gu.append(c);
  }
  uni.append(gu);

  const her = section('Le héros et ses objets', 'La couleur de l’anneau et les points donnent la rareté : commun, rare, épique, légendaire.');
  const lh = el('div', 'rang bas');
  for (const k of clesPar('h.')) { const f = el('figure'); f.append(image(k, k === 'h.roi' ? 96 : 60), image(k, 24)); lh.append(f); }
  her.append(lh);

  const lie = section('Lieux', 'Le village, de l’abandon à la cité, puis les autres lieux.');
  const vl = el('div', 'rang bas');
  for (let i = 0; i <= 5; i++) {
    const f = el('figure');
    f.append(pose(`s.village.${i}`, mobile ? 64 : 104, 5), el('small', '', ['Abandonné', '1 Hameau', '2 Village', '3 Bourg', '4 Ville', '5 Cité'][i]!), pose(`s.village.${i}`, 24, 5));
    vl.append(f);
  }
  const al = el('div', 'rang bas');
  for (const [k, nom, t] of [['camp', 'Camp de bandits', 6], ['fort', 'Fort', 7], ['capitale', 'Capitale rivale', 5], ['cratere', 'Cratère', 8], ['legende', 'Lieu légendaire', 5], ['tresor', 'Trésor', 1]] as const) {
    const f = el('figure');
    const l = el('div', 'rang');
    l.append(pose(`s.${k}.0`, mobile ? 52 : 70, t), pose(`s.${k}.1`, mobile ? 52 : 70, t));
    const p = el('div', 'rang');
    p.append(pose(`s.${k}.0`, 24, t), pose(`s.${k}.1`, 24, t));
    f.append(l, el('small', '', `${nom} : avant, après`), p);
    al.append(f);
  }
  lie.append(vl, al);

  const gis = section('Gisements et bateaux', 'Barque, marchand et navire de guerre, niveaux 1 à 3.');
  const gl = el('div', 'rang bas');
  ['Fer', 'Charbon', 'Argile', 'Sel', 'Pierre', 'Diamants', 'Argent', 'Fer céleste', 'Gemmes'].forEach((nom, i) => {
    const f = el('figure');
    f.append(pose(`d.${i + 1}`, 72, i === 3 ? 1 : i === 2 ? 5 : 8), el('small', '', nom), pose(`d.${i + 1}`, 24, i === 3 ? 1 : i === 2 ? 5 : 8));
    gl.append(f);
  });
  const bl = el('div', 'rang bas');
  for (const k of clesPar('n.')) { const f = el('figure'); f.append(pose(k, 72, 0), pose(k, 24, 0)); bl.append(f); }
  gis.append(bl);

  const rou = section('Routes, ponts et décors', 'Chemin de terre, route de pierre, voie royale ; ponts et grands ponts ; charrette, marcheur, troupe, fumée et étendard.');
  const reseau = [[6, 10, 14, 12, 0], [5, 0, 5, 7, 8], [7, 10, 15, 13, 0], [3, 10, 11, 9, 0]];
  const lr = el('div', 'rang bas');
  for (const n of [1, 2, 3]) {
    const c = grille(atlas, 5, 4, 64, mobile ? 300 : 280, (x, y) => `g.5.${(x + y * 3) % 4}`);
    const cx = c.getContext('2d')!;
    reseau.forEach((l, y) => l.forEach((m, x) => { if (m) poser(cx, atlas, `r.${n}.${m}`, x + 0.5, y + 1, 64); }));
    poser(cx, atlas, 'x.charrette', 1.5, 2.55, 64, 0.62);
    poser(cx, atlas, 'x.marcheur', 3.6, 2.6, 64, 0.5);
    lr.append(c);
  }
  const lp = el('div', 'rang bas');
  for (const n of [1, 2, 3]) for (const k of clesPar(`r.${n}.pont`, `r.${n}.grandpont`)) lp.append(pose(k, mobile ? 48 : 60, k.includes('grand') ? 10 : 3));
  const lx = el('div', 'rang bas');
  for (const k of clesPar('x.')) lx.append(pose(k, 56, 5));
  rou.append(lr, lp, lx);
  gis.append(gl);

  // Enceinte fermée 6 × 5 : porte au sud (v) et à l'est (h), tours en haut.
  const enceinte = (niveau: number): HTMLCanvasElement => {
    const T = 64;
    const c = grille(atlas, 6, 5.5, T, mobile ? 306 : 350, (x, y) => `g.5.${(x * 3 + y * 5) % 4}`);
    const ctx = c.getContext('2d')!;
    const mur = (x: number, y: number): boolean => x >= 0 && x < 6 && y >= 0 && y < 5 && (x === 0 || x === 5 || y === 0 || y === 4);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) {
      const p = (k: string): void => poser(ctx, atlas, k, x + 0.5, y + 1.4, T);
      if (y === 2 && x === 2) p(stade('moulin', niveau * 2 - 1));
      if (y === 2 && x === 4) poser(ctx, atlas, stade('ferme', niveau * 2 - 1), 4, 3.7, T, 0.9);
      if (!mur(x, y)) continue;
      const m = (mur(x, y - 1) ? 1 : 0) | (mur(x + 1, y) ? 2 : 0) | (mur(x, y + 1) ? 4 : 0) | (mur(x - 1, y) ? 8 : 0);
      p(x === 3 && y === 4 ? `w.${niveau}.porte.v` : x === 5 && y === 2 ? `w.${niveau}.porte.h` : `w.${niveau}.${m}`);
      if (y === 0 && (x === 2 || x === 3)) p(x === 2 ? 'w.garde.archer' : 'w.garde.lancier');
      if ((x === 0 || x === 5) && y === 0) p(`w.${niveau}.tour`);
    }
    return c;
  };
  const rem = section('Remparts', 'Enceintes fermées assemblées tuile par tuile, puis les 16 raccords, les deux portes et la tour.');
  const murs = el('div', 'cartes murs');
  ['Palissade de bois', 'Mur de pierre', 'Muraille fortifiée'].forEach((nom, i) => {
    const c = el('div', 'carte');
    const l = el('div', 'rang bas');
    for (const k of clesPar(`w.${i + 1}.`)) l.append(pose(k, 38, 5));
    const p = el('div', 'rang bas');
    for (const k of [10, 5, 'porte.v', 'porte.h', 'tour']) p.append(pose(`w.${i + 1}.${k}`, 24, 5));
    c.append(el('b', '', `Niveau ${i + 1} : ${nom}`), enceinte(i + 1), l, p);
    murs.append(c);
  });
  rem.append(murs);

  const ic = section('Icônes', 'À 48 et 24 px, sur parchemin et sur fond sombre.');
  for (const fond of ['clair', 'sombre']) for (const t of [48, 24]) {
    const l = el('div', `rang icones ${fond}`);
    for (const k of clesPar('i.')) l.append(image(k, t));
    ic.append(l);
  }

  const pal = section('Palette');
  const pr = el('div', 'pastilles');
  for (const [nom, c] of Object.entries(ART.palette)) pr.append(pastille(nom, c));
  const ro = el('div', 'pastilles');
  for (let i = -1; i < ROYAUME_COULEURS.length; i++) ro.append(pastille(i < 0 ? 'Joueur' : `Royaume ${i}`, hex(ART.realmColor(i))));
  pal.append(pr, el('p', '', 'Le joueur, puis les 20 royaumes rivaux :'), ro);

  const canevas = atlas.canvas as HTMLCanvasElement;
  canevas.className = 'atlas';
  section('Atlas de la planche', `${ART.keys().length} images au catalogue ; ici ${Object.keys(atlas.frames).length} images, ${canevas.width} × ${canevas.height} px, construit en ${duree} ms.`).append(canevas);
  document.body.dataset.pret = '1';
}

void main();
