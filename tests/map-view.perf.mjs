/**
 * Mesure du rendu de carte dans Chromium headless.
 *   node tests/map-view.perf.mjs [http://localhost:5181/jeune-roi/carte.html] [paramètres d'URL]
 * Ex. : node tests/map-view.perf.mjs http://localhost:5181/jeune-roi/carte.html "seed=7"
 *
 * Le rendu y est LOGICIEL (SwiftShader) : les images/s n'ont rien à voir avec
 * un vrai GPU. Le chiffre utile est `js` : coût JavaScript par image.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright est installé globalement : require suit NODE_PATH, pas import.
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:5181/jeune-roi/carte.html';
const extra = process.argv[3] ?? 'seed=7';
const dossier = process.env.CAPTURES ?? '/tmp/claude-0/s/863575754736/scratchpad/view3/';
mkdirSync(dossier, { recursive: true });

const PROFILS = [
  { nom: 'pc', viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false },
  { nom: 'tel', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
];
const SEUIL_JS = 2;

const navigateur = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let echec = false;

for (const p of PROFILS) {
  const page = await navigateur.newPage({ viewport: p.viewport, hasTouch: p.hasTouch, isMobile: p.isMobile, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') { console.log(`  [${m.type()}]`, m.text()); if (m.type() === 'error') echec = true; }
  });
  page.on('pageerror', (e) => { console.log('  [exception]', e.message); echec = true; });

  // Durée de chaque image côté JavaScript (toute la page : carte, étiquettes, test).
  await page.addInitScript(() => {
    const natif = window.requestAnimationFrame.bind(window);
    window.durees = [];
    window.requestAnimationFrame = (f) => natif((t) => { const d = performance.now(); f(t); window.durees.push(performance.now() - d); });
  });

  // Visionneuse, sans brouillard, à trois zooms.
  await page.goto(`${base}?${extra}`);
  await page.waitForFunction(() => window.visionneuse, null, { timeout: 120_000 });
  const debut = await page.evaluate(() => ({ generation: window.visionneuse.generation, creation: window.visionneuse.creation }));
  console.log(`\n== ${p.nom} ${p.viewport.width}x${p.viewport.height} : génération ${debut.generation.toFixed(0)} ms, création de la vue ${debut.creation.toFixed(0)} ms`);
  for (const [nom, zoom] of [['loin', 0], ['region', 4], ['moyen', 16], ['pres', 44]]) {
    await page.evaluate((z) => { const { vue, monde } = window.visionneuse; vue.setCamera(monde.startX, monde.startY, z); }, zoom);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${dossier}${p.nom}-visionneuse-${nom}.png` });
  }

  // Semis de motifs : la vue qui en soumet le plus.
  const semis = await page.evaluate(async () => {
    const { vue, monde } = window.visionneuse;
    vue.setCamera(monde.startX, monde.startY, 16);
    await new Promise((r) => setTimeout(r, 2500));
    return { n: window.visionneuse.mesuresDe(vue).motifs, js: vue.stats().frameMs };
  });
  console.log(`  semis : ${semis.n} cases de motifs soumises au zoom 16, js ${semis.js.toFixed(2)} ms`);

  // Conditions cibles, test automatique avec défilement.
  await page.goto(`${base}?${extra}&perf`);
  await page.waitForFunction(() => window.visionneuse?.mesures, null, { timeout: 180_000 });
  const pendant = await page.evaluate(() => window.visionneuse.mesures.map((m) => m.frameMs.toFixed(2)).join(' / '));
  console.log(`  js pendant le chargement des images : ${pendant} ms`);
  // Régime établi : on recommence quand tous les bâtiments sont dessinés.
  await page.waitForTimeout(25_000);
  await page.evaluate(async () => { window.durees.length = 0; window.visionneuse.mesures = await window.visionneuse.lancer(); });
  const mesures = await page.evaluate(() => window.visionneuse.mesures);
  for (const m of mesures) {
    console.log(`  ${m.niveau.padEnd(6)} zoom ${m.zoom.toFixed(2).padStart(5)} : ${m.fps.toFixed(1).padStart(5)} img/s (logiciel), js ${m.frameMs.toFixed(2)} ms, ${m.drawCalls} dessins`);
    if (m.frameMs >= SEUIL_JS) { console.log(`    au-dessus de la cible de ${SEUIL_JS} ms`); echec = true; }
  }
  const cent = await page.evaluate(() => {
    const l = window.durees.filter((d) => d > 0.05).sort((a, b) => a - b);
    return { p95: l[Math.floor(l.length * 0.95)], max: l[l.length - 1] };
  });
  console.log(`  js sur tout le test : 95e centile ${cent.p95.toFixed(2)} ms, pire image ${cent.max.toFixed(1)} ms en régime établi`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${dossier}${p.nom}-resultat.png` });
  await page.evaluate(() => { document.getElementById('resultat').hidden = true; });
  for (const [nom, zoom] of [['loin', 0], ['region', 4], ['moyen', 16], ['pres', 44]]) {
    await page.evaluate((z) => { const { vue, monde } = window.visionneuse; vue.setCamera(monde.startX, monde.startY, z); }, zoom);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${dossier}${p.nom}-charge-${nom}.png` });
  }

  // Coût des mises à jour : achat d'un lot, surbrillance de 10 000 cases, mini-carte.
  const maj = await page.evaluate(async () => {
    const { vue, monde, preparer } = window.visionneuse;
    const partie = preparer();
    const image = () => new Promise((r) => requestAnimationFrame(r));
    const mediane = (l) => l.sort((a, b) => a - b)[l.length >> 1];
    // Chronomètre chaque image : on enveloppe requestAnimationFrame, que la boucle rappelle à chaque tour.
    const natif = window.requestAnimationFrame;
    let durees = [];
    window.requestAnimationFrame = (f) => natif((t) => { const d = performance.now(); f(t); durees.push(performance.now() - d); });
    await image(); await image();
    const lots = [];
    for (let k = 0; k < 15; k++) {
      partie.acheter(monde.startX + 60 + k * 6, monde.startY - 90 + k * 8, 16); // 33 × 33 cases
      durees = [];
      await image(); await image();
      lots.push(Math.max(...durees));
    }
    window.requestAnimationFrame = natif;
    const cases = [];
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) cases.push((monde.startY - 50 + y) * 700 + monde.startX - 50 + x);
    const calques = [];
    for (let k = 0; k < 15; k++) { const t = performance.now(); vue.setOverlay(0, cases, 0x66ccff, 0.4); calques.push(performance.now() - t); await image(); }
    const mini = document.createElement('canvas');
    mini.width = mini.height = 180;
    const minis = [];
    for (let k = 0; k < 15; k++) { const t = performance.now(); vue.drawMinimap(mini); minis.push(performance.now() - t); await image(); }
    return { achat: mediane(lots), calque10000: mediane(calques), miniCarte: mediane(minis) };
  });
  console.log(`  image qui suit un achat de 1 000 cases ${maj.achat.toFixed(2)} ms, surbrillance de 10 000 cases ${maj.calque10000.toFixed(2)} ms, mini-carte ${maj.miniCarte.toFixed(2)} ms`);

  // Aides : calques, cercle, fantôme.
  await page.evaluate(() => {
    const { vue, monde } = window.visionneuse;
    const c = (x, y) => (monde.startY + y) * 700 + monde.startX + x;
    const carre = (x, y, n) => Array.from({ length: n * n }, (_, i) => c(x + (i % n), y + Math.floor(i / n)));
    vue.setOverlay(0, carre(-8, -8, 5), 0x66ccff, 0.4);
    vue.setOverlay(1, carre(-6, -6, 5), 0xff5533, 0.4);
    vue.setRing({ x: monde.startX, y: monde.startY, radius: 6, color: 0xffd75a });
    vue.setGhost({ type: 1, tile: c(2, 2), valid: true });
    vue.setCamera(monde.startX, monde.startY, 26);
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dossier}${p.nom}-aides.png` });
  await page.close();
}
await navigateur.close();
console.log(`\nCaptures : ${dossier}`);
process.exit(echec ? 1 : 0);
