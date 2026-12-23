/**
 * Étiquettes de lieux (nom et pastille de niveau) en DOM au-dessus de la carte.
 * Pendant un glissement, un seul `transform` bouge ; les étiquettes ne sont
 * replacées que si le zoom change ou si la vue sort de la zone préparée.
 */
import { MAP_SIZE, SiteKind, SiteState, type GameState, type Site, type WorldData } from '../../contracts';
import type { CameraCarte } from './camera';

export interface Etiquette { nom: string; niveau?: number; /** 0xRRGGBB du liseré. */ couleur?: number }
export type FournisseurEtiquettes = (site: Site) => Etiquette | null;

/** Zoom (px CSS par case) à partir duquel chaque genre est nommé, et priorité quand la place manque. */
const REGLES: Record<SiteKind, { zoom: number; priorite: number; bas: number }> = {
  [SiteKind.Capitale]: { zoom: 2.2, priorite: 0, bas: 1.5 },
  [SiteKind.Legende]: { zoom: 9, priorite: 1, bas: 0.8 },
  [SiteKind.Fort]: { zoom: 8, priorite: 2, bas: 1 },
  [SiteKind.Cratere]: { zoom: 9, priorite: 3, bas: 0.9 },
  [SiteKind.Village]: { zoom: 12, priorite: 4, bas: 0.7 },
  [SiteKind.Camp]: { zoom: 12, priorite: 5, bas: 0.8 },
  [SiteKind.Tresor]: { zoom: 14, priorite: 6, bas: 0.7 },
};
const MAXIMUM = 60;

export class CalqueEtiquettes {
  private readonly calque = document.createElement('div');
  private readonly reserve: { racine: HTMLElement; nom: HTMLElement; niveau: HTMLElement; site: number }[] = [];
  private fournisseur: FournisseurEtiquettes | null = null;
  private ancre = { x: 0, y: 0, zoom: 0, largeur: 0, hauteur: 0 };
  private sale = true;

  constructor(parent: HTMLElement, private readonly world: WorldData) {
    this.calque.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;will-change:transform;z-index:0';
    this.calque.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.calque);
  }

  definir(f: FournisseurEtiquettes | null): void { this.fournisseur = f; this.sale = true; }
  salir(): void { this.sale = true; }

  avancer(cam: CameraCarte, state: GameState | null): void {
    const v = cam.vue;
    const dx = (this.ancre.x - v.x) * v.zoom, dy = (this.ancre.y - v.y) * v.zoom;
    const zoomChange = v.zoom !== this.ancre.zoom || cam.largeur !== this.ancre.largeur || cam.hauteur !== this.ancre.hauteur;
    if (this.sale || zoomChange || Math.abs(dx) > cam.largeur * 0.2 || Math.abs(dy) > cam.hauteur * 0.2) this.placer(cam, state);
    else if (this.fournisseur) this.calque.style.transform = `translate3d(${cam.largeur / 2 + dx}px,${cam.hauteur / 2 + dy}px,0)`;
  }

  private placer(cam: CameraCarte, state: GameState | null): void {
    const v = cam.vue;
    this.sale = false;
    this.ancre = { x: v.x, y: v.y, zoom: v.zoom, largeur: cam.largeur, hauteur: cam.hauteur };
    const l = (cam.largeur * 0.75) / v.zoom, h = (cam.hauteur * 0.75) / v.zoom;
    const choix: Site[] = [];
    if (this.fournisseur && v.zoom >= 2.2) {
      for (const s of this.world.sites) {
        if (v.zoom < REGLES[s.kind].zoom || Math.abs(s.x - v.x) > l || Math.abs(s.y - v.y) > h) continue;
        if (state && state.siteState[s.id]! === SiteState.Cache) continue;
        if (state && s.kind !== SiteKind.Capitale && state.buildingAt[s.y * MAP_SIZE + s.x]! >= 0) continue;
        choix.push(s);
      }
      if (choix.length > MAXIMUM) choix.sort((a, b) => REGLES[a.kind].priorite - REGLES[b.kind].priorite);
    }
    let n = 0;
    for (const s of choix) {
      if (n >= MAXIMUM) break;
      const t = this.fournisseur!(s);
      if (!t) continue;
      const e = (this.reserve[n] ??= this.creer());
      const cle = `${t.nom}|${t.niveau ?? ''}|${t.couleur ?? ''}`;
      if (e.racine.dataset.cle !== cle) {
        e.racine.dataset.cle = cle;
        e.nom.textContent = t.nom;
        e.niveau.textContent = t.niveau === undefined ? '' : String(t.niveau);
        e.niveau.style.display = t.niveau === undefined ? 'none' : 'block';
        e.racine.style.borderColor = '#' + (t.couleur ?? 0x8a6a3a).toString(16).padStart(6, '0');
      }
      const x = (s.x + 0.5 - v.x) * v.zoom;
      const y = (s.y + 0.5 - v.y) * v.zoom + Math.max(REGLES[s.kind].bas * v.zoom, 12);
      e.racine.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`;
      e.racine.style.display = 'flex';
      n++;
    }
    for (let i = n; i < this.reserve.length; i++) this.reserve[i]!.racine.style.display = 'none';
    this.calque.style.transform = `translate3d(${cam.largeur / 2}px,${cam.hauteur / 2}px,0)`;
  }

  private creer() {
    const racine = document.createElement('div');
    racine.style.cssText = 'position:absolute;left:0;top:0;width:max-content;display:flex;align-items:center;gap:5px;white-space:nowrap;padding:1px 7px;'
      + 'font:13px/18px Georgia,serif;color:#33210f;background:#f0dfb4;border:1px solid;border-radius:3px';
    const niveau = document.createElement('span');
    niveau.style.cssText = 'flex:none;min-width:15px;height:15px;margin-left:-3px;border-radius:8px;background:#5c3b1c;color:#ffe9b0;font:bold 10px/15px Georgia,serif;text-align:center';
    const nom = document.createElement('span');
    racine.append(niveau, nom);
    this.calque.appendChild(racine);
    return { racine, nom, niveau, site: -1 };
  }

  detruire(): void { this.calque.remove(); }
}
