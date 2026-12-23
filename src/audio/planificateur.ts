/** Distribue les notes d'un compositeur par petites tranches de temps. Pur : aucune horloge ici. */
import type { Bloc, Compositeur, NoteSon } from './composition';

export class Planificateur {
  private debutBloc: number;
  private bloc: Bloc;
  private index = 0;

  constructor(private readonly compositeur: Compositeur, depart: number) {
    this.debutBloc = depart;
    this.bloc = compositeur.suivant();
  }

  /** Notes dont le départ est avant `horizon` et qui n'ont pas encore été rendues, en temps absolu. */
  prendre(horizon: number): NoteSon[] {
    const sortie: NoteSon[] = [];
    for (;;) {
      const n = this.bloc.notes[this.index];
      if (n) {
        if (this.debutBloc + n.t >= horizon) return sortie;
        sortie.push({ ...n, t: this.debutBloc + n.t });
        this.index++;
      } else {
        const fin = this.debutBloc + this.bloc.duree;
        if (fin >= horizon) return sortie;
        this.debutBloc = fin;
        this.bloc = this.compositeur.suivant();
        this.index = 0;
      }
    }
  }

  /** Instant du prochain événement (note ou fin de bloc). */
  prochain(): number {
    const n = this.bloc.notes[this.index];
    return this.debutBloc + (n ? n.t : this.bloc.duree);
  }

  /**
   * Après un gel de la page, décale la partition au lieu de jouer d'un coup toutes les notes en retard.
   * Rend le décalage appliqué.
   */
  recaler(maintenant: number, tolerance: number): number {
    const retard = maintenant - this.prochain();
    if (retard <= tolerance) return 0;
    this.debutBloc += retard;
    return retard;
  }
}
