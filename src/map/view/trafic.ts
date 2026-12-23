/**
 * Charrettes et marcheurs sur les routes reliées au château. Pur décor : une
 * vingtaine de passants errent dans la zone visible, naissent et disparaissent
 * hors de la simulation, et suivent la même ondulation que le ruban de route.
 */
import { MAP_SIZE, TileFlag, type Camera } from '../../contracts';
import type { AtlasImages } from './atlas';
import { GENRE } from './shaders';
import type { CoucheSprites } from './sprites';

const N = MAP_SIZE;
const MAXIMUM = 24;
/** Directions N, E, S, O : bit de raccord, déplacement, bord de case. */
const DIR = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const;

interface Passant { tile: number; de: number; vers: number; t: number; vitesse: number; charrette: boolean; miroir: boolean }

export class Trafic {
  private readonly passants: Passant[] = [];
  private readonly images: { charrette: ReturnType<AtlasImages['image']>; marcheur: ReturnType<AtlasImages['image']> };

  constructor(private readonly couche: CoucheSprites, atlas: AtlasImages, private readonly etat: Uint8Array, private readonly bruit: Uint8Array) {
    this.images = { charrette: atlas.image('x.charrette'), marcheur: atlas.image('x.marcheur') };
  }

  get possible(): boolean { return this.images.charrette !== null || this.images.marcheur !== null; }
  get presents(): boolean { return this.passants.length > 0; }

  /** Même bruit que le shader (texture 128 × 128 répétée, lue avec interpolation), centré sur 0. */
  private lireBruit(x: number, y: number, canal: number): number {
    const u = x * 0.047 * 128 - 0.5, v = y * 0.047 * 128 - 0.5;
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const b = (a: number, c: number) => this.bruit[(((c & 127) * 128 + (a & 127)) * 2) + canal]!;
    return ((b(i, j) * (1 - f) + b(i + 1, j) * f) * (1 - g) + (b(i, j + 1) * (1 - f) + b(i + 1, j + 1) * f) * g) / 255 - 0.5;
  }

  private route(flags: Uint8Array, tile: number): boolean {
    return tile >= 0 && tile < N * N && (flags[tile]! & (TileFlag.Road | TileFlag.RoadLinked | TileFlag.Revealed)) === (TileFlag.Road | TileFlag.RoadLinked | TileFlag.Revealed);
  }

  /** Sorties possibles d'une case, sauf celle d'où l'on vient ; demi-tour s'il n'y en a pas. */
  private sortie(flags: Uint8Array, tile: number, de: number): number {
    const m = this.etat[tile * 4 + 1]! & 15;
    const choix: number[] = [];
    DIR.forEach(([bit, dx, dy], k) => { if (k !== de && m & bit && this.route(flags, tile + dy * N + dx)) choix.push(k); });
    return choix.length ? choix[Math.floor(Math.random() * choix.length)]! : de;
  }

  avancer(dt: number, flags: Uint8Array | null, vue: Camera, largeur: number, hauteur: number): void {
    if (!flags || !this.possible || vue.zoom < 13) {
      if (this.passants.length) { this.passants.length = 0; this.couche.valider(0); }
      return;
    }
    const l = largeur / vue.zoom / 2 + 1.5, h = hauteur / vue.zoom / 2 + 1.5;
    // Naissances : quelques essais au hasard par image, sans parcourir la carte.
    const voulu = Math.min(MAXIMUM, Math.ceil((l * h) / 14));
    for (let essai = 0; essai < 24 && this.passants.length < voulu; essai++) {
      const x = Math.floor(vue.x + (Math.random() * 2 - 1) * l), y = Math.floor(vue.y + (Math.random() * 2 - 1) * h);
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const tile = y * N + x;
      if (!this.route(flags, tile)) continue;
      const de = this.sortie(flags, tile, -1);
      if (de < 0) continue;
      const charrette = this.images.marcheur === null || (this.images.charrette !== null && Math.random() < 0.4);
      this.passants.push({ tile, de, vers: this.sortie(flags, tile, de), t: Math.random(), vitesse: charrette ? 0.75 : 0.42, charrette, miroir: false });
    }
    this.couche.reserver(MAXIMUM);
    let n = 0;
    for (let i = this.passants.length - 1; i >= 0; i--) {
      const p = this.passants[i]!;
      p.t += p.vitesse * Math.min(dt, 0.2);
      if (p.t >= 1) {
        const [, dx, dy] = DIR[p.vers]!;
        const suivante = p.tile + dy * N + dx;
        p.t -= 1;
        if (p.vers === p.de || !this.route(flags, suivante)) p.de = p.vers; // demi-tour au bout du chemin
        else { p.tile = suivante; p.de = (p.vers + 2) % 4; }
        p.vers = this.sortie(flags, p.tile, p.de);
      }
      const cx = p.tile % N, cy = Math.floor(p.tile / N);
      if (Math.abs(cx - vue.x) > l + 2 || Math.abs(cy - vue.y) > h + 2 || !this.route(flags, p.tile)) {
        this.passants.splice(i, 1);
        continue;
      }
      const [, ax, ay] = DIR[p.de]!;
      const [, bx, by] = DIR[p.vers]!;
      let gx: number, gy: number, sens: number;
      if (p.de === p.vers) { // cul-de-sac : jusqu'au centre et retour
        const k = 0.5 * Math.abs(1 - 2 * p.t);
        gx = ax * k; gy = ay * k; sens = p.t < 0.5 ? -ax : ax;
      } else if ((p.de + 2) % 4 === p.vers) {
        gx = 0.5 * (ax * (1 - p.t) + bx * p.t); gy = 0.5 * (ay * (1 - p.t) + by * p.t); sens = bx - ax;
      } else { // virage : quart de cercle autour du coin commun, comme le ruban
        const a = (p.t * Math.PI) / 2;
        gx = 0.5 * (ax + bx) - 0.5 * (bx * Math.cos(a) + ax * Math.sin(a));
        gy = 0.5 * (ay + by) - 0.5 * (by * Math.cos(a) + ay * Math.sin(a));
        sens = bx - ax;
      }
      if (sens !== 0) p.miroir = sens < 0;
      const x0 = cx + 0.5 + gx, y0 = cy + 0.5 + gy;
      const x = x0 - this.lireBruit(x0, y0, 1) * 0.55, y = y0 - this.lireBruit(x0, y0, 0) * 0.55;
      const im = p.charrette ? this.images.charrette! : this.images.marcheur!;
      this.couche.ecrire(n++, x, y + 0.1, p.charrette ? 0.62 : 0.5, 0, 0, p.miroir ? 1 : 0, im.cellule, im.images, GENRE.decor, (i * 0.618) % 1, 0xffffff);
    }
    this.couche.valider(n);
  }
}
