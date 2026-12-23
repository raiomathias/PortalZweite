import { useEffect, useState, useSyncExternalStore } from 'react';

function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia(q).matches,
    () => false,
  );
}
/** Escritorio: 1024 px o más (sidebar, modales centrados, tablas). */
export const useEsEscritorio = () => useMedia('(min-width: 64rem)');
/** Mientras se imprime la pantalla. */
export const useImprimiendo = () => useMedia('print');
export const useMovimientoReducido = () => useMedia('(prefers-reduced-motion: reduce)');
export function useEnLinea(): boolean {
  return useSyncExternalStore(
    (cb) => { addEventListener('online', cb); addEventListener('offline', cb); return () => { removeEventListener('online', cb); removeEventListener('offline', cb); }; },
    () => navigator.onLine, () => true,
  );
}
/** Valor que se actualiza con retraso (para buscadores). */
export function useRetardo<T>(valor: T, ms = 250): T {
  const [v, setV] = useState(valor);
  useEffect(() => { const t = setTimeout(() => setV(valor), ms); return () => clearTimeout(t); }, [valor, ms]);
  return v;
}

export type Tema = 'sistema' | 'claro' | 'oscuro';
const CLAVE_TEMA = 'pz-tema';
const oyentes = new Set<() => void>();
function leerTema(): Tema { try { return (localStorage.getItem(CLAVE_TEMA) as Tema) || 'sistema'; } catch { return 'sistema'; } }
export function aplicarTema(t: Tema = leerTema()) {
  const oscuro = t === 'oscuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', oscuro);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#071A33' : '#0B2A52');
}
export function useTema(): [Tema, (t: Tema) => void] {
  const tema = useSyncExternalStore((cb) => { oyentes.add(cb); return () => oyentes.delete(cb); }, leerTema, () => 'sistema' as Tema);
  return [tema, (t) => { try { localStorage.setItem(CLAVE_TEMA, t); } catch { /* sin almacenamiento */ } aplicarTema(t); oyentes.forEach((f) => f()); }];
}
if (typeof matchMedia !== 'undefined') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema());
