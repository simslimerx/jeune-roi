/**
 * Catalogue illustré : page autonome et aide en jeu.
 *
 * Navigation par ancre : '' (accueil), '#s/batiments' (section), '#b/scierie'
 * (fiche). La liste reste en place sous la fiche ; le bouton retour du
 * téléphone remonte les fiches une à une puis revient à la liste.
 */
import { ART } from '../art';
import type { Rank } from '../contracts';
import { DATA, texteRang } from '../data';
import './catalogue.css';
import { compterImages, creerPeintre, dessinee } from './images';
import { SECTIONS, construireCatalogue, filtrer } from './modele';
import type { Bloc, Fait, Fiche, Lien, Niveau, SectionId, Vue } from './modele';
import { NOMS_SECTIONS, T, TEXTES_SECTIONS } from './textes.fr';

export interface OptionsCatalogue {
  /** Ids des recettes trouvées par le joueur : elles s'affichent en entier. */
  discoveredRecipes?: string[];
  /** Rang actuel du joueur : ce qui est au-dessus est marqué comme pas encore débloqué. */
  rank?: Rank;
  /** Vrai dans le jeu : pas de titre ni de lien « Jouer », le titre de l'onglet ne change pas. */
  embedded?: boolean;
}

/** Apostrophes courbes et espaces insécables devant % ; : ! ? à l'affichage seulement. */
const typographie = (s: string): string => s.replace(/'/g, '’').replace(/ (?=[%;:!?»])/g, '\u00a0').replace(/« /g, '«\u00a0');

type Enfant = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(balise: K, classe = '', ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  for (const e of enfants) if (e) el.append(typeof e === 'string' ? typographie(e) : e);
  return el;
}
function bouton(classe: string, action: () => void, ...enfants: Enfant[]): HTMLButtonElement {
  const b = h('button', classe, ...enfants);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
/** Petites icônes d'interface tracées (aucune n'existe dans ART). */
function trace(d: string): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const ICONE = { retour: 'M15 5l-7 7 7 7', suivant: 'M9 5l7 7-7 7', croix: 'M6 6l12 12M18 6L6 18', loupe: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21', bas: 'M6 9l6 6 6-6' };

/** Largeur du conteneur à partir de laquelle la liste et la fiche sont côte à côte (même valeur dans catalogue.css). */
const LARGE = 860;

export function mountCatalogue(container: HTMLElement, opts: OptionsCatalogue = {}): () => void {
  const cat = construireCatalogue(opts.discoveredRecipes ? { discoveredRecipes: opts.discoveredRecipes } : {});
  const peintre = creerPeintre();
  const ancreInitiale = location.hash;
  const titreInitial = document.title;

  // ── État ──
  let section: SectionId | null = null;
  let categorie: string | null = null;
  let rang: Rank | null = null;
  let texte = '';
  let rangsOuverts = false;
  let fiche: Fiche | null = null;
  let listeFaite = '';
  const defilements = new Map<string, number>();

  // ── Squelette ──
  const champ = h('input', 'cat-champ');
  Object.assign(champ, { type: 'search', placeholder: T.chercher, autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
  champ.setAttribute('aria-label', T.chercherLabel);
  const vider = bouton('cat-vider', () => { champ.value = ''; chercher(''); champ.focus(); }, trace(ICONE.croix));
  vider.setAttribute('aria-label', T.effacer);
  const pucesSections = h('nav', 'cat-puces cat-puces-sections');
  pucesSections.setAttribute('aria-label', T.sections);
  const pucesFiltres = h('div', 'cat-puces cat-puces-filtres');
  pucesFiltres.setAttribute('role', 'group');
  pucesFiltres.setAttribute('aria-label', T.filtres);
  const pucesRangs = h('div', 'cat-puces cat-puces-rangs');
  pucesRangs.setAttribute('role', 'group');
  pucesRangs.setAttribute('aria-label', T.rangTous);

  let entete: HTMLElement | null = null;
  if (!opts.embedded) {
    const jouer = h('a', 'cat-jouer', T.jouer);
    jouer.href = './';
    const titre = h('a', 'cat-titre', h('strong', '', T.titre), h('span', '', ` – ${T.sousTitre}`), h('small', 'cat-version', T.version(__APP_VERSION__, __APP_COMMIT__)));
    titre.href = '#';
    titre.title = T.retourAccueil;
    entete = h('header', 'cat-entete', titre, jouer);
  }
  const contenu = h('div', 'cat-contenu');
  const { faites, attendues } = compterImages(cat.cles);
  const pied = h('footer', 'cat-pied', T.images(faites, attendues));
  const defileur = h('div', 'cat-defileur', contenu, pied);
  if (!opts.embedded) defileur.setAttribute('role', 'main');
  const liste = h('div', 'cat-liste',
    entete, h('div', 'cat-recherche', trace(ICONE.loupe), champ, vider), pucesSections, pucesFiltres, pucesRangs, defileur);
  const panneau = h('section', 'cat-panneau');
  const corps = h('div', 'cat-corps', liste, panneau);
  const racine = h('div', `cat-racine${opts.embedded ? ' cat-integre' : ''}`, corps);
  racine.lang = 'fr';
  const p = ART.palette;
  for (const [nom, cle] of [['fond', 'fond'], ['encre', 'encre'], ['or', 'or'], ['or-sombre', 'orSombre'], ['parchemin', 'parchemin'], ['parchemin-sombre', 'parcheminSombre'], ['texte', 'texte']] as const) {
    if (p[cle]) racine.style.setProperty(`--cat-${nom}`, p[cle]!);
  }
  container.append(racine);

  // ── Navigation ──
  const profondeur = (): number => (history.state as { catPile?: number } | null)?.catPile ?? 0;
  function naviguer(ancre: string, remplacer = false): void {
    if (fiche) defilements.set(fiche.id, panneau.scrollTop);
    const cible = ancre ? `#${ancre}` : location.pathname + location.search;
    const versFiche = cat.parId.has(ancre);
    const pileFiches = remplacer ? profondeur() : versFiche ? (fiche ? profondeur() + 1 : 1) : 0;
    history[remplacer ? 'replaceState' : 'pushState']({ ...(remplacer ? history.state as object : {}), catPile: pileFiches }, '', cible);
    lireAncre(false);
  }
  /** Ferme la fiche en revenant à l'entrée d'historique de la liste, s'il y en a une. */
  function fermer(): void {
    const n = profondeur();
    if (n > 0) history.go(-n);
    else naviguer(section ? `s/${section}` : '', true);
  }
  function lireAncre(restaurer: boolean): void {
    let ancre = '';
    try { ancre = decodeURIComponent(location.hash.slice(1)); } catch { /* ancre mal formée : accueil */ }
    const visee = cat.parId.get(ancre) ?? null;
    const sec = SECTIONS.find((s) => ancre === `s/${s}`) ?? null;
    if (visee) {
      // Lien partagé : la liste derrière la fiche montre sa section.
      if (!section && !texte && !fiche && profondeur() === 0) changerSection(visee.section);
    } else if (sec !== section) changerSection(sec);
    const change = visee !== fiche;
    fiche = visee;
    dessinerListe();
    if (change || !panneau.firstChild) dessinerPanneau(restaurer);
  }
  function changerSection(s: SectionId | null): void {
    section = s;
    categorie = null;
    rang = null;
    rangsOuverts = false;
  }

  // ── Liste ──
  function puce(actif: boolean, action: () => void, ...enfants: Enfant[]): HTMLButtonElement {
    const b = bouton(`cat-puce${actif ? ' cat-actif' : ''}`, action, ...enfants);
    b.setAttribute('aria-pressed', String(actif));
    return b;
  }
  function remplacerPuces(cible: HTMLElement, puces: HTMLElement[]): void {
    const x = cible.scrollLeft;
    cible.replaceChildren(...puces);
    cible.scrollLeft = x;
  }
  function centrerPuce(cible: HTMLElement): void {
    const a = cible.querySelector<HTMLElement>('.cat-actif');
    if (a) cible.scrollLeft = a.offsetLeft - (cible.clientWidth - a.offsetWidth) / 2;
  }
  const filtrerPar = (f: () => void): void => { f(); dessinerListe(); };

  function verrou(f: Fiche): boolean {
    return opts.rank !== undefined && f.rang !== null && f.rang > opts.rank && f.section !== 'recettes' && f.section !== 'rangs';
  }
  function vignette(f: Fiche): HTMLAnchorElement {
    const enLigne = f.section === 'recettes' || f.section === 'rangs';
    const a = h('a', `${enLigne ? 'cat-ligne' : 'cat-vignette'}${verrou(f) ? ' cat-verrou' : ''}`,
      peintre.boite(f.vignette, ''),
      h('span', 'cat-vignette-texte', h('b', '', f.nom), enLigne ? h('span', 'cat-sous', f.desc) : f.rang !== null && h('span', 'cat-sous', texteRang(f.rang).nom)));
    a.href = `#${f.id}`;
    return a;
  }
  function groupe(titre: string | null, fiches: Fiche[], detail = ''): HTMLElement {
    // Une grille par nature d'affichage : les recettes et les rangs se lisent en lignes.
    const enLigne = fiches[0]!.section === 'recettes' || fiches[0]!.section === 'rangs';
    return h('section', 'cat-groupe',
      titre && h('h2', '', titre, h('small', '', String(fiches.length))), detail && h('p', 'cat-intro', detail),
      h('div', enLigne ? 'cat-lignes' : 'cat-grille', ...fiches.map(vignette)));
  }
  function accueil(): HTMLElement[] {
    return [
      h('section', 'cat-accueil', h('h1', '', T.accueilTitre), h('p', '', T.accueilTexte)),
      h('div', 'cat-sections', ...SECTIONS.map((s) => {
        const fiches = cat.fiches.filter((f) => f.section === s);
        // De préférence trois images déjà dessinées, réparties dans la section.
        const pretes = fiches.filter((f) => dessinee(f.vignette));
        const vitrine = pretes.length >= 3 ? pretes : fiches;
        const a = h('a', 'cat-carte', h('span', 'cat-carte-images', ...[0, 1, 2].map((i) => vitrine[Math.floor((i * vitrine.length) / 3)]!).map((f) => peintre.boite(f.vignette, '', true))),
          h('b', '', NOMS_SECTIONS[s]), h('span', 'cat-sous', TEXTES_SECTIONS[s]), h('small', '', T.compte(fiches.length)));
        a.href = `#s/${s}`;
        return a;
      })),
    ];
  }
  function dessinerListe(): void {
    const cherche = texte.trim() !== '';
    racine.classList.toggle('cat-a-accueil', !section && !cherche && !fiche);
    racine.classList.toggle('cat-fiche-ouverte', fiche !== null);
    const cle = JSON.stringify([section, categorie, rang, texte]);
    const neuve = cle !== listeFaite;
    if (neuve) {
      listeFaite = cle;
      const elements: HTMLElement[] = [];
      if (!section && !cherche) elements.push(...accueil());
      else if (!cherche) {
        const l = filtrer(cat, { section, categorie, rang });
        const cats = cat.categories[section!].filter((c) => l.some((f) => f.categorie === c.id));
        elements.push(h('p', 'cat-intro', `${TEXTES_SECTIONS[section!]} ${T.compte(l.length)}.`));
        if (cats.length) for (const c of cats) elements.push(groupe(cats.length > 1 ? c.nom : null, l.filter((f) => f.categorie === c.id)));
        else if (l.length) elements.push(groupe(null, l));
      } else {
        const l = filtrer(cat, { rang, texte });
        const parSection = (s: SectionId): Fiche[] => l.filter((f) => f.section === s && (s !== section || !categorie || f.categorie === categorie));
        const presentes = SECTIONS.filter((s) => parSection(s).length).sort((a, b) => Number(b === section) - Number(a === section) || l.indexOf(parSection(a)[0]!) - l.indexOf(parSection(b)[0]!));
        elements.push(h('p', 'cat-intro', `${T.compte(presentes.reduce((n, s) => n + parSection(s).length, 0))}.`));
        presentes.forEach((s, i) => {
          if (section && i === (presentes[0] === section ? 1 : 0)) elements.push(h('p', 'cat-ailleurs', T.ailleurs));
          elements.push(groupe(NOMS_SECTIONS[s], parSection(s)));
        });
      }
      if (!contenuUtile(elements)) {
        elements.push(h('div', 'cat-rien', h('b', '', T.rien), h('p', '', T.rienConseil),
          (rang !== null || categorie) && bouton('cat-bouton', () => filtrerPar(() => { rang = null; categorie = null; }), T.retirerFiltres)));
      }
      contenu.replaceChildren(...elements);
      defileur.scrollTop = 0;

      vider.hidden = texte === '';
      pucesSections.replaceChildren(...[null, ...SECTIONS].map((s) => {
        const a = h('a', `cat-puce${s === section ? ' cat-actif' : ''}`, s ? NOMS_SECTIONS[s] : cherche ? T.toutes : T.accueil);
        a.href = s ? `#s/${s}` : '#';
        if (s === section) a.setAttribute('aria-current', 'page');
        return a;
      }));
      centrerPuce(pucesSections);
      const avecRang = cherche || cat.fiches.some((f) => f.section === section && f.rang !== null);
      const cats = section ? cat.categories[section] : [];
      pucesFiltres.hidden = !avecRang && !cats.length;
      remplacerPuces(pucesFiltres, [
        ...(avecRang ? [(() => {
          const b = puce(rang !== null, () => filtrerPar(() => { rangsOuverts = !rangsOuverts; listeRangs(); }), T.rangFiltre(rang === null ? null : texteRang(rang).nom), trace(ICONE.bas));
          b.classList.add('cat-puce-rang');
          b.setAttribute('aria-expanded', String(rangsOuverts));
          return b;
        })()] : []),
        ...(cats.length ? [puce(!categorie, () => filtrerPar(() => { categorie = null; }), T.toutes)] : []),
        ...cats.map((c) => puce(categorie === c.id, () => filtrerPar(() => { categorie = categorie === c.id ? null : c.id; }), c.nom)),
      ]);
      listeRangs();
    }
    for (const a of contenu.querySelectorAll('.cat-choisi')) a.classList.remove('cat-choisi');
    if (fiche) contenu.querySelector(`a[href="#${CSS.escape(fiche.id)}"]`)?.classList.add('cat-choisi');
    adapter();
  }
  const contenuUtile = (l: HTMLElement[]): boolean => l.some((e) => !e.matches('p'));
  function listeRangs(): void {
    pucesRangs.hidden = !rangsOuverts || pucesFiltres.hidden;
    pucesFiltres.querySelector('.cat-puce-rang')?.setAttribute('aria-expanded', String(rangsOuverts));
    remplacerPuces(pucesRangs, [
      puce(rang === null, () => filtrerPar(() => { rang = null; }), T.rangTous),
      ...DATA.ranks.map((r) => puce(rang === r.rank, () => filtrerPar(() => { rang = r.rank; }), texteRang(r.rank).nom)),
    ]);
  }
  function chercher(t: string): void {
    texte = t;
    dessinerListe();
  }

  // ── Fiche ──
  function lien(l: Lien): HTMLElement {
    const dedans = [peintre.boite(l.visuel, '', true), h('span', 'cat-lien-texte', h('b', '', l.nom), l.detail && h('span', 'cat-sous', l.detail))];
    if (l.vers === null) return h('span', 'cat-lien cat-lien-mort', ...dedans);
    const a = h('a', 'cat-lien', ...dedans);
    a.href = `#${l.vers}`;
    return a;
  }
  const liens = (l: Lien[]): HTMLElement | false => l.length > 0 && h('div', 'cat-liens', ...l.map(lien));
  function faits(l: Fait[]): HTMLElement | false {
    return l.length > 0 && h('dl', 'cat-faits', ...l.map((f) => h('div', '', h('dt', '', f.label), h('dd', '', f.icone && peintre.boite({ genre: 'pile', cles: [f.icone] }, '', true), f.valeur))));
  }
  const bloc = (b: Bloc): HTMLElement => h('section', 'cat-bloc', h('h3', '', b.titre), ...b.lignes.map((t) => h('p', '', t)), liens(b.liens));
  function galerie(vues: Vue[], nom: string): HTMLElement {
    const g = h('div', `cat-galerie${vues.length === 1 ? ' cat-galerie-seule' : ''}`,
      ...vues.map((v) => h('figure', '', peintre.boite(v.visuel, v.legende || nom), v.legende && h('figcaption', '', v.legende))));
    g.dataset.n = String(vues.length);
    return g;
  }
  function niveaux(l: Niveau[]): HTMLElement {
    const detail = h('div', 'cat-niveau-detail');
    detail.setAttribute('aria-live', 'polite');
    const choix = l.map((n, i) => {
      const b = bouton('cat-niveau', () => montrer(i), peintre.boite(n.visuel, n.nom), h('span', '', n.nom));
      return b;
    });
    function montrer(i: number): void {
      const n = l[i]!;
      choix.forEach((b, j) => { b.classList.toggle('cat-actif', i === j); b.setAttribute('aria-pressed', String(i === j)); });
      if (barre.scrollWidth > barre.clientWidth) barre.scrollTo({ left: choix[i]!.offsetLeft - (barre.clientWidth - choix[i]!.offsetWidth) / 2, behavior: 'smooth' });
      detail.replaceChildren(
        ...(n.desc ? [h('p', 'cat-niveau-desc', n.desc)] : []), ...[faits(n.faits)].filter((x) => x !== false),
        ...n.flux.map((x) => bloc({ titre: x.titre, liens: x.liens, lignes: [] })));
    }
    const barre = h('div', 'cat-niveaux', ...choix);
    montrer(0);
    barre.setAttribute('role', 'group');
    barre.setAttribute('aria-label', T.choisirNiveau);
    return h('div', '', l.length > 1 ? barre : galerie([{ visuel: l[0]!.visuel, legende: '' }], l[0]!.nom), detail);
  }
  function dessinerPanneau(restaurer: boolean): void {
    if (!opts.embedded) document.title = fiche ? `${fiche.nom} – ${T.titreEntier}` : T.titreEntier;
    if (!fiche) {
      panneau.replaceChildren(h('div', 'cat-vide', T.choisir));
      panneau.removeAttribute('aria-labelledby');
      return;
    }
    const f = fiche;
    const titre = h('h2', '', f.nom);
    titre.id = 'cat-fiche-titre';
    titre.tabIndex = -1;
    const retour = bouton('cat-rond cat-retour', () => (profondeur() > 0 ? history.back() : fermer()), trace(ICONE.retour));
    retour.setAttribute('aria-label', T.retour);
    const croix = bouton('cat-rond cat-fermer', fermer, trace(ICONE.croix));
    croix.setAttribute('aria-label', T.fermer);

    const soeurs = cat.fiches.filter((x) => x.section === f.section);
    const i = soeurs.indexOf(f);
    const voisine = (x: Fiche | undefined, classe: string, label: string): HTMLElement =>
      x ? bouton(`cat-voisine ${classe}`, () => naviguer(x.id, true), h('small', '', label), h('b', '', x.nom)) : h('span');

    panneau.replaceChildren(
      h('div', 'cat-barre', retour, titre, croix),
      h('article', 'cat-fiche',
        h('p', 'cat-chemin', [...new Set([NOMS_SECTIONS[f.section], cat.categories[f.section].find((c) => c.id === f.categorie)?.nom])].filter(Boolean).join(' · ')),
        f.niveaux.length ? null : galerie(f.vues, f.nom),
        h('p', `cat-desc${f.secrete ? ' cat-indice' : ''}`, f.desc),
        verrou(f) && h('p', 'cat-note', T.verrou(texteRang(f.rang!).nom)),
        f.niveaux.length ? niveaux(f.niveaux) : null,
        faits(f.faits), ...f.blocs.map(bloc),
        h('nav', 'cat-voisines', voisine(soeurs[i - 1], 'cat-avant', T.precedent), voisine(soeurs[i + 1], 'cat-apres', T.suivant))));
    panneau.setAttribute('aria-labelledby', titre.id);
    panneau.scrollTop = restaurer ? defilements.get(f.id) ?? 0 : 0;
    if (!large() || document.activeElement === document.body) titre.focus({ preventScroll: true });
  }

  // ── Adaptation et évènements ──
  const large = (): boolean => racine.clientWidth >= LARGE;
  /** Sur téléphone la fiche couvre la liste : celle-ci sort alors du parcours clavier. */
  function adapter(): void {
    liste.inert = fiche !== null && !large();
  }
  const taille = new ResizeObserver(adapter);
  taille.observe(racine);

  champ.addEventListener('input', () => chercher(champ.value));
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') champ.blur(); });
  racine.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    const ancre = a?.getAttribute('href');
    if (!ancre?.startsWith('#') || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const cible = ancre.slice(1);
    if (cible === '' && texte) { champ.value = ''; texte = ''; }
    if (cible !== (fiche?.id ?? (section ? `s/${section}` : ''))) naviguer(cible);
    else dessinerListe();
  });
  racine.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fiche) { e.stopPropagation(); fermer(); }
  });
  const surRetour = (): void => {
    if (fiche) defilements.set(fiche.id, panneau.scrollTop);
    lireAncre(true);
  };
  addEventListener('popstate', surRetour);
  lireAncre(false);

  return () => {
    removeEventListener('popstate', surRetour);
    taille.disconnect();
    peintre.arreter();
    racine.remove();
    if (!opts.embedded) document.title = titreInitial;
    // Dans le jeu, l'ancre du catalogue ne doit pas survivre à sa fermeture.
    if (opts.embedded && location.hash !== ancreInitiale) history.replaceState(null, '', location.pathname + location.search + ancreInitiale);
  };
}
