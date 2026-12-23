/** Envoyer des garnisons : choix de la cible, du genre de mission, des troupes, puis confirmation. */
import { SiteKind, SiteState } from '../../contracts';
import type { MissionKind, MissionTarget } from '../../contracts';
import { nomDeSite, texteNiveauArmes } from '../../data';
import { aEclaireur, compte, distance } from '../armees';
import { caseDe } from '../carte/cases';
import type { Contexte } from '../contexte';
import { bouton, h, icone, image, trace } from '../dom';
import type { Panneau } from '../feuille';
import { complet, duree, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { cleLieu } from './ficheLieu';
import { ligneValeur } from './commun';
import { caseCible, nomCamp, nomCible, puceTroupes, raidConnu } from './troupes';

const PAGE = 12;
const GENRES: Record<MissionTarget['kind'], MissionKind[]> = { site: ['espionnage', 'pillage', 'attaque'], camp: ['renfort'], enceinte: ['renfort'], raid: ['renfort'] };

/** Ce que l'on sait de la défense d'un lieu. */
export function blocDefense(c: Contexte, siteId: number): HTMLElement {
  const i = c.sim.siteIntel(siteId);
  if (!i) return h('p', 'doux', TA.defenseInconnue);
  return h('div', 'bloc', h('div', 'carte-tete', h('h3', '', TA.defense), h('small', 'doux', TA.ilYA(duree(c.sim.state.gameTime - i.at)))),
    puceTroupes(i.troops, i.weaponTier, 1),
    ligneValeur(TA.leursArmes, texteNiveauArmes(i.weaponTier).nom),
    i.walls > 0 ? ligneValeur(TA.murs, complet(i.walls)) : null,
    ligneValeur(TA.butinAttendu, T.prix(complet(i.loot))));
}

export function panneauMission(c: Contexte, cible: MissionTarget, genre: MissionKind = GENRES[cible.kind][GENRES[cible.kind].length - 1]!, choisies: number[] = []): Panneau {
  const { sim, monde } = c;
  const corps = h('div', 'liste');
  const but = caseCible(c, cible);
  const nom = nomCible(c, cible);
  const choix = new Set(choisies);
  let affichees = PAGE;

  const rendre = (): void => {
    const camps = new Map(sim.camps().map((x) => [x.id, x]));
    const { tier } = sim.weaponTier();
    const toutes = sim.garrisons();
    for (const id of [...choix]) if (!toutes.some((g) => g.id === id && g.missionId < 0 && compte(g.troops) > 0)) choix.delete(id);
    const pretes = toutes
      .filter((g) => g.missionId < 0 && compte(g.troops) > 0 && !(cible.kind === 'camp' && g.campId === cible.campId) && (genre !== 'espionnage' || aEclaireur(g.troops, sim.data)))
      .map((g) => ({ g, d: distance(camps.get(g.campId)!.tile, but) })).sort((a, b) => a.d - b.d);
    for (const id of [...choix]) if (!pretes.some((x) => x.g.id === id)) choix.delete(id);
    // Une seule garnison possible : inutile de la faire choisir.
    if (!choix.size && pretes.length === 1) choix.add(pretes[0]!.g.id);
    const enRoute = sim.missions().filter((m) => m.state !== 'retour' && JSON.stringify(m.target) === JSON.stringify(cible)).length;

    const ids = [...choix];
    const q = ids.length ? sim.quoteMission(genre, ids, cible) : null;
    const devis: HTMLElement[] = [];
    if (q?.ok) {
      devis.push(ligneValeur(TA.trajet, duree(Math.max(...q.quotes.map((x) => x.travelSec)))));
      const mer = q.quotes.find((x) => x.viaSea);
      if (mer) devis.push(h('p', 'puce', icone('bateau'), TA.parMer(complet(mer.shipCapacity))));
      if (genre === 'attaque' || genre === 'pillage') {
        const e = q.estimate;
        if (e) {
          devis.push(ligneValeur(TA.chances, `${e.precise ? '' : '≈ '}${pourcent(e.winChance)}`, e.winChance < 0.5 ? 'rouge gros' : 'vert gros'), ligneValeur(TA.pertesPrevues, pourcent(e.lossRatio)));
          if (!e.precise) devis.push(h('p', 'rouge', TA.incertain));
        } else devis.push(h('p', 'doux', TA.chanceInconnue));
      }
    } else if (q) devis.push(h('p', 'rouge', q.reason === 'troupes' ? (genre === 'espionnage' ? TA.sansEclaireur : TA.sansMur) : RAISONS[q.reason]));
    const partir = bouton('btn btn-or', () => {
      const r = sim.sendMission(genre, ids, cible);
      jouerSon(r.ok ? 'charge' : 'erreur');
      if (!r.ok) return void c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
      c.toasts.montrer({ texte: TA.partis(nom), image: `i.${genre}` });
      c.feuilles.fermer();
    }, icone(genre), TA.partir[genre]);
    partir.disabled = !q?.ok;
    partir.dataset.action = 'partir';

    corps.replaceChildren(
      ...(GENRES[cible.kind].length > 1 ? [h('div', 'segments', ...GENRES[cible.kind].map((k) => {
        const b = bouton('segment', () => { genre = k; rendre(); }, TA.genres[k]);
        b.setAttribute('aria-pressed', String(k === genre));
        b.dataset.genre = k;
        return b;
      }))] : []),
      h('p', 'doux', TA.aideGenres[genre]),
      ...(cible.kind === 'site' ? [blocDefense(c, cible.siteId)] : []),
      ...(enRoute ? [h('p', 'bon', TA.enChemin(enRoute))] : []),
      h('h3', '', pretes.length ? TA.garnisonsProches : TA.aucuneDisponible),
      ...pretes.slice(0, affichees).map(({ g, d }) => {
        const b = bouton('garnison', () => { if (!choix.delete(g.id)) choix.add(g.id); rendre(); }, h('span', 'coche', trace('valider')),
          h('span', 'garnison-corps', h('span', 'carte-tete', h('strong', '', g.name), g.hero ? image('i.heros', TA.avecRoi) : null), h('small', 'doux', `${nomCamp(c, camps.get(g.campId))}, ${TA.distance(complet(d))}`), puceTroupes(g.troops, tier)));
        b.setAttribute('aria-pressed', String(choix.has(g.id)));
        b.dataset.garnison = String(g.id);
        return b;
      }),
      ...(pretes.length > affichees ? [bouton('btn', () => { affichees += PAGE * 2; rendre(); }, TA.suite(Math.min(PAGE * 2, pretes.length - affichees)))] : []),
      h('div', 'pied-colle', ...devis, h('div', 'rangee-boutons', partir)));
  };
  rendre();
  return { cle: `mission${JSON.stringify(cible)}`, titre: nom, icone: genre, taille: 'haut', corps, rafraichir: rendre };
}

/** Garnisons choisies d'abord, cible ensuite. */
export function panneauCibles(c: Contexte, garnisons: number[]): Panneau {
  const { sim, monde } = c;
  const corps = h('div', 'liste');
  const vers = (t: MissionTarget, k?: MissionKind): void => c.feuilles.ouvrir(panneauMission(c, t, k, garnisons), () => c.feuilles.ouvrir(panneauCibles(c, garnisons)));
  let affichees = PAGE;
  const rendre = (): void => {
    const camps = sim.camps();
    const depart = camps.find((x) => x.id === sim.garrisons().find((g) => g.id === garnisons[0])?.campId)?.tile ?? caseDe(monde.startX, monde.startY);
    const ligne = (cle: string, nom: string, detail: string, faire: () => void): HTMLElement =>
      bouton('carte-bat', faire, image(cle, nom, 'carte-img petit'), h('span', 'carte-corps', h('strong', '', nom), h('small', 'doux', detail)));
    const lieux = monde.sites.filter((s) => (s.kind === SiteKind.Camp || s.kind === SiteKind.Fort || s.kind === SiteKind.Capitale) && sim.state.siteState[s.id] === SiteState.Vu)
      .map((s) => ({ s, d: distance(depart, caseDe(s.x, s.y)) })).sort((a, b) => a.d - b.d);
    const siennes = new Set(sim.garrisons().filter((g) => garnisons.includes(g.id)).map((g) => g.campId));
    const autres = camps.filter((x) => !(siennes.size === 1 && siennes.has(x.id)));
    const murs = sim.enceintes();
    const raid = raidConnu(c);
    corps.replaceChildren(
      ...(raid ? [h('h3', 'rouge', TA.raidEnCours), ligne('i.raid', TA.raidTitre, TA.distance(complet(distance(depart, raid.tile))), () => vers({ kind: 'raid', raidId: raid.id }))] : []),
      h('h3', '', TA.lieuxConnus),
      ...(lieux.length ? lieux.slice(0, affichees).map(({ s, d }) => ligne(cleLieu(c, s), nomDeSite(s, monde.seed), `${T.lieux[s.kind]}, ${T.difficulte(s.tier).toLowerCase()}, ${TA.distance(complet(d))}`, () => vers({ kind: 'site', siteId: s.id }))) : [h('p', 'doux', TA.aucunLieu)]),
      ...(lieux.length > affichees ? [bouton('btn', () => { affichees += PAGE; rendre(); }, T.plus)] : []),
      ...(autres.length ? [h('h3', '', TA.mesCamps), ...autres.map((x) => ligne('b.camp', nomCamp(c, x), TA.distance(complet(distance(depart, x.tile))), () => vers({ kind: 'camp', campId: x.id })))] : []),
      ...(murs.length ? [h('h3', '', TA.mesEnceintes), ...murs.map((e) => ligne('i.rempart', TA.enceinteDe(complet(e.tiles.length)), TA.distance(complet(distance(depart, e.tiles[0]!))), () => vers({ kind: 'enceinte', enceinteId: e.id })))] : []));
  };
  rendre();
  return { cle: 'cibles', titre: TA.choisirCible, icone: 'attaque', taille: 'haut', corps };
}
