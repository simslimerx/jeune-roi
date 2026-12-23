/**
 * Parcours réel de l'écran de bataille dans Chromium, téléphone (tactile) puis PC.
 *   node tests/battle-parcours.mjs [tel|pc|couche]
 * Compile bataille.html hors du dépôt, lance chaque scénario, choisit une troupe, donne les
 * trois ordres, met en pause, ordonne en pause, reprend et finit. Code 1 à la première
 * erreur de console ou étape manquée.
 *   CAPTURES=<dossier>  PORT=<port>  DIST=<dossier déjà compilé>
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(fileURLToPath(import.meta.url), '../..');
const CAPTURES = process.env.CAPTURES ?? '/tmp/claude-0/s/863575754736/scratchpad/bataille';
const PORT = Number(process.env.PORT ?? 5186);
const BASE = '/jeune-roi/';
mkdirSync(CAPTURES, { recursive: true });

let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); } catch { playwright = createRequire(join(process.execPath, '../../lib/node_modules/'))('playwright'); }

let dist = process.env.DIST;
if (!dist) {
  const tmp = mkdtempSync(join(tmpdir(), 'jeune-roi-bataille-'));
  dist = join(tmp, 'dist');
  const config = join(tmp, 'vite.config.mjs');
  writeFileSync(config, `import base from ${JSON.stringify(join(RACINE, 'vite.config.ts'))};
export default { ...base, root: ${JSON.stringify(RACINE)}, cacheDir: ${JSON.stringify(join(tmp, 'cache'))}, publicDir: false,
  build: { target: 'es2022', rollupOptions: { input: ${JSON.stringify(join(RACINE, 'bataille.html'))} } } };`);
  execFileSync(process.execPath, [join(RACINE, 'node_modules/vite/bin/vite.js'), 'build', '--config', config, '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: RACINE, stdio: 'inherit' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const serveur = createServer((req, res) => {
  const chemin = new URL(req.url, 'http://x').pathname;
  const f = join(dist, chemin.startsWith(BASE) ? chemin.slice(BASE.length) || 'bataille.html' : '???');
  if (!f.startsWith(dist) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((ok) => serveur.listen(PORT, ok));

const PROFILS = {
  tel: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  couche: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  pc: { viewport: { width: 1280, height: 800 } },
};
const nav = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const exiger = (vrai, quoi) => { if (!vrai) throw new Error(quoi); };

async function profil(nom, scenarios) {
  const tactile = nom !== 'pc';
  const ctx = await nav.newContext({ ...PROFILS[nom], locale: 'fr-FR' });
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  p.on('pageerror', (e) => erreurs.push(e.message));
  const dire = (t) => { exiger(!erreurs.length, `console : ${erreurs.join(' | ')}`); console.log(`  ${nom}  ${t}`); };
  const photo = (n) => p.screenshot({ path: join(CAPTURES, `${nom}-${n}.png`) });
  const appuyer = async (s) => { const l = p.locator(s).first(); await l.waitFor({ state: 'visible', timeout: 20000 }); await (tactile ? l.tap() : l.click()); };
  const taper = async (q) => { if (tactile) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); await p.waitForTimeout(60); };
  /** Point de l'écran qui désigne vraiment la première formation voulue (d'autres peuvent la couvrir). */
  const viser = (camp, unites) => p.evaluate(([c, us]) => {
    const { bataille: b, vue } = window.bataille;
    for (const u of us) for (const f of b.formations) {
      if (f.camp !== c || !f.active || f.unite !== u || f.heros) continue;
      const e = vue.versEcran(f.x, f.y);
      for (const [dx, dy] of [[0, -8], [0, 6], [-18, 0], [18, 0], [0, -30], [-26, -40], [26, -40]]) {
        const q = { x: e.x + dx, y: e.y + dy };
        // Au cœur de la troupe, pas sur sa lisière : elle marche pendant que le doigt descend.
        if ([[0, 0], [-7, 0], [7, 0], [0, -7], [0, 7]].every(([a, z]) => vue.toucher(q.x + a, q.y + z) === f.id) && document.elementFromPoint(q.x, q.y)?.tagName === 'CANVAS') return { ...q, id: f.id };
      }
    }
    return null;
  }, [camp, unites]);
  const etat = (id) => p.evaluate((i) => { const { bataille: b } = window.bataille; const f = b.formations[i]; return { temps: b.temps, fini: !!b.fini, consigne: f?.consigne.type, etat: f?.etat, charge: f?.chargeAttente, volee: f?.voleeAttente }; }, id);
  const cdp = tactile ? await ctx.newCDPSession(p) : null;
  const camera = () => p.evaluate(() => window.bataille.vue.camera);
  /** Zoom et déplacement : deux doigts au téléphone, molette et glisser à la souris. Les gestes ne donnent aucun ordre. */
  const gestes = async (sc) => {
    const consignes = () => p.evaluate(() => JSON.stringify([window.bataille.bataille.formations.filter((f) => f.camp === 0).map((f) => f.consigne), document.querySelectorAll('.bat-corps .choisi').length]));
    const r = await p.evaluate(() => { const q = window.bataille.vue.versEcran(18, 30); return { x: q.x, y: q.y }; });
    const avant = await consignes(), c0 = await camera();
    const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    if (tactile) {
      await doigts('touchStart', [[r.x - 30, r.y], [r.x + 30, r.y]]);
      for (let i = 1; i <= 6; i++) await doigts('touchMove', [[r.x - 30 - i * 7, r.y], [r.x + 30 + i * 7, r.y]]);
    } else { await p.mouse.move(r.x, r.y); for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -150); await p.waitForTimeout(100); }
    const c1 = await camera();
    exiger(c1.k > c0.k * 1.5, `${sc} : le zoom ne grossit pas (${c0.k} puis ${c1.k})`);
    if (tactile) { for (let i = 1; i <= 6; i++) await doigts('touchMove', [[r.x - 72 + i * 8, r.y + i * 8], [r.x + 72 + i * 8, r.y + i * 8]]); await doigts('touchEnd', []); }
    else { await p.mouse.down(); await p.mouse.move(r.x + 30, r.y + 30); await p.mouse.move(r.x + 60, r.y + 60); await p.mouse.up(); }
    const c2 = await camera();
    exiger(Math.hypot(c2.u - c1.u, c2.v - c1.v) > 1, `${sc} : la vue ne se déplace pas`);
    await p.waitForTimeout(120);
    await photo(`${sc}-zoom`);
    if (tactile) {
      await doigts('touchStart', [[r.x - 90, r.y], [r.x + 90, r.y]]);
      for (let i = 1; i <= 8; i++) await doigts('touchMove', [[r.x - 90 + i * 9, r.y], [r.x + 90 - i * 9, r.y]]);
      await doigts('touchEnd', []);
    } else for (let i = 0; i < 8; i++) await p.mouse.wheel(0, 300);
    await p.waitForTimeout(100);
    exiger(Math.abs((await camera()).k - c0.k) < 0.01, `${sc} : la vue ne revient pas à l'ensemble du terrain`);
    exiger((await consignes()) === avant, `${sc} : un geste de caméra a donné un ordre`);
    dire(`${sc} : zoom x${(c1.k / c0.k).toFixed(1)}, déplacement et retour`);
  };
  /** Chaque formation est joignable au doigt, et le reste pendant l'appui. */
  const joignables = async (sc) => {
    const m = await p.evaluate(async () => {
      const { bataille: b, vue } = window.bataille;
      const p0 = b.formations.filter((f) => f.active).map((f) => {
        const e = vue.versEcran(f.x, f.y);
        const o = [[0, -8], [0, 6], [-18, 0], [18, 0], [0, -30], [-26, -40], [26, -40]].map(([x, y]) => [e.x + x, e.y + y]).find((q) => vue.toucher(q[0], q[1]) === f.id);
        return [f, o];
      });
      await new Promise((ok) => setTimeout(ok, 120));
      return { sans: p0.filter((q) => !q[1]).map((q) => q[0].unite), perdues: p0.filter(([f, o]) => o && vue.toucher(o[0], o[1]) !== f.id).length, total: p0.length };
    });
    exiger(!m.sans.length, `${sc} : formations impossibles à toucher : ${m.sans.join(', ')}`);
    dire(`${sc} : ${m.total} formations toutes joignables, ${m.perdues} changée(s) en 120 ms`);
  };
  const mesurer = () => p.evaluate(async () =>{ const { mesures: x, vue } = window.bataille; const a = { ...x }, t = performance.now(); await new Promise((ok) => setTimeout(ok, 1500)); return { ips: ((x.images - a.images) * 1000) / (performance.now() - t), js: (x.js - a.js) / Math.max(1, x.images - a.images), figurines: vue.figurines }; });
  const ouvrirMenu = async () => { if (await p.locator('.bat-menu').isVisible()) await appuyer('[data-b=menu]'); };

  await p.goto(`http://localhost:${PORT}${BASE}bataille.html`);
  await p.locator('[data-scenario]').first().waitFor();
  await photo('00-menu');
  for (const [k, sc] of scenarios.entries()) {
    const n = `${k + 1}-${sc}`;
    await p.evaluate(() => { window.bataille = undefined; });
    await appuyer(`[data-scenario=${sc}]`);
    await p.waitForFunction(() => !document.querySelector('[data-b=commencer]')?.disabled && window.bataille, null, { timeout: 30000 });
    await photo(`${n}-a-deploiement`);
    const deborde = await p.evaluate(() => { const c = document.querySelector('.bat-feuille'); return c.scrollWidth > c.clientWidth + 1; });
    exiger(!deborde, `${sc} : la feuille déborde en largeur`);
    if (sc === 'inconnu') {
      const t = await p.locator('.bat-camp.ennemi').innerText();
      const vrais = await p.evaluate(() => window.bataille.bataille.setup.enemy.troops.filter((n) => n > 0).map(String));
      exiger(/éclaireurs/.test(t) && !vrais.some((n) => t.split(/\D+/).includes(n)), `défense inconnue dévoilée : ${t}`);
    }
    if (sc === 'pillage') { // calcul automatique dès le déploiement
      await appuyer('[data-b=auto-debut]');
    } else {
      await appuyer('[data-b=commencer]');
      await p.waitForTimeout(700);
      const petits = await p.evaluate(() => [...document.querySelectorAll('.bat button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
      exiger(petits === 0, `${sc} : ${petits} bouton(s) de moins de 44 px`);
      await photo(`${n}-b-debut`);
      const caches = await p.evaluate(() => {
        const { bataille: b, vue } = window.bataille, haut = document.querySelector('.bat-haut').getBoundingClientRect().bottom, bas = document.querySelector('.bat-bas').getBoundingClientRect();
        return vue.bannieres.filter((q) => q.y < haut || (bas.top > haut + 20 && q.y + q.h > bas.top)).map((q) => b.formations[q.id].unite + b.formations[q.id].camp);
      });
      exiger(!caches.length, `${sc} : formations cachées au départ : ${caches.join(', ')}`);
      if (sc === 'capitale') { const m = await mesurer(); dire(`${sc}, au début : ${m.ips.toFixed(0)} images/s, ${m.js.toFixed(2)} ms de JS par image, ${m.figurines} figurines`); exiger(m.ips >= 30, 'moins de 30 images/s'); }
      if (sc === 'camp' || sc === 'capitale') { await joignables(sc); await gestes(sc); }
      // Une troupe, un lieu.
      const lance = await viser(0, ['lancier', 'epeiste']);
      exiger(lance, `${sc} : aucune formation touchable`);
      await taper(lance);
      const but = await p.evaluate(() => { const { vue } = window.bataille; for (const [x, y] of [[18, 31], [10, 32], [26, 32], [18, 34], [6, 30]]) { const q = vue.versEcran(x, y); if (vue.toucher(q.x, q.y) < 0) return q; } return null; });
      exiger(but, 'aucun lieu libre');
      await taper(but);
      exiger((await etat(lance.id)).consigne === 'aller', `${sc} : la troupe ne va pas au lieu touché`);
      // Pause active : le temps s'arrête, les ordres passent.
      await appuyer('[data-b=pause]');
      const t0 = (await etat(lance.id)).temps;
      const eux = await viser(1, ['lancier', 'epeiste', 'archer', 'cavalier']);
      exiger(eux, `${sc} : aucun ennemi touchable`);
      await taper(eux);
      exiger((await etat(lance.id)).consigne === 'attaquer', `${sc} : l'ordre donné en pause est perdu`);
      await p.waitForTimeout(500);
      exiger((await etat(lance.id)).temps === t0, `${sc} : la pause n'arrête pas le temps`);
      await photo(`${n}-c-pause`);
      await appuyer('[data-b=pause]');
      // Toute l'armée, puis charge, volée, repli.
      await appuyer('[data-b=tout]');
      await appuyer('[data-b=libre]');
      await appuyer('[data-b=vitesse]');
      await p.waitForTimeout(300);
      exiger((await etat(lance.id)).temps > t0, `${sc} : la bataille ne reprend pas`);
      await p.waitForFunction(() => window.bataille.bataille.fini || window.bataille.bataille.formations.some((f) => f.camp === 0 && f.active && f.tireur && f.etat === 'tir'), null, { timeout: 120000 });
      await appuyer('[data-b=volee]');
      exiger(await p.evaluate(() => window.bataille.bataille.formations.some((f) => f.camp === 0 && f.volee > 0)), `${sc} : pas de volée`);
      await p.waitForTimeout(700);
      await photo(`${n}-d-volee`);
      await appuyer('[data-b=charge]');
      exiger(await p.evaluate(() => window.bataille.bataille.formations.some((f) => f.camp === 0 && f.chargeAttente > 25)), `${sc} : pas de charge`);
      await p.waitForTimeout(sc === 'capitale' ? 26000 : 6000);
      await photo(`${n}-e-melee`);
      if (!(await etat(0)).fini) {
        const c = await p.evaluate(() => window.bataille.bataille.formations.find((f) => f.camp === 0 && f.active)?.corps);
        await appuyer(`[data-corps="${c}"]`);
        await appuyer('[data-b=repli]');
        exiger(await p.evaluate((k2) => window.bataille.bataille.formations.filter((f) => f.camp === 0 && f.active && f.corps === k2).every((f) => f.consigne.type === 'repli'), c), `${sc} : pas de repli`);
        await p.waitForTimeout(600);
        await photo(`${n}-f-repli`);
        await appuyer('[data-b=libre]');
      }
      const m = await mesurer();
      dire(`${sc} : ${m.ips.toFixed(0)} images/s (rendu logiciel), ${m.js.toFixed(2)} ms de JS par image, ${m.figurines} figurines`);
      const fini = () => p.evaluate(() => !!document.querySelector('.bat-bilan') || !!window.bataille.bataille.fini);
      if (sc === 'fort') { // retraite, avec confirmation
        await ouvrirMenu();
        await photo(`${n}-g-menu`);
        await appuyer('[data-b=retraite]');
        await photo(`${n}-h-confirmer`);
        await appuyer('[data-b=retraite-oui]');
      } else if (sc !== 'camp' && !(await fini())) { // camp : jouée jusqu'au bout
        await ouvrirMenu();
        await appuyer(sc === 'debarquement' ? '[data-b=triche]' : '[data-b=auto]');
      }
    }
    await p.locator('.bat-bilan').waitFor({ timeout: 240000 });
    await p.waitForTimeout(200);
    await photo(`${n}-i-bilan`);
    await appuyer('[data-b=continuer]');
    const r = JSON.parse(await p.locator('#dernier').getAttribute('data-resultat'));
    exiger(typeof r.victory === 'boolean' && r.enemyLosses.length === 6, `${sc} : résultat incomplet`);
    if (sc === 'fort') exiger(r.retreated && !r.victory, 'la retraite n\'est pas une retraite');
    exiger((await p.locator('.bat').count()) === 0, `${sc} : l'écran reste ouvert`);
    dire(`${sc} : ${r.victory ? 'victoire' : r.retreated ? 'retraite' : 'défaite'} en ${r.durationSec} s, pertes ${JSON.stringify(r.playerLosses)}`);
  }
  await ctx.close();
}

const TOUS = ['camp', 'fort', 'capitale', 'raid', 'debarquement', 'inconnu', 'pillage'];
let code = 0;
try {
  const seul = process.argv[2];
  if (!seul || seul === 'tel') await profil('tel', TOUS);
  if (!seul || seul === 'pc') await profil('pc', TOUS);
  if (!seul || seul === 'couche') await profil('couche', ['capitale', 'raid', 'inconnu']);
  console.log(`Parcours réussi. Captures : ${CAPTURES}`);
} catch (e) {
  console.error('ÉCHEC', e);
  code = 1;
}
await nav.close();
serveur.close();
process.exit(code);
