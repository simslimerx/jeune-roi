/** Limitation du débit des effets : regroupe, étouffe, ne mitraille jamais. Pur. */
import type { SfxName } from '../contracts';

export interface RegleEffet {
  /** Écart minimal entre deux départs du même effet, en secondes. */
  ecart: number;
  /** Durée approximative, pour compter les effets en cours. */
  duree: number;
  /** Les effets importants passent même quand la polyphonie est pleine. */
  important?: boolean;
  /** Baisse passagère de la musique sous l'effet (0 = aucune, 0.5 = moitié). */
  efface?: number;
}

export const REGLES: Record<SfxName, RegleEffet> = {
  clic: { ecart: 0.05, duree: 0.08 },
  achat: { ecart: 0.09, duree: 0.45 },
  'achat-lot': { ecart: 0.9, duree: 0.9 },
  construction: { ecart: 0.28, duree: 0.6 },
  demolition: { ecart: 0.35, duree: 1 },
  amelioration: { ecart: 0.35, duree: 1.4 },
  recherche: { ecart: 0.35, duree: 1.1 },
  decouverte: { ecart: 0.8, duree: 2.4, efface: 0.35 },
  rang: { ecart: 2, duree: 3, important: true, efface: 0.55 },
  objectif: { ecart: 0.5, duree: 1.4 },
  erreur: { ecart: 0.25, duree: 0.4 },
  route: { ecart: 0.15, duree: 0.5 },
  village: { ecart: 0.8, duree: 2.2, efface: 0.3 },
  raid: { ecart: 2.5, duree: 2.4, important: true, efface: 0.5 },
  victoire: { ecart: 2.5, duree: 3.4, important: true, efface: 0.65 },
  defaite: { ecart: 2.5, duree: 3.2, important: true, efface: 0.65 },
  couronnement: { ecart: 5, duree: 5, important: true, efface: 0.3 },
  epee: { ecart: 0.07, duree: 0.45 },
  fleche: { ecart: 0.06, duree: 0.4 },
  charge: { ecart: 0.8, duree: 1.8 },
};

export const MAX_EFFETS = 10;
/** Nombre d'achats demandés en rafale à partir duquel ils deviennent un seul « achat-lot ». */
export const SEUIL_LOT = 5;
const FENETRE_LOT = 0.6;
const FENETRE_REPETITION = 1.5;

export interface Decision {
  nom: SfxName;
  force: number;
}

export class LimiteurDebit {
  private readonly dernier = new Map<SfxName, number>();
  private readonly joues = new Map<SfxName, number[]>();
  private demandesAchat: number[] = [];
  private enCours: number[] = [];

  /** Que jouer pour cette demande, à cet instant ? `null` = rien. */
  demander(nom: SfxName, maintenant: number): Decision | null {
    if (nom === 'achat') {
      this.demandesAchat = this.demandesAchat.filter((t) => maintenant - t < FENETRE_LOT);
      if (this.demandesAchat.length < 64) this.demandesAchat.push(maintenant);
      const lot = this.dernier.get('achat-lot') ?? -Infinity;
      if (this.demandesAchat.length >= SEUIL_LOT) return this.autoriser('achat-lot', maintenant);
      if (maintenant - lot < 0.5) return null; // la bourse tinte déjà
    }
    return this.autoriser(nom, maintenant);
  }

  private autoriser(nom: SfxName, maintenant: number): Decision | null {
    const regle = REGLES[nom];
    if (!regle) return null; // nom inconnu à l'exécution : sans effet
    if (maintenant - (this.dernier.get(nom) ?? -Infinity) < regle.ecart) return null;
    this.enCours = this.enCours.filter((fin) => fin > maintenant);
    if (this.enCours.length >= MAX_EFFETS && !regle.important) return null;
    const recents = (this.joues.get(nom) ?? []).filter((t) => maintenant - t < FENETRE_REPETITION);
    // Chaque répétition rapprochée est un peu plus discrète que la précédente.
    const force = Math.max(0.4, 0.86 ** recents.length);
    recents.push(maintenant);
    this.joues.set(nom, recents);
    this.dernier.set(nom, maintenant);
    this.enCours.push(maintenant + regle.duree);
    return { nom, force };
  }
}
