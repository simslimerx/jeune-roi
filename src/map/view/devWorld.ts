/**
 * Monde factice pour travailler sur le rendu sans le vrai générateur (`?dev`).
 * Il remplit les mêmes tableaux que WorldData, sans aucune garantie de jouabilité.
 */
import { Deposit, MAP_SIZE, SiteKind, Terrain, TILE_COUNT, type Site, type WorldConfig, type WorldData } from '../../contracts';

const N = MAP_SIZE;

function hache(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function bruit(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hache(xi, yi, s), b = hache(xi + 1, yi, s), c = hache(xi, yi + 1, s), d = hache(xi + 1, yi + 1, s);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function fbm(x: number, y: number, s: number): number {
  let t = 0, a = 0.5, f = 1;
  for (let o = 0; o < 5; o++) { t += bruit(x * f, y * f, s + o) * a; a *= 0.5; f *= 2; }
  return t / 0.97;
}

export function mondeFactice(config: WorldConfig): WorldData {
  const s = config.seed | 0;
  const terrain = new Uint8Array(TILE_COUNT);
  const deposit = new Uint8Array(TILE_COUNT);
  const variant = new Uint8Array(TILE_COUNT);
  const siteAt = new Int16Array(TILE_COUNT).fill(-1);
  const guardOf = new Int16Array(TILE_COUNT).fill(-1);
  const landmass = new Uint16Array(TILE_COUNT);
  const waterBody = new Uint16Array(TILE_COUNT);
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      const dx = (x - 350) / 350, dy = (y - 350) / 350;
      const h = fbm(x / 95, y / 95, s) - 0.62 * (dx * dx + dy * dy) ** 1.3 - 0.16;
      const m = 1 - Math.abs(2 * fbm(x / 130, y / 130, s + 50) - 1) * 3.2;
      const hum = fbm(x / 60, y / 60, s + 90);
      variant[i] = Math.floor(hache(x, y, s + 7) * 256);
      let t: Terrain;
      if (h < 0.06) t = Terrain.Mer;
      else if (h < 0.075) t = Terrain.Cote;
      else if (m > 0.8 && h > 0.16) t = Terrain.Montagne;
      else if (m > 0.62 && h > 0.13) t = Terrain.Colline;
      else if (Math.abs(fbm(x / 80, y / 80, s + 30) - 0.5) < 0.0065) t = h < 0.18 ? Terrain.Fleuve : Terrain.Riviere;
      else if (hum > 0.66 && h < 0.2) t = Terrain.Marais;
      else if (hum > 0.72) t = Terrain.Lac;
      else if (hum > 0.53) t = Terrain.Foret;
      else t = hum > 0.42 ? Terrain.Prairie : Terrain.Plaine;
      terrain[i] = t;
      landmass[i] = t === Terrain.Mer ? 0 : 1;
      if (t !== Terrain.Mer && fbm(x / 9, y / 9, s + 200) > 0.72) {
        deposit[i] = t === Terrain.Montagne
          ? [Deposit.Fer, Deposit.Charbon, Deposit.Argent, Deposit.Diamants][Math.floor(bruit(x / 40, y / 40, s + 3) * 4)]!
          : t === Terrain.Colline ? Deposit.Pierre : t === Terrain.Plaine ? Deposit.Argile : Deposit.Aucun;
      }
    }
  }
  const sites: Site[] = [];
  let k = 0;
  const poser = (kind: SiteKind, nombre: number, garde: number, ecart: number) => {
    for (let n = 0, essais = 0; n < nombre && essais < 60000; essais++) {
      const x = Math.floor(hache(++k, 1, s) * N), y = Math.floor(hache(k, 2, s) * N);
      const i = y * N + x;
      if (terrain[i] === Terrain.Mer || siteAt[i] !== -1) continue;
      const d = Math.hypot(x - 350, y - 350);
      if (garde && d < 45) continue;
      if (sites.some((o) => o.kind === kind && Math.hypot(o.x - x, o.y - y) < ecart)) continue;
      const id = sites.length;
      sites.push({
        id, kind, x, y, guardRadius: garde, tier: 1 + Math.min(9, Math.floor(d / 40)), island: false,
        realm: kind === SiteKind.Capitale ? n : -1, legendId: kind === SiteKind.Legende || kind === SiteKind.Cratere ? n : -1,
      });
      siteAt[i] = id;
      n++;
      for (let yy = Math.max(0, y - garde); garde && yy <= Math.min(N - 1, y + garde); yy++) {
        for (let xx = Math.max(0, x - garde); xx <= Math.min(N - 1, x + garde); xx++) {
          const j = yy * N + xx;
          if (Math.hypot(xx - x, yy - y) <= garde && terrain[j] !== Terrain.Mer && guardOf[j] === -1) guardOf[j] = id;
        }
      }
    }
  };
  poser(SiteKind.Capitale, config.capitals, 16, 90);
  poser(SiteKind.Fort, config.capitals * 4, 8, 40);
  poser(SiteKind.Camp, config.camps, 5, 20);
  poser(SiteKind.Village, config.villages, 0, 8);
  poser(SiteKind.Legende, 20, 0, 40);
  poser(SiteKind.Tresor, 15, 0, 40);
  poser(SiteKind.Cratere, 6, 0, 100);
  for (const c of sites) if (c.kind === SiteKind.Cratere) deposit[c.y * N + c.x] = Deposit.Celeste;
  return { genVersion: 0, config, seed: config.seed, size: N, terrain, deposit, variant, siteAt, guardOf, landmass, waterBody, sites, startX: 350, startY: 350 };
}
