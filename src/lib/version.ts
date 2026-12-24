/**
 * Versión nueva publicada. El navegador abre primero la copia guardada del portal y descarga la nueva por detrás; cuando
 * esta toma el control, la página abierta sigue siendo la anterior hasta recargar. Aquí se detecta ese momento.
 */
const CADA_MS = 15 * 60_000, MINIMO_MS = 60_000;
let pendiente = false;
const oyentes = new Set<() => void>();

export const hayVersionNueva = () => pendiente;
export function alCambiarVersion(f: () => void): () => void { oyentes.add(f); return () => { oyentes.delete(f); }; }

/** Escucha el cambio de versión y pregunta por una nueva al volver al portal y cada 15 minutos. */
export function vigilarVersion(sw: ServiceWorkerContainer | undefined = navigator.serviceWorker) {
  if (!sw) return;
  // La primera vez que se instala también «cambia» el control, pero la página ya es la actual.
  let habia = !!sw.controller, ultima = Date.now();
  sw.addEventListener('controllerchange', () => {
    if (!habia) { habia = true; return; }
    pendiente = true; oyentes.forEach((f) => f());
  });
  const buscar = () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultima < MINIMO_MS) return;
    ultima = Date.now();
    void sw.getRegistration().then((r) => r?.update()).catch(() => { /* sin red: se reintenta después */ });
  };
  document.addEventListener('visibilitychange', buscar);
  setInterval(buscar, CADA_MS);
}

/** Pantallas que no se recargan solas aunque no se haya tocado nada: muestran el resultado de algo recién hecho. */
const NUNCA = ['/emergencia/listo'];
/** Se puede recargar sin perder nada: no se ha tocado la pantalla, no hay ventanas ni avisos abiertos, ni algo guardándose. */
export const puedeRecargar = (e: { ruta: string; tocado: boolean; abierto: boolean; guardando: boolean }) => !e.tocado && !e.abierto && !e.guardando && !NUNCA.includes(e.ruta);
