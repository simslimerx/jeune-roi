/**
 * Fabrique les icônes PNG de l'appli à partir du château du jeu.
 *   node src/ui/outils/icones.mjs
 * Compile src/art hors du dépôt, puis rastérise avec Playwright/Chromium dans public/.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const racine = resolve(fileURLToPath(import.meta.url), '../../../..');
const requis = createRequire(import.meta.url);
let playwright;
try { playwright = requis('playwright'); } catch { playwright = createRequire(join(process.execPath, '../../lib/node_modules/'))('playwright'); }

const dossier = mkdtempSync(join(tmpdir(), 'jeune-roi-icones-'));
try {
  await build({ root: racine, configFile: false, publicDir: false, logLevel: 'error', cacheDir: join(dossier, 'cache'), build: { ssr: 'src/art/index.ts', outDir: join(dossier, 'art'), emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'art.mjs' } } } });
  const { ART } = await import(pathToFileURL(join(dossier, 'art/art.mjs')).href);
  const chateau = ART.dataUrl('b.chateau@3') || ART.dataUrl('b.chateau');
  const foret = ART.dataUrl('m.6.0'), mont = ART.dataUrl('m.8.3');
  const p = ART.palette;

  /** `sur` : part du côté qui reste visible quand le téléphone découpe un rond (icône maskable). */
  const page = (cote, masque) => {
    const u = cote / 100;
    const e = masque ? 0.8 : 1;
    const img = (src, l, x, bas) => `<img src="${src}" style="width:${l * e * u}px;left:${(50 + (x - 50) * e) * u}px;bottom:${(50 + (bas - 50) * e) * u}px">`;
    return `<style>*{margin:0;box-sizing:border-box}body{width:${cote}px;height:${cote}px;background:transparent}
      .c{position:relative;width:100%;height:100%;overflow:hidden;${masque ? '' : `border-radius:${19 * u}px;`}background:radial-gradient(circle at 50% 38%,#ffe9b0 0,#e2b455 30%,#7d9a5e 62%,#3f5c36 100%)}
      ${masque ? '' : `.c::after{content:'';position:absolute;inset:0;border-radius:${19 * u}px;box-shadow:inset 0 0 0 ${3 * u}px ${p.orSombre},inset 0 0 0 ${4.2 * u}px ${p.orClair}}`}
      img{position:absolute;transform:translateX(-50%);filter:drop-shadow(0 ${1.2 * u}px ${1.2 * u}px rgba(42,26,16,.45))}</style>
      <div class="c">${img(mont, 44, 20, 38)}${img(mont, 44, 80, 38)}${img(foret, 24, 16, 14)}${img(foret, 24, 84, 14)}${img(chateau, 82, 50, 9)}</div>`;
  };
  const nav = await playwright.chromium.launch();
  for (const [nom, cote, masque] of [['icone-192', 192, false], ['icone-512', 512, false], ['icone-180', 180, true], ['icone-maskable-192', 192, true], ['icone-maskable-512', 512, true]]) {
    const o = await nav.newPage({ viewport: { width: cote, height: cote } });
    await o.setContent(page(cote, masque), { waitUntil: 'load' });
    writeFileSync(join(racine, 'public', `${nom}.png`), await o.screenshot({ omitBackground: true }));
    await o.close();
    console.log(`public/${nom}.png`);
  }
  await nav.close();
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
