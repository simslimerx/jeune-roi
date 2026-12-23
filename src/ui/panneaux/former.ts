/** Formation : unité, quantité, destination, prix, puis la file des lots. */
import type { TrainOrder, UnitId } from '../../contracts';
import { nomRessource, texteBatiment, texteUnite } from '../../data';
import { lotMax } from '../armees';
import type { Contexte } from '../contexte';
import { bouton, boutonIcone, cleBatiment, h, icone, image, trace } from '../dom';
import { complet, duree } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { viserCategorie, panneauBatir } from './batir';
import { ligneValeur, marquerCout, puceFlux } from './commun';
import { barreTemps, imageUnite, minuteur, nomCamp } from './troupes';

const LIEUX = ['caserne', 'tir', 'ecurie', 'siege'];
export const formeSoldats = (militaire: string | null): boolean => militaire !== null && LIEUX.includes(militaire);

/** Derniers choix, gardés d'une ouverture à l'autre. */
let unite: UnitId = 'lancier';
let nombre = 10;
let destination = -1;
let batiment = -1;
export const viserGarnison = (id: number): void => { destination = id; };

export function batimentsFormation(c: Contexte): number[] {
  const b = c.sim.state.buildings;
  const l: number[] = [];
  for (let i = 0; i < b.count; i++) if (b.type[i] !== 255 && formeSoldats(c.sim.data.buildings[b.type[i]!]!.military)) l.push(i);
  return l;
}

/** Bloc de formation d'un bâtiment. */
export function blocFormer(c: Contexte, id: number, redessiner: () => void): HTMLElement {
  const { sim } = c;
  const possibles = sim.trainable(id);
  const { tier } = sim.weaponTier();
  if (!possibles.length) return h('div', 'bloc', h('h3', '', TA.former), h('p', 'doux', TA.rienAFormer));
  if (!possibles.includes(unite)) unite = possibles[0]!;
  const garnisons = sim.garrisons();
  const camps = sim.camps();
  const libre = (g: (typeof garnisons)[number]): number => g.capacity - g.used;
  if (!garnisons.some((g) => g.id === destination)) destination = garnisons.find((g) => libre(g) > 0)?.id ?? garnisons[0]?.id ?? -1;
  const g = garnisons.find((x) => x.id === destination);
  const def = sim.data.units[unite];
  const k = sim.kingdomSize();
  const max = lotMax({
    or: sim.state.cheat.infiniteGold ? Infinity : sim.state.gold, prixUnitaire: sim.trainCost(unite, 100).gold / 100, places: g ? libre(g) : 0, taille: def.size,
    soldatsLibres: k.soldiers.max - k.soldiers.used, lot: sim.data.balance.trainBatchMax,
  });
  const n = Math.max(1, nombre);
  const prix = sim.trainCost(unite, n);
  const poser = (v: number): void => { nombre = Math.max(1, Math.min(sim.data.balance.trainBatchMax, v)); redessiner(); };

  const choix = h('div', 'choix-unites', ...possibles.map((u) => {
    const b = bouton('unite', () => { unite = u; redessiner(); }, imageUnite(u, tier, 0, 'unite-img'), h('span', '', texteUnite(u).nom));
    b.setAttribute('aria-pressed', String(u === unite));
    b.dataset.unite = u;
    return b;
  }));
  const vers = h('select', 'champ');
  vers.setAttribute('aria-label', TA.destination);
  for (const x of garnisons) {
    const o = h('option', '', TA.optionGarnison(x.name, nomCamp(c, camps.find((y) => y.id === x.campId)), complet(x.used), complet(x.capacity)));
    o.value = String(x.id);
    o.selected = x.id === destination;
    vers.append(o);
  }
  vers.addEventListener('change', () => { destination = Number(vers.value); vers.blur(); redessiner(); });
  const lancer = marquerCout(bouton('btn btn-or', () => {
    const r = sim.train(id, unite, n, destination);
    jouerSon(r.ok ? 'construction' : 'erreur');
    if (!r.ok) c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
    redessiner();
  }, TA.lancer(complet(prix.gold))), prix.gold);
  lancer.dataset.action = 'former';

  return h('div', 'bloc', h('h3', '', TA.former), choix, h('p', 'doux', texteUnite(unite).desc),
    h('div', 'quantite',
      boutonIcone('rond', T.moins, () => poser(n - 10), trace('moins')), h('b', '', complet(n)),
      ...[10, 50].map((d) => bouton('btn btn-petit', () => poser(n === 1 ? d : n + d), `+${d}`)),
      bouton('btn btn-petit', () => poser(max), TA.max)),
    h('div', 'champ-ligne', h('span', '', TA.destination), vers),
    ligneValeur(TA.duree, duree(prix.sec)),
    h('div', 'ligne', h('span', '', TA.enPlus), h('span', 'puces', ...prix.upkeep.map((f) => puceFlux(f)))),
    h('div', 'rangee-boutons', lancer));
}

export function ligneLot(c: Contexte, o: TrainOrder, redessiner: () => void): HTMLElement {
  const { sim } = c;
  const t = sim.state.gameTime;
  const g = sim.garrisons().find((x) => x.id === o.garrisonId);
  // Le lot entier, au rythme actuel : ce qui est fait compte dans la barre.
  const parSoldat = o.count > o.done ? o.totalSec / (o.count - o.done) : 0;
  return h('div', 'lot', imageUnite(o.unit, sim.weaponTier().tier),
    h('div', '', h('div', 'ligne', h('span', '', TA.avancement(o.done, o.count, texteUnite(o.unit).nom)), minuteur(t + o.totalSec)), barreTemps(t - o.done * parSoldat, t + o.totalSec), h('small', 'doux', g?.name ?? '')),
    boutonIcone('rond', TA.annulerLot, () => {
      const r = sim.cancelTrain(o.id);
      if (r.ok) c.toasts.montrer({ texte: TA.lotRembourse(complet(r.refund)), image: 'i.or' });
      redessiner();
    }, trace('croix')));
}
export function blocFile(c: Contexte, id: number | null, redessiner: () => void): HTMLElement {
  const l = c.sim.trainQueue().filter((o) => id === null || o.buildingId === id);
  return h('div', 'bloc', h('h3', '', TA.file), ...(l.length ? l.map((o) => ligneLot(c, o, redessiner)) : [h('p', 'doux', TA.fileVide)]));
}

/** Onglet « Former » de la Place d'armes. */
export function ongletFormer(c: Contexte, redessiner: () => void): HTMLElement[] {
  const l = batimentsFormation(c);
  if (!l.length) {
    return [h('p', '', TA.aucunBatiment), h('div', 'rangee-boutons', bouton('btn btn-or', () => { viserCategorie('militaire'); c.feuilles.ouvrir(panneauBatir(c)); }, icone('construire'), TA.batirMilitaire))];
  }
  if (!l.includes(batiment)) batiment = l[0]!;
  const b = c.sim.state.buildings;
  return [
    h('div', 'puces-choix', ...l.map((i) => {
      const d = c.sim.data.buildings[b.type[i]!]!;
      const nom = texteBatiment(d.id).nom;
      const x = bouton('choix choix-image', () => { batiment = i; redessiner(); }, image(cleBatiment(d.id, b.level[i]!), nom), nom);
      x.setAttribute('aria-pressed', String(i === batiment));
      x.dataset.formation = d.id;
      return x;
    })),
    blocFormer(c, batiment, redessiner), blocFile(c, null, redessiner),
  ];
}
export const nomsRessources = (l: readonly number[]): string => l.map((r) => nomRessource(r).toLowerCase()).join(', ');
