/**
 * Données de cases destinées au GPU, tenues à jour côté processeur :
 *  - `fixe`     (RGBA) terrain, gisement, variante, tracé des rivières ; ne change jamais ;
 *  - `etat`     (RGBA) R : possession, découverte, route, raid, garde ;
 *                 G : raccords de route (4 bits), frontière (4 bits) ;
 *                 B : contour de garde (4 bits), niveau de route (2 bits), route reliée ;
 *                 A : case occupée ;
 *  - `brume`    (R)    découverte adoucie, lue avec interpolation ;
 *  - `calques`  (R)    un bit par calque de surbrillance ;
 *  - `lointain` (RGBA) carte en couleurs plates ombrées, avec mipmaps.
 * Toute mise à jour se fait par rectangle.
 */
import {
  MAP_SIZE, SiteKind, SiteState, TERRAIN_COUNT, Terrain, TILE_COUNT, TileFlag,
  type ArtApi, type GameState, type WorldData,
} from '../../contracts';

const N = MAP_SIZE;

/** Bits du canal R de `etat` (les 4 premiers sont ceux de TileFlag). */
export const BIT_GARDE = 16;
export const BIT_GARDE_CAPITALE = 32;

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Distance (chanfrein, plafonnée) de chaque case « source » au plus proche non-source. */
function distances(estSource: (i: number) => boolean, max: number): Uint8Array {
  const d = new Uint8Array(TILE_COUNT);
  for (let i = 0; i < TILE_COUNT; i++) d[i] = estSource(i) ? max : 0;
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      let v = d[i]!;
      if (!v) continue;
      if (x > 0) v = Math.min(v, d[i - 1]! + 1);
      if (y > 0) v = Math.min(v, d[i - N]! + 1);
      d[i] = v;
    }
  }
  for (let y = N - 1, i = TILE_COUNT - 1; y >= 0; y--) {
    for (let x = N - 1; x >= 0; x--, i--) {
      let v = d[i]!;
      if (!v) continue;
      if (x < N - 1) v = Math.min(v, d[i + 1]! + 1);
      if (y < N - 1) v = Math.min(v, d[i + N]! + 1);
      d[i] = v;
    }
  }
  return d;
}

/** Image de la carte entière : couleurs par terrain, relief ombré, profondeur de la mer. */
export function imageLointaine(world: WorldData, art: ArtApi): Uint8Array<ArrayBuffer> {
  const { terrain, variant } = world;
  const palette = new Float32Array(TERRAIN_COUNT * 3);
  for (let t = 0; t < TERRAIN_COUNT; t++) {
    const c = art.terrainColor(t as Terrain);
    palette[t * 3] = c >> 16;
    palette[t * 3 + 1] = (c >> 8) & 255;
    palette[t * 3 + 2] = c & 255;
  }
  const PROF = 22;
  const profondeur = distances((i) => terrain[i] === Terrain.Mer, PROF);
  const massif = distances((i) => terrain[i] === Terrain.Montagne, 8);
  const hauteur = new Float32Array(TILE_COUNT);
  for (let i = 0; i < TILE_COUNT; i++) {
    const t = terrain[i]!;
    const v = variant[i]! / 255;
    hauteur[i] =
      t === Terrain.Montagne ? 2.2 + massif[i]! * 0.55 + v * 1.6
      : t === Terrain.Colline ? 1.4 + v * 0.8
      : t === Terrain.Foret ? 0.75 + v * 0.7
      : 0.3;
  }
  const out = new Uint8Array(TILE_COUNT * 4);
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      const t = terrain[i]!;
      let r = palette[t * 3]!, g = palette[t * 3 + 1]!, b = palette[t * 3 + 2]!;
      const v = (variant[i]! - 128) / 128;
      if (t === Terrain.Mer) {
        // Du turquoise des hauts-fonds au bleu profond.
        const p = Math.min(1, (profondeur[i]! - 1) / (PROF - 1));
        const f = 1 - p;
        const clair = f * f * 0.34;
        const k = 1 - 0.3 * Math.sqrt(p);
        r = (r + (120 - r) * clair) * k;
        g = (g + (205 - g) * clair) * k;
        b = (b + (215 - b) * clair) * (k + 0.06);
      } else if (t !== Terrain.Lac && t !== Terrain.Riviere && t !== Terrain.Fleuve) {
        const a = x > 0 && y > 0 ? hauteur[i - N - 1]! : 0.3;
        const z = x < N - 1 && y < N - 1 ? hauteur[i + N + 1]! : 0.3;
        // Lumière venant du nord-ouest.
        const pente = Math.max(-1.6, Math.min(1.6, hauteur[i]! * 2 - a * 1.4 - z * 0.6));
        let k = 1 + pente * 0.13 + v * 0.035;
        if (t === Terrain.Montagne && massif[i]! >= 4) {
          // Sommets enneigés au cœur des massifs.
          const neige = Math.min(0.5, (massif[i]! - 3) * 0.13);
          r += (246 - r) * neige; g += (248 - g) * neige; b += (252 - b) * neige;
        }
        k = Math.max(0.6, Math.min(1.35, k));
        r *= k; g *= k; b *= k;
      }
      const o = i * 4;
      out[o] = Math.max(0, Math.min(255, r));
      out[o + 1] = Math.max(0, Math.min(255, g));
      out[o + 2] = Math.max(0, Math.min(255, b));
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Petit bruit périodique 128×128 à deux canaux : lisières ondulées, brume, reflets. */
export function imageBruit(): Uint8Array<ArrayBuffer> {
  const T = 128;
  const out = new Uint8Array(T * T * 2);
  let s = 0x9e3779b9;
  const alea = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let canal = 0; canal < 2; canal++) {
    const total = new Float32Array(T * T);
    for (const [mailles, poids] of [[16, 0.7], [32, 0.3]] as const) {
      const g = Float32Array.from({ length: mailles * mailles }, alea);
      const pas = T / mailles;
      for (let y = 0; y < T; y++) {
        for (let x = 0; x < T; x++) {
          const gx = Math.floor(x / pas), gy = Math.floor(y / pas);
          let fx = x / pas - gx, fy = y / pas - gy;
          fx = fx * fx * (3 - 2 * fx);
          fy = fy * fy * (3 - 2 * fy);
          const gx1 = (gx + 1) % mailles, gy1 = (gy + 1) % mailles;
          const h = g[gy * mailles + gx]! * (1 - fx) + g[gy * mailles + gx1]! * fx;
          const b = g[gy1 * mailles + gx]! * (1 - fx) + g[gy1 * mailles + gx1]! * fx;
          total[y * T + x] = total[y * T + x]! + (h * (1 - fy) + b * fy) * poids;
        }
      }
    }
    for (let i = 0; i < T * T; i++) out[i * 2 + canal] = Math.round(total[i]! * 255);
  }
  return out;
}

export class DonneesCases {
  readonly fixe = new Uint8Array(TILE_COUNT * 4);
  readonly etat = new Uint8Array(TILE_COUNT * 4);
  readonly brume = new Uint8Array(TILE_COUNT);
  readonly calques = new Uint8Array(TILE_COUNT);
  private state: GameState | null = null;
  /** Cases sous l'effet d'un raid. */
  readonly ravagees = new Set<number>();
  /** Augmente quand `ravagees` change. */
  versionRaid = 0;
  /** Une porte de rempart laisse passer la route : les routes s'y raccordent. */
  estPorte: (tile: number) => boolean = () => false;
  private readonly listesCalques: (Int32Array | null)[] = [null, null, null, null];

  constructor(private readonly world: WorldData) {
    const { terrain, deposit, variant } = world;
    for (let i = 0, o = 0; i < TILE_COUNT; i++, o += 4) {
      this.fixe[o] = terrain[i]!;
      this.fixe[o + 1] = deposit[i]!;
      this.fixe[o + 2] = variant[i]! & 15;
    }
    this.tracerRivieres();
    this.rafraichir({ x0: 0, y0: 0, x1: N - 1, y1: N - 1 });
  }

  /**
   * Une rivière se dessine comme un ruban posé sur la terre qui l'entoure.
   * Par case de rivière : raccords (A, 4 bits bas), terre dessous (A, 4 bits
   * hauts), et raccords qui s'évasent vers un lac, un fleuve ou la mer (B, bits
   * hauts), quarts pleins NE, SE, SO, NO (G, bits hauts).
   */
  private tracerRivieres(): void {
    const { terrain } = this.world;
    const large = (t: number) => t === Terrain.Mer || t === Terrain.Lac || t === Terrain.Fleuve;
    for (let y = 0, i = 0; y < N; y++) {
      for (let x = 0; x < N; x++, i++) {
        if (terrain[i] !== Terrain.Riviere) continue;
        let raccords = 0, evase = 0;
        const voir = (dedans: boolean, j: number, bit: number) => {
          if (!dedans) return;
          const t = terrain[j]!;
          if (t === Terrain.Riviere) raccords |= bit;
          else if (large(t)) { raccords |= bit; evase |= bit; }
        };
        // Carrés de 2 × 2 cases de rivière : un quart plein, sans petite île au milieu.
        const riv = (dx: number, dy: number) => x + dx >= 0 && y + dy >= 0 && x + dx < N && y + dy < N && terrain[i + dy * N + dx] === Terrain.Riviere;
        [[1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([dx, dy], k) => {
          if (riv(dx!, 0) && riv(0, dy!) && riv(dx!, dy!)) this.fixe[i * 4 + 1] = this.fixe[i * 4 + 1]! | (16 << k);
        });
        voir(y > 0, i - N, 1); voir(x < N - 1, i + 1, 2); voir(y < N - 1, i + N, 4); voir(x > 0, i - 1, 8);
        const compte = new Uint8Array(TERRAIN_COUNT);
        for (let r = 1; r <= 3; r++) {
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              if (x + dx < 0 || y + dy < 0 || x + dx >= N || y + dy >= N) continue;
              const t = terrain[i + dy * N + dx]!;
              if (t !== Terrain.Riviere && !large(t)) compte[t] = compte[t]! + 1;
            }
          }
          if (compte.some((c) => c > 0)) break;
        }
        let terre = Terrain.Prairie as number;
        for (let t = 0; t < TERRAIN_COUNT; t++) if (compte[t]! > compte[terre]!) terre = t;
        this.fixe[i * 4 + 2] = this.fixe[i * 4 + 2]! | (evase << 4);
        this.fixe[i * 4 + 3] = raccords | (terre << 4);
      }
    }
  }

  attacher(state: GameState): void {
    this.state = state;
    this.rafraichir({ x0: 0, y0: 0, x1: N - 1, y1: N - 1 });
  }

  /** La zone gardée de ce lieu est-elle encore hostile ? */
  gardeActive(site: number): boolean {
    return site >= 0 && !(this.state && this.state.siteState[site]! >= SiteState.Acquis);
  }

  /**
   * Recalcule les données d'un rectangle (élargi d'une case, car les contours
   * et l'adoucissement dépendent des voisins). Retourne le rectangle touché.
   */
  rafraichir(r: Rect): Rect {
    const x0 = Math.max(0, r.x0 - 1), y0 = Math.max(0, r.y0 - 1);
    const x1 = Math.min(N - 1, r.x1 + 1), y1 = Math.min(N - 1, r.y1 + 1);
    const { guardOf, siteAt, sites, startX, startY } = this.world;
    const etat = this.etat;
    const st = this.state;
    const depart = startY * N + startX;

    // Activité de garde par lieu, calculée une fois.
    const garde = new Uint8Array(sites.length);
    for (let s = 0; s < sites.length; s++) {
      if (this.gardeActive(s)) garde[s] = sites[s]!.kind === SiteKind.Capitale ? BIT_GARDE | BIT_GARDE_CAPITALE : BIT_GARDE;
    }
    const flags = st?.tileFlags;
    const estGardee = (i: number) => { const g = guardOf[i]!; return g >= 0 && garde[g] !== 0; };
    /** Une route se raccorde aux routes, aux villages possédés et au château. */
    const relie = (i: number) => {
      const f = flags![i]!;
      if (f & TileFlag.Road) return true;
      if (i === depart || (st!.buildingAt[i]! >= 0 && this.estPorte(i))) return true;
      const s = siteAt[i]!;
      return s >= 0 && (f & TileFlag.Owned) !== 0 && sites[s]?.kind === SiteKind.Village;
    };

    for (let y = y0; y <= y1; y++) {
      for (let x = x0, i = y * N + x0; x <= x1; x++, i++) {
        const o = i * 4;
        const f = flags ? flags[i]! & 15 : TileFlag.Revealed;
        const g = guardOf[i]!;
        const gb = g >= 0 ? garde[g]! : 0;
        const raid = f & TileFlag.Raided;
        if (raid ? !this.ravagees.has(i) : (etat[o]! & TileFlag.Raided) !== 0) {
          if (raid) this.ravagees.add(i);
          else this.ravagees.delete(i);
          this.versionRaid++;
        }
        etat[o] = f | gb;
        let route = 0, front = 0, frontGarde = 0, niveau = 0;
        if (flags) {
          if (f & TileFlag.Road) {
            niveau = Math.max(1, Math.min(3, st!.roadLevel?.[i] ?? 1));
            if (flags[i]! & TileFlag.RoadLinked) niveau |= 4;
            if (y > 0 && relie(i - N)) route |= 1;
            if (x < N - 1 && relie(i + 1)) route |= 2;
            if (y < N - 1 && relie(i + N)) route |= 4;
            if (x > 0 && relie(i - 1)) route |= 8;
          }
          if (f & TileFlag.Owned) {
            if (y === 0 || !(flags[i - N]! & 1)) front |= 1;
            if (x === N - 1 || !(flags[i + 1]! & 1)) front |= 2;
            if (y === N - 1 || !(flags[i + N]! & 1)) front |= 4;
            if (x === 0 || !(flags[i - 1]! & 1)) front |= 8;
          }
        }
        if (gb) {
          if (y === 0 || !estGardee(i - N)) frontGarde |= 1;
          if (x === N - 1 || !estGardee(i + 1)) frontGarde |= 2;
          if (y === N - 1 || !estGardee(i + N)) frontGarde |= 4;
          if (x === 0 || !estGardee(i - 1)) frontGarde |= 8;
        }
        etat[o + 1] = route | (front << 4);
        etat[o + 2] = frontGarde | (niveau << 4);
        // Case occupée (bâtiment, route, lieu) : le semis de motifs la laisse libre.
        etat[o + 3] = (st && st.buildingAt[i]! >= 0) || route || f & TileFlag.Road || siteAt[i]! >= 0 ? 255 : 0;
      }
    }

    if (!flags) {
      this.brume.fill(255);
    } else {
      // Moyenne 3×3 de la découverte : le bord du brouillard s'étale sur deux cases.
      const l = x1 - x0 + 1;
      const col = new Uint8Array(l + 2);
      for (let y = y0; y <= y1; y++) {
        const ya = y > 0 ? -N : 0, yb = y < N - 1 ? N : 0;
        for (let k = 0; k < l + 2; k++) {
          const x = Math.min(N - 1, Math.max(0, x0 - 1 + k));
          const i = y * N + x;
          col[k] = ((flags[i + ya]! >> 1) & 1) + ((flags[i]! >> 1) & 1) + ((flags[i + yb]! >> 1) & 1);
        }
        for (let k = 0, i = y * N + x0; k < l; k++, i++) {
          this.brume[i] = Math.round(((col[k]! + col[k + 1]! + col[k + 2]!) * 255) / 9);
        }
      }
    }
    return { x0, y0, x1, y1 };
  }

  /** Remplace un calque de surbrillance. Retourne les lignes touchées [premiere, derniere], ou null. */
  calque(n: number, cases: ArrayLike<number> | null): [number, number] | null {
    const bit = 1 << n;
    let y0 = N, y1 = -1;
    const noter = (i: number) => {
      const y = (i / N) | 0;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    };
    const avant = this.listesCalques[n];
    if (avant) {
      for (let k = 0; k < avant.length; k++) {
        const i = avant[k]!;
        this.calques[i] = this.calques[i]! & ~bit;
        noter(i);
      }
    }
    if (!cases || cases.length === 0) {
      this.listesCalques[n] = null;
    } else {
      const liste = new Int32Array(cases.length);
      let m = 0;
      for (let k = 0; k < cases.length; k++) {
        const i = cases[k]!;
        if (!(i >= 0 && i < TILE_COUNT)) continue;
        liste[m++] = i;
        this.calques[i] = this.calques[i]! | bit;
        noter(i);
      }
      this.listesCalques[n] = liste.subarray(0, m);
    }
    return y1 >= y0 ? [y0, y1] : null;
  }
}
