/** Tas binaire (clé, valeur), la plus petite clé au sommet ; à clé égale, la plus petite valeur. */
export class Tas {
  private readonly cles: number[] = [];
  private readonly valeurs: number[] = [];
  /** Clé du dernier élément retiré. */
  cle = 0;
  get taille(): number {
    return this.cles.length;
  }
  ajouter(cle: number, v: number): void {
    const { cles, valeurs } = this;
    let i = cles.length;
    cles.push(cle);
    valeurs.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cles[p] < cle || (cles[p] === cle && valeurs[p] <= v)) break;
      cles[i] = cles[p];
      valeurs[i] = valeurs[p];
      i = p;
    }
    cles[i] = cle;
    valeurs[i] = v;
  }
  retirer(): number {
    const { cles, valeurs } = this;
    const haut = valeurs[0];
    this.cle = cles[0];
    const cle = cles.pop()!;
    const v = valeurs.pop()!;
    const n = cles.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let e = 2 * i + 1;
        if (e >= n) break;
        if (e + 1 < n && (cles[e + 1] < cles[e] || (cles[e + 1] === cles[e] && valeurs[e + 1] < valeurs[e]))) e++;
        if (cle < cles[e] || (cle === cles[e] && v <= valeurs[e])) break;
        cles[i] = cles[e];
        valeurs[i] = valeurs[e];
        i = e;
      }
      cles[i] = cle;
      valeurs[i] = v;
    }
    return haut;
  }
}
