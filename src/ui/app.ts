/** Enchaînement des écrans : titre, génération avec progression, partie. */
import { ART } from '../art';
import { autoResolve, estimate } from '../battle/resolution';
import { DATA } from '../data';
import type { GenProgress, SaveData, WorldConfig } from '../contracts';
import { GEN_VERSION, generateWorldAsync, spawnEra } from '../map/gen';
import { createMapView } from '../map/view';
import { SIM } from '../sim';
import type { Contexte } from './contexte';
import { bouton, ecrire, h, image } from './dom';
import { ouvrirPartie } from './partie';
import { enregistrerServiceWorker, versionPlusRecente } from './pwa';
import { deverrouillerSon } from './sons';
import { nouvelEmplacement, ouvrirSauvegardes, roiDe, type Sauvegardes } from './stockage';
import { T } from './textes.fr';
import { ecranTitre } from './titre';
import { Toasts } from './toasts';

/** Partie à ouvrir juste après un rechargement de la page. */
const OUVRIR = 'jeune-roi.ouvrir';

export async function demarrer(racine: HTMLElement): Promise<void> {
  const carte = h('div', 'carte');
  const hud = h('div', 'hud');
  hud.hidden = true;
  const ecran = h('div', 'ecran');
  const toasts = new Toasts();
  racine.replaceChildren(carte, hud, ecran, h('div', 'toasts-titre', toasts.racine));
  const p = ART.palette;
  for (const k of ['fond', 'encre', 'texte', 'or', 'orClair', 'orSombre', 'parchemin', 'parcheminSombre', 'bois', 'boisClair', 'boisSombre', 'succes', 'danger', 'alerte']) {
    document.documentElement.style.setProperty(`--${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, p[k] ?? '');
  }
  addEventListener('pointerdown', deverrouillerSon, { once: true });
  enregistrerServiceWorker();

  const sauvegardes = await ouvrirSauvegardes();
  let demande: string | null = null;
  try {
    demande = sessionStorage.getItem(OUVRIR);
    sessionStorage.removeItem(OUVRIR);
  } catch { /* sans sessionStorage, on passe par le titre */ }

  const changer = (slot: string | null): void => {
    try { if (slot) sessionStorage.setItem(OUVRIR, slot); } catch { /* titre */ }
    location.reload();
  };

  const montrerTitre = async (): Promise<void> => {
    ecran.hidden = false;
    ecran.className = 'ecran';
    ecranTitre(ecran, {
      parties: await sauvegardes.lister(),
      services: { sauvegardes, toasts, charger: (slot) => void charger(slot) },
      jouer: (n) => void lancer(n.config, { slot: nouvelEmplacement(), royaume: n.royaume, roi: n.roi }),
    });
  };
  const charger = async (slot: string): Promise<void> => {
    try {
      const e = await sauvegardes.charger(slot);
      await lancer(SIM.configOfSave(e.save), { slot, royaume: e.save.meta.name, roi: roiDe(e) }, e.save);
    } catch (x) {
      console.warn(x);
      toasts.montrer({ texte: T.illisible, detail: T.illisibleTexte, erreur: true, duree: 7000 });
      await montrerTitre();
    }
  };
  const lancer = async (config: WorldConfig, identite: { slot: string; royaume: string; roi: string }, save?: SaveData): Promise<void> => {
    const progres = ecranChargement(ecran, identite.royaume, save ? T.chargementPartie : T.generation);
    try {
      const contexte = await creer(config, identite, save, progres, { carte, hud, sauvegardes, changer });
      ecran.hidden = true;
      ecran.replaceChildren();
      (window as unknown as { jeuneRoi: Contexte }).jeuneRoi = contexte; // pour tests/ui-parcours.mjs
    } catch (x) {
      console.error(x);
      const webgl = x instanceof Error && /webgl/i.test(x.message);
      progres(0, webgl ? T.erreurWebgl : T.erreurDemarrage);
      ecran.firstElementChild?.append(bouton('btn btn-or', () => changer(null), T.retourTitre));
    }
  };

  if (demande) await charger(demande);
  else {
    await montrerTitre();
    // Sur l'écran titre rien n'est en cours : une nouvelle version s'installe toute seule.
    if (await versionPlusRecente() && ecran.querySelector('.titre') && !rechargeRecente()) location.reload();
  }
}

/** Évite une boucle de rechargements si un cache intermédiaire garde l'ancienne page. */
function rechargeRecente(): boolean {
  try {
    const avant = Number(sessionStorage.getItem('jeune-roi.maj') ?? 0);
    sessionStorage.setItem('jeune-roi.maj', String(Date.now()));
    return Date.now() - avant < 120_000;
  } catch {
    return true;
  }
}

type Progres = (ratio: number, texte: string) => void;

function ecranChargement(ecran: HTMLElement, royaume: string, texte: string): Progres {
  const etape = h('p', '', texte);
  etape.setAttribute('role', 'status');
  const plein = h('span');
  const barre = h('div', 'progression', plein);
  barre.setAttribute('role', 'progressbar');
  ecran.hidden = false;
  ecran.replaceChildren(h('div', 'chargement', image('b.chateau@2', T.titre, 'chargement-img'), h('h1', '', royaume), barre, etape));
  return (ratio, t) => {
    plein.style.transform = `scaleX(${Math.max(0.02, Math.min(1, ratio))})`;
    barre.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    ecrire(etape, t);
  };
}

async function creer(
  config: WorldConfig, identite: { slot: string; royaume: string; roi: string }, save: SaveData | undefined, progres: Progres,
  d: { carte: HTMLElement; hud: HTMLElement; sauvegardes: Sauvegardes; changer(slot: string | null): void },
): Promise<Contexte> {
  // Une partie garde pour toujours la version du générateur qui l'a vue naître.
  const monde = await generateWorldAsync(config, (g: GenProgress) => progres(g.ratio * 0.85, T.etapes[g.step] ?? T.generation), save?.meta.genVersion ?? GEN_VERSION);
  progres(0.88, T.images);
  await new Promise((r) => setTimeout(r, 30));
  const sim = SIM.createGame(monde, DATA, save, { spawnEra, battle: { autoResolve, estimate } });
  const vue = await createMapView(d.carte, monde, ART);
  vue.attach(sim);
  progres(1, T.images);
  return ouvrirPartie({ sim, vue, monde, conteneur: d.carte, hud: d.hud, sauvegardes: d.sauvegardes, identite, changer: d.changer });
}
