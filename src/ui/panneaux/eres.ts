/** Grands moments : couronnement, Souverain du monde, Ères. */
import type { EraMode, GameSummary } from '../../contracts';
import { texteEre } from '../../data';
import type { Contexte } from '../contexte';
import { bouton, h, image } from '../dom';
import { dialogue } from '../feuille';
import { abrege, complet, duree } from '../format';
import { jouerSon } from '../sons';
import { TA } from '../textes.fr';
import { ligneValeur } from './commun';

function bilan(b: GameSummary): HTMLElement {
  return h('div', 'bloc bilan', ligneValeur(TA.temps, duree(b.gameTime)), ligneValeur(TA.orGagne, abrege(b.goldEarned)),
    ...(Object.keys(TA.bilan) as (keyof typeof TA.bilan)[]).map((k) => ligneValeur(TA.bilan[k], complet(b[k]))),
    b.cheated ? h('p', 'doux', TA.avecTriche) : null);
}

/** Grand écran de fin de règne. Rend « continuer » si on touche à côté. */
export function grandMoment(c: Contexte, t: { titre: string; texte: string; continuer: string }, cle: string, nouvelle?: { nom: string; faire: () => void }): void {
  void dialogue<boolean>(t.titre, (ok) => {
    const b = bouton('btn btn-or', () => ok(true), t.continuer);
    b.dataset.action = 'regner';
    return [
      image(cle, t.titre, 'grand-image'), h('p', 'recit', t.texte), bilan(c.sim.summary()),
      h('div', 'rangee-boutons', nouvelle ? bouton('btn', () => { ok(false); nouvelle.faire(); }, nouvelle.nom) : null, b),
    ];
  }, true, 'dialogue-fete');
}

export function annoncerEre(cle: string, era: number, capitales: number): void {
  const t = texteEre(cle);
  void dialogue<boolean>(TA.ereEnCours(era, t.nom), (ok) => [
    image('s.capitale.0', t.nom, 'grand-image'), h('p', 'niveau', t.annonce), h('p', 'recit', t.recit),
    ligneValeur(TA.eres, TA.resteCapitales(capitales)), h('p', 'bon', `${t.recompense.nom} : ${t.recompense.desc}`),
    h('div', 'rangee-boutons', bouton('btn btn-or', () => ok(true), TA.regner)),
  ], true, 'dialogue-ere');
}

/** Bloc des Ères dans le panneau Royaume (après le couronnement). */
export function blocEres(c: Contexte, redessiner: () => void): HTMLElement | null {
  const { sim } = c;
  if (!sim.state.crowned) return null;
  const e = sim.eraStatus();
  const def = e.era > 0 ? sim.data.eras[Math.min(e.era, sim.data.eras.length) - 1]! : null;
  const lancer = bouton('btn btn-or', () => {
    const r = sim.startEra();
    if (!r.ok) { jouerSon('erreur'); c.toasts.montrer({ texte: TA.pasDePlace, erreur: true }); }
    redessiner();
  }, TA.declencher(e.nextCapitals));
  lancer.dataset.action = 'ere';
  return h('div', 'bloc', h('h3', '', TA.eres),
    def ? h('div', 'ligne', h('strong', '', TA.ereEnCours(e.era, texteEre(def.key).nom)), h('b', '', TA.resteCapitales(e.remainingInEra))) : h('p', 'doux', TA.avantEres),
    h('div', 'segments', ...(Object.keys(TA.modesEre) as EraMode[]).map((m) => {
      const b = bouton('segment', () => { sim.setEraMode(m); redessiner(); }, TA.modesEre[m]);
      b.setAttribute('aria-pressed', String(m === e.mode));
      return b;
    })),
    h('p', 'doux', TA.aideModes[e.mode]),
    e.canStart ? h('div', 'rangee-boutons', lancer) : null);
}
