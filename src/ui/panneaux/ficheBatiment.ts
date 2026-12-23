/** Fiche d'un bâtiment posé : rendement, amélioration, recette, démolition. */
import { TileFlag } from '../../contracts';
import { nomRessource, texteBatiment, texteMode, texteNiveauCamp, texteNiveauRempart } from '../../data';
import { bouton, cleBatiment, h, image, pleins } from '../dom';
import type { Contexte } from '../contexte';
import { confirmer, type Panneau } from '../feuille';
import { bonus, complet, debit, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { xDe, yDe } from '../carte/cases';
import { blocCamp, blocEnceinte } from './enceinte';
import { blocFile, blocFormer, formeSoldats } from './former';
import { majMinuteurs } from './troupes';
import { blocEntrepot } from './entrepots';
import { blocPort, saturationMer } from './ports';
import { fluxDe, ligneValeur, majCouts, marquerCout, puceFlux, puceOr } from './commun';

export function panneauBatiment(c: Contexte, id: number): Panneau {
  const { sim } = c;
  const b = sim.state.buildings;
  const type = b.type[id]!;
  const tile = b.tile[id]!;
  const d = sim.data.buildings[type]!;
  const t = texteBatiment(d.id);
  const corps = h('div', 'fiche');

  const nomNiveau = (n: number): string =>
    d.levelDefs ? texteNiveauRempart(d.levelDefs[n - 1]!.key).nom : d.military === 'camp' ? texteNiveauCamp(n, d.id === 'chateau').nom : '';

  const cercle = (): void => {
    const camp = d.id === 'chateau' ? sim.data.balance.castleLevels : d.military === 'camp' ? sim.data.balance.campLevels : null;
    const r = d.authorityRadius ? d.authorityRadius + sim.effectSum('authorityRadius') : camp ? camp[b.level[id]! - 1]!.protectRadius : d.guardRadius;
    c.vue.setRing(r ? { x: xDe(tile), y: yDe(tile), radius: r, color: 0xe8b93c } : null);
  };

  const rendre = (): void => {
    if (b.type[id] !== type || b.tile[id] !== tile) return c.feuilles.fermer();
    const n = b.level[id]!;
    const max = Math.max(n, d.levelDefs ? d.levelDefs.length : sim.maxLevel(type));
    const local = b.localMult[id]!;
    const eff = sim.efficiency(id);
    const { produit, utilise } = fluxDe(d, b.mode[id]!, n);
    const actif = produit.length > 0 || utilise.length > 0 || d.goldPerMin > 0;
    const manques = sim.shortages().filter((s) => utilise.some((f) => f.res === s.res)).map((s) => nomRessource(s.res).toLowerCase());
    const cout = sim.upgradeCost(id);
    const suivant = Number.isFinite(cout);
    const apres = suivant ? fluxDe(d, b.mode[id]!, n + 1) : null;

    const ameliorer = suivant
      ? marquerCout(bouton('btn btn-or', () => {
        const r = sim.upgrade(id);
        jouerSon(r.ok ? 'amelioration' : 'erreur');
        if (!r.ok) c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
        else rendre();
      }, T.ameliorerPour(complet(cout))), cout)
      : null;
    if (ameliorer) ameliorer.dataset.action = 'ameliorer';

    corps.replaceChildren(...pleins(
      h('div', 'fiche-tete', image(cleBatiment(d.id, n), t.nom, 'fiche-img'),
        h('div', '', h('p', 'niveau', T.niveau(n, max), nomNiveau(n) ? ` · ${nomNiveau(n)}` : ''), h('p', 'doux', t.desc))),
      actif || d.authorityScore ? h('div', 'bloc',
        produit.length || d.goldPerMin ? h('div', 'ligne', h('span', '', T.produit), h('span', 'puces', ...produit.map((f) => puceFlux(f, local * eff)), d.goldPerMin ? puceOr(d.goldPerMin * n * local * eff) : null)) : null,
        utilise.length ? h('div', 'ligne', h('span', '', T.utilise), h('span', 'puces', ...utilise.map((f) => puceFlux(f)))) : null,
        actif ? ligneValeur(T.efficacite, pourcent(eff), eff < 0.999 ? 'rouge' : '') : null,
        Math.abs(local - 1) > 0.001 ? ligneValeur(T.emplacement, bonus(local - 1), local < 1 ? 'rouge' : 'vert') : null,
        eff < 0.999 && manques.length ? h('p', 'rouge', T.ralenti(manques.join(', '))) : null,
        saturationMer(c, tile) ? h('p', 'rouge', saturationMer(c, tile)) : null,
        b.linked[id] && d.id !== 'chateau' ? h('p', 'vert', T.relie) : actif && d.id !== 'chateau' && !d.wall ? h('p', 'doux', T.nonRelie) : null,
        sim.state.tileFlags[tile]! & TileFlag.Raided ? h('p', 'rouge', T.raide) : null) : null,
      d.category === 'entrepot' ? blocEntrepot(c, id, rendre) : null,
      d.naval === 'port' ? blocPort(c, id, rendre) : null,
      d.wall ? blocEnceinte(c, tile, rendre) : null,
      formeSoldats(d.military) ? blocFormer(c, id, rendre) : null,
      formeSoldats(d.military) ? blocFile(c, id, rendre) : null,
      d.military === 'camp' ? blocCamp(c, id) : null,
      d.military === 'infirmerie' ? h('div', 'bloc', ligneValeur(TA.lits, T.rapport(complet(sim.armyStatus().wounded.reduce((a, x) => a + x, 0)), complet(sim.armyStatus().infirmaryBeds))), ligneValeur(TA.guerison, TA.parMinute(debit(sim.armyStatus().healPerMin)))) : null,
      d.modes.length ? h('div', 'bloc', h('h3', '', T.modes), h('div', 'puces-choix', ...['', ...d.modes.map((m) => m.key)].map((k, m) => {
        const x = bouton('choix', () => { if (sim.setBuildingMode(id, m).ok) rendre(); }, k ? texteMode(k).nom : T.modeBase);
        x.setAttribute('aria-pressed', String(b.mode[id] === m));
        return x;
      }))) : null,
      suivant ? h('div', 'bloc fiche-suivant', image(cleBatiment(d.id, n + 1), t.nom, 'carte-img'), h('div', '', h('strong', '', nomNiveau(n + 1) || T.auNiveau(n + 1)),
        h('span', 'puces', ...apres!.produit.map((f) => h('span', 'puce-plus', puceFlux(f, local))), d.goldPerMin ? h('span', 'puce-plus', puceOr(d.goldPerMin * (n + 1) * local)) : null,
          ...apres!.utilise.map((f) => h('span', 'puce-moins', puceFlux(f))))))
        : h('p', 'doux', n >= max && n >= d.maxLevel && !d.fixedMaxLevel && max < 5 ? T.niveauVerrouille : T.niveauMaxAtteint),
      h('div', 'rangee-boutons',
        d.id === 'chateau' ? null : bouton('btn btn-discret', () => void demolir(), T.demolir),
        ameliorer),
    ));
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
    cercle();
  };

  const demolir = async (): Promise<void> => {
    if (!(await confirmer(T.demolirQuestion(t.nom), T.demolirTexte, T.demolir, true))) return;
    const r = sim.demolish(id);
    if (!r.ok) return void c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
    jouerSon('demolition');
    c.toasts.montrer({ texte: T.demoli(complet(r.refund)), image: 'i.demolir' });
    c.feuilles.fermer();
  };

  rendre();
  return {
    cle: `bat${id}`, titre: t.nom, corps, rafraichir: rendre,
    tic: () => { majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold); majMinuteurs(corps, sim.state.gameTime); },
    fermer: () => c.vue.setRing(null),
  };
}
