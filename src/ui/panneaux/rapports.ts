/** Rapports : la boîte et la lecture d'un rapport. */
import { UNIT_IDS } from '../../contracts';
import type { Report } from '../../contracts';
import { nomDeSite, texteNiveauArmes, texteObjet, texteUnite } from '../../data';
import { compte } from '../armees';
import type { Contexte } from '../contexte';
import { bouton, h, icone, image } from '../dom';
import type { Panneau } from '../feuille';
import { complet, duree } from '../format';
import { T, TA } from '../textes.fr';
import { ligneValeur } from './commun';
import { imageUnite, puceTroupes } from './troupes';

const lieuDe = (c: Contexte, r: Report): string => (r.siteId >= 0 ? nomDeSite(c.monde.sites[r.siteId]!, c.monde.seed) : TA.frontiere);
const issue = (r: Report): string =>
  r.kind === 'espionnage' ? (r.victory ? TA.reussi : TA.reperes) : r.kind === 'raid' ? (r.victory ? TA.repousse : TA.passe) : r.kind === 'soumission' ? TA.reussi : r.victory ? TA.victoire : TA.defaite;
const ICONE: Record<Report['kind'], string> = { attaque: 'attaque', pillage: 'pillage', espionnage: 'espionnage', renfort: 'renfort', raid: 'raid', soumission: 'or' };

export function panneauRapport(c: Contexte, id: number): Panneau {
  const r = c.sim.reports().find((x) => x.id === id);
  c.sim.markReportRead(id);
  if (!r) return { cle: 'rapport', titre: TA.onglets.rapports, corps: h('p', 'doux', TA.aucunRapport) };
  const { tier } = c.sim.weaponTier();
  /** Une ligne par type présent, une colonne par nombre. */
  const table = (titre: string, camp: 0 | 1, colonnes: [string, number[]][]): HTMLElement | null => {
    if (!compte(colonnes[0]![1])) return null;
    const armes = camp === 1 ? r.intel?.weaponTier ?? (r.siteId >= 0 ? c.sim.data.balance.siteWeaponTier[c.monde.sites[r.siteId]!.tier - 1] ?? 1 : 1) : tier;
    return h('div', 'bloc', h('table', 'pertes',
      h('caption', '', titre),
      h('thead', '', h('tr', '', h('th'), ...colonnes.map(([n]) => h('th', '', n)))),
      h('tbody', '', ...UNIT_IDS.flatMap((u, k) => (colonnes[0]![1][k] ? [h('tr', '', h('td', '', imageUnite(u, armes, camp), h('span', '', texteUnite(u).nom)), ...colonnes.map(([, t]) => h('td', '', complet(t[k]!))))] : [])))));
  };
  const combat = r.kind !== 'espionnage' && r.kind !== 'soumission';
  const corps = h('div', 'liste',
    h('div', 'fiche-tete', icone(ICONE[r.kind], TA.titresRapport[r.kind], 'fiche-img'),
      h('div', '', h('p', `issue ${r.victory ? 'vert' : 'rouge'}`, issue(r)), h('p', '', `${TA.titresRapport[r.kind]} : ${lieuDe(c, r)}`), h('p', 'doux', TA.ilYA(duree(c.sim.state.gameTime - r.at))))),
    r.kind === 'espionnage' && !r.victory ? h('p', '', TA.eclaireursReperes) : null,
    r.kind === 'raid' && !compte(r.sent) ? h('p', '', r.victory ? TA.sansCombat : TA.sansDefense) : null,
    r.kind === 'raid' && !r.victory ? h('p', 'doux', TA.raidSubiDetail) : null,
    r.loot > 0 || r.heroXp > 0 || r.itemId ? h('div', 'bloc',
      r.loot > 0 ? ligneValeur(TA.butin, T.prix(complet(r.loot)), 'vert') : null,
      r.heroXp > 0 ? ligneValeur(TA.experience, `+${complet(r.heroXp)}`) : null,
      r.itemId ? h('div', 'objet', image(`h.${r.itemId}`, texteObjet(r.itemId).nom, 'carte-img petit'), h('div', '', h('strong', '', `${TA.objetTrouve} : ${texteObjet(r.itemId).nom}`), h('small', '', texteObjet(r.itemId).desc))) : null) : null,
    r.intel ? h('div', 'bloc', h('h3', '', TA.defense), puceTroupes(r.intel.troops, r.intel.weaponTier, 1), ligneValeur(TA.leursArmes, texteNiveauArmes(r.intel.weaponTier).nom), r.intel.walls ? ligneValeur(TA.murs, complet(r.intel.walls)) : null, ligneValeur(TA.butinAttendu, T.prix(complet(r.intel.loot)))) : null,
    table(TA.nous, 0, [[TA.engages, r.sent], [TA.morts, r.dead], [TA.blessesCourt, r.wounded]]),
    combat ? table(TA.eux, 1, [[TA.engages, r.enemyBefore], [TA.battus, r.enemyLost]]) : null);
  return { cle: `rapport${id}`, titre: TA.titresRapport[r.kind], icone: 'rapport', corps };
}

export function ongletRapports(c: Contexte, ouvrir: (id: number) => void): HTMLElement[] {
  const l = c.sim.reports();
  if (!l.length) return [h('p', 'doux', TA.aucunRapport)];
  return l.map((r) => {
    const b = bouton(`carte-bat rapport${r.read ? '' : ' non-lu'}`, () => ouvrir(r.id), icone(ICONE[r.kind], TA.titresRapport[r.kind], 'carte-img petit'),
      h('span', 'carte-corps', h('span', 'carte-tete', h('strong', '', lieuDe(c, r)), h('b', r.victory ? 'vert' : 'rouge', issue(r))),
        h('small', 'doux', `${TA.titresRapport[r.kind]}, ${TA.ilYA(duree(c.sim.state.gameTime - r.at))}`)),
      r.read ? null : h('em', 'marque-courante', TA.nonLu));
    b.dataset.rapport = String(r.id);
    return b;
  });
}
