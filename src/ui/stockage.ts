/**
 * Sauvegardes : IndexedDB, repli localStorage, export et import en fichier.
 *
 * Deux magasins : `fiches` (résumé, pour la liste) et `parties` (contenu). Ils
 * s'écrivent dans la même transaction. Une partie illisible reste dans la liste,
 * marquée, et n'empêche jamais de lire les autres.
 *
 * Copie de secours : une page qu'on ferme n'a pas toujours le temps de finir une
 * écriture IndexedDB. `ecrireVite` dépose alors une copie synchrone dans
 * localStorage, reprise au prochain démarrage si elle est plus récente.
 */
import { SIM } from '../sim';
import type { SaveData, SaveMeta } from '../contracts';

/** Une partie enregistrée. `roi` : ancienne place du nom du roi (v0.2.0), aujourd'hui dans SaveMeta.ruler. */
export interface Enregistrement { slot: string; roi?: string; save: SaveData }
export interface FichePartie { slot: string; roi: string; meta: SaveMeta | null }

export interface Magasin {
  readonly durable: boolean;
  fiches(): Promise<FichePartie[]>;
  lire(slot: string): Promise<Enregistrement | null>;
  ecrire(e: Enregistrement): Promise<void>;
  supprimer(slot: string): Promise<void>;
}

const BASE = 'jeune-roi';
const PREFIXE = 'jeune-roi.partie.';
const SECOURS = 'jeune-roi.secours';
const FORMAT = 'jeune-roi';

const metaValide = (m: unknown): m is SaveMeta => {
  const x = m as Partial<SaveMeta> | null;
  return !!x && typeof x === 'object' && typeof x.name === 'string' && typeof x.savedAt === 'number' && typeof x.ownedCount === 'number' && typeof x.rank === 'number';
};
export const roiDe = (e: Enregistrement): string => e.save?.meta?.ruler ?? e.roi ?? '';
const ficheDe = (e: Enregistrement): FichePartie => ({ slot: e.slot, roi: roiDe(e), meta: metaValide(e.save?.meta) ? e.save.meta : null });

/** Magasin sur n'importe quel Storage (localStorage, ou un faux dans les tests). */
export function magasinLocal(s: Storage, durable = true): Magasin {
  const lireBrut = (slot: string): Enregistrement | null => {
    const t = s.getItem(PREFIXE + slot);
    return t === null ? null : (JSON.parse(t) as Enregistrement);
  };
  return {
    durable,
    async fiches() {
      const l: FichePartie[] = [];
      for (let i = 0; i < s.length; i++) {
        const cle = s.key(i);
        if (!cle?.startsWith(PREFIXE)) continue;
        const slot = cle.slice(PREFIXE.length);
        try {
          l.push({ ...ficheDe(lireBrut(slot)!), slot });
        } catch {
          l.push({ slot, roi: '', meta: null });
        }
      }
      return l;
    },
    async lire(slot) { return lireBrut(slot); },
    async ecrire(e) { s.setItem(PREFIXE + e.slot, JSON.stringify(e)); },
    async supprimer(slot) { s.removeItem(PREFIXE + slot); },
  };
}

/** Dernier recours : tout tient en mémoire, la partie se perd en fermant. */
export function magasinMemoire(): Magasin {
  const m = new Map<string, string>();
  const s = {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
  return magasinLocal(s, false);
}

const attendre = <V>(r: IDBRequest<V>): Promise<V> =>
  new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const finir = (t: IDBTransaction): Promise<void> =>
  new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error ?? new Error('IndexedDB')); });

export async function magasinIndexedDB(idb: IDBFactory): Promise<Magasin> {
  const ouvrir = idb.open(BASE, 1);
  ouvrir.onupgradeneeded = () => {
    ouvrir.result.createObjectStore('fiches', { keyPath: 'slot' });
    ouvrir.result.createObjectStore('parties', { keyPath: 'slot' });
  };
  const db = await attendre(ouvrir);
  // Une version future du jeu doit pouvoir faire évoluer la base sans être bloquée par un vieil onglet.
  db.onversionchange = () => db.close();
  return {
    durable: true,
    async fiches() {
      const l = await attendre(db.transaction('fiches').objectStore('fiches').getAll() as IDBRequest<FichePartie[]>);
      return l.map((f) => ({ slot: f.slot, roi: f.roi ?? '', meta: metaValide(f.meta) ? f.meta : null }));
    },
    async lire(slot) {
      return (await attendre(db.transaction('parties').objectStore('parties').get(slot) as IDBRequest<Enregistrement | undefined>)) ?? null;
    },
    async ecrire(e) {
      const t = db.transaction(['fiches', 'parties'], 'readwrite');
      const fin = finir(t);
      t.objectStore('fiches').put(ficheDe(e));
      t.objectStore('parties').put(e);
      await fin;
    },
    async supprimer(slot) {
      const t = db.transaction(['fiches', 'parties'], 'readwrite');
      const fin = finir(t);
      t.objectStore('fiches').delete(slot);
      t.objectStore('parties').delete(slot);
      await fin;
    },
  };
}

export class ErreurSauvegarde extends Error {}

export class Sauvegardes {
  private persistanceDemandee = false;
  /** Les écritures se suivent : une ancienne ne finit jamais après une récente. */
  private file: Promise<unknown> = Promise.resolve();
  constructor(readonly magasin: Magasin, private readonly local: Storage | null) {}

  private aLaSuite<V>(f: () => Promise<V>): Promise<V> {
    const p = this.file.then(f, f);
    this.file = p.catch(() => {});
    return p;
  }

  /** Les plus récentes d'abord, les illisibles à la fin. */
  async lister(): Promise<FichePartie[]> {
    const l = await this.magasin.fiches();
    return l.sort((a, b) => (b.meta?.savedAt ?? -1) - (a.meta?.savedAt ?? -1));
  }

  /** Lit et met au format courant. Lève ErreurSauvegarde avec un message lisible. */
  async charger(slot: string): Promise<Enregistrement> {
    let e: Enregistrement | null = null;
    try { e = await this.magasin.lire(slot); } catch { /* contenu abîmé */ }
    if (!e) throw new ErreurSauvegarde('introuvable');
    try {
      const save = SIM.migrateSave(e.save);
      return { slot, save: { ...save, meta: { ...save.meta, ruler: roiDe({ ...e, save }) } } };
    } catch (x) {
      throw new ErreurSauvegarde(x instanceof Error ? x.message : String(x));
    }
  }

  ecrire(e: Enregistrement): Promise<void> {
    return this.aLaSuite(async () => {
      await this.magasin.ecrire(e);
      const s = this.lireSecours();
      if (s && s.slot === e.slot && (s.save.meta?.savedAt ?? 0) <= e.save.meta.savedAt) this.effacerSecours();
      if (!this.persistanceDemandee && typeof navigator !== 'undefined') {
        this.persistanceDemandee = true;
        void navigator.storage?.persist?.().catch(() => false);
      }
    });
  }

  /** Copie synchrone, pour l'instant où la page se cache ou se ferme. */
  ecrireVite(e: Enregistrement): void {
    try { this.local?.setItem(SECOURS, JSON.stringify(e)); } catch { /* quota : l'écriture normale suit */ }
  }
  private lireSecours(): Enregistrement | null {
    try {
      const e = JSON.parse(this.local?.getItem(SECOURS) ?? 'null') as Enregistrement | null;
      return e && typeof e.slot === 'string' && metaValide(e.save?.meta) ? e : null;
    } catch { return null; }
  }
  private effacerSecours(): void {
    try { this.local?.removeItem(SECOURS); } catch { /* rien */ }
  }
  /** Au démarrage : reprend la copie de secours si elle est plus récente que la partie enregistrée. */
  async reprendreSecours(): Promise<void> {
    const s = this.lireSecours();
    if (!s) return;
    try {
      const f = (await this.magasin.fiches()).find((x) => x.slot === s.slot);
      if (!f?.meta || f.meta.savedAt < s.save.meta.savedAt) await this.magasin.ecrire(s);
      this.effacerSecours();
    } catch { /* on réessaiera au prochain démarrage */ }
  }

  async renommer(slot: string, nom: string): Promise<void> {
    const e = await this.charger(slot);
    e.save = { ...e.save, meta: { ...e.save.meta, name: nom } };
    await this.ecrire(e);
  }
  supprimer(slot: string): Promise<void> {
    const s = this.lireSecours();
    if (s?.slot === slot) this.effacerSecours();
    return this.aLaSuite(() => this.magasin.supprimer(slot));
  }

  exporter(e: Enregistrement): string {
    return JSON.stringify({ format: FORMAT, save: e.save });
  }
  /** Ajoute la partie du fichier sous un nouvel emplacement : jamais de remplacement. */
  async importer(texte: string): Promise<Enregistrement> {
    let e: Enregistrement;
    try {
      const o = JSON.parse(texte) as { format?: string; roi?: unknown; save?: SaveData } & Partial<SaveData>;
      const save = SIM.migrateSave((o.format === FORMAT ? o.save : o) as SaveData);
      if (!metaValide(save.meta)) throw new Error('meta');
      const slot = nouvelEmplacement();
      const ruler = save.meta.ruler ?? (typeof o.roi === 'string' ? o.roi : '');
      e = { slot, save: { ...save, meta: { ...save.meta, slot, ruler } } };
    } catch (x) {
      throw new ErreurSauvegarde(x instanceof Error ? x.message : String(x));
    }
    await this.ecrire(e);
    return e;
  }
}

export const nouvelEmplacement = (): string => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, '0')}`;

/** Choisit le meilleur magasin que ce navigateur accepte. */
export async function ouvrirSauvegardes(): Promise<Sauvegardes> {
  let local: Storage | null = null;
  try {
    localStorage.setItem('jeune-roi.essai', '1');
    localStorage.removeItem('jeune-roi.essai');
    local = localStorage;
  } catch { /* stockage refusé */ }
  let m: Magasin;
  try {
    // Safari en navigation privée peut ne jamais répondre : on n'attend pas plus de 3 s.
    m = await Promise.race([
      magasinIndexedDB(indexedDB),
      new Promise<never>((_, ko) => setTimeout(() => ko(new Error('delai')), 3000)),
    ]);
    await m.fiches();
  } catch {
    m = local ? magasinLocal(local) : magasinMemoire();
  }
  const s = new Sauvegardes(m, local);
  await s.reprendreSecours();
  return s;
}
