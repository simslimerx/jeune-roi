/**
 * Lanceur : joue des parties entières et écrit leurs rapports.
 *
 *   node tests/robot/lancer.mjs [options]        (compile puis répartit sur les cœurs)
 *   npx tsx tests/robot/lancer.ts [options]      (si tsx est installé ; une partie à la fois)
 *
 *   --graines=1,2,3 ou 1-10     --strategies=mixte,guerrier,marchand   --optimal
 *   --villages=400 --camps=60 --capitales=8      --heures=40           --souverain   --journal
 *   --sortie=dossier            --nom=étiquette
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { heures } from './chronique';
import { jouerPartie } from './partie';
import type { Strategie } from './robot';

const args = new Map(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.join('=') || 'oui'] as const;
}));
const nombre = (k: string, d: number): number => Number(args.get(k) ?? d);
const liste = (k: string, d: string): string[] => (args.get(k) ?? d).split(',');
const graines = liste('graines', '1').flatMap((x) => {
  const [a, b] = x.split('-').map(Number);
  return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
});
const sortie = args.get('sortie') ?? '/tmp/claude-0/s/863575754736/scratchpad/robot';
mkdirSync(sortie, { recursive: true });

for (const strategie of liste('strategies', 'mixte') as Strategie[]) for (const seed of graines) {
  const monde = { seed, villages: nombre('villages', 400), camps: nombre('camps', 60), capitals: nombre('capitales', 8) };
  const humain = !args.has('optimal');
  const nom = `${args.get('nom') ?? 'partie'}-${strategie}-${humain ? 'humain' : 'optimal'}-g${seed}-v${monde.villages}-b${monde.camps}-c${monde.capitals}`;
  const debut = Date.now();
  let texte: string;
  try {
    const r = jouerPartie(monde, { strategie, humain, graine: seed, maxHeures: nombre('heures', 40), souverain: args.has('souverain'), journal: args.has('journal'), maxCalcul: nombre('calcul', 900) });
    const c = r.chronique;
    const x = c.rapport() as ReturnType<typeof c.rapport> & { bilan: { battlesWon: number } };
    writeFileSync(`${sortie}/${nom}.json`, JSON.stringify({ ...x, calculSec: (Date.now() - debut) / 1000 }, null, 1));
    if (args.has('journal')) writeFileSync(`${sortie}/${nom}.journal.txt`, c.journal.join('\n'));
    const l = [
      `${nom} : ${c.couronnement >= 0 ? `couronné à ${heures(c.couronnement)}` : `PAS COURONNÉ (${heures(r.t)}${r.arret ? `, ${r.arret}` : ''})`}${c.souverain >= 0 ? `, souverain à ${heures(c.souverain)}` : ''} ; calcul ${((Date.now() - debut) / 1000).toFixed(0)} s`,
      `  rangs : ${Object.entries(c.rangs).map(([k, t]) => `${k} ${heures(t)}`).join(', ')}`,
      `  1re case ${c.premiereCase.toFixed(0)} s ; 1re heure, plus long intervalle : sans achat possible ${c.trous.heure1.possible.toFixed(0)} s, sans achat utile possible ${c.trous.heure1.utile.toFixed(0)} s (à ${heures(c.trous.heure1.utileA)}), sans achat fait ${c.trous.heure1.fait.toFixed(0)} s (à ${heures(c.trous.heure1.faitA)}) ; toute la partie, sans achat fait ${c.trous.partie.fait.toFixed(0)} s (à ${heures(c.trous.partie.faitA)})`,
      '   temps    or/min        or     cases/plafond   Pop.  bât. soldats/max  armes villages rech. recettes camps forts cap. mer îles Aut.',
      ...c.points.map((p) => `  ${heures(p.t).padStart(7)} ${String(p.orMin).padStart(9)} ${String(p.or).padStart(9)} ${`${p.cases}/${p.casesMax}`.padStart(15)} ${String(p.population).padStart(6)} ${String(p.batiments).padStart(5)} ${`${p.soldats}/${p.soldatsMax}`.padStart(11)} ${String(p.armes).padStart(5)} ${String(p.villages).padStart(8)} ${String(p.recherches).padStart(5)} ${String(p.recettes).padStart(8)} ${String(p.camps).padStart(5)} ${String(p.forts).padStart(5)} ${String(p.capitales).padStart(4)} ${String(p.routesMer).padStart(3)} ${String(p.iles).padStart(4)} ${p.autorite}`),
      `  or par source à la fin : ${JSON.stringify(c.orParSource)}`,
      `  dépenses : ${Object.entries(c.parGenre).map(([k, v]) => `${k} ${v.n}×/${Math.round(v.or)}`).join(', ')}`,
      `  attentes (s) : ${JSON.stringify(Object.fromEntries(Object.entries(c.attentes).map(([k, v]) => [k, Math.round(v)])))} ; plafonds : ${JSON.stringify(c.limites)} ; échecs : ${JSON.stringify(c.echecs)}`,
      `  batailles ${r.guerre.combats.filter((b) => b.victoire).length} gagnées, ${r.guerre.combats.filter((b) => !b.victoire).length} perdues ; ${r.guerre.paiements.length} lieux payés ; ${r.guerre.espionnages} espionnages`,
      `  jamais produites : ${x.jamaisProduites} ; bâtiments jamais : ${x.batimentsJamais} ; recettes jamais (${(x.recettesJamais as string[]).length}) : ${x.recettesJamais}`,
      ...c.evenements.map((e) => `    ${e}`),
    ];
    texte = l.join('\n');
  } catch (e) {
    texte = `${nom} : ERREUR ${(e as Error).stack}`;
  }
  writeFileSync(`${sortie}/${nom}.txt`, `${texte}\n`);
  console.log(args.has('bref') ? texte.split('\n').slice(0, 3).join('\n') : texte);
}
