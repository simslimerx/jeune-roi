/**
 * Compile lancer.ts (rolldown, déjà installé avec vite) puis joue les parties en parallèle, une par
 * processus. Mêmes options que lancer.ts, plus --coeurs=4.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const ici = fileURLToPath(new URL('.', import.meta.url));
const fichier = join(mkdtempSync(join(tmpdir(), 'robot-')), 'lancer.mjs');
const b = await rolldown({ input: join(ici, 'lancer.ts'), platform: 'node' });
await b.write({ file: fichier, format: 'esm', codeSplitting: false });

const args = process.argv.slice(2);
const lire = (k, d) => (args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d).split(',');
const graines = lire('graines', '1').flatMap((x) => {
  const [a, z] = x.split('-').map(Number);
  return z ? Array.from({ length: z - a + 1 }, (_, i) => a + i) : [a];
});
const reste = args.filter((a) => !/^--(graines|strategies|coeurs)=/.test(a));
const file = lire('strategies', 'mixte').flatMap((s) => graines.map((g) => [`--strategies=${s}`, `--graines=${g}`]));
const jouer = async () => {
  for (let x = file.shift(); x; x = file.shift()) await new Promise((ok) => spawn(process.execPath, ['--max-old-space-size=3000', fichier, ...x, ...reste], { stdio: 'inherit' }).on('exit', ok));
};
await Promise.all(Array.from({ length: Math.min(file.length, Number(lire('coeurs', String(availableParallelism()))[0])) }, jouer));
