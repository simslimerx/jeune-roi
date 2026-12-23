/** Mini-carte dans un canvas 2D : fond en cache, voile (brouillard et possession) tenu à jour par rectangles. */
import { MAP_SIZE, SiteKind, SiteState, TileFlag, type ArtApi, type GameState, type WorldData } from '../../contracts';
import type { CameraCarte } from './camera';
import type { Rect } from './donnees';

const N = MAP_SIZE;
const TOUT: Rect = { x0: 0, y0: 0, x1: N - 1, y1: N - 1 };

function toile(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  return [c, c.getContext('2d')!];
}

export class MiniCarte {
  private fond: HTMLCanvasElement | null = null;
  private voile: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;
  private pixels: ImageData | null = null;
  private sale: Rect | null = null;
  private state: GameState | null = null;

  constructor(private readonly world: WorldData, private readonly art: ArtApi, private readonly lointain: Uint8Array<ArrayBuffer>) {}

  attacher(state: GameState): void {
    this.state = state;
    this.sale = TOUT;
  }

  salir(r: Rect): void {
    const s = this.sale;
    this.sale = s
      ? { x0: Math.min(s.x0, r.x0), y0: Math.min(s.y0, r.y0), x1: Math.max(s.x1, r.x1), y1: Math.max(s.y1, r.y1) }
      : r;
  }

  private majVoile(): void {
    const st = this.state;
    if (!st || !this.sale) return;
    this.voile ??= toile();
    this.pixels ??= new ImageData(N, N);
    const { x0, y0, x1, y1 } = this.sale;
    const px = new Uint32Array(this.pixels.data.buffer); // ABGR
    const f = st.tileFlags;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0, i = y * N + x0; x <= x1; x++, i++) {
        const b = f[i]!;
        px[i] = b & TileFlag.Owned ? 0x8c3fc4ff : b & TileFlag.Revealed ? 0 : 0xf5211b1e;
      }
    }
    this.voile[1].putImageData(this.pixels, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    this.sale = null;
  }

  dessiner(cible: HTMLCanvasElement, cam: CameraCarte): void {
    const ctx = cible.getContext('2d');
    if (!ctx || !cible.width || !cible.height) return;
    if (!this.fond) {
      const [c, fctx] = toile();
      fctx.putImageData(new ImageData(new Uint8ClampedArray(this.lointain.buffer), N, N), 0, 0);
      this.fond = c;
    }
    this.majVoile();
    const L = cible.width, H = cible.height;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.clearRect(0, 0, L, H);
    ctx.drawImage(this.fond, 0, 0, L, H);
    if (this.state && this.voile) ctx.drawImage(this.voile[0], 0, 0, L, H);

    const kx = L / N, ky = H / N;
    const e = L / Math.max(1, cible.clientWidth || L); // px du canvas par px CSS
    const css = (c: number) => '#' + c.toString(16).padStart(6, '0');
    const point = (x: number, y: number, r: number, couleur: string) => {
      ctx.beginPath();
      ctx.arc((x + 0.5) * kx, (y + 0.5) * ky, r * e, 0, Math.PI * 2);
      ctx.fillStyle = couleur;
      ctx.fill();
      ctx.lineWidth = e;
      ctx.strokeStyle = '#1b120a';
      ctx.stroke();
    };
    for (const s of this.world.sites) {
      if (s.kind !== SiteKind.Capitale && s.kind !== SiteKind.Cratere) continue;
      const etat = this.state ? this.state.siteState[s.id]! : SiteState.Vu;
      if (etat === SiteState.Cache) continue;
      if (s.kind === SiteKind.Cratere) point(s.x, s.y, 1.8, '#9b7bff');
      else point(s.x, s.y, 3, css(this.art.realmColor(etat >= SiteState.Acquis ? -1 : Math.max(0, s.realm) % 20)));
    }
    point(this.world.startX, this.world.startY, 2.4, '#ffffff');

    const v = cam.vue;
    const l = cam.largeur / v.zoom, h = cam.hauteur / v.zoom;
    const x0 = Math.max(0, (v.x - l / 2) * kx), y0 = Math.max(0, (v.y - h / 2) * ky);
    const x1 = Math.min(L, (v.x + l / 2) * kx), y1 = Math.min(H, (v.y + h / 2) * ky);
    ctx.lineWidth = 3 * e;
    ctx.strokeStyle = 'rgba(20,12,6,.7)';
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.lineWidth = 1.5 * e;
    ctx.strokeStyle = '#fff3cf';
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }
}
