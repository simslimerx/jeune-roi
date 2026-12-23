/**
 * Aperçu PNG du monde entier (1 pixel par case), pour juger la géographie à l'œil.
 *   node src/map/gen/apercu.mjs <dossier> [graines séparées par des virgules] [villages] [camps] [capitales]
 * Vite charge le TypeScript ; aucune dépendance supplémentaire.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const [dossier = '.', graines = '1,2,3,4', villages = '400', camps = '60', capitals = '8'] = process.argv.slice(2);
const { module } = await runnerImport(fileURLToPath(new URL('./index.ts', import.meta.url)), { configFile: false, logLevel: 'error' });

const COULEURS = [
  [38, 84, 140], [240, 222, 160], [74, 160, 214], [74, 160, 214], [216, 200, 100], [142, 200, 92],
  [46, 112, 58], [178, 140, 88], [116, 108, 112], [92, 122, 104], [40, 120, 200],
];
const DEPOTS = [null, [150, 50, 30], [20, 20, 20], [200, 90, 50], [255, 255, 255], [90, 90, 90], [120, 255, 255], [220, 220, 235], [140, 80, 255], [230, 30, 120]];
const LIEUX = [[255, 255, 255], [220, 40, 40], [150, 0, 0], [255, 0, 0], [255, 200, 0], [255, 255, 0], [160, 60, 255]];
const TAILLES = [0, 1, 2, 4, 1, 1, 2];

mkdirSync(dossier, { recursive: true });
for (const g of graines.split(',')) {
  const t0 = performance.now();
  const w = module.generateWorld({ seed: Number(g), villages: +villages, camps: +camps, capitals: +capitals });
  const ms = Math.round(performance.now() - t0);
  const T = w.size;
  const nu = Buffer.alloc(T * T * 3);
  for (let i = 0; i < T * T; i++) {
    const c = COULEURS[w.terrain[i]];
    const v = w.terrain[i] === 0 ? 0 : (w.variant[i] - 128) / 22;
    for (let k = 0; k < 3; k++) nu[i * 3 + k] = Math.max(0, Math.min(255, c[k] + v));
  }
  const avec = Buffer.from(nu);
  const point = (x, y, c) => {
    if (x < 0 || y < 0 || x >= T || y >= T) return;
    for (let k = 0; k < 3; k++) avec[(y * T + x) * 3 + k] = c[k];
  };
  for (let i = 0; i < T * T; i++) if (w.deposit[i]) point(i % T, Math.floor(i / T), DEPOTS[w.deposit[i]]);
  for (const s of w.sites) {
    const r = TAILLES[s.kind];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) point(s.x + dx, s.y + dy, LIEUX[s.kind]);
    for (let y = -s.guardRadius; y <= s.guardRadius; y++)
      for (let x = -s.guardRadius; x <= s.guardRadius; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (s.guardRadius && d <= s.guardRadius && d > s.guardRadius - 1) point(s.x + x, s.y + y, [255, 40, 40]);
      }
  }
  for (let k = -7; k <= 7; k++) for (const e of [-1, 0, 1]) {
    point(w.startX + k, w.startY + e, [255, 0, 255]);
    point(w.startX + e, w.startY + k, [255, 0, 255]);
  }
  writeFileSync(`${dossier}/graine-${g}.png`, png(nu, T, T));
  writeFileSync(`${dossier}/graine-${g}-lieux.png`, png(avec, T, T));
  const nb = new Array(11).fill(0);
  for (const t of w.terrain) nb[t]++;
  const aires = new Map();
  for (const m of w.landmass) aires.set(m, (aires.get(m) ?? 0) + 1);
  const iles = [...aires].filter(([m]) => m > 1).map(([, n]) => n).sort((a, b) => b - a);
  console.log(`graine ${g} (${w.seed}) ${ms} ms, terre ${((1 - nb[0] / T / T) * 100).toFixed(1)} %, continent ${((aires.get(1) / T / T) * 100).toFixed(1)} %`);
  console.log('  terrains % :', nb.map((n) => ((n / T / T) * 100).toFixed(1)).join(' '), ' îles :', iles.length, iles.slice(0, 14).join(' '));
  const genres = new Array(7).fill(0);
  for (const s of w.sites) genres[s.kind]++;
  console.log('  lieux V/C/F/Cap/L/T/Cr :', genres.join(' '), ' départ', w.startX, w.startY);
}

/** PNG RVB 8 bits minimal. */
function png(rvb, l, h) {
  const brut = Buffer.alloc((l * 3 + 1) * h);
  for (let y = 0; y < h; y++) rvb.copy(brut, y * (l * 3 + 1) + 1, y * l * 3, (y + 1) * l * 3);
  const bloc = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', ihdr), bloc('IDAT', deflateSync(brut)), bloc('IEND', Buffer.alloc(0))]);
}
function crc(b) {
  let c = 0xffffffff;
  for (const o of b) {
    c ^= o;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
