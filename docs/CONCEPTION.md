# Le Jeune Roi : conception

Document de référence des règles. Les types exacts sont dans `src/contracts.ts`.
Le mandat du commanditaire est dans `docs/MANDAT.md` (avec ses ajouts à la fin) : en cas de doute, le mandat l'emporte.
Les nombres vivent dans `src/data/` et sont ajustés à l'étape d'équilibrage ; ce document fixe les règles, pas les valeurs.

## 1. Vision

Le joueur hérite d'un château au centre d'un pays de 700 × 700 cases. Il achète des cases voisines avec de l'or, y bâtit, compose ses chaînes de production et soumet les 8 capitales rivales. Trois plaisirs à protéger :

1. **Le royaume grandit sans arrêt.** Toujours un achat utile à portée (au moins un toutes les 30 secondes pendant la première heure).
2. **L'économie est un casse-tête de débits**, pas une attente de stocks.
3. **Rien ne se perd.** Pas d'épuisement, pas de destruction, pas de défaite définitive.

## 2. La carte

- 700 × 700 cases, index `i = y * 700 + x`. Générée d'un `WorldConfig` (graine + nombres de lieux), déterministe.
- **Réglages de nouvelle partie** (`WorldConfig`) : villages 50..800 (400), camps 0..200 (60), capitales 1..20 (8), graine aléatoire ou saisie. Préréglages Paisible, Normal, Conquérant. « Jouer » lance tout de suite avec les valeurs par défaut. Les réglages sont enregistrés dans la sauvegarde et ne changent plus. Le générateur respecte ces nombres, répartit bien les lieux (espacement adapté à la densité, rayon de garde des capitales réduit quand elles sont nombreuses) et garantit que chaque capitale est atteignable, même avec 20. Forts : 3 à 4 par capitale, entre 6 et 45.
- **Géographie voulue, lisible au zoom éloigné** : un grand continent irrégulier bordé d'océan sur une partie de son pourtour seulement (selon la graine, 1 à 3 côtés de la carte finissent par de la terre ou des montagnes, pour une belle continuité quand la carte sera agrandie), des côtes découpées (baies, caps), **des îles** (une dizaine de taille utile, dont 2 ou 3 grandes), des chaînes de montagnes allongées (pas des taches), des collines en piémont, de grandes forêts, des plaines et prairies en vastes ensembles, des marais dans les zones basses et humides, des lacs, des **rivières qui naissent en montagne et descendent jusqu'à la mer** en grossissant : petites rivières (`Riviere`, non navigables) puis fleuves (`Fleuve`, 2 à 3 cases de large, navigables) dans leur cours inférieur.
- Terrains (11) : Mer, Côte (plage : terre touchant la mer), Lac, Rivière, Fleuve, Plaine, Prairie, Forêt, Colline, Montagne, Marais.
- **Tout est achetable sauf la Mer.** Lacs, rivières et fleuves s'achètent (pêche, ponts).
- Gisements en grappes : fer, charbon, argile, sel, pierre, argent (montagne), pierres précieuses (montagne et colline), diamants (rares : montagne et certaines îles), fer céleste (uniquement la case d'un cratère).
- `landmass` : 0 mer, 1 continent du départ, 2+ îles. `waterBody` : plans d'eau navigables connexes (1 = la plus grande mer ; il peut y en avoir deux séparées, plus les lacs).
- Lieux (valeurs par défaut) : 400 villages abandonnés, 60 camps de bandits, ~30 forts, 8 capitales rivales, 20 lieux légendaires, ~15 trésors (surtout sur les îles), 5 à 8 cratères de météorite.
  - Camps, forts et capitales **gardent une zone** (disque de rayon `guardRadius`) : ses cases ne s'achètent pas tant que le lieu n'est pas soumis.
  - Au moins **une capitale sur une île** dès qu'il y en a 2 ou plus (au plus 1 sur 5). Avec une seule capitale, cette règle ne s'applique pas : elle est sur le continent. Les autres réparties sur le continent, à bonne distance du départ et les unes des autres.
  - Cratères : loin du départ, dans une zone gardée ou sur une île reculée ; **au moins 3 atteignables**.
  - Aucun lieu gardé à moins de 30 cases du départ ; un premier camp facile entre 35 et 55 cases.
- **Départ** près du centre du continent, sur une plaine. Dans un rayon de 25 cases : forêt, plaine, prairie, colline, eau douce ou mer. Montagne à moins de 60 cases.
- **Vérification de jouabilité** (sinon nouvelle tentative avec une graine dérivée) :
  - chaque capitale, et au moins 3 cratères, sont atteignables depuis le départ **par terre** (cases non-Mer contiguës, les zones gardées comptent comme franchissables puisqu'on peut les soumettre) **ou par mer** (une côte du continent du départ et une côte de l'île touchent le même plan d'eau navigable) ;
  - chaque gisement nécessaire (fer, charbon, argile, sel, pierre, argent, gemmes, diamants) existe en quantité minimale sur le continent du départ ou sur une île atteignable ;
  - le continent du départ fait au moins 55 % de la carte ; la terre totale entre 62 % et 80 %.
- Brouillard : tout est caché sauf dans `fogRadius` cases autour des cases possédées. Un lieu révélé passe à l'état « vu ».

## 3. L'expansion

- On achète une case si elle **touche** (4 voisins) une case possédée, ou si elle est la **tête de pont** d'une route maritime ouverte (voir §8), qu'elle n'est pas de la Mer et n'est pas dans une zone gardée non soumise.
- `prix = base(terrain) × (1 + (dist / tileDistScale) ^ tileDistPow) × (1 − rabais d'Autorité) × multiplicateurs`. `dist` = distance euclidienne au château. Le prix **ne dépend pas** du nombre de cases possédées.
- **Conditions de région** : au-delà de certaines distances (`regionGates`), il faut un débit **libre** donné (« 40 planches/min libres »). Condition non consommée.
- **Achat en lot** : clic (1 case), zone glissée (rectangle), pinceau de taille réglable, « acheter tout ce que je peux ici ». Le devis (`quoteTiles`) ordonne les cases pour que chacune touche le territoire ou une case précédente, écarte les refusées avec leur raison, et donne le prix total **avant** confirmation.
- **Autorité** : château, tour, église, manoir (et lieux soumis) rayonnent dans un rayon. L'Autorité d'une case (0..100) baisse son prix (jusqu'à `authorityMaxDiscount`). Le score d'Autorité total fait monter le rang.
- **Routes : elles relient tout le royaume.** Le réseau relie château, villages, bâtiments, entrepôts, camps, forteresses, portes de rempart et ports, et se prolonge par les routes maritimes.
  - Un bâtiment de production **relié** (route reliée au château sur une des 4 cases voisines) produit plus (`roadLevels[n].prodBonus`). Sans route il tourne à son rythme de base : le début de partie n'est jamais bloqué.
  - Un village rallié relié rapporte de l'or et grandit : hameau, village, bourg, ville, cité. Un camp relié envoie ses troupes plus vite (étape 4).
  - **3 niveaux** : chemin de terre, route de pierre, voie royale. Ponts sur les rivières, grands ponts sur les fleuves.
  - **Pose au doigt** : tracer en glissant, ou toucher un départ et une arrivée pour un tracé automatique (`routeRoad`) ; prix affiché avant de confirmer ; raccords automatiques.
  - Bouton **Relier tout** (`proposeLinks`) : routes manquantes et leur coût ; un filtre montre ce qui n'est pas relié (`unlinked`).
  - Charrettes et marcheurs décoratifs sur les routes.
  - Calcul rapide avec 5 000 bâtiments : connexité recalculée seulement quand une route ou un bâtiment change (parcours depuis le château), jamais à chaque image.
- Impôt : chaque case possédée rapporte un petit or/min selon son terrain.
- **Peu de villages, économie jouable quand même** : l'or de chaque village est multiplié par `clamp((400 / villages)^0.5, 0.7, 2.5)`, et l'impôt des cases et les marchés suffisent à progresser sans village. Les conditions de rang en villages sont plafonnées à 60 % des villages de la carte ; celles en capitales sont une part (`needCapitalShare`) du nombre choisi.

## 3 bis. Taille du royaume : la Population

- Chaque bâtiment apporte de la **Population** selon son type et son niveau (environ 10 en moyenne), avec un petit bonus de variété (types distincts).
- La Population compte pour le rang et fixe ce que le royaume peut soutenir. Formules de départ (dans `src/data`, ajustables à l'équilibrage) :
  - cases max = 400 + 8 × Population
  - soldats max = 100 + 2 × Population
  - camps max = 1 + ⌊√Population / 3⌋ (garnisons : 1 par camp, 3 par forteresse)
- Repères : 100 → 1 200 cases, 300 soldats, 4 camps ; 1 000 → 8 400, 2 100, 11 ; 10 000 → 80 400, 20 100, 34 ; 50 000 → 400 400, 100 100, 75 (toute la terre avec environ 5 000 bâtiments).
- Affiché clairement (« 840 / 1 000 cases »). On peut toujours l'augmenter en bâtissant ou en améliorant : jamais de blocage, posséder toute la carte reste possible. Si la Population baisse (démolition), on garde cases, camps et soldats mais on ne peut plus en ajouter au-dessus du maximum.
- Le robot vérifie que ces plafonds ne gênent pas les achats pendant la première heure et que la carte entière peut être possédée.
- Population à l'étape 2 ; forteresses à l'étape 4.

## 4. Les débits

- **L'or est le seul stock**, sans plafond. Les **32 ressources** sont des débits par minute.
- Chaque bâtiment produit et/ou réserve des débits. Pour chaque ressource : `produit`, `utilisé`, `libre = produit − utilisé`.
- **Pénurie** : si `utilisé > produit`, `ratio = produit / utilisé`, et tous les consommateurs de cette ressource tournent à ce ratio (leurs sorties, or compris, baissent d'autant, ce qui peut se propager). Rien n'est détruit. L'interface nomme la ressource en cause et les bâtiments ralentis. L'Autorité, elle, ne baisse pas.
- **Le libre sert de condition** : conditions de région, taille de l'armée, niveaux d'armes, cavalerie, bonus de luxe regardent le débit libre sans le consommer. Garder du libre a donc toujours un intérêt.
- Bâtiments 1 case, niveaux 1..n (production et réservation × niveau). Construire et améliorer coûte de l'or ; démolir rembourse une part et libère les débits.
- **Voisinage** : un bâtiment gagne un bonus par voisin compatible (tags) dans un petit rayon, plafonné. Un gisement sous la case multiplie la production (ou est exigé : mine de diamants, cratère).
- Multiplicateur local d'un bâtiment = gisement × voisinage × recettes locales × malus de raid. Les effets globaux (recherches, recettes de royaume) s'appliquent par type de bâtiment. Les totaux sont tenus à jour à chaque changement, jamais recalculés en parcourant la carte à chaque image.

### Les 32 ressources

| Catégorie | Ressources |
|---|---|
| Vivres | blé, houblon, poisson, miel, farine, pain, bière, vivres salés |
| Matériaux | bois, pierre, argile, planches, briques |
| Métaux | minerai de fer, charbon, fer, acier, argent, acier de Damas, fer céleste |
| Artisanat | laine, étoffe, cuir, sel, outils, chevaux |
| Luxe | vin, pierres précieuses, diamants, bijoux |
| Guerre | armes en bois, armes |

Chaînes : bois → planches ; argile + charbon → briques ; blé → farine → pain ; houblon + blé → bière ; laine → étoffe ; poisson + sel → vivres salés ; minerai + charbon → fer ; fer + planches → outils ; fer + charbon → armes ; planches → armes en bois (atelier, peu coûteux) ; fer + charbon → acier (aciérie) ; acier + argent → acier de Damas (forge royale) ; gemmes + argent → bijoux, ou diamants + argent → bijoux avec un meilleur rendement (joaillier, deux modes) ; blé → chevaux (écurie, prairie) ; cuir par élevage et tannerie en prairie ; vin par vignoble sur colline ; miel par rucher en forêt ou prairie (bonus aux fermes voisines) ; fer céleste par l'extracteur posé sur un cratère, débit très faible.

Débits libres à effet permanent (`flowBonuses`) : bijoux → or et Autorité ; vin → or des villes et cités ; chevaux → or des routes terrestres ; armes en bois → garnisons plus efficaces contre les raids.

Déblocage étalé sur les 7 rangs (proposition, à affiner par la Conception) :

| Rang | Nouvelles ressources |
|---|---|
| 0 Hameau | bois, pierre, blé, planches |
| 1 Village | poisson, laine, farine, pain, miel, armes en bois |
| 2 Bourg | argile, charbon, briques, houblon, bière, étoffe, cuir |
| 3 Comté | sel, vivres salés, minerai, fer, outils, armes, chevaux |
| 4 Duché | acier, argent, vin, gemmes |
| 5 Royaume | diamants, bijoux, acier de Damas |
| 6 Couronne | fer céleste |

## 5. Entrepôts et recettes

- Un entrepôt reçoit **2 à 4 ressources** (3 puis 4 par recherche) et réserve `warehouseFlowPerSlot × niveau` de chacune.
- L'ensemble (sans ordre) correspond ou non à une **recette**. Au moins 45 recettes, dont une bonne part à découvrir. Portée `rayon` (autour de l'entrepôt) ou `royaume`.
- **Pas de cumul** : une même recette ne compte qu'une fois par zone (rayon) ou une fois en tout (royaume). L'interface le dit.
- Sans recette : petit bonus générique local, jamais rien.
- Le **livre des recettes** garde les découvertes et affiche pour les autres un indice (nombre de ressources, une ressource révélée, une phrase).
- Exemples imposés : Festin (pain + bière), Grand chantier (planches + pierre + outils), Campagne militaire (armes + vivres salés + étoffe), Foire (laine + sel), Haut fourneau (briques + fer + charbon), Banquet royal (vin + miel + pain), Chevalerie (chevaux + cuir + armes), Milice (armes en bois + pain + laine). Prévoir des recettes avec chacune des ressources tardives.

## 6. Batailles

- Trois cas : lieu gardé (camp, fort, capitale), raid, siège de capitale. **Toujours évitable** : soumission contre beaucoup d'or (`bribeCost`), ou garnison pour les raids.
- Atteindre un lieu gardé : on y **envoie une mission** depuis un camp (trajet par terre, ou par mer avec un navire de guerre). On n'envoie jamais de troupes pour prendre des cases ordinaires : elles s'achètent. La soumission contre de l'or exige seulement que le royaume touche la zone ou qu'un port soit à portée.
- À la soumission : la zone se libère, la case du lieu nous revient (tête de pont), butin en or, bonus d'Autorité. Une capitale soumise devient une cité vassale (or, Autorité). **Toutes les capitales de la partie** soumises (`capitalsTotal`, 1 à 20) = couronnement, puis jeu libre.
- **Armée : de vrais soldats** (dans l'esprit des jeux de gestion médiévaux, sans rien en copier). Voir §6 ter.
- **7 niveaux d'armes** : 1 bois, 2 fer, 3 cuir, 4 acier, 5 argent, 6 acier de Damas, 7 fer céleste. Le joueur choisit le niveau de son armée parmi ceux qu'il a débloqués par la recherche (le bois l'est d'office) ; toute l'armée **réserve** alors l'équipement correspondant par 100 soldats. Chaque niveau renforce les unités et change leur apparence ; le 7 exige la Forge céleste, ajoute l'éclat céleste et des unités légèrement lumineuses. **Le niveau 7 est facultatif.**
- Au niveau bois, l'armée vit de pain et d'armes en bois seulement (lanciers, archers, éclaireurs) : assez pour les camps de bandits faciles. Ensuite les armes en bois restent utiles : garnisons contre les raids (`flowBonuses` 'garnison') et recettes (Milice).
- Bataille : temps réel avec pause active, petite carte séparée, 2 à 5 minutes, **ou calcul automatique au choix**, avec une estimation des chances avant de partir. Chaque garnison participante arrive en formations, une par type de soldat. On commande toute une garnison d'un toucher, ou une formation à la fois. **Aucune limite fixe** de groupes dans les règles ; seul le nombre de figurines dessinées est borné pour rester fluide. 6 unités : lanciers (battent la cavalerie), épéistes (battent les lanciers), archers (distance, fragiles), éclaireurs (espions, rapides, faibles), cavaliers (rapides, battent archers et engins), engins de siège (battent les murs, lents). 3 ordres : charge, volée de flèches, repli. Pas de combat naval.
- `autoResolve` : résolution instantanée déterministe (calcul automatique, garnison, robot, triche). `estimate` : chances avant de partir.
- **Raids** : aucun pendant la première heure de **temps réel** de jeu. Intervalle en temps réel (jamais accéléré par la triche). Un raid perdu ne coûte ni case ni bâtiment : baisse de production locale et temporaire. Tours et garnisons les rendent rares. Les rivaux ne reprennent jamais rien.

## 6 ter. Soldats, camps, garnisons, missions, héros

- **Formation** : un nombre précis de soldats, formés en file d'attente dans la caserne (lanciers, épéistes), le camp de tir (archers, éclaireurs), l'écurie de guerre (cavaliers), l'atelier de siège (engins). Quelques secondes par soldat, quelques minutes par lot, jamais des heures. Payée en or.
- **Entretien** en débits réservés par 100 soldats : pain pour tous, vivres salés à partir du niveau fer, chevaux pour les cavaliers, plus l'équipement du niveau d'armes. Si l'entretien manque, l'armée est **moins efficace** (plancher `armyMinEfficiency`) ; personne ne déserte.
- **Camps militaires** : bâtis sur nos cases. Niveaux : campement, camp fortifié, **forteresse**. Un camp loge **1 garnison** ; la forteresse en loge **3**, est plus solide, protège un plus grand rayon et donne plus d'Autorité. Le château est le premier camp et évolue de la même façon. Les garnisons présentes protègent les environs contre les raids. Les remparts reliés à un camp utilisent sa garnison.
- **Garnison** : une troupe distincte, nommée, avec sa composition ; elle part en mission d'un bloc ou reste défendre.
- **Aucun plafond fixe** (ni 12 ni autre) sur les garnisons, groupes ou camps : tout dépend de la taille du royaume (§3 bis). L'entretien en pain et en armes reste la vraie limite la plupart du temps.
- **Missions** depuis une ou plusieurs garnisons (sélection multiple, même ordre à plusieurs) : attaquer, piller, espionner, renforcer un camp ou un rempart. Trajet visible sur la carte ; durée selon la distance et la troupe la plus lente ; les routes accélèrent (camp relié, niveau de route) ; rappel possible. Plusieurs camps peuvent viser la même cible : les troupes arrivées attendent sur place l'ordre d'assaut. Par mer, un navire de guerre transporte selon sa capacité.
- **Place d'armes** : un écran simple sur téléphone listant toutes les garnisons par camp (tri, noms, sélection multiple), celles en route, les blessés, les formations, et d'où on lance les missions.
- **Pertes** : une part des soldats perdus meurt, l'autre est blessée et guérit avec le temps à l'**infirmerie**. Une défaite ne coûte jamais ni case ni bâtiment.
- **Espionnage et rapports** : les éclaireurs révèlent la défense d'un lieu (`SiteIntel`) et précisent l'estimation ; chaque combat produit un rapport (pertes, butin, résultat).
- **Héros** : le jeune roi accompagne une garnison, gagne de l'expérience et des niveaux, trouve des objets (arme, armure, monture, talisman). Blessé, il guérit ; il ne meurt jamais.
- Rien n'avance jeu fermé. La triche accélère formation, trajets et guérison (tout est en temps de jeu). Raids légers et soumission contre de l'or inchangés.
- Construit à l'étape 4.

## 6 bis. Remparts

- Trois bâtiments militaires d'une case : **rempart** (segment), **porte** (laisse passer une route ; compte comme une route) et **tour de rempart** (coins). Posés en **traçant une ligne au doigt** (`quoteWall` / `buildWall`) ; les segments voisins se raccordent tout seuls (droit, coin, extrémité, té) ; tracer sur une route pose une porte.
- **3 niveaux** : palissade en bois (planches, dès le rang Village), mur de pierre (pierre), muraille fortifiée (pierre + briques + fer). Définis par `BuildingDef.levelDefs`.
- Les éléments reliés forment une **enceinte** gérée d'un seul panneau (toucher n'importe quel élément l'ouvre). Places de troupes selon la longueur, les tours et le niveau.
- Une enceinte **reliée à un camp** (camp à l'intérieur ou tout proche) utilise d'office sa garnison. Sinon on y **poste** des lanciers, archers ou épéistes par une mission de renfort ; ils reviennent instantanément et gratuitement au rappel. Les défenseurs se voient sur le mur.
- **Effets** : une zone protégée (intérieur d'une enceinte fermée, ou cases proches d'un rempart garni) subit moins de raids ; la garnison règle seule les petits raids. Si le joueur dirige la défense, le rempart apparaît dans la bataille avec les troupes en place, et les archers y gagnent portée et protection (`BattleSetup.rampart`).
- Une enceinte **fermée** autour du château ou d'un village donne un bonus d'Autorité.
- Facultatifs, jamais détruits : un mur « enfoncé » en bataille est intact après.
- Pose à l'étape 3 ; troupes et défense à l'étape 4.

## 7. Progression

- 7 rangs : Hameau, Village, Bourg, Comté, Duché, Royaume, Couronne. Conditions : score d'Autorité, cases, villages reliés, capitales. La promotion est automatique.
- Au moins 130 améliorations en 5 branches (agriculture, industrie, commerce, autorité, armée), achetées en or, effet immédiat. Privilégier celles qui changent la façon de jouer : pinceau plus grand, achat automatique d'une zone, niveaux de bâtiment, 3e et 4e case d'entrepôt, bateaux, niveaux d'armes, unités, ordres.
- Objectifs courts : les 3 prochains toujours visibles, récompense en or.

## 7 bis. Après la victoire : les Ères

- Au couronnement, le joueur garde tout et choisit **Continuer à régner** ou **Nouvelle partie**.
- Tant qu'il reste des terres libres, de nouveaux rivaux peuvent apparaître par vagues, les **Ères** : seigneurs rebelles, envahisseurs venus de la mer, royaumes lointains. Chaque Ère a une annonce et un court récit, ajoute 1 à 5 capitales (avec quelques forts et camps) selon la place, sans jamais dépasser **20 capitales rivales actives**.
- Placement (`EraSpawner`, dans `src/map/gen`) : jamais sur une case possédée ni collé au royaume, zones gardées sans chevauchement, toujours atteignable par terre ou par mer.
- Les rivaux ne reprennent jamais de territoire ; seuls les raids légers s'appliquent.
- Chaque Ère est plus difficile (tier, niveau d'armes ennemi) et donne une **récompense durable** quand toutes ses capitales sont soumises : titre, relique ou bonus de royaume.
- Modes : `manuel` (le joueur déclenche l'Ère suivante quand il est prêt), `auto` (elle arrive seule un moment après la précédente), `paix` (désactivées, on bâtit tranquille).
- **Souverain du monde** : quand toute la terre conquérable (tout sauf la Mer) est possédée, victoire ultime avec un bilan de la partie (`GameSummary`). On peut encore continuer.
- Les lieux ajoutés sont inscrits dans `world.sites` en cours de partie (événement `sitesAdded`) et enregistrés dans la sauvegarde. Construit à l'étape 5.

## 8. Navigation

- Bâtiments maritimes, posés sur une case de terre possédée touchant une eau **navigable** (Mer, Lac, Fleuve) :
  - **Port** : extrémité des routes maritimes ; `routesPerPortLevel × niveau` routes.
  - **Chantier naval** : débloque navire marchand et navire de guerre, puis les niveaux de bateau.
  - **Phare** : portée et capacité des routes des ports proches.
- **Route maritime** : d'un port vers un autre port, ou vers une case de terre **découverte** au bord du même plan d'eau (tête de pont). Le trajet se calcule sur l'eau navigable ; sa longueur doit tenir dans la portée du bateau. Coût en or selon bateau et longueur.
  - Une tête de pont rend sa case achetable : on colonise ensuite case par case.
  - **Capacité** : la production d'une masse de terre autre que celle du château ne rejoint l'économie qu'à hauteur de la capacité totale des routes qui la desservent. Au-delà, ses producteurs tournent au ratio `capacité / production` (affiché : « capacité maritime saturée »).
  - **Commerce** : chaque route rapporte de l'or selon sa longueur, son bateau et son niveau.
  - Les routes terrestres se prolongent par les routes maritimes pour relier les villages des îles.
- **Bateaux** (3 types, niveaux 1 à 3) : barque (courte portée, petite capacité, disponible tôt), navire marchand (grande capacité, or), navire de guerre (transporte l'armée, capacité moyenne).
- Les bateaux se voient sur l'eau le long des routes (décor, sans effet sur la simulation).
- Étape 3 : ports, routes, commerce, colonisation. Étape 4 : débarquement de l'armée.

## 9. Temps, sauvegarde, triche

- Vitesse x1 et pause. Onglet caché ou jeu fermé = pause, aucun gain hors ligne.
- `advance(gameDt, realDt)` : les gains valent débit × temps, découpés aux événements (croissance de village, fin de raid, rétablissement). Un pas de 100 s donne le même résultat que 100 pas de 1 s.
- Sauvegarde = graine + modifications (cases en RLE, routes, bâtiments, lieux, recherches, routes maritimes, or, temps). Automatique, plusieurs parties, export et import en fichier. Un numéro de version et `migrateSave` : une mise à jour ne perd jamais une partie.
- Triche (Options, avec confirmation, marque définitive) : x5, x20, x100, ajouter de l'or, or infini, tout débloquer, révéler la carte, victoire automatique, couper les raids. Vitesse x1 forcée en bataille.

## 10. Technique

- TypeScript, Vite (`base: '/jeune-roi/'`), PixiJS v8 en WebGL. Site statique sur GitHub Pages, installable (PWA).
- Données des cases en tableaux typés. Simulation pure dans `src/sim/` (testable sous Node). Génération dans un Web Worker avec progression.
- Rendu : seul le visible est dessiné, version simplifiée (couleurs plates) au zoom éloigné, mise à jour par rectangles modifiés.
- Cibles : 60 images/s sur PC, 30 sur téléphone moyen avec 100 000 cases possédées et 5 000 bâtiments ; génération en moins de 10 s.
- Textes en français, hors du code : chaque module garde les siens dans un fichier `textes.fr.ts` (`src/data/textes.fr.ts` pour le contenu du jeu, `src/ui/textes.fr.ts` pour l'interface).
- Clés d'images : voir `ArtApi` dans les contrats.

## 11. Catalogue illustré

- Page autonome `catalogue.html` (publiée à `/jeune-roi/catalogue.html`) et même contenu dans le jeu comme aide. Code dans `src/catalogue/`.
- Montre avec leur vraie image : les 32 ressources, tous les bâtiments et leurs niveaux, les terrains, les 5 stades de village, les bateaux, les soldats et les 7 niveaux d'armes, les remparts (3 niveaux, porte, tour).
- Chaque fiche : nom, courte description, rang de déblocage, coût, production et réservation par minute, où construire, liens « fabriqué avec » et « sert à » vers les fiches reliées.
- Filtres par catégorie et recherche, lisible au doigt sur téléphone (zones de 44 px).
- **Lit `src/data` et `src/art` directement**, rien n'est recopié à la main. Une image absente (`ART.svg(clé) === ''`) est marquée « À venir ».
- Dans le jeu, les recettes d'entrepôt non découvertes ne sont pas révélées (indice seulement). La page publique ne montre que les recettes connues d'avance et les indices des autres.
- API : `mountCatalogue(container, { discoveredRecipes?: string[], rank?: Rank })`.
