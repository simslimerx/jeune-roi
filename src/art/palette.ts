// Palette d'enluminure : parchemin, ocres, verts profonds, bleus francs.

/** Contour commun à tout ce qui se pose sur la carte. */
export const ENCRE = '#2a1a10';

/** Couleurs des dessins : une faute de nom se voit à la compilation. */
export const C = {
  or: '#dba638', orClair: '#ffe08a', orSombre: '#9c6c1c',
  parchemin: '#ecd9ac', parcheminSombre: '#cdb07a', terre: '#b08b5c',
  azur: '#34609c', azurClair: '#6b97cf', gueules: '#a83a2c', gueulesClair: '#cf6450',
  sinople: '#47763f', pourpre: '#6a4480', tuile: '#b3563a', tuileSombre: '#84382a',
  chaume: '#c9a04e', chaumeSombre: '#94702f',
  bois: '#8a5f39', boisClair: '#bf925a', boisSombre: '#5a3b22',
  pierre: '#b5ae9f', pierreClair: '#d2cab6', pierreSombre: '#7f7a74',
  ardoise: '#4b6a92', acier: '#aebac6', acierSombre: '#6f7f90', peau: '#e2b083', blanc: '#f3ead2',
  eau: '#3f8bb0', eauClair: '#bfe3ea', celeste: '#8a6cf0', celesteClair: '#d3c4ff',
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
  0x23527e, // mer : bleu profond
  0xe4d09c, // côte : sable
  0x3a93a3, // lac : bleu canard
  0x85c4e0, // rivière : bleu clair
  0xccc566, // plaine : vert-jaune clair
  0x86b355, // prairie : vert tendre
  0x3c6839, // forêt : vert sombre
  0xa87f4c, // colline : brun sec
  0x98978f, // montagne : gris-vert rocheux
  0x67735a, // marais : vert-gris terne
  0x4488c6, // fleuve : bleu franc
] as const;

/** 20 royaumes rivaux, teintes et clartés bien écartées ; le joueur est en or. */
export const ROYAUME_COULEURS = [
  0xc8281e, 0x7b2fa8, 0x1f4fc4, 0x0f8f7a, 0xf07818, 0xe85aa8, 0x3a2a78, 0x6ed0e8, 0x7a1430, 0x9ad628,
  0x5c3a1c, 0xb8a0f0, 0x145c28, 0xf4a08c, 0x303840, 0xf4f0e4, 0x8c8a20, 0x4c88f0, 0xc010c8, 0x8a9aa8,
] as const;
export const JOUEUR_COULEUR = 0xe8b93c;

export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
