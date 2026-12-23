/**
 * Fin d'opération : remet les totaux d'aplomb dans le bon ordre, fait monter le
 * rang, valide les objectifs, puis distribue les événements. Chaque méthode
 * publique qui modifie l'état passe par `finir`, jamais par les modules eux-mêmes.
 */
import { majEntretien, majRythmes } from './armee';
import { refaireAutorite } from './autorite';
import { refaireMultLocaux } from './batiments';
import { redevoiler } from './cases';
import { calculerDebits, calculerOr } from './debits';
import { preparerEffets, recalculerEffets } from './effets';
import { decouvrir, majEntrepots } from './entrepots';
import { majEres } from './eres';
import { LIBRE } from './etat';
import type { Jeu } from './etat';
import { annoncer, distribuer } from './evenements';
import { majExploration, majMer } from './mer';
import { promouvoir, validerObjectifs } from './progression';
import { majReseau } from './reseau';
import { majEnceintes } from './remparts';
import { majTaille } from './taille';
import { majCroissance } from './villages';

/** Recalcule ce qui est marqué comme périmé. */
export function mettreAJour(jeu: Jeu): void {
  const { sale, mult } = jeu;
  const refaireEffets = sale.effets;
  if (sale.effets) {
    const rayon = mult.rayonEntrepot;
    preparerEffets(jeu);
    sale.effets = false;
    sale.debits = true;
    if (mult.rayonEntrepot !== rayon) {
      for (const w of jeu.entrepots) jeu.centresSales.add(w.tile);
      sale.entrepots = true;
    }
  }
  if (sale.mer) majMer(jeu);
  if (sale.entrepots) majEntrepots(jeu);
  if (sale.reseau) majReseau(jeu);
  if (sale.enceintes) majEnceintes(jeu);
  if (sale.armee) majEntretien(jeu);
  if (sale.debits) {
    const { voisinage } = mult;
    calculerDebits(jeu, () => refaireMultLocaux(jeu));
    if (mult.voisinage !== voisinage) {
      const b = jeu.etat.buildings;
      for (let id = 0; id < b.count; id++) if (b.type[id] !== LIBRE && jeu.voisins[id] > 0) jeu.batimentsModifies.add(id);
    }
  }
  // Les recettes de royaume valent selon leur efficacité, connue seulement maintenant.
  const signature = jeu.royaux.map((c) => `${c.cle}:${c.e}`).join();
  if (refaireEffets || signature !== jeu.signatureRoyaux) {
    const { rayonAutorite, brouillard } = mult;
    recalculerEffets(jeu);
    jeu.signatureRoyaux = signature;
    if (mult.rayonAutorite !== rayonAutorite) refaireAutorite(jeu);
    if (mult.brouillard > brouillard) redevoiler(jeu);
    sale.or = sale.taille = true;
  }
  if (sale.taille) majTaille(jeu);
  if (sale.or) calculerOr(jeu);
}

export function finir(jeu: Jeu): void {
  const { etat, sale } = jeu;
  const or = jeu.or.total;
  const { population, tileCap } = etat;
  const { signatureRoyaux } = jeu;
  const produit = jeu.produit.slice();
  const utilise = jeu.utilise.slice();
  let effets = false;
  majEres(jeu);
  do {
    effets ||= sale.effets;
    mettreAJour(jeu);
  } while (promouvoir(jeu));
  if (jeu.portees.size > 0 || jeu.data.buildings.some((d) => d.naval === 'port' && jeu.nbParType[d.type] > 0)) majExploration(jeu);
  majCroissance(jeu);
  majRythmes(jeu);
  decouvrir(jeu);
  validerObjectifs(jeu);

  if (jeu.produit.some((v, r) => v !== produit[r]) || jeu.utilise.some((v, r) => v !== utilise[r])) annoncer(jeu, 'flowsChanged', {});
  if (jeu.or.total !== or) annoncer(jeu, 'goldRateChanged', {});
  // Un effet peut aussi changer le nombre de camps permis.
  if (effets || jeu.signatureRoyaux !== signatureRoyaux || etat.population !== population || etat.tileCap !== tileCap) annoncer(jeu, 'kingdomSizeChanged', {});
  distribuer(jeu);
}

/** Reste-t-il quelque chose à recalculer ? */
export function perime(jeu: Jeu): boolean {
  return Object.values(jeu.sale).some(Boolean);
}
