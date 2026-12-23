/** Textes de la page de démonstration du son. */
import type { SfxName } from '../contracts';

export const TEXTES = {
  rangs: ['Hameau', 'Village', 'Bourg', 'Comté', 'Duché', 'Royaume', 'Couronne'],
  bataille: 'Bataille',
  couronnement: 'Couronnement',
  silence: 'Silence',
  enPause: 'Reprendre',
  pause: 'Simuler un onglet caché',
  attente: 'Appuyez sur un bouton pour ouvrir le son.',
  indisponible: 'Le son n’est pas disponible dans ce navigateur.',
  etat: (humeur: string, voix: number) => `En cours : ${humeur}. Voix actives : ${voix}.`,
  suspendu: 'Son suspendu.',
  effets: {
    clic: 'Clic', achat: 'Achat', 'achat-lot': 'Achat en lot', construction: 'Construction', demolition: 'Démolition',
    amelioration: 'Amélioration', recherche: 'Recherche', decouverte: 'Découverte', rang: 'Nouveau rang', objectif: 'Objectif',
    erreur: 'Erreur', route: 'Route', village: 'Village', raid: 'Raid', victoire: 'Victoire', defaite: 'Défaite',
    couronnement: 'Couronnement', epee: 'Épée', fleche: 'Flèche', charge: 'Charge',
  } satisfies Record<SfxName, string>,
};
