/**
 * Parcours réel du jeu dans Chromium, en profil téléphone (tactile) puis PC.
 *   node tests/ui-parcours.mjs [tel|pc] [base|guerre]
 * Compile le jeu hors du dépôt, le sert sous /jeune-roi/, joue, et photographie
 * chaque écran. S'arrête (code 1) à la première erreur de console ou étape manquée.
 * `base` : cases, bâtiments, sauvegardes, routes... `guerre` : armée, missions, batailles, raids, couronnement, Ères.
 *   CAPTURES=<dossier>  CAPTURES_GUERRE=<dossier>  PORT=<port>  DIST=<dossier déjà compilé>
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(fileURLToPath(import.meta.url), '../..');
const CAPTURES = process.env.CAPTURES ?? '/tmp/claude-0/s/863575754736/scratchpad/ui';
const CAPTURES_GUERRE = process.env.CAPTURES_GUERRE ?? '/tmp/claude-0/s/863575754736/scratchpad/ui2';
const PORT = Number(process.env.PORT ?? 5184);
const BASE = '/jeune-roi/';
/** Carte dont la première forêt se voit depuis le château : le parcours reste court. */
const GRAINE = '16';
for (const d of [CAPTURES, CAPTURES_GUERRE]) mkdirSync(d, { recursive: true });

let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); } catch { playwright = createRequire(join(process.execPath, '../../lib/node_modules/'))('playwright'); }

let dist = process.env.DIST;
if (!dist) {
  dist = mkdtempSync(join(tmpdir(), 'jeune-roi-dist-'));
  execFileSync(process.execPath, [join(RACINE, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: RACINE, stdio: 'inherit' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serveur = createServer((req, res) => {
  const chemin = new URL(req.url, 'http://x').pathname;
  const f = join(dist, chemin.startsWith(BASE) ? chemin.slice(BASE.length) || 'index.html' : '???');
  if (!f.startsWith(dist) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
  res.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(PORT, ok));
const URL_JEU = `http://localhost:${PORT}${BASE}`;

const PROFILS = {
  tel: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  pc: { viewport: { width: 1280, height: 800 } },
};
const nav = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

class Echec extends Error {}
const exiger = (vrai, quoi) => { if (!vrai) throw new Echec(quoi); };

async function ouvrir(profil, dossier) {
  const tactile = profil === 'tel';
  const ctx = await nav.newContext({ ...PROFILS[profil], acceptDownloads: true, locale: 'fr-FR' });
  // Hasard rejouable : même carte à chaque passage, sans toucher au parcours.
  await ctx.addInitScript(() => { let s = 20261223; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  p.on('pageerror', (e) => erreurs.push(e.message));
  const cdp = tactile ? await ctx.newCDPSession(p) : null;
  let n = 0;
  const etape = (t) => { exiger(!erreurs.length, `console : ${erreurs.join(' | ')}`); console.log(`  ${profil}  ${t}`); };
  const photo = async (nom) => { await p.waitForTimeout(350); await p.screenshot({ path: join(dossier, `${profil}-${String(++n).padStart(2, '0')}-${nom}.png`) }); };
  const appuyer = async (s) => { const l = p.locator(s).first(); await l.waitFor({ state: 'visible', timeout: 15000 }); await (tactile ? l.tap() : l.click()); };
  const point = (x, y) => p.evaluate(([a, b]) => window.jeuneRoi.vue.tileToScreen(a + 0.5, b + 0.5), [x, y]);
  const taper = async (x, y) => {
    const q = await point(x, y);
    const dessus = await p.evaluate(({ x: a, y: b }) => document.elementFromPoint(a, b)?.tagName, q);
    exiger(dessus === 'CANVAS', `la case ${x},${y} est cachée par ${dessus}`);
    if (tactile) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y);
    await p.waitForTimeout(300);
  };
  const glisser = async (a, b) => {
    const q = [await point(...a), await point(...b)];
    if (tactile) {
      const t = (type, z) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: z ? [z] : [] });
      await t('touchStart', q[0]);
      for (let k = 1; k <= 8; k++) { await t('touchMove', { x: q[0].x + ((q[1].x - q[0].x) * k) / 8, y: q[0].y + ((q[1].y - q[0].y) * k) / 8 }); await p.waitForTimeout(30); }
      await photo(`pendant-${a[2] ?? 'glisser'}`);
      await t('touchEnd');
    } else {
      await p.mouse.move(q[0].x, q[0].y); await p.mouse.down(); await p.mouse.move(q[1].x, q[1].y, { steps: 8 }); await p.mouse.up();
    }
    await p.waitForTimeout(400);
  };
  const etat = () => p.evaluate(() => {
    const { sim } = window.jeuneRoi, s = sim.state, b = s.buildings;
    return { or: s.gold, cases: s.ownedCount, temps: s.gameTime, rang: s.rank, recherches: sim.researchCount(),
      batiments: [...Array(b.count).keys()].filter((i) => b.type[i] !== 255).map((i) => `${sim.data.buildings[b.type[i]].id}@${b.tile[i]}:${b.level[i]}`) };
  });
  const depart = () => p.evaluate(() => [window.jeuneRoi.monde.startX, window.jeuneRoi.monde.startY]);
  const attendre = () => p.waitForFunction(() => !!window.jeuneRoi && document.querySelector('.ecran').hidden, null, { timeout: 120000 });
  /** Rien d'interactif ne sort de l'écran ni ne fait moins de 44 px. */
  const controler = async (ou) => {
    const mauvais = await p.evaluate(() => {
      const l = [];
      for (const e of document.querySelectorAll('button, input:not([hidden]), summary')) {
        const r = e.getBoundingClientRect();
        if (!r.width || e.closest('.cat-racine') || e.closest('.inter') || getComputedStyle(e).visibility === 'hidden') continue;
        const defile = e.closest('.puces-choix, .ressources');
        if (r.width < 43.5 || r.height < 43.5) l.push(`petit ${Math.round(r.width)}x${Math.round(r.height)} ${e.className} ${e.textContent.slice(0, 20)}`);
        if (!defile && (r.left < -1 || r.right > innerWidth + 1)) l.push(`déborde ${e.className} ${e.textContent.slice(0, 20)}`);
      }
      for (const e of document.querySelectorAll('.barre *, .onglets *, .bandeau *, .feuille-corps *, .page-corps *, .titre *, .branches *')) {
        if (e.closest('.cat-racine') || e.children.length || !e.textContent.trim()) continue;
        if (parseFloat(getComputedStyle(e).fontSize) < 13) l.push(`texte ${getComputedStyle(e).fontSize} ${e.textContent.slice(0, 20)}`);
        const r = e.getBoundingClientRect();
        if (r.width && r.right > innerWidth + 1 && !e.closest('.puces-choix, .ressources')) l.push(`texte coupé ${e.textContent.slice(0, 30)}`);
      }
      if (document.documentElement.scrollWidth > innerWidth) l.push('la page défile');
      return l;
    });
    exiger(!mauvais.length, `${ou} : ${mauvais.slice(0, 6).join(' ; ')}`);
  };

  return { tactile, ctx, p, etape, photo, appuyer, point, taper, glisser, etat, depart, attendre, controler };
}

async function jouer(profil) {
  const { tactile, ctx, p, etape, photo, appuyer, taper, glisser, etat, depart, attendre, controler } = await ouvrir(profil, CAPTURES);
  // 1. Titre, réglages, puis Jouer
  await p.goto(URL_JEU);
  await p.locator('.titre [data-action="jouer"]').waitFor();
  await photo('titre'); await controler('titre');
  await appuyer('[data-action="nouvelle"]');
  await photo('nouvelle-partie'); await controler('nouvelle partie');
  await appuyer('[data-preset="conquerant"]');
  exiger(await p.locator('[data-reglage="capitals"]').inputValue() === '14', 'préréglage Conquérant');
  await appuyer('[aria-label^="Moins : Capitales"]');
  exiger(await p.locator('[data-reglage="capitals"]').inputValue() === '13', 'bouton moins');
  await appuyer('[data-preset="normal"]');
  await p.locator('#champ-graine').fill(GRAINE);
  await appuyer('[data-action="jouer"]');
  await p.locator('.progression').waitFor();
  await p.waitForTimeout(500);
  await photo('generation');
  await attendre();
  await p.waitForTimeout(900);
  const debut = Date.now();
  etape('partie ouverte');
  await photo('depart'); await controler('départ');

  // 2. Première case, avec la bulle du tutoriel pour seul guide
  exiger(await p.locator('.bulle').isVisible(), 'bulle du tutoriel');
  const [sx, sy] = await depart();
  await taper(sx, sy - 2);
  await photo('premiere-case');
  exiger(/\d+ or/.test(await p.locator('.bandeau-prix').innerText()), 'prix visible avant de confirmer');
  await controler('bandeau');
  await appuyer('[data-action="acheter"]');
  exiger((await etat()).cases === 10, 'première case achetée');
  const sec = (Date.now() - debut) / 1000;
  exiger(sec < 30, `première case en ${sec} s`);
  etape(`première case achetée en ${sec.toFixed(1)} s`);

  // 3. Achat par zone, pinceau et « tout ici »
  await appuyer('[data-onglet="cases"]');
  await photo('achat-clic');
  await appuyer('[data-outil="zone"]');
  await glisser([sx - 2, sy - 3, 'zone'], [sx + 1, sy - 2]);
  await photo('achat-zone'); await controler('achat par zone');
  const avant = await etat();
  const vert = await p.locator('[data-action="acheter"]').isEnabled();
  exiger(vert, 'achat de zone possible');
  await appuyer('[data-action="acheter"]');
  await p.waitForTimeout(300);
  const apres = await etat();
  exiger(apres.cases >= avant.cases + 4, `zone achetée (${avant.cases} -> ${apres.cases})`);
  etape(`zone : ${apres.cases - avant.cases} cases`);
  await appuyer('[data-outil="pinceau"]');
  await glisser([sx + 3, sy, 'pinceau'], [sx + 4, sy + 2]);
  await photo('achat-pinceau'); await controler('pinceau');
  await appuyer('[data-outil="tout"]');
  await p.waitForTimeout(400);
  await photo('achat-tout');
  await appuyer('.outil-fermer');

  // 4. Un bûcheron : l'or de départ ne suffit pas forcément, on laisse tourner
  await appuyer('[data-onglet="batir"]');
  await photo('batir'); await controler('bâtir');
  await appuyer('[data-batiment="bucheron"]');
  await p.waitForTimeout(500);
  await photo('pose-bucheron');
  const bois = async () => p.evaluate(() => {
    const { outil } = window.jeuneRoi, { startX: x, startY: y } = window.jeuneRoi.monde;
    const l = outil.sansPlace ? outil.aAcheter : outil.valides;
    const d = (i) => Math.hypot((i % 700) - x, ((i / 700) | 0) - y);
    const i = [...l].sort((a, b) => d(a) - d(b))[0];
    return i === undefined ? null : { x: i % 700, y: (i / 700) | 0, acheter: outil.sansPlace };
  });
  let f = await bois();
  if (!f) {
    // Forêt hors de vue : on dézoome comme le ferait un joueur.
    const c = await p.evaluate(() => { const v = window.jeuneRoi.vue; v.setCamera(v.camera.x, v.camera.y, 16); return true; });
    exiger(c, 'dézoom');
    await p.waitForTimeout(900);
    f = await bois();
  }
  exiger(f, 'une forêt en vue');
  if (f.acheter) {
    await p.evaluate(([x, y]) => window.jeuneRoi.vue.setCamera(x + 0.5, y + 0.5, 26), [f.x, f.y]);
    await p.waitForTimeout(500);
    await taper(f.x, f.y);
    await photo('acheter-la-foret');
    // On attend que l'or suffise : c'est le jeu.
    await p.waitForFunction(() => { const b = document.querySelector('[data-action="acheter"]'); return b && !b.disabled && b.textContent === 'Acheter'; }, null, { timeout: 120000 });
    await appuyer('[data-action="acheter"]');
    await p.waitForTimeout(500);
  } else await taper(f.x, f.y);
  if (!(await etat()).batiments.some((b) => b.startsWith('bucheron'))) {
    await photo('bucheron-fantome');
    await p.waitForFunction(() => { const b = document.querySelector('[data-action="batir"]'); return b && !b.disabled; }, null, { timeout: 120000 });
    await appuyer('[data-action="batir"]');
  }
  await p.waitForTimeout(300);
  exiger((await etat()).batiments.some((b) => b.startsWith('bucheron')), 'bûcheron posé');
  etape('bûcheron posé');
  await photo('bucheron-pose');
  await appuyer('[data-action="terminer"]');
  await taper(f.x, f.y);
  await photo('fiche-bucheron'); await controler('fiche du bâtiment');
  await appuyer('.feuille-fermer');

  // 5. Une recherche
  await appuyer('[data-onglet="recherches"]');
  await photo('recherches'); await controler('recherches');
  await appuyer('[data-branche="agriculture"]');
  await p.waitForFunction(() => document.querySelector('[data-recherche]:not(.cher)'), null, { timeout: 180000 });
  await appuyer('[data-recherche]:not(.cher)');
  await p.waitForTimeout(300);
  exiger((await etat()).recherches === 1, 'recherche achetée');
  etape('recherche achetée');
  await photo('recherche-faite');

  // Les autres panneaux
  await appuyer('[data-onglet="royaume"]');
  await photo('royaume'); await controler('royaume');
  await appuyer('.feuille-fermer');
  await appuyer('[data-res="bois"]');
  await photo('ressource'); await controler('ressource');
  await appuyer('.feuille-fermer');
  await appuyer('.carte-objectifs');
  await photo('objectifs'); await controler('objectifs');
  await appuyer('[data-onglet="menu"]');
  await photo('menu'); await controler('menu');
  await appuyer('[data-menu="catalogue"]');
  await p.waitForTimeout(700);
  await photo('catalogue');
  await appuyer('.feuille-fermer');
  if (!(await p.locator('.minicarte').isVisible())) await appuyer('button[aria-label="Mini-carte"]');
  await p.waitForTimeout(500);
  await photo('mini-carte');
  await (tactile ? p.locator('.minicarte canvas').tap({ position: { x: 30, y: 40 } }) : p.locator('.minicarte canvas').click({ position: { x: 30, y: 40 } }));
  exiger(await p.evaluate(() => window.jeuneRoi.vue.camera.x < 200), 'la mini-carte déplace la vue');
  await appuyer('[aria-label="Retour au château"]');
  await p.waitForTimeout(900);

  // 6. Pause, onglet caché
  await appuyer('.jeton-pause');
  const t0 = (await etat()).temps;
  await p.waitForTimeout(900);
  exiger((await etat()).temps === t0, 'la pause arrête le temps');
  exiger(await p.locator('.ruban-pause').isVisible(), `ruban de pause : ${await p.evaluate(() => { const e = document.querySelector('.ruban-pause'), r = e.getBoundingClientRect(); return JSON.stringify([getComputedStyle(e).display, r.x, r.y, r.width, r.height, document.querySelector('.hud').className]); })}`);
  await photo('pause'); await controler('pause');
  await appuyer('.jeton-pause');
  await p.waitForTimeout(700);
  exiger((await etat()).temps > t0, 'le temps repart');
  const cacher = (v) => p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await cacher('hidden');
  const t1 = (await etat()).temps;
  await p.waitForTimeout(1500);
  exiger((await etat()).temps === t1, 'onglet caché : le temps n\'avance pas');
  await cacher('visible');
  await p.waitForTimeout(400);
  const t2 = (await etat()).temps;
  exiger(t2 > t1 && t2 - t1 < 1.2, `aucun rattrapage au retour (${(t2 - t1).toFixed(2)} s)`);
  etape('pause et onglet caché');

  // 7. Recharger : la même partie, à l'identique
  await appuyer('.jeton-pause');
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="options"]');
  await photo('options'); await controler('options');
  await appuyer('[data-action="sauver"]');
  await p.waitForTimeout(500);
  const e1 = await etat();
  await p.reload();
  await p.locator('[data-action="continuer"]').waitFor();
  await photo('titre-continuer'); await controler('titre avec partie');
  await appuyer('[data-action="continuer"]');
  await attendre();
  await appuyer('.jeton-pause');
  const e2 = await etat();
  exiger(e2.cases === e1.cases && e2.batiments.join() === e1.batiments.join() && e2.recherches === e1.recherches, 'cases, bâtiments et recherches restaurés');
  const rythme = await p.evaluate(() => window.jeuneRoi.sim.goldRate().total);
  exiger(Math.abs(e2.or - e1.or - ((e2.temps - e1.temps) * rythme) / 60) < 0.01, `or restauré (${e1.or} -> ${e2.or})`);
  etape('partie restaurée à l\'identique');

  // 8. Export puis import
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="options"]'); await appuyer('[data-action="parties"]');
  await p.locator('.partie').first().waitFor();
  const [fichier] = await Promise.all([p.waitForEvent('download'), appuyer('.partie .btn:has-text("Exporter")')]);
  const chemin = join(CAPTURES, `${profil}-export.json`);
  await fichier.saveAs(chemin);
  exiger(JSON.parse(readFileSync(chemin, 'utf8')).save.meta.ownedCount === e2.cases, 'fichier exporté');
  await p.locator('.importer input').setInputFiles(chemin);
  await p.waitForFunction(() => document.querySelectorAll('.partie').length === 2, null, { timeout: 10000 });
  const abime = join(CAPTURES, `${profil}-abime.json`);
  writeFileSync(abime, '{"n\'importe quoi":1}');
  await p.locator('.importer input').setInputFiles(abime);
  await p.locator('.toast-erreur').waitFor();
  exiger(await p.locator('.partie').count() === 2, 'un fichier abîmé ne change rien');
  await photo('parties'); await controler('parties');
  etape('export et import');

  // 9. Triche
  await appuyer('[aria-label="Retour"]');
  await appuyer('[data-action="activer-triche"]');
  await p.locator('.dialogue').waitFor();
  await photo('confirmer-triche');
  await appuyer('.dialogue .btn-danger');
  await p.locator('[data-don="10000000"]').waitFor();
  const orAvant = (await etat()).or;
  await appuyer('[data-don="10000000"]');
  exiger((await etat()).or >= orAvant + 1e7, 'or ajouté');
  await appuyer('.bloc-triche [data-vitesse="100"]');
  const g0 = (await etat()).temps;
  await p.waitForTimeout(1000);
  exiger((await etat()).temps - g0 > 20, 'x100 accélère le temps');
  await p.locator('.bloc-triche').scrollIntoViewIfNeeded();
  await photo('triche'); await controler('triche');
  await p.locator('.feuille-corps').evaluate((e) => { e.scrollTop = 0; });
  await appuyer('[data-action="sauver"]'); await appuyer('[data-action="parties"]');
  await p.locator('.marque-triche').first().waitFor();
  exiger(await p.locator('.partie').count() === 2 && await p.locator('.marque-triche').count() === 1, 'marque « triche » sur cette partie seulement');
  await photo('parties-triche');
  etape('triche');

  // 10. Interface chargée : 32 ressources, beaucoup de cases et de bâtiments
  await appuyer('[aria-label="Retour"]');
  await appuyer('.btn:has-text("Tout débloquer")');
  await p.waitForTimeout(600);
  await appuyer('.feuille-fermer');
  await appuyer('[data-categorie="vivres"]');
  await photo('ressources-32'); await controler('32 ressources');
  await appuyer('[data-categorie="vivres"]');
  await appuyer('[data-onglet="batir"]');
  await appuyer('[data-categorie="transformation"].choix');
  await photo('batir-tout'); await controler('bâtir, tout débloqué');
  await appuyer('.feuille-fermer');
  await appuyer('[data-onglet="cases"]'); await appuyer('[data-outil="tout"]');
  await p.waitForTimeout(500);
  await photo('tout-ici-riche');
  await appuyer('[data-action="acheter"]');
  await p.waitForTimeout(900);
  await photo('grand-domaine');
  exiger((await etat()).cases > e2.cases + 20, 'achat massif');
  await appuyer('.outil-fermer');
  await appuyer('[data-onglet="recherches"]');
  await photo('recherches-fin');

  await appuyer('.feuille-fermer');

  // Les outils suivants se jouent près du château, sur des cases à nous et libres.
  await appuyer('[aria-label="Retour au château"]');
  await p.waitForTimeout(1200);
  const libreAutour = (n, haut = 1) => p.evaluate(([k, loin]) => {
    const { sim, monde } = window.jeuneRoi, { startX: X, startY: Y } = monde;
    const ok = (x, y) => { const i = y * 700 + x; return (sim.state.tileFlags[i] & 1) && !(sim.state.tileFlags[i] & 4) && sim.state.buildingAt[i] < 0 && monde.siteAt[i] < 0; };
    for (let y = Y - loin; y > Y - 9; y--) for (let x = X - 4; x < X + 4; x++) if ([...Array(k).keys()].every((d) => ok(x + d, y))) return [x, y];
    return null;
  }, [n, haut]);
  const cocher = async (quoi) => { await p.waitForTimeout(300); etape(quoi); };

  // 10 bis. Routes : au doigt, de A à B, relier tout
  await appuyer('[data-onglet="batir"]'); await appuyer('[data-trace="route"]');
  await glisser([sx, sy - 1, 'route'], [sx + 2, sy - 3]);
  await photo('route-au-doigt'); await controler('route');
  exiger(/\d+ or/.test(await p.locator('.bandeau-prix').innerText()), 'prix de la route avant de confirmer');
  await appuyer('[data-action="tracer"]');
  await p.waitForTimeout(300);
  exiger(await p.evaluate(([x, y]) => window.jeuneRoi.sim.state.roadLevel[(y - 1) * 700 + x] === 1, [sx, sy]), 'route posée');
  await appuyer('[data-outil="relier"]');
  await taper(sx, sy); await taper(f.x, f.y);
  await photo('route-a-b'); await controler('route de A à B');
  await appuyer('[data-action="tracer"]');
  await p.waitForTimeout(300);
  exiger(await p.evaluate(([x, y]) => { const e = window.jeuneRoi.sim.state; return e.buildings.linked[e.buildingAt[y * 700 + x]] > 0; }, [f.x, f.y]), 'bûcheron relié');
  await cocher('routes');

  // 10 ter. Entrepôt et recette
  await appuyer('[data-onglet="batir"]');
  await appuyer('[data-categorie="entrepot"].choix'); await appuyer('[data-batiment="entrepot"]');
  const e0 = await libreAutour(1, 5);
  await taper(...e0);
  if (await p.locator('[data-action="batir"]:not(:disabled)').count()) await appuyer('[data-action="batir"]');
  await p.waitForTimeout(400);
  await appuyer('[data-action="terminer"]');
  await appuyer('[data-onglet="batir"]'); await appuyer('[data-trace="route"]'); await appuyer('[data-outil="tout"]');
  await p.waitForTimeout(500);
  await photo('relier-tout'); await controler('relier tout');
  exiger(await p.locator('.lien').count() >= 1, 'liste des liaisons proposées');
  await appuyer('[data-action="tracer"]');
  await p.waitForTimeout(400);
  exiger(await p.evaluate(() => window.jeuneRoi.sim.unlinked().buildings.length === 0), 'tout est relié');
  await appuyer('.outil-fermer');
  await taper(...e0);
  await appuyer('[data-melange="bois"]'); await appuyer('[data-melange="pierre"]');
  await photo('entrepot-choix'); await controler('entrepôt');
  await appuyer('[data-action="melanger"]');
  await p.waitForTimeout(400);
  exiger(await p.evaluate(([x, y]) => { const e = window.jeuneRoi.sim.state, i = e.buildingAt[y * 700 + x]; return [...e.buildings.slots.subarray(i * 4, i * 4 + 2)].join() === '0,1'; }, e0), 'mélange posé');
  await photo('entrepot-mixe');
  await appuyer('.feuille-fermer');
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="entrepots"]');
  await photo('livre-des-recettes'); await controler('livre des recettes');
  await appuyer('.feuille-fermer');
  await cocher('entrepôt');

  // 10 quater. Rempart
  await appuyer('[aria-label="Retour au château"]');
  await p.waitForTimeout(900);
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="remparts"]');
  const m0 = await libreAutour(4);
  exiger(m0, 'quatre cases libres pour un rempart');
  await glisser([m0[0], m0[1], 'rempart'], [m0[0] + 3, m0[1]]);
  await photo('rempart'); await controler('rempart');
  await appuyer('[data-action="tracer"]');
  await p.waitForTimeout(300);
  exiger(await p.evaluate(() => window.jeuneRoi.sim.enceintes()[0]?.tiles.length === 4), 'rempart posé');
  await appuyer('.outil-fermer');
  await taper(m0[0] + 1, m0[1]);
  await photo('fiche-enceinte'); await controler('enceinte');
  await appuyer('.feuille-fermer');
  await cocher('rempart');

  // 10 quinquies. Port et route maritime (le terrain vers l'eau est acheté en triche)
  const port = await p.evaluate(() => {
    const { sim, monde } = window.jeuneRoi, { startX: X, startY: Y } = monde, N = 700;
    sim.cheatSet('infiniteGold', true); sim.cheatRevealMap();
    const type = sim.data.buildings.findIndex((d) => d.id === 'port');
    const vient = new Map([[Y * N + X, -1]]); const file = [Y * N + X];
    for (const i of file) {
      if (file.length > 200000) break;
      const chemin = () => { const l = []; for (let k = i; k >= 0; k = vient.get(k)) l.push(k); return l.reverse(); };
      const x = i % N, y = (i / N) | 0;
      if (monde.siteAt[i] < 0 && sim.data.buildings[type].terrains.includes(monde.terrain[i]) && [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => monde.waterBody[(y + a) * N + x + b] > 0))) {
        const l = chemin().filter((k) => !(sim.state.tileFlags[k] & 1));
        if (l.length) sim.buyTiles(l);
        const r = sim.build(type, i);
        if (r.ok) {
          for (let d = 6; d < 40; d++) for (let a = -d; a <= d; a++) for (const [u, v] of [[x + a, y - d], [x + a, y + d], [x - d, y + a], [x + d, y + a]]) {
            if (u >= 0 && v >= 0 && u < N && v < N && sim.quoteSeaRoute(r.id, v * N + u, 'barque').ok) return { x, y, cible: [u, v] };
          }
          return { x, y, cible: null };
        }
      }
      for (const j of [i - 1, i + 1, i - N, i + N]) if (!vient.has(j) && monde.terrain[j] && monde.guardOf[j] < 0) { vient.set(j, i); file.push(j); }
    }
    return null;
  });
  if (port?.cible) {
    const viser = (x, y, z) => p.evaluate(([a, b, c]) => window.jeuneRoi.vue.setCamera(a + 0.5, b + 0.5, c), [x, y, z]);
    await viser(port.x, port.y, 26); await p.waitForTimeout(700);
    await taper(port.x, port.y);
    await photo('fiche-port'); await controler('port');
    await appuyer('[data-action="route-mer"]');
    await p.waitForTimeout(900);
    await viser(...port.cible, 14); await p.waitForTimeout(500);
    await taper(...port.cible);
    await photo('route-maritime'); await controler('route maritime');
    await appuyer('[data-action="ouvrir-mer"]');
    await p.waitForTimeout(400);
    exiger(await p.evaluate(() => window.jeuneRoi.sim.seaRoutes().length === 1), 'route maritime ouverte');
    await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="ports"]');
    await photo('bateaux'); await controler('bateaux');
    await appuyer('.feuille-fermer');
    await cocher('route maritime');
  } else console.log(`  ${profil}  (pas d'eau navigable accessible : navigation non jouée)`);
  await appuyer('[aria-label="Retour au château"]');
  await p.waitForTimeout(900);
  await appuyer('[data-onglet="recherches"]');

  // 11. Clavier (PC) et téléphone couché
  if (!tactile) {
    await p.keyboard.press('Escape');
    await p.keyboard.press('b'); exiger(await p.locator('.feuille .batir').isVisible(), 'touche B');
    await p.keyboard.press('Escape'); exiger(!(await p.locator('.feuille').isVisible()), 'Échap ferme');
    await p.keyboard.press('3'); exiger(await p.locator('[data-outil="pinceau"][aria-pressed="true"]').isVisible(), 'touche 3');
    await p.keyboard.press('Escape'); await p.keyboard.press(' ');
    exiger(await p.locator('.en-pause').count() === 1, 'Espace');
  } else {
    await appuyer('.feuille-fermer');
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(700);
    await photo('couche'); await controler('téléphone couché');
    await appuyer('[data-onglet="batir"]');
    await photo('couche-batir'); await controler('téléphone couché, bâtir');
    await appuyer('.feuille-fermer');
    const [x, y] = await depart();
    await appuyer('[aria-label="Retour au château"]');
    await p.waitForTimeout(900);
    await taper(x, y);
    await photo('couche-fiche');
  }
  etape('terminé sans erreur');
  await ctx.close();
}

/** Armée, missions, batailles, rapports, raids, couronnement et Ères, dans un monde à une seule capitale. */
async function guerre(profil) {
  const { tactile, ctx, p, etape, photo, appuyer, taper, etat, attendre, controler } = await ouvrir(profil, CAPTURES_GUERRE);
  const dans = (f, a) => p.evaluate(f, a);
  /** Fait défiler jusqu'à un élément, même si la fiche se redessine pendant ce temps. */
  const montrer = async (s) => { const l = p.locator(s).first(); await l.waitFor(); await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); };
  const viser = async (x, y, z = 26) => { await dans(([a, b, c]) => window.jeuneRoi.vue.setCamera(a + 0.5, b + 0.5, c), [x, y, z]); await p.waitForTimeout(500); };
  const fermer = async () => { if (await p.locator('.feuille').isVisible()) await appuyer('.feuille-fermer'); await p.waitForTimeout(150); };
  const attendreQue = (f, a, quoi, ms = 90000) => p.waitForFunction(f, a, { timeout: ms, polling: 250 }).catch(() => { throw new Echec(quoi); });

  /** Termine la bataille en cours, si elle ne l'est pas déjà : le combat peut finir pendant qu'on appuie. */
  const finir = async (comment) => {
    const clic = (b) => p.locator(`.arene [data-b="${b}"]`).click({ timeout: 2500 }).catch(() => {});
    if (!(await p.locator('.arene [data-b="continuer"]').isVisible())) {
      if (tactile) await clic('menu'); // sur PC, les actions sont déjà sorties
      await clic(comment);
      if (comment === 'retraite') await clic('retraite-oui');
    }
    await p.locator('.arene [data-b="continuer"]').waitFor({ timeout: 90000 });
  };
  await p.goto(URL_JEU);
  await p.locator('.titre').waitFor();
  await appuyer('[data-action="nouvelle"]');
  await p.locator('[data-reglage="capitals"]').fill('1');
  await p.locator('#champ-graine').fill(GRAINE);
  await appuyer('[data-action="jouer"]');
  await attendre();
  await p.waitForTimeout(600);

  // Bouton retour : ferme la feuille, puis demande avant de quitter
  await appuyer('[data-onglet="royaume"]');
  await p.goBack();
  await p.waitForTimeout(300);
  exiger(!(await p.locator('.feuille').isVisible()), 'le bouton retour ferme la feuille');
  await p.goBack();
  await p.locator('.dialogue').waitFor({ timeout: 5000 });
  await photo('retour-quitter');
  await p.goBack();
  await p.waitForTimeout(300);
  exiger(!(await p.locator('.dialogue').isVisible()) && await p.locator('.hud').isVisible(), 'le retour referme la question, la partie continue');
  etape('bouton retour');

  // Triche par l'interface, puis un domaine prêt pour la guerre
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="options"]');
  await appuyer('[data-action="activer-triche"]'); await appuyer('.dialogue .btn-danger');
  await appuyer('.inter:has-text("Or infini")');
  await appuyer('.btn:has-text("Tout débloquer")'); await appuyer('.btn:has-text("Révéler la carte")');
  await fermer();
  await appuyer('[data-onglet="armee"]');
  await photo('armee-vide'); await controler('armée vide');
  await appuyer('[data-armee="former"]');
  await photo('former-sans-batiment'); await controler('former sans bâtiment');
  await fermer();
  const pret = await dans(() => {
    const { sim, monde } = window.jeuneRoi, N = 700, { startX: X, startY: Y } = monde;
    const l = [];
    for (let y = Y - 9; y <= Y + 9; y++) for (let x = X - 9; x <= X + 9; x++) l.push(y * N + x);
    sim.buyTiles(l);
    const type = (id) => sim.data.buildings.findIndex((d) => d.id === id);
    const poser = (id) => { for (const i of l) if (Math.abs((i % N) - X) + Math.abs(((i / N) | 0) - Y) > 4) { const r = sim.build(type(id), i); if (r.ok) return r.id; } return -1; };
    const c = sim.state.buildingAt[Y * N + X];
    sim.upgrade(c); sim.upgrade(c);
    const ids = ['caserne', 'camp-de-tir', 'infirmerie', 'moulin', 'boulangerie', 'ferme'].map(poser);
    // De la Population pour les plafonds.
    for (let k = 0; k < 40; k++) poser('scierie');
    return { ids, soldats: sim.kingdomSize().soldiers.max, garnisons: sim.garrisons().length };
  });
  exiger(pret.ids[0] >= 0 && pret.ids[1] >= 0 && pret.garnisons === 3, `domaine de guerre ${JSON.stringify(pret)}`);

  // 1. Former
  await appuyer('[data-onglet="armee"]');
  await appuyer('[data-armee="former"]');
  await appuyer('[data-formation="caserne"]'); await appuyer('[data-unite="lancier"]');
  await appuyer('.quantite .btn:has-text("+50")');
  await photo('former'); await controler('former');
  await appuyer('[data-action="former"]');
  await appuyer('[data-formation="camp-de-tir"]'); await appuyer('[data-unite="archer"]'); await appuyer('[data-action="former"]');
  await appuyer('[data-unite="eclaireur"]'); await appuyer('[data-action="former"]');
  await p.waitForTimeout(400);
  await photo('former-file'); await controler('file de formation');
  exiger(await dans(() => window.jeuneRoi.sim.trainQueue().length) >= 2, 'lots en file');
  // Une deuxième garnison pour la sélection multiple
  await p.locator('.champ-ligne select').selectOption({ index: 1 });
  await appuyer('[data-formation="caserne"]'); await appuyer('.quantite .btn:has-text("+50")'); await appuyer('[data-action="former"]');
  await fermer();
  const vitesse = async (v) => { await appuyer('.bouton-vitesse'); await appuyer(`.choix-vitesse [data-vitesse="${v}"]`); await appuyer('.bouton-vitesse'); };
  await vitesse(100);
  await attendreQue(() => window.jeuneRoi.sim.trainQueue().length === 0, null, 'formation terminée');
  await vitesse(1);
  etape(`milice formée : ${await dans(() => window.jeuneRoi.sim.armyStatus().total.join('/'))}`);
  await appuyer('[data-onglet="armee"]'); await appuyer('[data-armee="garnisons"]');
  await appuyer('[data-tri="force"]');
  const deux = await p.locator('[data-choisir]:not(:disabled)').count();
  exiger(deux >= 2, `deux garnisons prêtes (${deux})`);
  await p.locator('[data-choisir]:not(:disabled)').nth(0).click(); await p.locator('[data-choisir]:not(:disabled)').nth(1).click();
  await photo('place-d-armes'); await controler('place d\'armes');
  await appuyer('[data-action="envoyer"]');
  await photo('choisir-cible'); await controler('choisir une cible');
  await appuyer('[aria-label="Retour"]');
  await appuyer('.garnison-fiche'); await photo('garnison'); await controler('garnison');
  await appuyer('.btn:has-text("Déplacer")'); await photo('garnison-deplacer'); await controler('déplacer des soldats');
  await fermer();
  await appuyer('[data-onglet="armee"]'); await appuyer('[data-armee="armes"]');
  await photo('armes'); await controler('armes');
  await appuyer('[data-armes="2"]');
  exiger(await dans(() => window.jeuneRoi.sim.weaponTier().tier === 2), 'armes de fer');
  await appuyer('[data-armee="heros"]'); await photo('heros'); await controler('héros');
  await fermer();

  // 2. Espionner, attaquer
  const camps = await dans(() => {
    const { sim, monde } = window.jeuneRoi, { startX: X, startY: Y } = monde;
    return monde.sites.filter((s) => s.kind === 1 && sim.state.siteState[s.id] === 1 && !s.island).map((s) => ({ id: s.id, x: s.x, y: s.y, tier: s.tier, r: s.guardRadius, d: Math.hypot(s.x - X, s.y - Y) }))
      .filter((s) => { const g = sim.garrisons().find((q) => q.troops[0] > 0); return sim.quoteMission('attaque', [g.id], { kind: 'site', siteId: s.id }).ok; }).sort((a, b) => a.tier - b.tier || a.d - b.d).slice(0, 4);
  });
  exiger(camps.length >= 3, 'trois camps de bandits atteignables');
  // Le plus proche s'achètera : au-delà de 45 cases, une région demande des débits.
  const [proche] = camps.splice(0, 1);
  const envoyer = async (s, genre) => {
    await viser(s.x, s.y);
    await taper(s.x, s.y);
    await appuyer(`[data-mission="${genre}"]`);
    await p.waitForTimeout(300);
    if (!(await p.locator('[data-action="partir"]:not(:disabled)').count())) await appuyer('.garnison[aria-pressed="false"]');
  };
  await viser(camps[0].x, camps[0].y); await taper(camps[0].x, camps[0].y);
  await photo('camp-inconnu'); await controler('camp de bandits');
  await fermer();
  await envoyer(camps[0], 'espionnage');
  await photo('mission-espionnage'); await controler('espionnage');
  await appuyer('[data-action="partir"]');
  await viser(...await dans(() => [window.jeuneRoi.monde.startX, window.jeuneRoi.monde.startY]), 8);
  await photo('troupes-en-marche');
  await vitesse(100);
  await attendreQue(() => window.jeuneRoi.sim.reports().some((r) => r.kind === 'espionnage') && window.jeuneRoi.sim.missions().length === 0, null, 'retour des éclaireurs');
  await vitesse(1);
  await p.waitForTimeout(400);
  exiger(await p.locator('.onglet .compte').isVisible(), 'pastille de rapport non lu');
  await appuyer('[data-onglet="armee"]'); await appuyer('[data-armee="rapports"]');
  await photo('rapports'); await controler('rapports');
  await appuyer('[data-rapport]');
  await photo('rapport-espionnage'); await controler('rapport d\'espionnage');
  await fermer();
  etape('espionnage et rapport');

  await envoyer(camps[0], 'attaque');
  if (await p.locator('.garnison[aria-pressed="false"]').count()) await appuyer('.garnison[aria-pressed="false"]');
  await p.waitForTimeout(300);
  await photo('mission-attaque'); await controler('attaque');
  await appuyer('[data-action="partir"]');
  await vitesse(100);
  await p.locator('[data-alerte="assaut"]').waitFor({ timeout: 90000 });
  await vitesse(20);
  await p.waitForTimeout(500);
  await photo('alerte-assaut'); await controler('alerte d\'assaut');
  await attendreQue(() => window.jeuneRoi.sim.missions().every((m) => m.state === 'sur-place'), null, 'toutes les troupes sur place');
  await appuyer('[data-alerte="assaut"]');
  await photo('assaut'); await controler('assaut');
  const t0 = (await etat()).temps;
  await appuyer('[data-action="bataille"]');
  await p.locator('.arene [data-b="commencer"]').waitFor({ timeout: 30000 });
  await p.waitForTimeout(600);
  await photo('bataille-deploiement');
  const t1 = (await etat()).temps;
  await appuyer('.arene [data-b="commencer"]');
  await appuyer('.arene [data-b="tout"]'); await appuyer('.arene [data-b="charge"]');
  await p.waitForTimeout(4000);
  await photo('bataille');
  exiger((await etat()).temps === t1 && t1 - t0 < 120, 'le jeu est arrêté pendant la bataille');
  await p.goBack(); await p.waitForTimeout(200);
  exiger(await p.locator('.arene').isVisible(), 'le bouton retour ne quitte pas la bataille');
  await finir('auto');
  await photo('bataille-bilan');
  await appuyer('.arene [data-b="continuer"]');
  await p.locator('.issue').waitFor();
  await photo('rapport-bataille'); await controler('rapport de bataille');
  exiger(await dans(() => window.jeuneRoi.vitesse === 1), 'vitesse x1 après la bataille');
  exiger(await dans((id) => window.jeuneRoi.sim.state.siteState[id] === 2, camps[0].id), 'camp soumis par la bataille');
  await fermer();
  etape('bataille jouée, camp soumis');

  await vitesse(100);
  await attendreQue(() => window.jeuneRoi.sim.missions().length === 0, null, 'retour des troupes');
  await vitesse(1);
  await envoyer(camps[1], 'attaque');
  await appuyer('[data-action="partir"]');
  await vitesse(100);
  await p.locator('[data-alerte="assaut"]').waitFor({ timeout: 90000 });
  await vitesse(1);
  await appuyer('[data-alerte="assaut"]'); await appuyer('[data-action="auto"]');
  await p.locator('.issue').waitFor();
  await photo('rapport-automatique'); await controler('rapport automatique');
  await fermer();
  etape('calcul automatique');

  // 3. Soumettre contre de l'or : le domaine rejoint la zone gardée
  const achetable = await dans((l) => {
    const { sim, monde } = window.jeuneRoi, N = 700;
    for (const s of l) {
      const vient = new Map(), file = [];
      for (let i = 0; i < N * N; i++) if (sim.state.tileFlags[i] & 1) { vient.set(i, -1); file.push(i); }
      for (const i of file) {
        if ([i - 1, i + 1, i - N, i + N].some((j) => monde.guardOf[j] === s.id)) { const c = []; for (let k = i; k >= 0; k = vient.get(k)) c.push(k); sim.buyTiles(c.reverse()); if (sim.reachSite(s.id).via) return s; break; }
        for (const j of [i - 1, i + 1, i - N, i + N]) if (!vient.has(j) && monde.terrain[j] && monde.guardOf[j] < 0) { vient.set(j, i); file.push(j); }
      }
    }
    return null;
  }, [proche]);
  if (achetable) {
    if (await dans((id) => window.jeuneRoi.sim.state.siteState[id] === 1, achetable.id)) {
      await viser(achetable.x, achetable.y); await taper(achetable.x, achetable.y);
      await photo('soumettre-or'); await controler('soumettre contre de l\'or');
      await appuyer('[data-action="soumettre"]');
      await p.waitForTimeout(300);
      exiger(await dans((id) => window.jeuneRoi.sim.state.siteState[id] === 2, achetable.id), 'lieu soumis contre de l\'or');
      await photo('lieu-soumis');
      await fermer();
      etape('soumission contre de l\'or');
    }
  }
  exiger(achetable, 'un camp à portée de bourse');

  // 4. Raids : l'horloge réelle est avancée à la main, minute par minute, jusqu'au suivant
  const declencher = (couvert) => dans((veut) => {
    const { sim } = window.jeuneRoi;
    for (let k = 0; k < 6000; k++) {
      const r = sim.pendingRaid();
      if (r) { if (!veut || r.campIds.length) return r; sim.answerRaid('garnison'); }
      sim.advance(0, 20);
    }
    return null;
  }, couvert);
  await attendreQue(() => window.jeuneRoi.sim.missions().length === 0 || (window.jeuneRoi.sim.advance(60, 0), false), null, 'troupes rentrées');
  exiger(await declencher(true), 'un raid sur une zone gardée');
  await p.locator('[data-alerte="raid"], .alerte-ligne.raid').first().waitFor();
  await p.waitForTimeout(400);
  await photo('alerte-raid'); await controler('alerte de raid');
  await appuyer('.alerte-ligne.raid');
  await p.waitForTimeout(500);
  await photo('raid'); await controler('raid');
  await appuyer('[data-action="raid-bataille"]');
  await p.locator('.arene [data-b="commencer"]').waitFor({ timeout: 30000 });
  await appuyer('.arene [data-b="commencer"]');
  await p.waitForTimeout(2500);
  await photo('raid-bataille');
  // La fuite aussi doit régler le raid.
  await finir('retraite');
  await appuyer('.arene [data-b="continuer"]');
  await p.locator('.issue').waitFor();
  exiger(await dans(() => window.jeuneRoi.sim.pendingRaid() === null), 'raid réglé même après une fuite');
  await photo('raid-rapport'); await controler('rapport de raid');
  await fermer();
  exiger(await declencher(false), 'un second raid');
  await appuyer('.alerte-ligne.raid'); await appuyer('[data-action="raid-garnison"]');
  await p.locator('.issue').waitFor();
  await photo('raid-garnison');
  await fermer();
  exiger(!(await p.locator('.alerte-ligne.raid').isVisible()), 'l\'alerte de raid disparaît');
  etape('raids');

  // 5. Rempart : poster une garnison puis la rappeler
  const mur = await dans(() => {
    const { sim, monde } = window.jeuneRoi, N = 700, { startX: X, startY: Y } = monde;
    for (let y = Y - 8; y < Y + 8; y++) for (let x = X - 8; x < X + 4; x++) {
      const l = [0, 1, 2, 3, 4, 5].map((d) => y * N + x + d);
      if (l.every((i) => sim.state.tileFlags[i] & 1 && sim.state.buildingAt[i] < 0 && monde.siteAt[i] < 0) && Math.hypot(x - X, y - Y) > 5 && sim.buildWall(l, 2).ok) return [x + 2, y];
    }
    return null;
  });
  exiger(mur, 'un rempart');
  await viser(...mur); await p.waitForTimeout(500); await taper(...mur);
  await montrer('[data-action="poster"]');
  await photo('enceinte'); await controler('enceinte');
  await appuyer('[data-action="poster"]');
  await p.waitForTimeout(300);
  if (!(await p.locator('[data-action="partir"]:not(:disabled)').count())) await appuyer('.garnison[aria-pressed="false"]');
  await photo('poster'); await appuyer('[data-action="partir"]');
  await attendreQue(() => { const s = window.jeuneRoi.sim; if (s.enceintes().some((e) => e.posted.some((n) => n > 0))) return true; s.advance(10, 0); return false; }, null, 'soldats postés');
  await viser(...mur); await taper(...mur);
  await montrer('.btn:has-text("Rappeler les postés")');
  await photo('enceinte-garnie');
  await appuyer('.btn:has-text("Rappeler les postés")');
  exiger(await dans(() => window.jeuneRoi.sim.enceintes().every((e) => e.posted.every((n) => n === 0))), 'soldats rappelés');
  await fermer();
  etape('rempart garni puis rappelé');

  // 6. Couronnement dans un monde à une capitale, avec la victoire automatique
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="options"]');
  await appuyer('.inter:has-text("Victoire automatique")');
  await fermer();
  await vitesse(100);
  await attendreQue(() => window.jeuneRoi.sim.missions().length === 0, null, 'troupes rentrées');
  await vitesse(1);
  const cap = await dans(() => { const s = window.jeuneRoi.monde.sites.find((x) => x.kind === 3); return { id: s.id, x: s.x, y: s.y }; });
  await envoyer(cap, 'attaque');
  await photo('capitale-attaque'); await controler('attaque d\'une capitale');
  await appuyer('[data-action="partir"]');
  await vitesse(100);
  await p.locator('[data-alerte="assaut"]').waitFor({ timeout: 120000 });
  await appuyer('[data-alerte="assaut"]'); await appuyer('[data-action="auto"]');
  await p.locator('.dialogue-fete').waitFor({ timeout: 10000 });
  await p.waitForTimeout(500);
  await photo('couronnement'); await controler('couronnement');
  await appuyer('[data-action="regner"]');
  await fermer();
  etape('couronnement');

  // 7. Ères
  await appuyer('[data-onglet="royaume"]');
  await montrer('[data-action="ere"]');
  await photo('eres'); await controler('Ères');
  await appuyer('[data-action="ere"]');
  await p.locator('.dialogue-ere').waitFor();
  await p.waitForTimeout(300);
  await photo('ere-annonce'); await controler('annonce d\'une Ère');
  await appuyer('.dialogue-ere .btn-or');
  exiger(await dans(() => window.jeuneRoi.sim.eraStatus().era === 1), 'première Ère');
  await photo('ere-en-cours');
  await fermer();
  etape('Ère déclenchée');

  // 8. La guerre survit au rechargement
  const armee = () => dans(() => { const { sim } = window.jeuneRoi; return JSON.stringify([sim.armyStatus().total, sim.reports().length, sim.hero().level, sim.eraStatus().era, sim.state.crowned, window.jeuneRoi.identite.roi]); });
  await appuyer('.jeton-pause');
  const a1 = await armee();
  await appuyer('[data-onglet="menu"]'); await appuyer('[data-menu="options"]'); await appuyer('[data-action="sauver"]');
  await p.waitForTimeout(500);
  await p.reload();
  await appuyer('[data-action="continuer"]');
  await attendre();
  await appuyer('.jeton-pause');
  exiger(await armee() === a1, `armée restaurée (${a1} / ${await armee()})`);
  if (tactile) {
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(600);
    await appuyer('[data-onglet="armee"]');
    await photo('couche-armee'); await controler('armée, téléphone couché');
  }
  etape('terminé sans erreur');
  await ctx.close();
}

let code = 0;
try {
  for (const q of process.argv[2] ? [process.argv[2]] : ['tel', 'pc']) {
    console.log(q === 'tel' ? 'Téléphone 390×844' : 'PC 1280×800');
    const quoi = process.argv[3];
    if (quoi !== 'guerre') await jouer(q);
    if (quoi !== 'base') await guerre(q);
  }
  console.log('Parcours réussi.');
} catch (e) {
  code = 1;
  console.error(`ÉCHEC : ${e.message}`);
  for (const c of nav.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(CAPTURES, 'echec.png') }).catch(() => {});
} finally {
  await nav.close();
  serveur.close();
}
process.exit(code);
