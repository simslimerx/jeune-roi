/**
 * Rendu WebGL de la carte 700 × 700 (contrat MapView).
 *
 * Le terrain est UN triangle plein écran : le shader lit les cases dans des
 * textures de données et fond les sols entre eux. Par-dessus, le semis de motifs
 * (instances calculées par le GPU) puis un voile aligné sur les cases. Bâtiments, lieux et bateaux sont des sprites
 * instanciés que le GPU place lui-même. Une dizaine d'appels de dessin au plus, et un coût
 * JavaScript par image indépendant du zoom et du nombre de cases possédées.
 */
import {
  BufferImageSource, CanvasSource, Container, Geometry, GlProgram, Mesh, Shader, UniformGroup, WebGLRenderer,
} from 'pixi.js';
import 'pixi.js/mesh';
import {
  MAP_SIZE, SiteKind, SiteState,
  type ArtApi, type Camera, type DragMode, type GameSim, type GameState, type MapView, type MapViewEvents, type WorldData,
} from '../../contracts';
import { AtlasImages, construireSols } from './atlas';
import { CameraCarte } from './camera';
import { DonneesCases, imageBruit, imageLointaine, type Rect } from './donnees';
import { brancherGestes } from './gestes';
import { RenduBateaux, RenduBatiments, RenduTroupes, remplirLieux } from './lieux';
import { MiniCarte } from './minicarte';
import { CalqueEtiquettes } from './etiquettes';
import { SemisMotifs } from './motifs';
import { GENRE, TERRAIN_FRAGMENT, TERRAIN_VERTEX, VOILE_FRAGMENT } from './shaders';
import { CoucheSprites } from './sprites';
import { Trafic } from './trafic';

const N = MAP_SIZE;
const DPR_MAX = 2;

const lisse = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Avancement de la préparation : 0..1. */
export type SurProgres = (ratio: number) => void;

/** Mesures propres au rendu, hors contrat (tests et visionneuse). */
export interface MesuresVue { motifs: number; /** Délai d'affichage des bâtiments déjà posés après attach(). */ batiChargeMs: number }
const mesures = new WeakMap<MapView, () => MesuresVue>();
export const mesuresDe = (vue: MapView): MesuresVue => mesures.get(vue)!();

/** Images chargées avant l'affichage : motifs, lieux, bateaux, gisements, décors animés. */
const CLES_DECOR = /^([msndx]\.|b\.camp$)/;
/** Images du royaume, dessinées au fur et à mesure des besoins. */
const CLES_BATI = /^([bw]\.|x\.fumee)/;
/** Pixels par case dans les atlas d'images : 96 sur écran dense, 64 sinon. */
const DEFINITION = 96;

export async function createMapView(container: HTMLElement, world: WorldData, art: ArtApi, surProgres: SurProgres = () => {}): Promise<MapView> {
  const renderer = new WebGLRenderer();
  const lireDpr = () => Math.min(DPR_MAX, window.devicePixelRatio || 1);
  let dpr = lireDpr();
  await renderer.init({
    width: Math.max(1, container.clientWidth),
    height: Math.max(1, container.clientHeight),
    resolution: dpr,
    autoDensity: true,
    antialias: false,
    backgroundColor: 0x14121a,
    powerPreference: 'high-performance',
    preferWebGLVersion: 2,
    // Seuls les maillages servent : ni événements, ni texte, ni filtres de Pixi.
    skipExtensionImports: true,
    // Nos textures vivent aussi longtemps que la vue.
    gcActive: false,
  });
  const gl = renderer.gl as WebGL2RenderingContext;
  if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
    renderer.destroy();
    throw new Error('WebGL2 est nécessaire pour afficher la carte.');
  }
  const canvas = renderer.canvas as HTMLCanvasElement;
  Object.assign(canvas.style, { display: 'block', touchAction: 'none', userSelect: 'none', outline: 'none' });
  canvas.style.setProperty('-webkit-user-select', 'none');
  canvas.style.setProperty('-webkit-touch-callout', 'none');
  canvas.style.setProperty('-webkit-tap-highlight-color', 'transparent');
  container.appendChild(canvas);

  // Compte réel des appels de dessin.
  let appels = 0;
  for (const nom of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const) {
    const origine = (gl[nom] as (...a: number[]) => void).bind(gl);
    (gl as unknown as Record<string, unknown>)[nom] = (...a: number[]) => { appels++; origine(...a); };
  }

  // ── Textures ────────────────────────────────────────────────────────────
  // Chaque étape rend la main au navigateur, pour que la barre de progression avance.
  const souffler = () => new Promise<void>((r) => setTimeout(r, 0));
  const definition = dpr > 1 ? DEFINITION : 64;
  surProgres(0.05);
  // Les deux atlas se dessinent en même temps : l'essentiel du travail est hors du fil principal.
  const clesDecor = art.keys().filter((k) => CLES_DECOR.test(k));
  const decor = new AtlasImages(renderer, art, definition, clesDecor);
  let faits = 0;
  const unDePlus = () => surProgres(0.05 + 0.3 * ++faits);
  const [sols] = await Promise.all([
    construireSols(art).then((c) => (unDePlus(), c)),
    decor.ajouter(clesDecor).then(unDePlus),
  ]);
  await souffler();
  const donnees = new DonneesCases(world);
  surProgres(0.75);
  await souffler();
  const lointain = imageLointaine(world, art);
  surProgres(0.9);
  await souffler();
  /** Bâtiments et remparts : en points de couleur jusqu'à la fin du chargement. */
  const bati = new AtlasImages(renderer, art, definition, art.keys().filter((k) => CLES_BATI.test(k)));
  const texture = (
    resource: Uint8Array<ArrayBuffer>, format: 'rgba8unorm' | 'r8unorm' | 'rg8unorm',
    taille: number, scaleMode: 'nearest' | 'linear', mipmaps = false, addressMode: 'clamp-to-edge' | 'repeat' = 'clamp-to-edge',
  ) => new BufferImageSource({
    resource, format, width: taille, height: taille, scaleMode, addressMode,
    alphaMode: 'no-premultiply-alpha', autoGenerateMipmaps: mipmaps, mipmapFilter: mipmaps ? 'linear' : 'nearest',
  });
  const sLointain = texture(lointain, 'rgba8unorm', N, 'linear', true);
  const sFixe = texture(donnees.fixe, 'rgba8unorm', N, 'nearest');
  const sEtat = texture(donnees.etat, 'rgba8unorm', N, 'nearest');
  const sBrume = texture(donnees.brume, 'r8unorm', N, 'linear');
  const sCalques = texture(donnees.calques, 'r8unorm', N, 'nearest');
  const bruit = imageBruit();
  const sBruit = texture(bruit, 'rg8unorm', 128, 'linear', true, 'repeat');
  const sSols = new CanvasSource({
    resource: sols, scaleMode: 'linear', mipmapFilter: 'linear', autoGenerateMipmaps: true, addressMode: 'clamp-to-edge',
  });

  // ── Scène ───────────────────────────────────────────────────────────────
  const uniforms = new UniformGroup({
    uCam: { value: new Float32Array(4), type: 'vec4<f32>' },
    uVue: { value: new Float32Array(2), type: 'vec2<f32>' },
    uTemps: { value: 0, type: 'f32' },
    uDpr: { value: dpr, type: 'f32' },
    uGrille: { value: 0, type: 'f32' },
    uMode: { value: new Float32Array([0, 0, 1, 0]), type: 'vec4<f32>' },
    uCalque0: { value: new Float32Array(4), type: 'vec4<f32>' },
    uCalque1: { value: new Float32Array(4), type: 'vec4<f32>' },
    uCalque2: { value: new Float32Array(4), type: 'vec4<f32>' },
    uCalque3: { value: new Float32Array(4), type: 'vec4<f32>' },
  });
  const u = uniforms.uniforms;
  const uCalques = [u.uCalque0, u.uCalque1, u.uCalque2, u.uCalque3] as Float32Array[];
  const geoTerrain = new Geometry({
    attributes: { aPosition: { buffer: new Float32Array([-1, -1, 3, -1, -1, 3]), format: 'float32x2' } },
    indexBuffer: new Uint16Array([0, 1, 2]),
  });
  const terrain = new Mesh({
    geometry: geoTerrain as never,
    shader: new Shader({
      glProgram: GlProgram.from({ vertex: TERRAIN_VERTEX, fragment: TERRAIN_FRAGMENT, name: 'carte-terrain' }),
      resources: {
        carte: uniforms, uLointain: sLointain, uFixe: sFixe, uEtat: sEtat, uBrume: sBrume,
        uSols: sSols, uBruit: sBruit,
      },
    }) as never,
  });
  const motifs = new SemisMotifs(uniforms, decor, sFixe, sEtat);
  const voile = new Mesh({
    geometry: geoTerrain as never,
    shader: new Shader({
      glProgram: GlProgram.from({ vertex: TERRAIN_VERTEX, fragment: VOILE_FRAGMENT, name: 'carte-voile' }),
      resources: { carte: uniforms, uEtat: sEtat, uBrume: sBrume, uCalques: sCalques, uBruit: sBruit },
    }) as never,
  });
  const cTrafic = new CoucheSprites(uniforms, decor, 32);
  const cBatiments = new CoucheSprites(uniforms, bati, 1024);
  const cBateaux = new CoucheSprites(uniforms, decor, 64);
  const cLieux = new CoucheSprites(uniforms, decor, 1024);
  const cTroupes = new CoucheSprites(uniforms, decor, 32);
  const cAide = new CoucheSprites(uniforms, bati, 4);
  const couches = [cTrafic, cBatiments, cBateaux, cLieux, cTroupes, cAide];
  const scene = new Container();
  scene.addChild(terrain, ...motifs.meshes, voile, ...couches.map((c) => c.mesh));
  const bateaux = new RenduBateaux(cBateaux, decor);
  const etiquettes = new CalqueEtiquettes(container, world);
  const troupes = new RenduTroupes(cTroupes, decor, art, world);
  const trafic = new Trafic(cTrafic, decor, donnees.etat, bruit);
  const mini = new MiniCarte(world, art, lointain);

  // ── État ────────────────────────────────────────────────────────────────
  let sim: GameSim | null = null;
  let state: GameState | null = null;
  let batiments: RenduBatiments | null = null;
  let desabonner: (() => void)[] = [];
  let animations = true;
  let salete = true; // il faut redessiner
  let detruit = false;
  let lieuxSales = true;
  let bateauxSales = false;
  let missionsSales = false;
  let anneau: Parameters<MapView['setRing']>[0] = null;
  let fantome: Parameters<MapView['setGhost']>[0] = null;
  let aideSale = false;
  let modeGrille: 'auto' | boolean = 'auto';
  const rects: Rect[] = [];
  const batSales = new Set<number>();
  let batTous = false;
  let gardesSales = false;
  let versionRaid = 0;

  const ecouteurs: { [K in keyof MapViewEvents]?: Set<(p: MapViewEvents[K]) => void> } = {};
  const emettre = <K extends keyof MapViewEvents>(ev: K, p: MapViewEvents[K]) => {
    const l = ecouteurs[ev] as Set<(p: MapViewEvents[K]) => void> | undefined;
    if (l) for (const f of l) f(p);
  };

  /** Ajoute un rectangle à rafraîchir, en fusionnant ceux qui se touchent. */
  const salir = (r: Rect) => {
    let a: Rect = {
      x0: Math.max(0, Math.floor(r.x0)), y0: Math.max(0, Math.floor(r.y0)),
      x1: Math.min(N - 1, Math.floor(r.x1)), y1: Math.min(N - 1, Math.floor(r.y1)),
    };
    if (a.x1 < a.x0 || a.y1 < a.y0) return;
    const proches = (b: Rect) => a.x0 <= b.x1 + 8 && b.x0 <= a.x1 + 8 && a.y0 <= b.y1 + 8 && b.y0 <= a.y1 + 8;
    const union = (b: Rect): Rect => ({
      x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1),
    });
    for (let i = 0; i < rects.length;) {
      if (proches(rects[i]!)) {
        a = union(rects[i]!);
        rects.splice(i, 1);
        i = 0;
      } else i++;
    }
    while (rects.length >= 12) a = union(rects.pop()!);
    rects.push(a);
  };

  const appliquerChangements = () => {
    if (gardesSales && sim && state && batiments) {
      batiments.poster(state, (sim as Partial<GameSim>).enceintes?.() ?? []);
      gardesSales = false;
      batTous = true;
    }
    // Les bâtiments d'abord : une porte de rempart change les raccords de route autour d'elle.
    if (state && batiments && (batTous || batSales.size)) {
      for (const t of batiments.casesDe(state, batSales)) {
        const x = t % N, y = Math.floor(t / N);
        salir({ x0: x, y0: y, x1: x, y1: y });
      }
      batiments.tout(state, donnees.ravagees);
      batTous = false;
      batSales.clear();
      lieuxSales = true;
    }
    if (rects.length) {
      for (const r of rects) {
        const t = donnees.rafraichir(r);
        sEtat.update(t.y0 * N, (t.y1 + 1) * N);
        sBrume.update(t.y0 * N, (t.y1 + 1) * N);
        mini.salir(t);
      }
      rects.length = 0;
      if (donnees.versionRaid !== versionRaid) {
        versionRaid = donnees.versionRaid;
        batTous = true; // fumées, à l'image suivante
      }
      lieuxSales = true; // des lieux ont pu être découverts
      salete = true;
    }
    if (lieuxSales) {
      remplirLieux(cLieux, world, state, decor, art);
      etiquettes.salir();
      lieuxSales = false;
      salete = true;
    }
    if (bateauxSales && sim) {
      bateaux.charger(sim.seaRoutes());
      bateauxSales = false;
      salete = true;
    }
    if ((missionsSales || troupes.aRelire(performance.now())) && sim) {
      // Facultatif : la fausse partie du test de charge n'a pas d'armée.
      troupes.relire((sim as Partial<GameSim>).missions?.() ?? [], performance.now());
      missionsSales = false;
      salete = true;
    }
    if (aideSale) {
      let n = 0;
      if (anneau) cAide.ecrire(n++, anneau.x + 0.5, anneau.y + 0.5, anneau.radius * 2 + 1, 0, 0, 0, -1, 1, GENRE.anneau, 0, anneau.color);
      if (fantome) {
        const x = (fantome.tile % N) + 0.5, y = Math.floor(fantome.tile / N) + 0.5;
        cAide.ecrire(n++, x, y, 1, 0, 0, 0, -1, 1, GENRE.carre, 0, fantome.valid ? 0x6fe06a : 0xf0503c);
        const im = batiments?.image(fantome.type);
        if (im) cAide.ecrire(n++, x, y + 0.5, 0.92, 14, 14, 0, im.cellule, im.images, GENRE.lieu, 0, im.couleur, 0.82);
      }
      cAide.valider(n);
      aideSale = false;
      salete = true;
    }
  };

  // ── Caméra et gestes ────────────────────────────────────────────────────
  const cam = new CameraCarte();
  const cadre = { gauche: 0, haut: 0 };
  let tailleSale = true;
  const redimensionner = () => {
    tailleSale = false;
    const l = container.clientWidth, h = container.clientHeight;
    if (!l || !h) return;
    dpr = lireDpr() * qualite;
    if (l !== cam.largeur || h !== cam.hauteur || renderer.resolution !== dpr) {
      renderer.resize(l, h, dpr);
      cam.taille(l, h);
    }
    salete = true;
  };
  const mesurerCadre = () => {
    const r = canvas.getBoundingClientRect();
    cadre.gauche = r.left;
    cadre.haut = r.top;
  };
  const versCase = (clientX: number, clientY: number, borne: boolean) => {
    mesurerCadre();
    const v = cam.vue;
    let x = Math.floor(v.x + (clientX - cadre.gauche - cam.largeur / 2) / v.zoom);
    let y = Math.floor(v.y + (clientY - cadre.haut - cam.hauteur / 2) / v.zoom);
    if (borne) {
      x = Math.max(0, Math.min(N - 1, x));
      y = Math.max(0, Math.min(N - 1, y));
    } else if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { x, y, tile: y * N + x };
  };
  const gestes = brancherGestes(canvas, cam, versCase, emettre);
  const observateur = new ResizeObserver(() => { tailleSale = true; });
  observateur.observe(container);

  // ── Boucle ──────────────────────────────────────────────────────────────
  // Filet de sécurité pour les appareils faibles : si l'image reste lente alors
  // que le JavaScript est léger, on réduit la résolution interne (jamais sous 1).
  let qualite = 1;
  let lentes = 0;
  const tactile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  let precedent = performance.now();
  let debutTemps = precedent;
  let dernierRendu = 0;
  let derniereActivite = precedent;
  let versionVue = -1;
  let fps = 60;
  /** Coût JavaScript des 60 dernières images dessinées ; stats() en donne la médiane. */
  const couts = new Float32Array(60);
  let nCouts = 0;
  let dernierAppels = 0;
  let boucleId = 0;

  const boucle = (maintenant: number) => {
    boucleId = requestAnimationFrame(boucle);
    const debut = performance.now();
    const brut = maintenant - precedent;
    precedent = maintenant;
    // Temps réel écoulé, même à bas débit ; plafonné pour un retour d'onglet caché.
    const dt = Math.min(0.5, Math.max(0, brut / 1000));
    if (brut > 0 && brut < 1000) fps += (1000 / Math.max(brut, 1) - fps) * Math.min(1, brut / 700);

    if (lireDpr() * qualite !== dpr) tailleSale = true;
    if (tailleSale) redimensionner();
    gestes.avancer(dt);
    cam.avancer(dt);
    appliquerChangements();

    // Le quadrillage apparaît et s'efface en douceur, pendant l'achat ou la construction.
    const grilleVoulue = modeGrille === 'auto'
      ? gestes.mode === 'paint' || fantome !== null || uCalques.some((c) => c[3]! > 0) ? 1 : 0
      : modeGrille ? 1 : 0;
    const g = u.uGrille as number;
    if (g !== grilleVoulue) {
      u.uGrille = Math.abs(grilleVoulue - g) < 0.02 ? grilleVoulue : g + (grilleVoulue - g) * (1 - Math.exp(-dt * 12));
      salete = true;
    }

    const bouge = cam.version !== versionVue;
    if (bouge || gestes.actif || cam.enMouvement) derniereActivite = maintenant;
    // Au repos, seules les animations tournent : 30 images/s suffisent sur téléphone (batterie).
    const repos = maintenant - derniereActivite > 600;
    const doitAnimer = animations && (!repos || !tactile || maintenant - dernierRendu > 30);
    if ((salete || bouge || doitAnimer) && !renderer.context.isLost) {
      versionVue = cam.version;
      salete = false;
      const v = cam.vue;
      const c = u.uCam as Float32Array;
      c[0] = v.x; c[1] = v.y; c[2] = v.zoom * dpr; c[3] = v.zoom;
      const vue = u.uVue as Float32Array;
      vue[0] = canvas.width; vue[1] = canvas.height;
      const temps = ((maintenant - debutTemps) / 1000) % 3600;
      if (animations) u.uTemps = temps;
      u.uDpr = dpr;
      const mode = u.uMode as Float32Array;
      mode[0] = state ? 1 : 0;
      mode[1] = lisse(1.4, 2.6, v.zoom * Math.sqrt(dpr));
      mode[2] = animations ? 1 : 0;
      mode[3] = state ? 1 : 0;
      if (bateaux.presents) bateaux.avancer(u.uTemps as number, state?.tileFlags ?? null);
      if (troupes.presentes) troupes.avancer(debut);
      if (animations) trafic.avancer(Math.min(0.5, (maintenant - dernierRendu) / 1000), state?.tileFlags ?? null, v, cam.largeur, cam.hauteur);
      dernierRendu = maintenant;
      motifs.avancer(v, cam.largeur, cam.hauteur);
      etiquettes.avancer(cam, state);
      appels = 0;
      renderer.render({ container: scene });
      dernierAppels = appels;
      const cout = performance.now() - debut;
      couts[nCouts++ % couts.length] = cout;

      if (!repos && brut < 250) {
        lentes = brut > 30 && cout < 12 ? lentes + 1 : Math.max(0, lentes - 2);
        if (lentes > 75 && lireDpr() * qualite > 1.01) {
          qualite = Math.max(1 / lireDpr(), qualite * 0.75);
          lentes = 0;
        }
      }
    }
    if (bouge) emettre('cameraChanged', { x: cam.vue.x, y: cam.vue.y, zoom: cam.vue.zoom });
  };

  redimensionner();
  cam.placer(N / 2, N / 2, cam.zoomMin);
  appliquerChangements();
  boucleId = requestAnimationFrame((t) => {
    precedent = debutTemps = t;
    boucle(t);
  });

  let batiChargeMs = -1;
  /**
   * Images du royaume, à partir du premier attach(), par lots minuscules
   * glissés entre les images : d'abord ce qui est à l'écran, puis le reste de
   * ce que la partie contient, puis, dans les temps morts, tous les bâtiments
   * au stade 1 et la palissade, pour que rien ne tarde à la pose.
   */
  const existantes = new Set(art.keys());
  /** Une clé et ses images d'animation ; 'w.<n>' : un niveau de rempart entier et les gardes. */
  const suites = new Map<string, string[]>();
  const suite = (cle: string): string[] => {
    let out = suites.get(cle);
    if (out) return out;
    if (/^w\.[123]$/.test(cle)) out = [...existantes].filter((k) => k.startsWith(cle + '.') || k.startsWith('w.garde.'));
    else {
      out = existantes.has(cle) ? [cle] : [];
      for (let i = 0; existantes.has(`${cle}.${i}`); i++) out.push(`${cle}.${i}`);
    }
    suites.set(cle, out);
    return out;
  };
  /** Images par lot : 3 tiennent dans une image d'écran, même sur un téléphone lent. Si c'est l'affichage qui freine, on groupe davantage. */
  let LOT = 3;
  const image1 = () => new Promise<void>((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));
  const tempsMort = () => new Promise<void>((ok) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => ok(), { timeout: 250 });
    else setTimeout(ok, 60);
  });
  let batiOccupe = false;
  let lots = 0;
  let dernierLot = 0;
  let derniereReprise = 0;
  /** Demandes en attente : ce que la partie contient, et ce qui peut attendre. */
  const voulues = new Set<string>();
  const plusTard = new Set<string>();
  const enAttente = (c: string) => suite(c).some((k) => !bati.prete(k));
  const completerBati = async () => {
    if (batiOccupe) return;
    batiOccupe = true;
    try {
      await image1(); // la carte s'affiche d'abord
      await image1();
      const debut = performance.now();
      while (!detruit && (voulues.size || plusTard.size)) {
        if (renderer.context.isLost) { await tempsMort(); continue; }
        const v = cam.vue;
        const l = cam.largeur / v.zoom / 2 + 1, h = cam.hauteur / v.zoom / 2 + 1;
        const ecran = state && batiments ? batiments.clesVisibles(state, v.x - l, v.y - h, v.x + l, v.y + h).filter(enAttente) : [];
        const file = ecran.length ? ecran : voulues.size ? [...voulues] : [...plusTard];
        if (!ecran.length && batiChargeMs < 0) {
          batiChargeMs = performance.now() - debut;
          derniereReprise = 0; // montrer tout de suite les derniers
        }
        const maintenant = performance.now();
        LOT = ecran.length && maintenant - dernierLot > 160 && lots > 1 ? Math.min(7, LOT + 1) : Math.max(3, LOT - 1);
        dernierLot = maintenant;
        const lot: string[] = [];
        for (const c of file) {
          const reste = suite(c).filter((k) => !bati.prete(k));
          if (reste.length <= LOT - lot.length || !lot.length) lot.push(...reste.slice(0, LOT));
          if (!enAttente(c) || reste.length === 0) { voulues.delete(c); plusTard.delete(c); }
          if (lot.length >= LOT) break;
        }
        if (lot.length) {
          await bati.ajouter(lot);
          if (detruit) return bati.detruire();
          // Une image impossible à dessiner ne doit pas être redemandée sans fin.
          for (const k of lot) if (!bati.prete(k)) { existantes.delete(k); suites.clear(); }
          // Réécrire les bâtiments coûte ~1 ms : au plus 5 fois par seconde pendant le chargement.
          lots++;
          if (performance.now() - derniereReprise > (ecran.length ? 200 : 1000)) {
            derniereReprise = performance.now();
            batiments?.oublierImages();
            batTous = true;
            aideSale = fantome !== null || aideSale;
          }
        }
        // Rendre la main entre deux lots : le navigateur dessine ou répond au doigt s'il en a besoin.
        await (ecran.length || voulues.size ? new Promise<void>((ok) => setTimeout(ok, 0)) : tempsMort());
      }
    } finally {
      batiOccupe = false;
      batiments?.oublierImages();
      batTous = true;
    }
  };
  const lancerBati = () => { completerBati().catch((e: unknown) => console.error('Images des bâtiments indisponibles', e)); };
  /** Appelé par le rendu des bâtiments quand il lui faut une image pas encore dessinée. */
  const reclamer = (cle: string): boolean => {
    if (!suite(cle).length) return false;
    if (enAttente(cle)) { voulues.add(cle); lancerBati(); }
    return true;
  };
  // Les textures d'images n'ont pas de copie côté processeur : on les redessine si le contexte revient.
  canvas.addEventListener('webglcontextrestored', () => {
    void decor.ajouter(decor.vider()).then(() => { lieuxSales = true; });
    for (const k of bati.vider()) voulues.add(k.replace(/\.\d+$/, (m) => (k.startsWith('b.') ? '' : m)));
    batiments?.oublierImages();
    batTous = true;
    lancerBati();
  });
  surProgres(1);

  const vuePublique: MapView = {
    attach(s: GameSim) {
      for (const f of desabonner) f();
      sim = s;
      state = s.state;
      batiments = new RenduBatiments(cBatiments, bati, s, reclamer);
      const bat = batiments;
      voulues.add('x.fumee');
      plusTard.add('w.1');
      for (const k of existantes) if (/^b\.[^@.]+$/.test(k)) plusTard.add(k);
      lancerBati();
      donnees.estPorte = (tile) => bat.estPorte(s.state, tile);
      batTous = true;
      gardesSales = true;
      bateauxSales = true;
      missionsSales = true;
      lieuxSales = true;
      donnees.attacher(state);
      mini.attacher(state);
      sEtat.update();
      sBrume.update();
      rects.length = 0;
      /** La zone d'un lieu gardé change quand il est soumis. */
      const salirZone = (id: number) => {
        const l = world.sites[id];
        if (!l) return;
        const r = Math.ceil(l.guardRadius) + 1;
        salir({ x0: l.x - r, y0: l.y - r, x1: l.x + r, y1: l.y + r });
      };
      desabonner = [
        s.on('tilesChanged', salir),
        s.on('buildingsChanged', ({ ids }) => { for (const i of ids) batSales.add(i); }),
        s.on('siteChanged', ({ siteId, state: e }) => {
          lieuxSales = true;
          if (e >= SiteState.Acquis && (world.sites[siteId]?.guardRadius ?? 0) > 0) salirZone(siteId);
        }),
        s.on('sitesAdded', ({ siteIds }) => { lieuxSales = true; siteIds.forEach(salirZone); }),
        s.on('villageGrew', () => { lieuxSales = true; }),
        s.on('seaRoutesChanged', () => { bateauxSales = true; }),
        s.on('missionsChanged', () => { missionsSales = true; }),
        s.on('enceintesChanged', () => { gardesSales = true; }),
        s.on('armyChanged', () => { gardesSales = true; }),
      ];
      cam.aller(world.startX + 0.5, world.startY + 0.5, 30, false);
      salete = true;
    },
    destroy() {
      if (detruit) return;
      detruit = true;
      cancelAnimationFrame(boucleId);
      observateur.disconnect();
      gestes.detruire();
      for (const f of desabonner) f();
      for (const c of couches) c.detruire();
      terrain.destroy();
      voile.destroy();
      motifs.detruire();
      etiquettes.detruire();
      geoTerrain.destroy(true);
      for (const t of [sLointain, sFixe, sEtat, sBrume, sCalques, sBruit, sSols]) t.destroy();
      decor.detruire();
      bati.detruire();
      scene.destroy();
      canvas.remove();
      renderer.destroy();
    },
    resize() { tailleSale = true; },
    get camera(): Camera { return cam.vue; },
    setCamera(x, y, zoom, animate = false) { cam.aller(x, y, zoom ?? cam.vue.zoom, animate); },
    screenToTile: (x, y) => versCase(x, y, false),
    tileToScreen(x, y) {
      mesurerCadre();
      const v = cam.vue;
      return {
        x: cadre.gauche + cam.largeur / 2 + (x - v.x) * v.zoom,
        y: cadre.haut + cam.hauteur / 2 + (y - v.y) * v.zoom,
      };
    },
    setDragMode(mode: DragMode) { gestes.mode = mode; },
    setOverlay(layer, tiles, color = 0xffffff, alpha = 0.45) {
      if (!(layer >= 0 && layer < 4)) return;
      const lignes = donnees.calque(layer, tiles);
      if (lignes) sCalques.update(lignes[0] * N, (lignes[1] + 1) * N);
      uCalques[layer]!.set([(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, tiles && tiles.length ? alpha : 0]);
      salete = true;
    },
    setRing(r) { anneau = r; aideSale = true; },
    setGhost(g) { fantome = g; aideSale = true; },
    drawMinimap(cible) { mini.dessiner(cible, cam); },
    minimapToTile(cible, clientX, clientY) {
      const r = cible.getBoundingClientRect();
      const c = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v * N)));
      return { x: c((clientX - r.left) / r.width), y: c((clientY - r.top) / r.height) };
    },
    on(ev, fn) {
      const l = ((ecouteurs[ev] as Set<typeof fn> | undefined) ??= new Set()) as Set<typeof fn>;
      (ecouteurs as Record<string, unknown>)[ev] = l;
      l.add(fn);
      return () => { l.delete(fn); };
    },
    stats: () => ({ fps, drawCalls: dernierAppels, frameMs: couts.slice(0, Math.min(nCouts, couts.length)).sort()[Math.min(nCouts, couts.length) >> 1] ?? 0 }),
    setLabels(f) { etiquettes.definir(f); salete = true; },
    setGrid(m) { modeGrille = m; salete = true; },
    setAnimations(on) { animations = on; salete = true; },
  };
  mesures.set(vuePublique, () => ({ motifs: motifs.soumis, batiChargeMs }));
  return vuePublique;
}
