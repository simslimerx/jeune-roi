# Journal de progrès

Adresse du jeu : https://simslimerx.github.io/jeune-roi/
Branche de travail : `claude/wonderful-wozniak-kkotpj`, fusionnée dans `main` à chaque version vérifiée.

## Pour reprendre après une interruption

1. Relire `docs/MANDAT.md` (avec les 10 ajouts à la fin), `docs/CONCEPTION.md`, `src/contracts.ts`.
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
