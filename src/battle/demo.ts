/** Page de démonstration : quelques batailles types, sans la partie. `?s=fort` en lance une directement. */
import { Terrain, UNIT_IDS } from '../contracts';
import type { BattleArmy, BattleResult, BattleSetup, Effect, Troops } from '../contracts';
import { DATA } from '../data';
import { BATTLE, OPTIONS_BATAILLE } from './index';
import { TB } from './textes.fr';

const armee = (name: string, troops: Troops, hero = false, i = 0): BattleArmy => ({ garrisonId: i, campId: i, name, troops, hero });
const ennemi = (name: string, troops: Troops): BattleArmy => ({ garrisonId: -1, campId: -1, name, troops, hero: false });
const garde = (genre: 'camp' | 'fort' | 'capitale' | 'raid', tier: number): Troops => {
  const g = DATA.balance.siteGarrison[genre];
  return g.mix.map((m) => Math.round(m * g.base * tier ** g.pow));
};
const murs = (genre: 'fort' | 'capitale', tier: number): number => Math.round(DATA.balance.siteGarrison[genre].walls * tier ** DATA.balance.siteWallsTierPow);
const roi: Effect[] = [{ kind: 'unitStat', unit: '*', stat: 'attaque', value: 0.2 }, { kind: 'unitStat', unit: '*', stat: 'pv', value: 0.2 }];
const base: Omit<BattleSetup, 'kind' | 'player' | 'enemy'> = {
  seed: 7, terrain: Terrain.Plaine, tier: 1, walls: 0, playerWeaponTier: 1, enemyWeaponTier: 1, playerEfficiency: 1, landing: false,
  playerEffects: [], heroEffects: [], orders: ['charge', 'volee', 'repli'], pillage: false, autoWin: true, siteId: 0, rampart: null, intel: true, wallLevel: 0,
};

export const SCENARIOS: Record<string, BattleSetup> = {
  camp: { ...base, kind: 'camp', terrain: Terrain.Foret, player: [armee('Garde du château', [15, 0, 15, 0, 0, 0])], enemy: ennemi('Camp de la Combe', garde('camp', 1)) },
  fort: { ...base, kind: 'fort', terrain: Terrain.Colline, tier: 3, walls: murs('fort', 3), wallLevel: 2, playerWeaponTier: 2, enemyWeaponTier: 2, player: [armee('Première garnison', [120, 60, 80, 0, 30, 6])], enemy: ennemi('Fort du Guet', garde('fort', 3)) },
  capitale: {
    ...base, kind: 'capitale', terrain: Terrain.Prairie, tier: 5, walls: murs('capitale', 5), wallLevel: 3, playerWeaponTier: 5, enemyWeaponTier: 6, heroEffects: roi, playerEffects: roi,
    player: [armee('Garde royale', [260, 180, 200, 0, 90, 14], true, 0), armee('Garnison du gué', [280, 160, 180, 0, 80, 12], false, 1), armee('Garnison des monts', [260, 200, 180, 0, 80, 10], false, 2)],
    enemy: ennemi('Capitale rivale', garde('capitale', 5)),
  },
  raid: {
    ...base, kind: 'raid', terrain: Terrain.Plaine, tier: 3, siteId: -1, enemyWeaponTier: 2, playerWeaponTier: 1, player: [armee('Garnison du village', [18, 0, 24, 0, 0, 0])],
    enemy: ennemi('', [22, 6, 10, 0, 12, 0]), rampart: { level: 2, segments: 12, gates: 1, towers: 2, onWall: [6, 0, 20, 0, 0, 0] },
  },
  debarquement: { ...base, kind: 'camp', terrain: Terrain.Plaine, tier: 4, landing: true, playerWeaponTier: 7, enemyWeaponTier: 4, player: [armee('Troupe de mer', [40, 30, 40, 0, 10, 0])], enemy: ennemi('Camp des Dunes', garde('camp', 4)) },
  inconnu: { ...base, kind: 'fort', terrain: Terrain.Marais, tier: 3, intel: false, walls: murs('fort', 3), wallLevel: 1, playerWeaponTier: 2, enemyWeaponTier: 2, player: [armee('Première garnison', [110, 60, 70, 0, 30, 4])], enemy: ennemi('Fort des Joncs', garde('fort', 3)) },
  pillage: { ...base, kind: 'fort', terrain: Terrain.Montagne, tier: 3, walls: murs('fort', 3), wallLevel: 2, playerWeaponTier: 3, enemyWeaponTier: 2, pillage: true, player: [armee('Première garnison', [60, 40, 50, 0, 30, 0])], enemy: ennemi('Fort du Col', garde('fort', 3)) },
};

const journal: string[] = [];
OPTIONS_BATAILLE.onSon = (nom) => { journal.push(nom); };
const temoin = window as unknown as { bataille?: unknown };
OPTIONS_BATAILLE.onPret = (acces) => { temoin.bataille = { ...acces, sons: journal }; };

const menu = document.getElementById('menu')!, scene = document.getElementById('scene')!;
function lancer(cle: string): void {
  menu.hidden = true;
  BATTLE.open(scene, SCENARIOS[cle]!, (r) => { menu.hidden = false; montrer(r); });
}
const dernier = document.createElement('p');
dernier.id = 'dernier';
function montrer(r: BattleResult): void {
  dernier.dataset.resultat = JSON.stringify(r);
  const pertes = UNIT_IDS.map((_, u) => r.playerLosses.reduce((s, t) => s + t[u]!, 0)).reduce((a, b) => a + b, 0);
  dernier.textContent = `${TB.demo.resultat} : ${r.victory ? TB.victoire : r.retreated ? TB.retraiteFaite : TB.defaite}, ${TB.nombre(pertes)} ${TB.horsCombat}, ${TB.duree(r.durationSec)}`;
}
const titre = document.createElement('h1');
titre.textContent = TB.demo.titre;
const intro = document.createElement('p');
intro.textContent = TB.demo.intro;
menu.append(titre, intro);
for (const cle of Object.keys(SCENARIOS)) {
  const [nom, desc] = TB.demo.scenarios[cle]!;
  const b = document.createElement('button');
  b.dataset.scenario = cle;
  const fort = document.createElement('b'), petit = document.createElement('span');
  fort.textContent = nom;
  petit.textContent = desc;
  b.append(fort, petit);
  b.addEventListener('click', () => lancer(cle));
  menu.append(b);
}
menu.append(dernier);
const direct = new URLSearchParams(location.search).get('s');
if (direct && SCENARIOS[direct]) lancer(direct);
