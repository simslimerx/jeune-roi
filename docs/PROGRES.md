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

### Étape 1 : fondations (en cours)
- [x] `docs/CONCEPTION.md`, `src/contracts.ts` (avec navigation, 32 ressources, 7 niveaux d'armes, cratères)
- [ ] Carte : génération 700 × 700 + rendu fluide (agent Carte)
- [ ] Planche de style (agent Images)
- [ ] Données du jeu (agent Conception)
- [ ] Vérification PC + téléphone, publication

### Étapes 2 à 6 : à faire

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
