/** Textes de la visionneuse de carte. */
export const TEXTES = {
  titre: 'Le Jeune Roi',
  sousTitre: 'Visionneuse de carte',
  graine: 'Graine',
  nouvelleCarte: 'Nouvelle carte',
  testCharge: 'Test de charge',
  testEnCours: 'Mesure en cours…',
  fermer: 'Fermer',
  ips: 'img/s',
  generation: 'Le pays prend forme…',
  images: 'Préparation des images…',
  etapes: {
    relief: 'Relief et océans',
    rivieres: 'Lacs et rivières',
    biomes: 'Forêts et prairies',
    gisements: 'Gisements',
    lieux: 'Villages, camps et capitales',
    verification: 'Vérification des chemins',
  } as Record<string, string>,
  mondeFactice: 'monde factice',
  erreur: 'La carte n’a pas pu s’afficher.',
  resultat: 'Résultat du test',
  conditions: (cases: number, batiments: number) =>
    `${cases.toLocaleString('fr-CA')} cases possédées, ${batiments.toLocaleString('fr-CA')} bâtiments`,
  niveaux: { loin: 'Carte entière', moyen: 'Vue moyenne', pres: 'Vue rapprochée' },
  ligne: (nom: string, fps: number, js: number, appels: number) =>
    `${nom} : ${fps.toFixed(0)} img/s, ${js.toFixed(2)} ms de calcul, ${appels} dessins`,
  ecran: (l: number, h: number, dpr: number) => `Écran ${l} × ${h}, densité ${dpr.toFixed(1)}`,
  /** Index = SiteKind. */
  lieux: ['Village', 'Camp de bandits', 'Fort', 'Capitale', 'Lieu légendaire', 'Trésor', 'Cratère'],
  miniCarte: 'Mini-carte : toucher pour s’y rendre',
};
