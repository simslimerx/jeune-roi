/** Shaders de la carte (GLSL ES 3.00, WebGL2). */
import { MAP_SIZE, Terrain, TERRAIN_COUNT } from '../../contracts';
import { CELLULE, CELLULE_PONT, LOD_MAX, MARGE, TUILE } from './atlas';

const f = (n: number) => (Number.isInteger(n) ? n + '.0' : String(n));

/** Cadres d'un atlas d'images : ligne 0 = x, y, l, h (px) ; ligne 1 = ancrage x, y (px), cases par px. */
const CADRES = /* glsl */ `
uniform highp sampler2D uCadres;
void cadre(float n, out vec4 place, out vec4 pied) {
  place = texelFetch(uCadres, ivec2(int(n), 0), 0);
  pied = texelFetch(uCadres, ivec2(int(n), 1), 0);
}
`;
const N_CASES = `#define N ${f(MAP_SIZE)}\n`;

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
${N_CASES}in vec2 vMonde;
out vec4 couleur;
uniform vec4 uCam;
uniform vec4 uMode;      // brouillard, part de détail, animations, partie en cours
uniform float uTemps;
uniform float uDpr;
uniform sampler2D uLointain;
uniform sampler2D uFixe;
uniform sampler2D uEtat;
uniform sampler2D uBrume;
uniform sampler2D uSols;
uniform sampler2D uBruit;
#define TUILE ${f(TUILE)}
#define MARGE ${f(MARGE)}
#define CELLULE ${f(CELLULE)}
#define LOD_MAX ${f(LOD_MAX)}
#define RIVIERE ${f(Terrain.Riviere)}
${CASES}${BRUME}
vec4 fixe(ivec2 c) { return floor(texelFetch(uFixe, clamp(c, ivec2(0), BORNE), 0) * 255.0 + 0.5); }
/** Lit un sol (ou un pont) de la grille ; uv dans [0,1]. */
vec4 lireSol(float cellule, vec2 uv, float lod) {
  vec2 dim = vec2(textureSize(uSols, 0));
  float colonnes = floor(dim.x / CELLULE + 0.5);
  float ligne = floor((cellule + 0.5) / colonnes);
  vec2 o = vec2(cellule - ligne * colonnes, ligne) * CELLULE + MARGE;
  return textureLod(uSols, (o + uv * TUILE) / dim, lod);
}
/** Distance de g (centre de la case = 0) à l'axe d'une route ou d'une rivière selon ses raccords. */
float axe(vec2 g, int m) {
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
  ivec2 c = ivec2(floor(p));
  if (decouvert(p) < 0.004) { couleur = vec4(0.0, 0.0, 0.0, 1.0); return; }

  // Position ondulée : les lisières ne suivent pas les cases.
  vec2 bruit = texture(uBruit, p * 0.047).rg - 0.5;
  vec2 b1 = texture(uBruit, p * 0.081).rg - 0.5;
  vec2 b2 = texture(uBruit, p * 0.25 + 0.4).rg - 0.5;
  vec2 q = p + (b1 * 0.75 + b2 * 0.32) * smoothstep(1.5, 4.0, px);

  // Vue d'ensemble : couleurs plates ombrées.
  vec3 loin = textureLod(uLointain, q / N, max(0.0, -log2(px))).rgb;
  vec2 hors = max(max(-p, p - N), 0.0);
  float dehors = max(hors.x, hors.y);
  vec3 col = loin;

  if (detail > 0.0 && dehors <= 0.0) {
    // Part de chaque terrain autour du point : noyau lisse 3 × 3 (B-spline). Trois
    // terrains distincts au plus sont gardés, ce qui suffit presque partout.
    ivec2 b = ivec2(floor(q));
    vec2 f = q - vec2(b);
    vec3 wx = vec3(0.5 * (1.0 - f.x) * (1.0 - f.x), 0.75 - (f.x - 0.5) * (f.x - 0.5), 0.5 * f.x * f.x);
    vec3 wy = vec3(0.5 * (1.0 - f.y) * (1.0 - f.y), 0.75 - (f.y - 0.5) * (f.y - 0.5), 0.5 * f.y * f.y);
    vec4 ici = fixe(b);
    bool riviere = ici.r == RIVIERE;
    bool plein = !riviere && estEau(ici.r);   // eau large : une rivière voisine y compte comme de l'eau
    vec3 T = vec3(-1.0), S = vec3(0.0);
    T.x = riviere ? floor(ici.a / 16.0) : ici.r;
    for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
      vec4 k = x == 1 && y == 1 ? ici : fixe(b + ivec2(x - 1, y - 1));
      float t = k.r == RIVIERE ? (plein ? ici.r : floor(k.a / 16.0)) : k.r;
      float w = wx[x] * wy[y];
      if (t == T.x) S.x += w;
      else if (T.y < 0.0 || t == T.y) { T.y = t; S.y += w; }
      else if (T.z < 0.0 || t == T.z) { T.z = t; S.z += w; }
    }
    vec3 mouille = vec3(estEau(T.x), estEau(T.y), estEau(T.z));
    float part = dot(S, mouille) / (S.x + S.y + S.z);
    float fonte = 0.0;
    float debit = 0.0;                         // 1 dans le ruban d'une rivière
    // Le lit d'une rivière ondule sans tremblement : grand bruit seulement.
    vec2 qr = p + b1 * 0.7 * smoothstep(1.5, 4.0, px);
    ivec2 br = ivec2(floor(qr));
    vec4 lit = br == b ? ici : fixe(br);
    if (lit.r == RIVIERE) {
      vec2 g = qr - vec2(br) - 0.5;
      int m = int(mod(lit.a, 16.0)), ev = int(floor(lit.b / 16.0));
      float l = 0.29 + 0.10 * (bruit.x + b2.x * 0.4);
      // Embouchure : le lit s'évase et prend peu à peu la teinte de l'eau qui le reçoit.
      vec4 vers = vec4(-g.y, g.x, g.y, -g.x) * vec4(float(ev & 1), float((ev >> 1) & 1), float((ev >> 2) & 1), float((ev >> 3) & 1));
      float bouche = max(max(vers.x, vers.y), max(vers.z, vers.w));
      l = max(l, mix(0.29, 0.58, smoothstep(0.0, 0.5, bouche)));
      fonte = smoothstep(0.05, 0.42, bouche);
      float ruban = 0.5 + l - axe(g, m);
      int quarts = int(floor(lit.g / 16.0));
      if ((quarts & (g.x > 0.0 ? (g.y < 0.0 ? 1 : 2) : (g.y > 0.0 ? 4 : 8))) != 0) ruban = max(ruban, 0.79);
      if (ruban > part) { part = ruban; debit = 1.0; }
    }
    float net = clamp(0.7 / px, 0.02, 0.35);
    float eau = smoothstep(0.5 - net, 0.5 + net, part);

    // Poids durcis : chaque terrain garde sa teinte, le fondu reste étroit et irrégulier.
    vec3 P = S * S; P = P * P * S;
    float lod = clamp(log2(TUILE / px), 0.0, LOD_MAX + 0.6);
    vec2 uv = p - vec2(c);
    float variante = mod(fixe(c).b, 4.0);
    vec3 terre = vec3(0.0), onde = loin, large = vec3(0.0);
    float pt = 0.0, po = 0.0, mer = 0.0;
    if (debit > 0.5 && eau > 0.0) { onde = lireSol(RIVIERE * 4.0 + variante, uv, lod).rgb; }
    for (int i = 0; i < 3; i++) {
      if (T[i] < 0.0 || P[i] < 0.002 * (P.x + P.y + P.z)) continue;
      bool e = mouille[i] > 0.5;
      if ((e && (eau <= 0.0 || (debit > 0.5 && fonte <= 0.0))) || (!e && eau >= 1.0)) continue;
      vec3 v = lireSol(T[i] * 4.0 + variante, uv, lod).rgb;
      if (e) { large += v * P[i]; po += P[i]; if (T[i] < 0.5) mer += P[i]; }
      else { terre += v * P[i]; pt += P[i]; }
    }
    // Un rivage fin peut n'avoir qu'un des deux côtés parmi les poids gardés.
    terre = pt > 0.0 ? terre / pt : loin;
    if (po > 0.0) {
      onde = mix(large / po, onde, debit * (1.0 - fonte));
      mer *= (1.0 - debit * (1.0 - fonte)) / po;
    }

    // Grandes nappes claires et sombres : cassent la répétition.
    float nappe = 1.0 + (texture(uBruit, p * vec2(0.034, 0.044)).r - 0.5) * 0.20
      + (texture(uBruit, p * 0.0052).g - 0.5) * 0.22;
    terre = mix(terre, loin, 0.5 * (1.0 - smoothstep(4.0, 26.0, uCam.w))) * nappe;
    onde *= nappe;
    onde = mix(onde, loin, mer * mix(0.55, 0.28, smoothstep(4.0, 26.0, uCam.w)));
    float t = uTemps * uMode.z;
    if (eau > 0.0) {
      float r1 = texture(uBruit, p * vec2(0.055, 0.11) + vec2(t * 0.006, t * 0.004)).r;
      float r2 = texture(uBruit, p * vec2(0.08, 0.15) - vec2(t * 0.007, -t * 0.003)).g;
      onde += vec3(0.75, 0.9, 1.0) * smoothstep(0.04, 0.0, abs(r1 - r2)) * 0.035 * smoothstep(5.0, 14.0, px);
    }
    // Rivage : terre humide, hauts-fonds clairs, liseré d'écume (jamais plus fin qu'un pixel).
    float e = part + (texture(uBruit, p * 0.56).r - 0.5) * 0.12;
    terre = mix(terre, vec3(0.47, 0.38, 0.24), 0.35 * smoothstep(0.28, 0.46, e));
    float fond = clamp(1.0 - (e - 0.5) / 0.43, 0.0, 1.0);
    onde = mix(onde, vec3(0.59, 0.84, 0.86), fond * mix(0.5, 0.16, debit));
    col = mix(terre, onde, eau);
    float demi = max(0.055, 0.75 / px);
    float ecume = 1.0 - smoothstep(0.35 * demi, demi, abs(e - 0.51 - 0.012 * sin(t * 1.1 + (p.x - p.y) * 0.6)));
    col = mix(col, vec3(0.98, 0.98, 0.94), ecume * mix(0.82, 0.42, debit) * smoothstep(0.5, 6.0, px * (1.0 - 0.45 * debit)));
    col = mix(loin, col, detail);
  }

  // Route : ruban de terre sinueux ; pont sur l'eau.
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
      vec4 r = lireSol(${f(CELLULE_PONT)} + float(niveau - 1) * 4.0 + k, fr, clamp(log2(TUILE / px), 0.0, LOD_MAX));
      de = de * (1.0 - r.a) + r.rgb;
    } else {
      vec2 grain = texture(uBruit, p * 0.42).rg - 0.5;
      float d = axe(fr - 0.5 + bruit.yx * 0.55, m) + grain.x * 0.07;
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
          // Case ravagée par un raid : voile rougeâtre irrégulier, comme de la cendre chaude.
          float n = texture(uBruit, p * 0.19).r;
          float dehors = 9.0;   // fondu vers les cases intactes : pas de marches nettes
          if ((int(octets(uEtat, c + ivec2(0, -1)).r) & 8) == 0) dehors = min(dehors, fr.y);
          if ((int(octets(uEtat, c + ivec2(1, 0)).r) & 8) == 0) dehors = min(dehors, 1.0 - fr.x);
          if ((int(octets(uEtat, c + ivec2(0, 1)).r) & 8) == 0) dehors = min(dehors, 1.0 - fr.y);
          if ((int(octets(uEtat, c + ivec2(-1, 0)).r) & 8) == 0) dehors = min(dehors, fr.x);
          poser(vec3(0.62, 0.10, 0.06), (0.17 + 0.20 * n + 0.03 * sin(uTemps * 2.0)) * smoothstep(0.0, 0.7, dehors + 0.4 * (n - 0.5)));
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
 * côté JavaScript : l'instance n° i est un emplacement de la fenêtre visible,
 * et le shader lit lui-même terrain et variante. Chaque ligne de cases donne
 * deux rangs (le fond, puis l'avant), dans l'ordre : c'est le tri par ordonnée.
 * Aux zooms éloignés, un motif agrandi remplace un bloc de `pas` × `pas` cases.
 */
export const MOTIF_VERTEX = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 aPosition;
uniform vec4 uCam;
uniform vec2 uVue;
uniform vec4 uFenetre;   // premier bloc x, y, colonnes, pas
uniform float uFondu;
uniform vec4 uMotifs[${TERRAIN_COUNT}]; // première image, nombre, motifs par case, échelle
uniform float uGisement; // image du gisement n° 1, ou -1
uniform sampler2D uFixe;
uniform sampler2D uEtat;
uniform sampler2D uAtlas;
out vec2 vUv;
flat out vec2 vMotif;    // niveau de mipmap, opacité
#define LOD_MAX ${f(LOD_MAX)}
${CASES}${CADRES}
uint hache(uvec3 v) {
  uint h = v.x * 374761393u + v.y * 668265263u + v.z * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
bool occupe(ivec2 c) { return texelFetch(uEtat, clamp(c, ivec2(0), BORNE), 0).a > 0.5; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vUv = vec2(0.0);
  vMotif = vec2(0.0);
  int pas = int(uFenetre.w);
  int colonnes = int(uFenetre.z);
  int rang = gl_InstanceID / colonnes;
  float fond = float(1 - rang % 2);   // 1 : arrière de la case, 0 : avant
  ivec2 bloc = ivec2(uFenetre.xy) + ivec2(gl_InstanceID % colonnes, rang / 2);
  ivec2 c = bloc * pas + pas / 2;
  if (any(lessThan(c, ivec2(0))) || any(greaterThan(c, BORNE))) return;
  uint h = hache(uvec3(uvec2(c), uint(fond)));
  vec4 al = vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
  uint h2 = hache(uvec3(uvec2(c.yx), 7u + uint(fond)));
  vec3 al2 = vec3(uvec3(h2, h2 >> 8, h2 >> 16) & 255u) / 256.0;
  vec3 info = octets(uFixe, c);
  info.g = mod(info.g, 16.0);
  vec4 m = uMotifs[int(info.r)];
  float P = float(pas);
  float echelle = m.w * (0.88 + 0.24 * al.y);
  float v = floor(al2.x * m.y);
  bool mont = info.r == ${f(Terrain.Montagne)};
  // Les grands pics restent rares : ils ponctuent le massif.
  if (mont && (v == 3.0 || v == 4.0) && al2.z < 0.4) v = 1.0;
  if (mont) echelle *= al2.y > 0.84 ? 1.5 : 0.92;
  float image = m.x + v;
  bool miroir = !mont && info.r != ${f(Terrain.Colline)} && al2.y < 0.5;
  vec2 pied;
  if (pas == 1) {
    if (occupe(c)) return;
    if (info.g > 0.5) {
      if (fond > 0.5 || uGisement < 0.0) return;
      image = uGisement + info.g - 1.0;   // gisement : prime sur le motif du terrain
      echelle = 0.62; miroir = false;
      pied = vec2(c) + vec2(0.5, 0.86) + (al.xw - 0.5) * vec2(0.45, 0.30);
    } else {
      // Avant : toujours présent si la densité dépasse 1 ; arrière : le reste.
      float chance = fond > 0.5 ? m.z - 1.0 : m.z;
      if (m.y < 0.5 || al.x >= chance) return;
      float cote = m.z > 1.5 ? (fond > 0.5 ? 0.24 : -0.24) : 0.0;
      pied = vec2(c) + vec2(0.5 + cote, 0.82 - 0.34 * fond) + (al.zw - 0.5) * 0.5;
      // Un grand motif au sud d'une route ou d'un bâtiment les cacherait : il se fait petit.
      if (m.w * m.z > 0.8 && (occupe(c - ivec2(0, 1)) || occupe(c + ivec2(1, 0)) || occupe(c - ivec2(1, 0)))) {
        if (fond > 0.5) return;
        echelle *= 0.6;
        pied = vec2(c) + vec2(0.5, 0.92) + (al.zw - 0.5) * vec2(0.3, 0.12);
      }
    }
  } else {
    // Vue d'ensemble : seulement reliefs, forêts et marais, au cœur des grands ensembles.
    bool foret = m.z > 1.5;
    if (m.y < 0.5 || info.r < 5.5 || info.r > 9.5 || (fond > 0.5 && !foret) || al.x > (foret || mont ? 0.95 : 0.55)) return;
    int r = max(1, pas / 3);
    if (octets(uFixe, c + ivec2(r, 0)).r != info.r || octets(uFixe, c - ivec2(r, 0)).r != info.r
      || octets(uFixe, c + ivec2(0, r)).r != info.r || octets(uFixe, c - ivec2(0, r)).r != info.r) return;
    if (occupe(c) || occupe(c + ivec2(r, 0)) || occupe(c - ivec2(r, 0)) || occupe(c + ivec2(0, r)) || occupe(c - ivec2(0, r))) return;
    echelle *= P * (0.75 + 0.35 * al2.z);
    pied = vec2(c) + 0.5 + vec2(foret ? (fond > 0.5 ? 0.24 : -0.24) : 0.0, 0.32 - 0.34 * fond) * P + (al.zw - 0.5) * vec2(0.7, 0.5) * P;
  }
  vec4 F, A;
  cadre(image, F, A);
  vec2 coin = aPosition + 0.5;
  vUv = (F.xy + coin * F.zw) / vec2(textureSize(uAtlas, 0));
  vec2 d = (coin * F.zw - A.xy) * A.z * echelle;
  if (miroir) d.x = -d.x;
  vec2 e = (pied - uCam.xy + d) * uCam.z;
  vMotif = vec2(clamp(-log2(A.z * echelle * uCam.z), 0.0, LOD_MAX), uFondu);
  gl_Position = vec4(e.x / uVue.x * 2.0, -e.y / uVue.y * 2.0, 0.0, 1.0);
}
`;

export const MOTIF_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
flat in vec2 vMotif;
out vec4 couleur;
uniform sampler2D uAtlas;
void main() {
  couleur = textureLod(uAtlas, vUv, vMotif.x) * vMotif.y;
}
`;

/** Genres d'instances de la couche de sprites (attribut iImage.z). */
export const GENRE = { batiment: 0, lieu: 1, lueur: 2, ecusson: 3, carre: 4, anneau: 5, mobile: 6, fanion: 7, decor: 8, fumee: 9, mur: 10, chantier: 11 } as const;

/**
 * Sprites instanciés. Une image est posée par son ancrage (le pied) sur le
 * point donné ; quand elle est agrandie pour rester lisible de loin, elle se
 * recentre peu à peu sur sa case.
 */
export const SPRITE_VERTEX = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 aPosition;   // coin, -0.5..0.5
in vec2 iPosition;   // pied (milieu du bas de la case), en cases ; centre pour les mobiles et les formes
in vec4 iForme;      // échelle (ou taille en cases), minimum px CSS de loin, minimum px CSS de près, rotation (décor : 1 = miroir)
in vec4 iImage;      // image (-1 : aucune), nombre d'images, genre, phase
in vec4 iCouleur;
uniform vec4 uCam;
uniform vec2 uVue;
uniform float uTemps;
uniform float uDpr;
uniform sampler2D uAtlas;
out vec2 vUv;           // 0..1 dans le quadrilatère
flat out vec4 vRect;    // rectangle dans l'atlas (0..1)
flat out vec4 vInfo;    // mipmap, part d'image (0 = point), genre, plus petit côté en px réels
flat out vec4 vCouleur;
flat out float vAlpha;
flat out vec2 vTaille;  // px réels
#define LOD_MAX ${f(LOD_MAX)}
${CADRES}
void main() {
  float z = uCam.w;
  int genre = int(iImage.z + 0.5);
  float alpha = iCouleur.a;
  float n = iImage.x;
  if (iImage.y > 1.5) n += mod(floor(uTemps * 5.0 + iImage.w * iImage.y), iImage.y);
  bool aImage = n >= 0.0;
  vec4 F = vec4(0.0, 0.0, 1.0, 1.0), A = vec4(0.5, 1.0, 1.0, 0.0);
  if (aImage) cadre(n, F, A);
  vec2 taille = F.zw * A.z * iForme.x;          // en cases
  bool forme = genre == ${GENRE.lueur} || genre == ${GENRE.ecusson} || genre == ${GENRE.carre} || genre == ${GENRE.anneau} || genre == ${GENRE.fanion};
  if (forme) taille = vec2(iForme.x);
  float mini = mix(iForme.y, iForme.z, smoothstep(1.4, 6.0, z));
  float k = max(1.0, mini / (taille.x * z));    // agrandissement pour rester lisible
  vec2 s = taille * z * k;                      // px CSS
  float image = 1.0;
  bool mur = genre == ${GENRE.mur};
  if (mur) image = aImage ? smoothstep(8.0, 12.0, taille.x * z) : 0.0;
  if (genre == ${GENRE.batiment}) {
    image = smoothstep(8.0, 12.0, s.x);
    if (image < 1.0) alpha *= smoothstep(1.6, 3.2, z);
  } else if (genre == ${GENRE.lieu} || genre == ${GENRE.mobile}) image = smoothstep(11.0, 15.0, s.x);
  else if (genre == ${GENRE.decor}) alpha *= smoothstep(13.0, 19.0, z);
  if (!aImage) image = 0.0;
  if (image <= 0.0 && !forme && !mur && genre != ${GENRE.chantier}) s = vec2(genre == ${GENRE.batiment} ? max(0.8 * z, 1.8) : min(s.x, s.y));

  // Centre du quadrilatère, en cases.
  vec2 centre = iPosition;
  if (!forme && genre != ${GENRE.mobile}) {
    vec2 milieu = iPosition - vec2(0.0, 0.5);
    vec2 natif = iPosition + (F.zw * 0.5 - A.xy) * A.z * iForme.x;
    centre = aImage ? milieu + (natif - milieu) / k : milieu;
    if (genre == ${GENRE.batiment}) centre = mix(milieu, centre, image);
  }
  if (mur && image < 1.0) {
    // Trait de mur, calé sur la case : jamais plus fin que 1,5 px au zoom éloigné.
    image = 0.0;
    s = vec2(z);
    centre = iPosition - vec2(0.0, 0.5);
    alpha *= smoothstep(1.2, 2.4, z);
  }
  if (genre == ${GENRE.chantier}) { s = vec2(0.8 * z); centre = iPosition - vec2(0.0, 0.5); image = 0.0; alpha *= smoothstep(1.6, 3.2, z); }
  if (genre == ${GENRE.fumee}) {
    // Volute qui monte, grossit et s'efface ; aucune mise à jour côté JavaScript.
    float t = fract(uTemps * 0.22 + iImage.w);
    centre += vec2(0.16 * sin(t * 5.0 + iImage.w * 40.0) * t, -0.75 * t);
    s *= 0.45 + 0.75 * t;
    alpha *= smoothstep(0.0, 0.15, t) * (1.0 - t) * 0.8 * smoothstep(16.0, 24.0, z);
    image = aImage ? 1.0 : 0.0;
  }

  vRect = vec4(F.xy, F.zw) / vec2(textureSize(uAtlas, 0)).xyxy;
  vInfo = vec4(clamp(log2(F.z / (s.x * uDpr)), 0.0, LOD_MAX), image, float(genre), min(s.x, s.y) * uDpr);
  vCouleur = vec4(iCouleur.rgb, iImage.w);
  vAlpha = alpha;
  vTaille = s * uDpr;
  vUv = aPosition + 0.5;
  vec2 d = aPosition * s;
  if (genre == ${GENRE.decor}) { if (iForme.w > 0.5) d.x = -d.x; }
  else if (iForme.w != 0.0) {
    float co = cos(iForme.w), si = sin(iForme.w);
    d = vec2(d.x * co - d.y * si, d.x * si + d.y * co);
  }
  vec2 e = (centre - uCam.xy) * uCam.z + d * uDpr;
  gl_Position = (alpha < 0.004 || iForme.x <= 0.0)
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(e.x / uVue.x * 2.0, -e.y / uVue.y * 2.0, 0.0, 1.0);
}
`;

export const SPRITE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
flat in vec4 vRect;
flat in vec4 vInfo;
flat in vec4 vCouleur;
flat in float vAlpha;
flat in vec2 vTaille;
out vec4 couleur;
uniform sampler2D uAtlas;
uniform float uTemps;
uniform float uDpr;
void main() {
  float taille = vInfo.w;
  float genre = vInfo.z;
  vec2 d = vUv - 0.5;
  float r = length(d * vTaille);           // px réels depuis le centre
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
  if (genre > 6.5 && genre < 7.5) {                       // fanion aux couleurs du royaume, haut à droite du lieu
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
  if (genre > 9.5 && vInfo.y <= 0.0) {
    vec2 q = d * vTaille;                  // px réels depuis le centre
    if (genre < 10.5) {                    // segment de mur : trait vers les voisins murés
      int m = int(vCouleur.a + 0.5);
      float e = 9999.0;
      if (m == 0) e = length(q);
      if ((m & 1) != 0) e = min(e, length(vec2(q.x, max(q.y, 0.0))));
      if ((m & 2) != 0) e = min(e, length(vec2(min(q.x, 0.0), q.y)));
      if ((m & 4) != 0) e = min(e, length(vec2(q.x, min(q.y, 0.0))));
      if ((m & 8) != 0) e = min(e, length(vec2(max(q.x, 0.0), q.y)));
      float l = max(0.13 * taille, 0.8 * uDpr);
      float bord = 1.0 - smoothstep(l, l + 1.0, e);
      float coeur = 1.0 - smoothstep(l * 0.62 - 0.5, l * 0.62 + 0.5, e);
      couleur = vec4(mix(vCouleur.rgb * 0.45, vCouleur.rgb, coeur), 1.0) * bord * vAlpha;
      return;
    }
    // Bâtiment en cours de dessin : petite maison brune, discrète.
    vec2 u = q / R;
    float corps = step(abs(u.x), 0.42) * step(-0.05, u.y) * step(u.y, 0.5);
    float toit = step(abs(u.x), 0.62 * (u.y + 0.62) / 0.6) * step(u.y, -0.02) * step(-0.62, u.y);
    couleur = vec4(mix(vec3(0.62, 0.47, 0.31), vec3(0.42, 0.25, 0.15), toit), 1.0) * max(corps, toit) * 0.75 * vAlpha;
    return;
  }
  c = vec4(0.0);
  if (vInfo.y > 0.0) c = textureLod(uAtlas, vRect.xy + vUv * vRect.zw, vInfo.x) * vInfo.y;
  if (vInfo.y < 1.0) {                     // point : disque cerné de sombre
    // Cerne sombre, abandonné sur les tout petits points (il les éteindrait).
    float cerne = min(1.3 * uDpr, max(0.0, taille - 3.5 * uDpr) * 0.25);
    float plein = 1.0 - smoothstep(R - 1.0, R, r);
    float coeur = cerne < 0.3 ? 1.0 : 1.0 - smoothstep(R - cerne - 0.7, R - cerne + 0.3, r);
    c += vec4(mix(vec3(0.12, 0.07, 0.04), vCouleur.rgb, coeur), 1.0) * plein * (1.0 - vInfo.y);
  }
  if (genre > 8.5 && genre < 9.5) c.rgb *= vCouleur.rgb;   // fumée : claire, ou sombre après un raid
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
