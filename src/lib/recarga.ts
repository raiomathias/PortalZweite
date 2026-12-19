/**
 * Pantalla en blanco tras publicar una versión nueva: la pestaña abierta sigue con la versión anterior y, al cambiar
 * de sección, pide un archivo (chunk) que ya no existe en el servidor. Se recarga una vez para traer la versión nueva.
 */
import { lazy, type ComponentType } from 'react';

const CLAVE = 'pz-recarga-por-version';
const ESPERA_MS = 15_000;

/** ¿El error es de descarga de un módulo (versión vieja), y no un fallo del código? */
export function esErrorDeCarga(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch dynamically|Unable to preload CSS|ChunkLoadError|Loading chunk \d+ failed/i.test(m)
    || (e as Error)?.name === 'ChunkLoadError';
}

/** Recarga la página salvo que ya se haya recargado hace poco por lo mismo (evita un bucle). Devuelve si recargó. */
export function recargarUnaVez(): boolean {
  try {
    const ultima = Number(sessionStorage.getItem(CLAVE) || 0);
    if (Date.now() - ultima < ESPERA_MS) return false;
    sessionStorage.setItem(CLAVE, String(Date.now()));
  } catch { /* sin sessionStorage: se recarga igual */ }
  window.location.reload();
  return true;
}

/** `lazy` que, si el módulo ya no existe (versión nueva publicada), recarga la página en vez de dejarla en blanco. */
export function lazyConRecarga<T extends ComponentType<any>>(cargar: () => Promise<{ default: T }>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  return lazy(() => cargar().catch((e) => {
    if (esErrorDeCarga(e) && recargarUnaVez()) return new Promise<{ default: T }>(() => {}); // la página se está recargando
    throw e;
  }));
}

/** Vite avisa con `vite:preloadError` cuando falla la precarga de un archivo de una versión anterior. */
export function escucharErroresDeCarga() {
  window.addEventListener('vite:preloadError', (ev) => { if (recargarUnaVez()) ev.preventDefault(); });
}
