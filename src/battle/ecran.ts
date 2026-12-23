/** Écran de bataille : déploiement, combat au doigt ou à la souris, bilan. */
import './bataille.css';
import { UNIT_IDS } from '../contracts';
import type { BattleOrder, BattleResult, BattleSetup, Troops, UnitId, WeaponTier } from '../contracts';
import { ART } from '../art';
import { DATA, texteEffetSpecial, texteHeros, texteNiveauArmes, texteNiveauRempart, texteTerrain, texteUnite } from '../data';
import { Bataille, DT, DUREE_MAX } from './moteur';
import type { Fait, Formation } from './moteur';
import { Vue, affinites, chargerSprites, terrainDeBataille } from './rendu';
import { autoResolve, estimate } from './resolution';
import { TB } from './textes.fr';

export type SonBataille = 'epee' | 'fleche' | 'charge' | 'victoire' | 'defaite';
export interface OptionsBataille {
  onSon?: (nom: SonBataille) => void;
  /** Pour les tests : accès au moteur et à la vue dès que le terrain est prêt. */
  onPret?: (acces: { bataille: Bataille; vue: Vue; mesures: Mesures }) => void;
}
export interface Mesures { images: number; js: number; pas: number }

type Enfant = Node | string | null | undefined | false;
const typo = (s: string): string => s.replace(/'/g, '\u2019').replace(/ (?=[%;:!?])/g, '\u00a0');
function h<K extends keyof HTMLElementTagNameMap>(b: K, classe = '', ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(b);
  if (classe) el.className = classe;
  for (const e of enfants) if (e) el.append(typeof e === 'string' ? typo(e) : e);
  return el;
}
function bouton(classe: string, action: () => void, ...enfants: Enfant[]): HTMLButtonElement {
  const b = h('button', classe, ...enfants);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
const TRACES = {
  pause: '<path d="M6 4h4.5v16H6zM13.500 4H18v16h-4.500z"/>',
  lecture: '<path d="M7 3.500v17L20.500 12z"/>',
  menu: '<circle cx="12" cy="5" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="12" cy="19" r="2.200"/>',
  charge: '<path d="M2 20.500 14.500 8l1.800 1.800L3.800 22zM13 5.500 22 2l-3.500 9zM3 8h6v2.200H3zM1.500 12.500h5v2.200h-5z"/>',
  volee: '<path d="M4 21 15 10l-2.500-.500L20 3l-1 8.500-2-2L6 21zM2 13l7-7-1.800-.400L13 1l-.800 6-1.400-1.400L4 13zM12 22l6.500-6.500-1.600-.400L22 11l-.800 5.500-1.300-1.200L14 22z"/>',
  repli: '<path d="M10 3 1.500 11 10 19v-5h5.500a3.500 3.500 0 0 1 0 7H13v2h3a6 6 0 0 0 0-15h-6z"/>',
  libre: '<path d="M12 2a10 10 0 1 0 10 10h-3a7 7 0 1 1-7-7v3.500L18 4l-6-4z"/>',
  bat: '<path d="M8 4l9 8-9 8z"/>',
};
function trace(nom: keyof typeof TRACES): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = TRACES[nom];
  return s;
}
function image(cle: string, classe = ''): HTMLImageElement {
  const i = h('img', classe);
  i.src = ART.dataUrl(cle);
  i.alt = '';
  i.draggable = false;
  return i;
}
const nomUnite = (u: UnitId): string => texteUnite(u).nom;
const total = (t: Troops): number => t.reduce((s, n) => s + n, 0);

export function ouvrirBataille(conteneur: HTMLElement, setup: BattleSetup, onEnd: (r: BattleResult) => void, options: OptionsBataille = {}): () => void {
  const bataille = new Bataille(setup);
  const racine = h('div', 'bat');
  const canvas = h('canvas', 'bat-terrain');
  racine.append(canvas);
  conteneur.append(racine);
  const ferme = new AbortController();
  const { signal } = ferme;
  let vue: Vue | null = null;
  let phase: 'deploiement' | 'combat' | 'fin' = 'deploiement';
  let pause = false, vitesse = 1, image_ = 0, confirme = false, rendue = false;
  const choisies = new Set<number>();
  const mesures: Mesures = { images: 0, js: 0, pas: 0 };
  const unite = (u: UnitId, camp: 0 | 1): HTMLImageElement => image(`u.${u}.${camp}.${camp === 0 ? setup.playerWeaponTier : setup.enemyWeaponTier}`);

  // ── Sons : jamais plus de quelques-uns par seconde ──
  const dernierSon: Partial<Record<SonBataille, number>> = {};
  const son = (nom: SonBataille): void => {
    const t = performance.now();
    if (t - (dernierSon[nom] ?? -1e9) < 350) return;
    dernierSon[nom] = t;
    options.onSon?.(nom);
  };

  const fermer = (): void => {
    ferme.abort();
    cancelAnimationFrame(image_);
    observateur.disconnect();
    racine.remove();
  };

  // ── Barre du haut ──
  const compte = (classe: string): HTMLElement => h('b', classe);
  const nNous = compte('nous'), nEux = compte('eux');
  const part = h('i');
  const murBarre = h('i');
  const murBloc = h('div', 'bat-mur', image('i.rempart'), h('div', '', murBarre));
  const mur = bataille.murs[1] ?? bataille.murs[0];
  murBloc.hidden = !mur;
  if (mur) racine.classList.add('bat-mur-present');
  const bPause = bouton('bat-rond', () => mettrePause(!pause), trace('pause'));
  bPause.dataset.b = 'pause';
  const bVitesse = bouton('bat-rond', () => { vitesse = vitesse === 1 ? 2 : 1; bVitesse.textContent = `x${vitesse}`; bVitesse.classList.toggle('actif', vitesse === 2); bVitesse.setAttribute('aria-label', TB.vitesse(vitesse)); }, 'x1');
  bVitesse.dataset.b = 'vitesse';
  bVitesse.setAttribute('aria-label', TB.vitesse(1));
  const actions = h('div', 'bat-actions');
  const action = (nom: string, texte: string, faire: () => void, classe = ''): void => { const b = bouton(classe, () => { actions.hidden = true; faire(); }, texte); b.dataset.b = nom; actions.append(b); };
  action('auto', TB.auto, () => { bataille.terminer(); });
  action('retraite', TB.retraite, demanderRetraite, 'danger');
  if (setup.autoWin) action('triche', TB.triche, () => { bataille.victoire(); });
  actions.hidden = true;
  const bMenu = bouton('bat-rond bat-menu', () => { actions.hidden = !actions.hidden; }, trace('menu'));
  bMenu.dataset.b = 'menu';
  bMenu.setAttribute('aria-label', TB.menu);
  const haut = h('div', 'bat-haut', bPause, bVitesse,
    h('div', 'bat-balance', h('div', 'bat-camps', h('span', '', nNous), h('span', '', nEux)), h('div', 'bat-barre', part), murBloc), bMenu, actions);

  // ── Bas : sélection et ordres ──
  const choix = h('div', 'bat-choix');
  const listeCorps = h('div', 'bat-corps');
  const nos = bataille.formations.filter((f) => f.camp === 0);
  const actives = (): Formation[] => nos.filter((f) => f.active);
  const bTout = bouton('tout', () => { const a = actives(); choisir(choisies.size === a.length ? [] : a.map((f) => f.id)); }, TB.tout);
  bTout.dataset.b = 'tout';
  listeCorps.append(bTout);
  const corps = bataille.corps.filter((c) => c.camp === 0).map((c, k) => {
    const vie = h('i');
    const nom = c.nom || (c.armees.length > 1 ? TB.corps(k + 1, c.armees.length) : `${TB.garnison} ${k + 1}`);
    const b = bouton('', () => choisir(actives().filter((f) => f.corps === k).map((f) => f.id)), h('span', 'nom', c.heros && image('i.heros'), h('span', '', nom)), h('span', 'vie', vie));
    b.dataset.corps = String(k);
    listeCorps.append(b);
    return { b, vie, k, effectif0: c.effectif0 };
  });
  const ordres = h('div', 'bat-ordres');
  const bOrdres = (['charge', 'volee', 'repli'] as const).filter((o) => setup.orders.includes(o)).map((o) => {
    const voile = h('span', 'voile'), reste = h('span', 'reste');
    const b = bouton('bat-ordre', () => ordonner(o), trace(o), h('span', '', TB.ordres[o]), voile, reste);
    b.dataset.b = o;
    ordres.append(b);
    return { o, b, voile, reste };
  });
  const bLibre = bouton('bat-ordre libre', () => { bataille.commander(visees(), { type: 'auto' }); dire(TB.messages.libre); }, trace('libre'), h('span', '', TB.libre));
  bLibre.dataset.b = 'libre';
  bLibre.title = TB.aideLibre;
  ordres.append(bLibre);
  const bas = h('div', 'bat-bas', choix, listeCorps, ordres);

  const message = h('div', 'bat-message');
  message.setAttribute('role', 'status');
  message.style.opacity = '0';
  let finMessage = 0;
  function dire(texte: string, duree = 2600): void {
    message.textContent = typo(texte);
    message.className = 'bat-message';
    message.style.opacity = '1';
    finMessage = performance.now() + duree;
  }

  function choisir(ids: number[]): void {
    choisies.clear();
    for (const i of ids) choisies.add(i);
    majBas();
  }
  /** Sans sélection, un ordre vaut pour toute l'armée. */
  const visees = (): number[] => (choisies.size ? [...choisies] : actives().map((f) => f.id));

  function ordonner(o: BattleOrder): void {
    if (phase !== 'combat') return;
    const ids = visees();
    const n = bataille.ordonner(ids, o);
    if (!n) return dire(TB.messages.impossible[o]);
    dire(o === 'repli' && actives().every((f) => f.consigne.type === 'repli') ? TB.messages.repliTotal : TB.messages[o]);
    if (o === 'charge') son('charge');
    if (o === 'volee') son('fleche');
    majBas();
  }

  function mettrePause(oui: boolean): void {
    pause = oui;
    bPause.replaceChildren(trace(oui ? 'lecture' : 'pause'));
    bPause.classList.toggle('pause', oui);
    bPause.setAttribute('aria-label', oui ? TB.reprendre : TB.pause);
    if (!oui) finMessage = 0;
  }
  bPause.setAttribute('aria-label', TB.pause);

  function demanderRetraite(): void {
    if (confirme) return;
    confirme = true;
    const clore = (): void => { voile.remove(); confirme = false; };
    const oui = bouton('danger', () => { clore(); bataille.retraite(); }, TB.confirmerOui);
    oui.dataset.b = 'retraite-oui';
    const voile = h('div', 'bat-voile', h('div', 'bat-feuille', h('div', 'corps', h('h2', '', TB.confirmer), h('p', '', TB.confirmerTexte)), h('div', 'boutons', bouton('', clore, TB.confirmerNon), oui)));
    racine.append(voile);
  }

  function toucher(x: number, y: number, id: number, ajouter: boolean): void {
    if (!vue || phase !== 'combat') return;
    actions.hidden = true;
    const f = id >= 0 ? bataille.formations[id]! : null;
    if (f?.camp === 0) {
      if (ajouter) { if (choisies.has(id)) choisies.delete(id); else choisies.add(id); }
      else if (choisies.size === 1 && choisies.has(id)) choisies.clear();
      else { choisies.clear(); choisies.add(id); }
      return majBas();
    }
    if (!choisies.size) return dire(TB.aucuneChoisie);
    const ids = [...choisies];
    if (f) {
      vue.repere(f.x, f.y, true);
      const abri = ids.every((i) => !bataille.atteignable(bataille.formations[i]!, f));
      bataille.commander(ids, { type: 'attaquer', cible: id });
      return dire(abri ? TB.messages.abri : f.heros ? TB.messages.attaquerRoi : TB.messages.attaquer(nomUnite(f.unite)));
    }
    const p = vue.versTerrain(x, y);
    vue.repere(p.x, p.y, false);
    bataille.commander(ids, { type: 'aller', x: p.x, y: p.y });
    dire(TB.messages.aller, 1200);
  }

  // ── Mise à jour de l'interface ──
  function majHaut(): void {
    const n0 = bataille.valides(0), n1 = bataille.valides(1);
    const force0 = bataille.force(0), force1 = bataille.force(1);
    nNous.textContent = TB.nombre(n0);
    nEux.textContent = TB.nombre(n1);
    part.style.width = `${(100 * force0) / Math.max(1, force0 + force1)}%`;
    if (mur) murBarre.style.width = `${(100 * mur.pv) / mur.pvMax}%`;
    if (mur && !mur.debout) murBloc.style.opacity = '0.45';
  }
  let signature = '';
  function majBas(): void {
    for (const i of choisies) if (!bataille.formations[i]!.active) choisies.delete(i);
    const vifs = actives();
    bTout.classList.toggle('choisi', choisies.size > 0 && choisies.size === vifs.length);
    for (const c of corps) {
      let n = 0, tous = true, un = false;
      for (const f of nos) if (f.corps === c.k && f.active) { if (!f.heros) n += bataille.effectif(f); un = true; if (!choisies.has(f.id)) tous = false; }
      c.vie.style.width = `${(100 * n) / Math.max(1, c.effectif0)}%`;
      c.b.classList.toggle('perdu', !un);
      c.b.disabled = !un;
      c.b.classList.toggle('choisi', un && tous);
    }
    const ids = visees();
    for (const { o, b, voile, reste } of bOrdres) {
      let min = Infinity, pret = false;
      for (const i of ids) {
        const f = bataille.formations[i]!;
        if (bataille.ordrePossible(f, o)) pret = true;
        else if (o === 'charge' && !f.tireur && !f.surMur) min = Math.min(min, f.chargeAttente);
        else if (o === 'volee' && f.tireur) min = Math.min(min, f.voleeAttente);
      }
      b.classList.toggle('indispo', !pret);
      const attend = !pret && min < Infinity && min > 0;
      reste.textContent = attend ? String(Math.ceil(min)) : '';
      voile.style.background = attend ? `conic-gradient(rgba(0,0,0,.5) ${(min / (o === 'charge' ? 30 : 24)) * 360}deg, transparent 0)` : '';
    }
    // La ligne de choix ne change que si la sélection change.
    const s = choisies.size === 1 ? `1:${[...choisies][0]}:${bataille.effectif(bataille.formations[[...choisies][0]!]!)}` : `n:${choisies.size}:${vifs.length}`;
    if (s === signature) return;
    signature = s;
    if (choisies.size === 1) {
      const f = bataille.formations[[...choisies][0]!]!;
      if (f.heros) { choix.replaceChildren(image('h.roi'), h('b', '', texteHeros().nom)); return; }
      const { fort, craint } = affinites(f.unite);
      const par = vue?.parFigurine(f) ?? 1;
      choix.replaceChildren(unite(f.unite, 0), par > 1 ? h('span', 'par', `= ${par}`) : '', h('b', '', nomUnite(f.unite)), h('span', '', TB.nombre(bataille.effectif(f))),
        h('span', 'plus affin', TB.fortContre), ...(f.unite === 'siege' ? [image('i.rempart', 'affin')] : fort.slice(0, 3).map((u) => { const i = unite(u, 1); i.classList.add('affin'); return i; })),
        craint.length ? h('span', 'moins affin', TB.craint) : '', ...craint.slice(0, 2).map((u) => { const i = unite(u, 1); i.classList.add('affin'); return i; }));
    } else choix.replaceChildren(choisies.size ? h('b', '', choisies.size === vifs.length ? TB.touteArmee : TB.groupe(choisies.size)) : h('span', '', TB.aucuneChoisie));
  }

  function raconter(faits: readonly Fait[]): void {
    const M = TB.messages;
    for (const e of faits) {
      if (e.type === 'breche') { dire(e.camp === 1 ? M.breche : M.brecheNous, 4000); son('charge'); continue; }
      const f = bataille.formations[e.id]!;
      const nous = f.camp === 0;
      if (e.type === 'choc') son('epee');
      else if (e.type === 'volee') son('fleche');
      else if (e.type === 'alerte' && !nous) dire(M.alerte);
      else if (e.type === 'heros') dire(nous ? M.heros : M.herosEnnemi, 4000);
      else if (e.type === 'eclat' && nous) dire(M.eclat);
      else if (e.type === 'deroute') dire(nous ? M.derouteNous(nomUnite(f.unite)) : M.deroute(nomUnite(f.unite)), 3200);
      else if (e.type === 'battue') dire(nous ? M.battueNous(nomUnite(f.unite)) : M.battue(nomUnite(f.unite)), 3200);
    }
  }

  // ── Boucle : moteur à pas fixe, image à la cadence de l'écran ──
  let precedent = 0, reserve = 0, dernierTic = 0, apresFin = 0;
  function boucle(t: number): void {
    image_ = requestAnimationFrame(boucle);
    const reel = Math.min(0.25, Math.max(0, (t - precedent) / 1000));
    precedent = t;
    if (!vue) return;
    const debut = performance.now();
    let dt = 0;
    if (phase === 'combat' && !pause && !confirme) {
      dt = reel * vitesse;
      if (!bataille.fini) {
        reserve += dt;
        while (reserve >= DT && !bataille.fini) {
          reserve -= DT;
          bataille.avancer();
          mesures.pas++;
        }
      }
      if (bataille.formations.some((f) => f.active && f.etat === 'melee')) son('epee');
    }
    if (bataille.faits.length) {
      vue.constater(bataille.faits);
      raconter(bataille.faits);
      bataille.faits.length = 0;
    }
    vue.dessiner(bataille.fini ? 1 : reserve / DT, dt, reel, choisies);
    mesures.images++;
    mesures.js += performance.now() - debut;
    if (t - dernierTic > 200) {
      dernierTic = t;
      if (phase === 'combat') { majHaut(); majBas(); }
      if (pause && t > finMessage && !bataille.fini) { message.textContent = typo(TB.enPause); message.className = 'bat-message pause'; message.style.opacity = '1'; }
      else if (t > finMessage) message.style.opacity = '0';
    }
    if (phase === 'combat' && bataille.fini && (apresFin += reel) > 0.9) finir(bataille.fini, bataille);
  }

  function mesurer(): void {
    const { width: w, height: hh } = racine.getBoundingClientRect();
    if (!vue || !w || !hh) return;
    const combat = phase !== 'deploiement';
    const rh = haut.getBoundingClientRect(), rb = bas.getBoundingClientRect();
    const couche = w > hh && hh < 560;
    const mh = combat ? rh.height : 0;
    // Téléphone couché : la colonne des ordres commence juste sous la barre.
    bas.style.top = couche ? `${rh.height}px` : '';
    vue.disposer(w, hh, { haut: mh, gauche: 0, bas: combat && !couche ? hh - (rb.top - racine.getBoundingClientRect().top) : 0, droite: combat && couche ? rb.width : 0 });
    message.style.bottom = `${(combat && !couche ? rb.height + (hh - rb.bottom + racine.getBoundingClientRect().top) : 0) + 10}px`;
    message.style.left = combat && couche ? `${(w - rb.width) / 2}px` : '';
  }
  const observateur = new ResizeObserver(mesurer);
  observateur.observe(racine);

  // ── Gestes ──
  const doigts = new Map<number, { x: number; y: number }>();
  // La cible est celle qui est sous le doigt quand il se POSE : les troupes bougent pendant l'appui.
  let depart: { x: number; y: number; id: number } | null = null, bouge = false;
  const pos = (e: PointerEvent | WheelEvent): { x: number; y: number } => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    doigts.set(e.pointerId, pos(e));
    if (doigts.size === 1) { const q = pos(e); depart = { ...q, id: vue?.toucher(q.x, q.y) ?? -1 }; bouge = e.button > 0; } else bouge = true;
  }, { signal });
  canvas.addEventListener('pointermove', (e) => {
    const avant = doigts.get(e.pointerId);
    if (!avant || !vue) return;
    const p = pos(e);
    if (doigts.size === 1) {
      if (depart && Math.hypot(p.x - depart.x, p.y - depart.y) > (e.pointerType === 'mouse' ? 5 : 12)) bouge = true;
      if (bouge) vue.glisser(p.x - avant.x, p.y - avant.y);
    } else if (doigts.size === 2) {
      const autre = [...doigts.entries()].find(([i]) => i !== e.pointerId)![1];
      const d0 = Math.hypot(avant.x - autre.x, avant.y - autre.y), d1 = Math.hypot(p.x - autre.x, p.y - autre.y);
      vue.glisser((p.x - avant.x) / 2, (p.y - avant.y) / 2);
      if (d0 > 8) vue.zoomer(d1 / d0, (p.x + autre.x) / 2, (p.y + autre.y) / 2);
    }
    doigts.set(e.pointerId, p);
  }, { signal });
  const lever = (e: PointerEvent): void => {
    if (!doigts.delete(e.pointerId)) return;
    if (!doigts.size) {
      if (e.type === 'pointerup' && !bouge && depart) toucher(depart.x, depart.y, depart.id, e.shiftKey || e.ctrlKey);
      depart = null;
    }
  };
  canvas.addEventListener('pointerup', lever, { signal });
  canvas.addEventListener('pointercancel', lever, { signal });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); vue?.zoomer(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false, signal });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  document.addEventListener('keydown', (e) => {
    if (phase !== 'combat' || confirme || e.ctrlKey || e.metaKey || e.altKey) return;
    const o = ({ '1': 'charge', '2': 'volee', '3': 'repli' } as Record<string, BattleOrder>)[e.key];
    if (e.key === ' ') { e.preventDefault(); mettrePause(!pause); }
    else if (o && setup.orders.includes(o)) ordonner(o);
    else if (e.key.toLowerCase() === 'a') choisir(actives().map((f) => f.id));
    else if (e.key === 'Escape') choisir([]);
    else return;
    e.stopPropagation();
  }, { signal, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'combat' && !bataille.fini) mettrePause(true); }, { signal });

  // ── Feuilles ──
  const listeUnites = (t: Troops, camp: 0 | 1): HTMLElement =>
    h('div', 'bat-unites', ...UNIT_IDS.map((u, i) => { if (!t[i]) return null; const s = h('span', '', unite(u, camp), TB.nombre(t[i]!)); s.title = nomUnite(u); return s; }));
  const titre = (): string => (setup.pillage ? `${TB.pillage} : ` : '') + TB.titres[setup.kind];

  /**
   * Défense non espionnée : rien ici ne vient de `setup.enemy`. On part de la garnison
   * habituelle d'un lieu de ce genre et de ce tier, avec une large marge.
   */
  function supposition(): { bas: number; haut: number; chances: [number, number] } {
    const b = DATA.balance, g = b.siteGarrison[setup.kind];
    const n = g.base * setup.tier ** g.pow;
    const chance = (k: number): number => {
      const armes = b.siteWeaponTier[Math.min(setup.tier, b.siteWeaponTier.length) - 1] as WeaponTier;
      const e = estimate({ ...setup, enemyWeaponTier: armes, enemy: { ...setup.enemy, troops: g.mix.map((m) => Math.round(m * n * k)) }, walls: setup.walls > 0 ? Math.round(g.walls * setup.tier ** b.siteWallsTierPow) : 0 });
      return Math.min(95, Math.max(5, Math.round((e.winChance * 100) / 5) * 5));
    };
    const rond = (v: number): number => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1) * (v >= 10 ? 5 : 1); return Math.max(1, Math.round(v / p) * p); };
    return { bas: rond(n * 0.65), haut: rond(n * 1.5), chances: [chance(1.5), chance(0.65)] };
  }

  function deploiement(): HTMLElement {
    const su = setup.intel ? null : supposition();
    const e = su ? { winChance: su.chances[1] / 100, lossRatio: 0 } : estimate(setup);
    const n0 = setup.player.reduce((s, a) => s + total(a.troops), 0), n1 = total(setup.enemy.troops);
    const couleur = e.winChance >= 0.65 ? '#4f9d45' : e.winChance >= 0.4 ? '#dba638' : '#c63a2e';
    const jauge = h('i');
    jauge.style.cssText = su
      ? `width:${su.chances[1]}%;background:linear-gradient(90deg,#8a7350 ${(100 * su.chances[0]) / su.chances[1]}%,transparent 0),repeating-linear-gradient(115deg,#b79a6a 0 6px,#d9c59b 6px 12px)`
      : `width:${Math.round(e.winChance * 100)}%;background:${couleur}`;
    // Qui bat qui, pour les seules rencontres possibles aujourd'hui : nos avantages d'abord.
    const la = (u: UnitId, camp: 0 | 1): boolean => { const i = UNIT_IDS.indexOf(u); return camp === 1 ? !!su || !!setup.enemy.troops[i] : setup.player.some((a) => a.troops[i]); };
    const paires = ([['lancier', 'cavalier'], ['cavalier', 'archer'], ['archer', 'epeiste'], ['epeiste', 'lancier'], ['cavalier', 'siege']] as [UnitId, UnitId][])
      .flatMap(([a, b]) => ([[a, b, 0], [a, b, 1]] as [UnitId, UnitId, 0 | 1][]).filter(([x, y, c]) => la(x, c) && la(y, (1 - c) as 0 | 1)))
      .filter((x) => !su || x[2] === 0).sort((p, q) => p[2] - q[2]).slice(0, 8);
    const cercle = h('div', 'bat-cercle', ...paires.map(([a, b, c]) => { const s = h('span', '', unite(a, c), trace('bat'), su ? image(`u.${b}.1.1`) : unite(b, (1 - c) as 0 | 1)); s.title = `${nomUnite(a)} > ${nomUnite(b)}`; return s; }),
      setup.walls > 0 && la('siege', 0) ? h('span', '', unite('siege', 0), trace('bat'), image('i.rempart', 'mur')) : null);
    const lieu = [texteTerrain(terrainDeBataille(setup.terrain)).nom, setup.landing ? TB.debarquement : ''].filter(Boolean).join(', ');
    const special = (n: number): string => { const s = DATA.balance.weaponTiers[n - 1]!.special; return s ? `, ${texteEffetSpecial(s).nom.toLowerCase()}` : ''; };
    // Beaucoup de garnisons : une ligne par corps suffit.
    const armees = setup.player.length <= 6
      ? setup.player.map((a, i) => h('div', 'armee', h('b', '', a.hero && image('i.heros'), a.name || `${TB.garnison} ${i + 1}`), listeUnites(a.troops, 0)))
      : [h('div', 'armee', h('b', '', TB.corps(bataille.corps.length - 1, setup.player.length)), listeUnites(UNIT_IDS.map((_, u) => setup.player.reduce((s, a) => s + (a.troops[u] ?? 0), 0)), 0))];
    const commencer = bouton('principal', () => demarrer(), TB.chargement);
    commencer.disabled = true;
    commencer.dataset.b = 'commencer';
    void prete.then(() => { commencer.disabled = false; commencer.textContent = TB.commencer; });
    const auto = bouton('', () => { feuille.remove(); finir(autoResolve(setup), null); }, TB.auto);
    auto.dataset.b = 'auto-debut';
    const feuille = h('div', 'bat-voile', h('div', 'bat-feuille',
      h('div', 'corps',
        h('div', '', h('h2', '', titre()), h('p', 'sous', setup.kind === 'raid' || !setup.enemy.name ? lieu : `${setup.enemy.name}. ${lieu}`)),
        h('div', '', h('h3', '', TB.chances), h('div', 'bat-chances', h('b', '', su ? TB.inconnu.chances(...su.chances) : `${Math.round(Math.min(0.99, Math.max(0.01, e.winChance)) * 100)} %`), h('strong', '', su ? TB.inconnu.avis : TB.avis(e.winChance))),
          h('div', 'bat-jauge', jauge), h('p', 'sous', su ? TB.inconnu.pertes : TB.pertesPrevues(e.lossRatio)), (su ? su.chances[0] / 100 : e.winChance) < 0.9 ? h('p', 'bat-alerte', TB.siDefaite) : null),
        h('div', 'bat-face',
          h('div', 'bat-camp', h('h3', '', `${TB.nous} : ${TB.nombre(n0)}`), h('p', 'sous', texteNiveauArmes(setup.playerWeaponTier).nom + special(setup.playerWeaponTier)), ...armees,
            setup.playerEfficiency < 0.995 ? h('p', 'sous', TB.efficacite(setup.playerEfficiency)) : null,
            setup.rampart ? h('p', 'sous', TB.rempart(nomRempart(setup.rampart.level), total(setup.rampart.onWall))) : null),
          su ? campInconnu(su.bas, su.haut) : h('div', 'bat-camp ennemi', h('h3', '', `${TB.ennemi} : ${TB.nombre(n1)}`), h('p', 'sous', texteNiveauArmes(setup.enemyWeaponTier).nom + special(setup.enemyWeaponTier)), listeUnites(setup.enemy.troops, 1),
            setup.walls > 0 ? h('p', 'sous', TB.murs(setup.walls)) : null)),
        h('div', '', h('h3', '', TB.bat), cercle, marques(), h('p', 'sous', TB.figurines))),
      h('div', 'boutons', auto, commencer)));
    return feuille;
  }
  function campInconnu(bas_: number, haut_: number): HTMLElement {
    const ombre = (u: UnitId): HTMLElement => { const s = h('span', 'ombre', image(`u.${u}.1.1`), '?'); s.title = TB.inconnu.unite; return s; };
    return h('div', 'bat-camp ennemi', h('h3', '', TB.ennemi), h('p', 'effectif', TB.inconnu.effectif(bas_, haut_)), h('p', 'sous', TB.inconnu.armes),
      h('div', 'bat-unites', ombre('lancier'), ombre('archer'), ombre('cavalier')),
      setup.walls > 0 ? h('p', 'sous', TB.inconnu.murs) : null, h('p', 'conseil', image('i.espionnage'), h('span', '', TB.inconnu.conseil)));
  }
  function marques(): HTMLElement {
    const p = h('div', 'bat-marques');
    p.append(h('i', 'p'), h('i', 'm'), h('span', '', TB.lireMarques));
    return p;
  }
  function nomRempart(niveau: number): string {
    return texteNiveauRempart(['palissade', 'pierre', 'muraille'][niveau - 1] ?? 'palissade').nom;
  }

  function demarrer(): void {
    racine.querySelector('.bat-voile')?.remove();
    phase = 'combat';
    vue!.discret = false;
    racine.append(haut, bas, message);
    majHaut();
    majBas();
    mesurer();
    dire(setup.kind === 'raid' ? TB.messages.raid : TB.messages.debut);
    bPause.focus({ preventScroll: true });
  }

  function finir(r: BattleResult, jouee: Bataille | null): void {
    phase = 'fin';
    son(r.victory ? 'victoire' : 'defaite');
    haut.remove();
    bas.remove();
    message.remove();
    actions.hidden = true;
    const nosPertes = UNIT_IDS.map((_, u) => r.playerLosses.reduce((s, t) => s + (t[u] ?? 0), 0));
    const nosTroupes = UNIT_IDS.map((_, u) => setup.player.reduce((s, a) => s + (a.troops[u] ?? 0), 0));
    const tableau = (pertes: Troops, depart: Troops, camp: 0 | 1): HTMLElement => {
      const t = h('table', 'bat-pertes');
      UNIT_IDS.forEach((u, i) => {
        if (!depart[i]) return;
        const l = h('tr', '', h('td', '', unite(u, camp)), h('td', pertes[i] ? 'un' : '', TB.sur(pertes[i] ?? 0, depart[i]!)));
        l.title = nomUnite(u);
        t.append(l);
      });
      return t;
    };
    const temps = (jouee?.temps ?? r.durationSec) >= DUREE_MAX;
    const R = TB.recit;
    const recit = r.retreated ? R.retraite : r.victory ? (setup.kind === 'raid' ? (temps ? R.raidTemps : R.raid) : setup.pillage ? R.pillage : R.victoire) : temps ? R.temps : R.defaite;
    const suite = bouton('principal', () => { if (rendue) return; rendue = true; fermer(); onEnd(r); }, TB.continuer);
    suite.dataset.b = 'continuer';
    const feuille = h('div', 'bat-voile bat-bilan', h('div', 'bat-feuille',
      h('div', 'corps',
        h('div', '', h('h2', `bat-sceau ${r.victory ? 'v' : 'd'}`, r.victory ? TB.victoire : r.retreated ? TB.retraiteFaite : TB.defaite), h('p', '', recit), h('p', 'sous', TB.duree(r.durationSec))),
        h('div', 'bat-face',
          h('div', 'bat-camp', h('h3', '', TB.nous), h('p', 'sous', TB.horsCombat), tableau(nosPertes, nosTroupes, 0)),
          h('div', 'bat-camp ennemi', h('h3', '', TB.ennemi), h('p', 'sous', TB.horsCombat), tableau(r.enemyLosses, setup.enemy.troops, 1))),
        r.heroDown ? h('p', '', TB.roiBlesse) : null,
        total(nosPertes) ? h('p', 'sous', TB.blesses) : null),
      h('div', 'boutons', suite)));
    racine.append(feuille);
    suite.focus({ preventScroll: true });
  }

  const prete = chargerSprites(bataille).then((s) => {
    if (signal.aborted) return;
    vue = new Vue(canvas, bataille, s);
    vue.discret = !setup.intel;
    mesurer();
    options.onPret?.({ bataille, vue, mesures });
  });
  racine.append(deploiement());
  image_ = requestAnimationFrame((t) => { precedent = t; boucle(t); });
  return fermer;
}
