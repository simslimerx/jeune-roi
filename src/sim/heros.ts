/**
 * Héros : le jeune roi. Il accompagne une garnison, apprend, trouve des objets. Blessé,
 * il guérit ; il ne meurt jamais.
 *
 * Interprétations retenues :
 *  - `heroPerLevel` vaut dès le niveau 1 (× niveau) ;
 *  - ses 'unitStat' (niveau et objets) ne servent que l'armée qu'il mène ; les autres
 *    effets d'un objet porté valent pour tout le royaume ;
 *  - un pillage vaut la moitié de l'expérience d'un assaut ;
 *  - blessé, il reste avec sa garnison mais ne part pas en mission ; blessé en route, il rentre avec elle.
 */
import type { Effect, FailReason, GameSim, HeroItemDef, HeroSlot, HeroState, Result } from '../contracts';
import { garnison } from './armee';
import { sommeEffets } from './effets';
import type { Jeu } from './etat';
import { annoncer } from './evenements';
import { SUJET, hasard } from './hasard';
import type { SourceEvenements } from './temps';

const non = (reason: FailReason): { ok: false; reason: FailReason } => ({ ok: false, reason });

/** Expérience d'un combat, avant les effets. */
export function xpCombat(jeu: Jeu, genre: 'camp' | 'fort' | 'capitale' | 'raid', tier: number, victoire: boolean): number {
  const x = jeu.bal.heroXp;
  return x[genre] * (1 + x.perTier * tier) * (victoire ? 1 : x.defeatShare);
}

export const xpNiveau = (jeu: Jeu, niveau: number): number => Math.round(jeu.bal.heroXpBase * niveau ** jeu.bal.heroXpPow);
export const valide = (jeu: Jeu): boolean => jeu.armee.heros.gueri === 0;
export const missionHeros = (jeu: Jeu): number => jeu.armee.missions.find((m) => m.heros)?.id ?? -1;

const objet = (jeu: Jeu, id: string): HeroItemDef | undefined => jeu.data.heroItems.find((o) => o.id === id);

/** Effets de son niveau et de ses objets sur l'armée qu'il mène. */
export function effetsHeros(jeu: Jeu): Effect[] {
  const h = jeu.armee.heros;
  const l: Effect[] = jeu.bal.heroPerLevel.map((e) => (e.kind === 'unlock' ? e : { ...e, value: e.value * h.niveau }));
  for (const id of Object.values(h.equipes)) l.push(...(objet(jeu, id)?.effects ?? []));
  return l;
}

export function gagnerXp(jeu: Jeu, base: number): number {
  const h = jeu.armee.heros;
  const xp = Math.round(base * Math.max(0, 1 + sommeEffets(jeu, 'heroXp')));
  h.xp += xp;
  while (h.xp >= xpNiveau(jeu, h.niveau)) {
    h.xp -= xpNiveau(jeu, h.niveau);
    h.niveau++;
    annoncer(jeu, 'heroLevelUp', { level: h.niveau });
  }
  annoncer(jeu, 'heroChanged', {});
  return xp;
}

export function blesserHeros(jeu: Jeu): void {
  jeu.armee.heros.gueri = jeu.etat.gameTime + jeu.bal.heroWoundSec / Math.max(0.1, 1 + sommeEffets(jeu, 'healSpeed'));
  annoncer(jeu, 'heroChanged', {});
}

/** Un objet pour une victoire dans un lieu de ce tier, ou null. Les plus rares sortent moins souvent. */
export function trouverObjet(jeu: Jeu, genre: 'camp' | 'fort' | 'capitale', tier: number, siteId: number): string | null {
  if (hasard(jeu, SUJET.objet, siteId) >= jeu.bal.heroItemChance[genre]) return null;
  const h = jeu.armee.heros;
  const l = jeu.data.heroItems.filter((o) => o.minTier <= tier && !h.objets.includes(o.id));
  let tirage = hasard(jeu, SUJET.objet, siteId, 1) * l.reduce((a, o) => a + 1 / o.rarity, 0);
  for (const o of l) {
    tirage -= 1 / o.rarity;
    if (tirage > 0) continue;
    h.objets.push(o.id);
    annoncer(jeu, 'heroItemFound', { itemId: o.id });
    annoncer(jeu, 'heroChanged', {});
    return o.id;
  }
  return null;
}

function attacher(jeu: Jeu, garnisonId: number): Result {
  if (!garnison(jeu, garnisonId)) return non('invalide');
  if (!valide(jeu) || missionHeros(jeu) >= 0) return non('heros');
  if (garnison(jeu, garnisonId)!.missionId >= 0) return non('occupe-mission');
  jeu.armee.heros.garnisonId = garnisonId;
  annoncer(jeu, 'heroChanged', {});
  return { ok: true };
}

function equiper(jeu: Jeu, id: string | null, slot: HeroSlot): Result {
  const h = jeu.armee.heros;
  if (id === null) delete h.equipes[slot];
  else {
    if (!h.objets.includes(id) || objet(jeu, id)?.slot !== slot) return non('invalide');
    h.equipes[slot] = id;
  }
  jeu.sale.effets = true;
  annoncer(jeu, 'heroChanged', {});
  return { ok: true };
}

export const CONVALESCENCE: SourceEvenements = {
  horloge: 'jeu',
  prochain: (jeu) => (valide(jeu) ? Infinity : jeu.armee.heros.gueri),
  traiter(jeu) {
    jeu.armee.heros.gueri = 0;
    annoncer(jeu, 'heroChanged', {});
  },
};

export function methodesHeros(jeu: Jeu, tenter: <T extends { ok: boolean }>(a: () => T) => T): Pick<GameSim, 'hero' | 'setHeroGarrison' | 'equipItem'> {
  return {
    hero(): HeroState {
      const h = jeu.armee.heros;
      return {
        level: h.niveau, xp: h.xp, xpNext: xpNiveau(jeu, h.niveau), garrisonId: h.garnisonId, missionId: missionHeros(jeu),
        woundedSec: valide(jeu) ? 0 : Math.max(0, h.gueri - jeu.etat.gameTime), items: [...h.objets], equipped: { ...h.equipes }, effects: effetsHeros(jeu),
      };
    },
    setHeroGarrison: (id) => tenter(() => attacher(jeu, id)),
    equipItem: (id, slot) => tenter(() => equiper(jeu, id, slot)),
  };
}
