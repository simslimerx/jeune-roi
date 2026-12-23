/** Place d'armes : garnisons, formation, armes et soins, rapports, roi. */
import type { MissionState } from '../../contracts';
import { texteBatiment, texteNiveauArmes, texteNiveauCamp, texteUnite } from '../../data';
import { compte, lignesGarnisons, type LigneGarnison, type TriGarnisons } from '../armees';
import type { Contexte } from '../contexte';
import { bouton, h, icone, image, trace } from '../dom';
import { confirmer, demanderTexte, type Panneau } from '../feuille';
import { complet, debit, pourcent } from '../format';
import { jouerSon } from '../sons';
import { RAISONS, T, TA } from '../textes.fr';
import { ligneValeur, majCouts, marquerCout, puceFlux } from './commun';
import { nomsRessources, ongletFormer, viserGarnison } from './former';
import { ongletHeros } from './heros';
import { panneauCibles } from './mission';
import { ongletRapports, panneauRapport } from './rapports';
import { choixTroupes, imageUnite, majMinuteurs, minuteur, nomCamp, nomCible, puceTroupes } from './troupes';

export type OngletArmee = keyof typeof TA.onglets;
const ONGLETS: [OngletArmee, string][] = [['garnisons', 'i.armee'], ['former', 'i.renfort'], ['armes', 'i.attaque'], ['rapports', 'i.rapport'], ['heros', 'i.heros']];
const PAGE = 30;
let onglet: OngletArmee = 'garnisons';
let tri: TriGarnisons = 'camp';
/** Garnisons cochées : gardées en passant d'un onglet à l'autre. */
const choix = new Set<number>();

export const nonLus = (c: Contexte): number => c.sim.reports().filter((r) => !r.read).length;

function etatMission(c: Contexte, x: LigneGarnison): (HTMLElement | string)[] {
  if (!x.mission) return [TA.etats.camp];
  const m = x.mission;
  const lieu = m.state === 'retour' ? '' : ` ${TA.vers(nomCible(c, m.target))}`;
  return m.state === 'sur-place' ? [`${TA.etats['sur-place']} : ${nomCible(c, m.target)}`] : [`${TA.etats[m.state]}${lieu}, `, minuteur(c.sim.state.gameTime + m.remainingSec)];
}

export function panneauArmee(c: Contexte, voulu?: OngletArmee): Panneau {
  if (voulu) onglet = voulu;
  const { sim } = c;
  const corps = h('div', 'savoir');
  let affichees = PAGE;
  const revenir = (): void => c.feuilles.ouvrir(panneauArmee(c));

  const resume = (): HTMLElement => {
    const a = sim.armyStatus();
    const k = sim.kingdomSize();
    return h('div', 'bloc', h('div', 'trois',
      h('div', '', h('span', '', TA.soldats), h('b', '', T.rapport(complet(k.soldiers.used), complet(k.soldiers.max)))),
      h('div', '', h('span', '', TA.camps), h('b', '', T.rapport(complet(k.camps.used), complet(k.camps.max)))),
      h('div', a.efficiency < 0.999 ? 'rouge' : 'vert', h('span', '', TA.efficacite), h('b', '', pourcent(a.efficiency)))),
    a.missing.length ? h('p', 'rouge', TA.efficaciteBasse(nomsRessources(a.missing))) : null);
  };

  const garnisons = (): HTMLElement[] => {
    const l = lignesGarnisons(sim.garrisons(), sim.missions(), sim.camps(), sim.data, tri);
    const { tier } = sim.weaponTier();
    const pretes = l.filter((x) => !x.mission && compte(x.g.troops) > 0);
    for (const id of [...choix]) if (!pretes.some((x) => x.g.id === id)) choix.delete(id);
    const choisies = pretes.filter((x) => choix.has(x.g.id));
    const vide = !compte(sim.armyStatus().total);
    const envoyer = bouton('btn btn-or', () => c.feuilles.ouvrir(panneauCibles(c, [...choix]), revenir), icone('attaque'), TA.envoyer);
    envoyer.dataset.action = 'envoyer';
    return [
      resume(),
      ...(vide ? [h('p', '', TA.aideSansSoldats), h('div', 'rangee-boutons', bouton('btn btn-or', () => { onglet = 'former'; rendre(); }, TA.former))] : []),
      h('div', 'segments', ...(Object.keys(TA.tris) as TriGarnisons[]).map((k) => {
        const b = bouton('segment', () => { tri = k; rendre(); }, TA.tris[k]);
        b.setAttribute('aria-pressed', String(k === tri));
        b.dataset.tri = k;
        return b;
      })),
      ...l.slice(0, affichees).map((x) => {
        const pret = !x.mission && compte(x.g.troops) > 0;
        const coche = bouton('coche-zone', () => { if (!choix.delete(x.g.id)) choix.add(x.g.id); rendre(); }, h('span', 'coche', trace('valider')));
        coche.disabled = !pret;
        coche.setAttribute('aria-pressed', String(choix.has(x.g.id)));
        coche.setAttribute('aria-label', TA.choisir(x.g.name));
        coche.dataset.choisir = String(x.g.id);
        const fiche = bouton('garnison-fiche', () => c.feuilles.ouvrir(panneauGarnison(c, x.g.id), revenir),
          h('span', 'carte-tete', h('strong', '', x.g.name), h('small', '', T.rapport(complet(x.g.used), complet(x.g.capacity)))),
          h('small', `etat etat-${x.etat}`, `${nomCamp(c, x.camp)} · `, ...etatMission(c, x)),
          puceTroupes(x.g.troops, tier), compte(x.g.wounded) ? h('small', 'rouge', `${TA.blesses} : ${complet(compte(x.g.wounded))}`) : null);
        fiche.dataset.garnison = String(x.g.id);
        return h('div', `garnison${choix.has(x.g.id) ? ' choisie' : ''}`, coche, fiche, x.g.hero ? image('i.heros', TA.avecRoi) : null);
      }),
      ...(l.length > affichees ? [bouton('btn', () => { affichees += PAGE; rendre(); }, TA.suite(Math.min(PAGE, l.length - affichees)))] : []),
      ...(pretes.length > 1 || choisies.length ? [h('div', 'pied-colle',
        choisies.length ? h('p', 'niveau', TA.selection(choisies.length, complet(choisies.reduce((n, x) => n + compte(x.g.troops), 0)))) : null,
        h('div', 'rangee-boutons',
          bouton('btn', () => { const tout = choix.size < pretes.length; choix.clear(); if (tout) for (const x of pretes) choix.add(x.g.id); rendre(); }, choix.size < pretes.length ? TA.toutes : TA.aucune),
          choisies.length ? envoyer : null))] : []),
    ];
  };

  const armes = (): HTMLElement[] => {
    const a = sim.armyStatus();
    const w = sim.weaponTier();
    const n = compte(a.wounded);
    return [
      resume(),
      h('div', 'bloc', h('h3', '', TA.entretien), a.upkeep.length ? h('span', 'puces', ...a.upkeep.map((f) => puceFlux(f))) : h('p', 'doux', TA.aucunEntretien), a.missing.length || !a.upkeep.length ? null : h('p', 'vert', TA.toutVaBien)),
      h('div', 'bloc', h('h3', '', TA.infirmerie), n ? puceTroupes(a.wounded, w.tier) : null, ligneValeur(TA.lits, T.rapport(complet(n), complet(a.infirmaryBeds)), n >= a.infirmaryBeds ? 'rouge' : ''), ligneValeur(TA.guerison, TA.parMinute(debit(a.healPerMin))), h('p', 'doux', TA.aideInfirmerie)),
      h('h3', '', TA.niveauArmes),
      ...w.tiers.map(({ def, unlocked }) => {
        const t = texteNiveauArmes(def.tier);
        const actuel = def.tier === w.tier;
        const prix = sim.weaponTierCost(def.tier);
        const b = marquerCout(bouton(prix > 0 ? 'btn btn-or' : 'btn', () => {
          const r = sim.setWeaponTier(def.tier);
          jouerSon(r.ok ? 'amelioration' : 'erreur');
          if (!r.ok) c.toasts.montrer({ texte: r.reason === 'verrouille' && def.building ? TA.exigeBatiment(texteBatiment(def.building).nom) : RAISONS[r.reason], erreur: true });
          rendre();
        }, def.tier < w.tier ? TA.descendre : TA.passer(complet(prix))), prix);
        b.dataset.armes = String(def.tier);
        return h('div', `bloc arme${unlocked ? '' : ' fermee'}${actuel ? ' active' : ''}`,
          h('div', 'objet', imageUnite('lancier', def.tier, 0, 'carte-img petit'), h('div', 'plein', h('div', 'carte-tete', h('strong', '', t.nom), actuel ? h('em', 'marque-courante', TA.armeActuelle) : null), h('small', 'doux', TA.bonusArmes(String(def.attaque).replace('.', ','), String(def.pv).replace('.', ','))))),
          h('div', 'puces', h('small', '', TA.parCent), ...[...def.upkeep, ...(def.vivresPer100 ? [{ res: 16, perMin: def.vivresPer100 }] : [])].map((f) => puceFlux(f))),
          h('small', '', `${TA.uniteFormables} : ${def.units ? def.units.map((u) => texteUnite(u).nom.toLowerCase()).join(', ') : TA.toutesUnites.toLowerCase()}`),
          def.building ? h('small', 'doux', TA.exigeBatiment(texteBatiment(def.building).nom)) : null,
          !unlocked ? h('small', 'doux', TA.exigeRecherche) : actuel ? null : h('div', 'rangee-boutons', b));
      }),
    ];
  };

  const rendre = (): void => {
    const lus = nonLus(c);
    const barre = h('div', 'branches', ...ONGLETS.map(([k, ico]) => {
      const b = bouton('branche', () => { onglet = k; rendre(); corps.parentElement!.scrollTop = 0; }, image(ico, TA.onglets[k]), h('span', '', TA.onglets[k]), k === 'rapports' && lus ? h('b', 'compte', String(lus)) : null);
      b.setAttribute('aria-pressed', String(k === onglet));
      b.dataset.armee = k;
      return b;
    }));
    const contenu = onglet === 'garnisons' ? garnisons() : onglet === 'former' ? ongletFormer(c, rendre) : onglet === 'armes' ? armes()
      : onglet === 'rapports' ? ongletRapports(c, (id) => c.feuilles.ouvrir(panneauRapport(c, id), revenir)) : ongletHeros(c, rendre);
    corps.replaceChildren(barre, ...contenu);
    tic();
  };
  const tic = (): void => {
    majCouts(corps, sim.state.gold, sim.state.cheat.infiniteGold);
    majMinuteurs(corps, sim.state.gameTime);
  };
  rendre();
  return { cle: 'armee', titre: TA.titre, icone: 'armee', taille: 'haut', corps, rafraichir: rendre, tic };
}

/** Une garnison : soldats, état, ordres. */
export function panneauGarnison(c: Contexte, id: number): Panneau {
  const { sim } = c;
  const corps = h('div', 'fiche');
  let mode: 'deplacer' | 'licencier' | null = null;
  let part: number[] = [];
  let vers = -1;
  const nomDe = (): string => sim.garrisons().find((x) => x.id === id)?.name ?? '';

  const rendre = (): void => {
    const x = lignesGarnisons(sim.garrisons(), sim.missions(), sim.camps(), sim.data, 'camp').find((y) => y.g.id === id);
    if (!x) return c.feuilles.fermer();
    const { g, mission } = x;
    const { tier } = sim.weaponTier();
    const retour = (): void => c.feuilles.ouvrir(panneauGarnison(c, id));
    const soeurs = sim.garrisons().filter((y) => y.campId === g.campId && y.id !== id && y.missionId < 0);
    if (!soeurs.some((y) => y.id === vers)) vers = soeurs[0]?.id ?? -1;
    const soldats = compte(g.troops);
    const rappel = (): void => { if (mission && sim.recallMission(mission.id).ok) { jouerSon('clic'); rendre(); } };
    const valider = bouton(mode === 'licencier' ? 'btn btn-danger' : 'btn btn-or', () => void appliquer(), mode === 'licencier' ? TA.licencier : TA.transferer);
    valider.disabled = true;
    const choisirVers = h('select', 'champ');
    for (const y of soeurs) { const o = h('option', '', `${y.name} (${T.rapport(complet(y.used), complet(y.capacity))})`); o.value = String(y.id); o.selected = y.id === vers; choisirVers.append(o); }
    choisirVers.setAttribute('aria-label', TA.transfertVers);
    choisirVers.addEventListener('change', () => { vers = Number(choisirVers.value); choisirVers.blur(); });
    const ouvrir = (m: typeof mode): void => { mode = mode === m ? null : m; rendre(); };

    corps.replaceChildren(
      h('div', 'fiche-tete', image('x.troupe', g.name, 'fiche-img'),
        h('div', 'plein', h('p', 'niveau', `${nomCamp(c, x.camp)} · ${x.camp ? texteNiveauCamp(x.camp.level, x.camp.isCastle).nom : ''}`), h('p', `etat etat-${x.etat}`, ...etatMission(c, x)), g.hero ? h('p', 'puce bon', icone('heros'), TA.avecRoi) : null)),
      h('div', 'bloc', puceTroupes(g.troops, tier), ligneValeur(TA.places, T.rapport(complet(g.used), complet(g.capacity))),
        compte(g.wounded) ? h('div', 'ligne', h('span', 'rouge', TA.blesses), puceTroupes(g.wounded, tier)) : null,
        mission?.loot ? h('p', 'bon', TA.butinPorte(complet(mission.loot))) : null),
      ...(mode ? [h('div', 'bloc', h('h3', '', mode === 'licencier' ? TA.licencier : TA.transfertVers), mode === 'deplacer' ? choisirVers : null,
        choixTroupes(g.troops, tier, (t) => { part = t; valider.disabled = !compte(t); }), h('div', 'rangee-boutons', valider))] : []),
      h('div', 'rangee-boutons',
        mission && mission.state !== ('retour' satisfies MissionState) ? bouton('btn', rappel, TA.rappeler) : null,
        !mission && soldats ? bouton('btn btn-or', () => c.feuilles.ouvrir(panneauCibles(c, [id]), retour), icone('attaque'), TA.envoyer) : null,
        bouton('btn', () => { viserGarnison(id); c.feuilles.ouvrir(panneauArmee(c, 'former')); }, icone('renfort'), TA.former)),
      h('div', 'rangee-boutons',
        bouton('btn', () => void renommer(), trace('crayon'), TA.renommer),
        !mission && soldats && soeurs.length ? bouton('btn', () => ouvrir('deplacer'), TA.transferer) : null,
        !mission && soldats ? bouton('btn btn-discret', () => ouvrir('licencier'), TA.licencier) : null));
    majMinuteurs(corps, sim.state.gameTime);
  };
  const appliquer = async (): Promise<void> => {
    if (mode === 'licencier' && !(await confirmer(TA.licencierQuestion, TA.licencierTexte, TA.licencier, true))) return;
    const r = mode === 'licencier' ? sim.dismiss(id, part) : sim.moveTroops(id, vers, part);
    if (!r.ok) c.toasts.montrer({ texte: RAISONS[r.reason], erreur: true });
    mode = null;
    rendre();
  };
  const renommer = async (): Promise<void> => {
    const nom = await demanderTexte(TA.nouveauNom, nomDe(), 32);
    if (nom && sim.renameGarrison(id, nom).ok) c.feuilles.ouvrir(panneauGarnison(c, id), () => c.feuilles.ouvrir(panneauArmee(c)));
  };
  rendre();
  // Pendant un choix de soldats, un rafraîchissement remettrait les compteurs à zéro.
  return { cle: `garnison${id}`, titre: nomDe(), icone: 'armee', corps, rafraichir: () => { if (!mode) rendre(); }, tic: () => majMinuteurs(corps, sim.state.gameTime) };
}
