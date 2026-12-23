/**
 * Tous les textes français du contenu du jeu, hors du code. Une traduction
 * n'aurait qu'à remplacer ce fichier. Aucune règle de jeu ici.
 */
import { Deposit, SiteKind, Terrain } from '../contracts';
import type { Branch, BuildingCategory, HeroSlot, Rank, Res, ResCategory, ShipId, Site, UnitId, WeaponTier } from '../contracts';

export interface Texte { nom: string; desc: string }
export interface TexteRecette extends Texte { indice: string }
export interface TexteEre extends Texte {
  /** Une phrase, à l'arrivée de l'Ère. */
  annonce: string;
  recit: string;
  recompense: Texte;
}
export interface Recit { titre: string; texte: string }
export interface Royaume { nom: string; souverain: string; capitale: string }

type Paire = readonly [string, string];
type Paires = Record<string, Paire>;

const enTexte = (p: Paire): Texte => ({ nom: p[0], desc: p[1] });
/** Texte de secours visible : un id oublié se repère à l'écran sans planter le jeu. */
function lire(table: Paires, id: string): Texte {
  const t = table[id];
  return t ? enTexte(t) : { nom: id, desc: '' };
}

// ───────────────────────── Ressources et carte ─────────────────────────

/** Index = Res. */
const T_RESSOURCES: readonly Paire[] = [
  ['Bois', 'Abattu en forêt, à la base de tout chantier.'],
  ['Pierre', 'Taillée dans les collines pour les tours et les murs.'],
  ['Argile', 'Tirée des berges, elle devient brique au four.'],
  ['Blé', 'Le grain des plaines : farine, bière et fourrage.'],
  ['Houblon', 'Ses cônes amers parfument la bière.'],
  ['Laine', 'Tondue dans les prairies, filée puis tissée.'],
  ['Poisson', 'Pêché dans toute eau voisine.'],
  ['Sel', 'Blanc trésor des côtes, il conserve les vivres.'],
  ['Minerai de fer', 'Roche rousse des montagnes, à fondre.'],
  ['Charbon', 'Nourrit les fours et les forges.'],
  ['Planches', 'Du bois scié droit, demandé partout.'],
  ['Briques', 'Argile cuite pour les bâtiments nobles.'],
  ['Farine', 'Le blé passé sous la meule.'],
  ['Pain', 'Sans pain, ni taverne ni soldats.'],
  ['Bière', 'Houblon et blé : la joie des tavernes.'],
  ['Étoffe', 'Laine tissée, pour les halles et les voiles.'],
  ['Vivres salés', 'Poisson et sel : ils suivent les armées.'],
  ['Fer', 'Le métal de tous les métiers.'],
  ['Outils', 'Ils équipent les artisans et les chantiers.'],
  ['Armes', 'Lames et pointes de fer pour les soldats réguliers.'],
  ['Diamants', 'Rarissimes, ils donnent les plus beaux bijoux.'],
  ['Argent', 'Le métal blanc, à ne pas confondre avec la monnaie d\'or.'],
  ['Cuir', 'Bottes, selles et armures souples.'],
  ['Acier', 'Fer affiné au charbon, dur et vif.'],
  ['Acier de Damas', 'Acier et argent mêlés en lames moirées.'],
  ['Bijoux', 'Un luxe qui rapporte de l\'or et de l\'Autorité.'],
  ['Fer céleste', 'Un métal tombé du ciel, le plus rare de tous.'],
  ['Chevaux', 'Pour la cavalerie ; libres, ils tirent les charrettes et rapportent.'],
  ['Vin', 'Mûri sur les coteaux, il enrichit villes et cités.'],
  ['Miel', 'Doux au pain, et ses abeilles aident les champs.'],
  ['Pierres précieuses', 'Rubis, saphirs et émeraudes pour le joaillier.'],
  ['Armes en bois', 'Gourdins, lances et arcs simples pour la milice.'],
];

const T_CATEGORIES: Record<ResCategory, string> = {
  vivres: 'Vivres', materiaux: 'Matériaux', metaux: 'Métaux', artisanat: 'Artisanat', luxe: 'Luxe', guerre: 'Guerre',
};
const T_CATEGORIES_BATIMENT: Record<BuildingCategory, string> = {
  royal: 'Royaux', recolte: 'Récolte', transformation: 'Ateliers', commerce: 'Commerce', militaire: 'Armée et défense', entrepot: 'Entrepôts', maritime: 'Marine',
};
const T_BRANCHES: Record<Branch, string> = {
  agriculture: 'Agriculture', industrie: 'Industrie', commerce: 'Commerce', autorite: 'Autorité', armee: 'Armée',
};

/** Index = Terrain. */
const T_TERRAINS: readonly Paire[] = [
  ['Mer', 'On n\'achète pas la mer, on la traverse.'],
  ['Côte', 'Plage de sable : salines, ports et pêcheries.'],
  ['Lac', 'Eau douce, poissonneuse et navigable.'],
  ['Rivière', 'Petit cours d\'eau ; une route y devient un pont.'],
  ['Plaine', 'Terre à blé et à houblon.'],
  ['Prairie', 'Herbe haute pour les troupeaux et les chevaux.'],
  ['Forêt', 'Du bois et du miel.'],
  ['Colline', 'Pierre, vignes et quelques filons.'],
  ['Montagne', 'Chère, mais pleine de métaux.'],
  ['Marais', 'Terre détrempée, peu généreuse.'],
  ['Fleuve', 'Grande eau navigable ; le pont y coûte cher.'],
];

/** Index = Deposit. */
const T_GISEMENTS: readonly string[] = [
  '', 'Gisement de fer', 'Gisement de charbon', 'Gisement d\'argile', 'Gisement de sel', 'Gisement de pierre',
  'Gisement de diamants', 'Gisement d\'argent', 'Cratère de fer céleste', 'Gisement de pierres précieuses',
];

/** Clés de BalanceConfig.roadLevels. */
const T_ROUTES: Paires = {
  'chemin': ['Chemin de terre', 'Relie à bon prix villages et bâtiments au château.'],
  'pierre': ['Route de pierre', 'Plus de production, des troupes plus rapides.'],
  'royale': ['Voie royale', 'Large et droite : le meilleur de chaque bâtiment.'],
};

const T_POPULATION: Texte = {
  nom: 'Population',
  desc: 'Chaque bâtiment, chaque amélioration attire des habitants. Plus ils sont nombreux, plus le royaume soutient de cases, de camps et de soldats.',
};

// ───────────────────────── Bâtiments ─────────────────────────

const T_BATIMENTS: Paires = {
  'chateau': ['Château', 'Le coeur du royaume : or, Autorité, première garnison et bout de toutes les routes.'],
  'tour': ['Tour royale', 'Un donjon modeste qui baisse le prix des cases proches.'],
  'eglise': ['Église', 'Sa cloche porte loin l\'Autorité du roi.'],
  'manoir': ['Manoir', 'Un vassal fidèle gouverne la contrée en ton nom.'],
  'cathedrale': ['Cathédrale', 'Un géant de pierre et de lumière, à l\'immense Autorité.'],
  'bucheron': ['Bûcheron', 'Coupe et replante : la forêt ne s\'épuise jamais.'],
  'carriere': ['Carrière', 'Extrait la pierre ; double sur un gisement.'],
  'ferme': ['Ferme à blé', 'Champs dorés des plaines ; aime la compagnie des ruches.'],
  'pecherie': ['Pêcherie', 'Filets et barques, au bord de toute eau.'],
  'bergerie': ['Bergerie', 'Des moutons, de la laine et un chien très occupé.'],
  'rucher': ['Rucher', 'Donne du miel et féconde les champs voisins.'],
  'glaisiere': ['Glaisière', 'Creuse l\'argile des berges ; double sur un gisement.'],
  'argiliere': ['Argilière', 'Une grande fosse, sur gisement d\'argile seulement.'],
  'mine-charbon': ['Mine de charbon', 'Dans la montagne ou la colline ; double sur un gisement.'],
  'houblonniere': ['Houblonnière', 'De hautes perches où grimpe le houblon.'],
  'tannerie': ['Tannerie', 'Élève les boeufs et tanne leur cuir. On la sent venir.'],
  'saline': ['Saline', 'La mer s\'évapore au soleil et laisse son sel.'],
  'mine-sel': ['Mine de sel', 'Des galeries blanches, sur gisement de sel seulement.'],
  'mine-fer': ['Mine de fer', 'Arrache le minerai aux hauteurs ; double sur un gisement.'],
  'ecurie': ['Écurie', 'Élève les chevaux de la prairie, grands mangeurs de blé.'],
  'mine-argent': ['Mine d\'argent', 'Un métal pâle, bien plus abondant sur un gisement.'],
  'vignoble': ['Vignoble', 'Des ceps alignés sur les collines ensoleillées.'],
  'mine-gemmes': ['Mine de gemmes', 'Rubis, saphirs, émeraudes : sur gisement seulement.'],
  'mine-diamants': ['Mine de diamants', 'On y tamise la lumière, sur gisement seulement.'],
  'extracteur': ['Extracteur de cratère', 'Détache le fer céleste, éclat par éclat.'],
  'scierie': ['Scierie', 'Débite le bois en planches ; aime les bûcherons proches.'],
  'atelier-bois': ['Atelier de la milice', 'Taille lances, arcs et gourdins avec de simples planches.'],
  'moulin': ['Moulin', 'Ses ailes tournent mieux entourées de champs.'],
  'boulangerie': ['Boulangerie', 'Du pain chaud, surtout si le moulin est voisin.'],
  'briqueterie': ['Briqueterie', 'Cuit l\'argile au charbon.'],
  'charbonniere': ['Charbonnière', 'Change le bois en charbon, loin de toute montagne.'],
  'brasserie': ['Brasserie', 'Houblon, blé et patience.'],
  'tisserand': ['Tisserand', 'La laine y devient étoffe.'],
  'saloir': ['Saloir', 'Couche le poisson dans le sel pour les longues marches.'],
  'fonderie': ['Fonderie', 'Fond le minerai en fer ; aime les mines proches.'],
  'forge-outils': ['Forge à outils', 'Marteaux, scies et socs pour tous les métiers.'],
  'armurerie': ['Armurerie', 'Forge les armes de fer de l\'armée.'],
  'acierie': ['Aciérie', 'Affine le fer à grand feu de charbon.'],
  'joaillier': ['Joaillier', 'Sertit gemmes ou diamants dans l\'argent, au choix.'],
  'forge-royale': ['Forge royale', 'Plie et replie l\'acier de Damas.'],
  'forge-celeste': ['Forge céleste', 'Unique au monde : on y bat le métal des étoiles.'],
  'etal': ['Étal', 'Quelques sacs de blé vendus au bord du chemin.'],
  'marche': ['Marché', 'Vend planches et laine ; mieux placé près d\'un bâtiment royal.'],
  'taverne': ['Taverne', 'Pain et bière contre bon or.'],
  'halle': ['Halle aux métiers', 'Étoffes, cuirs et outils sous un même toit.'],
  'comptoir': ['Comptoir maritime', 'Vend au large vivres, sel et étoffes.'],
  'hotel-monnaie': ['Hôtel de la Monnaie', 'Le métal d\'argent y paie de l\'or.'],
  'guilde': ['Guilde marchande', 'Bijoux, vin et acier pour les plus grandes fortunes.'],
  'guet': ['Tour de guet', 'Des guetteurs aux armes en bois découragent les pillards.'],
  'camp': ['Camp militaire', 'Loge une garnison, trois une fois devenu forteresse.'],
  'caserne': ['Caserne', 'Forme lanciers et épéistes.'],
  'camp-de-tir': ['Camp de tir', 'Forme archers et éclaireurs.'],
  'ecurie-de-guerre': ['Écurie de guerre', 'Forme les cavaliers ; les chevaux viennent des écuries.'],
  'atelier-de-siege': ['Atelier de siège', 'Assemble les engins qui ouvrent les murs.'],
  'infirmerie': ['Infirmerie', 'Remet sur pied les blessés, avec des linges et du miel.'],
  'rempart': ['Rempart', 'Se trace au doigt ; les segments se raccordent seuls.'],
  'porte': ['Porte', 'Laisse passer la route à travers le rempart.'],
  'tour-rempart': ['Tour de rempart', 'Tient les coins et loge vingt défenseurs.'],
  'entrepot': ['Entrepôt', 'Mélange des ressources pour former des recettes.'],
  'port': ['Port', 'Point de départ des routes maritimes.'],
  'chantier': ['Chantier naval', 'Construit et améliore de plus grands bateaux.'],
  'phare': ['Phare', 'Guide plus loin les bateaux des ports voisins.'],
};

/** Clés de BuildingDef.levelDefs. */
const T_NIVEAUX_REMPART: Paires = {
  'palissade': ['Palissade en bois', 'Des pieux serrés, vite plantés.'],
  'pierre': ['Mur de pierre', 'Plus haut, plus solide, plus de défenseurs.'],
  'muraille': ['Muraille fortifiée', 'Pierre, brique et fer : presque imprenable.'],
};
/** Index = niveau − 1. */
const T_NIVEAUX_CAMP: readonly Paire[] = [
  ['Campement', 'Des tentes, un feu et une garnison.'],
  ['Camp fortifié', 'Une enceinte de pieux et bien plus de lits.'],
  ['Forteresse', 'Trois garnisons derrière de vrais murs.'],
];
const T_NIVEAUX_CHATEAU: readonly Paire[] = [
  ['Petit château', 'Un héritage modeste, une garnison.'],
  ['Château fort', 'De hautes tours et une grande cour.'],
  ['Château royal', 'Trois garnisons veillent sur le trône.'],
];
/** Clés de BuildingDef.modes ; la clé '' est le mode 0. */
const T_MODES: Paires = {
  '': ['Pierres précieuses', 'Gemmes et argent.'],
  'diamants': ['Diamants', 'Diamants et argent, pour un meilleur rendement.'],
};

// ───────────────────────── Recettes ─────────────────────────

const T_RECETTES: Record<string, readonly [string, string, string]> = {
  'festin': ['Festin', '+15 % d\'or des villages proches.', 'Une table, une miche, une chope : le village chante.'],
  'grand-chantier': ['Grand chantier', 'Constructions 20 % moins chères partout.', 'Le bois, la pierre, et de quoi les assembler.'],
  'campagne-militaire': ['Campagne militaire', '+2 camps militaires permis, entretien de l\'armée réduit de 10 %.', 'Une armée veut des lames, des provisions et des tentes.'],
  'foire': ['Foire', '+50 % d\'or des routes, +8 % des marchés.', 'Le berger et le saunier font venir les charrettes.'],
  'haut-fourneau': ['Haut fourneau', '+25 % aux forges proches.', 'Des parois cuites, du métal et un feu d\'enfer.'],
  'banquet-royal': ['Banquet royal', '+12 % d\'or des villages, Autorité 10 % plus forte.', 'Coupes pleines, tartines dorées : la cour est ravie.'],
  'chevalerie': ['Chevalerie', 'Cavaliers 25 % plus forts et plus rapides.', 'Une monture, une selle, une lame.'],
  'milice': ['Milice', 'Formation 30 % plus rapide, raids plus rares.', 'Des bâtons, une miche, un manteau chaud : les voisins montent la garde.'],
  'palissades': ['Bordures', 'Routes 15 % moins chères.', 'Deux matériaux bruts suffisent à border un chemin.'],
  'soupe-du-pecheur': ['Soupe du pêcheur', 'Les villages proches grandissent 30 % plus vite.', 'Le filet et l\'épi dans la même marmite.'],
  'semailles': ['Semailles bénies', '+20 % aux champs proches.', 'Le grain aime le voisinage des abeilles.'],
  'charrettes': ['Charrettes bâchées', '+8 % d\'or des marchés.', 'Quatre planches, une couverture, et l\'on part vendre.'],
  'bornage': ['Bornage', 'Cases 8 % moins chères.', 'Pieux, écriteaux et bornes marquent la limite.'],
  'pain-epices': ['Pain d\'épices', '+10 % d\'or des villages et marchés proches.', 'Avant le four, ajoute une douceur à la poudre blanche.'],
  'veillees': ['Veillées d\'hiver', 'Autour : villages 20 % plus rapides, +20 % d\'impôts.', 'Un feu dans l\'âtre, des aiguilles qui cliquettent.'],
  'grands-filets': ['Grands filets', '+35 % aux pêcheries proches.', 'Des flotteurs, du fil, et l\'appât est déjà là.'],
  'four-banal': ['Four banal', '+20 % aux métiers de bouche proches.', 'Des murs qui gardent la chaleur, et de quoi pétrir.'],
  'scriptorium': ['Scriptorium', 'Recherches 10 % moins chères.', 'Il faut une reliure et des signets pour garder le savoir.'],
  'joutes': ['Joutes du dimanche', '+12 % d\'or des villages proches.', 'On se bat pour rire, puis on trinque pour de bon.'],
  'rabatteurs': ['Rabatteurs', '+25 % aux élevages proches.', 'Gourdin en main et bottes aux pieds, les loups s\'éloignent.'],
  'hydromel': ['Hydromel', '+20 % d\'or des marchés proches.', 'Le doux et l\'amer fermentent ensemble.'],
  'poterie': ['Poterie', '+7 % d\'or des marchés.', 'La terre des berges et un feu tout simple.'],
  'pavage': ['Pavage', 'Routes 15 % moins chères, troupes 10 % plus rapides.', 'Deux façons de paver, posées côte à côte.'],
  'echafaudages': ['Échafaudages', 'Améliorations 12 % moins chères.', 'Des perches, des sangles et un enduit frais.'],
  'veilleurs': ['Veilleurs de nuit', 'Raids 25 % plus rares.', 'Un brasero et un bon manteau épais.'],
  'moisson': ['Fête de la moisson', '+25 % aux cultures et élevages proches.', 'L\'épi, la miche et la chope : du champ à la table.'],
  'bottes-fourrees': ['Bottes fourrées', 'Troupes en mission 20 % plus rapides.', 'Ce que le boeuf et le mouton offrent aux pieds gelés.'],
  'fours-couverts': ['Fours couverts', 'Forges et fours proches consomment 15 % de moins.', 'Garde la braise à l\'abri d\'un bon mur rouge.'],
  'voilure': ['Voilure neuve', '+25 % d\'or du commerce maritime.', 'Un mât, une toile.'],
  'onguents': ['Onguents', 'Blessés guéris 40 % plus vite.', 'Un pansement propre et une douceur qui referme les plaies.'],
  'chansons-de-geste': ['Chansons de geste', '+25 % d\'expérience pour le héros.', 'On les chante le verre haut, une lame accrochée au mur.'],
  'fourgons': ['Fourgons', '+25 % de butin.', 'Il faut tirer la caisse, et il faut une caisse.'],
  'calfatage': ['Calfatage', '+25 % de capacité des bateaux.', 'La coque, l\'étoupe et le noir qui bouche les trous.'],
  'galeries': ['Galeries étayées', '+25 % aux mines proches.', 'Des poutres et des pioches.'],
  'prospection': ['Prospection', 'Autour : +12 % aux mines, +25 % aux carrières.', 'Compare deux cailloux, l\'un gris, l\'autre roux.'],
  'eclaireurs': ['Longues reconnaissances', 'Le brouillard recule de 2 cases.', 'Bonnes bottes et provisions de route.'],
  'provisions-de-bord': ['Provisions de bord', '+25 % de portée des bateaux.', 'Ce que le marin mange et ce qu\'il boit.'],
  'harnais': ['Harnais neufs', 'Troupes 15 % plus rapides, +5 % d\'or des marchés.', 'La bête et sa bride.'],
  'grand-labour': ['Grand labour', '+40 % aux fermes à blé proches.', 'Un attelage, un soc, une semence.'],
  'machines-de-siege': ['Machines de siège', 'Engins de siège 30 % plus forts.', 'Des poutres, des boulons et des courroies tendues.'],
  'remparts': ['Hommes aux créneaux', 'Raids 40 % moins dommageables, remparts 25 % plus solides.', 'Un mur ne vaut rien sans lames au-dessus.'],
  'garde-manger': ['Garde-manger', 'Métiers de bouche proches 20 % plus sobres.', 'Le blanc, le blanc encore, et ce que l\'on pêche.'],
  'rue-des-metiers': ['Rue des métiers', '+15 % d\'or des marchés.', 'Quatre artisans : l\'un tisse, l\'un tanne, l\'un forge, l\'autre régale.'],
  'foire-aux-vins': ['Foire aux vins', '+15 % aux bienfaits du luxe.', 'Une nappe propre et un bon millésime.'],
  'frappe-royale': ['Frappe royale', '+5 % de tout l\'or.', 'Le métal pâle fond sur la braise.'],
  'trempe': ['Trempe secrète', '+1 d\'armure pour tous.', 'Le métal affiné retourne au feu une dernière fois.'],
  'socs-acier': ['Socs d\'acier', '+35 % aux champs proches.', 'Un soc sans pareil et une force pour le tirer.'],
  'cellier': ['Cellier garni', '+25 % d\'or des villages proches.', 'Deux tonneaux différents et des salaisons.'],
  'vitraux': ['Vitraux', 'Autorité 15 % plus forte.', 'La lumière traverse des couleurs serties dans un mur rouge.'],
  'feux-miroirs': ['Feux à miroirs', 'Vue +1 case, Autorité +2 cases.', 'Polis le métal pâle avec un chiffon doux.'],
  'sceaux-de-cire': ['Sceaux de cire', 'Soumettre un lieu par l\'or coûte 10 % de moins.', 'La ruche donne la cire, le métal pâle donne le cachet.'],
  'tailleurs-de-pierres': ['Tailleurs de gemmes', '+30 % aux métiers du luxe proches.', 'Une couleur brute et une main bien équipée.'],
  'parade': ['Grande parade', '+15 % d\'impôts.', 'Des montures aux mors brillants.'],
  'jour-de-liesse': ['Jour de liesse', 'Tous les villages grandissent 50 % plus vite.', 'Un repas complet : deux boissons, une miche, une douceur.'],
  'langues-deliees': ['Langues déliées', 'Éclaireurs 40 % plus habiles.', 'Une outre bien pleine fait parler les gardes.'],
  'dot-royale': ['Dot royale', 'Autorité 15 % plus forte, +10 % d\'or des villages.', 'Une parure et une cave font un beau mariage.'],
  'loupes': ['Loupes de maître', 'Bonus de voisinage 25 % plus forts.', 'La pierre la plus claire, montée par un artisan.'],
  'pointes-de-diamant': ['Pointes de diamant', '+20 % à toutes les mines.', 'Le plus dur des cailloux au bout du plus dur des métaux.'],
  'ambassade': ['Ambassade', 'Soumettre un lieu par l\'or coûte 10 % de moins.', 'Un cortège paré, bien vêtu et bien monté.'],
  'lames-ondees': ['Lames ondées', 'Épéistes 25 % plus forts.', 'Un métal aux reflets d\'eau, une poignée souple.'],
  'garde-du-roi': ['Garde du roi', 'Camps 15 % plus grands, soldats 10 % plus robustes.', 'Lames moirées, médailles et ration double.'],
  'flotte-royale': ['Flotte royale', 'Bateaux +20 % de capacité, +40 % de soldats à bord.', 'Une coque, une toile et des ferrures dignes d\'un roi.'],
  'aiguille-du-nord': ['Aiguille du nord', 'Bateaux : +50 % de portée, +30 % d\'or.', 'Un éclat tombé du ciel tourne seul dans son boîtier pâle.'],
  'braise-etoilee': ['Braise étoilée', '+25 % à toutes les forges.', 'Trois choses dans le même feu : le ciel, l\'onde et le noir.'],
  'carte-du-ciel': ['Carte du ciel', 'Cases 12 % moins chères.', 'Sur un disque pâle, pique des étoiles vraies et fausses.'],
  'couronne-etoilee': ['Couronne étoilée', '+10 % de tout l\'or, Autorité 20 % plus forte.', 'Le ciel, la parure, les couleurs, et l\'on trinque.'],
};

// ───────────────────────── Recherches ─────────────────────────

const T_RECHERCHES: Paires = {
  'agri.jachere': ['Jachère', '+20 % aux fermes à blé.'],
  'agri.semences': ['Semences triées', '+20 % aux champs.'],
  'agri.charrue': ['Charrue lourde', '+25 % aux champs.'],
  'agri.assolement': ['Assolement', '+30 % aux champs.'],
  'agri.irrigation': ['Irrigation', '+25 % aux cultures et élevages.'],
  'agri.greniers': ['Greniers royaux', '+40 % aux cultures et élevages.'],
  'agri.abondance': ['Siècle d\'abondance', '+60 % aux cultures et élevages.'],
  'agri.meules': ['Meules jumelles', '+25 % aux moulins.'],
  'agri.levain': ['Levain secret', '+25 % aux boulangeries.'],
  'agri.houblon-noble': ['Houblon noble', '+30 % aux brasseries.'],
  'agri.fumage': ['Fumage lent', '+35 % aux saloirs.'],
  'agri.cuisines': ['Cuisines réglées', 'Métiers de bouche 15 % plus sobres.'],
  'agri.grandes-tables': ['Grandes tables', '+35 % aux métiers de bouche, armée 5 % moins gourmande.'],
  'agri.transhumance': ['Transhumance', '+20 % aux élevages.'],
  'agri.tanins': ['Écorces à tan', '+35 % aux tanneries.'],
  'agri.haras': ['Haras royal', '+35 % aux écuries.'],
  'agri.lignees': ['Lignées choisies', '+30 % aux élevages.'],
  'agri.palefreniers': ['Maîtres palefreniers', 'Élevages 30 % plus sobres en blé.'],
  'agri.cognee': ['Bonne cognée', '+20 % aux bûcherons.'],
  'agri.ruches': ['Ruches de paille', '+40 % aux ruchers.'],
  'agri.nasses': ['Nasses d\'osier', '+30 % aux pêcheries.'],
  'agri.futaie': ['Haute futaie', '+30 % aux bûcherons.'],
  'agri.coteaux': ['Coteaux en terrasses', '+35 % aux vignobles.'],
  'agri.chais': ['Chais profonds', '+20 % aux bienfaits du luxe.'],
  'agri.bon-voisinage': ['Bon voisinage', 'Bonus de voisinage 25 % plus forts.'],
  'agri.hospitalite': ['Hospitalité', 'Villages 25 % plus rapides à grandir.'],
  'agri.puits': ['Puits communs', 'Villages 35 % plus rapides à grandir.'],
  'agri.terroirs': ['Terroirs', 'Bonus de voisinage 35 % plus forts.'],
  'agri.vergers': ['Vergers communaux', '+20 % d\'or des villages.'],
  'agri.grandes-cites': ['Plans de cité', 'Villages 50 % plus rapides à grandir.'],

  'ind.scies': ['Scies à cadre', '+25 % aux scieries.'],
  'ind.coins-de-fer': ['Coins et masses', '+25 % aux carrières.'],
  'ind.charbonniere': ['Meule de charbonnier', 'Débloque la charbonnière : du charbon tiré du bois.'],
  'ind.fours': ['Fours à deux chambres', '+30 % aux fours.'],
  'ind.mortier': ['Bon mortier', 'Constructions 8 % moins chères.'],
  'ind.grues': ['Grues à roue', 'Constructions 10 % moins chères.'],
  'ind.maitres-batisseurs': ['Maîtres bâtisseurs', 'Constructions 12 % moins chères.'],
  'ind.boisage': ['Boisage', '+20 % aux mines.'],
  'ind.pompes': ['Pompes à godets', '+25 % aux mines.'],
  'ind.filons': ['Lecture des filons', '+35 % aux mines d\'argent et de gemmes.'],
  'ind.puits-profonds': ['Puits profonds', '+30 % aux mines.'],
  'ind.diamantaires': ['Diamantaires', '+50 % aux mines de diamants.'],
  'ind.pierre-du-ciel': ['Pierre du ciel', '+50 % aux extracteurs de cratère.'],
  'ind.soufflets': ['Grands soufflets', '+20 % aux forges.'],
  'ind.outilleurs': ['Outilleurs', '+30 % aux forges à outils.'],
  'ind.creusets': ['Creusets clos', '+30 % aux aciéries.'],
  'ind.forge-royale': ['Secret des lames moirées', 'Débloque la forge royale et l\'acier de Damas.'],
  'ind.chaleur-perdue': ['Chaleur retrouvée', 'Forges 20 % plus sobres.'],
  'ind.marteaux-a-eau': ['Marteaux à eau', '+50 % aux forges.'],
  'ind.ateliers': ['Ateliers agrandis', '+10 % à tous les ateliers.'],
  'ind.compagnons': ['Compagnons', 'Améliorations 10 % moins chères.'],
  'ind.manufactures': ['Manufactures', 'Bâtiments : niveau 4.'],
  'ind.corporations': ['Corporations', '+15 % à tous les ateliers, 10 % plus sobres.'],
  'ind.chefs-d-oeuvre': ['Chefs-d\'oeuvre', 'Bâtiments : niveau 5, le plus haut.'],
  'ind.perfection': ['Goût du parfait', 'Améliorations 20 % moins chères.'],
  'ind.troisieme-casier': ['Troisième casier', 'Entrepôts : recettes à 3 ressources.'],
  'ind.charrois': ['Charrois', 'Entrepôts : rayon +3 cases.'],
  'ind.inventaires': ['Inventaires', 'Entretien des entrepôts réduit d\'un quart.'],
  'ind.quatrieme-casier': ['Quatrième casier', 'Entrepôts : recettes à 4 ressources.'],
  'ind.grands-quais': ['Grands quais', 'Entrepôts : rayon +5 cases.'],

  'com.poids-justes': ['Poids justes', '+15 % d\'or des marchés.'],
  'com.crieurs': ['Crieurs publics', '+15 % d\'or des marchés.'],
  'com.credit': ['Bâtons de crédit', '+20 % d\'or des marchés.'],
  'com.hotel-monnaie': ['Coins de monnaie', 'Débloque l\'Hôtel de la Monnaie.'],
  'com.lettres-de-change': ['Lettres de change', '+25 % d\'or des marchés.'],
  'com.guilde': ['Charte de guilde', 'Débloque la Guilde marchande.'],
  'com.bourse': ['Place de change', '+20 % de tout l\'or.'],
  'com.chemins': ['Chemins battus', 'Routes 15 % moins chères.'],
  'com.peages': ['Petits péages', '+50 % d\'or des routes, +8 % des villages.'],
  'com.route-pierre': ['Paveurs', 'Routes : niveau 2, la route de pierre.'],
  'com.ponts': ['Bons ponts', 'Routes et ponts 15 % moins chers.'],
  'com.relais': ['Relais de poste', 'Troupes en mission 15 % plus rapides, +8 % d\'or des villages.'],
  'com.messagers': ['Messagers à cheval', 'Troupes en mission 15 % plus rapides, +15 % d\'or des villages.'],
  'com.voies-royales': ['Voies royales', 'Routes : niveau 3, la voie royale ; +10 % d\'or des villages.'],
  'com.port': ['Premier ponton', 'Débloque le port et les routes maritimes.'],
  'com.phare': ['Feu des falaises', 'Débloque le phare.'],
  'com.cartes-marines': ['Cartes marines', '+25 % de portée des bateaux.'],
  'com.fret': ['Contrats de fret', '+35 % d\'or du commerce maritime.'],
  'com.comptoir': ['Comptoirs', 'Débloque le comptoir maritime.'],
  'com.grand-large': ['Grand large', '+40 % de portée des bateaux.'],
  'com.sept-courants': ['Les sept courants', '+80 % d\'or du commerce maritime.'],
  'com.chantier': ['Cale de lancement', 'Débloque le chantier naval.'],
  'com.navire-marchand': ['Navire marchand', 'Débloque un bateau à grande capacité.'],
  'com.cales': ['Cales profondes', '+30 % de capacité des bateaux.'],
  'com.coques-doublees': ['Coques doublées', 'Bateaux : niveau 2.'],
  'com.hauts-mats': ['Hauts mâts', 'Bateaux : niveau 3.'],
  'com.armada': ['Grande flotte', '+60 % de capacité des bateaux.'],
  'com.colporteurs': ['Colporteurs', '+15 % d\'or des villages.'],
  'com.jours-de-marche': ['Jours de marché', '+15 % d\'or des villages.'],
  'com.rentes': ['Rentes', '+400 or par minute.'],
  'com.gout-du-luxe': ['Goût du luxe', '+25 % aux bienfaits du luxe.'],
  'com.joailliers': ['École des joailliers', '+35 % aux joailliers.'],
  'com.mecenes': ['Mécènes', '+50 % aux bienfaits du luxe.'],

  'aut.bannieres': ['Bannières', 'L\'Autorité porte 1 case plus loin.'],
  'aut.herauts': ['Hérauts', 'Autorité 15 % plus forte.'],
  'aut.sceau-royal': ['Sceau royal', 'Autorité 20 % plus forte.'],
  'aut.cour-itinerante': ['Cour itinérante', 'L\'Autorité porte 2 cases plus loin.'],
  'aut.chartes': ['Chartes', 'Autorité 30 % plus forte.'],
  'aut.cathedrale': ['Voûtes hautes', 'Débloque la cathédrale.'],
  'aut.sacre': ['Sacre', 'Autorité 50 % plus forte.'],
  'aut.bornes': ['Bornes royales', 'Cases 5 % moins chères.'],
  'aut.cadastre': ['Cadastre', '+25 % d\'impôts.'],
  'aut.dimes': ['Dîmes réglées', '+25 % d\'impôts.'],
  'aut.intendants': ['Intendants', 'Cases 8 % moins chères.'],
  'aut.prevots': ['Prévôts', '+40 % d\'impôts.'],
  'aut.baillis': ['Baillis', 'Cases 10 % moins chères.'],
  'aut.tresor-royal': ['Trésor royal', '+80 % d\'impôts.'],
  'aut.arpenteurs': ['Arpenteurs', 'Pinceau d\'achat plus grand : +1.'],
  'aut.achat-auto': ['Régisseur', 'Nouveau bouton : acheter tout ce que je peux ici.'],
  'aut.cordeaux': ['Cordeaux', 'Pinceau d\'achat : +2.'],
  'aut.geometres': ['Géomètres', 'Pinceau d\'achat : +3.'],
  'aut.colons': ['Convois de colons', 'Pinceau d\'achat : +5.'],
  'aut.grande-marche': ['Grande marche', 'Pinceau d\'achat : +8.'],
  'aut.horizon': ['Jusqu\'à l\'horizon', 'Pinceau d\'achat : +12.'],
  'aut.vigies': ['Vigies', 'Le brouillard recule de 1 case.'],
  'aut.pisteurs': ['Pisteurs', 'Le brouillard recule de 2 cases.'],
  'aut.cartographes': ['Cartographes', 'Le brouillard recule de 2 cases.'],
  'aut.hautes-tours': ['Hautes tours', 'Le brouillard recule de 3 cases.'],
  'aut.astronomes': ['Astronomes', 'Le brouillard recule de 4 cases.'],
  'aut.scribes': ['Scribes', 'Recherches 8 % moins chères.'],
  'aut.ecoles': ['Écoles', 'Recherches 8 % moins chères.'],
  'aut.ambassadeurs': ['Ambassadeurs', 'Soumission par l\'or 10 % moins chère.'],
  'aut.universite': ['Université', 'Recherches 12 % moins chères.'],
  'aut.traites': ['Traités', 'Soumission par l\'or 10 % moins chère.'],

  'arm.exercices': ['Exercices du matin', 'Lanciers et archers 10 % plus robustes.'],
  'arm.cordes-de-chanvre': ['Cordes de chanvre', 'Archers 15 % plus forts.'],
  'arm.epeiste': ['Salle d\'armes', 'Débloque les épéistes, formés à la caserne.'],
  'arm.cavalier': ['Dressage de guerre', 'Débloque les cavaliers, formés à l\'écurie de guerre.'],
  'arm.siege': ['Ingénieurs', 'Débloque les engins, assemblés à l\'atelier de siège.'],
  'arm.longues-piques': ['Longues piques', 'Lanciers 25 % plus forts.'],
  'arm.trebuchets': ['Contrepoids', 'Engins de siège 35 % plus forts.'],
  'arm.armes-fer': ['Armes de fer', 'Niveau d\'armes 2 : le fer, pour toutes les unités.'],
  'arm.armes-cuir': ['Armures de cuir', 'Niveau d\'armes 3 : armures et poignées de cuir.'],
  'arm.armes-acier': ['Armes d\'acier', 'Niveau d\'armes 4 : l\'acier.'],
  'arm.armes-argent': ['Équipement royal', 'Niveau d\'armes 5 : l\'argent.'],
  'arm.armes-damas': ['Lames de Damas', 'Niveau d\'armes 6 : l\'acier de Damas.'],
  'arm.forge-celeste': ['Le feu du ciel', 'Débloque la Forge céleste, unique au monde.'],
  'arm.armes-celestes': ['Armes célestes', 'Niveau d\'armes 7 : le fer céleste et son éclat.'],
  'arm.volee': ['Volée de flèches', 'Nouvel ordre : la volée.'],
  'arm.repli': ['Repli en bon ordre', 'Nouvel ordre : le repli.'],
  'arm.sergents': ['Sergents', 'Formation 30 % plus rapide.'],
  'arm.intendance': ['Intendance', 'Entretien de l\'armée réduit de 10 %.'],
  'arm.casernements': ['Casernements', 'Camps 25 % plus grands.'],
  'arm.solde-reglee': ['Solde réglée', 'Formation 20 % moins chère et 30 % plus rapide.'],
  'arm.ost-royal': ['Ost royal', '+5 camps permis, entretien réduit de 10 %.'],
  'arm.oreilles-fines': ['Oreilles fines', 'Éclaireurs 30 % plus habiles.'],
  'arm.rebouteux': ['Rebouteux', 'Guérison 30 % plus rapide, moins de morts.'],
  'arm.fourriers': ['Fourriers', '+25 % de butin.'],
  'arm.marches-forcees': ['Marches forcées', 'Troupes en mission 20 % plus rapides.'],
  'arm.chirurgiens': ['Chirurgiens', 'Guérison 50 % plus rapide, bien moins de morts.'],
  'arm.epopee': ['Épopée', '+50 % d\'expérience pour le héros.'],
  'arm.guetteurs': ['Guetteurs', 'Raids 15 % plus rares.'],
  'arm.fosses': ['Fossés', 'Raids 20 % moins dommageables.'],
  'arm.patrouilles': ['Patrouilles', 'Raids 20 % plus rares.'],
  'arm.feux-d-alarme': ['Feux d\'alarme', 'Raids 30 % moins dommageables.'],
  'arm.paix-du-roi': ['Paix du roi', 'Raids 30 % plus rares.'],
  'arm.pas-cadence': ['Pas cadencé', 'Toutes les unités 15 % plus rapides au combat.'],
  'arm.navire-de-guerre': ['Navire de guerre', 'Débloque le bateau qui débarque l\'armée.'],
  'arm.ponts-de-debarquement': ['Ponts de débarquement', '+40 % de soldats par navire.'],
  'arm.cottes': ['Cottes de mailles', '+1 d\'armure pour tous.'],
  'arm.grande-traversee': ['Grande traversée', '+60 % de soldats par navire.'],
  'arm.veterans': ['Vétérans', 'Tous les soldats plus robustes et plus forts.'],
  'arm.mur-pierre': ['Maçons du rempart', 'Remparts : niveau 2, le mur de pierre.'],
  'arm.corvees': ['Corvées de mur', 'Remparts : entretien −30 %, places +25 %.'],
  'arm.muraille': ['Architectes militaires', 'Remparts : niveau 3, la muraille fortifiée.'],
  'arm.machicoulis': ['Mâchicoulis', 'Remparts 40 % plus solides, places +25 %.'],
};

// ───────────────────── Rangs, armée, bateaux ─────────────────────

const T_RANGS: readonly Paire[] = [
  ['Hameau', 'Un château, trois champs et beaucoup d\'espoir.'],
  ['Village', 'On te salue par ton nom. Le pain cuit, la milice s\'exerce.'],
  ['Bourg', 'Les fours fument et les tavernes ne désemplissent plus.'],
  ['Comté', 'Le fer sonne, les forts voisins s\'inquiètent.'],
  ['Duché', 'Acier, argent et vin : on parle de toi au loin.'],
  ['Royaume', 'Des souverains t\'écrivent, certains poliment.'],
  ['Couronne', 'Ton nom vaut une couronne ; il reste à soumettre leurs capitales.'],
];

const T_UNITES: Record<UnitId, Paire> = {
  lancier: ['Lanciers', 'Arrêtent la cavalerie ; craignent les épéistes.'],
  epeiste: ['Épéistes', 'Lourds et sûrs, ils percent les lanciers.'],
  archer: ['Archers', 'Frappent de loin ; fragiles face aux cavaliers.'],
  eclaireur: ['Éclaireurs', 'Rapides et discrets, ils dévoilent la défense ennemie.'],
  cavalier: ['Cavaliers', 'Renversent archers et engins ; évitent les lances.'],
  siege: ['Engins de siège', 'Ouvrent les murs ; lents et sans défense de près.'],
};

const T_BATEAUX: Record<ShipId, Paire> = {
  barque: ['Barque', 'Petite et bon marché, pour les îles proches.'],
  marchand: ['Navire marchand', 'Grande cale et bel or, sur de longues routes.'],
  guerre: ['Navire de guerre', 'Débarque l\'armée sur les côtes ennemies.'],
};

/** Index = niveau − 1. */
const T_NIVEAUX_ARMES: readonly Paire[] = [
  ['Armes en bois', 'La milice : lanciers, archers et éclaireurs seulement.'],
  ['Armes de fer', 'De vraies lames pour toutes les unités.'],
  ['Armures de cuir', 'Des coups mieux encaissés, des poignées plus sûres.'],
  ['Armes d\'acier', 'Plus dures et plus vives.'],
  ['Équipement royal', 'Des armes ornées d\'argent, portées avec fierté.'],
  ['Acier de Damas', 'Des lames légendaires aux reflets d\'eau.'],
  ['Armes célestes', 'Elles luisent dans la nuit et frappent d\'un éclat venu du ciel.'],
];

const T_EFFETS_SPECIAUX: Paires = {
  'eclat-celeste': ['Éclat céleste', 'Un halo bleu-violet éclate et ébranle les ennemis proches.'],
};

const T_HEROS: Texte = { nom: 'Le jeune roi', desc: 'Il mène une garnison, apprend à chaque combat et guérit toujours de ses blessures.' };
const T_EMPLACEMENTS: Record<HeroSlot, string> = { arme: 'Arme', armure: 'Armure', monture: 'Monture', talisman: 'Talisman' };
/** Index = rareté − 1. */
const T_RARETES: readonly string[] = ['Commun', 'Rare', 'Épique', 'Légendaire'];

/** Descriptions d'ambiance : les effets chiffrés se lisent dans HeroItemDef.effects. */
const T_OBJETS: Paires = {
  'epee-de-famille': ['Épée de famille', 'Ébréchée par trois grands-pères, aiguisée par toi.'],
  'pique-du-berger': ['Pique du berger', 'Elle a surtout connu des loups.'],
  'arc-de-l-if-noir': ['Arc de l\'if noir', 'Sa corde ne chante pas, elle murmure.'],
  'masse-du-geolier': ['Masse du geôlier', 'Elle ouvre aussi les portes, à sa façon.'],
  'lame-aux-trois-serments': ['Lame aux trois serments', 'Deux ont été tenus. Le troisième t\'attend.'],
  'tranche-aurore': ['Tranche-Aurore', 'Tirée avant l\'aube, elle fait lever le jour plus vite.'],
  'gambison-rapiece': ['Gambison rapiécé', 'Plus de pièces que de gambison.'],
  'casque-cabosse': ['Casque cabossé', 'Chaque bosse est une bonne nouvelle.'],
  'broigne-du-passeur': ['Broigne du passeur', 'Elle a traversé la rivière plus souvent que toi.'],
  'bouclier-au-herisson': ['Bouclier au hérisson', 'Qui s\'y frotte recule.'],
  'plastron-des-orages': ['Plastron des orages', 'La foudre l\'a frappé et s\'est excusée.'],
  'manteau-du-premier-roi': ['Manteau du premier roi', 'De la laine toute simple, et personne ne tombe à ses côtés.'],
  'mule-obstinee': ['Mule obstinée', 'Porte tout, sauf la contradiction.'],
  'jument-grise': ['Jument grise', 'Elle connaît tous les raccourcis et quelques auberges.'],
  'cheval-de-poste': ['Cheval de poste', 'N\'a jamais compris le mot « pause ».'],
  'poney-des-cols': ['Poney des cols', 'Petit, poilu, et plus sûr qu\'un pont.'],
  'destrier-de-braise': ['Destrier de braise', 'L\'herbe fume là où il galope.'],
  'coureur-de-brume': ['Coureur de brume', 'On l\'entend passer quand il est déjà loin.'],
  'sifflet-d-os': ['Sifflet d\'os', 'Seuls les hiboux et les espions l\'entendent.'],
  'trefle-seche': ['Trèfle séché', 'Quatre feuilles, dont une recollée.'],
  'fiole-de-la-rebouteuse': ['Fiole de la rebouteuse', 'Le goût est affreux, l\'effet aussi rapide que l\'envie de guérir.'],
  'bourse-sans-fond': ['Bourse sans fond', 'Un trou, certes, mais du bon côté.'],
  'cle-des-sept-portes': ['Clé des sept portes', 'La septième s\'ouvre toute seule en la voyant.'],
  'larme-du-ciel': ['Larme du ciel', 'Un éclat bleu qui se réchauffe quand on dit vrai.'],
};

// ───────────────────────── Objectifs ─────────────────────────

const T_OBJECTIFS: Paires = {
  'premiere-case': ['Un pas de plus', 'Achète une case voisine de ton domaine.'],
  'premiere-ferme': ['Premier sillon', 'Bâtis une ferme à blé sur une plaine.'],
  'premier-etal': ['À vendre !', 'Bâtis un étal pour changer le blé en or.'],
  'seize-cases': ['On s\'étale', 'Possède 16 cases.'],
  'premier-bucheron': ['Gare à l\'arbre', 'Bâtis un bûcheron en forêt.'],
  'premiere-recherche': ['Une bonne idée', 'Achète une amélioration dans l\'arbre du savoir.'],
  'trois-fermes': ['La plaine dorée', 'Possède 3 fermes à blé.'],
  'premiere-carriere': ['Pierre après pierre', 'Bâtis une carrière sur une colline.'],
  'premiere-scierie': ['Planche de salut', 'Bâtis une scierie, si possible près des bûcherons.'],
  'premiere-tour': ['Vu de haut', 'Bâtis une tour royale : les cases proches coûteront moins.'],
  'quarante-cases': ['Un vrai domaine', 'Possède 40 cases.'],
  'rang-village': ['Un nom sur la carte', 'Atteins le rang de Village.'],
  'premiere-amelioration': ['Un étage de plus', 'Améliore un bâtiment.'],
  'premiere-route': ['La route commence', 'Trace 5 cases de route depuis le château.'],
  'premier-marche': ['Jour de marché', 'Bâtis un marché.'],
  'pain-chaud': ['Du pain chaud', 'Produis 12 pains par minute.'],
  'cinq-batiments-relies': ['Tout le monde au bout du chemin', 'Relie 5 bâtiments au château : ils produiront plus.'],
  'premier-village': ['Les premiers fidèles', 'Relie un village à ton château par une route.'],
  'armes-en-bois': ['Des lances et des arcs', 'Produis 8 armes en bois par minute à l\'atelier de la milice.'],
  'premiere-caserne': ['Au pas !', 'Bâtis une caserne.'],
  'lever-une-milice': ['Lever une milice', 'Forme tes 30 premiers miliciens.'],
  'premier-entrepot': ['Le grand mélange', 'Bâtis un entrepôt.'],
  'premiere-recette': ['Première recette', 'Assemble une recette dans un entrepôt.'],
  'premier-rucher': ['Bourdonnement', 'Bâtis un rucher près de tes champs.'],
  'premiere-eglise': ['Sonnez, cloches', 'Bâtis une église.'],
  'cent-vingt-cases': ['À perte de vue', 'Possède 120 cases.'],
  'tracer-une-palissade': ['Tracer une palissade', 'Pose 10 segments de rempart en glissant le doigt.'],
  'premiers-eclaireurs': ['Des yeux dans les bois', 'Forme des éclaireurs au camp de tir, puis espionne un camp de bandits.'],
  'premier-camp': ['Fini de rire, bandits', 'Soumets un camp de bandits, par la milice ou par l\'or.'],
  'six-recherches': ['Des gens instruits', 'Achète 6 améliorations de l\'arbre du savoir.'],
  'premier-port': ['Le goût du sel', 'Bâtis un port au bord d\'une eau navigable.'],
  'premiere-route-maritime': ['Larguez les amarres', 'Ouvre une route maritime.'],
  'population-deux-cents': ['Du monde aux fenêtres', 'Atteins 200 de Population en bâtissant et en améliorant.'],
  'deux-cent-cinquante-cases': ['Petit pays', 'Possède 250 cases.'],
  'rang-bourg': ['Bourg florissant', 'Atteins le rang de Bourg.'],
  'briques': ['Terre cuite', 'Produis 10 briques par minute.'],
  'premiere-taverne': ['Tournée générale', 'Bâtis une taverne.'],
  'cuir': ['Bien chaussés', 'Produis 16 cuirs par minute.'],
  'premier-camp-militaire': ['Planter les tentes', 'Installe un camp militaire près de tes frontières.'],
  'fermer-une-enceinte': ['Fermer la boucle', 'Ferme une enceinte de remparts, autour du château par exemple.'],
  'planches-libres': ['Des planches à foison', 'Produis 60 planches par minute.'],
  'trois-villages': ['Trois clochers', 'Relie 3 villages.'],
  'premiere-legende': ['Vieilles pierres', 'Découvre un lieu légendaire.'],
  'cinq-recettes': ['Le coup de main', 'Découvre 5 recettes.'],
  'premier-chantier-naval': ['Odeur de goudron', 'Bâtis un chantier naval.'],
  'premier-pillage': ['Prendre et partir', 'Mène un pillage à son terme.'],
  'mille-deux-cents-cases': ['Une contrée', 'Possède 1 200 cases.'],
  'rang-comte': ['Monsieur le comte', 'Atteins le rang de Comté.'],
  'premier-fer': ['Le fer chaud', 'Produis 20 fers par minute.'],
  'outils': ['Bien outillés', 'Produis 16 outils par minute.'],
  'premier-manoir': ['Un vassal', 'Bâtis un manoir.'],
  'armes-de-fer': ['Du bois au fer', 'Équipe ton armée d\'armes de fer (niveau 2).'],
  'premiere-ile': ['Terre !', 'Possède une case sur une île.'],
  'premier-tresor': ['Sous le sable', 'Trouve un trésor.'],
  'armes-de-cuir': ['Peau dure', 'Équipe ton armée d\'armures de cuir (niveau 3).'],
  'trois-cents-soldats': ['Une vraie armée', 'Aie 300 soldats.'],
  'heros-aguerri': ['Le roi apprend', 'Mène le héros au niveau 3.'],
  'trois-halles': ['Sous les halles', 'Possède 3 halles aux métiers.'],
  'quatre-camps': ['Des chemins sûrs', 'Soumets 4 camps de bandits.'],
  'premier-fort': ['Le premier donjon', 'Soumets un fort.'],
  'cinq-mille-cases': ['Une province', 'Possède 5 000 cases.'],
  'rang-duche': ['Votre Grâce', 'Atteins le rang de Duché.'],
  'premier-acier': ['Trempé', 'Produis 24 aciers par minute.'],
  'premier-vin': ['Les vendanges', 'Produis 30 vins par minute.'],
  'armes-acier': ['Tranchant', 'Équipe ton armée d\'acier (niveau 4).'],
  'quatre-camps-militaires': ['Aux quatre coins', 'Possède 4 camps militaires.'],
  'dix-villages': ['Dix clochers', 'Relie 10 villages.'],
  'quatre-routes-maritimes': ['Un ballet de voiles', 'Ouvre 4 routes maritimes.'],
  'argent-frappe': ['Pièces neuves', 'Bâtis un Hôtel de la Monnaie.'],
  'dix-huit-recettes': ['Maître mélangeur', 'Découvre 18 recettes.'],
  'quatre-forts': ['Clés en main', 'Soumets 4 forts.'],
  'premiere-capitale': ['Une couronne à genoux', 'Soumets une capitale rivale.'],
  'reseau-royal': ['Le réseau royal', 'Relie 200 bâtiments au château.'],
  'dix-huit-mille-cases': ['Un pays entier', 'Possède 18 000 cases.'],
  'rang-royaume': ['Vive le roi', 'Atteins le rang de Royaume.'],
  'bijoux': ['Ça brille', 'Produis 12 bijoux par minute.'],
  'trois-iles': ['D\'île en île', 'Possède des cases sur 3 îles.'],
  'damas': ['Reflets d\'eau', 'Produis 20 aciers de Damas par minute.'],
  'cathedrale': ['Jusqu\'aux nuages', 'Bâtis une cathédrale.'],
  'deux-mille-soldats': ['La terre tremble', 'Aie 2 000 soldats.'],
  'armes-damas': ['Lames de légende', 'Équipe ton armée d\'acier de Damas (niveau 6).'],
  'vingt-cinq-villages': ['Un peuple', 'Relie 25 villages.'],
  'trente-cinq-recettes': ['Le grand livre', 'Découvre 35 recettes.'],
  'huit-legendes': ['Mémoire du pays', 'Découvre 8 lieux légendaires.'],
  'rang-couronne': ['La dernière marche', 'Atteins le rang de Couronne.'],
  'premier-cratere': ['Ce qui est tombé', 'Prends possession d\'un cratère de météorite.'],
  'cent-mille-cases': ['D\'une mer à l\'autre', 'Possède 100 000 cases.'],
  'armes-celestes': ['Le métal des étoiles', 'Équipe ton armée d\'armes célestes (niveau 7, facultatif).'],
  'toutes-les-capitales': ['Une seule couronne', 'Soumets toutes les capitales rivales.'],
};

// ───────────────────── Lieux légendaires ─────────────────────

/** Index = legendId, même ordre que legendes.ts. */
const T_LEGENDES: readonly Recit[] = [
  { titre: 'La cloche engloutie', texte: 'Au fond de l\'étang dort la cloche d\'un village que nul n\'a jamais retrouvé. On dit que les habitants la jetèrent à l\'eau pour qu\'un seigneur avide ne la fonde pas. Les soirs sans vent, elle sonne encore l\'heure du souper. Tes gens l\'ont tirée de la vase : pas une fêlure. Depuis, les familles reviennent bâtir là où on l\'entend.' },
  { titre: 'Le dernier sillon', texte: 'Un laboureur, chassé de sa terre, promit de tracer un sillon si long qu\'on ne pourrait plus la lui prendre. Il marcha trois saisons derrière sa charrue. On trouve ici le bout du sillon, une paire de sabots, et un champ qui lève sans qu\'on le sème. Tes fermiers ont emporté une poignée de cette terre.' },
  { titre: 'La bibliothèque murée', texte: 'Les moines de ce lieu savaient que la guerre venait. Ils murèrent leurs livres, puis plantèrent du lierre et s\'en allèrent sans rien dire. Le lierre a tenu deux siècles, le mur aussi. Derrière, l\'encre est encore noire, et dans la marge d\'un traité une main a noté : « À qui saura lire, bon courage. »' },
  { titre: 'Le trône sous les ronces', texte: 'Un siège de pierre attend au milieu des épines, tourné vers le levant. Il n\'appartient à aucune lignée connue. Les anciens racontent qu\'on y jugeait les rois, et non l\'inverse. Tu t\'y es assis un instant, et le silence a paru satisfait. Tes sujets l\'ont su avant ton retour.' },
  { titre: 'L\'enclume qui chante', texte: 'Frappée d\'un doigt, l\'enclume rend une note claire que l\'on entend jusqu\'au vallon. La forgeronne qui la possédait accordait ses outils comme d\'autres une vielle. Elle disait qu\'un fer bien battu chante juste, et qu\'un fer mal battu ment. Tes forgerons sont venus l\'écouter en silence. Aucun n\'a repris le marteau de la même façon.' },
  { titre: 'Le navire dans la colline', texte: 'À trois jours de toute mer, une proue sort de l\'herbe. La coque est entière sous la terre, chargée de sable fin et de coquillages. Un vieux berger jure que c\'est la mer qui est partie, et non le bateau qui est venu. Dans la cabine, une carte montre des courants que nul marin ne connaît. Ils sont pourtant exacts.' },
  { titre: 'La tour sans porte', texte: 'On a cherché la porte tout un été sans la trouver. Un enfant a fini par grimper au lierre : la tour est pleine de miroirs, tous tournés vers un point différent du pays. Celui qui l\'habitait voyait tout et n\'ouvrait à personne. Son dernier journal ne compte qu\'une ligne : « Je crois qu\'ils étaient gentils. »' },
  { titre: 'Le pacte des sept bergers', texte: 'Sept pierres debout forment un cercle dans l\'alpage. Sept bergers rivaux s\'y jurèrent de garder ensemble leurs troupeaux, et tinrent parole jusqu\'au dernier. Les brigands apprirent à faire le détour. Quand tu poses la main sur la plus haute pierre, elle est tiède, même en hiver.' },
  { titre: 'Le pont du passeur', texte: 'Le passeur gagnait sa vie à faire traverser la rivière. Vieillissant, il bâtit de ses mains le pont qui allait le ruiner. « Je n\'ai jamais aimé que l\'autre rive », disait-il aux curieux. Le pont tient toujours, et sa barque est amarrée dessous. Les marchands y laissent une pièce, par usage plus que par peur.' },
  { titre: 'L\'abbaye aux abeilles', texte: 'Le toit de l\'abbaye est tombé, les prières se sont tues, mais les ruches du cloître n\'ont jamais été abandonnées. Les essaims ont pris les stalles, une abeille par moine, plaisantent les gens du coin. Le miel y a goût d\'encens. Tes apiculteurs ont emporté trois reines, avec beaucoup de politesse.' },
  { titre: 'La fontaine des blessés', texte: 'Deux armées se disputèrent cette source un jour entier. Le soir, trop las pour se haïr, les survivants burent côte à côte et se pansèrent les uns les autres. Ils gravèrent leurs noms mêlés sur la margelle, sans dire qui était de quel camp. L\'eau est froide et ferme les plaies plus vite qu\'elle ne devrait.' },
  { titre: 'Le traité de pierre', texte: 'Sur une dalle haute comme deux hommes, deux peuples ont gravé leur paix dans deux langues. La troisième colonne est restée vide, « pour ceux qui viendront ». Tes scribes ont mis une semaine à lire l\'ensemble. Il y est surtout question de vaches, de puits et de patience. Tes ambassadeurs en ont fait leur livre de chevet.' },
  { titre: 'La lanterne du mineur', texte: 'Au fond d\'une galerie oubliée brûle une petite lanterne que personne n\'a allumée. Un mineur l\'avait laissée pour son frère, resté derrière l\'éboulement. Le frère est sorti par un autre puits, vieux et riche, et n\'a jamais su. La flamme se penche toujours vers le bon filon.' },
  { titre: 'La balance des deux soeurs', texte: 'Deux soeurs tenaient boutique ici et ne s\'accordaient sur rien, sauf sur leur balance. Elles y pesèrent un jour leur querelle : les plateaux restèrent égaux. On venait de loin acheter chez elles, sûr de ne pas être volé. La balance est là, sous la poussière, et penche encore pour la vérité.' },
  { titre: 'Le verger des archers', texte: 'Chaque arbre de ce verger porte une flèche plantée dans le tronc à hauteur d\'épaule. C\'était l\'épreuve : toucher le même noeud, les yeux bandés, au seul bruit des feuilles. Les pommiers ont grandi autour des pointes sans jamais mourir. Tes archers y passent maintenant leurs jours de congé, et reviennent en se vantant.' },
  { titre: 'Le chantier éternel', texte: 'Un prince avait promis de pardonner ses maçons quand l\'ouvrage serait fini. Les maçons, prudents, ne finirent jamais : chaque nuit ils défaisaient un mur de la veille. Le prince est mort, et l\'ouvrage n\'a toujours pas de toit. Leurs carnets sont un trésor : personne n\'a mieux su bâtir deux fois avec les mêmes pierres.' },
  { titre: 'Le coffre honnête', texte: 'Ce coffre public n\'a pas de serrure. Chacun y mettait ce qu\'il devait, y prenait ce qu\'il lui fallait, et l\'écrivait sur une ardoise. Les comptes tombent juste sur quarante ans, à une pièce près. La pièce manquante est posée à côté, avec un mot d\'excuse. Tes percepteurs sont repartis pensifs.' },
  { titre: 'La vigne du moine', texte: 'Un moine muet planta un seul cep et le soigna soixante ans. Il en fit chaque automne une unique coupe, qu\'il offrait au premier passant. Des seigneurs se déguisèrent en mendiants pour y goûter. Le cep couvre aujourd\'hui tout un coteau, et l\'on y baisse encore la voix sans savoir pourquoi.' },
  { titre: 'Le serment des boucliers', texte: 'Cent boucliers sont accrochés aux branches d\'un chêne immense. Une compagnie les y laissa en jurant de revenir les prendre si le pays appelait. Personne n\'a jamais appelé. Le jour où ta bannière a passé la colline, des hommes et des femmes sont venus de partout, un vieux nom à la bouche, et ont décroché chacun le leur.' },
  { titre: 'La première couronne', texte: 'Dans une salle ronde, sur un simple tabouret, repose une couronne de bois. Elle fut taillée pour le premier roi du pays, un charpentier que ses voisins avaient choisi parce qu\'il écoutait. Il la portait au travail. À l\'intérieur, usée par le front, une phrase : « Elle ne pèse que si tu l\'oublies. »' },
];

/** Index = legendId des cratères. */
const T_CRATERES: readonly Recit[] = [
  { titre: 'La nuit des deux lunes', texte: 'Les bergers jurent qu\'il y eut une nuit deux lunes, et que l\'une tomba. Au fond du creux, l\'herbe pousse en spirale. Le métal est froid, mais la neige n\'y tient pas.' },
  { titre: 'Le silence du creux', texte: 'Aucun oiseau ne chante au-dessus de ce trou. En approchant l\'oreille de la pierre, on entend quelque chose, très loin, comme une ville le matin.' },
  { titre: 'L\'aiguille affolée', texte: 'Ici les boussoles tournent sans fin, puis s\'arrêtent toutes ensemble, pointées vers le haut. Ton cartographe a dessiné la carte trois fois. Les trois diffèrent.' },
  { titre: 'Ce que vit le veilleur', texte: 'Le veilleur parle d\'une lueur violette qui descendait lentement, comme si elle choisissait. Elle hésita au-dessus du bourg, puis s\'écarta. Depuis, il laisse chaque soir un bol de lait au bord du trou.' },
  { titre: 'Les empreintes', texte: 'Autour du cratère, des traces s\'éloignent dans la terre vitrifiée. Elles ne sont ni d\'homme ni de bête. Elles ne reviennent pas.' },
  { titre: 'La forge renversée', texte: 'Le métal est déjà battu par endroits, à petits coups réguliers. Quelqu\'un l\'a travaillé avant sa chute. Tes forgerons ont ôté leur bonnet.' },
  { titre: 'Le chien qui attend', texte: 'Un chien au poil bleuté garde le bord du trou. Selon les gens du lieu, il ne mange pas et ne vieillit pas. Quand tes hommes ont touché la pierre, il a paru soulagé et il est parti.' },
  { titre: 'Le compte des étoiles', texte: 'Un vieil almanach recense ici une étoile de plus qu\'au ciel. La date où elle manque est celle de la chute. En marge, une main a noté que d\'autres suivront.' },
];

// ───────────────────── Royaumes rivaux ─────────────────────

const T_ROYAUMES: readonly Royaume[] = [
  { nom: 'Varnoise', souverain: 'le roi Odéric le Bref', capitale: 'Hautevarne' },
  { nom: 'Sombreval', souverain: 'la reine Ysmélie', capitale: 'Fort-Sombre' },
  { nom: 'Corbelande', souverain: 'le duc Thibert Trois-Plumes', capitale: 'Corbeclair' },
  { nom: 'Aubemarche', souverain: 'la dame Hersende', capitale: 'Aubeline' },
  { nom: 'Grésilière', souverain: 'le roi Fulbert le Transi', capitale: 'Grésil' },
  { nom: 'Montescarre', souverain: 'le margrave Anselin', capitale: 'Escarrole' },
  { nom: 'Rouvrelac', souverain: 'la reine Mahaut l\'Ancienne', capitale: 'Rouvre-les-Eaux' },
  { nom: 'Pierrelongue', souverain: 'le comte Garnuche', capitale: 'Longuepierre' },
  { nom: 'Tournebise', souverain: 'le prince Eudelin Sans-Hâte', capitale: 'Biseval' },
  { nom: 'Ferlouve', souverain: 'la louve Aldegarde', capitale: 'Louvemont' },
  { nom: 'Marsaule', souverain: 'le roi Pépinot II', capitale: 'Saulecourt' },
  { nom: 'Cendrillac', souverain: 'la baronne Isoline la Grise', capitale: 'Cendrac' },
  { nom: 'Orgevaux', souverain: 'le gras roi Baudry', capitale: 'Orgemont' },
  { nom: 'Brumecôte', souverain: 'l\'amirale Gersinde', capitale: 'Port-Brume' },
  { nom: 'Valdépine', souverain: 'le roi Renaudin l\'Aigu', capitale: 'Épinoy' },
  { nom: 'Chantemerle', souverain: 'la reine Oriande', capitale: 'Merlevent' },
  { nom: 'Roquenoire', souverain: 'le sire Gontard le Muet', capitale: 'Noireroque' },
  { nom: 'Lysmarais', souverain: 'la régente Philippine', capitale: 'Lys-sur-Marais' },
  { nom: 'Quatrevents', souverain: 'les frères Amaury et Aymar', capitale: 'Hautevigie' },
  { nom: 'Solgarde', souverain: 'le vieux roi Hildevert', capitale: 'Solenne' },
];

// ───────────────────────── Noms de lieux ─────────────────────────

const VILLAGE_DEBUTS: readonly string[] = [
  'Aigue', 'Aulne', 'Belle', 'Blanche', 'Bois', 'Bourde', 'Brande', 'Breuil', 'Chante', 'Chaume', 'Claire', 'Combe', 'Courte', 'Crève',
  'Dormeuse', 'Écluse', 'Fleur', 'Fontaine', 'Fougère', 'Frêne', 'Genêt', 'Grande', 'Gué', 'Haute', 'Herbe', 'Lande', 'Longue', 'Male',
  'Mare', 'Mousse', 'Noise', 'Orme', 'Perche', 'Pomme', 'Prune', 'Ronce', 'Roche', 'Sable', 'Source', 'Tremble', 'Vieille', 'Verne',
];
const VILLAGE_FINS: readonly string[] = [
  'bec', 'bosc', 'bourg', 'champ', 'clos', 'combe', 'court', 'croix', 'font', 'fosse', 'garde', 'grange', 'lieu', 'loup', 'mare', 'mont',
  'moulin', 'nid', 'pont', 'pré', 'puits', 'rive', 'rue', 'saule', 'val', 'vaux', 'vent', 'verger', 'ville', 'vigne',
];
/** Compléments : la moitié des villages en porte un. */
const VILLAGE_COMPLEMENTS: readonly string[] = [
  'le-Vieux', 'le-Petit', 'le-Haut', 'le-Bas', 'aux-Oies', 'aux-Chênes', 'la-Chapelle', 'le-Sec', 'les-Ruches', 'en-Lande', 'sous-Bois', 'le-Perdu',
];
const CAMP_TYPES: readonly string[] = ['Camp', 'Repaire', 'Tanière', 'Bivouac', 'Trou', 'Planque'];
const CAMP_CHEFS: readonly string[] = [
  'de Jacou le Borgne', 'de la Mère Tranche', 'des Trois-Couteaux', 'de Grosse-Patte', 'du Rouquin', 'des Loups-Gris', 'de Barbe-Sale', 'de la Fouine',
  'des Sans-Bottes', 'de Mâche-Clou', 'du Baron de Paille', 'des Mains-Lestes', 'de Tord-Museau', 'de la Pie', 'des Quatre-Vauriens', 'du Grand Maigre',
  'de Brise-Coffre', 'des Cousins Malandre', 'de Vieille-Dague', 'des Corbeaux Bavards',
];
const FORT_DEBUTS: readonly string[] = ['Fort', 'Bastide', 'Donjon', 'Redoute', 'Château', 'Castel'];
const FORT_NOMS: readonly string[] = [
  'du Pal', 'de la Herse', 'du Guet-Noir', 'des Trois-Fossés', 'de Rudepierre', 'du Pas-de-l\'Ours', 'de Tranchecol', 'de la Vigie', 'des Éperons', 'de Hautecroc',
  'du Verrou', 'de Garde-Froide', 'du Vieux-Bélier', 'des Corneilles', 'de Montsevère', 'de Clairefosse', 'du Sanglier', 'de la Chaîne', 'de Bramefer', 'du Dernier-Mur',
];
const ILE_DEBUTS: readonly string[] = ['Île', 'Îlot', 'Terre', 'Rocher'];
const ILE_NOMS: readonly string[] = [
  'des Phoques', 'aux Cormorans', 'de Sel-Gris', 'du Naufrageur', 'des Deux-Marées', 'aux Pins', 'de la Baleine Blanche', 'du Mousse', 'des Lanternes', 'du Bout',
  'aux Oeufs', 'de Longue-Houle', 'du Calfat', 'des Trois-Voiles', 'aux Genêts', 'de l\'Ermite', 'du Tonnerre', 'des Coquilles', 'de Brume-Haute', 'du Capitaine Perdu',
];
const TRESORS: readonly string[] = [
  'Coffre enfoui', 'Épave échouée', 'Cache de contrebandiers', 'Tombe du corsaire', 'Jarre aux pièces', 'Butin oublié', 'Autel aux offrandes', 'Malle du naufragé',
];

/** Mélange entier 32 bits, stable d'une machine à l'autre. */
function hache(a: number, b: number): number {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
function choix<T>(liste: readonly T[], h: number): T {
  return liste[h % liste.length]!;
}
function modulo(i: number, n: number): number {
  return ((Math.trunc(i) % n) + n) % n;
}

function nomDeVillage(id: number, seed: number): string {
  const h = hache(seed, id);
  const base = choix(VILLAGE_DEBUTS, h) + choix(VILLAGE_FINS, h >>> 8);
  return (h >>> 20) % 2 === 0 ? base : `${base}-${choix(VILLAGE_COMPLEMENTS, h >>> 21)}`;
}

/** Nom d'un lieu : toujours le même pour un même lieu et une même graine. */
export function nomDeSite(site: Site, seed: number): string {
  const h = hache(seed, site.id);
  switch (site.kind) {
    case SiteKind.Village: return nomDeVillage(site.id, seed);
    case SiteKind.Camp: return `${choix(CAMP_TYPES, h)} ${choix(CAMP_CHEFS, h >>> 8)}`;
    case SiteKind.Fort: return `${choix(FORT_DEBUTS, h)} ${choix(FORT_NOMS, h >>> 8)}`;
    case SiteKind.Capitale: {
      const nom = royaume(Math.max(0, site.realm)).capitale;
      // Au-delà de 20 royaumes les noms reviennent : la nouvelle ville se dit « neuve ».
      return site.realm >= T_ROYAUMES.length ? `${nom}-la-Neuve` : nom;
    }
    case SiteKind.Legende: return recitLegende(Math.max(0, site.legendId)).titre;
    case SiteKind.Tresor: return choix(TRESORS, h);
    case SiteKind.Cratere: return `Cratère : ${recitCratere(Math.max(0, site.legendId)).titre}`;
    default: return '';
  }
}

/** Nom d'une île (landmass >= 2). */
export function nomIle(landmass: number, seed: number): string {
  const h = hache(seed ^ 0x51f15e, landmass);
  return `${choix(ILE_DEBUTS, h)} ${choix(ILE_NOMS, h >>> 8)}`;
}

/** Nom par défaut d'un camp du joueur : un nom de lieu tiré de sa case. */
export function nomDeCamp(tile: number, seed: number): string {
  const h = hache(seed ^ 0x3c6ef3, tile);
  return choix(VILLAGE_DEBUTS, h) + choix(VILLAGE_FINS, h >>> 8);
}
/** Nom par défaut d'une garnison, n = 1, 2, 3 : « 2e garnison de Valmont ». */
export function nomDeGarnison(n: number, camp: string): string {
  const de = /^[aeiouyhàâéèêëîïôöûüœ]/i.test(camp) ? 'd\'' : 'de ';
  return `${n === 1 ? '1re' : `${n}e`} garnison ${de}${camp}`;
}

// ───────────────────────── Ères et fins ─────────────────────────

const T_ERES: Record<string, TexteEre> = {
  'barons-parjures': {
    nom: 'Les barons parjures', desc: 'Des seigneurs rebelles se taillent un fief aux confins.',
    annonce: 'Un baron a brûlé ta bannière et s\'est couronné lui-même.',
    recit: 'Il avait prêté serment comme les autres, un genou en terre et la main sur le coeur. À peine rentré chez lui, il a changé les serrures. Ses voisins hésitent et regardent de quel côté tu tourneras ton cheval. Personne n\'a encore osé lui dire que sa couronne est trop grande.',
    recompense: { nom: 'Titre : le Clément', desc: 'Tu as pardonné sans oublier. Autorité 15 % plus forte.' },
  },
  'voiles-grises': {
    nom: 'Les voiles grises', desc: 'Des envahisseurs venus de la mer s\'installent sur les côtes libres.',
    annonce: 'Des voiles grises ont été vues au large, et elles ne repartent pas.',
    recit: 'Ils ont accosté à l\'aube, sans un cri, et tiré leurs navires sur le sable comme on range des outils. Avant midi, les palissades étaient dressées. Ils disent fuir un hiver qui les suit d\'île en île. Leurs rois ont les cheveux tressés de cordage et ne paient d\'impôt qu\'à la marée.',
    recompense: { nom: 'Relique : le gouvernail gris', desc: 'Commerce maritime +30 %, portée des bateaux +15 %.' },
  },
  'marches-du-levant': {
    nom: 'Les marches du levant', desc: 'Des royaumes lointains poussent leurs frontières jusqu\'ici.',
    annonce: 'Des ambassadeurs du levant t\'annoncent poliment qu\'ils sont chez eux.',
    recit: 'Leur caravane a mis une journée entière à passer le col. Ils ont offert des tapis, des dattes, et une carte où ton royaume tenait sous le pouce. Derrière les cadeaux venaient les maçons, et derrière les maçons, les soldats. On ne peut leur reprocher d\'avoir manqué de manières.',
    recompense: { nom: 'La route du levant', desc: 'Marchés +15 % d\'or, troupes en mission 20 % plus rapides.' },
  },
  'ligue-des-cendres': {
    nom: 'La ligue des cendres', desc: 'Trois villes rebelles s\'unissent autour de leurs forges.',
    annonce: 'Trois forges se sont éteintes la même nuit ; au matin, trois villes étaient en armes.',
    recit: 'Les maîtres de forge se sont juré secours en mêlant leurs cendres dans un même creuset. Ils réclament le prix de chaque clou planté dans tes tours. Leurs murs sont neufs, leurs lames aussi. Le plus vieux d\'entre eux t\'a envoyé un fer à cheval cassé, sans un mot.',
    recompense: { nom: 'Relique : le creuset des cendres', desc: 'Toutes les forges +25 %.' },
  },
  'rois-des-recifs': {
    nom: 'Les rois des récifs', desc: 'Des pirates couronnés tiennent les caps et les îles.',
    annonce: 'Sur chaque récif, un roi ; sur chaque roi, trois couronnes volées.',
    recit: 'Ils n\'ont jamais eu de pays et trouvent qu\'il est temps. Leurs trônes sont des bancs de rameurs, leurs palais des coques retournées. Entre deux tempêtes, ils se disputent le titre de plus grand roi du plus petit rocher. Ta flotte les met enfin d\'accord : c\'est elle qu\'il faut couler.',
    recompense: { nom: 'Titre : le Maître des vagues', desc: 'Capacité des bateaux +50 %, soldats à bord +50 %.' },
  },
  'couronnes-jumelles': {
    nom: 'Les couronnes jumelles', desc: 'Deux souverains lointains, immensément puissants.',
    annonce: 'Un frère et une soeur se partagent le monde ; il leur manque ta moitié.',
    recit: 'Nés la même heure, couronnés le même jour, ils bâtissent deux villes qui se ressemblent pierre pour pierre. Quand l\'un éternue, dit-on, l\'autre signe un décret. Ils n\'ont perdu aucune guerre et s\'en ennuient un peu. Leur lettre se termine par : « Nous avons hâte de vous connaître. »',
    recompense: { nom: 'L\'art des bâtisseurs jumeaux', desc: 'Constructions et améliorations 10 % moins chères.' },
  },
  'nuit-des-serments': {
    nom: 'La nuit des serments', desc: 'Un vaste complot réveille les vieilles maisons.',
    annonce: 'Cette nuit, des maisons oubliées ont rallumé leurs feux.',
    recit: 'On les croyait éteintes, ces familles dont les blasons servaient d\'enseignes aux auberges. Elles attendaient. De cave en cave, un serment a circulé, brodé au dos des nappes. À minuit, les nappes sont devenues des bannières. Les aubergistes assurent n\'avoir rien remarqué.',
    recompense: { nom: 'Relique : la nappe aux serments', desc: 'Villages 50 % plus rapides et +15 % d\'or.' },
  },
  'grande-maree': {
    nom: 'La grande marée', desc: 'Une flotte immense débarque un peuple entier.',
    annonce: 'La mer s\'est retirée très loin ; quand elle est revenue, elle portait des villes.',
    recit: 'Il y avait tant de mâts que les goélands s\'y sont trompés et sont venus nicher. À bord, des charpentiers, des enfants, des chèvres, et des soldats plus nombreux que tout cela. Leur reine a planté une rame dans la dune et déclaré que le rivage commençait là. Le lendemain, la rame avait des feuilles.',
    recompense: { nom: 'Le droit du rivage', desc: 'Toutes les cases 12 % moins chères.' },
  },
  'trone-du-givre': {
    nom: 'Le trône du givre', desc: 'Des souverains du grand nord, aux armes étranges.',
    annonce: 'La neige est tombée en plein été, et des trompes ont répondu.',
    recit: 'Ils marchent sans torches, car leurs lames éclairent assez. Leurs éclaireurs dorment debout et leurs chevaux ne laissent pas d\'empreintes. Au centre du cortège, un trône de glace avance sur des patins et ne fond jamais. Quand on leur demande ce qu\'ils veulent, ils désignent le soleil.',
    recompense: { nom: 'Titre : le Roi sans hiver', desc: 'Soldats 20 % plus robustes, raids 30 % plus rares.' },
  },
  'dernier-conclave': {
    nom: 'Le dernier conclave', desc: 'Les rois qui restent s\'unissent contre toi.',
    annonce: 'Pour la première fois de l\'histoire, tous les rois sont d\'accord : c\'est toi, le problème.',
    recit: 'Ils se détestaient depuis si longtemps qu\'il a fallu ton nom pour les asseoir à la même table. Le conclave dura cent jours et fit fondre toutes les chandelles du palais. Ils ont apporté ce qu\'ils avaient de meilleur : leurs murs, leurs maîtres d\'armes, leurs vieilles rancunes. S\'ils tombent, il ne restera plus grand monde pour te contredire.',
    recompense: { nom: 'Relique : le sceau du conclave', desc: 'Tout l\'or +20 %, toute production +15 %.' },
  },
};

const T_COURONNEMENT = {
  titre: 'Le couronnement',
  texte: 'Les dernières portes se sont ouvertes. De tous les bourgs montent des processions : boulangers, mineurs, passeurs, anciens ennemis. On te tend la couronne de bois du premier roi, et le silence se fait. Tu étais l\'héritier d\'un petit château perdu dans l\'herbe haute. Il n\'y a plus une seule couronne rivale, et le pays porte ton nom.',
  continuer: 'Continuer à régner',
  nouvelle: 'Nouvelle partie',
};
const T_SOUVERAIN = {
  titre: 'Souverain du monde',
  texte: 'Tes arpenteurs sont revenus ce matin, les mains vides et les bottes usées. « Sire, il n\'y a plus rien à mesurer. » D\'une mer à l\'autre, chaque pré, chaque sommet et chaque île te reconnaît. Le vieux cartographe a posé sa plume et t\'a demandé la permission de dessiner des nuages. Le royaume est entier ; il ne reste qu\'à le rendre plus beau.',
  continuer: 'Continuer à embellir le royaume',
  bilan: 'Bilan du règne',
};

// ───────────────────────── Accès ─────────────────────────

export function texteRessource(res: Res): Texte {
  const t = T_RESSOURCES[res];
  return t ? enTexte(t) : { nom: `ressource ${res}`, desc: '' };
}
export const nomRessource = (res: Res): string => texteRessource(res).nom;
export const nomCategorie = (c: ResCategory): string => T_CATEGORIES[c];
export const nomCategorieBatiment = (c: BuildingCategory): string => T_CATEGORIES_BATIMENT[c];
export const nomBranche = (b: Branch): string => T_BRANCHES[b];
export const texteTerrain = (t: Terrain): Texte => enTexte(T_TERRAINS[t]!);
/** '' pour Deposit.Aucun. */
export const nomGisement = (d: Deposit): string => T_GISEMENTS[d] ?? '';
/** Clé de BalanceConfig.roadLevels : 'chemin', 'pierre', 'royale'. */
export const texteRoute = (key: string): Texte => lire(T_ROUTES, key);
export const textePopulation = (): Texte => T_POPULATION;

export const texteBatiment = (id: string): Texte => lire(T_BATIMENTS, id);
/** Clé de BuildingDef.levelDefs : 'palissade', 'pierre', 'muraille'. */
export const texteNiveauRempart = (key: string): Texte => lire(T_NIVEAUX_REMPART, key);
/** Niveau 1..3 d'un camp militaire ou du château. */
export const texteNiveauCamp = (level: number, chateau = false): Texte => enTexte((chateau ? T_NIVEAUX_CHATEAU : T_NIVEAUX_CAMP)[Math.min(3, Math.max(1, level)) - 1]!);
/** Clé de BuildingDef.modes, ou '' pour le mode 0. */
export const texteMode = (key: string): Texte => lire(T_MODES, key);
export function texteRecette(id: string): TexteRecette {
  const t = T_RECETTES[id];
  return t ? { nom: t[0], desc: t[1], indice: t[2] } : { nom: id, desc: '', indice: '' };
}
export const texteRecherche = (id: string): Texte => lire(T_RECHERCHES, id);
export const texteObjectif = (id: string): Texte => lire(T_OBJECTIFS, id);
export const texteRang = (rank: Rank): Texte => enTexte(T_RANGS[rank]!);
/** Niveau d'un village rallié, 1..5. */
export const nomNiveauVillage = (level: number): string => ['Hameau', 'Village', 'Bourg', 'Ville', 'Cité'][level - 1] ?? '';
export const texteUnite = (id: UnitId): Texte => enTexte(T_UNITES[id]);
export const texteBateau = (id: ShipId): Texte => enTexte(T_BATEAUX[id]);
export const texteNiveauArmes = (tier: WeaponTier): Texte => enTexte(T_NIVEAUX_ARMES[tier - 1]!);
/** WeaponTierDef.special, ex. 'eclat-celeste'. */
export const texteEffetSpecial = (key: string): Texte => lire(T_EFFETS_SPECIAUX, key);
export const texteHeros = (): Texte => T_HEROS;
export const texteObjet = (id: string): Texte => lire(T_OBJETS, id);
export const nomEmplacement = (slot: HeroSlot): string => T_EMPLACEMENTS[slot];
export const nomRarete = (rarity: 1 | 2 | 3 | 4): string => T_RARETES[rarity - 1]!;

/** Récit d'un lieu légendaire (0..19). */
export const recitLegende = (i: number): Recit => T_LEGENDES[modulo(i, T_LEGENDES.length)]!;
/** Récit d'un cratère (0..7). */
export const recitCratere = (i: number): Recit => T_CRATERES[modulo(i, T_CRATERES.length)]!;
/** Royaume rival ; les numéros reviennent au début après 20. */
export const royaume = (i: number): Royaume => T_ROYAUMES[modulo(i, T_ROYAUMES.length)]!;
/** Textes d'une Ère, par EraDef.key. */
export function texteEre(key: string): TexteEre {
  return T_ERES[key] ?? { nom: key, desc: '', annonce: '', recit: '', recompense: { nom: '', desc: '' } };
}
export const texteCouronnement = (): typeof T_COURONNEMENT => T_COURONNEMENT;
export const texteSouverain = (): typeof T_SOUVERAIN => T_SOUVERAIN;

/** Inventaire des textes, pour les tests d'intégrité. */
export const INVENTAIRE_TEXTES = {
  ressources: T_RESSOURCES.length, terrains: T_TERRAINS.length, gisements: T_GISEMENTS.length, rangs: T_RANGS.length,
  niveauxArmes: T_NIVEAUX_ARMES.length, legendes: T_LEGENDES.length, crateres: T_CRATERES.length, royaumes: T_ROYAUMES.length,
  ids: {
    batiments: Object.keys(T_BATIMENTS), recettes: Object.keys(T_RECETTES), recherches: Object.keys(T_RECHERCHES),
    objectifs: Object.keys(T_OBJECTIFS), eres: Object.keys(T_ERES), objets: Object.keys(T_OBJETS),
  },
};
