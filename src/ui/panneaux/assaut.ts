/** Décisions de guerre : assaut devant un lieu, réponse à un raid. */
import type { BattleResult, BattleSetup, MissionTarget } from '../../contracts';
import { livrerBataille } from '../bataille';
import type { Contexte } from '../contexte';
import { bouton, ecrire, h, icone, image } from '../dom';
import type { Panneau } from '../feuille';
import { duree, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, TA } from '../textes.fr';
import { xDe, yDe } from '../carte/cases';
import { cleLieu } from './ficheLieu';
import { ligneValeur } from './commun';
import { blocDefense, panneauCibles } from './mission';
import { panneauRapport } from './rapports';
import { caseCible, nomCible, puceTroupes, raidConnu, relireRaid, resteRaid } from './troupes';

/** Joue la bataille puis applique son résultat, quoi qu'il arrive à l'écran. */
function jouer(c: Contexte, setup: BattleSetup): void {
  c.feuilles.fermer();
  livrerBataille(c, setup, (r: BattleResult) => {
    const rapport = c.sim.applyBattleResult(setup, r);
    relireRaid(c);
    c.feuilles.ouvrir(panneauRapport(c, rapport.id));
  });
}
const refus = (c: Contexte, r: { reason: keyof typeof RAISONS }): void => { jouerSon('erreur'); c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true }); };

export function panneauAssaut(c: Contexte, cible: MissionTarget & { kind: 'site' }): Panneau {
  const { sim, monde } = c;
  const corps = h('div', 'fiche');
  const nom = nomCible(c, cible);
  const rendre = (): void => {
    const p = sim.pendingAssaults().find((x) => x.target.kind === 'site' && x.target.siteId === cible.siteId);
    if (!p) return c.feuilles.fermer();
    const miss = sim.missions().filter((m) => p.missionIds.includes(m.id));
    const somme = miss.reduce((t, m) => t.map((n, k) => n + m.troops[k]!), [0, 0, 0, 0, 0, 0]);
    const b = (action: string, genre: string, texte: string, ico: string, faire: () => void): HTMLElement => {
      const x = bouton(`btn ${genre}`, faire, icone(ico), texte);
      x.dataset.action = action;
      return x;
    };
    corps.replaceChildren(
      h('div', 'fiche-tete', image(cleLieu(c, monde.sites[cible.siteId]!), nom, 'fiche-img'), h('div', 'plein', h('p', 'niveau', TA.genres[p.kind]), puceTroupes(somme, sim.weaponTier().tier), h('p', 'doux', TA.aideAssaut))),
      ...(p.estimate ? [h('div', 'bloc', ligneValeur(TA.chances, `${p.estimate.precise ? '' : '≈ '}${pourcent(p.estimate.winChance)}`, p.estimate.winChance < 0.5 ? 'rouge gros' : 'vert gros'), ligneValeur(TA.pertesPrevues, pourcent(p.estimate.lossRatio)), p.estimate.precise ? null : h('p', 'rouge', TA.incertain))] : []),
      blocDefense(c, cible.siteId),
      h('div', 'rangee-boutons', b('bataille', 'btn-or', TA.bataille, 'attaque', () => {
        const r = sim.prepareAssault(cible);
        if (r.ok) jouer(c, r.setup);
        else refus(c, r);
      })),
      h('div', 'rangee-boutons',
        b('auto', '', TA.auto, 'vitesse', () => {
          const r = sim.autoAssault(cible);
          if (!r.ok) return refus(c, r);
          jouerSon(r.report.victory ? 'victoire' : 'defaite');
          c.feuilles.ouvrir(panneauRapport(c, r.report.id));
        }),
        b('attendre', '', TA.attendre, 'pause', () => c.feuilles.fermer())),
      h('div', 'rangee-boutons', b('rappeler', 'btn-discret', TA.rappelerTout, 'fermer', () => { for (const m of miss) sim.recallMission(m.id); c.feuilles.fermer(); })));
  };
  rendre();
  return { cle: `assaut${cible.siteId}`, titre: nom, icone: 'attaque', corps, rafraichir: rendre };
}

export function panneauRaid(c: Contexte): Panneau {
  const { sim } = c;
  const corps = h('div', 'fiche');
  const reste = h('b', 'minuteur gros');
  const rendre = (): void => {
    const r = raidConnu(c);
    if (!r) return c.feuilles.fermer();
    const protege = [r.campIds.length ? TA.parCamps(r.campIds.length) : '', r.enceinteId >= 0 ? TA.avecRempart : ''].filter(Boolean).join(', ');
    const garnison = bouton('btn', () => {
      const x = sim.answerRaid('garnison');
      relireRaid(c);
      if (!x.ok) return refus(c, x);
      const rapport = sim.reports()[0];
      if (rapport) c.feuilles.ouvrir(panneauRapport(c, rapport.id));
      else c.feuilles.fermer();
    }, TA.laisserFaire);
    garnison.dataset.action = 'raid-garnison';
    const diriger = bouton('btn btn-or', () => {
      const x = sim.answerRaid('bataille');
      if (!x.ok) return refus(c, x);
      if (x.setup) jouer(c, x.setup);
    }, icone('attaque'), TA.dirigerDefense);
    diriger.dataset.action = 'raid-bataille';
    diriger.disabled = !protege;
    corps.replaceChildren(
      h('p', '', TA.raidAide),
      h('div', 'bloc', h('div', 'ligne', h('span', '', TA.reponseDans), reste), ligneValeur(TA.defenseurs, protege || TA.aucunDefenseur, protege ? '' : 'rouge'),
        ligneValeur(TA.chanceGarnison, pourcent(r.garrisonOdds), r.garrisonOdds < 0.5 ? 'rouge gros' : 'vert gros')),
      h('div', 'rangee-boutons', garnison, diriger),
      h('div', 'rangee-boutons', bouton('btn btn-discret', () => c.feuilles.ouvrir(panneauCibles(c, sim.garrisons().filter((g) => g.missionId < 0).map((g) => g.id)), () => c.feuilles.ouvrir(panneauRaid(c))), icone('renfort'), TA.raidEnCours)));
    c.vue.setRing({ x: xDe(r.tile), y: yDe(r.tile), radius: sim.data.balance.raidRadius, color: 0xc63a2e });
    tic();
  };
  const tic = (): void => ecrire(reste, duree(resteRaid(c)));
  rendre();
  return { cle: 'raid', titre: TA.raidTitre, icone: 'raid', corps, rafraichir: rendre, tic, fermer: () => c.vue.setRing(null) };
}
export const caseAssaut = (c: Contexte, siteId: number): number => caseCible(c, { kind: 'site', siteId });
