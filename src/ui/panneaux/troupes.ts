/** Morceaux d'affichage de l'armée, partagés par les fiches. */
import { MAP_SIZE, UNIT_IDS } from '../../contracts';
import type { CampInfo, MissionTarget, Troops, UnitId } from '../../contracts';
import { nomDeCamp, nomDeSite, texteUnite } from '../../data';
import { compte } from '../armees';
import type { Contexte } from '../contexte';
import { bouton, boutonIcone, ecrire, h, image, trace } from '../dom';
import { complet, duree } from '../format';
import { T, TA } from '../textes.fr';
import { caseDe } from '../carte/cases';

export const imageUnite = (u: UnitId, tier: number, camp: 0 | 1 = 0, classe = 'ico-unite'): HTMLElement => image(`u.${u}.${camp}.${tier}`, texteUnite(u).nom, classe);

/** Composition en icônes : seulement les types présents. */
export function puceTroupes(t: Troops, tier: number, camp: 0 | 1 = 0): HTMLElement {
  if (!compte(t)) return h('span', 'doux', TA.personne);
  return h('span', 'troupes', ...UNIT_IDS.flatMap((u, k) => {
    if (!t[k]) return [];
    const p = h('span', 'puce', imageUnite(u, tier, camp), h('b', '', complet(t[k]!)));
    p.title = texteUnite(u).nom;
    p.setAttribute('aria-label', `${texteUnite(u).nom} : ${t[k]}`);
    return [p];
  }));
}

/** Nom d'un camp : celui d'un lieu, tiré de sa case ; le château garde le sien. */
export const nomCamp = (c: Contexte, i: CampInfo | undefined): string => (!i ? '' : i.isCastle ? TA.chateau : nomDeCamp(i.tile, c.monde.seed));

export function caseCible(c: Contexte, t: MissionTarget): number {
  const { sim, monde } = c;
  switch (t.kind) {
    case 'site': { const s = monde.sites[t.siteId]!; return caseDe(s.x, s.y); }
    case 'camp': return sim.state.buildings.tile[t.campId]!;
    case 'enceinte': return sim.enceintes().find((e) => e.id === t.enceinteId)?.tiles[0] ?? 0;
    case 'raid': return raidConnu(c)?.tile ?? monde.startY * MAP_SIZE + monde.startX;
  }
}
export function nomCible(c: Contexte, t: MissionTarget): string {
  switch (t.kind) {
    case 'site': return nomDeSite(c.monde.sites[t.siteId]!, c.monde.seed);
    case 'camp': return nomCamp(c, c.sim.camps().find((x) => x.id === t.campId));
    case 'enceinte': return TA.enceinteDe(complet(c.sim.enceintes().find((e) => e.id === t.enceinteId)?.tiles.length ?? 0));
    case 'raid': return TA.frontiere.toLowerCase();
  }
}

/** Le raid en cours. L'estimation coûte plusieurs batailles simulées : on ne la refait pas à chaque passage. */
let raid: { info: NonNullable<ReturnType<Contexte['sim']['pendingRaid']>>; limite: number } | null = null;
export function relireRaid(c: Contexte): void {
  const info = c.sim.pendingRaid();
  raid = info && { info, limite: c.sim.state.realTime + info.secondsLeft };
}
export const raidConnu = (_c: Contexte): (NonNullable<typeof raid>['info']) | null => raid?.info ?? null;
export const resteRaid = (c: Contexte): number => (raid ? Math.max(0, raid.limite - c.sim.state.realTime) : 0);

/** Compte à rebours en temps de jeu, tenu à jour par `majMinuteurs`. */
export function minuteur(finJeu: number): HTMLElement {
  const e = h('b', 'minuteur');
  e.dataset.fin = String(finJeu);
  return e;
}
/** Barre qui avance toute seule entre deux dates de jeu. */
export function barreTemps(debut: number, fin: number): HTMLElement {
  const plein = h('span');
  plein.dataset.debut = String(debut);
  plein.dataset.terme = String(fin);
  return h('span', 'jauge', plein);
}
export function majMinuteurs(racine: ParentNode, temps: number): void {
  for (const e of racine.querySelectorAll<HTMLElement>('[data-fin]')) ecrire(e, duree(Number(e.dataset.fin) - temps));
  for (const e of racine.querySelectorAll<HTMLElement>('[data-terme]')) {
    const a = Number(e.dataset.debut), b = Number(e.dataset.terme);
    e.style.width = `${Math.max(0, Math.min(1, (temps - a) / Math.max(0.01, b - a))) * 100}%`;
  }
}

/** Choix d'un nombre de soldats par type, borné par `dispo`. `lire` rend la sélection. */
export function choixTroupes(dispo: Troops, tier: number, surChange: (t: Troops) => void): HTMLElement {
  const t = dispo.map(() => 0);
  return h('div', 'choix-troupes', ...UNIT_IDS.flatMap((u, k) => {
    const max = dispo[k]!;
    if (!max) return [];
    const n = h('b', '', '0');
    const nom = texteUnite(u).nom;
    const poser = (v: number): void => { t[k] = Math.max(0, Math.min(max, v)); ecrire(n, `${t[k]} / ${max}`); surChange([...t]); };
    poser(0);
    const pas = max > 60 ? 10 : max > 20 ? 5 : 1;
    return [h('div', 'ligne-troupe', imageUnite(u, tier), h('span', '', nom),
      boutonIcone('rond', `${T.moins} : ${nom}`, () => poser(t[k]! - pas), trace('moins')), n,
      boutonIcone('rond', `${T.plus} : ${nom}`, () => poser(t[k]! + pas), trace('plus')),
      bouton('btn btn-petit', () => poser(max), TA.max))];
  }));
}
