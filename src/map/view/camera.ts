/** Caméra : centre (en cases) et zoom (px CSS par case), bornes, inertie, trajets animés. */
import { MAP_SIZE, type Camera } from '../../contracts';

export const ZOOM_MAX = 96;
/** Freinage de l'inertie, par seconde. */
const FREIN = 4.2;

const borner = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class CameraCarte {
  /** Objet stable, exposé tel quel par MapView.camera. */
  readonly vue: Camera = { x: MAP_SIZE / 2, y: MAP_SIZE / 2, zoom: 1 };
  largeur = 1;
  hauteur = 1;
  /** Augmente à chaque changement réel. */
  version = 0;

  private vx = 0; // inertie, en px CSS par seconde
  private vy = 0;
  private zoomVise: { zoom: number; px: number; py: number } | null = null;
  private trajet: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; duree: number } | null = null;

  get zoomMin(): number {
    return Math.min(this.largeur, this.hauteur) / MAP_SIZE;
  }

  taille(l: number, h: number): void {
    // Reste sur « carte entière » si on y était (rotation du téléphone).
    const entiere = this.vue.zoom <= this.zoomMin * 1.001;
    this.largeur = Math.max(1, l);
    this.hauteur = Math.max(1, h);
    this.placer(this.vue.x, this.vue.y, entiere ? this.zoomMin : this.vue.zoom);
  }

  get enMouvement(): boolean {
    return this.trajet !== null || this.zoomVise !== null || this.vx !== 0 || this.vy !== 0;
  }

  /** Limite le centre : on peut amener un bord au quart de l'écran (pour dégager les panneaux). */
  private limite(v: number, taillePx: number, zoom: number): number {
    const demi = taillePx / 2 / zoom;
    const jeu = borner((zoom / this.zoomMin - 1) / 0.6, 0, 1);
    const bas = demi * (1 - 0.5 * jeu);
    const haut = MAP_SIZE - bas;
    return bas >= haut ? MAP_SIZE / 2 : borner(v, bas, haut);
  }

  placer(x: number, y: number, zoom: number): void {
    const z = borner(zoom, this.zoomMin, ZOOM_MAX);
    const nx = this.limite(x, this.largeur, z);
    const ny = this.limite(y, this.hauteur, z);
    const v = this.vue;
    if (nx === v.x && ny === v.y && z === v.zoom) return;
    v.x = nx; v.y = ny; v.zoom = z;
    this.version++;
  }

  arreter(): void {
    this.vx = this.vy = 0;
    this.zoomVise = null;
    this.trajet = null;
  }

  aller(x: number, y: number, zoom: number, anime: boolean): void {
    this.arreter();
    if (!anime) return this.placer(x, y, zoom);
    const v = this.vue;
    const z1 = borner(zoom, this.zoomMin, ZOOM_MAX);
    const dist = Math.hypot(x - v.x, y - v.y) * Math.min(v.zoom, z1);
    this.trajet = {
      x0: v.x, y0: v.y, z0: v.zoom, x1: x, y1: y, z1,
      t: 0, duree: borner(0.25 + dist / 4000 + Math.abs(Math.log(z1 / v.zoom)) * 0.12, 0.25, 0.9),
    };
  }

  deplacer(dxPx: number, dyPx: number): void {
    const v = this.vue;
    this.placer(v.x - dxPx / v.zoom, v.y - dyPx / v.zoom, v.zoom);
  }

  /** Zoome en gardant fixe le point (px,py), en px CSS depuis le coin de la vue. */
  zoomerEn(px: number, py: number, zoom: number): void {
    const v = this.vue;
    const z = borner(zoom, this.zoomMin, ZOOM_MAX);
    const mx = v.x + (px - this.largeur / 2) / v.zoom;
    const my = v.y + (py - this.hauteur / 2) / v.zoom;
    this.placer(mx - (px - this.largeur / 2) / z, my - (py - this.hauteur / 2) / z, z);
  }

  /** Zoom progressif (molette, clavier). */
  viserZoom(px: number, py: number, facteur: number): void {
    this.trajet = null;
    const depart = this.zoomVise ? this.zoomVise.zoom : this.vue.zoom;
    this.zoomVise = { zoom: borner(depart * facteur, this.zoomMin, ZOOM_MAX), px, py };
  }

  lancer(vx: number, vy: number): void {
    const v = Math.hypot(vx, vy);
    if (v < 40) return;
    const k = Math.min(1, 5000 / v);
    this.vx = vx * k;
    this.vy = vy * k;
  }

  avancer(dt: number): void {
    if (this.trajet) {
      const a = this.trajet;
      a.t = Math.min(1, a.t + dt / a.duree);
      const e = 1 - (1 - a.t) ** 3;
      const z = a.z0 * (a.z1 / a.z0) ** e;
      // Position interpolée en espace écran, pour que zoom et déplacement s'accordent.
      const k = Math.abs(a.z1 - a.z0) < 1e-6 ? e : (1 / z - 1 / a.z0) / (1 / a.z1 - 1 / a.z0);
      this.placer(a.x0 + (a.x1 - a.x0) * k, a.y0 + (a.y1 - a.y0) * k, z);
      if (a.t >= 1) this.trajet = null;
    }
    if (this.zoomVise) {
      const c = this.zoomVise;
      const reste = Math.log(c.zoom / this.vue.zoom);
      const e = 1 - Math.exp(-dt * 16);
      if (Math.abs(reste) < 0.002) {
        this.zoomerEn(c.px, c.py, c.zoom);
        this.zoomVise = null;
      } else {
        this.zoomerEn(c.px, c.py, this.vue.zoom * Math.exp(reste * e));
      }
    }
    if (this.vx !== 0 || this.vy !== 0) {
      const avant = this.version;
      // Intégrale exacte du freinage : le trajet total est le même à 60 comme à 5 images/s.
      const f = Math.exp(-dt * FREIN);
      const parcours = (1 - f) / FREIN;
      this.deplacer(this.vx * parcours, this.vy * parcours);
      this.vx *= f;
      this.vy *= f;
      if (Math.hypot(this.vx, this.vy) < 12 || this.version === avant) this.vx = this.vy = 0;
    }
  }
}
