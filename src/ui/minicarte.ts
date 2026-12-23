/** Mini-carte repliable et boutons de vue. */
import type { MapView, WorldData } from '../contracts';
import { boutonIcone, h, icone } from './dom';
import { reglages, regler } from './reglages';
import { T } from './textes.fr';

export class PanneauVue {
  readonly boutons: HTMLElement;
  readonly racine = h('div', 'minicarte');
  private readonly toile = h('canvas');
  private readonly bascule: HTMLButtonElement;
  sale = true;

  constructor(private readonly vue: MapView, monde: WorldData, autres: HTMLElement[]) {
    this.bascule = boutonIcone('rond-carte', T.miniCarte, () => this.basculer(), icone('carte', T.miniCarte));
    this.boutons = h('nav', 'boutons-vue', this.bascule,
      boutonIcone('rond-carte', T.chateau, () => this.rentrer(monde), icone('bouclier', T.chateau)), ...autres);
    this.toile.setAttribute('role', 'img');
    this.toile.setAttribute('aria-label', T.miniCarte);
    this.racine.append(this.toile);
    const viser = (e: PointerEvent): void => {
      const p = vue.minimapToTile(this.toile, e.clientX, e.clientY);
      vue.setCamera(p.x, p.y);
    };
    this.toile.addEventListener('pointerdown', (e) => { this.toile.setPointerCapture(e.pointerId); viser(e); });
    this.toile.addEventListener('pointermove', (e) => { if (e.buttons) viser(e); });
    this.racine.hidden = !(reglages.miniCarte ?? innerWidth >= 900);
    this.bascule.setAttribute('aria-pressed', String(!this.racine.hidden));
  }
  basculer(): void {
    this.racine.hidden = !this.racine.hidden;
    regler('miniCarte', !this.racine.hidden);
    this.bascule.setAttribute('aria-pressed', String(!this.racine.hidden));
    this.sale = true;
    this.tic();
  }
  rentrer(monde: WorldData): void {
    this.vue.setCamera(monde.startX + 0.5, monde.startY + 0.5, Math.max(24, this.vue.camera.zoom), true);
  }
  tic(): void {
    if (!this.sale || this.racine.hidden) return;
    this.sale = false;
    const l = Math.round(this.toile.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (this.toile.width !== l) this.toile.width = this.toile.height = l;
    this.vue.drawMinimap(this.toile);
  }
}
