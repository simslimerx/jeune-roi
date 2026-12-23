// Vérifie que chaque chose du jeu a son image. Ne dépend pas de src/data : on lui passe les données.
import { DEPOSIT_COUNT, RES_CATEGORIES, RES_KEYS, SHIP_IDS, TERRAIN_COUNT, UNIT_IDS, type GameData } from '../contracts';
import { ART } from './index';

const suite = (n: number, de = 0): number[] => Array.from({ length: n }, (_, i) => i + de);

/** Toutes les clés que le jeu peut demander avec ces données. */
export function clesAttendues(d: Pick<GameData, 'buildings' | 'heroItems' | 'research'>): string[] {
  const c: string[] = [];
  for (const t of suite(TERRAIN_COUNT)) c.push(...suite(4).flatMap((v) => [`t.${t}.${v}`, `g.${t}.${v}`]), ...suite(6).map((v) => `m.${t}.${v}`));
  c.push(...suite(DEPOSIT_COUNT - 1, 1).map((k) => `d.${k}`));
  const enPlus = d.research.reduce((s, r) => s + r.effects.reduce((q, e) => q + (e.kind === 'buildingMaxLevel' ? e.value : 0), 0), 0);
  for (const b of d.buildings) {
    if (b.wall) continue; // remparts, portes et tours : clés 'w.*'
    const max = b.maxLevel + (b.fixedMaxLevel ? 0 : enPlus);
    c.push(...suite(max, 1).map((n) => (n === 1 ? `b.${b.id}` : `b.${b.id}@${n}`)));
  }
  for (const k of ['camp', 'fort', 'capitale', 'legende', 'tresor', 'cratere']) c.push(`s.${k}.0`, `s.${k}.1`);
  c.push(...suite(6).map((n) => `s.village.${n}`));
  for (const u of UNIT_IDS) for (const camp of [0, 1]) c.push(...suite(7, 1).map((n) => `u.${u}.${camp}.${n}`));
  for (const s of SHIP_IDS) c.push(`n.${s}`, `n.${s}@2`, `n.${s}@3`);
  for (const n of [1, 2, 3]) {
    c.push(...suite(16).flatMap((m) => [`w.${n}.${m}`, `r.${n}.${m}`]), `w.${n}.porte.h`, `w.${n}.porte.v`, `w.${n}.tour`);
    c.push(...['pont', 'grandpont'].flatMap((p) => [`r.${n}.${p}.h`, `r.${n}.${p}.v`]));
  }
  c.push('w.garde.lancier', 'w.garde.archer', 'w.garde.epeiste', 'h.roi', ...d.heroItems.map((o) => `h.${o.id}`));
  c.push('x.troupe', 'x.charrette', 'x.marcheur', ...suite(4).flatMap((i) => [`x.fumee.${i}`, `x.drapeau.${i}`, `b.moulin.${i}`]), ...suite(3).map((i) => `b.scierie.${i}`));
  const icones = [
    ...RES_KEYS, ...RES_CATEGORIES.map((k) => `cat.${k}`), ...suite(7).map((n) => `rang.${n}`),
    'or', 'autorite', 'population', 'route', 'armee', 'agriculture', 'industrie', 'commerce', 'attaque', 'pillage', 'espionnage', 'renfort',
    'pinceau', 'zone', 'construire', 'demolir', 'recherche', 'entrepot', 'livre', 'carte', 'options', 'pause', 'vitesse', 'sauver', 'rapport', 'heros', 'bateau', 'rempart', 'catalogue', 'objectif', 'raid', 'fermer', 'valider',
  ];
  return [...c, ...icones.map((i) => `i.${i}`)];
}

/** Clés manquantes ou vides ; [] quand tout est dessiné. */
export const verifierArt = (d: Pick<GameData, 'buildings' | 'heroItems' | 'research'>): string[] => clesAttendues(d).filter((k) => !ART.svg(k).startsWith('<svg'));
