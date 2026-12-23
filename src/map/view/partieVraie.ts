/**
 * Vraie partie (moteur de src/sim) en triche, pour essayer les missions, les
 * bateaux, les raids et les lieux soumis dans la visionneuse (`?partie`).
 * Outil d'essai seulement : le rendu lui-même ne dépend pas de la simulation.
 */
import { MAP_SIZE, SiteKind, Terrain, TILE_COUNT, TileFlag, type GameSim, type MissionTarget, type Site, type WorldData } from '../../contracts';
import { DATA } from '../../data';
import { spawnEra } from '../gen';
import { createGame, noyau } from '../../sim';
import { prendreCases } from '../../sim/cases';
import { salirCases } from '../../sim/evenements';
import { finir } from '../../sim/cycle';

const N = MAP_SIZE;

export interface PartieVraie {
  sim: GameSim;
  camp: Site;
  /** Lieu gardé d'une île, et case du port d'en face (-1 si aucun). */
  siteIle: Site | null;
  port: number;
  refusMer: string;
  /** Fait vivre la partie ; `vitesse` = secondes de jeu par seconde réelle. */
  vitesse: number;
  /** Envoie une garnison ; retourne la raison d'un refus, ou null. */
  envoyer(site?: Site): string | null;
  soumettre(site: Site): string | null;
  ravager(x: number, y: number): void;
  ere(): string | null;
  arreter(): void;
}

export function creerPartieVraie(world: WorldData): PartieVraie {
  const sim = createGame(world, DATA, undefined, { spawnEra });
  const jeu = noyau(sim);
  const dist = (i: number) => Math.hypot((i % N) - world.startX, Math.floor(i / N) - world.startY);
  sim.enableCheats();
  sim.cheatSet('raidsOff', true);
  sim.cheatAddGold(1e12);
  sim.cheatUnlockAll();
  const terres: number[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    if (dist(i) <= 26 && world.terrain[i] !== Terrain.Mer && world.guardOf[i]! < 0 && !(sim.state.tileFlags[i]! & TileFlag.Owned)) terres.push(i);
  }
  prendreCases(jeu, terres);
  jeu.reservations.fill(-1e6); // débits à volonté
  jeu.sale.effets = true;
  finir(jeu);

  const type = (id: string) => DATA.buildings.findIndex((d) => d.id === id);
  const miennes = [...terres].sort((a, b) => dist(a) - dist(b));
  const batir = (id: string, min = 2): number => {
    for (const i of miennes) {
      if (dist(i) < min) continue;
      const r = sim.build(type(id), i);
      if (r.ok) return r.id;
    }
    return -1;
  };
  for (const id of ['bucheron', 'ferme', 'moulin', 'scierie', 'forge-outils', 'boulangerie', 'tour', 'eglise', 'caserne', 'port', 'chantier']) batir(id);
  sim.cheatRevealMap();

  // Soldats d'office dans chaque garnison.
  for (const g of jeu.armee.garnisons) g.troops = [40, 20, 30, 5, 10, 2];
  jeu.sale.armee = true;
  finir(jeu);

  const camp = world.sites.filter((s) => s.kind === SiteKind.Camp && !s.island).sort((a, b) => dist(a.y * N + a.x) - dist(b.y * N + b.x))[0]!;
  // Un comptoir : la case de côte du continent la plus proche d'un lieu gardé d'une île, par la même eau.
  const eauDe = (i: number) => [i - 1, i + 1, i - N, i + N].map((j) => world.waterBody[j] ?? 0).find((w) => w > 0) ?? 0;
  const cotes = [...world.terrain.keys()].filter((i) => world.terrain[i] === Terrain.Cote && world.guardOf[i]! < 0 && world.siteAt[i]! < 0 && eauDe(i) > 0);
  const ecart = (i: number, s: Site) => Math.hypot((i % N) - s.x, Math.floor(i / N) - s.y);
  let mieux = Infinity, port = -1;
  let siteIle: Site | null = null;
  for (const s of world.sites) {
    if (!s.island || s.guardRadius <= 0) continue;
    for (const i of cotes) {
      const d = world.landmass[i] === 1 ? ecart(i, s) : Infinity;
      if (d < mieux && cotes.some((j) => world.landmass[j] === world.landmass[s.y * N + s.x] && eauDe(j) === eauDe(i))) { mieux = d; port = i; siteIle = s; }
    }
  }
  let refusMer = '';
  if (port >= 0) {
    const autour: number[] = [];
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const i = port + dy * N + dx;
        if (world.landmass[i] === 1 && world.guardOf[i]! < 0 && !(sim.state.tileFlags[i]! & TileFlag.Owned)) autour.push(i);
      }
    }
    prendreCases(jeu, autour);
    finir(jeu);
    const b = sim.build(type('port'), port);
    for (const i of autour) if (sim.build(type('chantier'), i).ok) break;
    if (b.ok) {
      const ile = world.landmass[siteIle!.y * N + siteIle!.x];
      const rives = cotes.filter((j) => world.landmass[j] === ile).sort((a, c) => Math.hypot((a % N) - (port % N), Math.floor(a / N) - Math.floor(port / N)) - Math.hypot((c % N) - (port % N), Math.floor(c / N) - Math.floor(port / N)));
      for (const j of rives.slice(0, 40)) {
        const o = sim.openSeaRoute(b.id, j, 'guerre');
        refusMer = o.ok ? '' : o.reason;
        if (o.ok) break;
      }
    }
  }
  let actif = true;
  let avant = performance.now();
  const partie: PartieVraie = {
    sim, camp, siteIle, port, refusMer, vitesse: 1,
    envoyer(site = camp) {
      const libre = sim.garrisons().find((g) => g.missionId < 0);
      if (!libre) return 'aucune garnison libre';
      const cible: MissionTarget = { kind: 'site', siteId: site.id };
      const r = sim.sendMission('attaque', [libre.id], cible);
      return r.ok ? null : r.reason;
    },
    soumettre(site) {
      const r = sim.bribeSite(site.id);
      return r.ok ? null : r.reason;
    },
    ravager(x, y) {
      // Mêmes conséquences visibles qu'un raid perdu : le bit Raided et son événement.
      const rayon = 4;
      for (let dy = -rayon; dy <= rayon; dy++) {
        for (let dx = -rayon; dx <= rayon; dx++) {
          const i = (y + dy) * N + x + dx;
          if (dx * dx + dy * dy <= rayon * rayon && sim.state.tileFlags[i]! & TileFlag.Owned) sim.state.tileFlags[i]! |= TileFlag.Raided;
        }
      }
      jeu.armee.raids.malus.push({ tile: y * N + x, fin: sim.state.gameTime + jeu.bal.raidDurationSec, part: 0.4 });
      salirCases(jeu, x - rayon, y - rayon, x + rayon, y + rayon);
      finir(jeu);
    },
    ere() {
      sim.state.crowned = true;
      const r = sim.startEra();
      return r.ok ? null : r.reason;
    },
    arreter() { actif = false; },
  };
  const tour = () => {
    if (!actif) return;
    const t = performance.now();
    const dt = Math.min(0.5, (t - avant) / 1000);
    avant = t;
    if (partie.vitesse > 0) sim.advance(dt * partie.vitesse, dt);
    requestAnimationFrame(tour);
  };
  tour();
  return partie;
}
