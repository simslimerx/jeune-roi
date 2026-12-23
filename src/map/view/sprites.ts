/**
 * Couche de sprites instanciés. Les positions sont en cases : c'est le GPU qui
 * applique la caméra. Déplacer ou zoomer ne coûte donc RIEN côté JavaScript,
 * même avec 5 000 bâtiments ; on ne réécrit le tampon que si le contenu change.
 */
import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader, type UniformGroup } from 'pixi.js';
import type { AtlasImages } from './atlas';
import { SPRITE_FRAGMENT, SPRITE_VERTEX } from './shaders';

const FLOTTANTS = 11; // 2 position + 4 forme + 4 image + 1 couleur (4 octets)
const PAS = FLOTTANTS * 4;

let programme: GlProgram | null = null;

export class CoucheSprites {
  readonly mesh: Mesh;
  private f32: Float32Array<ArrayBuffer>;
  private u8: Uint8Array<ArrayBuffer>;
  private readonly tampon: Buffer;
  private readonly geometrie: Geometry;
  private capacite: number;
  private readonly shader: Shader;
  nombre = 0;

  constructor(uniforms: UniformGroup, atlas: AtlasImages, capacite = 256) {
    this.capacite = capacite;
    this.f32 = new Float32Array(capacite * FLOTTANTS);
    this.u8 = new Uint8Array(this.f32.buffer);
    this.tampon = new Buffer({ data: this.f32, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const attribut = (format: 'float32x2' | 'float32x4' | 'unorm8x4', offset: number) => ({
      buffer: this.tampon, format, offset, stride: PAS, instance: true,
    });
    this.geometrie = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), format: 'float32x2' },
        iPosition: attribut('float32x2', 0),
        iForme: attribut('float32x4', 8),
        iImage: attribut('float32x4', 24),
        iCouleur: attribut('unorm8x4', 40),
      },
      indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]),
    });
    programme ??= GlProgram.from({ vertex: SPRITE_VERTEX, fragment: SPRITE_FRAGMENT, name: 'carte-sprites' });
    const shader = (this.shader = new Shader({
      glProgram: programme, resources: { carte: uniforms, uAtlas: atlas.source, uCadres: atlas.cadres },
    }));
    this.mesh = new Mesh({ geometry: this.geometrie as never, shader: shader as never });
    this.mesh.visible = false;
  }

  /** À appeler quand l'atlas vient d'être chargé : ses textures ont changé. */
  rebrancher(atlas: AtlasImages): void {
    this.shader.resources.uAtlas = atlas.source;
    this.shader.resources.uCadres = atlas.cadres;
  }

  /** Garantit la place pour n instances (en gardant le contenu). */
  reserver(n: number): void {
    if (n <= this.capacite) return;
    while (this.capacite < n) this.capacite *= 2;
    const f = new Float32Array(this.capacite * FLOTTANTS);
    f.set(this.f32);
    this.f32 = f;
    this.u8 = new Uint8Array(f.buffer);
    this.tampon.data = f;
  }

  ecrire(
    i: number, x: number, y: number,
    taille: number, minLoin: number, minPres: number, rotation: number,
    cellule: number, images: number, genre: number, phase: number,
    couleur: number, alpha = 1,
  ): void {
    const o = i * FLOTTANTS;
    const f = this.f32;
    f[o] = x; f[o + 1] = y;
    f[o + 2] = taille; f[o + 3] = minLoin; f[o + 4] = minPres; f[o + 5] = rotation;
    f[o + 6] = cellule; f[o + 7] = images; f[o + 8] = genre; f[o + 9] = phase;
    const b = i * PAS + 40;
    this.u8[b] = (couleur >> 16) & 255;
    this.u8[b + 1] = (couleur >> 8) & 255;
    this.u8[b + 2] = couleur & 255;
    this.u8[b + 3] = Math.round(alpha * 255);
  }

  /** Envoie les instances [debut, fin[ au GPU (toutes par défaut) et fixe le nombre à dessiner. */
  valider(nombre: number, debut = 0, fin = nombre): void {
    this.nombre = nombre;
    this.mesh.visible = nombre > 0;
    this.geometrie.instanceCount = nombre;
    if (fin > debut) this.tampon.update((fin - debut) * PAS, debut * PAS);
  }

  detruire(): void {
    this.mesh.destroy();
    this.geometrie.destroy(true);
  }
}
