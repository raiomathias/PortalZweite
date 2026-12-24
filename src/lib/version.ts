/**
 * Versión nueva publicada. El navegador puede seguir abriendo una copia guardada del portal, así que cada compilación
 * lleva un identificador y se compara con el publicado en `version.json`, que nunca se guarda en el equipo.
 */
const CADA_MS = 5 * 60_000, MINIMO_MS = 30_000;
let pendiente = false;
const oyentes = new Set<() => void>();
const avisar = () => { if (!pendiente) { pendiente = true; oyentes.forEach((f) => f()); } };

export const hayVersionNueva = () => pendiente;
export function alCambiarVersion(f: () => void): () => void { oyentes.add(f); return () => { oyentes.delete(f); }; }

/** ¿Lo publicado es otra compilación? Una respuesta rara (sin red, portal cautivo) no cuenta como versión nueva. */
export function esOtraVersion(publicado: unknown, actual: string): boolean {
  const id = (publicado as { id?: unknown } | null)?.id;
  return typeof id === 'string' && id !== '' && id !== actual;
}

/** Compara al abrir el portal, al volver a él, al recuperar la red y cada 5 minutos. */
export function vigilarVersion(sw: ServiceWorkerContainer | undefined = navigator.serviceWorker) {
  let ultima = 0;
  const buscar = async () => {
    if (pendiente || document.visibilityState !== 'visible' || Date.now() - ultima < MINIMO_MS) return;
    ultima = Date.now();
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${ultima}`, { cache: 'no-store' });
      if (r.ok && esOtraVersion(await r.json(), __BUILD_ID__)) avisar();
    } catch { /* sin red: se reintenta después */ }
  };
  void buscar();
  document.addEventListener('visibilitychange', buscar);
  window.addEventListener('online', buscar);
  setInterval(buscar, CADA_MS);
  // La copia nueva también puede terminar de instalarse por detrás. La primera instalación no cuenta: la página ya es la actual.
  let habia = !!sw?.controller;
  sw?.addEventListener('controllerchange', () => { if (habia) avisar(); habia = true; });
}

/** Recarga descartando la copia guardada del portal, para que no vuelva a abrirse la anterior. No toca borradores ni la sesión. */
export async function recargarNueva() {
  const limpiar = async () => {
    const regs = await navigator.serviceWorker?.getRegistrations() ?? [];
    await Promise.all(regs.filter((r) => new URL(r.scope).pathname === import.meta.env.BASE_URL).map((r) => r.unregister()));
    if ('caches' in window) await Promise.all((await caches.keys()).filter((k) => k.includes('precache') && k.endsWith(import.meta.env.BASE_URL)).map((k) => caches.delete(k)));
    await fetch(import.meta.env.BASE_URL, { cache: 'reload' });
  };
  // Si algo de esto falla o se demora, se recarga igual.
  await Promise.race([limpiar().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  window.location.reload();
}
