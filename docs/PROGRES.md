# Journal de progrès

Adresse du jeu : https://simslimerx.github.io/jeune-roi/
Branche de travail : `claude/wonderful-wozniak-kkotpj`, fusionnée dans `main` à chaque version vérifiée.

## Pour reprendre après une interruption

1. Relire `docs/MANDAT.md` (avec les 13 ajouts à la fin), `docs/CONCEPTION.md`, `src/contracts.ts`.
2. Lire l'état ci-dessous et continuer à la première ligne « en cours » ou « à faire ».
3. Le chef de projet n'écrit que les contrats, les docs et le squelette ; la production est déléguée à des sous-agents Opus (outil Agent, `model: "opus"`), un dossier par agent.

## État

### Étape 0 : mise en ligne (fait)
- Squelette Vite + TypeScript, workflow `.github/workflows/pages.yml`, page titre publiée. Workflow réussi (run 51208103364).
- Le chef de projet ne peut pas ouvrir `simslimerx.github.io` depuis sa session (hôte non autorisé) : la vérification se fait par le statut du workflow et par `vite preview` local avec le même `base`.

### Étape 1 : fondations (fait, sauf la mesure sur vrai téléphone)
- [x] Contrats, conception, 14 ajouts du commanditaire intégrés
- [x] Générateur 700 × 700 (`src/map/gen`, v1 figée, ~1,5 s), bords terrestres, Ères
- [x] Rendu WebGL en carte illustrée (`src/map/view`), publié en visionneuse ; sols peints et motifs en cours de branchement
- [x] Images : 831, style peint, 5 stades par bâtiment (`src/art`)
- [x] Données (`src/data`) : 32 ressources, 62 bâtiments, 66 recettes, 166 recherches
- [x] Catalogue (`src/catalogue`), publié
- [ ] Performance sur vrai téléphone : à mesurer par le commanditaire (bouton « Test de charge »)

### Étape 2 : cœur du jeu (en cours)
- [x] Simulation phase 1 (cases, bâtiments, débits, Population, progression, sauvegarde, triche)
- [x] Interface jouable (`src/ui`) : nouvelle partie, cases, construction, sauvegardes, triche, PWA
- [x] Bascule faite : index.html = le jeu, la visionneuse est carte.html

### Étape 3 : économie complète (en cours)
- [x] Simulation phase 2 (routes, villages, entrepôts, navigation, remparts)
- [x] Panneaux d'interface : routes, entrepôts et livre des recettes, remparts, ports

### Étape 4 : batailles (en cours)
- [x] Simulation phase 3 (armée, missions, lieux, raids, héros, Ères), vrai moteur branché
- [x] Écran de bataille (`src/battle`, démo `bataille.html`) ; corrections d'équilibre en cours (découpage en garnisons, murs des capitales)
- [x] Interface de l'armée (place d'armes, formation, missions, batailles en jeu, rapports, héros, raids, couronnement, Ères, Souverain du monde)
- [x] Son (`src/audio`, démo `son.html`) : livré, jamais écouté

### Étapes 5 et 6 : à faire (son, tutoriel complet, équilibrage par robot)

### À régler à l'équilibrage (signalé par les agents)
- Revenus réels du robot 3 fois au-dessus de la courbe prévue à 1 h (4 200 à 5 100 or/min contre 1 400) : recaler pour viser 15 à 25 h.
- Routes maritimes trop rentables (remboursées en 13 à 22 min).
- Commerces : `countCostStep` élevé pour éviter l'emballement, à vérifier.

## Décisions

- **Version** : `0.<étape>.<correctif>`, affichée avec le commit court.
- **Mer non achetable** ; lacs, rivières et fleuves achetables. Terrain `Fleuve` ajouté (grande rivière navigable) pour distinguer ce qui porte des ports.
- **Le débit libre sert de condition** (régions, armée, niveaux d'armes, luxe) : c'est la réponse à « que faire du surplus ».
- **Constructions et recherches instantanées**, payées en or : pas d'attente.
- **Bâtiments d'une case**, avec niveaux.
- **Capacité maritime** : la production d'une île est plafonnée par la capacité des routes qui la desservent (ratio appliqué aux producteurs de l'île).
- **Raids en temps réel de jeu actif** (`realTime`), le reste en temps de jeu.
- **Rendu** : approche conseillée à l'agent Carte = un shader de tuiles lisant une texture de données (un seul appel de dessin pour le terrain), bâtiments en sprites visibles seulement.
- **Textes** : un fichier `textes.fr.ts` par module plutôt qu'un fichier unique, pour respecter « un dossier, un propriétaire ».
- **Joaillier à deux modes** (gemmes ou diamants) via `BuildingDef.modes`.

## Mesures de performance

(à remplir)

## Décisions (suite, après les ajouts 8 à 13)

- **Armée refaite** (ajout 11) : soldats comptés (`Troops`), garnisons, missions, rapports, héros. L'ancien système de « groupes » a disparu des contrats.
- **Niveau d'armes choisi par le joueur** parmi ceux débloqués ; l'équipement est un entretien réservé par 100 soldats (et non plus une condition de débit libre), pour être cohérent avec « entretien en débits ».
- **Une mission = une garnison entière**. Plusieurs garnisons se sélectionnent ensemble ; elles attendent « sur place » l'ordre d'assaut, ce qui permet les attaques conjointes.
- **Remparts** : une enceinte reliée à un camp utilise sa garnison ; sinon on y poste par mission de renfort, rappel instantané.
- **Population** : formules de départ du commanditaire (400 + 8 P cases, 100 + 2 P soldats, 1 + ⌊√P / 3⌋ camps) dans `BalanceConfig.population`.
- **Routes** : niveau par case dans `GameState.roadLevel`, `BuildingStore.linked`, bonus dans `BalanceConfig.roadLevels`.
- **Direction artistique** (choix du commanditaire) : rendu peint, plus détaillé, dans l'esprit des jeux de stratégie médiévaux par navigateur, mais original (rien de copié). Même vue du dessus case par case. La première planche (aplats nets) a été validée puis remplacée par cette direction ; nouvelle planche à valider avant la production du catalogue.
- **Style de carte « carte illustrée »** (référence montrée par le commanditaire, dont on reprend les principes et rien d'autre) : pas de grille visible, régions de terrain aux bords organiques fondus, sol texturé et motifs semés (arbres, collines, pics) plus grands que la case, chemins sinueux, étiquettes de lieux avec pastille de niveau, barre de ressources compacte en haut et onglets en bas sur téléphone. Clés d'images `g.*` (sol) et `m.*` (motifs) ajoutées.
- **Bords de carte** : 1 à 3 côtés terrestres selon la graine (continuité pour un futur agrandissement de la carte). L'agrandissement lui-même n'est pas planifié dans les étapes actuelles ; `WorldData.size` et `genVersion` existent pour le permettre.
- **Niveaux de bâtiment** : 3 stades de structure par bâtiment (`b.<id>`, `@2`, `@3`).
- **Ordre de livraison** (choix du commanditaire) : d'abord le beau (toutes les images et le catalogue publiés et validés), ensuite le jouable dans l'ordre prévu. La carte et la simulation avancent en parallèle sans attendre.
- **Durée visée** d'une partie complète : 15 à 25 heures à vitesse normale, réglages par défaut.
- **Héros** : le joueur choisit seulement le nom de son roi et de son royaume à l'écran de nouvelle partie (nom proposé par défaut).

## Publications

- **v0.1.0** (commit 05b62fc) : visionneuse de carte (générateur + rendu, test de charge `?perf`), catalogue (`catalogue.html`, 117 images sur 348), planche de style peinte (`planche.html`). Vérifié sur copie propre (tsc, build, 83 tests) et sur le site en ligne (3 pages, aucune erreur de console en profil téléphone). Performance sur vrai téléphone : à mesurer par le commanditaire.
- **5 niveaux de bâtiment** (demande du commanditaire) : 3 de base + 2 par la recherche, 5 stades d'image. Château, camp et remparts restent à 3 (leurs règles ont 3 niveaux).
- **v0.1.1** (commit 76340b4) : catalogue complet (831 images, aucun « À venir », 5 niveaux par bâtiment), planche complète. 141 tests. Vérifié en ligne.
- **v0.1.2** (commit 70cf02b) : carte en rendu peint (sols fondus, motifs semés, rivières en rubans, décors), chargement des images par lots. 179 tests. Vérifié en ligne en profil téléphone. Coût JS ~0,5 ms par image ; cadence réelle sur téléphone toujours à mesurer.

## Simulation phase 3 (livrée, commitée)
- Armée, garnisons, formation, entretien, missions, espionnage, rapports, héros, raids, soumission, Ères, Souverain du monde. 225 tests. Robot : couronnement atteint sur 3 mondes (1, 8 et 20 capitales), avec batailles (résolveur simple) et sans aucune bataille.
- À faire : brancher `src/battle` (deps.battle), reporter dans `BalanceConfig` les constantes restées dans le code (expérience du héros, délais et chances de raid, or et Autorité des lieux soumis, délai entre Ères), et rééquilibrer « se battre » contre « payer » (soldat trop bon marché en fin de partie).
- **v0.2.0** (commit f73edc2) : PREMIÈRE VERSION JOUABLE. Le jeu à l'adresse principale ; pages `carte.html`, `catalogue.html`, `planche.html`, `bataille.html`, `son.html`. 297 tests. Vérifié en ligne en profil téléphone : écran titre, Jouer, partie lancée, les 5 autres pages, aucune erreur de console. Armée encore grisée dans l'interface.
- **v0.3.0** (commit e0b5bb7) : armée complète dans l'interface, batailles en jeu, raids, couronnement, Ères ; corrections de bataille et de carte incluses. 311 tests. Vérifié en ligne (titre, partie lancée, 5 autres pages, aucune erreur). Parcours automatiques : base et guerre, téléphone et PC. Jamais joués par les tests : pillage, renfort, traversée par mer en mission, équipement du héros, Ère achevée, Souverain du monde. Équilibrage (étape 6) en cours par le robot.

## PAUSE demandée par le commanditaire (après la v0.3.0)

Tous les agents sont arrêtés. État au moment de la pause :
- **En ligne et vérifié** : v0.3.0 (`main` = e0b5bb7).
- **Commité sur la branche de travail, non publié** : niveau d'armes ennemi dans les rapports (8e0b741, testé).
- **Travail interrompu, commité tel quel pour ne rien perdre, NON VÉRIFIÉ, à ne pas publier sans reprise** (commit « PAUSE ») :
  - `tests/robot/` et les nombres modifiés dans `src/data/` (balance, bateaux, bâtiments, rangs, recherches, textes) : robot d'équilibrage arrêté en cours d'itérations. Ses rapports partiels sont dans le scratchpad (non durable).
  - `src/battle/rendu.ts`, `src/battle/textes.fr.ts`, `tests/battle-parcours.mjs` : tutoiement et cadrage de la cavalerie, en cours.
- **Pour reprendre** : relancer l'agent Équilibrage (mandat de l'étape 6 : robot sans triche, 10+ cartes, 15 à 25 h, achat possible toutes les 30 s la première heure, carte entière possédable) et l'agent Batailles (tutoiement, cadrage) ; puis vérifier sur copie propre (tsc, build, tests, parcours) avant toute publication.
- **Reste à faire ensuite** : étape 5 (tutoriel complet, finitions, écoute du son par le commanditaire), mesures de performance sur vrai téléphone, README, critères de fin du mandat.
