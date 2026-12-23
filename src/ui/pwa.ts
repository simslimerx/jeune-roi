/**
 * Appli installable et mises à jour sans vider le cache.
 *
 * Le service worker est enregistré avec la version dans son adresse : une page
 * neuve (toujours prise sur le réseau d'abord) enregistre donc un service worker
 * neuf, qui prend la main et jette l'ancien cache. Les parties vivent dans
 * IndexedDB, que rien de tout cela ne touche.
 */
export function enregistrerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  void navigator.serviceWorker
    .register(`${base}sw.js?v=${encodeURIComponent(`${__APP_VERSION__}-${__APP_COMMIT__}`)}`, { scope: base, updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then((r) => {
      // La première visite a tout chargé avant le service worker : on lui donne la liste pour jouer hors ligne.
      const urls = [location.origin + location.pathname, ...performance.getEntriesByType('resource').map((e) => e.name)];
      r.active?.postMessage({ type: 'garder', urls: [...new Set(urls)].filter((u) => u.startsWith(location.origin + base)) });
    })
    .catch(() => { /* hors ligne ou refusé : le jeu marche sans */ });
}

const script = (doc: Document): string => doc.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? '';

/** La page en ligne charge-t-elle un autre script que le nôtre ? */
export async function versionPlusRecente(): Promise<boolean> {
  if (!import.meta.env.PROD) return false;
  try {
    const r = await fetch(location.pathname, { cache: 'no-store' });
    if (!r.ok) return false;
    const neuf = script(new DOMParser().parseFromString(await r.text(), 'text/html'));
    return neuf !== '' && neuf !== script(document);
  } catch {
    return false;
  }
}
/** Vérifie au retour sur l'onglet et toutes les 20 minutes ; prévient une seule fois. */
export function surveillerVersion(prevenir: () => void): void {
  let dit = false;
  let dernier = Date.now();
  const verifier = async (): Promise<void> => {
    if (dit || document.visibilityState === 'hidden' || Date.now() - dernier < 60_000) return;
    dernier = Date.now();
    if (await versionPlusRecente() && !dit) {
      dit = true;
      prevenir();
    }
  };
  document.addEventListener('visibilitychange', () => void verifier());
  setInterval(() => void verifier(), 20 * 60_000);
}
