// Planche de style : montre tout le catalogue pour le valider à l'œil.
import { TERRAIN_COUNT, type ArtAtlas } from '../contracts';
import { ART } from './index';
import { hasard } from './outils';
import { ROYAUME_COULEURS, TERRAIN_NOMS, hex } from './palette';

const racine = document.getElementById('planche')!;
const DPR = Math.min(3, window.devicePixelRatio || 1);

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

function image(cle: string, t: number): HTMLImageElement {
  const i = new Image(t, t);
  i.src = ART.dataUrl(cle);
  i.alt = i.title = cle;
  return i;
}

/** Image posée sur une tuile de terrain. */
function pose(cle: string, t: number, terrain: number, v = 0): HTMLElement {
  const d = el('span', 'pose');
  d.style.width = d.style.height = `${t}px`;
  d.style.background = `url("${ART.dataUrl(`t.${terrain}.${v}`)}") 0 0 / 100% 100%`;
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

/** Dessine une grille de tuiles depuis l'atlas, tuiles de `t` px à l'écran. */
function grille(atlas: ArtAtlas, cols: number, ligs: number, t: number, terrain: (x: number, y: number) => number, objets: [number, number, string][] = []): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const p = Math.round(t * DPR);
  c.width = cols * p;
  c.height = ligs * p;
  c.style.width = `${(cols * p) / DPR}px`;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const r = hasard(7);
  const mettre = (cle: string, x: number, y: number): void => {
    const f = atlas.frames[cle];
    if (f) ctx.drawImage(atlas.canvas, f.x, f.y, f.w, f.h, x * p, y * p, p, p);
  };
  for (let y = 0; y < ligs; y++) for (let x = 0; x < cols; x++) mettre(`t.${terrain(x, y)}.${Math.floor(r() * 4)}`, x, y);
  for (const [x, y, cle] of objets) mettre(cle, x, y);
  return c;
}

// 0 mer, 1 côte, 2 lac, 3 rivière, 4 plaine, 5 prairie, 6 forêt, 7 colline, 8 montagne, 9 marais, A fleuve.
const PAYSAGE = [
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
  '000AA111111110000010',
];
const OBJETS: [number, number, string][] = [
  [9, 3, 'b.bucheron'], [4, 4, 'b.chateau'], [3, 3, 'b.ferme'], [2, 4, 'b.moulin'], [3, 10, 'b.port'], [3, 8, 'b.scierie'],
  [13, 9, 's.village.0'], [16, 7, 's.camp.0'], [12, 3, 's.fort.0'], [14, 8, 's.capitale.0'], [18, 11, 's.cratere.0'],
  [13, 5, 'd.1'], [14, 4, 'd.6'], [15, 5, 'd.9'], [1, 10, 'n.barque'], [5, 6, 'n.barque'],
];

const parPrefixe = (p: string): string[] => ART.keys().filter((k) => k.startsWith(p));

async function main(): Promise<void> {
  const debut = performance.now();
  const atlas = await ART.buildAtlas();
  const duree = Math.round(performance.now() - debut);
  const mobile = window.innerWidth < 700;
  const terrainEn = (x: number, y: number): number => parseInt(PAYSAGE[y]![x]!, 16);

  const monde = section('Mini-paysage', 'Tous les terrains mêlés, avec des bâtiments, des lieux et des gisements.');
  const cadre = el('div', 'defile');
  cadre.append(grille(atlas, 20, 12, mobile ? 32 : 58, terrainEn, OBJETS));
  monde.append(cadre, el('p', '', 'Le même en petites cases, puis en couleurs plates (zoom éloigné) :'));
  const petits = el('div', 'rang');
  petits.append(grille(atlas, 20, 12, 17, terrainEn));
  const plat = document.createElement('canvas');
  plat.width = 20;
  plat.height = 12;
  plat.className = 'plat';
  const pc = plat.getContext('2d')!;
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 20; x++) {
      pc.fillStyle = hex(ART.terrainColor(terrainEn(x, y)));
      pc.fillRect(x, y, 1, 1);
    }
  petits.append(plat);
  monde.append(petits);

  const ter = section('Terrains', 'Couleur plate, 4 variantes et une à 24 px, puis un bloc de 6 × 6 tuiles mélangées pour juger les raccords.');
  const g = el('div', 'terrains');
  for (let t = 0; t < TERRAIN_COUNT; t++) {
    const carte = el('div', 'carte');
    const vs = el('div', 'rang');
    for (let v = 0; v < 4; v++) vs.append(image(`t.${t}.${v}`, 46));
    vs.append(image(`t.${t}.0`, 24));
    carte.append(pastille(TERRAIN_NOMS[t]!, hex(ART.terrainColor(t))), vs, grille(atlas, 6, 6, 42, () => t));
    g.append(carte);
  }
  ter.append(g);

  const surTerrains = (titre: string, cles: string[], terrains: number[]): HTMLElement => {
    const s = section(titre, 'À 64, 32 et 24 px, posés sur plusieurs terrains.');
    const gr = el('div', 'objets');
    for (const cle of cles) {
      const c = el('div', 'carte');
      c.append(el('b', '', cle));
      for (const t of [64, 32, 24]) {
        const r = el('div', 'rang');
        terrains.forEach((te, i) => r.append(pose(cle, t, te, i % 4)));
        c.append(r);
      }
      gr.append(c);
    }
    s.append(gr);
    return s;
  };
  const bat = surTerrains('Bâtiments', parPrefixe('b.').filter((k) => !/\.\d$/.test(k)), [4, 5, 6, 7]);
  const anim = el('div', 'rang');
  for (const k of parPrefixe('b.moulin.')) anim.append(pose(k, 64, 5));
  bat.append(el('p', '', 'Images d’animation du moulin :'), anim);
  surTerrains('Unités (niveaux d’armes : 1 bois, 2 fer, 7 fer céleste)', parPrefixe('u.'), [4, 5, 1, 7]);
  surTerrains('Lieux', parPrefixe('s.'), [5, 6, 7, 8]);
  surTerrains('Gisements', parPrefixe('d.'), [5, 7, 8, 1]);
  surTerrains('Bateaux', parPrefixe('n.'), [0, 2, 10]);

  // Enceinte fermée 6 × 5 : porte au sud (v) et à l'est (h), tours aux coins.
  const enceinte = (niv: number, t: number): HTMLCanvasElement => {
    const o: [number, number, string][] = [[2, 2, 'b.moulin'], [3, 2, 'b.chateau'], [4, 3, 'b.ferme']];
    const mur = (x: number, y: number): boolean => x >= 0 && x < 6 && y >= 0 && y < 5 && (x === 0 || x === 5 || y === 0 || y === 4);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 6; x++) {
        if (!mur(x, y)) continue;
        const m = (mur(x, y - 1) ? 1 : 0) | (mur(x + 1, y) ? 2 : 0) | (mur(x, y + 1) ? 4 : 0) | (mur(x - 1, y) ? 8 : 0);
        if (x === 3 && y === 4) o.push([x, y, `w.${niv}.porte.v`]);
        else if (x === 5 && y === 2) o.push([x, y, `w.${niv}.porte.h`]);
        else o.push([x, y, `w.${niv}.${m}`]);
        if ((x === 0 || x === 5) && y === 0) o.push([x, y, `w.${niv}.tour`]);
        if (y === 0 && (x === 2 || x === 3)) o.push([x, y, x === 2 ? 'w.garde.archer' : 'w.garde.lancier']);
      }
    return grille(atlas, 6, 5, t, () => 5, o);
  };
  const rem = section('Remparts', 'Enceintes fermées assemblées tuile par tuile (coins nus en bas, tours en haut), puis les 16 raccords de chaque niveau, les deux portes et la tour.');
  const murs = el('div', 'murs');
  ['Palissade de bois', 'Mur de pierre', 'Muraille fortifiée'].forEach((nom, i) => {
    const c = el('div', 'carte');
    const r = el('div', 'rang');
    for (const k of parPrefixe(`w.${i + 1}.`)) r.append(pose(k, 40, 5));
    const p = el('div', 'rang');
    for (const k of [10, 5, 'porte.v', 'porte.h', 'tour']) p.append(pose(`w.${i + 1}.${k}`, 24, 5));
    c.append(el('b', '', `Niveau ${i + 1} : ${nom}`), enceinte(i + 1, mobile ? 52 : 60), r, p);
    murs.append(c);
  });
  rem.append(murs);

  const ic = section('Icônes', 'À 48 et 24 px, sur parchemin et sur fond sombre.');
  for (const fond of ['clair', 'sombre'])
    for (const t of [48, 24]) {
      const r = el('div', `rang icones ${fond}`);
      for (const k of parPrefixe('i.')) r.append(image(k, t));
      ic.append(r);
    }

  const pal = section('Palette');
  const pr = el('div', 'pastilles');
  for (const [nom, c] of Object.entries(ART.palette)) pr.append(pastille(nom, c));
  const ro = el('div', 'pastilles');
  for (let i = -1; i < ROYAUME_COULEURS.length; i++) ro.append(pastille(i < 0 ? 'Joueur' : `Royaume ${i}`, hex(ART.realmColor(i))));
  pal.append(pr, el('p', '', 'Le joueur, puis les 20 royaumes rivaux :'), ro);

  const canevas = atlas.canvas as HTMLCanvasElement;
  canevas.className = 'atlas';
  section('Atlas', `${Object.keys(atlas.frames).length} images, ${canevas.width} × ${canevas.height} px, construit en ${duree} ms.`).append(canevas);
  document.body.dataset.pret = '1';
}

void main();
