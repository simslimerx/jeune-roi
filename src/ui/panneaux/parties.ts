/** Liste des parties : charger, renommer, exporter, supprimer, importer. Sert à l'écran titre et aux options. */
import type { Rank } from '../../contracts';
import { texteRang } from '../../data';
import { bouton, boutonIcone, h, icone, trace } from '../dom';
import { confirmer, demanderTexte } from '../feuille';
import { complet, date, duree } from '../format';
import type { Enregistrement, FichePartie, Sauvegardes } from '../stockage';
import type { Toasts } from '../toasts';
import { T } from '../textes.fr';

export interface ServicesParties {
  sauvegardes: Sauvegardes;
  toasts: Toasts;
  charger(slot: string): void;
  /** Emplacement de la partie ouverte, et de quoi l'enregistrer avant toute action sur elle. */
  courante?: { slot: string; sauver(): Promise<boolean>; renommer(nom: string): void };
  /** La liste est devenue vide, ou a changé. */
  surChange?(l: FichePartie[]): void;
}

export function telecharger(sauvegardes: Sauvegardes, e: Enregistrement): void {
  const nom = e.save.meta.name.normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'partie';
  const url = URL.createObjectURL(new Blob([sauvegardes.exporter(e)], { type: 'application/json' }));
  const a = h('a');
  a.href = url;
  a.download = T.nomFichier(nom, new Date().toISOString().slice(0, 10));
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function boutonImporter(s: ServicesParties, apres: () => void): HTMLElement {
  const champ = h('input');
  champ.type = 'file';
  champ.accept = '.json,application/json';
  champ.hidden = true;
  champ.addEventListener('change', () => {
    const f = champ.files?.[0];
    champ.value = '';
    if (!f) return;
    void f.text().then((t) => s.sauvegardes.importer(t)).then(
      (e) => { s.toasts.montrer({ texte: T.importFait(e.save.meta.name), image: 'i.sauver' }); apres(); },
      () => s.toasts.montrer({ texte: T.importRate, erreur: true, duree: 5000 }),
    );
  });
  return h('div', 'importer', champ, bouton('btn', () => champ.click(), icone('livre'), T.importerFichier));
}

export function listeParties(s: ServicesParties): HTMLElement {
  const racine = h('div', 'liste');
  const erreur = (): void => void s.toasts.montrer({ texte: T.illisibleTexte, erreur: true, duree: 6000 });

  const ligne = (f: FichePartie): HTMLElement => {
    const courante = f.slot === s.courante?.slot;
    const m = f.meta;
    const nom = m?.name ?? T.illisible;
    const el = h('div', `bloc partie${m ? '' : ' alerte'}`,
      h('div', 'partie-tete', icone(`rang.${m?.rank ?? 0}`, nom, 'partie-ico'),
        h('div', '', h('strong', '', nom, m?.cheated ? h('em', 'marque-triche', T.marqueTriche) : null, courante ? h('em', 'marque-courante', T.partieEnCours) : null),
          h('small', '', m ? T.detailPartie(texteRang(Math.min(6, Math.max(0, m.rank)) as Rank).nom, complet(m.ownedCount), duree(m.gameTime)) : T.illisibleTexte),
          m ? h('small', 'doux', [f.roi, date(m.savedAt)].filter(Boolean).join(' · ')) : null)),
      h('div', 'partie-actions',
        m && !courante ? bouton('btn btn-or', () => s.charger(f.slot), T.charger) : null,
        m ? boutonIcone('btn btn-carre', T.renommer, () => void renommer(f), trace('crayon')) : null,
        m ? bouton('btn', () => void exporter(f), T.exporter) : null,
        courante ? null : boutonIcone('btn btn-carre', T.supprimer, () => void supprimer(f, nom), icone('demolir'))));
    el.dataset.slot = f.slot;
    return el;
  };
  const renommer = async (f: FichePartie): Promise<void> => {
    const nom = await demanderTexte(T.nouveauNom, f.meta!.name);
    if (!nom) return;
    if (f.slot === s.courante?.slot) {
      s.courante.renommer(nom);
      await s.courante.sauver();
    } else await s.sauvegardes.renommer(f.slot, nom).catch(erreur);
    await rendre();
  };
  const exporter = async (f: FichePartie): Promise<void> => {
    if (f.slot === s.courante?.slot) await s.courante.sauver();
    await s.sauvegardes.charger(f.slot).then((e) => telecharger(s.sauvegardes, e), erreur);
  };
  const supprimer = async (f: FichePartie, nom: string): Promise<void> => {
    if (!(await confirmer(T.supprimerQuestion(nom), T.supprimerTexte, T.supprimer, true))) return;
    await s.sauvegardes.supprimer(f.slot);
    await rendre();
  };
  const rendre = async (): Promise<void> => {
    const l = await s.sauvegardes.lister();
    racine.replaceChildren(...(l.length ? l.map(ligne) : [h('p', 'doux', T.aucunePartie)]),
      ...(s.sauvegardes.magasin.durable ? [] : [h('p', 'rouge', T.sansStockage)]),
      boutonImporter(s, () => void rendre()));
    s.surChange?.(l);
  };
  void rendre();
  return racine;
}
