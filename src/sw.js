/**
 * Copia local del portal. Reglas:
 * - La página siempre se pide a la red; la copia solo se usa si no hay señal o tarda demasiado.
 * - Los archivos de `assets/` llevan su contenido en el nombre: si están guardados, sirven.
 * - Guardarlos es «lo que se pueda»: si uno falla (antivirus, bloqueador, corte de red), la versión nueva se instala igual.
 *   Antes, un solo archivo fallido dejaba al equipo para siempre en la versión antigua.
 */
const ARCHIVOS = self.__WB_MANIFEST;
const NOMBRE = 'portal-precache-';
const FIRMA = ARCHIVOS.map((a) => a.url + (a.revision || '')).join().split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
const CACHE = `${NOMBRE}${FIRMA}-${self.registration.scope}`;
const ESPERA_MS = 6000;
const absoluta = (u) => new URL(u, self.registration.scope).href;
const INICIO = absoluta('index.html');
const propia = (k) => k.includes('precache') && k.endsWith(self.registration.scope);
const esAsset = (u) => u.startsWith(absoluta('assets/'));

async function guardar(cache, url) {
  const previa = esAsset(url) && await caches.match(url);
  const r = previa || await fetch(url, { cache: 'no-cache' });
  if (r.ok) await cache.put(url, r.clone());
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(ARCHIVOS.map((a) => guardar(cache, absoluta(a.url))));
  })().catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Se conserva también la copia inmediatamente anterior, para las pestañas que aún la usan.
    const otras = (await caches.keys()).filter((k) => propia(k) && k !== CACHE);
    await Promise.all(otras.slice(0, -1).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function pagina(req) {
  const red = fetch(req);
  const copia = async () => (await caches.open(CACHE)).match(INICIO);
  try {
    const lenta = new Promise((ok) => setTimeout(ok, ESPERA_MS)).then(copia);
    const r = await Promise.race([red, lenta]);
    return r || await red;
  } catch {
    return (await copia()) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request: req } = e;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    const u = new URL(req.url);
    if (u.origin + u.pathname === self.registration.scope || u.origin + u.pathname === INICIO) e.respondWith(pagina(req));
  } else if (esAsset(req.url)) {
    e.respondWith(caches.match(req.url).then((r) => r || fetch(req)));
  }
});
