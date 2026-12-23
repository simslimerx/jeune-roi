/** Fiches d'une case vide de notre domaine et d'un lieu de la carte. */
import { Deposit, SiteKind, SiteState } from '../../contracts';
import type { Site } from '../../contracts';
import { nomDeSite, nomGisement, nomNiveauVillage, recitCratere, recitLegende, royaume, texteTerrain } from '../../data';
import { bouton, h, icone, image } from '../dom';
import type { Contexte } from '../contexte';
import type { Panneau } from '../feuille';
import { complet } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { caseDe, cheminVers, possedee, xDe, yDe } from '../carte/cases';
import { panneauAssaut } from './assaut';
import { panneauBatir } from './batir';
import { marquerCout, majCouts } from './commun';
import { blocDefense, panneauMission } from './mission';

const CLES: Record<SiteKind, string> = {
  [SiteKind.Village]: 'village', [SiteKind.Camp]: 'camp', [SiteKind.Fort]: 'fort', [SiteKind.Capitale]: 'capitale',
  [SiteKind.Legende]: 'legende', [SiteKind.Tresor]: 'tresor', [SiteKind.Cratere]: 'cratere',
};
export function cleLieu(c: Contexte, s: Site): string {
  if (s.kind === SiteKind.Village) return `s.village.${c.sim.state.villageLevel[s.id] ?? 0}`;
  return `s.${CLES[s.kind]}.${c.sim.state.siteState[s.id]! >= SiteState.Acquis ? 1 : 0}`;
}

export function panneauCase(c: Contexte, tile: number): Panneau {
  const { sim, monde } = c;
  const terrain = monde.terrain[tile]!;
  const t = texteTerrain(terrain);
  const g = monde.deposit[tile]!;
  const b = bouton('btn btn-or', () => c.feuilles.ouvrir(panneauBatir(c, tile)), T.batirIci);
  b.dataset.action = 'batir-ici';
  const corps = h('div', 'fiche',
    h('div', 'fiche-tete', image(`t.${terrain}.0`, t.nom, 'fiche-img'), h('div', '', h('p', 'niveau', T.caseATo), h('p', 'doux', t.desc))),
    h('div', 'puces',
      g !== Deposit.Aucun ? h('span', 'puce bon', image(`d.${g}`, nomGisement(g)), nomGisement(g)) : null,
      h('span', 'puce', image('i.or', T.or), T.impot(String(sim.data.balance.tileTaxPerMin[terrain]!).replace('.', ','))),
      h('span', 'puce', image('i.autorite', T.cAutorite), T.autoriteCase(sim.state.authority[tile]!))),
    h('div', 'rangee-boutons', b));
  c.vue.setOverlay(2, [tile], 0xfff27a, 0.4);
  return { cle: `case${tile}`, titre: t.nom, corps, fermer: () => c.vue.setOverlay(2, null) };
}

export function panneauLieu(c: Contexte, id: number): Panneau {
  const { sim, monde } = c;
  const s = monde.sites[id]!;
  const tile = caseDe(s.x, s.y);
  const nom = nomDeSite(s, monde.seed);
  const corps = h('div', 'fiche');

  const rendre = (): void => {
    const etat = sim.state.siteState[id]!;
    const acquis = etat >= SiteState.Acquis;
    const niveau = sim.state.villageLevel[id]!;
    const textes: string[] = [];
    const boutons: HTMLElement[] = [];
    const blocs: HTMLElement[] = [];
    if (s.kind === SiteKind.Village) textes.push(!acquis ? T.villageAbandonne : etat === SiteState.Relie ? T.villageRelie : T.villageRallie);
    else if (s.kind === SiteKind.Legende) textes.push(acquis ? recitLegende(s.legendId).texte : T.legendeVue);
    else if (s.kind === SiteKind.Cratere) textes.push(recitCratere(s.legendId).texte);
    else if (s.kind === SiteKind.Tresor) textes.push(acquis ? T.tresorPris : T.tresorVu);
    else if (acquis) textes.push(s.kind === SiteKind.Capitale ? TA.vassal : T.soumis);
    else {
      textes.push(T.garde(Math.round(s.guardRadius)));
      blocs.push(blocDefense(c, id));
      const cible = { kind: 'site', siteId: id } as const;
      const mission = (genre: 'espionnage' | 'pillage' | 'attaque', classe: string): void => {
        const b = bouton(`btn ${classe}`, () => c.feuilles.ouvrir(panneauMission(c, cible, genre), () => c.feuilles.ouvrir(panneauLieu(c, id))), icone(genre), TA.genres[genre]);
        b.dataset.mission = genre;
        boutons.push(b);
      };
      if (sim.missions().some((m) => m.state === 'sur-place' && m.target.kind === 'site' && m.target.siteId === id)) {
        boutons.push(bouton('btn btn-or', () => c.feuilles.ouvrir(panneauAssaut(c, cible)), icone('attaque'), TA.decider));
      }
      mission('espionnage', '');
      mission('pillage', '');
      mission('attaque', 'btn-or');
      const prix = sim.bribeCost(id);
      if (sim.reachSite(id).via === null) textes.push(T.horsAtteinte);
      else {
        const b = marquerCout(bouton('btn', () => {
          const r = sim.bribeSite(id);
          jouerSon(r.ok ? 'decouverte' : 'erreur');
          c.toasts.montrer(r.ok ? { texte: T.lieuSoumis(nom), image: cleLieu(c, s), fete: true } : { texte: RAISONS[r.reason], erreur: true });
          rendre();
        }, icone('or'), T.soumettre(complet(prix))), prix);
        b.dataset.action = 'soumettre';
        boutons.push(b);
      }
    }
    // Un lieu libre se gagne en achetant sa case, chemin compris.
    if (s.guardRadius === 0 && !possedee(c, tile)) {
      const l = cheminVers(c, tile, 60);
      const d = l ? sim.quoteTiles(l) : null;
      if (d?.tiles.length === l?.length && d && l) {
        const b = marquerCout(bouton('btn btn-or', () => {
          const r = sim.buyTiles(l);
          jouerSon(r.ok ? 'achat' : 'erreur');
          if (!r.ok) c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
          rendre();
        }, l.length > 1 ? T.acheterCheminLieu(T.nCases(complet(l.length), l.length), complet(d.totalCost)) : T.acheterLieu(complet(d.totalCost))), d.totalCost);
        b.dataset.action = 'acheter-lieu';
        boutons.push(b);
        c.vue.setOverlay(2, l, 0xfff27a, 0.45);
      } else {
        textes.push(d && d.rejected.debit ? RAISONS.debit : T.tropLoin);
        c.vue.setOverlay(2, null);
      }
    } else c.vue.setOverlay(2, null);
    corps.replaceChildren(
      h('div', 'fiche-tete', image(cleLieu(c, s), nom, 'fiche-img'),
        h('div', '', h('p', 'niveau', T.lieux[s.kind]!, niveau ? ` · ${nomNiveauVillage(niveau)}` : ''),
          s.realm >= 0 ? h('p', '', T.royaumeDe(royaume(s.realm).nom)) : null,
          s.guardRadius > 0 ? h('p', '', T.difficulte(s.tier)) : null)),
      ...textes.map((t) => h('p', t.length > 120 ? 'recit' : '', t)),
      ...blocs,
      ...(boutons.length ? [h('div', 'rangee-boutons', ...boutons)] : []));
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
    c.vue.setRing(s.guardRadius > 0 && !acquis ? { x: xDe(tile), y: yDe(tile), radius: s.guardRadius, color: 0xc63a2e } : null);
  };
  rendre();
  return {
    cle: `lieu${id}`, titre: nom, corps, rafraichir: rendre,
    tic: () => majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold),
    fermer: () => { c.vue.setRing(null); c.vue.setOverlay(2, null); },
  };
}
