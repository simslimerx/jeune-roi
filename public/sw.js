/*
 * Service worker du Jeune Roi.
 *  - pages HTML : réseau d'abord, copie gardée pour le hors-ligne ;
 *  - fichiers à empreinte (assets/) : cache d'abord, leur contenu ne change jamais ;
 *  - le reste (icônes, manifeste) : réseau d'abord.
 * La version arrive par l'adresse (sw.js?v=...) : chaque publication a son cache,
 * et le nouveau service worker jette les anciens. Il ne touche ni à IndexedDB ni
 * à localStorage : les parties sont hors de sa portée.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIXE = 'jeune-roi-';
const CACHE = PREFIXE + VERSION;
const BASE = new URL('./', self.location.href).href;
const DELAI = 5000;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((l) => Promise.all(l.filter((n) => n.startsWith(PREFIXE) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const garder = async (url, reponse) => {
  if (!reponse.ok || reponse.type !== 'basic' || reponse.redirected) return;
  try {
    const c = await caches.open(CACHE);
    await c.put(url, reponse);
  } catch (_) { /* disque plein : on joue sans cache */ }
};
/** Adresse sans paramètres ni ancre. */
const nue = (url) => url.split('#')[0].split('?')[0];

async function reseauDabord(url, e) {
  const enCache = () => caches.match(nue(url));
  const reseau = fetch(url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    e.waitUntil(garder(nue(url), r.clone()));
    return r.redirected ? Response.redirect(r.url, 302) : r;
  });
  // Réseau très lent : la copie s'affiche, la suivante sera à jour.
  const tard = new Promise((ok) => setTimeout(ok, DELAI)).then(enCache);
  try {
    return (await Promise.race([reseau, tard])) || (await reseau);
  } catch (x) {
    const c = await enCache();
    if (c) return c;
    throw x;
  }
}
async function cacheDabord(requete, e) {
  const c = await caches.match(requete.url);
  if (c) return c;
  const r = await fetch(requete);
  e.waitUntil(garder(requete.url, r.clone()));
  return r;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(BASE) || request.headers.has('range')) return;
  // La page demande exprès le réseau (recherche d'une nouvelle version) : on ne s'en mêle pas.
  if (request.cache === 'no-store') return;
  if (request.url.startsWith(`${BASE}assets/`)) e.respondWith(cacheDabord(request, e));
  else e.respondWith(reseauDabord(request.url, e));
});

self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'garder' || !Array.isArray(e.data.urls)) return;
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.urls
    .filter((u) => typeof u === 'string' && u.startsWith(BASE) && !u.includes('/sw.js'))
    .map((u) => c.match(nue(u)).then((x) => x || c.add(nue(u))).catch(() => {})))));
});
