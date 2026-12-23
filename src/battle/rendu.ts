/**
 * Image de la bataille, en Canvas 2D : le sol est peint une fois, puis quelques
 * centaines de figurines sont posées par drawImage. Pas de second contexte
 * WebGL à côté de celui de la carte, et la tenue est la même sur téléphone.
 *
 * Le rendu ne modifie jamais le moteur. Il lit deux pas consécutifs et
 * interpole. En hauteur, le joueur est en bas ; en largeur, il est à gauche.
 */
import { Terrain, UNIT_IDS } from '../contracts';
import type { UnitId } from '../contracts';
import { ART } from '../art';
import { Bataille, DEMI_PASSAGE, LARGEUR, PROFONDEUR, Y_MUR, hasard, rapport } from './moteur';
import type { Fait, Formation, Mur } from './moteur';

const TAU = Math.PI * 2;
/** Pixels d'atlas pour 64 unités de dessin. */
const DEFINITION = 96;
/** Figurines à l'écran : au total, puis bornes par formation. */
const FIGURINES_MAX = 400;
const PAR_TYPE: Record<UnitId, number> = { lancier: 40, epeiste: 40, archer: 40, eclaireur: 24, cavalier: 24, siege: 8 };
const MARGE = 18;
const PPU = 20;
const TUILE = 4;

interface Image2D { c: HTMLCanvasElement; w: number; h: number; ax: number; ay: number }
export interface Sprites { normal: Record<string, Image2D>; miroir: Record<string, Image2D> }

const eau = (t: Terrain): boolean => t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Riviere || t === Terrain.Fleuve;
/** On se bat sur la terre ferme, même au bord d'un fleuve. */
export const terrainDeBataille = (t: Terrain): Terrain => (eau(t) ? Terrain.Plaine : t);

function cles(b: Bataille): string[] {
  const s = b.setup, t = terrainDeBataille(s.terrain);
  const k = new Set<string>();
  for (const f of b.formations) k.add(cleFigurine(b, f));
  for (let v = 0; v < 4; v++) { k.add(`g.${t}.${v}`); if (s.landing) k.add(`g.1.${v}`).add(`g.0.${v}`); }
  for (let v = 0; v < 6; v++) k.add(`m.${t}.${v}`);
  for (const m of b.murs) if (m) for (const x of [1, 2, 4, 5, 8, 10, 'porte.h', 'porte.v', 'tour']) k.add(`w.${m.niveau}.${x}`);
  k.add(decor(b));
  if (s.landing) k.add('n.guerre');
  return [...k];
}
const cleFigurine = (b: Bataille, f: Formation): string => (f.heros ? 'h.roi' : `u.${f.unite}.${f.camp}.${f.camp === 0 ? b.setup.playerWeaponTier : b.setup.enemyWeaponTier}`);
const decor = (b: Bataille): string => (b.setup.kind === 'raid' ? 's.village.3' : `s.${b.setup.kind}.0`);

function toile(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export async function chargerSprites(b: Bataille): Promise<Sprites> {
  const atlas = await ART.buildAtlas({ tileSize: DEFINITION, keys: cles(b) });
  const s: Sprites = { normal: {}, miroir: {} };
  const e = 64 / DEFINITION;
  for (const [cle, f] of Object.entries(atlas.frames)) {
    const a = f as typeof f & { ax?: number; ay?: number };
    // Seules les figurines regardent à gauche ou à droite.
    for (const m of /^[uh]\./.test(cle) ? [false, true] : [false]) {
      const c = toile(f.w, f.h), x = c.getContext('2d')!;
      if (m) { x.translate(f.w, 0); x.scale(-1, 1); }
      x.drawImage(atlas.canvas as CanvasImageSource, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      const ax = a.ax ?? f.w / 2, ay = a.ay ?? f.h;
      s[m ? 'miroir' : 'normal'][cle] = { c, w: f.w * e, h: f.h * e, ax: (m ? f.w - ax : ax) * e, ay: ay * e };
    }
  }
  return s;
}

/** Figurines d'une formation. Positions en unités de terrain. */
interface Troupe {
  f: Formation;
  sprite: Image2D | undefined;
  n: number;
  debout: number;
  x: Float32Array; y: Float32Array;
  /** Place dans le rang, relative au centre. */
  dx: Float32Array; dy: Float32Array;
  phase: Float32Array;
  /** Ordre dans lequel les figurines tombent. */
  chute: number[];
  vivante: Uint8Array;
  tir: number;
  fuite: number;
  /** Rangée le long du mur. */
  posee: boolean;
}
interface Mort { x: number; y: number; t: number; s: Image2D; sens: number }
interface Projectile { x0: number; y0: number; x1: number; y1: number; t: number; duree: number; pierre: boolean; celeste: boolean; haut: number }
interface Effet { type: 'choc' | 'eclat' | 'poussiere' | 'repere' | 'impact'; x: number; y: number; t: number; duree: number; couleur?: string }

export interface Marges { haut: number; bas: number; gauche: number; droite: number }

export class Vue {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly troupes: Troupe[] = [];
  private morts: Mort[] = [];
  private projectiles: Projectile[] = [];
  private effets: Effet[] = [];
  private sol: HTMLCanvasElement | null = null;
  private gravats: HTMLCanvasElement[] = [];
  private readonly halo: HTMLCanvasElement;
  private readonly rng = hasard(12345);
  private largeur = 1; private hauteur = 1; private dpr = 1;
  private marges: Marges = { haut: 0, bas: 0, gauche: 0, droite: 0 };
  paysage = false;
  /** Défense inconnue : tant que la bataille n'a pas commencé, l'ennemi n'est pas dessiné. */
  discret = false;
  /** Pixels par unité, et centre de la caméra (repère écran : u vers la droite, v vers le bas). */
  private k = 10; private kMin = 10; private cu = 0; private cv = 0;
  /** Hauteur visible au-dessus du terrain, en unités. */
  private ciel = 0.5;
  private secousse = 0;
  private temps = 0;
  private readonly taille: number;
  /** Bannières de la dernière image, pour le toucher. */
  private bannieres: { id: number; x: number; y: number; w: number; h: number }[] = [];
  /** Images utiles à la mesure : figurines dessinées à la dernière image. */
  figurines = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly b: Bataille, private readonly s: Sprites) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    const voulu = b.formations.map((f) => (f.heros ? 1 : Math.min(f.effectif0, PAR_TYPE[f.unite], Math.max(12, Math.round(6 * Math.log2(Math.max(2, f.effectif0)) - 8)))));
    const somme = voulu.reduce((x, y) => x + y, 0);
    const e = Math.min(1, FIGURINES_MAX / Math.max(1, somme));
    this.taille = (somme < 90 ? 3.2 : somme < 220 ? 2.8 : 2.5) / 64;
    b.formations.forEach((f, i) => this.troupes.push(this.ranger(f, f.heros ? 1 : Math.max(Math.min(3, f.effectif0), Math.floor(voulu[i]! * e)))));
    this.halo = toile(128, 128);
    const h = this.halo.getContext('2d')!;
    const g = h.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(190,170,255,.85)');
    g.addColorStop(0.5, 'rgba(138,108,240,.35)');
    g.addColorStop(1, 'rgba(138,108,240,0)');
    h.fillStyle = g;
    h.fillRect(0, 0, 128, 128);
  }

  private ranger(f: Formation, n: number): Troupe {
    const t: Troupe = {
      f, n, debout: n, sprite: (f.camp === 0 ? this.s.normal : this.s.miroir)[cleFigurine(this.b, f)],
      x: new Float32Array(n), y: new Float32Array(n), dx: new Float32Array(n), dy: new Float32Array(n), phase: new Float32Array(n),
      chute: Array.from({ length: n }, (_, i) => i), vivante: new Uint8Array(n).fill(1), tir: this.rng(), fuite: 0, posee: f.surMur,
    };
    for (let i = 0; i < n; i++) {
      t.phase[i] = this.rng() * TAU;
      const j = Math.floor(this.rng() * (i + 1));
      [t.chute[i], t.chute[j]] = [t.chute[j]!, t.chute[i]!];
    }
    this.aligner(t);
    for (let i = 0; i < n; i++) { t.x[i] = f.x + t.dx[i]!; t.y[i] = f.y + t.dy[i]!; }
    return t;
  }
  /** Range les figurines en bloc, ou sur une ligne le long du mur. */
  private aligner(t: Troupe): void {
    const { f, n } = t;
    t.posee = f.surMur;
    const gros = f.unite === 'siege' ? 2.2 : f.unite === 'cavalier' ? 1.35 : 1;
    const e = this.taille * 64;
    // En largeur, des blocs carrés laissent de l'air entre les formations empilées ; en hauteur, des lignes larges.
    const col = f.surMur ? n : Math.max(1, Math.ceil(Math.sqrt(n * (this.paysage ? 0.8 : 2))));
    const rangs = Math.ceil(n / col);
    // Sur le mur : une seule ligne le long du chemin de ronde.
    const pas = f.surMur ? Math.min(1.2, 14 / n) : (this.paysage ? e * 0.3 : Math.min(e * 0.46, Math.max(e * 0.3, (f.rayon * 2.9) / col))) * gros;
    const pasY = this.paysage ? e * 0.34 * gros : Math.min(e * 0.36, pas) * (gros > 1 ? 1 : 1.05);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / col), c = i % col, large = r === rangs - 1 ? n - r * col : col;
      t.dx[i] = (c - (large - 1) / 2 + (r % 2 ? 0.25 : -0.25) * (f.surMur ? 0 : 1)) * pas + (this.rng() - 0.5) * pas * 0.3;
      t.dy[i] = f.surMur ? 0 : (r - (rangs - 1) / 2) * pasY + (this.rng() - 0.5) * pasY * 0.35;
    }
  }
  /** Soldats que représente une figurine. */
  parFigurine(f: Formation): number { return Math.max(1, Math.round(f.effectif0 / this.troupes[f.id]!.n)); }

  // ── Caméra ──

  disposer(w: number, h: number, marges: Marges): void {
    const paysage = w > h * 1.05;
    const change = paysage !== this.paysage || !this.sol || w !== this.largeur || h !== this.hauteur;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.largeur = w;
    this.hauteur = h;
    this.marges = marges;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    if (paysage !== this.paysage || !this.sol) { this.paysage = paysage; this.peindreSol(); for (const t of this.troupes) this.aligner(t); }
    const lw = w - marges.gauche - marges.droite, lh = h - marges.haut - marges.bas;
    const [U, V] = this.etendue();
    // De la place au-dessus du terrain pour que chaque formation, bannière comprise, soit entière au départ.
    let neuf = 1;
    this.ciel = 0.5;
    for (let essai = 0; essai < 6; essai++) {
      neuf = Math.min(lw / (U + 1), lh / (V + this.ciel + 0.5));
      this.ciel = 0.5;
      for (const { f, dx, dy } of this.troupes) {
        let haut = 0;
        for (let i = 0; i < dx.length; i++) haut = Math.min(haut, paysage ? dx[i]! : dy[i]!);
        const v = this.uv(f.x0, f.y0)[1];
        this.ciel = Math.max(this.ciel, Math.max(this.taille * 78 + f.rayon * 0.55, this.taille * 84 - haut) - v + 36 / neuf);
      }
    }
    if (change || this.k <= this.kMin + 0.01) { this.k = neuf; this.cu = U / 2; this.cv = (V + 0.5 - this.ciel) / 2; }
    this.kMin = neuf;
    this.borner();
  }
  private etendue(): [number, number] { return this.paysage ? [PROFONDEUR, LARGEUR] : [LARGEUR, PROFONDEUR]; }
  private borner(): void {
    this.k = Math.min(this.kMin * 3.5, Math.max(this.kMin, this.k));
    const [U, V] = this.etendue();
    const demiU = (this.largeur - this.marges.gauche - this.marges.droite) / 2 / this.k, demiV = (this.hauteur - this.marges.haut - this.marges.bas) / 2 / this.k;
    const lim = (c: number, a: number, b: number, d: number): number => (2 * d >= b - a ? (a + b) / 2 : Math.min(b - d, Math.max(a + d, c)));
    this.cu = lim(this.cu, -0.5, U + 0.5, demiU);
    this.cv = lim(this.cv, -this.ciel, V + 0.5, demiV);
  }
  private get ox(): number { return this.marges.gauche + (this.largeur - this.marges.gauche - this.marges.droite) / 2; }
  private get oy(): number { return this.marges.haut + (this.hauteur - this.marges.haut - this.marges.bas) / 2; }
  zoomer(facteur: number, px: number, py: number): void {
    const u = (px - this.ox) / this.k + this.cu, v = (py - this.oy) / this.k + this.cv;
    this.k = Math.min(this.kMin * 3.5, Math.max(this.kMin, this.k * facteur));
    this.cu = u - (px - this.ox) / this.k;
    this.cv = v - (py - this.oy) / this.k;
    this.borner();
  }
  /** Centre et échelle, pour les tests des gestes. */
  get camera(): { k: number; u: number; v: number } { return { k: this.k, u: this.cu, v: this.cv }; }
  glisser(dx: number, dy: number): void { this.cu -= dx / this.k; this.cv -= dy / this.k; this.borner(); }

  private uv(x: number, y: number): [number, number] { return this.paysage ? [PROFONDEUR - y, x] : [x, y]; }
  versEcran(x: number, y: number): { x: number; y: number } {
    const [u, v] = this.uv(x, y);
    return { x: (u - this.cu) * this.k + this.ox, y: (v - this.cv) * this.k + this.oy };
  }
  versTerrain(px: number, py: number): { x: number; y: number } {
    const u = (px - this.ox) / this.k + this.cu, v = (py - this.oy) / this.k + this.cv;
    return this.paysage ? { x: v, y: PROFONDEUR - u } : { x: u, y: v };
  }

  /** Formation sous le doigt : bannière d'abord, puis la plus proche, dans une zone d'au moins 44 px. */
  toucher(px: number, py: number): number {
    let choix = -1, min = Infinity;
    for (const q of this.bannieres) {
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
      if (Math.abs(px - cx) > Math.max(22, q.w / 2) || Math.abs(py - cy) > 16) continue;
      const d = Math.hypot(px - cx, py - cy);
      if (d < min) { min = d; choix = q.id; }
    }
    if (choix >= 0) return choix;
    // Puis la figurine la plus proche : deux formations voisines ne se volent pas le toucher par leur seul centre.
    const corps = this.taille * 26 * this.k, proche = Math.max(16, this.taille * 34 * this.k);
    for (const t of this.troupes) {
      if (!t.f.active || (this.discret && t.f.camp === 1)) continue;
      for (let i = 0; i < t.n; i++) {
        if (!t.vivante[i]) continue;
        const p = this.versEcran(t.x[i]!, t.y[i]!), d = Math.hypot(px - p.x, py - p.y + corps);
        if (d < proche && d < min) { min = d; choix = t.f.id; }
      }
    }
    if (choix >= 0) return choix;
    for (const { f } of this.troupes) {
      if (!f.active) continue;
      const p = this.versEcran(f.x, f.y), d = Math.hypot(px - p.x, py - p.y + corps);
      if (d < 24 && d < min) { min = d; choix = f.id; }
    }
    return choix;
  }

  // ── Sol ──

  private peindreSol(): void {
    const [U, V] = this.etendue();
    const { landing } = this.b.setup;
    const t = terrainDeBataille(this.b.setup.terrain);
    const c = toile((U + 2 * MARGE) * PPU, (V + 2 * MARGE) * PPU);
    const x = c.getContext('2d')!;
    const r = hasard(this.b.setup.seed ^ 77);
    const pave = (terrain: number): void => {
      for (let v = -MARGE; v < V + MARGE; v += TUILE) for (let u = -MARGE; u < U + MARGE; u += TUILE) {
        const s = this.s.normal[`g.${terrain}.${Math.floor(r() * 4)}`];
        if (s) x.drawImage(s.c, (u + MARGE) * PPU, (v + MARGE) * PPU, TUILE * PPU + 1, TUILE * PPU + 1);
      }
    };
    x.fillStyle = '#' + ART.terrainColor(t).toString(16).padStart(6, '0');
    x.fillRect(0, 0, c.width, c.height);
    pave(t);
    const px = (a: number, b: number): [number, number] => { const [u, v] = this.uv(a, b); return [(u + MARGE) * PPU, (v + MARGE) * PPU]; };
    // Grandes nuances, pour casser la répétition.
    for (let i = 0; i < 26; i++) {
      const [a, b] = px(r() * 60 - 12, r() * 80 - 12), R = (4 + r() * 9) * PPU;
      const g = x.createRadialGradient(a, b, 0, a, b, R);
      const clair = i % 2 === 0;
      g.addColorStop(0, clair ? 'rgba(255,244,200,.13)' : 'rgba(30,26,40,.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(a - R, b - R, 2 * R, 2 * R);
    }
    // Le chemin qui mène au lieu.
    const chemin = (l: number, couleur: string): void => {
      x.strokeStyle = couleur;
      x.lineWidth = l * PPU;
      x.lineCap = x.lineJoin = 'round';
      x.beginPath();
      for (let y = -MARGE; y <= PROFONDEUR + MARGE; y += 2) { const [a, b] = px(LARGEUR / 2 + Math.sin(y * 0.16) * (y < 18 ? 0.4 : 1.6), y); if (y === -MARGE) x.moveTo(a, b); else x.lineTo(a, b); }
      x.stroke();
    };
    chemin(3.4, 'rgba(120,88,52,.16)');
    chemin(2.6, 'rgba(168,130,84,.30)');
    chemin(1.7, 'rgba(196,160,108,.32)');
    if (landing) {
      // Le sable, puis la mer, avec un bord irrégulier.
      const bande = (terrain: number, y0: number, a: number): void => {
        const p = new Path2D();
        const bord = (l: number): number => y0 + Math.sin(l * 0.5) * a + Math.sin(l * 1.3 + 2) * a * 0.5;
        p.moveTo(...px(-MARGE - 4, PROFONDEUR + MARGE + 4));
        for (let l = -MARGE - 4; l <= LARGEUR + MARGE + 4; l++) p.lineTo(...px(l, bord(l)));
        p.lineTo(...px(LARGEUR + MARGE + 4, PROFONDEUR + MARGE + 4));
        p.closePath();
        x.save();
        x.clip(p);
        pave(terrain);
        x.restore();
        x.strokeStyle = terrain === 0 ? 'rgba(255,255,255,.75)' : 'rgba(255,240,200,.35)';
        x.lineWidth = (terrain === 0 ? 0.28 : 0.6) * PPU;
        x.stroke(p);
      };
      bande(1, 45, 1.1);
      bande(0, 53, 0.5);
      const s = this.s.normal['n.guerre'];
      if (s) for (const l of [7, 18, 29]) {
        const [a, b] = px(l, 56);
        const e = (7 / 64) * PPU;
        x.save();
        x.translate(a, b);
        x.rotate(this.paysage ? 0 : -Math.PI / 2);
        x.drawImage(s.c, (-s.w / 2) * e, (-s.h / 2) * e, s.w * e, s.h * e);
        x.restore();
      }
    }
    // Les motifs du terrain encadrent le champ de bataille sans gêner la vue.
    const semis: { u: number; v: number; s: Image2D; e: number }[] = [];
    for (let i = 0; i < 420; i++) {
      const l = r() * (LARGEUR + 2 * MARGE) - MARGE, d = r() * (PROFONDEUR + 2 * MARGE) - MARGE;
      const dehors = l < -1 || l > LARGEUR + 1 || d < 1 || d > PROFONDEUR + 1;
      if (!dehors || (landing && d > 43) || (Math.abs(l - LARGEUR / 2) < 7 && d < 6)) continue;
      const s = this.s.normal[`m.${t}.${Math.floor(r() * 6)}`];
      const [u, v] = this.uv(l, d);
      if (s) semis.push({ u, v, s, e: (3.4 + r() * 1.4) / 64 });
    }
    // Le lieu défendu, au fond de son camp.
    const s = this.s.normal[decor(this.b)];
    const raid = this.b.setup.kind === 'raid';
    if (s) { const [u, v] = this.uv(LARGEUR / 2, raid ? PROFONDEUR + (this.paysage ? 3 : 1.5) : 4); semis.push({ u: u - (this.paysage ? (raid ? 0 : -1) : 0), v: v + (this.paysage ? 3 : 0), s, e: 6.5 / 64 }); }
    semis.sort((a, b) => a.v - b.v);
    for (const m of semis) x.drawImage(m.s.c, (m.u + MARGE - m.s.ax * m.e) * PPU, (m.v + MARGE - m.s.ay * m.e) * PPU, m.s.w * m.e * PPU, m.s.h * m.e * PPU);
    // Pénombre hors du terrain : on lit d'un coup d'œil où l'on peut aller.
    x.fillStyle = 'rgba(28,20,34,.30)';
    x.beginPath();
    x.rect(0, 0, c.width, c.height);
    x.roundRect((MARGE - 0.5) * PPU, (MARGE - 0.5) * PPU, (U + 1) * PPU, (V + 1) * PPU, 2 * PPU);
    x.fill('evenodd');
    this.sol = c;
    this.gravats = this.b.murs.map((m) => (m ? this.peindreGravats(m) : toile(1, 1)));
  }

  private peindreGravats(m: Mur): HTMLCanvasElement {
    const L = (DEMI_PASSAGE * 2 + 5) * PPU, H = 5 * PPU;
    const c = this.paysage ? toile(H, L) : toile(L, H);
    const x = c.getContext('2d')!;
    const r = hasard(99);
    const tons = m.niveau === 1 ? ['#8a5f39', '#bf925a', '#5a3b22'] : ['#b5ae9f', '#d2cab6', '#7f7a74'];
    for (let i = 0; i < 85; i++) {
      const bord = Math.abs(r() * 2 - 1) ** 0.45 * (r() < 0.5 ? -1 : 1);
      const a = (0.5 + bord * 0.46) * L, b = (0.45 + (r() - 0.5) * 0.6) * H;
      const [px, py] = this.paysage ? [b, a] : [a, b];
      const l = (0.3 + r() * 0.75) * PPU;
      x.save();
      x.translate(px, py);
      x.rotate(r() * TAU);
      x.fillStyle = tons[i % 3]!;
      x.strokeStyle = '#3b3230';
      x.lineWidth = 1.4;
      x.beginPath();
      if (m.niveau === 1) x.rect(-l, -l * 0.16, 2 * l, l * 0.32);
      else x.roundRect(-l / 2, -l * 0.4, l, l * 0.8, l * 0.2);
      x.fill();
      x.stroke();
      x.restore();
    }
    return c;
  }

  // ── Faits du moteur ──

  constater(faits: readonly Fait[]): void {
    for (const e of faits) {
      if (e.type === 'breche') {
        this.secousse = 0.7;
        for (let i = 0; i < 14; i++) this.effets.push({ type: 'poussiere', x: LARGEUR / 2 + (this.rng() - 0.5) * 12, y: Y_MUR[e.camp] + (this.rng() - 0.5) * 2.5, t: -this.rng() * 0.3, duree: 1.6 });
        continue;
      }
      const f = this.b.formations[e.id]!;
      if (e.type === 'choc') {
        const c = this.b.formations[f.cible];
        const x = c ? (f.x + c.x) / 2 : f.x, y = c ? (f.y + c.y) / 2 : f.y;
        this.effets.push({ type: 'choc', x, y, t: 0, duree: 0.6 });
        for (let i = 0; i < 6; i++) this.effets.push({ type: 'poussiere', x: x + (this.rng() - 0.5) * 4, y: y + (this.rng() - 0.5) * 2, t: 0, duree: 0.9 });
      } else if (e.type === 'eclat') this.effets.push({ type: 'eclat', x: f.x, y: f.y, t: 0, duree: 1.1 });
    }
  }
  repere(x: number, y: number, attaque: boolean): void { this.effets.push({ type: 'repere', x, y, t: 0, duree: 0.9, couleur: attaque ? '#ff7a5c' : '#ffe08a' }); }

  // ── Image ──

  /** `alpha` : position entre les deux derniers pas. `dt` : temps de bataille écoulé (0 en pause). `reel` : temps réel. */
  dessiner(alpha: number, dt: number, reel: number, choisies: ReadonlySet<number>): void {
    const { ctx, b, k } = this;
    this.temps += dt;
    this.animer(alpha, dt);
    for (const e of this.effets) e.t += e.type === 'repere' ? reel : dt;
    this.effets = this.effets.filter((e) => e.t < e.duree);
    this.secousse = Math.max(0, this.secousse - reel);
    const sx = this.secousse ? Math.sin(this.secousse * 70) * this.secousse * 7 : 0;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#2b2118';
    ctx.fillRect(0, 0, this.largeur, this.hauteur);
    const ox = this.ox - this.cu * k + sx, oy = this.oy - this.cv * k;
    if (this.sol) ctx.drawImage(this.sol, ox - MARGE * k, oy - MARGE * k, (this.sol.width / PPU) * k, (this.sol.height / PPU) * k);

    this.gravir(ox, oy);
    this.coucherMorts(dt, ox, oy);
    this.cercles(alpha, choisies, ox, oy);
    this.debouts(ox, oy);
    this.voler(dt, ox, oy);
    this.eclairer(ox, oy);
    this.etiquettes(alpha, choisies, ox, oy);
  }

  private animer(alpha: number, dt: number): void {
    if (dt <= 0 && this.temps > 0) return;
    const { b } = this;
    const lisse = 1 - Math.exp(-dt * 7);
    for (const t of this.troupes) {
      const f = t.f;
      const fx = f.px + (f.x - f.px) * alpha, fy = f.py + (f.y - f.py) * alpha;
      if (t.posee !== f.surMur) this.aligner(t);
      if (f.etat === 'deroute') t.fuite += dt;
      const reste = f.etat === 'deroute' ? t.debout : Math.min(t.n, Math.ceil((b.effectif(f) / f.effectif0) * t.n));
      while (t.debout > reste) {
        const i = t.chute[--t.debout]!;
        t.vivante[i] = 0;
        if (t.sprite) this.morts.push({ x: t.x[i]!, y: t.y[i]!, t: 0, s: t.sprite, sens: this.rng() < 0.5 ? -1 : 1 });
      }
      // Au contact, les rangs s'avancent vers l'adversaire et s'y mêlent.
      const c = f.etat === 'melee' && !f.surMur && f.cible >= 0 ? b.formations[f.cible]! : null;
      let ax = 0, ay = 0;
      if (c) { const d = Math.hypot(c.x - fx, c.y - fy) || 1; const m = Math.min(1.6, d * 0.3); ax = ((c.x - fx) / d) * m; ay = ((c.y - fy) / d) * m; }
      const fuiteY = (f.camp === 0 ? 1 : -1) * t.fuite * 5;
      for (let i = 0; i < t.n; i++) {
        if (!t.vivante[i]) continue;
        const pousse = c ? 0.6 + 0.4 * Math.sin(this.temps * 1.7 + t.phase[i]!) : 0;
        const cx = fx + t.dx[i]! * (c ? 1.15 : 1) + ax * pousse, cy = fy + t.dy[i]! + ay * pousse + fuiteY;
        t.x[i]! += (cx - t.x[i]!) * lisse;
        t.y[i]! += (cy - t.y[i]!) * lisse;
      }
      if (f.active && f.tireur && (f.etat === 'tir' || f.etat === 'mur')) this.tirer(t, dt);
      if (f.etat === 'charge' && dt > 0 && this.rng() < dt * 9) this.effets.push({ type: 'poussiere', x: fx + (this.rng() - 0.5) * f.rayon * 2, y: fy + (f.camp === 0 ? 1.4 : -1.4), t: 0, duree: 0.8 });
    }
  }

  private tirer(t: Troupe, dt: number): void {
    const { f } = t, pierre = f.unite === 'siege';
    const dense = f.volee > 0 ? 3 : 1;
    t.tir += dt * Math.min(16, t.debout * (pierre ? 0.16 : 0.32)) * dense;
    while (t.tir >= 1) {
      t.tir -= 1;
      if (this.projectiles.length > 170) continue;
      let i = Math.floor(this.rng() * t.n);
      for (let k = 0; k < t.n && !t.vivante[i]; k++) i = (i + 1) % t.n;
      const c = f.volee > 0 && f.voleeCible >= 0 ? this.b.formations[f.voleeCible]! : f.cible >= 0 ? this.b.formations[f.cible]! : null;
      const x1 = c && f.etat === 'tir' ? c.x + (this.rng() - 0.5) * c.rayon * 2.4 : f.x * 0.5 + LARGEUR / 4 + (this.rng() - 0.5) * 9;
      const y1 = c && f.etat === 'tir' ? c.y + (this.rng() - 0.5) * c.rayon * 1.2 : Y_MUR[(1 - f.camp) as 0 | 1] + (this.rng() - 0.5);
      const d = Math.hypot(x1 - t.x[i]!, y1 - t.y[i]!);
      this.projectiles.push({ x0: t.x[i]!, y0: t.y[i]!, x1, y1, t: 0, duree: (pierre ? 0.5 : 0.35) + d * 0.035, pierre, celeste: this.niveau(f) === 7, haut: pierre ? 3 + d * 0.22 : 1 + d * 0.16 });
    }
  }
  private niveau(f: Formation): number { return f.camp === 0 ? this.b.setup.playerWeaponTier : this.b.setup.enemyWeaponTier; }

  private gravir(ox: number, oy: number): void {
    const { ctx, k } = this;
    for (const m of this.b.murs) {
      if (!m || m.debout) continue;
      const c = this.gravats[m.camp]!;
      const [u, v] = this.uv(LARGEUR / 2, Y_MUR[m.camp]);
      const w = (c.width / PPU) * k, h = (c.height / PPU) * k;
      ctx.drawImage(c, u * k + ox - w / 2, v * k + oy - h / 2, w, h);
    }
  }
  private coucherMorts(dt: number, ox: number, oy: number): void {
    const { ctx, k } = this, DUREE = 9, e = this.taille * k;
    if (this.morts.length > 220) this.morts.splice(0, this.morts.length - 220);
    let garder = 0;
    for (const m of this.morts) {
      m.t += dt;
      if (m.t >= DUREE) continue;
      this.morts[garder++] = m;
      const [u, v] = this.uv(m.x, m.y);
      const chute = Math.min(1, m.t / 0.45);
      ctx.globalAlpha = Math.min(1, (DUREE - m.t) / 3) * (1 - 0.35 * chute);
      const a = chute * chute * 1.45 * m.sens, cos = Math.cos(a), sin = Math.sin(a);
      ctx.setTransform(this.dpr * cos, this.dpr * sin, -this.dpr * sin, this.dpr * cos, (u * k + ox) * this.dpr, (v * k + oy) * this.dpr);
      ctx.drawImage(m.s.c, -m.s.ax * e, -m.s.ay * e, m.s.w * e, m.s.h * e);
    }
    this.morts.length = garder;
    ctx.globalAlpha = 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private cercles(alpha: number, choisies: ReadonlySet<number>, ox: number, oy: number): void {
    const { ctx, k } = this;
    for (const { f } of this.troupes) {
      if (!f.active || (this.discret && f.camp === 1)) continue;
      const [u, v] = this.uv(f.px + (f.x - f.px) * alpha, f.py + (f.y - f.py) * alpha);
      const x = u * k + ox, y = v * k + oy, r = (f.surMur ? 3.4 : Math.max(1.3, f.rayon * 1.25)) * k;
      if (this.niveau(f) === 7) {
        const e = r * (2.7 + 0.2 * Math.sin(this.temps * 2.4 + f.id));
        ctx.globalAlpha = 0.75;
        ctx.drawImage(this.halo, x - e / 2, y - e * 0.42, e, e * 0.8);
        ctx.globalAlpha = 1;
      }
      const choisie = choisies.has(f.id);
      if (f.heros || choisie || f.etourdi > 0) {
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.62, 0, 0, TAU);
        ctx.fillStyle = choisie ? 'rgba(255,224,138,.22)' : f.heros ? 'rgba(255,214,90,.28)' : 'rgba(180,160,255,.2)';
        ctx.fill();
        ctx.lineWidth = choisie ? 2.5 : 1.5;
        ctx.strokeStyle = choisie ? '#ffe08a' : f.heros ? '#f2c230' : '#b9a5ff';
        ctx.stroke();
      }
      if (!choisie) continue;
      const c = f.consigne;
      const but = c.type === 'aller' ? c : c.type === 'attaquer' ? this.b.formations[c.cible]! : null;
      if (!but || (c.type === 'aller' && Math.hypot(but.x - f.x, but.y - f.y) < 1)) continue;
      const [bu, bv] = this.uv(but.x, but.y);
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = c.type === 'aller' ? 'rgba(255,240,190,.85)' : 'rgba(255,122,92,.95)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(bu * k + ox, bv * k + oy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** Tout ce qui est debout, du plus loin au plus proche. */
  private readonly file: { v: number; vy: number; u: number; s: Image2D; e: number; a: number }[] = [];
  private nbFile = 0;
  private enfiler(u: number, v: number, s: Image2D | undefined, e: number, tri = v, a = 1): void {
    if (!s) return;
    const q = (this.file[this.nbFile] ??= { v: 0, vy: 0, u: 0, s, e: 0, a: 1 });
    this.nbFile++;
    q.v = tri; q.vy = v; q.u = u; q.s = s; q.e = e; q.a = a;
  }
  private debouts(ox: number, oy: number): void {
    const { ctx, k, taille } = this;
    this.nbFile = 0;
    for (const m of this.b.murs) if (m) this.murailles(m);
    let nb = 0;
    for (const t of this.troupes) {
      const { f } = t;
      if (f.etat === 'battue' || t.fuite > 2.5 || (this.discret && f.camp === 1)) continue;
      const bouge = f.etat === 'marche' || f.etat === 'charge' || f.etat === 'repli' || t.fuite > 0;
      const bat = f.etat === 'melee' || f.etat === 'mur';
      const rapide = f.etat === 'charge' ? 15 : 9;
      const a = t.fuite > 0 ? Math.max(0, 1 - t.fuite / 2.5) : 1;
      const e = taille * (f.heros ? 1.35 : f.unite === 'siege' ? 1.15 : 1);
      const surMur = f.surMur && this.b.murs[f.camp]?.debout;
      for (let i = 0; i < t.n; i++) {
        if (!t.vivante[i]) continue;
        nb++;
        const [u, v] = this.uv(t.x[i]!, t.y[i]!);
        const p = t.phase[i]!;
        const saut = f.etourdi > 0 ? 0 : bouge ? Math.abs(Math.sin(this.temps * rapide + p)) * 0.22 : bat && !f.tireur ? Math.max(0, Math.sin(this.temps * 6.5 + p)) * 0.3 : Math.sin(this.temps * 1.6 + p) * 0.03;
        const el = surMur ? 0.2 : 0;
        this.enfiler(u, v - saut - el, t.sprite, e, v + (surMur ? 1.2 : 0), a);
      }
    }
    this.figurines = nb;
    const file = this.file;
    if (file.length > this.nbFile) file.length = this.nbFile;
    file.sort((a, b) => a.v - b.v);
    for (const q of file) {
      const e = q.e * k, s = q.s;
      if (q.a !== 1) ctx.globalAlpha = q.a;
      ctx.drawImage(s.c, q.u * k + ox - s.ax * e, q.vy * k + oy - s.ay * e, s.w * e, s.h * e);
      if (q.a !== 1) ctx.globalAlpha = 1;
    }
  }

  private murailles(m: Mur): void {
    const nb = LARGEUR / TUILE, milieu = (nb - 1) / 2;
    const tours = m.camp === 0 ? Math.min(4, this.b.setup.rampart!.towers) : 4;
    const place = [0, nb - 1, milieu - 2, milieu + 2].slice(0, tours);
    const e = TUILE / 64;
    const tremble = m.touche > 0 && m.debout ? Math.sin(this.temps * 60) * 0.05 : 0;
    const porte = m.camp === 1 || this.b.setup.rampart!.gates > 0;
    // Le mur déborde du terrain : on ne le contourne pas.
    for (let i = -5; i < nb + 5; i++) {
      if (!m.debout && Math.abs(i - milieu) <= 1) continue;
      const [u, v] = this.uv((i + 0.5) * TUILE, Y_MUR[m.camp]);
      let masque: number | string = this.paysage ? 5 : 10;
      if (!m.debout && i === milieu - 2) masque = this.paysage ? 1 : 8;
      if (!m.debout && i === milieu + 2) masque = this.paysage ? 4 : 2;
      if (i === milieu && porte) masque = this.paysage ? 'porte.h' : 'porte.v';
      const bas = v + TUILE / 2;
      this.enfiler(u + tremble, bas, this.s.normal[`w.${m.niveau}.${masque}`], e, v + 0.3);
      if (place.includes(i)) this.enfiler(u + tremble, bas, this.s.normal[`w.${m.niveau}.tour`], e, v + 0.4);
    }
  }

  private voler(dt: number, ox: number, oy: number): void {
    const { ctx, k } = this;
    let garder = 0;
    ctx.lineCap = 'round';
    for (const p of this.projectiles) {
      p.t += dt / p.duree;
      if (p.t >= 1) {
        if (p.pierre) this.effets.push({ type: 'impact', x: p.x1, y: p.y1, t: 0, duree: 0.5 });
        continue;
      }
      this.projectiles[garder++] = p;
      const pos = (t: number): [number, number] => {
        const [u, v] = this.uv(p.x0 + (p.x1 - p.x0) * t, p.y0 + (p.y1 - p.y0) * t);
        return [u * k + ox, (v - 1.2 - 4 * p.haut * t * (1 - t)) * k + oy];
      };
      const [x, y] = pos(p.t);
      if (p.pierre) {
        ctx.fillStyle = p.celeste ? '#d3c4ff' : '#4a4038';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.4, 0.36 * k), 0, TAU);
        ctx.fill();
      } else {
        const [a, b] = pos(Math.max(0, p.t - 0.07));
        const d = Math.hypot(x - a, y - b) || 1, l = Math.max(7, 0.95 * k);
        ctx.strokeStyle = 'rgba(30,18,10,.8)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - ((x - a) / d) * l, y - ((y - b) / d) * l);
        ctx.stroke();
        ctx.strokeStyle = p.celeste ? '#cbbcff' : '#f7e7bd';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }
    this.projectiles.length = garder;
  }

  private eclairer(ox: number, oy: number): void {
    const { ctx, k } = this;
    for (const e of this.effets) {
      if (e.t < 0) continue;
      const [u, v] = this.uv(e.x, e.y);
      const x = u * k + ox, y = v * k + oy, p = e.t / e.duree;
      if (e.type === 'poussiere' || e.type === 'impact') {
        ctx.fillStyle = `rgba(222,200,160,${0.5 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(x, y - p * k, (0.5 + p * (e.type === 'impact' ? 1.1 : 1.6)) * k, 0, TAU);
        ctx.fill();
      } else if (e.type === 'choc') {
        ctx.strokeStyle = `rgba(255,236,170,${1 - p})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r0 = (0.8 + p * 1.8) * k, r1 = (1.6 + p * 2.8) * k; ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.7); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.7); }
        ctx.stroke();
      } else if (e.type === 'eclat') {
        ctx.strokeStyle = `rgba(200,182,255,${1 - p})`;
        ctx.lineWidth = 8 * (1 - p) + 1;
        ctx.beginPath();
        ctx.ellipse(x, y, (1 + p * 8) * k, (1 + p * 8) * k * 0.65, 0, 0, TAU);
        ctx.stroke();
      } else {
        ctx.strokeStyle = e.couleur!;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x, y, 26 - p * 14, (26 - p * 14) * 0.65, 0, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  private etiquettes(alpha: number, choisies: ReadonlySet<number>, ox: number, oy: number): void {
    const { ctx, k, b } = this;
    this.bannieres = [];
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const H = 21;
    const ordre = [...this.troupes].filter((t) => t.f.active && !(this.discret && t.f.camp === 1)).sort((p, q) => this.uv(p.f.x, p.f.y)[1] - this.uv(q.f.x, q.f.y)[1]);
    for (const { f, sprite } of ordre) {
      const [u, v] = this.uv(f.px + (f.x - f.px) * alpha, f.py + (f.y - f.py) * alpha);
      const texte = f.heros ? '' : court(b.effectif(f));
      const marque = this.marque(f);
      const w = 23 + (texte ? ctx.measureText(texte).width + 5 : 0) + (marque ? 12 : 0);
      const x = Math.min(this.largeur - w - 2, Math.max(2, u * k + ox - w / 2));
      let y = v * k + oy - (this.taille * 78 + (f.surMur ? 1.4 : f.rayon * 0.55)) * k - H * 0.4;
      // Les bannières qui se recouvrent se décalent.
      for (let essai = 0; essai < 6; essai++) {
        const q = this.bannieres.find((z) => x < z.x + z.w + 1 && x + w + 1 > z.x && y < z.y + z.h + 1 && y + H + 1 > z.y);
        if (!q) break;
        y = q.y + q.h + 1.5;
      }
      this.bannieres.push({ id: f.id, x, y, w, h: H });
      const choisie = choisies.has(f.id);
      ctx.beginPath();
      ctx.roundRect(x, y, w, H, 4);
      ctx.fillStyle = f.camp === 0 ? '#1f3f73' : '#7c231a';
      ctx.fill();
      ctx.lineWidth = choisie ? 2.5 : 1;
      ctx.strokeStyle = choisie ? '#ffe08a' : 'rgba(20,12,8,.85)';
      ctx.stroke();
      if (sprite) {
        // Le buste de l'unité, dans la pastille.
        const s = this.s.normal[cleFigurine(b, f)]!;
        const e = s.c.width / s.w;
        const [sx, sy, sl] = f.unite === 'cavalier' && !f.heros ? [22, 2, 50] : f.unite === 'siege' ? [6, 6, 60] : [12, 0, 42];
        ctx.drawImage(s.c, sx * e, sy * e, sl * e, sl * e, x + 2, y + 1, 18, 18);
      }
      if (texte) { ctx.fillStyle = '#fff6df'; ctx.fillText(texte, x + 22, y + 9.5); }
      if (marque) {
        const mx = x + w - 8, my = y + 9;
        ctx.fillStyle = marque > 0 ? '#a6ee7c' : '#ffb09a';
        ctx.beginPath();
        ctx.moveTo(mx - 5, my + 4 * marque);
        ctx.lineTo(mx + 5, my + 4 * marque);
        ctx.lineTo(mx, my - 5 * marque);
        ctx.fill();
      }
      const vie = Math.max(0, f.pv / (f.pvSoldat * f.effectif0));
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(x + 2, y + H - 4.5, w - 4, 3);
      ctx.fillStyle = vie > 0.6 ? '#8fd65f' : vie > 0.35 ? '#f0c040' : '#ff6a4a';
      ctx.fillRect(x + 2, y + H - 4.5, (w - 4) * vie, 3);
    }
  }
  /** +1 avantage, −1 désavantage, 0 sans objet. */
  private marque(f: Formation): number {
    if ((f.etat !== 'melee' && f.etat !== 'tir') || f.cible < 0 || f.heros) return 0;
    const c = this.b.formations[f.cible]!;
    if (c.heros) return 0;
    const r = rapport(f.unite, c.unite);
    return r > 1.25 ? 1 : r < 0.8 ? -1 : 0;
  }
}

/** Effectif court : 940, 1 240, 12 k. */
export const court = (v: number): string => (v < 10_000 ? v.toLocaleString('fr-FR') : `${Math.round(v / 1000)} k`);

/** Unités contre lesquelles une unité a l'avantage, ou qu'elle craint. */
export function affinites(u: UnitId): { fort: UnitId[]; craint: UnitId[] } {
  const autres = UNIT_IDS.filter((x) => x !== u);
  return { fort: autres.filter((x) => rapport(u, x) > 1.35), craint: autres.filter((x) => rapport(u, x) < 0.74) };
}
