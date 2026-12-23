# Le Jeune Roi : jeu de gestion et d'expansion médiéval

## Ta mission

Crée un jeu complet et jouable dans le navigateur, sur PC et sur téléphone. Le joueur est un jeune roi qui hérite d'un petit château au milieu d'un immense pays sauvage. Il agrandit son royaume case par case, y construit des bâtiments pour asseoir son autorité et finit par soumettre tout le pays.

L'inspiration est double :
- **Post Apo Tycoon** pour la boucle de jeu : on clique sur une case, on paie, elle est à nous, on construit dessus.
- **The Settlers** pour la variété des ressources et les chaînes de production.

Reprends l'esprit de ces jeux, mais pas leurs noms, leurs images, leurs textes ni leurs sons. Tout doit être original. « Le Jeune Roi » est un titre provisoire.

Le plaisir recherché : voir son royaume grandir sans arrêt, avoir toujours quelque chose d'utile à acheter et composer son économie comme un casse-tête. Si le joueur attend sans rien pouvoir faire, ou si une ressource s'épuise, c'est raté.

---

## Ton rôle : chef de projet

Tu es Fable 5.2 et tu diriges. **Tu délègues toute la production à des sous-agents Opus 5.6** (outil Agent, paramètre `model: "opus"`; vérifie que cet alias désigne bien Opus 5.6). Toi, tu planifies, tu écris les contrats entre modules, tu délègues, tu relis, tu fais corriger et tu vérifies le résultat en jouant.

### L'équipe

| Agent | Responsabilité | Dossier réservé |
|---|---|---|
| Conception | Ressources, bâtiments, recettes, recherches, courbes de prix, textes | `src/data/` |
| Carte | Génération aléatoire, rendu, caméra, brouillard, mini-carte | `src/map/` |
| Économie | Flux, achat de cases, construction, recherches, sauvegarde | `src/sim/` |
| Batailles | Combat en temps réel, unités, IA ennemie, raids | `src/battle/` |
| Interface | Panneaux, menus, contrôles souris et tactiles, tutoriel | `src/ui/` |
| Images | Tuiles, bâtiments, unités, icônes, en SVG créé par code | `src/art/` |
| Son | Musique et effets synthétisés avec Web Audio | `src/audio/` |
| Équilibrage et tests | Robot joueur, tests, performance, chasse aux bogues | `tests/` |

### Règles de délégation

1. **Les contrats d'abord.** Avant tout travail en parallèle, écris `docs/CONCEPTION.md` (règles du jeu) et `src/contracts.ts` (types et événements partagés). Les agents ne se voient pas entre eux : ces fichiers sont leur seul langage commun.
2. **Des mandats autonomes.** Un sous-agent ne connaît pas cette conversation. Donne-lui le but, le contexte utile, les fichiers à lire, son dossier, ce qu'il doit livrer et comment prouver que ça marche.
3. **Un dossier, un propriétaire.** Deux agents ne modifient jamais le même fichier en même temps. Seul toi fais modifier les contrats.
4. **En parallèle quand c'est indépendant**, l'un après l'autre quand un travail dépend d'un autre.
5. **Vérifie avant d'accepter.** Lance le jeu, prends des captures sur PC et sur téléphone, regarde-les. Si c'est insuffisant, renvoie le travail à un agent avec des remarques précises.
6. **Tiens `docs/PROGRES.md` à jour** (fait, en cours, décisions) pour pouvoir reprendre après une interruption.

---

## Règles du jeu

### 1. La carte
- **700 × 700 cases (490 000)**, vue 2D du dessus, générée aléatoirement à chaque partie à partir d'une graine que le joueur peut noter et réutiliser.
- Terrains : plaine, prairie, forêt, colline, montagne, marais, rivière, lac, côte et mer. Des biomes cohérents, pas du bruit éparpillé.
- Gisements en grappes : fer, charbon, argile, sel, pierre.
- Lieux spéciaux : environ 400 villages abandonnés à rallier, 60 camps de bandits, 30 forts, 8 capitales de royaumes rivaux et 20 lieux légendaires (ruines, reliques, vieux monastères) avec un court récit.
- Départ au centre, dans une zone où toutes les ressources de base sont accessibles. Le générateur vérifie que la partie est jouable et que chaque capitale est atteignable, sinon il recommence.
- Le brouillard couvre l'inconnu et se dissipe autour des cases possédées.

### 2. L'expansion, cœur du jeu
- On agrandit en **achetant des cases voisines des siennes** avec de l'or. On n'envoie jamais de troupes pour explorer ou prendre une case ordinaire.
- Le prix dépend du terrain et de la distance à la capitale. Il ne grimpe pas de façon exponentielle avec le nombre de cases possédées, sinon une carte de cette taille devient impossible à remplir.
- Les régions lointaines exigent aussi un certain débit de ressources, par exemple « 40 planches/min disponibles ». Ce débit est une condition : il n'est pas consommé.
- **Achat en lot indispensable** : un clic pour une case, glisser pour une zone, un pinceau de taille réglable et « acheter tout ce que je peux ici ». Le prix total s'affiche avant de confirmer.
- Les bâtiments royaux (château, tour, église, manoir) dégagent de l'**Autorité** dans un rayon. Elle baisse le prix des cases proches et fait monter le rang du royaume.
- Les routes relient les villages ralliés à la capitale. Un village relié rapporte de l'or et se développe : hameau, village, bourg, ville, cité.

### 3. Les ressources sont des débits, pas des stocks
C'est la règle la plus importante de l'économie :
- **L'or est la seule monnaie qui s'accumule**, sans plafond.
- **Les 20 autres ressources sont des débits par minute.** Chaque bâtiment ajoute ou utilise un débit. Exemple d'affichage : « Bois : 120 produits, 85 utilisés, 35 libres ».
- **Rien ne s'épuise.** Mines, forêts et champs produisent pour toujours. Aucun plafond de stockage.
- Construire coûte de l'or et réserve du débit. Démolir libère ce débit.
- Si un débit devient négatif, les bâtiments concernés ralentissent en proportion et l'interface montre clairement la cause. Rien n'est détruit.

| Brutes | Origine | Transformées | Recette |
|---|---|---|---|
| Bois | Forêt | Planches | Bois |
| Pierre | Colline, gisement | Briques | Argile + charbon |
| Argile | Berge, gisement | Farine | Blé |
| Blé | Plaine | Pain | Farine |
| Houblon | Plaine | Bière | Houblon + blé |
| Laine | Prairie | Étoffe | Laine |
| Poisson | Eau voisine | Vivres salés | Poisson + sel |
| Sel | Côte, gisement | Fer | Minerai de fer + charbon |
| Minerai de fer | Montagne | Outils | Fer + planches |
| Charbon | Montagne | Armes | Fer + charbon |

Les ressources se débloquent peu à peu : 4 au départ, les 20 vers le milieu de la partie. Des bâtiments voisins compatibles se donnent un bonus (moulin près des champs, scierie près des bûcherons), pour que l'emplacement compte.

### 4. Les entrepôts et leurs combinaisons
L'entrepôt ne sert pas à stocker : c'est l'outil créatif du joueur.
- On lui assigne **2 à 4 ressources**, dont il réserve un débit. Certaines combinaisons forment une **recette** qui donne un bonus.
- Prévois au moins 30 recettes, dont une partie à découvrir par essais. Un livre des recettes garde les découvertes et donne des indices.
- L'effet couvre un rayon ou tout le royaume selon la recette. Une même recette ne se cumule pas dans une même zone, pour encourager la variété.
- Une combinaison sans recette donne un petit bonus générique, jamais rien.

Exemples pour donner le ton :
- Pain + bière = **Festin** : +15 % d'or des villages proches
- Planches + pierre + outils = **Grand chantier** : constructions 20 % moins chères
- Armes + vivres salés + étoffe = **Campagne militaire** : +2 groupes de soldats
- Laine + sel = **Foire** : routes plus rentables
- Briques + fer + charbon = **Haut fourneau** : +25 % aux forges proches

### 5. Les batailles : manuelles et facultatives
Trois situations seulement :
- **Cases gardées** : camps de bandits, forts et châteaux bloquent leur zone.
- **Raids légers** : des pillards menacent parfois une frontière.
- **Capitales rivales** : les grands sièges de la partie.

On peut toujours éviter le combat : **payer très cher** pour soumettre un lieu gardé, ou laisser la garnison régler seule un raid.

Déroulement :
- **Temps réel avec pause active** sur une petite carte séparée. On sélectionne des groupes et on touche une destination ou une cible, au doigt comme à la souris.
- 5 types d'unités : lanciers, archers, épéistes, cavaliers, engins de siège, avec des forces et des faiblesses faciles à lire.
- 3 ordres : charge, volée de flèches, repli.
- De 2 à 5 minutes par bataille, 12 groupes au maximum par camp.
- La taille de l'armée dépend des débits d'armes, de pain et de vivres. Après une bataille, les troupes se rétablissent d'elles-mêmes : perdre fait reculer, jamais recommencer.

Raids : ils ne font perdre aucune case ni aucun bâtiment, seulement une baisse de production temporaire et locale. Les tours et les garnisons les rendent rares. Aucun raid pendant la première heure de jeu. Les rivaux ne reprennent jamais de territoire.

### 6. La progression
- 7 rangs : Hameau, Village, Bourg, Comté, Duché, Royaume, Couronne. Chacun débloque des bâtiments, des ressources et des recherches.
- Au moins 120 améliorations achetées avec de l'or, réparties en branches : agriculture, industrie, commerce, autorité, armée. Privilégie celles qui changent la façon de jouer.
- Des objectifs courts, toujours visibles, donnent une prochaine étape claire.
- Quand les 8 capitales sont soumises, le couronnement a lieu. Le joueur peut ensuite continuer librement.

### 7. Le temps
- Vitesse normale x1, avec pause.
- **Quand le jeu est fermé ou l'onglet caché, tout est en pause.** Aucun gain hors ligne.
- Sauvegarde automatique locale, plusieurs parties, export et import en fichier.

### 8. Le mode triche
Séparé du jeu normal, dans Options, avec une confirmation à l'activation :
- **Avance rapide x5, x20 et x100**, pour ne jamais attendre après les ressources.
- Ajouter de l'or, or infini, tout débloquer, révéler la carte, victoire automatique en bataille.
- La vitesse revient à x1 pendant une bataille.
- Le délai entre les raids suit le temps réel, sinon le x100 en déclencherait sans arrêt. Une option permet aussi de les couper.
- La partie porte ensuite une petite marque « triche » dans la liste des sauvegardes.

Le x100 doit donner le même résultat que cent fois plus de temps à x1. Calcule donc les gains à partir des débits et du temps écoulé, sans répéter cent fois la boucle.

---

## Images, son et interface

- **Images** : tout en SVG ou dessiné par code, sans fichier externe. Vue du dessus, formes franches, contours nets. Chaque terrain et chaque bâtiment se reconnaît au premier coup d'œil, même sur téléphone. Fais d'abord valider une planche de style (10 tuiles, 5 bâtiments, 3 unités, palette) par ta propre relecture avant de produire le reste.
- **Vie** : fumée, moulins qui tournent, drapeaux, petites charrettes sur les routes. Purement décoratif, sans effet sur la simulation.
- **Son** : ambiance médiévale douce qui évolue avec le rang, thème de bataille, effets pour l'achat, la construction, la découverte et la victoire. Réglages séparés pour la musique et les effets.
- **Interface** : en français, avec tous les textes dans un fichier à part pour une future traduction. Sur téléphone, panneaux en bas, zones tactiles d'au moins 44 px, pincer pour zoomer. Sur PC, raccourcis clavier et molette.
- **Débuter** : le joueur achète sa première case dans les 30 secondes. Le tutoriel se fait en jouant, sans mur de texte.

---

## Contraintes techniques

- TypeScript, Vite et un rendu WebGL (PixiJS ou équivalent). Site statique, sans serveur ni compte.
- La taille de la carte est le principal risque technique :
  - données des cases dans des tableaux typés, pas un objet par case;
  - rendu par blocs, seulement ce qui est visible, avec une version simplifiée au zoom éloigné;
  - génération dans un Web Worker, avec barre de progression;
  - totaux économiques mis à jour quand quelque chose change, sans parcourir la carte à chaque image;
  - sauvegarde = graine + modifications.
- Cibles : 60 images/s sur PC et au moins 30 sur un téléphone moyen, avec 100 000 cases possédées et 5 000 bâtiments. Génération en moins de 10 secondes sur PC.
- La simulation est séparée de l'affichage, pour être testée sans navigateur.

---

## Mise en ligne : GitHub Pages seulement

Je travaille et je teste uniquement sur mon téléphone, sans ordinateur. Le jeu doit s'ouvrir dans mon navigateur à une seule adresse permanente : `https://MON-NOM-GITHUB.github.io/jeune-roi/`.

- Publie avec GitHub Pages, sans aucun autre hébergeur. Crée le workflow GitHub Actions qui compile et publie le jeu à chaque fusion dans `main`. Dans les réglages du dépôt, la source de Pages est déjà « GitHub Actions ».
- Règle le `base` de Vite sur `/jeune-roi/` (adapte-le si le dépôt porte un autre nom) et vérifie que les images, les sons et le Web Worker se chargent bien à cette adresse.
- **Commence par publier une page toute simple** avec le titre du jeu, pour prouver que la mise en ligne fonctionne avant de bâtir le reste. Si GitHub refuse quelque chose, dis-moi exactement quoi toucher, étape par étape, sur un téléphone.
- Envoie ton travail sur GitHub souvent : ce qui reste seulement dans la session peut être perdu.
- Dès que quelque chose est jouable, puis à la fin de chaque étape, vérifie que `npm run build` et les tests réussissent, puis fusionne dans `main`. Tu as ma permission pour ces fusions. Ne fusionne jamais une version brisée.
- Affiche le numéro de version dans le menu du jeu, pour que je sache si je teste la bonne.
- Rends le jeu installable sur l'écran d'accueil, en plein écran, avec une icône. Une nouvelle version doit remplacer l'ancienne sans que je vide le cache.
- Une mise à jour ne doit jamais effacer mes parties. Si le format de sauvegarde change, convertis les anciennes.

---

## Étapes

Chaque étape se termine par une version jouable, vérifiée et publiée sur GitHub Pages.

1. **Fondations** : conception, contrats, planche de style et carte 700 × 700 fluide sur PC et téléphone. Règle ce risque avant tout le reste.
2. **Cœur du jeu** : achat de cases, 4 ressources, premiers bâtiments, or, sauvegarde, mode triche. Le mode triche arrive tôt parce qu'il sert aussi à tester.
3. **Économie complète** : 20 ressources, routes, villages, entrepôts et recettes, rangs, améliorations.
4. **Batailles** : cases gardées, raids, sièges, soumission contre de l'or.
5. **Finition** : sons, animations, tutoriel, récits, couronnement.
6. **Équilibrage** : un robot joue des parties entières en accéléré. Ajuste les courbes pour que, pendant la première heure, le joueur ait un achat intéressant au moins toutes les 30 secondes, et qu'il n'y ait jamais de blocage sans issue.

## Le jeu est terminé quand

- une partie va du premier clic au couronnement sans erreur, avec et sans bataille;
- les 32 ressources (voir Ajouts 3 à 5 et 8), les recettes, les améliorations, la navigation et les 7 niveaux d'armes fonctionnent et servent à quelque chose;
- le robot termine la partie sur au moins 10 cartes aléatoires différentes;
- les cibles de performance sont mesurées, avec les chiffres notés dans `docs/PROGRES.md`;
- tu as regardé toi-même des captures de chaque écran, sur PC et sur téléphone;
- un `README.md` explique comment lancer le jeu et le mettre en ligne.

## Façon de travailler

Avance d'une étape à l'autre sans demander la permission. Pour les détails que ce document ne règle pas, choisis ce qui sert le mieux le plaisir de jeu et note ta décision dans `docs/PROGRES.md`. Pose-moi une question seulement si un choix changerait vraiment le jeu et serait coûteux à défaire. À la fin de chaque étape, dis-moi en quelques lignes ce que je peux essayer, avec le lien et le numéro de version. Si quelque chose ne marche pas ou n'a pas été vérifié, dis-le clairement.

Commence par l'étape 1.

---

# Ajouts du commanditaire (après le mandat initial)

## Ajout 1 : géographie de la carte (à intégrer à l'étape 1)

La carte doit comporter une vraie géographie variée et bien visible, avec des océans, des côtes, des îles, des lacs, des rivières qui coulent des montagnes jusqu'à la mer, des chaînes de montagnes, des collines, des forêts, des plaines, des prairies et des marais. Chaque terrain doit se reconnaître au premier coup d'œil, même sur téléphone et au zoom éloigné. Les capitales rivales et les ressources nécessaires doivent rester atteignables malgré l'eau et les montagnes.

## Ajout 2 : la navigation

Je veux des bâtiments maritimes (port, chantier naval, phare) et des bateaux visibles sur l'eau, pour transporter les ressources et l'armée.

1. Un port se construit sur une case côtière, de lac ou de grande rivière.
2. Une route maritime relie deux ports, ou un port à une côte découverte : elle permet d'acheter des cases de l'autre côté de l'eau et de coloniser les îles, toujours en payant case par case.
3. Les bateaux marchands relient les îles et les côtes éloignées à l'économie du royaume et rapportent de l'or. Les ressources restent des débits par minute : chaque route a une capacité qu'on améliore avec de meilleurs bateaux.
4. Les navires de transport amènent l'armée pour attaquer les forts, châteaux et capitales situés sur une côte ou une île. La bataille se joue ensuite à terre avec les règles déjà prévues, sans combat naval pour l'instant.
5. Au moins 3 types de bateaux à débloquer : barque, navire marchand, navire de guerre pour le transport des troupes.
6. Place des îles intéressantes sur la carte, avec des ressources, des trésors et au moins une capitale rivale.

À prévoir dès maintenant dans les contrats et `docs/CONCEPTION.md`. Les ports et le commerce se construisent à l'étape 3, le transport de l'armée à l'étape 4.

## Ajout 3 : 6 ressources de plus (26 au total, en plus de l'or)

Elles suivent les mêmes règles : des débits par minute, jamais épuisés.

1. **Diamants** : mine de diamants, gisements rares en montagne et sur certaines îles.
2. **Bijoux** : diamants + argent, fabriqués par un joaillier; ressource de luxe qui rapporte beaucoup d'or et augmente l'Autorité.
3. **Cuir** : élevage et tannerie, en prairie.
4. **Argent** (le métal, à ne pas confondre avec la monnaie, qui reste l'or) : mine en montagne.
5. **Acier** : fer + charbon, dans une aciérie.
6. **Acier de Damas** : acier + argent, dans une forge royale.

Les armes évoluent en 5 niveaux : niveau 1 fer (les armes de base déjà prévues), niveau 2 cuir (armures et poignées), niveau 3 acier, niveau 4 argent (équipement royal), niveau 5 acier de Damas (légendaire). Chaque niveau se débloque par la recherche, exige un débit du matériau, rend l'armée plus forte et change l'apparence des unités en bataille.

Crée aussi des recettes d'entrepôt avec ces nouvelles ressources. Débloque-les dans la deuxième moitié de la partie, sauf le cuir, plus tôt.

## Ajout 4 : le Fer céleste et les armes de niveau 6

Ajout d'un niveau 6 pour les armes, après l'acier de Damas, avec une 27e ressource : le **Fer céleste**, un métal étrange tombé du ciel. C'est la ressource la plus rare du jeu. On le trouve seulement dans quelques cratères de météorite (5 à 8 sur toute la carte), loin du départ, sur des cases gardées ou des îles reculées, avec une lueur bleu-violet visible sur la carte et un court récit mystérieux à la découverte. Comme les autres, c'est un débit par minute, très faible mais jamais épuisé. Les armes de niveau 6 demandent du Fer céleste + de l'acier de Damas, forgés dans un bâtiment unique, la **Forge céleste**. Elles donnent un effet spécial en bataille en plus de la force, avec des unités légèrement lumineuses. Elles restent facultatives : on doit pouvoir finir le jeu sans elles. Le générateur de carte garantit qu'au moins 3 cratères sont atteignables.

## Ajout 5 : 4 ressources de plus (31 au total, en plus de l'or)

Toujours en débits par minute, jamais épuisés.

1. **Chevaux** : écurie en prairie, consomme du blé. Nécessaires pour la cavalerie, et améliorent le rendement des routes terrestres.
2. **Vin** : vignoble sur colline ensoleillée. Produit de luxe qui augmente l'or des villes et des cités.
3. **Miel** : rucher en forêt ou en prairie. Donne un bonus aux fermes voisines et sert dans les recettes d'entrepôt.
4. **Pierres précieuses** (rubis, saphirs, émeraudes, une seule ressource) : gisements en montagne et en colline, moins rares que les diamants. Le joaillier peut faire des Bijoux avec pierres précieuses + argent, ou avec diamants + argent pour un meilleur rendement.

Le cuir est déjà prévu, ne pas le doubler. Créer des recettes d'entrepôt avec ces ressources, par exemple vin + miel + pain = **Banquet royal**, et chevaux + cuir + armes = **Chevalerie**. Étaler les déblocages sur les 7 rangs pour ne pas submerger le joueur, et regrouper les ressources par catégorie dans l'interface pour que 31 ressources restent lisibles sur téléphone.

## Ajout 6 : écran de configuration d'une nouvelle partie

Un écran de configuration au démarrage d'une nouvelle partie. Le joueur choisit avec des curseurs, faciles à utiliser au doigt :

1. le nombre de villages abandonnés, de 50 à 800, 400 par défaut;
2. le nombre de camps de bandits, de 0 à 200, 60 par défaut;
3. le nombre de capitales rivales, de 1 à 20 maximum, 8 par défaut.

Ajouter aussi la graine de la carte (aléatoire ou saisie) et 3 préréglages rapides : Paisible, Normal, Conquérant. Un bouton Jouer lance tout de suite avec les valeurs par défaut, sans obliger à régler quoi que ce soit.

Conséquences : le couronnement a lieu quand toutes les capitales choisies sont soumises, et non plus 8 fixes; le générateur respecte ces nombres, répartit bien les lieux et garantit que chaque capitale est atteignable, même avec 20; l'économie reste jouable avec peu de villages; les réglages sont enregistrés dans la sauvegarde avec la graine et ne changent plus en cours de partie. Avec une seule capitale, la règle d'une capitale sur une île ne s'applique pas. Paramètres dans le générateur dès l'étape 1, écran à l'étape 2, tests des valeurs minimales et maximales.

## Ajout 7 : la partie continue après la victoire (les Ères)

1. Après le couronnement, le joueur garde tout son royaume et choisit Continuer à régner ou Nouvelle partie.
2. Tant qu'il reste des terres non conquises, de nouveaux rivaux peuvent apparaître dans ces zones libres : seigneurs rebelles, envahisseurs venus de la mer, royaumes lointains. Ils arrivent par vagues appelées Ères, avec une annonce et un court récit. Chaque Ère ajoute de 1 à 5 nouvelles capitales selon la place libre, sans dépasser 20 capitales rivales actives en même temps.
3. Ils n'apparaissent jamais sur une case possédée ni collés au royaume, et doivent toujours être atteignables, par terre ou par mer. Ils ne reprennent jamais de territoire au joueur; seuls les raids légers déjà prévus s'appliquent.
4. Chaque Ère est plus difficile et donne une récompense durable : titre, relique ou bonus de royaume.
5. Le joueur déclenche l'Ère suivante quand il est prêt, avec une option pour les faire apparaître automatiquement et une autre pour les désactiver et bâtir en paix.
6. Quand toute la terre conquérable est possédée, une victoire ultime a lieu, Souverain du monde, avec un bilan de la partie, et on peut encore continuer à améliorer son royaume.

L'ajout de lieux en cours de partie est prévu dans les contrats et la sauvegarde dès maintenant ; cette partie se construit à l'étape 5, après le couronnement.

## Ajout 8 : les Armes en bois (32e ressource, 7 niveaux d'armes)

Une 32e ressource, facile et disponible tôt : les **Armes en bois** (gourdins, lances et arcs simples). Fabriquées avec des planches seulement, dans un petit atelier peu coûteux, débloqué au rang Village. Débit par minute comme les autres. Elles deviennent le premier niveau d'armes, avant le fer. L'ordre complet passe à 7 niveaux : bois, fer, cuir, acier, argent, acier de Damas, Fer céleste. Elles permettent d'avoir une petite armée de lanciers et d'archers dès le début, avec du pain seulement, sans vivres salés, pour battre les camps de bandits faciles. Quand les armes en fer sont actives, elles ne doivent pas devenir inutiles : elles servent à équiper les garnisons contre les raids et dans au moins une recette d'entrepôt, par exemple armes en bois + pain + laine = **Milice**.

## Ajout 9 : le catalogue illustré

Un catalogue illustré, à voir le plus tôt possible.

1. Dès que les premières images et les données existent, publier une page de catalogue sur GitHub Pages, à l'adresse https://simslimerx.github.io/jeune-roi/catalogue.html, sans attendre que le jeu soit jouable, et prévenir quand elle est en ligne.
2. Elle montre avec leur vraie image du jeu : les 32 ressources, tous les bâtiments et leurs niveaux, les terrains, les 5 stades de village, les bateaux, les soldats et les 7 niveaux d'armes.
3. Chaque fiche indique le nom, une courte description, le rang de déblocage, le coût, ce qui est produit et utilisé par minute, où construire, et les liens vers les ressources ou bâtiments reliés (fabriqué avec, sert à).
4. Filtres par catégorie et recherche, lisible au doigt sur téléphone.
5. Le même catalogue est accessible dans le jeu comme aide, sans révéler les recettes d'entrepôt non découvertes.
6. Il lit les données de src/data et les images de src/art, sans rien recopier à la main, pour rester toujours à jour. Une image pas encore faite est indiquée « À venir ».

## Ajout 10 : les remparts, où l'on place des troupes

1. Le Rempart est un bâtiment militaire posé case par case, en glissant le doigt pour tracer une ligne. Les segments voisins se raccordent tout seuls (droit, coin, extrémité), avec une Porte pour laisser passer une route et une Tour de rempart pour les coins.
2. Trois niveaux : palissade en bois (planches, tôt dans la partie), mur de pierre, puis muraille fortifiée (pierre + briques + fer).
3. On touche un rempart, une porte ou une tour pour y placer des troupes : lanciers, archers ou épéistes, avec un nombre de places selon le niveau. Des segments reliés forment une seule enceinte, avec un seul panneau pour gérer toutes ses troupes, afin d'éviter de cliquer mur par mur.
4. Les troupes placées sont prises dans l'armée disponible et reviennent instantanément et gratuitement quand on les retire. Elles sont visibles sur le mur.
5. Effets : une zone protégée subit moins de raids, et la garnison règle seule les petits raids. Si le joueur dirige la défense, le rempart apparaît dans la bataille avec les troupes déjà en place, et les archers y gagnent de la portée et de la protection. Une enceinte fermée autour d'un village ou du château donne aussi un bonus d'Autorité.
6. Les remparts restent facultatifs et ne sont jamais détruits définitivement.

À prévoir dès maintenant dans les contrats, les données, les images et le catalogue ; la pose se construit à l'étape 3, les troupes et la défense à l'étape 4.

## Ajout 11 : refonte de l'armée (remplace les anciennes règles)

L'armée est refaite, dans l'esprit des jeux de gestion médiévaux comme Travian (sans copier noms, textes ni images). Ceci remplace les anciennes règles sur la taille de l'armée, la limite de 12 groupes et le rétablissement gratuit.

1. VRAIS SOLDATS : le joueur forme un nombre précis de soldats dans des bâtiments : caserne (lanciers, épéistes), camp de tir (archers, éclaireurs), écurie de guerre (cavaliers), atelier de siège (engins). File d'attente, quelques secondes à quelques minutes, jamais des heures. Formation payée en or, puis entretien en débits par minute (pain, vivres salés, armes, chevaux; seulement pain et armes en bois au début). Si l'entretien manque, les troupes sont moins efficaces, elles ne désertent pas.
2. CAMPS MILITAIRES : le joueur installe des camps sur ses cases. Chaque camp loge une garnison, avec une capacité selon son niveau : campement, camp fortifié, forteresse. Le château est le premier camp. La garnison protège les environs contre les raids et sert de base pour attaquer. Les remparts reliés à un camp utilisent sa garnison.
3. MISSIONS depuis un camp : attaquer, piller, espionner, renforcer un autre camp ou un rempart, avec un trajet visible sur la carte qui dépend de la distance et de la troupe la plus lente, les routes accélérant, et rappel possible. Plusieurs camps peuvent attaquer ensemble la même cible. Plus un camp est proche, plus le trajet est court. Par mer, un navire de guerre transporte les troupes, selon sa capacité. On n'envoie toujours pas de troupes pour prendre des cases ordinaires : elles s'achètent.
4. PLACE D'ARMES : un écran pour voir toutes les troupes par camp, en route et blessées, et pour lancer les missions, très simple sur téléphone.
5. BATAILLE : toujours en temps réel avec pause, ou calcul automatique au choix avec une estimation des chances avant de partir. Chaque camp participant arrive avec sa garnison, affichée en formations par type de soldat. On commande tout un camp d'un toucher, ou une formation à la fois. Pas de limite fixe de groupes dans les règles; limiter seulement le nombre de figurines dessinées pour rester fluide.
6. PERTES : une partie des soldats perdus meurt, l'autre est blessée et guérit avec le temps dans une infirmerie. Une défaite ne fait jamais perdre de case ni de bâtiment.
7. ESPIONNAGE et RAPPORTS : les éclaireurs révèlent la défense d'un lieu; chaque combat donne un rapport avec pertes, butin et résultat.
8. HÉROS : le jeune roi peut mener une armée, gagne de l'expérience et trouve des objets; blessé, il guérit, il ne meurt jamais.
9. Rien n'avance quand le jeu est fermé. Le mode triche accélère formation, trajets et guérison. Les 7 niveaux d'armes, les raids légers et la soumission contre de l'or restent.

À construire à l'étape 4 ; images et catalogue à prévoir.

## Ajout 12 : forteresses, aucun plafond fixe, taille du royaume par la Population

1. FORTERESSE : c'est le rang supérieur du camp militaire. Un camp loge 1 garnison; amélioré en forteresse, il en gagne 2 de plus, donc 3 garnisons en tout. Chaque garnison est une troupe distincte, avec sa propre composition, qui peut partir en mission séparément ou rester défendre. La forteresse est aussi plus solide, protège un plus grand rayon et donne plus d'Autorité. Le château évolue de la même façon.
2. AUCUNE LIMITE DE 12, ni autre plafond fixe, sur le nombre de garnisons, de groupes ou de camps : il dépend uniquement de la taille du royaume. L'interface doit rester simple avec beaucoup de garnisons : tri, noms, sélection multiple, ordre envoyé à plusieurs à la fois.
3. TAILLE DU ROYAUME : elle dépend des bâtiments. Chaque bâtiment apporte de la Population selon son type et son niveau, avec un petit bonus pour la variété. La Population compte pour le rang et détermine le nombre de cases, de camps et de soldats que le royaume peut soutenir. Cette capacité est généreuse et affichée clairement (ex. 840 / 1 000 cases); on peut toujours l'augmenter en bâtissant ou en améliorant, donc jamais de blocage, et posséder toute la carte reste possible. Le robot d'équilibrage doit le vérifier.

La Population arrive à l'étape 2, les forteresses à l'étape 4.

**Formules de départ** (dans src/data, à ajuster à l'étape d'équilibrage) : Population : environ 10 en moyenne par bâtiment, selon le type et le niveau. Cases max = 400 + 8 × Population. Soldats max = 100 + 2 × Population. Camps max = 1 + partie entière de (racine carrée de la Population / 3). Garnisons : 1 par camp, 3 par forteresse, sans autre plafond. Repères : Population 100 donne 1 200 cases, 300 soldats, 4 camps; 1 000 donne 8 400 cases, 2 100 soldats, 11 camps; 10 000 donne 80 400 cases, 20 100 soldats, 34 camps; 50 000 donne 400 400 cases, 100 100 soldats, 75 camps, ce qui permet de posséder toute la terre avec environ 5 000 bâtiments. L'entretien en pain et en armes doit rester la vraie limite de l'armée la plupart du temps. Le robot vérifie que ces plafonds ne gênent pas les achats pendant la première heure et que la carte entière peut être possédée. Si la Population baisse après une démolition, le joueur garde ses cases, camps et soldats, mais ne peut plus en ajouter tant qu'il dépasse le maximum. Les chiffres peuvent changer si les tests le justifient, en le notant dans docs/PROGRES.md.

## Ajout 13 : les routes relient tout le royaume

1. Le réseau relie château, villages, bâtiments, entrepôts, camps, forteresses, portes de rempart et ports, et se prolonge par les routes maritimes.
2. Un bâtiment de production relié (route sur une case voisine, menant au château) produit plus. Sans route, il fonctionne quand même à son rythme de base, pour ne jamais bloquer le début de partie.
3. Un camp relié envoie ses troupes plus vite.
4. Trois niveaux : chemin de terre, route de pierre, voie royale, avec plus de bonus et de vitesse. Ponts sur les rivières et les fleuves.
5. Pose facile au doigt : tracer en glissant, ou toucher un départ et une arrivée pour un tracé automatique, avec le prix affiché avant de confirmer. Les segments se raccordent tout seuls.
6. Un bouton Relier tout propose les routes manquantes et leur coût, et un filtre montre ce qui n'est pas relié.
7. Des charrettes et des marcheurs décoratifs circulent dessus. Le réseau doit rester rapide à calculer avec 5 000 bâtiments.

À construire à l'étape 3, sauf l'effet sur les troupes, à l'étape 4.

## Ajout 14 : précisions de style et de géographie

- **Style** : rendu peint, plus détaillé, dans l'esprit des jeux de stratégie médiévaux par navigateur (sans rien copier). Carte « illustrée » sans grille visible : sols fondus aux bords organiques, motifs semés (collines, pics, arbres), chemins sinueux, étiquettes de lieux, ressources compactes en haut et onglets en bas sur téléphone.
- **Niveaux de bâtiment** : on doit voir la structure du bâtiment évoluer d'un niveau à l'autre (au moins 3 stades), pas seulement une couleur ou un insigne.
- **Bords de la carte** : pas besoin que ce soit toujours des îles et de l'océan tout autour. La fin de la carte peut finir par de la terre ou des montagnes, car la carte pourra être agrandie plus tard et ce sera une belle continuité.

**Conséquences sur le mandat initial** : partout où il est écrit « 20 ressources », lire « 32 ressources » ; les armes ont 7 niveaux (le Fer céleste, niveau 7, reste facultatif). Le critère de fin devient : « les 32 ressources, les recettes, les améliorations, la navigation et les niveaux d'armes fonctionnent et servent à quelque chose ». Le robot doit aussi coloniser au moins une île et soumettre la capitale insulaire.
