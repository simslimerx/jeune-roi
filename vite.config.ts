import { defineConfig } from 'vitest/config';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
let sha = 'dev';
try {
  sha = execSync('git rev-parse --short HEAD').toString().trim();
} catch {
  /* hors dépôt git */
}

// Le jeu est servi sous https://simslimerx.github.io/jeune-roi/
export default defineConfig({
  base: '/jeune-roi/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(sha),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      // Pages publiées : le jeu, le catalogue illustré, la planche de style.
      input: Object.fromEntries(
        ['index', 'jeu', 'carte', 'catalogue', 'planche', 'bataille', 'son']
          .filter((n) => existsSync(new URL(`./${n}.html`, import.meta.url)))
          .map((n) => [n, new URL(`./${n}.html`, import.meta.url).pathname]),
      ),
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, hookTimeout: 120000 },
});
