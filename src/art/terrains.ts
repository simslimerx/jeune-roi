// Tuiles complètes 't.<terrain>.<v>' : le sol et un motif réduit, gardé loin des bords.
// Pour le catalogue et l'interface ; la carte utilise plutôt 'g.*' et 'm.*'.
import { Terrain } from '../contracts';
import { MOTIFS } from './motifs';
import { carre, groupe, n, type Famille, type Pt } from './outils';
import { SOLS_PEINTS } from './sols';

/** Terrains dont un seul grand motif remplit la tuile : hauteur de son pied. */
const GRANDS: Partial<Record<number, number>> = { [Terrain.Foret]: 61, [Terrain.Montagne]: 62, [Terrain.Colline]: 47, [Terrain.Marais]: 50 };

export const TERRAINS: Famille = {};
for (const cle of Object.keys(SOLS_PEINTS)) {
  const [t, v] = cle.split('.').slice(1).map(Number) as [number, number];
  TERRAINS[`t.${t}.${v}`] = carre(() => {
    const pied = GRANDS[t];
    const places: Pt[] = pied ? [[32, pied]] : v % 2 ? [[24, 30], [42, 57]] : [[41, 29], [23, 56]];
    return SOLS_PEINTS[cle]!.dessin() + places.map(([x, y], i) => {
      const m = MOTIFS[`m.${t}.${(v + i * 3) % 6}`]!;
      const k = Math.min(1, (pied ? 60 : 38) / m.w, (y - 2) / m.h);
      return groupe(m.dessin(), `translate(${n(x - (m.w * k) / 2)} ${n(y - m.h * k)}) scale(${k.toFixed(3)})`);
    }).join('');
  });
}
