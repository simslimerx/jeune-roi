/** Regroupement des ressources pour la barre du haut (logique pure). */
import { RES_CATEGORIES } from '../contracts';
import type { FlowLine, Rank, Res, ResCategory, ResourceDef } from '../contracts';

export interface LigneRessource { res: Res; cle: string; libre: number; ratio: number }
export interface GroupeRessources { categorie: ResCategory; lignes: LigneRessource[]; penuries: number }

/** Débloquée par le rang, ou déjà produite ou demandée (une ressource utile ne se cache jamais). */
export const visible = (def: ResourceDef, rang: Rank, f: FlowLine | undefined): boolean =>
  def.unlockRank <= rang || (f !== undefined && (f.produced > 0 || f.used > 0));

export function grouper(defs: readonly ResourceDef[], rang: Rank, flux: readonly FlowLine[]): GroupeRessources[] {
  return RES_CATEGORIES.map((categorie) => {
    const lignes = defs
      .filter((d) => d.category === categorie && visible(d, rang, flux[d.res]))
      .sort((a, b) => a.unlockRank - b.unlockRank || a.res - b.res)
      .map((d) => ({ res: d.res, cle: d.key, libre: flux[d.res]?.free ?? 0, ratio: flux[d.res]?.ratio ?? 1 }));
    return { categorie, lignes, penuries: lignes.filter((l) => l.ratio < 1).length };
  }).filter((g) => g.lignes.length > 0);
}

/** Tout tient-il sur une ligne sans replier ? Largeur utile en px CSS. */
export const tientEnLigne = (groupes: readonly GroupeRessources[], largeur: number, parCase = 70): boolean =>
  groupes.reduce((n, g) => n + g.lignes.length, 0) * parCase <= largeur;
