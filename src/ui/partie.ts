/**
 * Une partie ouverte : la simulation, la carte, l'interface et la boucle de jeu.
 *
 * Rythmes : la simulation avance à chaque image ; l'or défile 10 fois par
 * seconde ; tout le reste se met à jour 4 fois par seconde au plus, et seulement
 * quand un événement a dit que quelque chose avait changé.
 */
import { ART } from '../art';
import { SiteKind, SiteState } from '../contracts';
import type { GameSim, GameSpeed, SaveData, SimEvents, WorldData } from '../contracts';
import { nomDeSite, nomNiveauVillage, recitCratere, recitLegende, texteBatiment, texteCouronnement, texteEre, texteObjectif, texteObjet, texteRang, texteRecette, texteSouverain, texteUnite } from '../data';
import type { createMapView } from '../map/view';
import { Bandeau } from './bandeau';
import { batailleOuverte } from './bataille';
import { Barre } from './barre';
import { OutilAchat } from './carte/achat';
import { caseDe, possedee, revelee, xDe, yDe } from './carte/cases';
import { oublierReprise, reprendreConstruction } from './carte/construction';
import type { Contexte, Outil } from './contexte';
import { bouton, boutonIcone, ecrire, h, icone, image, trace } from './dom';
import { confirmer, fermerDialogue, Feuilles } from './feuille';
import { complet, duree } from './format';
import { ouvrirRoutes } from './fonctions';
import { PanneauVue } from './minicarte';
import { nonLus, panneauArmee } from './panneaux/armee';
import { panneauAssaut, panneauRaid } from './panneaux/assaut';
import { panneauBatir } from './panneaux/batir';
import { panneauCatalogue } from './panneaux/catalogue';
import { annoncerEre, grandMoment } from './panneaux/eres';
import { panneauBatiment } from './panneaux/ficheBatiment';
import { cleLieu, panneauCase, panneauLieu } from './panneaux/ficheLieu';
import { panneauMenu } from './panneaux/menu';
import { CarteObjectifs, panneauObjectifs } from './panneaux/objectifs';
import { choixVitesse, panneauOptions } from './panneaux/options';
import type { ServicesParties } from './panneaux/parties';
import { panneauRapport } from './panneaux/rapports';
import { panneauRecherches } from './panneaux/recherches';
import { panneauRessource } from './panneaux/ressource';
import { panneauRoyaume } from './panneaux/royaume';
import { nomCible, raidConnu, relireRaid, resteRaid } from './panneaux/troupes';
import { surveillerVersion } from './pwa';
import { reglages } from './reglages';
import { gererRetour } from './retour';
import { ambiance, ambianceCouronnement, jouerSon, suspendreSon } from './sons';
import { ErreurSauvegarde, type Sauvegardes } from './stockage';
import { Toasts } from './toasts';
import { T, TA } from './textes.fr';
import { Tutoriel } from './tutoriel';

const DT_MAX = 0.25;
const SAUVEGARDE_SEC = 30;

export interface DonneesPartie {
  sim: GameSim;
  vue: Awaited<ReturnType<typeof createMapView>>;
  monde: WorldData;
  conteneur: HTMLElement;
  hud: HTMLElement;
  sauvegardes: Sauvegardes;
  identite: { slot: string; royaume: string; roi: string };
  /** Ouvre une autre partie, ou l'écran titre (null). La page se recharge : la mémoire de la carte est rendue. */
  changer(slot: string | null): void;
}

type Onglet = keyof typeof T.onglets;
const ONGLETS: [Onglet, string, string][] = [['cases', 'zone', 'C'], ['batir', 'construire', 'B'], ['recherches', 'recherche', 'R'], ['armee', 'armee', 'G'], ['royaume', 'autorite', 'K'], ['menu', 'livre', 'M']];

export function ouvrirPartie(d: DonneesPartie): Contexte {
  const { sim, vue, monde, hud } = d;
  const toasts = new Toasts();
  let sale = true;
  let cameraBougee = true;
  let cachee = document.visibilityState === 'hidden';
  let souris = false;
  let vitesseAvantPause: GameSpeed = 1;
  let arretee = false;

  // ── Contexte ──
  const bandeau = new Bandeau(() => majClasses());
  const feuilles = new Feuilles(() => {
    if (feuilles.actuel && c.outil) {
      oublierReprise();
      c.prendreOutil(null);
    }
    majClasses();
  });
  const c: Contexte = {
    sim, vue, monde, conteneur: d.conteneur, feuilles, bandeau, toasts, sauvegardes: d.sauvegardes, identite: d.identite,
    outil: null,
    vitesse: 1,
    get souris() { return souris; },
    prendreOutil(o: Outil | null) {
      const ancien = c.outil;
      c.outil = null;
      ancien?.fermer();
      if (o) oublierReprise();
      c.outil = o ?? reprendreConstruction(c);
      if (c.outil && feuilles.actuel) feuilles.fermer();
      majClasses();
    },
    changerVitesse(v) {
      if (v > 1 && !sim.state.cheat.enabled) v = 1;
      if (v === 0 && c.vitesse > 0) vitesseAvantPause = c.vitesse;
      c.vitesse = v;
      barre.pause(v === 0);
      hud.classList.toggle('en-pause', v === 0);
      ecrire(boutonVitesse.querySelector('b')!, T.vitesses(v || vitesseAvantPause));
    },
    toucherCarte,
    sauver,
    montrerCase,
  };

  // ── Éléments ──
  const basculerPause = (): void => c.changerVitesse(c.vitesse === 0 ? vitesseAvantPause : 0);
  const basculer = (cle: string, ouvrir: () => void): void => (feuilles.actuel?.cle === cle ? feuilles.fermer() : ouvrir());
  const barre = new Barre(sim, {
    royaume: () => basculer('royaume', () => feuilles.ouvrir(panneauRoyaume(c))),
    ressource: (r) => basculer(`res${r}`, () => feuilles.ouvrir(panneauRessource(c, r))),
    pause: basculerPause,
  });
  const objectifs = new CarteObjectifs(() => ouvrirOnglet.objectifs());
  const choix = h('div', 'choix-vitesse');
  choix.hidden = true;
  const boutonVitesse = boutonIcone('rond-carte bouton-vitesse', T.vitesse, () => {
    choix.hidden = !choix.hidden;
    if (!choix.hidden) choix.replaceChildren(choixVitesse(c));
  }, h('b', '', 'x1'));
  const vuePanneau = new PanneauVue(vue, monde, [boutonVitesse]);
  const services: ServicesParties = {
    sauvegardes: d.sauvegardes, toasts,
    charger: (slot) => void sauver().then(() => d.changer(slot)),
    courante: { slot: d.identite.slot, sauver, renommer: (n) => { d.identite.royaume = n; } },
  };
  const quitter = (): void => void sauver().then(() => d.changer(null));
  const ouvrirMenu = (): void => feuilles.ouvrir(panneauMenu(c, [
    { id: 'objectifs', nom: T.objectifs, icone: 'objectif', ouvrir: () => feuilles.ouvrir(panneauObjectifs(c), ouvrirMenu) },
    { id: 'catalogue', nom: T.catalogue, icone: 'catalogue', ouvrir: () => feuilles.ouvrir(panneauCatalogue(sim), ouvrirMenu) },
    { id: 'options', nom: T.options, icone: 'options', ouvrir: () => feuilles.ouvrir(panneauOptions(c, services, quitter), ouvrirMenu) },
  ]));
  const ouvrirOnglet = {
    cases: () => c.prendreOutil(c.outil?.nom === 'achat' ? null : new OutilAchat(c)),
    batir: () => basculer('batir', () => feuilles.ouvrir(panneauBatir(c))),
    recherches: () => basculer('recherches', () => feuilles.ouvrir(panneauRecherches(c))),
    royaume: () => basculer('royaume', () => feuilles.ouvrir(panneauRoyaume(c))),
    armee: () => basculer('armee', () => feuilles.ouvrir(panneauArmee(c))),
    menu: () => basculer('menu', ouvrirMenu),
    objectifs: () => basculer('objectifs', () => feuilles.ouvrir(panneauObjectifs(c))),
    catalogue: () => basculer('catalogue', () => feuilles.ouvrir(panneauCatalogue(sim))),
    options: () => basculer('options', () => feuilles.ouvrir(panneauOptions(c, services, quitter))),
  };
  const pastille = h('b', 'compte');
  pastille.hidden = true;
  const onglets = h('nav', 'onglets', ...ONGLETS.map(([id, ico, t]) => {
    const b = bouton('onglet', () => ouvrirOnglet[id](), icone(ico, T.onglets[id]), h('span', '', T.onglets[id]));
    b.dataset.onglet = id;
    b.title = T.raccourci(T.onglets[id], t);
    if (id === 'armee') b.append(pastille);
    return b;
  }));
  const rubanPause = bouton('ruban-pause', basculerPause, trace('lecture'), T.enPause);
  const alertes = h('div', 'alertes');
  hud.replaceChildren(barre.racine, alertes,
    h('div', 'milieu', objectifs.racine, h('div', 'colonne', vuePanneau.racine, choix, vuePanneau.boutons), toasts.racine, rubanPause, feuilles.racine),
    h('div', 'bas', bandeau.racine, onglets));
  const tutoriel = new Tutoriel(c, hud);
  hud.append(tutoriel.racine);
  hud.hidden = false;

  function majClasses(): void {
    if (!onglets.isConnected) return;
    const actif = c.outil?.nom === 'achat' ? 'cases' : c.outil?.nom === 'construction' || c.outil?.nom === 'trace' ? 'batir' : feuilles.actuel?.cle ?? '';
    for (const b of onglets.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.onglet === actif));
    hud.classList.toggle('avec-feuille', !!feuilles.actuel);
    hud.dataset.feuille = feuilles.actuel?.cle ?? '';
    hud.classList.toggle('avec-outil', bandeau.visible);
    hud.classList.toggle('avec-triche', sim.state.cheat.enabled);
    if (!sim.state.cheat.enabled) choix.hidden = true;
  }

  // ── Carte ──
  function montrerCase(tile: number): void {
    const p = vue.tileToScreen(xDe(tile) + 0.5, yDe(tile) + 0.5);
    const f = feuilles.racine.getBoundingClientRect();
    const zone = { x0: 0, x1: innerWidth, y0: barre.racine.getBoundingClientRect().bottom, y1: innerHeight };
    if (!feuilles.racine.hidden) {
      if (f.width > innerWidth * 0.8) zone.y1 = f.top;
      else zone.x1 = f.left;
    }
    const marge = Math.min(40, vue.camera.zoom);
    if (p.x > zone.x0 + marge && p.x < zone.x1 - marge && p.y > zone.y0 + marge && p.y < zone.y1 - marge) return;
    const { x, y, zoom } = vue.camera;
    vue.setCamera(x + (p.x - (zone.x0 + zone.x1) / 2) / zoom, y + (p.y - (zone.y0 + zone.y1) / 2) / zoom, zoom, true);
  }
  function toucherCarte(tile: number): void {
    barre.replier();
    choix.hidden = true;
    if (!revelee(c, tile)) {
      if (feuilles.actuel) return feuilles.fermer();
      return void toasts.montrer({ texte: T.brouillard, duree: 2000 });
    }
    const bat = sim.state.buildingAt[tile]!;
    const lieu = monde.siteAt[tile]!;
    const p = bat >= 0 ? panneauBatiment(c, bat) : lieu >= 0 ? panneauLieu(c, lieu) : possedee(c, tile) ? panneauCase(c, tile) : null;
    if (p) {
      if (feuilles.actuel?.cle === p.cle) {
        p.fermer?.();
        return feuilles.fermer();
      }
      feuilles.ouvrir(p);
      return montrerCase(tile);
    }
    feuilles.fermer();
    const o = new OutilAchat(c, true);
    c.prendreOutil(o);
    o.viser(tile);
  }
  d.conteneur.addEventListener('pointerdown', (e) => { souris = e.pointerType === 'mouse'; }, true);
  vue.on('tileTap', ({ tile, x, y }) => (c.outil ? c.outil.toucher(tile, x, y) : toucherCarte(tile)));
  vue.on('hover', ({ tile }) => c.outil?.survoler?.(tile));
  vue.on('paintStart', ({ x, y }) => c.outil?.peindre?.('debut', x, y, false));
  vue.on('paintMove', ({ x, y }) => c.outil?.peindre?.('suite', x, y, false));
  vue.on('paintEnd', ({ x, y, cancelled }) => c.outil?.peindre?.('fin', x, y, cancelled));
  vue.on('cameraChanged', () => { cameraBougee = true; vuePanneau.sale = true; tutoriel.placer(); });
  vue.setAnimations(reglages.animations);
  vue.setLabels((s) => {
    const n = sim.state.villageLevel[s.id]!;
    return {
      nom: nomDeSite(s, monde.seed),
      ...(s.kind === SiteKind.Village ? (n ? { niveau: n } : {}) : s.guardRadius > 0 ? { niveau: s.tier } : {}),
      ...(s.realm >= 0 ? { couleur: ART.realmColor(s.realm) } : {}),
    };
  });

  // ── Nouvelles du royaume ──
  /** Une bataille gagnée peut couronner le roi : son écran attend le rapport de bataille. */
  const apresBataille = (f: () => void): void => void setTimeout(f, 350);
  const salir = (): void => { sale = true; };
  for (const ev of ['tilesChanged', 'buildingsChanged', 'flowsChanged', 'goldRateChanged', 'kingdomSizeChanged', 'researchBought', 'siteChanged', 'enceintesChanged', 'seaRoutesChanged', 'armyChanged', 'missionsChanged', 'heroChanged', 'weaponTierChanged', 'report', 'sitesAdded', 'cheatEnabled'] as (keyof SimEvents)[]) sim.on(ev, salir);
  sim.on('tilesChanged', () => { vuePanneau.sale = true; });
  const allerVoir = (id: number) => (): void => {
    const s = monde.sites[id]!;
    vue.setCamera(s.x + 0.5, s.y + 0.5, Math.max(18, vue.camera.zoom), false);
    c.prendreOutil(null);
    feuilles.ouvrir(panneauLieu(c, id));
    requestAnimationFrame(() => montrerCase(caseDe(s.x, s.y)));
  };
  sim.on('objectiveDone', ({ id, rewardGold }) => {
    jouerSon('objectif');
    toasts.montrer({ texte: T.objectifFait(texteObjectif(id).nom), detail: T.gain(complet(rewardGold)), image: 'i.objectif', fete: true });
    salir();
  });
  sim.on('rankUp', ({ rank }) => {
    jouerSon('rang');
    ambiance(rank);
    const neufs = sim.data.buildings.filter((b) => b.unlockRank === rank && !b.needsUnlock).map((b) => texteBatiment(b.id).nom);
    toasts.montrer({ texte: T.nouveauRang(texteRang(rank).nom), detail: neufs.length ? T.nouveauxBatiments(neufs.slice(0, 4).join(', ') + (neufs.length > 4 ? '…' : '')) : texteRang(rank).desc, image: `i.rang.${rank}`, fete: true, duree: 7000 });
    salir();
    void sauver();
  });
  sim.on('siteChanged', ({ siteId, state }) => {
    const s = monde.sites[siteId]!;
    const nom = nomDeSite(s, monde.seed);
    if (state === SiteState.Vu && !sim.state.cheat.enabled && s.kind !== SiteKind.Cratere) {
      toasts.montrer({ texte: T.lieuVu(T.lieux[s.kind]!, nom), image: cleLieu(c, s), action: { nom: T.voir, faire: allerVoir(siteId) }, duree: 5000 });
    } else if (state === SiteState.Acquis && s.kind === SiteKind.Village) {
      jouerSon('village');
      toasts.montrer({ texte: T.villageRalliePar(nom), image: cleLieu(c, s), fete: true });
    }
  });
  sim.on('villageGrew', ({ siteId, level }) => toasts.montrer({ texte: T.villageGrandit(nomDeSite(monde.sites[siteId]!, monde.seed), nomNiveauVillage(level)), image: `s.village.${level}` }));
  sim.on('legendFound', ({ siteId, legendId }) => {
    jouerSon('decouverte');
    toasts.montrer({ texte: T.legende(recitLegende(legendId).titre), detail: T.heritage, image: 's.legende.1', fete: true, action: { nom: T.lire, faire: allerVoir(siteId) } });
  });
  sim.on('craterFound', ({ siteId, legendId }) => {
    jouerSon('decouverte');
    toasts.montrer({ texte: T.cratere(recitCratere(legendId).titre), image: 's.cratere.0', action: { nom: T.lire, faire: allerVoir(siteId) } });
  });
  sim.on('treasureFound', ({ gold }) => { jouerSon('decouverte'); toasts.montrer({ texte: T.tresor(complet(gold)), image: 'i.or', fete: true }); });
  sim.on('recipeDiscovered', ({ recipeId }) => { jouerSon('decouverte'); toasts.montrer({ texte: T.recette(texteRecette(recipeId).nom), image: 'i.livre', fete: true }); });
  sim.on('coronation', () => {
    ambianceCouronnement();
    jouerSon('couronnement');
    const t = texteCouronnement();
    apresBataille(() => grandMoment(c, t, 's.capitale.1', { nom: t.nouvelle, faire: () => void nouvellePartie() }));
  });
  sim.on('worldVictory', () => {
    ambianceCouronnement();
    jouerSon('couronnement');
    apresBataille(() => grandMoment(c, texteSouverain(), 'b.chateau@3'));
  });
  const nouvellePartie = async (): Promise<void> => {
    if (await confirmer(TA.nouvellePartieQuestion, TA.nouvellePartieTexte, T.nouvellePartie)) quitter();
  };
  sim.on('capitalSubdued', ({ siteId, remaining }) => {
    jouerSon('victoire');
    toasts.montrer({ texte: TA.capitaleSoumise(nomDeSite(monde.sites[siteId]!, monde.seed), remaining), image: 's.capitale.1', fete: true, duree: 6000 });
  });
  sim.on('eraStarted', ({ era, def, siteIds }) => {
    jouerSon('raid');
    annoncerEre(def.key, era, siteIds.filter((i) => monde.sites[i]!.kind === SiteKind.Capitale).length);
  });
  sim.on('eraCompleted', ({ def }) => {
    jouerSon('couronnement');
    const t = texteEre(def.key);
    toasts.montrer({ texte: TA.ereFinie(t.nom), detail: `${t.recompense.nom} : ${t.recompense.desc}`, image: 'i.rang.6', fete: true, duree: 10_000 });
  });

  // ── Guerre ──
  // Un départ ou une arrivée change aussi les chances face au raid en cours.
  sim.on('missionsChanged', () => { alertesSales = true; if (raidConnu(c)) raidSale = true; });
  sim.on('missionArrived', ({ target }) => {
    jouerSon('charge');
    alertesSales = true;
    if (target.kind === 'site') toasts.montrer({ texte: TA.surPlace(nomCible(c, target)), image: 'i.attaque', action: { nom: TA.decider, faire: () => feuilles.ouvrir(panneauAssaut(c, target)) } });
  });
  sim.on('missionReturned', ({ loot }) => { if (loot > 0) toasts.montrer({ texte: TA.butinPorte(complet(loot)), image: 'i.pillage' }); });
  sim.on('trainingDone', ({ unit, count }) => toasts.montrer({ texte: TA.lotFini(count, texteUnite(unit).nom), image: `u.${unit}.0.${sim.weaponTier().tier}` }));
  sim.on('report', ({ report }) => {
    // Les autres rapports s'ouvrent au moment où on les provoque.
    if (report.kind === 'soumission') sim.markReportRead(report.id); // le joueur vient de payer, rien à lui apprendre
    if (report.kind !== 'espionnage') return;
    jouerSon(report.victory ? 'decouverte' : 'defaite');
    toasts.montrer({ texte: `${TA.titresRapport.espionnage} : ${report.victory ? TA.reussi : TA.reperes}`, detail: nomDeSite(monde.sites[report.siteId]!, monde.seed), image: 'i.espionnage', action: { nom: T.lire, faire: () => feuilles.ouvrir(panneauRapport(c, report.id)) } });
  });
  sim.on('heroLevelUp', ({ level }) => toasts.montrer({ texte: TA.roiNiveau(level), image: 'h.roi', fete: true }));
  sim.on('heroItemFound', ({ itemId }) => { jouerSon('decouverte'); toasts.montrer({ texte: TA.objet(texteObjet(itemId).nom), detail: texteObjet(itemId).desc, image: `h.${itemId}`, fete: true, duree: 6000 }); });
  sim.on('raidIncoming', () => { jouerSon('raid'); raidSale = alertesSales = true; });
  sim.on('raidResolved', ({ repelled, tile }) => {
    raidSale = alertesSales = true;
    const voir = (): void => { feuilles.fermer(); vue.setCamera(xDe(tile) + 0.5, yDe(tile) + 0.5, Math.max(18, vue.camera.zoom), true); };
    jouerSon(repelled ? 'victoire' : 'defaite');
    toasts.montrer(repelled ? { texte: TA.raidRepousse, image: 'i.bouclier', fete: true } : { texte: TA.raidSubi, detail: TA.raidSubiDetail, image: 'i.raid', erreur: true, action: { nom: T.voir, faire: voir } });
  });

  /** Ce qui attend une décision reste affiché sous la barre du haut : le raid, puis les assauts. */
  let alertesSales = true, raidSale = true;
  let formeAlertes = '';
  const montrerAlertes = (): void => {
    if (raidSale) { raidSale = false; relireRaid(c); }
    const raid = raidConnu(c);
    if (alertesSales) {
      alertesSales = false;
      const lieux = new Set(sim.missions().flatMap((m) => (m.state === 'sur-place' && m.target.kind === 'site' ? [m.target.siteId] : [])));
      const forme = `${raid?.id}|${[...lieux].join()}`;
      if (forme !== formeAlertes) {
        formeAlertes = forme;
        const ligne = (cle: string, texte: string, classe: string, faire: () => void): HTMLElement => {
          const b = bouton(`alerte-ligne ${classe}`, faire, image(cle, texte), h('span', '', texte), h('b'), h('em', '', TA.decider));
          b.dataset.alerte = classe;
          return b;
        };
        alertes.replaceChildren(
          ...(raid ? [ligne('i.raid', TA.raid, 'raid', () => { c.prendreOutil(null); feuilles.ouvrir(panneauRaid(c)); vue.setCamera(xDe(raid.tile) + 0.5, yDe(raid.tile) + 0.5, Math.max(16, Math.min(30, vue.camera.zoom)), false); requestAnimationFrame(() => montrerCase(raid.tile)); })] : []),
          ...[...lieux].slice(0, 3).map((id) => ligne('i.attaque', TA.surPlace(nomDeSite(monde.sites[id]!, monde.seed)), 'assaut', () => { c.prendreOutil(null); feuilles.ouvrir(panneauAssaut(c, { kind: 'site', siteId: id })); })));
      }
    }
    const reste = alertes.querySelector<HTMLElement>('.raid b');
    if (reste) ecrire(reste, duree(resteRaid(c)));
  };
  sim.on('cheatEnabled', () => majClasses());

  // ── Sauvegarde ──
  let depuisSauvegarde = 0;
  let echecAnnonce = false;
  const avecRoi = (s: SaveData): SaveData => ({ ...s, meta: { ...s.meta, ruler: d.identite.roi } });
  const enregistrement = (): Parameters<Sauvegardes['ecrire']>[0] => ({ slot: d.identite.slot, save: avecRoi(sim.serialize(d.identite.slot, d.identite.royaume)) });
  async function sauver(): Promise<boolean> {
    depuisSauvegarde = 0;
    try {
      await d.sauvegardes.ecrire(enregistrement());
      echecAnnonce = false;
      return true;
    } catch (e) {
      if (!echecAnnonce) toasts.montrer({ texte: T.sauvegardeRatee, erreur: true, duree: 8000 });
      echecAnnonce = true;
      if (!(e instanceof ErreurSauvegarde)) console.warn(e);
      return false;
    }
  }
  const cacher = (oui: boolean): void => {
    if (oui === cachee) return;
    cachee = oui;
    suspendreSon(oui);
    if (!oui) {
      precedent = performance.now(); // aucun rattrapage
      return;
    }
    const e = enregistrement();
    d.sauvegardes.ecrireVite(e);
    void d.sauvegardes.ecrire(e).catch(() => {});
  };
  document.addEventListener('visibilitychange', () => cacher(document.visibilityState === 'hidden'));
  addEventListener('pagehide', () => cacher(true));
  addEventListener('pageshow', () => cacher(document.visibilityState === 'hidden'));
  if (!d.sauvegardes.magasin.durable) toasts.montrer({ texte: T.sansStockage, erreur: true, duree: 8000 });
  surveillerVersion(() => toasts.montrer({ texte: T.nouvelleVersion, image: 'i.sauver', duree: 60_000, action: { nom: T.mettreAJour, faire: () => void sauver().then(() => d.changer(d.identite.slot)) } }));

  // ── Refermer : Échap et bouton retour ──
  function refermer(): boolean {
    if (fermerDialogue()) return true;
    if (feuilles.actuel) feuilles.fermer();
    else if (c.outil) { oublierReprise(); c.prendreOutil(null); }
    else return false;
    return true;
  }
  gererRetour({
    catalogueOuvert: () => feuilles.actuel?.cle === 'catalogue',
    reculer: () => {
      // Une bataille ne se quitte que par sa propre retraite.
      if (batailleOuverte() || refermer()) return;
      void confirmer(TA.quitterQuestion, TA.quitterTexte, TA.quitter).then((oui) => { if (oui) quitter(); });
    },
  });

  // ── Clavier (la carte garde les flèches, ZQSD, WA et + -) ──
  const touches: Record<string, () => void> = {
    c: ouvrirOnglet.cases, b: ouvrirOnglet.batir, r: ouvrirOnglet.recherches, k: ouvrirOnglet.royaume, g: ouvrirOnglet.armee, t: () => (c.outil?.nom === 'trace' ? c.prendreOutil(null) : ouvrirRoutes(c)), m: ouvrirOnglet.menu,
    o: ouvrirOnglet.objectifs, h: ouvrirOnglet.catalogue, p: ouvrirOnglet.options, x: () => vuePanneau.rentrer(monde), v: () => vuePanneau.basculer(), ' ': basculerPause,
  };
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (batailleOuverte()) return;
    if (e.key === 'Escape') return void refermer();
    if (/^[1-4]$/.test(e.key)) {
      if (!c.outil?.touche) ouvrirOnglet.cases();
      c.outil?.touche?.(Number(e.key));
      return;
    }
    const f = touches[e.key.toLowerCase()];
    if (!f || e.repeat) return;
    e.preventDefault();
    f();
  });

  // ── Boucle ──
  let precedent = performance.now();
  let dernierOr = 0, dernierTic = 0;
  const tic = (): void => {
    const jeu = sale, camera = cameraBougee;
    sale = cameraBougee = false;
    if (jeu) {
      barre.rafraichir();
      objectifs.rafraichir(sim);
      feuilles.salir();
    }
    feuilles.tic();
    c.outil?.tic({ camera, jeu });
    vuePanneau.tic();
    montrerAlertes();
    const n = nonLus(c);
    pastille.hidden = n === 0;
    ecrire(pastille, String(n));
    tutoriel.tic();
  };
  const boucle = (t: number): void => {
    if (arretee) return;
    requestAnimationFrame(boucle);
    const dt = Math.min(DT_MAX, Math.max(0, (t - precedent) / 1000));
    precedent = t;
    if (cachee || batailleOuverte()) return;
    try {
      if (c.vitesse > 0) {
        sim.advance(dt * c.vitesse, dt);
        depuisSauvegarde += dt;
      }
      if (t - dernierOr > 100) {
        dernierOr = t;
        barre.defiler();
      }
      if (t - dernierTic > 250) {
        dernierTic = t;
        tic();
      }
    } catch (e) {
      arretee = true;
      console.error(e);
      void sauver();
      toasts.montrer({ texte: T.erreurJeu, erreur: true, duree: 600_000 });
      return;
    }
    if (depuisSauvegarde >= SAUVEGARDE_SEC) void sauver();
  };
  addEventListener('resize', () => { sale = cameraBougee = true; vuePanneau.sale = true; });
  ambiance(sim.state.rank);
  majClasses();
  tic();
  requestAnimationFrame((t) => { precedent = t; boucle(t); });
  void sauver();
  return c;
}
