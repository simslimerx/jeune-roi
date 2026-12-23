/**
 * Une partie ouverte : la simulation, la carte, l'interface et la boucle de jeu.
 *
 * Rythmes : la simulation avance à chaque image ; l'or défile 10 fois par
 * seconde ; tout le reste se met à jour 4 fois par seconde au plus, et seulement
 * quand un événement a dit que quelque chose avait changé.
 */
import { ART } from '../art';
import { SiteKind, SiteState } from '../contracts';
import type { GameSim, GameSpeed, SimEvents, WorldData } from '../contracts';
import { nomDeSite, nomNiveauVillage, recitCratere, recitLegende, texteBatiment, texteCouronnement, texteObjectif, texteRang, texteRecette, texteSouverain } from '../data';
import type { createMapView } from '../map/view';
import { Bandeau } from './bandeau';
import { Barre } from './barre';
import { OutilAchat } from './carte/achat';
import { caseDe, possedee, revelee, xDe, yDe } from './carte/cases';
import { oublierReprise, reprendreConstruction } from './carte/construction';
import type { Contexte, Outil } from './contexte';
import { bouton, boutonIcone, ecrire, h, icone, trace } from './dom';
import { dialogue, Feuilles } from './feuille';
import { complet, duree } from './format';
import { ouvrirRoutes } from './fonctions';
import { PanneauVue } from './minicarte';
import { panneauBatir } from './panneaux/batir';
import { panneauCatalogue } from './panneaux/catalogue';
import { panneauBatiment } from './panneaux/ficheBatiment';
import { cleLieu, panneauCase, panneauLieu } from './panneaux/ficheLieu';
import { panneauMenu } from './panneaux/menu';
import { CarteObjectifs, panneauObjectifs } from './panneaux/objectifs';
import { choixVitesse, panneauOptions } from './panneaux/options';
import type { ServicesParties } from './panneaux/parties';
import { panneauRecherches } from './panneaux/recherches';
import { panneauRessource } from './panneaux/ressource';
import { panneauRoyaume } from './panneaux/royaume';
import { surveillerVersion } from './pwa';
import { reglages } from './reglages';
import { ambiance, jouerSon, suspendreSon } from './sons';
import { ErreurSauvegarde, type Sauvegardes } from './stockage';
import { Toasts } from './toasts';
import { T } from './textes.fr';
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
const ONGLETS: [Onglet, string, string][] = [['cases', 'zone', 'C'], ['batir', 'construire', 'B'], ['recherches', 'recherche', 'R'], ['royaume', 'autorite', 'K'], ['menu', 'livre', 'M']];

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
    menu: () => basculer('menu', ouvrirMenu),
    objectifs: () => basculer('objectifs', () => feuilles.ouvrir(panneauObjectifs(c))),
    catalogue: () => basculer('catalogue', () => feuilles.ouvrir(panneauCatalogue(sim))),
    options: () => basculer('options', () => feuilles.ouvrir(panneauOptions(c, services, quitter))),
  };
  const onglets = h('nav', 'onglets', ...ONGLETS.map(([id, ico, t]) => {
    const b = bouton('onglet', () => ouvrirOnglet[id](), icone(ico, T.onglets[id]), h('span', '', T.onglets[id]));
    b.dataset.onglet = id;
    b.title = T.raccourci(T.onglets[id], t);
    return b;
  }));
  const rubanPause = bouton('ruban-pause', basculerPause, trace('lecture'), T.enPause);
  hud.replaceChildren(barre.racine,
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
  const salir = (): void => { sale = true; };
  for (const ev of ['tilesChanged', 'buildingsChanged', 'flowsChanged', 'goldRateChanged', 'kingdomSizeChanged', 'researchBought', 'siteChanged', 'enceintesChanged', 'seaRoutesChanged', 'armyChanged', 'cheatEnabled'] as (keyof SimEvents)[]) sim.on(ev, salir);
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
  const grandMoment = (t: { titre: string; texte: string; continuer: string }): void => {
    const b = sim.summary();
    void dialogue<boolean>(t.titre, (ok) => [
      h('p', 'recit', t.texte),
      h('div', 'trois', h('div', '', h('span', '', T.cCases), h('b', '', complet(b.tiles))), h('div', '', h('span', '', T.batiments), h('b', '', complet(b.buildings))), h('div', '', h('span', '', T.tempsJeu), h('b', '', duree(b.gameTime)))),
      h('div', 'rangee-boutons', bouton('btn btn-or', () => ok(true), t.continuer)),
    ], true);
  };
  sim.on('coronation', () => { jouerSon('couronnement'); grandMoment(texteCouronnement()); });
  sim.on('worldVictory', () => { jouerSon('couronnement'); grandMoment(texteSouverain()); });
  sim.on('cheatEnabled', () => majClasses());

  // ── Sauvegarde ──
  let depuisSauvegarde = 0;
  let echecAnnonce = false;
  const enregistrement = (): Parameters<Sauvegardes['ecrire']>[0] => ({ slot: d.identite.slot, roi: d.identite.roi, save: sim.serialize(d.identite.slot, d.identite.royaume) });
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

  // ── Clavier (la carte garde les flèches, ZQSD, WA et + -) ──
  const touches: Record<string, () => void> = {
    c: ouvrirOnglet.cases, b: ouvrirOnglet.batir, r: ouvrirOnglet.recherches, k: ouvrirOnglet.royaume, t: () => (c.outil?.nom === 'trace' ? c.prendreOutil(null) : ouvrirRoutes(c)), m: ouvrirOnglet.menu,
    o: ouvrirOnglet.objectifs, h: ouvrirOnglet.catalogue, p: ouvrirOnglet.options, x: () => vuePanneau.rentrer(monde), v: () => vuePanneau.basculer(), ' ': basculerPause,
  };
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === 'Escape') {
      if (feuilles.actuel) feuilles.fermer();
      else if (c.outil) { oublierReprise(); c.prendreOutil(null); }
      return;
    }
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
    tutoriel.tic();
  };
  const boucle = (t: number): void => {
    if (arretee) return;
    requestAnimationFrame(boucle);
    const dt = Math.min(DT_MAX, Math.max(0, (t - precedent) / 1000));
    precedent = t;
    if (cachee) return;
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
