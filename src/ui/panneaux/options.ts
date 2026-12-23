/** Options : son, jeu, parties, triche (à part), version. */
import type { GameSpeed } from '../../contracts';
import { bouton, h, icone, interrupteur } from '../dom';
import type { Contexte } from '../contexte';
import { confirmer, type Panneau } from '../feuille';
import { abrege } from '../format';
import { appliquerVolumes, sonPret } from '../sons';
import { reglages, regler } from '../reglages';
import { T } from '../textes.fr';
import { listeParties, type ServicesParties } from './parties';

export const VITESSES: GameSpeed[] = [1, 5, 20, 100];
const DONS = [1_000, 100_000, 10_000_000];

export function choixVitesse(c: Contexte, avecPause = false): HTMLElement {
  const r = h('div', 'segments');
  r.setAttribute('role', 'group');
  r.setAttribute('aria-label', T.vitesse);
  const l: GameSpeed[] = c.sim.state.cheat.enabled ? VITESSES : [1];
  for (const v of avecPause ? [0 as GameSpeed, ...l] : l) {
    const b = bouton('segment', () => {
      c.changerVitesse(v);
      for (const x of r.children) x.setAttribute('aria-pressed', String(x === b));
    }, T.vitesses(v));
    b.setAttribute('aria-pressed', String(c.vitesse === v));
    b.dataset.vitesse = String(v);
    r.append(b);
  }
  return r;
}

export function panneauParties(c: Contexte, services: ServicesParties): Panneau {
  return { cle: 'parties', titre: T.mesParties, icone: 'sauver', taille: 'haut', corps: listeParties(services) };
}

export function panneauOptions(c: Contexte, services: ServicesParties, quitter: () => void): Panneau {
  const { sim } = c;
  const corps = h('div', 'liste');
  const volume = (nom: string, cle: 'musique' | 'effets'): HTMLElement => {
    const i = h('input', 'curseur');
    Object.assign(i, { type: 'range', min: '0', max: '100', value: String(Math.round(reglages[cle] * 100)) });
    i.setAttribute('aria-label', nom);
    i.addEventListener('input', () => { regler(cle, Number(i.value) / 100); appliquerVolumes(); });
    return h('label', 'ligne-curseur', h('span', '', nom), i);
  };

  const triche = (): HTMLElement => {
    if (!sim.state.cheat.enabled) {
      const b = bouton('btn', () => void activer(), T.activerTriche);
      b.dataset.action = 'activer-triche';
      return h('div', 'bloc bloc-triche', h('h3', '', T.triche), h('p', 'doux', T.trichePresentation), h('div', 'rangee-boutons', b));
    }
    const fait = (f: () => void) => (): void => { f(); c.toasts.montrer({ texte: T.fait, image: 'i.valider', duree: 1200 }); };
    const ch = sim.state.cheat;
    return h('div', 'bloc bloc-triche', h('h3', '', T.tricheActive), h('p', '', T.vitesse), choixVitesse(c),
      h('div', 'rangee-boutons', ...DONS.map((n) => {
        const b = bouton('btn', fait(() => sim.cheatAddGold(n)), T.ajouterOr(abrege(n, 1000)));
        b.dataset.don = String(n);
        return b;
      })),
      interrupteur(T.orInfini, ch.infiniteGold, (on) => sim.cheatSet('infiniteGold', on)),
      interrupteur(T.raidsOff, ch.raidsOff, (on) => sim.cheatSet('raidsOff', on)),
      interrupteur(T.autoWin, ch.autoWin, (on) => sim.cheatSet('autoWin', on)),
      h('div', 'rangee-boutons', bouton('btn', fait(() => sim.cheatUnlockAll()), T.toutDebloquer), bouton('btn', fait(() => sim.cheatRevealMap()), T.revelerCarte)));
  };
  const activer = async (): Promise<void> => {
    if (!(await confirmer(T.tricheQuestion, T.tricheTexte, T.tricheOui, true))) return;
    sim.enableCheats();
    await c.sauver();
    rendre();
  };

  const rendre = (): void => {
    const sauver = bouton('btn btn-or', () => void c.sauver().then((ok) => c.toasts.montrer(ok ? { texte: T.sauve, image: 'i.sauver' } : { texte: T.sauvegardeRatee, erreur: true })), icone('sauver'), T.sauverMaintenant);
    sauver.dataset.action = 'sauver';
    const parties = bouton('btn', () => c.feuilles.ouvrir(panneauParties(c, services), () => c.feuilles.ouvrir(panneauOptions(c, services, quitter))), T.mesParties);
    parties.dataset.action = 'parties';
    corps.replaceChildren(
      h('div', 'bloc', h('h3', '', T.parties), h('p', 'doux', T.autoSauvegarde),
        h('div', 'rangee-boutons', sauver, parties), h('div', 'rangee-boutons', bouton('btn', quitter, T.retourTitre))),
      h('div', 'bloc', h('h3', '', T.son), volume(T.musique, 'musique'), volume(T.effets, 'effets'), sonPret ? null : h('p', 'doux', T.sonAVenir)),
      h('div', 'bloc', h('h3', '', T.jeu),
        interrupteur(T.tutoriel, reglages.tutoriel, (on) => regler('tutoriel', on)),
        interrupteur(T.animations, reglages.animations, (on) => { regler('animations', on); c.vue.setAnimations(on); })),
      triche(),
      h('p', 'doux version', T.titre, ' · ', T.version(__APP_VERSION__, __APP_COMMIT__)));
  };
  rendre();
  return { cle: 'options', titre: T.options, icone: 'options', taille: 'haut', corps };
}
