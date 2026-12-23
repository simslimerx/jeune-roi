/** Shaders de la carte (GLSL ES 3.00, WebGL2). */
import { MAP_SIZE, Terrain, TERRAIN_COUNT } from '../../contracts';
import { CELLULE, CELLULE_PONT, LOD_MAX, MARGE, TUILE } from './atlas';

const f = (n: number) => (Number.isInteger(n) ? n + '.0' : String(n));

const COMMUN = /* glsl */ `
#define N ${f(MAP_SIZE)}
#define TUILE ${f(TUILE)}
#define MARGE ${f(MARGE)}
#define CELLULE ${f(CELLULE)}
#define LOD_MAX ${f(LOD_MAX)}
/** Lit une image de l'atlas ; uv dans [0,1] à l'intérieur de la cellule. */
vec4 lireAtlas(sampler2D atlas, float cellule, vec2 uv, float lod) {
  vec2 dim = vec2(textureSize(atlas, 0));
  float colonnes = floor(dim.x / CELLULE + 0.5);
  float ligne = floor((cellule + 0.5) / colonnes);
  vec2 o = vec2(cellule - ligne * colonnes, ligne) * CELLULE + MARGE;
  return textureLod(atlas, (o + uv * TUILE) / dim, lod);
}
`;

export const TERRAIN_VERTEX = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vMonde;
uniform vec4 uCam;   // x, y (cases), pixels réels par case, pixels CSS par case
uniform vec2 uVue;   // taille de la vue en pixels réels
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
  vMonde = uCam.xy + vec2(aPosition.x, -aPosition.y) * 0.5 * uVue / uCam.z;
}
`;

const CASES = /* glsl */ `
const ivec2 BORNE = ivec2(${MAP_SIZE - 1});
vec3 octets(sampler2D t, ivec2 c) {
  return floor(texelFetch(t, clamp(c, ivec2(0), BORNE), 0).rgb * 255.0 + 0.5);
}
bool estEau(float t) {
  return t < 0.5 || t == ${f(Terrain.Lac)} || t == ${f(Terrain.Riviere)} || t == ${f(Terrain.Fleuve)};
}
`;

/** Découverte adoucie, partagée par le terrain et le voile. */
const BRUME = /* glsl */ `
float decouvert(vec2 p) {
  if (uMode.x < 0.5) return 1.0;
  if (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, vec2(N)))) return 0.0;
  vec2 b = texture(uBruit, p * 0.047).rg - 0.5;
  return smoothstep(0.2, 0.66, texture(uBrume, (p + b * 1.4) / N).r);
}
`;

/**
 * Terrain illustré : chaque pixel mélange le sol des 4 cases voisines avec des
 * poids adoucis et des positions ondulées. Aucune arête de case n'est visible.
 */
export const TERRAIN_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vMonde;
out vec4 couleur;
uniform vec4 uCam;
uniform vec4 uMode;      // brouillard, part de détail, animations, partie en cours
uniform float uTemps;
uniform float uDpr;
uniform sampler2D uLointain;
uniform sampler2D uFixe;
uniform sampler2D uEtat;
uniform sampler2D uBrume;
uniform sampler2D uAtlas;
uniform sampler2D uBruit;
${COMMUN}${CASES}${BRUME}
/** Distance de g (centre de la case = 0) à l'axe de la route selon ses raccords. */
float axeRoute(vec2 g, int m) {
  // Virage simple : un quart de cercle plutôt qu'un angle.
  if (m == 3) return abs(length(g - vec2(0.5, -0.5)) - 0.5);
  if (m == 6) return abs(length(g - vec2(0.5, 0.5)) - 0.5);
  if (m == 12) return abs(length(g - vec2(-0.5, 0.5)) - 0.5);
  if (m == 9) return abs(length(g - vec2(-0.5, -0.5)) - 0.5);
  float d = length(g);
  if ((m & 1) != 0) d = min(d, length(vec2(g.x, max(g.y, 0.0))));
  if ((m & 2) != 0) d = min(d, length(vec2(min(g.x, 0.0), g.y)));
  if ((m & 4) != 0) d = min(d, length(vec2(g.x, min(g.y, 0.0))));
  if ((m & 8) != 0) d = min(d, length(vec2(max(g.x, 0.0), g.y)));
  return d;
}

void main() {
  vec2 p = vMonde;
  float px = uCam.z;
  float detail = uMode.y;
  if (decouvert(p) < 0.004) { couleur = vec4(0.0, 0.0, 0.0, 1.0); return; }

  // Lisières ondulées : la carte est lue à une position un peu déplacée.
  vec2 bruit = texture(uBruit, p * 0.047).rg - 0.5;
  vec2 q = p + bruit * 1.0 * smoothstep(2.0, 6.0, px);
  vec2 fq = q - 0.5;
  vec2 base = floor(fq);
  vec2 ff = fq - base;

  // Vue d'ensemble : couleurs plates ombrées, interpolées.
  vec2 fin = clamp((ff - 0.5) * clamp(px * 0.3, 1.0, 2.5) + 0.5, 0.0, 1.0);
  vec3 loin = textureLod(uLointain, (base + fin + 0.5) / N, max(0.0, -log2(px))).rgb;
  vec2 hors = max(max(-p, p - N), 0.0);
  float dehors = max(hors.x, hors.y);
  vec3 col = loin;

  if (detail > 0.0 && dehors <= 0.0) {
    ivec2 b0 = ivec2(base);
    vec4 T = vec4(
      octets(uFixe, b0).r, octets(uFixe, b0 + ivec2(1, 0)).r,
      octets(uFixe, b0 + ivec2(0, 1)).r, octets(uFixe, b0 + ivec2(1, 1)).r);
    // Rivage : ligne de niveau de la part d'eau interpolée, donc une courbe lisse.
    vec4 plat = vec4((1.0 - ff.x) * (1.0 - ff.y), ff.x * (1.0 - ff.y), (1.0 - ff.x) * ff.y, ff.x * ff.y);
    vec4 mouille = vec4(estEau(T.x), estEau(T.y), estEau(T.z), estEau(T.w));
    float part = dot(plat, mouille);
    float net = clamp(0.8 / px, 0.015, 0.3);
    float eau = smoothstep(0.5 - net, 0.5 + net, part);
    // Terres : chaque terrain « pousse » selon sa part interpolée et un bruit qui
    // lui est propre ; la puissance resserre le fondu, comme deux touches de pinceau.
    vec2 poil = texture(uBruit, p * 0.31).rg - 0.5;
    vec4 poids = plat + 0.0001;
    if (any(notEqual(T, T.xxxx))) for (int i = 0; i < 4; i++) { // en plein terrain, rien à mêler
      float s = dot(plat, vec4(equal(T, vec4(T[i]))));
      float n = dot(poil, vec2(cos(T[i] * 2.4), sin(T[i] * 2.4)));
      float k = max(0.02, s + 0.45 * n);
      k *= k; k *= k;
      poids[i] = (plat[i] + 0.0001) / (s + 0.0002) * k;
    }

    // Un sol couvre 2 × 2 cases ; sa variante change d'un carré à l'autre (raccord parfait).
    vec2 bloc = floor(p * 0.5);
    float variante = mod(octets(uFixe, ivec2(bloc) * 2).b, 4.0);
    vec2 uv = p * 0.5 - bloc;
    float lod = clamp(log2(TUILE * 0.5 / px), 0.0, LOD_MAX);
    vec3 terre = vec3(0.0), onde = vec3(0.0);
    float pt = 0.0, po = 0.0, mer = 0.0;
    vec3 vus[4];
    for (int i = 0; i < 4; i++) {
      float t = T[i];
      bool e = mouille[i] > 0.5;
      if ((e && eau <= 0.0) || (!e && eau >= 1.0)) { vus[i] = vec3(0.0); continue; }
      if (i > 0 && t == T[0]) vus[i] = vus[0];
      else if (i > 1 && t == T[1]) vus[i] = vus[1];
      else if (i > 2 && t == T[2]) vus[i] = vus[2];
      else vus[i] = lireAtlas(uAtlas, t * 4.0 + variante, uv, lod).rgb;
      if (e) {
        float w = plat[i] + 0.001;
        onde += vus[i] * w; po += w;
        if (t < 0.5) mer += w;
      } else { terre += vus[i] * poids[i]; pt += poids[i]; }
    }
    float grand = texture(uBruit, p * 0.0041).r + 0.5 * texture(uBruit, p * 0.0163).g;
    if (pt > 0.0) {
      terre /= pt;
      // Lavis : nuances à grande et à petite échelle.
      terre *= 0.85 + 0.17 * grand + 0.10 * poil.x;
      // Le relief ombré de la vue d'ensemble reste perceptible.
      terre = mix(terre, loin, mix(0.62, 0.0, smoothstep(5.0, 34.0, uCam.w)) * (1.0 - smoothstep(0.0, 0.1, part)));
      // Berge humide.
      terre *= 1.0 - 0.24 * smoothstep(0.26, 0.5, part + poil.y * 0.12);
    }
    if (po > 0.0) {
      onde /= po;
      mer /= po;
      onde = mix(onde, loin, 0.6 * mer);
      float t = uTemps * uMode.z;
      float r1 = texture(uBruit, p * vec2(0.055, 0.11) + vec2(t * 0.006, t * 0.004)).r;
      float r2 = texture(uBruit, p * vec2(0.08, 0.15) - vec2(t * 0.007, -t * 0.003)).g;
      onde += vec3(0.75, 0.9, 1.0) * smoothstep(0.045, 0.0, abs(r1 - r2)) * 0.12;
      // Écume : liseré clair au bord, puis une vague qui va et vient en mer.
      float e = part - 0.5 + poil.x * 0.12;
      float ecume = 0.62 * (1.0 - smoothstep(0.05, 0.05 + max(0.08, 1.2 / px), e));
      float vague = 0.25 + 0.07 * sin(t * 0.9 + (p.x + p.y) * 0.35);
      ecume = max(ecume, mer * 0.30 * smoothstep(0.05, 0.0, abs(e - vague)));
      onde = mix(onde, vec3(0.90, 0.97, 0.97), ecume);
    }
    col = mix(loin, mix(terre, onde, eau), detail);
  }

  // Route : ruban de terre sinueux ; pont sur l'eau.
  ivec2 c = ivec2(floor(p));
  vec3 etat = octets(uEtat, c);
  if (dehors <= 0.0 && (int(etat.r) & 4) != 0) {
    int info = int(etat.b) >> 4;
    int niveau = max(1, info & 3);
    int m = int(etat.g) & 15;
    vec2 fr = p - vec2(c);
    float t = octets(uFixe, c).r;
    vec3 sol = niveau == 1 ? vec3(0.70, 0.53, 0.33) : niveau == 2 ? vec3(0.69, 0.66, 0.60) : vec3(0.92, 0.83, 0.60);
    vec3 de = col;
    if (detail > 0.0 && estEau(t)) {
      float k = ((m & 10) != 0 ? 0.0 : 1.0) + (t == ${f(Terrain.Riviere)} ? 0.0 : 2.0);
      vec4 r = lireAtlas(uAtlas, ${f(CELLULE_PONT)} + float(niveau - 1) * 4.0 + k, fr, clamp(log2(TUILE / px), 0.0, LOD_MAX));
      de = de * (1.0 - r.a) + r.rgb;
    } else {
      vec2 grain = texture(uBruit, p * 0.42).rg - 0.5;
      float d = axeRoute(fr - 0.5 + bruit.yx * 0.55, m) + grain.x * 0.07;
      float l = 0.13 + 0.025 * float(niveau);
      float aa = max(0.02, 0.8 / px);
      float bord = 1.0 - smoothstep(l + 0.05 - aa, l + 0.05 + aa, d);
      float ruban = 1.0 - smoothstep(l - aa, l + aa, d);
      vec3 r = sol * (0.92 + 0.35 * grain.y);
      if (niveau == 1) r *= 1.0 - 0.16 * (1.0 - smoothstep(0.015, 0.05, abs(d - 0.075)));        // ornières
      else r *= 0.9 + 0.2 * smoothstep(0.42, 0.58, texture(uBruit, p * 1.7).r);                  // pavés
      if (niveau == 3) r = mix(r, vec3(0.66, 0.47, 0.20), 0.7 * smoothstep(l - 0.06, l - 0.03, d)); // bordure
      if ((info & 4) == 0) r = mix(r, vec3(dot(r, vec3(0.33))), 0.6) * 0.85;                       // pas encore reliée
      de = mix(de, de * 0.62, 0.7 * bord);
      de = mix(de, r, ruban);
    }
    col = mix(mix(col, sol, 0.8 * (1.0 - detail) * smoothstep(1.2, 4.0, px)), de, detail);
  }
  couleur = vec4(col, 1.0);
}
`;

/**
 * Voile posé par-dessus le terrain et les motifs : teinte du royaume, zones
 * gardées, frontière, quadrillage d'achat, brouillard, calques. Lui est
 * exactement aligné sur les cases, sans aucune ondulation.
 */
export const VOILE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vMonde;
out vec4 couleur;
uniform vec4 uCam;
uniform vec4 uMode;
uniform float uTemps;
uniform float uDpr;
uniform float uGrille;   // quadrillage : 0..1
uniform vec4 uCalque0;   // couleur, opacité
uniform vec4 uCalque1;
uniform vec4 uCalque2;
uniform vec4 uCalque3;
uniform sampler2D uEtat;
uniform sampler2D uBrume;
uniform sampler2D uCalques;
uniform sampler2D uBruit;
#define N ${f(MAP_SIZE)}
${CASES}${BRUME}
vec4 sortie = vec4(0.0); // alpha prémultiplié
void poser(vec3 c, float a) { sortie = vec4(c * a, a) + sortie * (1.0 - a); }
/** Distance (en cases) au plus proche côté marqué : N=1, E=2, S=4, O=8. */
float distanceBord(int m, vec2 fr) {
  float d = 9.0;
  if ((m & 1) != 0) d = min(d, fr.y);
  if ((m & 2) != 0) d = min(d, 1.0 - fr.x);
  if ((m & 4) != 0) d = min(d, 1.0 - fr.y);
  if ((m & 8) != 0) d = min(d, fr.x);
  return d;
}
void main() {
  vec2 p = vMonde;
  float px = uCam.z;
  float detail = uMode.y;
  ivec2 c = ivec2(floor(p));
  vec2 fr = p - vec2(c);
  bool dedans = all(greaterThanEqual(c, ivec2(0))) && all(lessThanEqual(c, BORNE));
  float vu = decouvert(p);

  if (vu > 0.004 && dedans) {
    vec3 etat = octets(uEtat, c);
    int drap = int(etat.r);
    int haut = int(etat.g);
    bool aNous = (drap & 1) != 0;
    if (uMode.w > 0.5) {
      if (aNous) {
        poser(vec3(1.0, 0.86, 0.45), mix(0.28, 0.10, detail));
        if ((drap & 8) != 0) {
          // Case touchée par un raid : braises qui rougeoient.
          float h = step(0.5, fract((p.x + p.y) * 1.5));
          poser(vec3(0.85, 0.22, 0.08), (0.3 + 0.12 * sin(uTemps * 3.0)) * (0.6 + 0.4 * h));
        }
      } else {
        poser(vec3(0.30, 0.30, 0.34), 0.24); // terres libres un peu éteintes : le royaume ressort
      }
    }
    if ((drap & 16) != 0) {
      // Zone gardée : hachures rouges discrètes et contour.
      float pas = max(1.0, 9.0 * uDpr / px);
      float h = smoothstep(0.35, 0.65, abs(fract((p.x - p.y) / pas) - 0.5) * 2.0);
      if (px < 2.5) h = 0.6;
      vec3 rouge = (drap & 32) != 0 ? vec3(0.62, 0.07, 0.16) : vec3(0.72, 0.16, 0.08);
      poser(rouge, 0.09 + 0.12 * h);
      float db = distanceBord(int(etat.b) & 15, fr) * px;
      poser(rouge, mix(0.4, 0.8, smoothstep(1.0, 4.0, uCam.w)) * (1.0 - smoothstep(0.8 * uDpr, 1.8 * uDpr, db)));
    }
    if (uGrille > 0.0) {
      vec2 b = min(fr, 1.0 - fr) * px;
      poser(vec3(0.12, 0.08, 0.04), 0.20 * uGrille * smoothstep(5.0, 12.0, px) * (1.0 - smoothstep(0.3 * uDpr, 0.3 * uDpr + 1.0, min(b.x, b.y))));
    }
    if (aNous && haut >= 16) {
      // Frontière du royaume : liseré d'or cerné de brun.
      float db = distanceBord(haut >> 4, fr) * px;
      float w = max(1.6 * uDpr, 0.05 * px);
      poser(vec3(0.24, 0.13, 0.04), 0.6 * (1.0 - smoothstep(w, w + 1.6 * uDpr, db)));
      poser(vec3(1.0, 0.80, 0.25), 1.0 - smoothstep(w - 0.6, w + 0.4, db));
    }
  }

  // Fin de la feuille : au-delà du bord (mer ou terre), la carte s'efface dans l'inconnu.
  vec2 hors = max(max(-p, p - N), 0.0);
  float d = max(hors.x, hors.y);
  if (d > 0.0) vu = min(vu, 1.0 - smoothstep(0.0, 2.2, d + (texture(uBruit, p * 0.09).r - 0.5) * 1.6));
  if (vu < 0.996) {
    // Nappes de tailles et d'orientations différentes : la répétition du bruit ne se voit pas.
    float nuage = texture(uBruit, p * 0.0029).r * 0.6 + texture(uBruit, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 0.0083).g * 0.4;
    poser(mix(vec3(0.075, 0.068, 0.095), vec3(0.165, 0.15, 0.19), smoothstep(0.25, 0.75, nuage)), 1.0 - vu);
  }

  if (dedans && uCalque0.a + uCalque1.a + uCalque2.a + uCalque3.a > 0.0) {
    int bits = int(texelFetch(uCalques, c, 0).r * 255.0 + 0.5);
    if ((bits & 1) != 0) poser(uCalque0.rgb, uCalque0.a);
    if ((bits & 2) != 0) poser(uCalque1.rgb, uCalque1.a);
    if ((bits & 4) != 0) poser(uCalque2.rgb, uCalque2.a);
    if ((bits & 8) != 0) poser(uCalque3.rgb, uCalque3.a);
  }
  couleur = sortie;
}
`;

/**
 * Semis de motifs (arbres, pics, roseaux, gisements), SANS tampon ni calcul
 * côté JavaScript : l'instance n° i est la case n° i de la fenêtre visible, et
 * le shader lit lui-même terrain et variante. L'ordre des instances, ligne par
 * ligne, donne le tri par ordonnée. Aux zooms éloignés, un motif plus grand
 * remplace un bloc de `pas` × `pas` cases.
 */
export const MOTIF_VERTEX = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 aPosition;
uniform vec4 uCam;
uniform vec2 uVue;
uniform float uDpr;
uniform vec4 uFenetre;   // premier bloc x, y, colonnes, pas
uniform float uFondu;
uniform vec4 uMotifs[${TERRAIN_COUNT}]; // première cellule, nombre, densité, taille
uniform sampler2D uFixe;
uniform sampler2D uEtat;
out vec2 vUv;
flat out vec3 vMotif;    // cellule, taille en px réels, opacité
${CASES}
uint hache(uvec2 v) {
  uint h = v.x * 374761393u + v.y * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
bool occupe(ivec2 c) { return texelFetch(uEtat, clamp(c, ivec2(0), BORNE), 0).a > 0.5; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vUv = vec2(0.0);
  vMotif = vec3(0.0);
  int pas = int(uFenetre.w);
  int colonnes = int(uFenetre.z);
  ivec2 bloc = ivec2(uFenetre.xy) + ivec2(gl_InstanceID % colonnes, gl_InstanceID / colonnes);
  ivec2 c = bloc * pas + pas / 2;
  if (any(lessThan(c, ivec2(0))) || any(greaterThan(c, BORNE))) return;
  uint h = hache(uvec2(c));
  vec4 al = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
  vec3 info = octets(uFixe, c);
  vec4 m = uMotifs[int(info.r)];
  float P = float(pas);
  float taille = m.w * (0.86 + 0.28 * al.y);
  float cellule = m.x + floor(al.z * 0.9999 * m.y);
  vec2 ecart = (al.yw - 0.5) * vec2(0.8, 0.55) * P;
  if (pas == 1) {
    if (occupe(c)) return;
    if (info.g > 0.5) {
      cellule = info.g - 1.0;           // gisement : prime sur le motif du terrain
      taille = 0.95;
      ecart *= 0.6;
    } else {
      if (m.y < 0.5 || al.x > m.z) return;
      // Près d'une route, d'un bâtiment ou d'un autre terrain, un motif plus petit : rien n'est caché.
      if (taille > 1.15) {
        bool serre = occupe(c + ivec2(1, 0)) || occupe(c - ivec2(1, 0)) || occupe(c - ivec2(0, 1))
          || octets(uFixe, c + ivec2(1, 0)).r != info.r || octets(uFixe, c - ivec2(1, 0)).r != info.r || octets(uFixe, c - ivec2(0, 1)).r != info.r;
        if (serre) { taille = min(taille, 1.15); ecart *= 0.5; }
      }
    }
  } else {
    // Vue d'ensemble : seulement les reliefs et les forêts, au cœur des grands ensembles.
    if (m.y < 0.5 || m.z < 0.35 || al.x > m.z + 0.25) return;
    int r = max(1, pas / 3);
    if (octets(uFixe, c + ivec2(r, 0)).r != info.r || octets(uFixe, c - ivec2(r, 0)).r != info.r
      || octets(uFixe, c + ivec2(0, r)).r != info.r || octets(uFixe, c - ivec2(0, r)).r != info.r) return;
    taille = P * min(1.35, m.w * 0.72) * (0.75 + 0.5 * al.y);
  }
  // Ancré en bas : le pied du motif est dans sa case.
  vec2 pied = vec2(c) + 0.5 + ecart + vec2(0.0, 0.36 * P);
  vec2 e = (pied - uCam.xy + vec2(aPosition.x, aPosition.y - 0.5) * taille) * uCam.z;
  vUv = aPosition + 0.5;
  vMotif = vec3(cellule, taille * uCam.z, uFondu);
  gl_Position = vec4(e.x / uVue.x * 2.0, -e.y / uVue.y * 2.0, 0.0, 1.0);
}
`;

export const MOTIF_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
flat in vec3 vMotif;
out vec4 couleur;
uniform sampler2D uAtlas;
${COMMUN}
void main() {
  couleur = lireAtlas(uAtlas, vMotif.x, vUv, clamp(log2(TUILE / vMotif.y), 0.0, LOD_MAX)) * vMotif.z;
}
`;

/** Genres d'instances de la couche de sprites (attribut iImage.z). */
export const GENRE = { batiment: 0, lieu: 1, lueur: 2, ecusson: 3, carre: 4, anneau: 5, mobile: 6, fanion: 7 } as const;

export const SPRITE_VERTEX = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPosition;   // coin, -0.5..0.5
in vec2 iPosition;   // centre, en cases
in vec4 iForme;      // taille (cases), minimum px CSS de loin, minimum px CSS de près, rotation
in vec4 iImage;      // cellule (-1 : aucune), nombre d'images, genre, phase
in vec4 iCouleur;
uniform vec4 uCam;
uniform vec2 uVue;
uniform float uTemps;
uniform float uDpr;
out vec2 vUv;
flat out vec4 vInfo;    // cellule, part d'image (0 = point), genre, taille en px réels
flat out vec4 vCouleur;
flat out float vAlpha;
void main() {
  float z = uCam.w;
  float genre = iImage.z;
  float s = iForme.x * z;
  float image = 1.0;
  float alpha = iCouleur.a;
  if (genre < 0.5) {                       // bâtiment
    image = smoothstep(7.0, 10.0, s);
    s = max(mix(s * 0.8, s, image), 1.8);
    alpha *= smoothstep(1.6, 3.2, z);
  } else if (genre < 1.5 || (genre > 5.5 && genre < 6.5)) { // lieu, mobile
    s = max(s, mix(iForme.y, iForme.z, smoothstep(1.4, 6.0, z)));
    image = smoothstep(9.0, 13.0, s);
  } else if (genre < 3.5 || genre > 6.5) { // lueur, écusson, fanion
    s = max(s, mix(iForme.y, iForme.z, smoothstep(1.4, 6.0, z)));
  }
  if (iImage.x < 0.0) image = 0.0;
  float cellule = iImage.x;
  if (iImage.y > 1.5) cellule += mod(floor(uTemps * 5.0 + iImage.w * iImage.y), iImage.y);
  vInfo = vec4(cellule, image, genre, s * uDpr);
  vCouleur = vec4(iCouleur.rgb, iImage.w);
  vAlpha = alpha;
  vUv = aPosition + 0.5;
  vec2 d = aPosition;
  if (iForme.w != 0.0) {
    float co = cos(iForme.w), si = sin(iForme.w);
    d = vec2(d.x * co - d.y * si, d.x * si + d.y * co);
  }
  vec2 e = (iPosition - uCam.xy) * uCam.z + d * s * uDpr;
  gl_Position = (alpha < 0.004 || iForme.x <= 0.0)
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(e.x / uVue.x * 2.0, -e.y / uVue.y * 2.0, 0.0, 1.0);
}
`;

export const SPRITE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
flat in vec4 vInfo;
flat in vec4 vCouleur;
flat in float vAlpha;
out vec4 couleur;
uniform sampler2D uAtlas;
uniform float uTemps;
uniform float uDpr;
${COMMUN}
void main() {
  float taille = vInfo.w;
  float genre = vInfo.z;
  vec2 d = vUv - 0.5;
  float r = length(d) * taille;           // px réels depuis le centre
  float R = taille * 0.5;
  vec4 c;
  if (genre > 1.5 && genre < 2.5) {        // lueur additive qui respire
    float k = max(0.0, 1.0 - r / R);
    float pouls = 0.72 + 0.28 * sin(uTemps * 2.2 + vCouleur.a * 6.28);
    couleur = vec4(vCouleur.rgb * k * k * pouls, k * k * 0.25) * vAlpha;
    return;
  }
  if (genre > 2.5 && genre < 3.5) {        // écusson de couleur sous une capitale
    float bord = 2.0 * uDpr;
    float dedans = 1.0 - smoothstep(R - 1.0, R, r);
    float anneau = smoothstep(R - bord - 1.0, R - bord, r);
    c = vec4(mix(vCouleur.rgb, vec3(1.0, 0.93, 0.76), anneau), 1.0) * dedans;
    couleur = c * vAlpha;
    return;
  }
  if (genre > 3.5 && genre < 4.5) {        // case visée
    float b = (0.5 - max(abs(d.x), abs(d.y))) * taille;
    float a = mix(0.32, 1.0, 1.0 - smoothstep(2.0 * uDpr, 2.0 * uDpr + 1.0, b));
    couleur = vec4(vCouleur.rgb, 1.0) * a * vAlpha;
    return;
  }
  if (genre > 4.5 && genre < 5.5) {        // cercle de portée
    float bord = 2.5 * uDpr;
    float a = (1.0 - smoothstep(R - 1.0, R, r)) * smoothstep(R - bord - 1.0, R - bord, r);
    float arc = atan(d.y, d.x) * R / (9.0 * uDpr);
    a *= step(0.35, fract(arc / 2.0 + uTemps * 0.4)) * 0.95;
    a = max(a, 0.10 * (1.0 - smoothstep(R - 1.0, R, r)));
    couleur = vec4(vCouleur.rgb, 1.0) * a * vAlpha;
    return;
  }
  if (genre > 6.5) {                       // fanion aux couleurs du royaume, haut à droite du lieu
    vec2 g = (vUv - vec2(0.80, 0.02)) * vec2(1.0, 1.0);
    float px1 = 1.0 / taille;
    float onde = 0.012 * sin(uTemps * 4.0 + g.x * 30.0 + vCouleur.a * 6.28);
    float drapeau = smoothstep(0.0, px1, g.x) * smoothstep(0.0, px1, 0.19 - g.x)
      * smoothstep(0.0, px1, 0.105 * (1.0 - g.x / 0.24) - abs(g.y - 0.12 - onde));
    float mat = smoothstep(0.0, px1, 0.018 + 0.5 * px1 - abs(g.x)) * smoothstep(0.0, px1, g.y) * smoothstep(0.0, px1, 0.42 - g.y);
    c = vec4(vCouleur.rgb, 1.0) * drapeau;
    couleur = mix(c, vec4(0.16, 0.09, 0.05, 1.0), mat) * vAlpha * smoothstep(12.0, 20.0, taille / uDpr);
    return;
  }
  c = vec4(0.0);
  if (vInfo.y > 0.0) c = lireAtlas(uAtlas, vInfo.x, vUv, clamp(log2(TUILE / taille), 0.0, LOD_MAX)) * vInfo.y;
  if (vInfo.y < 1.0) {                     // point : disque cerné de sombre
    // Cerne sombre, abandonné sur les tout petits points (il les éteindrait).
    float cerne = min(1.3 * uDpr, max(0.0, taille - 3.5 * uDpr) * 0.25);
    float plein = 1.0 - smoothstep(R - 1.0, R, r);
    float coeur = cerne < 0.3 ? 1.0 : 1.0 - smoothstep(R - cerne - 0.7, R - cerne + 0.3, r);
    c += vec4(mix(vec3(0.12, 0.07, 0.04), vCouleur.rgb, coeur), 1.0) * plein * (1.0 - vInfo.y);
  }
  if (genre < 0.5 && vCouleur.a > 1.5 && vInfo.y > 0.0) {
    // Insigne de niveau : une pastille d'or par niveau, au pied du bâtiment.
    float n = min(5.0, vCouleur.a);
    float k = clamp(floor((vUv.x - 0.5) / 0.15 + n * 0.5), 0.0, n - 1.0);
    float dp = length(vec2(vUv.x - 0.5 - (k + 0.5 - n * 0.5) * 0.15, vUv.y - 0.93)) * taille;
    float rp = 0.055 * taille;
    float a = (1.0 - smoothstep(rp - 0.5, rp + 0.5, dp)) * smoothstep(16.0, 24.0, taille / uDpr);
    vec3 cp = mix(vec3(0.2, 0.11, 0.04), vec3(1.0, 0.82, 0.3), 1.0 - smoothstep(rp * 0.6, rp * 0.6 + 1.0, dp));
    c = mix(c, vec4(cp, 1.0), a);
  }
  couleur = c * vAlpha;
}
`;
