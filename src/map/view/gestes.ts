/** Gestes : souris, doigts (Pointer Events), molette et clavier. */
import type { DragMode, MapViewEvents } from '../../contracts';
import type { CameraCarte } from './camera';

type Emettre = <K extends keyof MapViewEvents>(ev: K, p: MapViewEvents[K]) => void;

interface Doigt { x: number; y: number; x0: number; y0: number }

type Etat =
  | 'repos'
  | 'attente' // appui posé, pas encore de glissement
  | 'pan'
  | 'paint'
  | 'pince'
  | 'inerte'; // geste terminé, on attend que tous les doigts se lèvent

export interface Gestes {
  mode: DragMode;
  /** Un doigt ou un bouton est posé, ou une touche est tenue. */
  readonly actif: boolean;
  /** À appeler à chaque image : déplacement au clavier. */
  avancer(dt: number): void;
  detruire(): void;
}

export function brancherGestes(
  zone: HTMLElement,
  cam: CameraCarte,
  versCase: (clientX: number, clientY: number, borne: boolean) => { x: number; y: number; tile: number } | null,
  emettre: Emettre,
): Gestes {
  const ab = new AbortController();
  const opt = { signal: ab.signal };
  const doigts = new Map<number, Doigt>();
  let etat: Etat = 'repos';
  let paintPossible = false;
  let caseDepart: { x: number; y: number } | null = null;
  let derniereCase: { x: number; y: number } | null = null;
  let survol = -1;
  let pince = { d: 1, cx: 0, cy: 0 };
  let traces: { t: number; x: number; y: number }[] = [];
  let seuil = 4;
  const touches = new Set<string>();
  const g = { mode: 'pan' as DragMode };

  const local = (x: number, y: number) => {
    const r = zone.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  const mesurerPince = () => {
    const [a, b] = [...doigts.values()] as [Doigt, Doigt];
    return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  const finirPaint = (annule: boolean) => {
    const c = derniereCase ?? caseDepart ?? { x: 0, y: 0 };
    emettre('paintEnd', { x: c.x, y: c.y, cancelled: annule });
  };
  const survoler = (tile: number) => {
    if (tile !== survol) emettre('hover', { tile: (survol = tile) });
  };

  zone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && doigts.size > 0) return; // second bouton pendant un geste
    try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur synthétique */ }
    cam.arreter();
    // Quitte un champ de saisie resté actif, sinon le clavier ne répond pas.
    const actif = document.activeElement;
    if (actif instanceof HTMLElement && actif !== document.body) actif.blur();
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (doigts.size === 1) {
      const secondaire = e.pointerType === 'mouse' && e.button !== 0;
      paintPossible = g.mode === 'paint' && !secondaire;
      seuil = e.pointerType === 'mouse' ? 4 : 9;
      caseDepart = secondaire ? null : versCase(e.clientX, e.clientY, false);
      derniereCase = null;
      etat = secondaire ? 'pan' : 'attente';
      traces = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    } else if (doigts.size === 2) {
      if (etat === 'paint') finirPaint(true);
      etat = 'pince';
      pince = mesurerPince();
    } else {
      etat = 'inerte';
    }
    e.preventDefault();
  }, opt);

  zone.addEventListener('pointermove', (e) => {
    const d = doigts.get(e.pointerId);
    if (!d) {
      if (e.pointerType === 'mouse') survoler(versCase(e.clientX, e.clientY, false)?.tile ?? -1);
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (etat === 'attente' && Math.hypot(d.x - d.x0, d.y - d.y0) >= seuil) {
      if (paintPossible && caseDepart) {
        etat = 'paint';
        derniereCase = { x: caseDepart.x, y: caseDepart.y };
        emettre('paintStart', derniereCase);
      } else {
        etat = 'pan';
        cam.deplacer(d.x - d.x0 - dx, d.y - d.y0 - dy); // rattrape le seuil
      }
    }
    if (etat === 'pan') {
      cam.deplacer(dx, dy);
      traces.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      if (traces.length > 12) traces.shift();
    } else if (etat === 'paint') {
      const c = versCase(e.clientX, e.clientY, true);
      if (c && (c.x !== derniereCase!.x || c.y !== derniereCase!.y)) {
        derniereCase = { x: c.x, y: c.y };
        emettre('paintMove', derniereCase);
      }
      if (e.pointerType === 'mouse') survoler(c?.tile ?? -1);
    } else if (etat === 'pince' && doigts.size === 2) {
      const m = mesurerPince();
      cam.deplacer(m.cx - pince.cx, m.cy - pince.cy);
      const l = local(m.cx, m.cy);
      cam.zoomerEn(l.x, l.y, cam.vue.zoom * (m.d / pince.d));
      pince = m;
    }
  }, opt);

  const lever = (e: PointerEvent, annule: boolean) => {
    if (!doigts.delete(e.pointerId)) return;
    if (etat === 'attente') {
      if (!annule && caseDepart) {
        const c = versCase(e.clientX, e.clientY, false);
        if (c) emettre('tileTap', { tile: c.tile, x: c.x, y: c.y });
      }
    } else if (etat === 'paint') {
      finirPaint(annule);
    } else if (etat === 'pan' && !annule) {
      // Vitesse sur les derniers déplacements reçus. À bas débit d'images ils arrivent
      // espacés : on juge l'arrêt du doigt par rapport à leur propre cadence.
      const b = traces[traces.length - 1]!;
      const cadence = traces.length > 1 ? b.t - traces[traces.length - 2]!.t : 0;
      if (e.timeStamp - b.t < Math.min(250, Math.max(90, 2.5 * cadence))) {
        let a = b;
        for (let i = traces.length - 2; i >= 0 && b.t - a.t < 60; i--) a = traces[i]!;
        if (b.t - a.t > 4) cam.lancer(((b.x - a.x) / (b.t - a.t)) * 1000, ((b.y - a.y) / (b.t - a.t)) * 1000);
      }
    }
    if (doigts.size === 0) {
      etat = 'repos';
    } else if (doigts.size === 1 && etat === 'pince') {
      // Après un pincement, le doigt restant continue de déplacer la carte.
      const r = [...doigts.values()][0]!;
      etat = 'pan';
      traces = [{ t: e.timeStamp, x: r.x, y: r.y }];
    } else if (doigts.size === 2) {
      etat = 'pince';
      pince = mesurerPince();
    }
  };
  zone.addEventListener('pointerup', (e) => lever(e, false), opt);
  zone.addEventListener('pointercancel', (e) => lever(e, true), opt);
  zone.addEventListener('lostpointercapture', (e) => lever(e, true), opt);
  zone.addEventListener('pointerleave', (e) => { if (!doigts.size && e.pointerType === 'mouse') survoler(-1); }, opt);

  zone.addEventListener('wheel', (e) => {
    e.preventDefault();
    const unite = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const delta = Math.max(-240, Math.min(240, e.deltaY * unite));
    const l = local(e.clientX, e.clientY);
    // Pincement au pavé tactile : ctrlKey, avec de petits deltas.
    cam.viserZoom(l.x, l.y, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0022)));
  }, { ...opt, passive: false });

  // Rien ne doit faire défiler ou zoomer la page depuis la carte.
  const bloquer = (e: Event) => e.preventDefault();
  zone.addEventListener('contextmenu', bloquer, opt);
  for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'dblclick'] as const) {
    zone.addEventListener(ev as 'dblclick', bloquer, { ...opt, passive: false });
  }

  // ── Clavier : flèches, ZQSD (AZERTY) et WASD (QWERTY) à la fois.
  const directions: Record<string, [number, number]> = {
    arrowup: [0, 1], z: [0, 1], w: [0, 1],
    arrowdown: [0, -1], s: [0, -1],
    arrowleft: [1, 0], q: [1, 0], a: [1, 0],
    arrowright: [-1, 0], d: [-1, 0],
  };
  const enSaisie = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  };
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || enSaisie(e)) return;
    const k = e.key.toLowerCase();
    if (k in directions) {
      cam.arreter();
      touches.add(k);
      e.preventDefault();
    } else if (k === '+' || k === '=' || k === '-' || k === '_') {
      cam.viserZoom(cam.largeur / 2, cam.hauteur / 2, k === '+' || k === '=' ? 1.35 : 1 / 1.35);
      e.preventDefault();
    }
  }, opt);
  window.addEventListener('keyup', (e) => touches.delete(e.key.toLowerCase()), opt);
  window.addEventListener('blur', () => touches.clear(), opt);

  return {
    get mode() { return g.mode; },
    set mode(m: DragMode) { g.mode = m; },
    get actif() { return doigts.size > 0 || touches.size > 0; },
    avancer(dt) {
      if (!touches.size) return;
      let x = 0, y = 0;
      for (const k of touches) {
        const v = directions[k]!;
        x += v[0]; y += v[1];
      }
      const n = Math.hypot(x, y);
      if (n) cam.deplacer((x / n) * 900 * dt, (y / n) * 900 * dt);
    },
    detruire() { ab.abort(); },
  };
}
