/** Écran titre et écran de nouvelle partie. */
import { WORLD_CONFIG_LIMITS, WORLD_PRESETS } from '../contracts';
import type { WorldConfig, WorldPreset } from '../contracts';
import { mountCatalogue } from '../catalogue';
import { bouton, boutonIcone, ecrire, h, image, trace } from './dom';
import { listeParties, type ServicesParties } from './panneaux/parties';
import type { FichePartie } from './stockage';
import { ROIS, ROYAUMES, T } from './textes.fr';

export interface NouvellePartie { config: WorldConfig; roi: string; royaume: string }
interface Suites { jouer(p: NouvellePartie): void; services: ServicesParties; parties: FichePartie[] }

const hasard = <V>(l: readonly V[]): V => l[Math.floor(Math.random() * l.length)]!;
const graineHasard = (): number => Math.floor(Math.random() * 1_000_000);
type Reglage = keyof typeof WORLD_CONFIG_LIMITS;
const PAS: Record<Reglage, number> = { villages: 10, camps: 5, capitals: 1 };

export const partieParDefaut = (): NouvellePartie => ({
  config: { seed: graineHasard(), ...WORLD_PRESETS.normal }, roi: hasard(ROIS), royaume: hasard(ROYAUMES),
});

/** Un petit paysage peint avec les images du jeu. */
function paysage(): HTMLElement {
  const poser = (cle: string, x: number, l: number, bas: number): HTMLElement => {
    const i = image(cle, '', 'paysage-img');
    i.style.cssText = `left:${x}%;width:${l}%;bottom:${bas}%`;
    return i;
  };
  return h('div', 'paysage',
    poser('m.8.2', -4, 40, 52), poser('m.8.5', 26, 46, 56), poser('m.8.3', 64, 40, 52),
    poser('m.7.3', -8, 50, 32), poser('m.7.4', 58, 52, 32),
    poser('b.chateau@3', 27, 46, 22),
    poser('m.6.0', 2, 17, 14), poser('m.6.1', 14, 17, 6), poser('m.6.3', 74, 15, 12), poser('m.6.5', 82, 18, 4), poser('m.6.2', 66, 15, 2));
}

export function ecranTitre(racine: HTMLElement, s: Suites): void {
  const lisibles = s.parties.filter((p) => p.meta);
  const derniere = lisibles[0];
  const jouer = derniere
    ? bouton('btn btn-or btn-geant', () => s.services.charger(derniere.slot), h('span', '', T.continuer), h('small', '', derniere.meta!.name))
    : bouton('btn btn-or btn-geant', () => s.jouer(partieParDefaut()), T.jouer);
  jouer.dataset.action = derniere ? 'continuer' : 'jouer';
  const nouvelle = bouton('btn btn-titre', () => ecranNouvelle(racine, s), derniere ? T.nouvellePartie : T.reglerPartie);
  nouvelle.dataset.action = 'nouvelle';
  const parties = bouton('btn btn-titre', () => ecranParties(racine, s), T.mesParties);
  parties.dataset.action = 'parties';
  const catalogue = bouton('btn btn-titre', () => ecranCatalogue(racine, s), T.catalogue);
  racine.replaceChildren(h('div', 'titre',
    h('div', 'titre-tete', h('h1', '', T.titre), h('p', '', T.sousTitre)),
    paysage(),
    h('div', 'titre-actions', jouer, nouvelle, h('div', 'rangee-boutons', parties, catalogue)),
    h('small', 'version', T.version(__APP_VERSION__, __APP_COMMIT__))));
}

function page(racine: HTMLElement, titre: string, retour: () => void, corps: HTMLElement, pied?: HTMLElement): void {
  racine.replaceChildren(h('div', 'page',
    h('header', 'page-tete', boutonIcone('rond', T.retour, retour, trace('retour')), h('h2', '', titre)),
    corps, pied));
}
function ecranParties(racine: HTMLElement, s: Suites): void {
  let l = s.parties;
  const services: ServicesParties = { ...s.services, surChange: (x) => { l = x; } };
  page(racine, T.mesParties, () => ecranTitre(racine, { ...s, parties: l }), h('div', 'page-corps', listeParties(services)));
}
function ecranCatalogue(racine: HTMLElement, s: Suites): void {
  const corps = h('div', 'page-corps page-pleine');
  let demonter = (): void => {};
  page(racine, T.catalogue, () => { demonter(); ecranTitre(racine, s); }, corps);
  demonter = mountCatalogue(corps, { embedded: true });
}

export function ecranNouvelle(racine: HTMLElement, s: Suites): void {
  const p = partieParDefaut();
  const presets = Object.keys(WORLD_PRESETS) as WorldPreset[];
  const actif = (): WorldPreset | null => presets.find((k) => (Object.keys(PAS) as Reglage[]).every((r) => WORLD_PRESETS[k][r] === p.config[r])) ?? null;

  const nom = (etiquette: string, cle: 'roi' | 'royaume', liste: readonly string[]): HTMLElement => {
    const champ = h('input', 'champ');
    Object.assign(champ, { value: p[cle], maxLength: 24, autocomplete: 'off', spellcheck: false });
    champ.id = `champ-${cle}`;
    champ.addEventListener('input', () => { p[cle] = champ.value; });
    const l = h('label', '', etiquette);
    l.htmlFor = champ.id;
    return h('div', 'champ-ligne', l, h('div', 'champ-duo', champ, boutonIcone('btn btn-carre', T.autreNom, () => { champ.value = p[cle] = hasard(liste.filter((x) => x !== p[cle])); }, trace('des'))));
  };

  const curseurs: (() => void)[] = [];
  const curseur = (cle: Reglage, etiquette: string, ico: string): HTMLElement => {
    const { min, max } = WORLD_CONFIG_LIMITS[cle];
    const valeur = h('b');
    const i = h('input', 'curseur');
    Object.assign(i, { type: 'range', min: String(min), max: String(max), step: String(PAS[cle]) });
    i.setAttribute('aria-label', etiquette);
    i.dataset.reglage = cle;
    const maj = (): void => {
      i.value = String(p.config[cle]);
      i.style.setProperty('--part', `${((p.config[cle] - min) / (max - min)) * 100}%`);
      ecrire(valeur, String(p.config[cle]));
    };
    const poser = (v: number): void => { p.config[cle] = Math.max(min, Math.min(max, v)); maj(); majPresets(); };
    i.addEventListener('input', () => poser(Number(i.value)));
    curseurs.push(maj);
    return h('div', 'reglage', h('div', 'ligne', h('span', 'reglage-nom', image(ico, etiquette), etiquette), valeur),
      h('div', 'reglage-curseur', boutonIcone('rond', `${T.moins} : ${etiquette}`, () => poser(p.config[cle] - PAS[cle]), trace('moins')), i, boutonIcone('rond', `${T.plus} : ${etiquette}`, () => poser(p.config[cle] + PAS[cle]), trace('plus'))));
  };
  const desc = h('p', 'doux');
  const boutons = presets.map((k) => {
    const b = bouton('segment', () => { Object.assign(p.config, WORLD_PRESETS[k]); for (const f of curseurs) f(); majPresets(); }, T.presets[k]);
    b.dataset.preset = k;
    return b;
  });
  const majPresets = (): void => {
    const a = actif();
    for (const b of boutons) b.setAttribute('aria-pressed', String(b.dataset.preset === a));
    ecrire(desc, T.presetsDesc[a ?? 'perso']);
  };

  const graine = h('input', 'champ');
  Object.assign(graine, { value: String(p.config.seed), inputMode: 'numeric', maxLength: 10, autocomplete: 'off' });
  graine.id = 'champ-graine';
  graine.addEventListener('input', () => {
    graine.value = graine.value.replace(/\D/g, '');
    p.config.seed = Number(graine.value || 0) >>> 0;
  });
  const etiquetteGraine = h('label', '', T.graine);
  etiquetteGraine.htmlFor = graine.id;

  const jouer = bouton('btn btn-or btn-geant', () => s.jouer({ ...p, roi: p.roi.trim() || ROIS[0]!, royaume: p.royaume.trim() || ROYAUMES[0]! }), T.jouer);
  jouer.dataset.action = 'jouer';
  const formulaire = h('div', 'page-corps',
    h('div', 'bloc', nom(T.nomRoyaume, 'royaume', ROYAUMES), nom(T.nomRoi, 'roi', ROIS)),
    h('div', 'bloc', h('h3', '', T.prereglages), h('div', 'segments', ...boutons), desc,
      curseur('villages', T.villages, 's.village.0'), curseur('camps', T.camps, 's.camp.0'), curseur('capitals', T.capitales, 's.capitale.0')),
    h('div', 'bloc', h('div', 'champ-ligne', etiquetteGraine, h('div', 'champ-duo', graine, boutonIcone('btn btn-carre', T.graineHasard, () => { p.config.seed = graineHasard(); graine.value = String(p.config.seed); }, trace('des'))), h('small', 'doux', T.graineAide))));
  for (const f of curseurs) f();
  majPresets();
  page(racine, T.nouvellePartie, () => ecranTitre(racine, s), formulaire, h('footer', 'page-pied', jouer));
}
