/** Motifs d'essai (`?motifs`) pour mesurer le semis tant que ART n'a pas ses clés 'm.*'. Jamais utilisés sinon. */
import { Terrain, type ArtApi } from '../../contracts';

const arbre = (x: number, y: number, r: number, c: string) =>
  `<path d="M${x - 1.5} ${y}h3v-6h-3z" fill="#5b3a1e"/><circle cx="${x}" cy="${y - 5 - r}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.3}" cy="${y - 6 - r * 1.3}" r="${r * 0.5}" fill="#6fa052" opacity=".8"/>`;
const pic = (x: number, b: number, l: number, h: number) =>
  `<path d="M${x - l} ${b}L${x} ${b - h}L${x + l} ${b}z" fill="#8d8a90"/><path d="M${x} ${b - h}L${x + l} ${b}H${x + l * 0.1}z" fill="#66636c"/><path d="M${x} ${b - h}l${-l * 0.32} ${h * 0.33} ${l * 0.2} ${-h * 0.04} ${l * 0.12} ${h * 0.1} ${l * 0.12} ${-h * 0.09} ${l * 0.2} ${h * 0.03}z" fill="#f3f1ee"/>`;

function dessin(t: number, v: number): string {
  const d = v * 5;
  if (t === Terrain.Foret) return arbre(18 + d, 46, 9, '#2f6a35') + arbre(46 - d, 48, 10, '#3a7a3c') + arbre(32, 62, 12, '#2b6233');
  if (t === Terrain.Montagne) return pic(20 + d, 60, 16, 34) + pic(38, 62, 24, 54 - d);
  if (t === Terrain.Colline) return `<path d="M4 62Q${22 + d} ${26 - d} 44 62z" fill="#b8874f"/><path d="M24 62Q44 34 62 62z" fill="#a27443"/>`;
  if (t === Terrain.Marais) return `<path d="M20 62V40M26 62V34M32 62V42M40 62V${36 + d}" stroke="#5a6b3a" stroke-width="3"/>`;
  if (t === Terrain.Mer || t === Terrain.Lac) return '<path d="M12 50q8-7 16 0t16 0" stroke="#cfe8f2" stroke-width="2.5" fill="none" opacity=".7"/>';
  return `<path d="M${22 + d} 62q-4-9-8-10M${24 + d} 62q0-10 1-14M${26 + d} 62q4-9 8-10" stroke="#7a8a3a" stroke-width="2.5" fill="none"/>`;
}

export function avecMotifs(art: ArtApi): ArtApi {
  if (art.keys().some((k) => k.startsWith('m.'))) return art;
  const cles = [0, 1, 2, 4, 5, 6, 7, 8, 9].flatMap((t) => [0, 1, 2].map((v) => `m.${t}.${v}`));
  return {
    ...art,
    keys: () => [...art.keys(), ...cles],
    async buildAtlas(opts) {
      const T = opts?.tileSize ?? 64;
      const demandees = opts?.keys ?? [...art.keys(), ...cles];
      const src = await art.buildAtlas({ tileSize: T, keys: demandees.filter((k) => !k.startsWith('m.')) });
      const miennes = demandees.filter((k) => k.startsWith('m.'));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(src.canvas.width, T * 12);
      canvas.height = src.canvas.height + Math.ceil(miennes.length / 12) * T;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(src.canvas as CanvasImageSource, 0, 0);
      const frames = { ...src.frames };
      await Promise.all(miennes.map(async (k, i) => {
        const [, t, v] = k.split('.').map(Number) as [number, number, number];
        const img = new Image();
        img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}" viewBox="0 0 64 64">${dessin(t, v)}</svg>`);
        await img.decode();
        const f = { x: (i % 12) * T, y: src.canvas.height + Math.floor(i / 12) * T, w: T, h: T };
        ctx.drawImage(img, f.x, f.y, T, T);
        frames[k] = f;
      }));
      return { canvas, tileSize: T, frames };
    },
  };
}
