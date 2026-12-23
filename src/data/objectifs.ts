/**
 * Objectifs courts, dans l'ordre. Les 3 premiers non accomplis sont affichés.
 * On possède 9 cases au départ : le premier objectif demande UN achat.
 */
import { Res } from '../contracts';
import type { ObjectiveDef } from '../contracts';

type But = ObjectiveDef['goal'];
const o = (id: string, rewardGold: number, goal: But): ObjectiveDef => ({ id, goal, rewardGold });
const bat = (building: string, count = 1): But => ({ kind: 'build', building, count });
const cases = (count: number): But => ({ kind: 'tiles', count });
const debit = (res: Res, produced: number): But => ({ kind: 'flow', res, produced });
const lieu = (site: 'camp' | 'fort' | 'capitale' | 'legende' | 'tresor' | 'cratere', count: number): But => ({ kind: 'sites', site, count });

export const OBJECTIFS: ObjectiveDef[] = [
  // Hameau
  o('premiere-case', 25, cases(10)),
  o('premiere-ferme', 30, bat('ferme')),
  o('premier-etal', 40, bat('etal')),
  o('seize-cases', 40, cases(16)),
  o('premier-bucheron', 40, bat('bucheron')),
  o('premiere-recherche', 50, { kind: 'research', count: 1 }),
  o('trois-fermes', 50, bat('ferme', 3)),
  o('premiere-carriere', 60, bat('carriere')),
  o('premiere-scierie', 60, bat('scierie')),
  o('premiere-tour', 80, bat('tour')),
  o('quarante-cases', 100, cases(40)),
  o('rang-village', 150, { kind: 'rank', rank: 1 }),
  // Village
  o('premiere-amelioration', 100, { kind: 'upgrade', count: 1 }),
  o('premiere-route', 100, { kind: 'roads', count: 5 }),
  o('premier-marche', 120, bat('marche')),
  o('pain-chaud', 150, debit(Res.Pain, 12)),
  o('cinq-batiments-relies', 200, { kind: 'linked', count: 5 }),
  o('premier-village', 300, { kind: 'villages', count: 1 }),
  o('armes-en-bois', 150, debit(Res.ArmesBois, 8)),
  o('premiere-caserne', 150, bat('caserne')),
  o('lever-une-milice', 300, { kind: 'soldiers', count: 30 }),
  o('premier-entrepot', 200, bat('entrepot')),
  o('premiere-recette', 250, { kind: 'recipes', count: 1 }),
  o('premier-rucher', 150, bat('rucher')),
  o('premiere-eglise', 300, bat('eglise')),
  o('cent-vingt-cases', 300, cases(120)),
  o('tracer-une-palissade', 250, bat('rempart', 10)),
  o('premiers-eclaireurs', 300, { kind: 'missions', mission: 'espionnage', count: 1 }),
  o('premier-camp', 1000, lieu('camp', 1)),
  o('six-recherches', 400, { kind: 'research', count: 6 }),
  o('premier-port', 500, bat('port')),
  o('premiere-route-maritime', 500, { kind: 'searoutes', count: 1 }),
  o('population-deux-cents', 500, { kind: 'population', count: 200 }),
  o('deux-cent-cinquante-cases', 600, cases(250)),
  o('rang-bourg', 800, { kind: 'rank', rank: 2 }),
  // Bourg
  o('briques', 700, debit(Res.Briques, 10)),
  o('premiere-taverne', 900, bat('taverne')),
  o('cuir', 900, debit(Res.Cuir, 16)),
  o('premier-camp-militaire', 900, { kind: 'camps', count: 1 }),
  o('fermer-une-enceinte', 1000, { kind: 'enceinte', closed: 1 }),
  o('planches-libres', 1000, debit(Res.Planches, 60)),
  o('trois-villages', 1500, { kind: 'villages', count: 3 }),
  o('premiere-legende', 2000, lieu('legende', 1)),
  o('cinq-recettes', 2000, { kind: 'recipes', count: 5 }),
  o('premier-chantier-naval', 2000, bat('chantier')),
  o('premier-pillage', 1500, { kind: 'missions', mission: 'pillage', count: 1 }),
  o('mille-deux-cents-cases', 3000, cases(1200)),
  o('rang-comte', 5000, { kind: 'rank', rank: 3 }),
  // Comté
  o('premier-fer', 4000, debit(Res.Fer, 20)),
  o('outils', 4000, debit(Res.Outils, 16)),
  o('premier-manoir', 5000, bat('manoir')),
  o('armes-de-fer', 6000, { kind: 'weaponTier', tier: 2 }),
  o('premiere-ile', 8000, { kind: 'islands', count: 1 }),
  o('premier-tresor', 6000, lieu('tresor', 1)),
  o('armes-de-cuir', 8000, { kind: 'weaponTier', tier: 3 }),
  o('trois-cents-soldats', 8000, { kind: 'soldiers', count: 300 }),
  o('heros-aguerri', 8000, { kind: 'heroLevel', level: 3 }),
  o('trois-halles', 9000, bat('halle', 3)),
  o('quatre-camps', 10_000, lieu('camp', 4)),
  o('premier-fort', 15_000, lieu('fort', 1)),
  o('cinq-mille-cases', 20_000, cases(5000)),
  o('rang-duche', 30_000, { kind: 'rank', rank: 4 }),
  // Duché
  o('premier-acier', 20_000, debit(Res.Acier, 24)),
  o('premier-vin', 20_000, debit(Res.Vin, 30)),
  o('armes-acier', 40_000, { kind: 'weaponTier', tier: 4 }),
  o('quatre-camps-militaires', 40_000, { kind: 'camps', count: 4 }),
  o('dix-villages', 40_000, { kind: 'villages', count: 10 }),
  o('quatre-routes-maritimes', 45_000, { kind: 'searoutes', count: 4 }),
  o('argent-frappe', 50_000, bat('hotel-monnaie')),
  o('dix-huit-recettes', 60_000, { kind: 'recipes', count: 18 }),
  o('quatre-forts', 80_000, lieu('fort', 4)),
  o('premiere-capitale', 150_000, lieu('capitale', 1)),
  o('reseau-royal', 100_000, { kind: 'linked', count: 200 }),
  o('dix-huit-mille-cases', 150_000, cases(18_000)),
  o('rang-royaume', 200_000, { kind: 'rank', rank: 5 }),
  // Royaume
  o('bijoux', 150_000, debit(Res.Bijoux, 12)),
  o('trois-iles', 200_000, { kind: 'islands', count: 3 }),
  o('damas', 200_000, debit(Res.Damas, 20)),
  o('cathedrale', 250_000, bat('cathedrale')),
  o('deux-mille-soldats', 250_000, { kind: 'soldiers', count: 2000 }),
  o('armes-damas', 300_000, { kind: 'weaponTier', tier: 6 }),
  o('vingt-cinq-villages', 300_000, { kind: 'villages', count: 25 }),
  o('trente-cinq-recettes', 400_000, { kind: 'recipes', count: 35 }),
  o('huit-legendes', 400_000, lieu('legende', 8)),
  o('rang-couronne', 800_000, { kind: 'rank', rank: 6 }),
  // Couronne. Le moteur borne les nombres de lieux à ce que la partie contient.
  o('premier-cratere', 600_000, lieu('cratere', 1)),
  o('cent-mille-cases', 1_000_000, cases(100_000)),
  o('armes-celestes', 1_500_000, { kind: 'weaponTier', tier: 7 }),
  o('toutes-les-capitales', 3_000_000, lieu('capitale', 20)),
];
