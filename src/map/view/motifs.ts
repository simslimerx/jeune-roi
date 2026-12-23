/** Semis de motifs de terrain : au plus deux niveaux de grossissement visibles à la fois, en fondu. */
import { GlProgram, Mesh, Shader, Geometry, UniformGroup, type TextureSource } from 'pixi.js';
import { MAP_SIZE, Terrain, TERRAIN_COUNT, type Camera } from '../../contracts';
import type { AtlasImages } from './atlas';
import { MOTIF_FRAGMENT, MOTIF_VERTEX } from './shaders';

/** Motifs par case (au-delà de 1, le reste va au second rang) et échelle, par terrain. Recette de src/art/planche.ts, allégée sur les grandes étendues. */
const SEMIS: Record<Terrain, [nombre: number, echelle: number]> = {
  [Terrain.Mer]: [0.10, 0.8],
  [Terrain.Cote]: [0.22, 0.75],
  [Terrain.Lac]: [0.16, 0.75],
  [Terrain.Riviere]: [0, 0.6],
  [Terrain.Plaine]: [0.34, 0.72],
  [Terrain.Prairie]: [0.34, 0.8],
  [Terrain.Foret]: [1.9, 0.8],
  [Terrain.Colline]: [0.45, 0.86],
  [Terrain.Montagne]: [0.85, 0.92],
  [Terrain.Marais]: [0.7, 0.85],
  [Terrain.Fleuve]: [0.14, 0.75],
};
const PAS = [1, 3, 9, 27];

const lisse = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class SemisMotifs {
  readonly meshes: Mesh[] = [];
  private readonly couches: { pas: number; uniforms: UniformGroup; geometrie: Geometry; mesh: Mesh }[] = [];
  /** Nombre d'instances soumises à la dernière image (mesures). */
  soumis = 0;

  constructor(communs: UniformGroup, atlas: AtlasImages, sFixe: TextureSource, sEtat: TextureSource) {
    const table = new Float32Array(TERRAIN_COUNT * 4);
    let aucun = true;
    for (let t = 0; t < TERRAIN_COUNT; t++) {
      const premier = atlas.image(`m.${t}.0`);
      let nombre = 0;
      while (premier && atlas.image(`m.${t}.${nombre}`)?.cellule === premier.cellule + nombre) nombre++;
      if (nombre) aucun = false;
      table.set([premier?.cellule ?? -1, nombre, ...SEMIS[t as Terrain]], t * 4);
    }
    const gisement = atlas.image('d.1')?.cellule ?? -1;
    const programme = GlProgram.from({ vertex: MOTIF_VERTEX, fragment: MOTIF_FRAGMENT, name: 'carte-motifs' });
    // Les plus grands pas d'abord : les motifs fins se posent par-dessus. Sans motifs, seuls les gisements restent.
    for (const pas of aucun ? [1] : [...PAS].reverse()) {
      const uniforms = new UniformGroup({
        uFenetre: { value: new Float32Array(4), type: 'vec4<f32>' },
        uFondu: { value: 0, type: 'f32' },
        uGisement: { value: gisement, type: 'f32' },
        uMotifs: { value: table, type: 'vec4<f32>', size: TERRAIN_COUNT },
      });
      const geometrie = new Geometry({
        attributes: { aPosition: { buffer: new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), format: 'float32x2' } },
        indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]),
      });
      const mesh = new Mesh({
        geometry: geometrie as never,
        shader: new Shader({ glProgram: programme, resources: { carte: communs, semis: uniforms, uAtlas: atlas.source, uCadres: atlas.cadres, uFixe: sFixe, uEtat: sEtat } }) as never,
      });
      this.couches.push({ pas, uniforms, geometrie, mesh });
      this.meshes.push(mesh);
    }
  }

  avancer(vue: Camera, largeur: number, hauteur: number): void {
    this.soumis = 0;
    for (const c of this.couches) {
      // Un motif apparaît quand son bloc atteint ~15 px CSS et cède la place au pas inférieur.
      const fondu = lisse(14, 17, c.pas * vue.zoom) * (c.pas === 1 ? 1 : 1 - lisse(14, 17, (c.pas / 3) * vue.zoom));
      c.mesh.visible = fondu > 0;
      if (!c.mesh.visible) continue;
      const l = largeur / vue.zoom / 2, h = hauteur / vue.zoom / 2;
      const dernier = Math.floor((MAP_SIZE - 1) / c.pas);
      // Débord : un motif dépasse de sa case, surtout vers le haut.
      const x0 = Math.max(0, Math.floor((vue.x - l) / c.pas) - 2), x1 = Math.min(dernier, Math.floor((vue.x + l) / c.pas) + 2);
      const y0 = Math.max(0, Math.floor((vue.y - h) / c.pas) - 1), y1 = Math.min(dernier, Math.floor((vue.y + h) / c.pas) + 3);
      // Deux rangs par ligne : l'arrière, puis l'avant.
      const n = Math.max(0, x1 - x0 + 1) * Math.max(0, y1 - y0 + 1) * 2;
      if (!n) { c.mesh.visible = false; continue; }
      (c.uniforms.uniforms.uFenetre as Float32Array).set([x0, y0, x1 - x0 + 1, c.pas]);
      c.uniforms.uniforms.uFondu = fondu;
      c.geometrie.instanceCount = n;
      this.soumis += n;
    }
  }

  detruire(): void {
    for (const c of this.couches) { c.mesh.destroy(); c.geometrie.destroy(true); }
  }
}
