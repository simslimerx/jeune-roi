// BOUCHON PROVISOIRE écrit par le chef de projet pour que la Carte puisse
// avancer en parallèle. L'agent Images le remplace entièrement.
import type { ArtApi, ArtAtlas, AtlasFrame, Terrain } from '../contracts';

const COLORS = [0x2f5f8f, 0xe3d7a0, 0x4f8fc0, 0x5aa0d0, 0xb7cf6b, 0x8fc46a, 0x3f7d3a, 0xb59a62, 0x8a8a8a, 0x5f7a5a, 0x3f86c4];

function tileSvg(color: number, size: number): string {
  const hex = '#' + color.toString(16).padStart(6, '0');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" fill="${hex}"/></svg>`;
}

function allKeys(): string[] {
  const keys: string[] = [];
  for (let t = 0; t < 11; t++) for (let v = 0; v < 4; v++) keys.push(`t.${t}.${v}`);
  return keys;
}

export const ART: ArtApi = {
  terrainColor: (t: Terrain) => COLORS[t] ?? 0xff00ff,
  palette: { fond: '#2b2118', or: '#e8c56a', texte: '#f3e6c8' },
  realmColor: (realm: number) => (realm < 0 ? 0xe8c56a : [0xc0392b, 0x8e44ad, 0x2980b9, 0x16a085, 0xd35400, 0x7f8c8d, 0x2c3e50, 0xb03a6b][realm % 8]!),
  keys: allKeys,
  svg(key: string): string {
    const m = /^t\.(\d+)\.(\d+)$/.exec(key);
    return m ? tileSvg(COLORS[Number(m[1])] ?? 0xff00ff, 64) : '';
  },
  dataUrl(key: string): string {
    const s = this.svg(key);
    return s ? 'data:image/svg+xml;utf8,' + encodeURIComponent(s) : '';
  },
  async buildAtlas(opts?: { tileSize?: number; keys?: string[] }): Promise<ArtAtlas> {
    const tileSize = opts?.tileSize ?? 64;
    const keys = opts?.keys ?? allKeys();
    const cols = 8;
    const canvas = document.createElement('canvas');
    canvas.width = cols * tileSize;
    canvas.height = Math.ceil(keys.length / cols) * tileSize;
    const ctx = canvas.getContext('2d')!;
    const frames: Record<string, AtlasFrame> = {};
    keys.forEach((k, i) => {
      const m = /^t\.(\d+)\./.exec(k);
      const x = (i % cols) * tileSize;
      const y = Math.floor(i / cols) * tileSize;
      ctx.fillStyle = '#' + (COLORS[m ? Number(m[1]) : 0] ?? 0xff00ff).toString(16).padStart(6, '0');
      ctx.fillRect(x, y, tileSize, tileSize);
      frames[k] = { x, y, w: tileSize, h: tileSize };
    });
    return { canvas, tileSize, frames };
  },
};
