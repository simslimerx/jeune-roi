/**
 * Visionneuse de carte (étape 1). Paramètres d'URL :
 *   ?seed=123  graine      ?dev  monde factice      ?perf  test de charge automatique
 *   ?partie    vraie partie (moteur du jeu, en triche) avec une garnison en marche
 */
import { ART } from './art';
import { SiteKind, WORLD_PRESETS, type GenProgress, type MapView, type WorldConfig, type WorldData } from './contracts';
import { createMapView, mesuresDe } from './map/view';
import { creerPartieFactice, type PartieFactice } from './map/view/partieFactice';
import { TEXTES } from './map/view/textes.fr';

interface Mesure { niveau: string; zoom: number; fps: number; frameMs: number; drawCalls: number }

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

$('titre').textContent = TEXTES.titre;
$('version').textContent = `v${__APP_VERSION__} (${__APP_COMMIT__})`;
$('etiquette-graine').textContent = TEXTES.graine;
$('nouvelle').textContent = TEXTES.nouvelleCarte;
$('charge').textContent = TEXTES.testCharge;
$('fermer').textContent = TEXTES.fermer;
$('mini').setAttribute('aria-label', TEXTES.miniCarte);

const champ = $<HTMLInputElement>('graine');
const saisie = Number.parseInt(params.get('seed') ?? '', 10);
const graine = Number.isFinite(saisie) ? saisie >>> 0 : Math.floor(Math.random() * 1e6);
champ.value = String(graine);

function ouvrir(seed: number): void {
  const p = new URLSearchParams(location.search);
  p.set('seed', String(seed >>> 0));
  p.delete('perf');
  location.search = p.toString().replace(/=(?=&|$)/g, '');
}
$<HTMLFormElement>('barre').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = Number.parseInt(champ.value, 10);
  // Même graine qu'à l'écran : le joueur veut une autre carte.
  ouvrir(Number.isFinite(n) && n >>> 0 !== graine ? n : Math.floor(Math.random() * 1e6));
});

function progression(ratio: number, texte: string): void {
  $('jauge').style.transform = `scaleX(${Math.min(1, Math.max(0, ratio))})`;
  $('etape').textContent = texte;
}

async function generer(): Promise<WorldData> {
  const config: WorldConfig = { seed: graine, ...WORLD_PRESETS.normal };
  if (params.has('dev')) {
    const { mondeFactice } = await import('./map/view/devWorld');
    return mondeFactice(config);
  }
  const { generateWorldAsync } = await import('./map/gen');
  return generateWorldAsync(config, (p: GenProgress) => progression(p.ratio * 0.8, TEXTES.etapes[p.step] ?? TEXTES.generation));
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Charge les conditions cibles puis fait défiler la carte à trois zooms. */
async function testDeCharge(vue: MapView, monde: WorldData, partie: PartieFactice): Promise<Mesure[]> {
  const mesures: Mesure[] = [];
  const zoomLoin = Math.min(innerWidth, innerHeight) / monde.size;
  for (const [niveau, zoom] of [['loin', zoomLoin], ['moyen', 12], ['pres', 48]] as const) {
    vue.setCamera(monde.startX, monde.startY, zoom);
    await pause(300);
    const t0 = performance.now();
    // Défilement continu : huit autour du château, à vitesse d'écran constante.
    await new Promise<void>((fin) => {
      const image = () => {
        const t = (performance.now() - t0) / 1000;
        if (t > 2.6) return fin();
        const a = 420 / zoom;
        vue.setCamera(monde.startX + Math.sin(t * 2.4) * a, monde.startY + Math.sin(t * 4.8) * a * 0.5, zoom * (1 + 0.04 * Math.sin(t * 3)));
        requestAnimationFrame(image);
      };
      image();
    });
    const s = vue.stats();
    mesures.push({ niveau, zoom, fps: s.fps, frameMs: s.frameMs, drawCalls: s.drawCalls });
  }
  vue.setCamera(monde.startX, monde.startY, 30, true);
  return mesures;
}

async function demarrer(): Promise<void> {
  progression(0.02, TEXTES.generation);
  const t0 = performance.now();
  const monde = await generer();
  const generation = performance.now() - t0;
  progression(0.8, TEXTES.images);
  await pause(0);
  const t1 = performance.now();
  const vue = await createMapView($('carte'), monde, ART, (r) => progression(0.8 + r * 0.2, TEXTES.images));
  // Noms provisoires : l'interface fournira les vrais.
  vue.setLabels((s) => ({
    nom: TEXTES.lieux[s.kind],
    ...(s.kind === SiteKind.Village ? {} : { niveau: s.tier }),
    ...(s.realm >= 0 ? { couleur: ART.realmColor(s.realm) } : {}),
  }));
  const creation = performance.now() - t1;
  progression(1, '');
  $('chargement').hidden = true;
  $('interface').hidden = false;

  // Mini-carte.
  const mini = $<HTMLCanvasElement>('mini');
  const redessiner = () => {
    const d = Math.min(2, devicePixelRatio || 1);
    const l = Math.round(mini.clientWidth * d);
    if (mini.width !== l) mini.width = mini.height = l;
    vue.drawMinimap(mini);
  };
  let miniSale = true;
  vue.on('cameraChanged', () => { miniSale = true; });
  addEventListener('resize', () => { miniSale = true; });
  const viser = (e: PointerEvent) => {
    const c = vue.minimapToTile(mini, e.clientX, e.clientY);
    vue.setCamera(c.x, c.y);
  };
  mini.addEventListener('pointerdown', (e) => { mini.setPointerCapture(e.pointerId); viser(e); });
  mini.addEventListener('pointermove', (e) => { if (e.buttons) viser(e); });
  setInterval(() => { if (miniSale) { miniSale = false; redessiner(); } }, 80);
  setInterval(() => { $('ips').textContent = `${Math.round(vue.stats().fps)} ${TEXTES.ips}`; }, 500);

  // Test de charge.
  let partie: PartieFactice | null = null;
  const preparer = () => {
    if (!partie) {
      partie = creerPartieFactice(monde, ART);
      vue.attach(partie.sim);
      miniSale = true;
    }
    return partie;
  };
  const bouton = $<HTMLButtonElement>('charge');
  const lancer = async () => {
    bouton.disabled = true;
    bouton.textContent = TEXTES.testEnCours;
    $('resultat').hidden = true;
    const p = preparer();
    await pause(400);
    const mesures = await testDeCharge(vue, monde, p);
    const lignes = [
      TEXTES.conditions(p.cases, p.batiments),
      ...mesures.map((m) => TEXTES.ligne(TEXTES.niveaux[m.niveau as 'loin'], m.fps, m.frameMs, m.drawCalls)),
      TEXTES.ecran(innerWidth, innerHeight, devicePixelRatio || 1),
    ];
    $('resultat-titre').textContent = TEXTES.resultat;
    $('resultat-lignes').replaceChildren(...lignes.map((l) => Object.assign(document.createElement('p'), { textContent: l })));
    $('resultat').hidden = false;
    bouton.disabled = false;
    bouton.textContent = TEXTES.testCharge;
    return mesures;
  };
  bouton.addEventListener('click', () => void lancer());
  $('fermer').addEventListener('click', () => { $('resultat').hidden = true; });

  // Accès pour tests/map-view.perf.mjs.
  const outils = { mesuresDe, vue, monde, preparer, lancer, generation, creation, mesures: null as Mesure[] | null };
  (window as unknown as { visionneuse: typeof outils }).visionneuse = outils;
  if (params.has('partie')) {
    const { creerPartieVraie } = await import('./map/view/partieVraie');
    const vraie = creerPartieVraie(monde);
    vue.attach(vraie.sim);
    miniSale = true;
    vraie.vitesse = 5;
    vraie.envoyer();
    (window as unknown as { partieVraie: typeof vraie }).partieVraie = vraie;
  }
  if (params.has('perf')) outils.mesures = await lancer();
}

demarrer().catch((e: unknown) => {
  console.error(e);
  $('chargement').hidden = false;
  progression(0, `${TEXTES.erreur} ${e instanceof Error ? e.message : ''}`);
});
