// Palette d'enluminure : parchemin, ocres, verts profonds, bleus francs.

/** Contour commun à tout ce qui se pose sur la carte. */
export const ENCRE = '#2a1a10';

/** Couleurs des dessins : une faute de nom se voit à la compilation. */
export const C = {
  or: '#e8b93c', orClair: '#ffe08a', orSombre: '#b07d1c',
  parchemin: '#f0dfb4', parcheminSombre: '#d5b981', terre: '#c49a62',
  azur: '#2c62b8', azurClair: '#5b93e0', gueules: '#b92f28', gueulesClair: '#e0594a',
  sinople: '#2f7a3e', pourpre: '#6d3b8f', tuile: '#c4512d', tuileSombre: '#96381f',
  chaume: '#dba83f', chaumeSombre: '#b07f27',
  bois: '#9a6233', boisClair: '#dca763', boisSombre: '#6b4022',
  pierre: '#cbc6ba', pierreClair: '#e6e2d6', pierreSombre: '#8f8a84',
  acier: '#c3ced8', acierSombre: '#8493a3', peau: '#eebc8c', blanc: '#fbf5e4',
  eau: '#4a9fd6', eauClair: '#a5dcf3', celeste: '#8f6bff', celesteClair: '#d3c4ff',
} as const;

/** Palette nommée, exposée à l'interface. 'fond', 'or' et 'texte' sont des clés stables. */
export const PALETTE: Record<string, string> = {
  fond: '#2b2118',
  texte: '#f3e6c8',
  encre: ENCRE,
  ...C,
  succes: '#4f9d45',
  alerte: '#d9822b',
  danger: '#c63a2e',
};

export const TERRAIN_NOMS = [
  'Mer', 'Côte', 'Lac', 'Rivière', 'Plaine', 'Prairie', 'Forêt', 'Colline', 'Montagne', 'Marais', 'Fleuve',
] as const;

/** Couleur plate par terrain (index = Terrain) : fond de la tuile, zoom éloigné, mini-carte. */
export const TERRAIN_COULEURS = [
  0x1d4a80, // mer : bleu profond
  0xf0dca4, // côte : sable
  0x2c97aa, // lac : bleu canard
  0x7cc6ec, // rivière : bleu clair
  0xd9d673, // plaine : vert-jaune clair
  0x86c257, // prairie : vert tendre
  0x2f6a35, // forêt : vert sombre
  0xb87c42, // colline : ocre-brun
  0x9a9ba4, // montagne : gris roche
  0x6c7a5e, // marais : vert-gris terne
  0x3b84d0, // fleuve : bleu franc
] as const;

/** 20 royaumes rivaux, teintes et clartés bien écartées ; le joueur est en or. */
export const ROYAUME_COULEURS = [
  0xc8281e, 0x7b2fa8, 0x1f4fc4, 0x0f8f7a, 0xf07818, 0xe85aa8, 0x3a2a78, 0x6ed0e8, 0x7a1430, 0x9ad628,
  0x5c3a1c, 0xb8a0f0, 0x145c28, 0xf4a08c, 0x303840, 0xf4f0e4, 0x8c8a20, 0x4c88f0, 0xc010c8, 0x8a9aa8,
] as const;
export const JOUEUR_COULEUR = 0xe8b93c;

export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
