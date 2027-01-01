import { useEffect, useRef } from 'react';

const enEntradaExtra = () => window.history.state?.pzProteccion === true;
let activas = 0;
/** Dirección de la entrada extra en la que estamos (o estuvimos justo antes), si la hay. */
let ultima: string | null = null;
// Al dejar de estar protegida, la entrada extra queda en el historial: quitarla con `back()` es asíncrono y podría
// deshacer una navegación hecha en ese instante. En vez de eso, «atrás» se la salta: no hay que pulsarlo dos veces.
if (typeof window !== 'undefined') window.addEventListener('popstate', () => {
  if (activas) return;
  const saltar = ultima === window.location.href && !enEntradaExtra();
  ultima = enEntradaExtra() ? window.location.href : null;
  if (saltar) window.history.back();
});

/**
 * Evita perder cambios al salir. Con `activa`, el botón «atrás» del navegador o del teléfono (y los enlaces del portal)
 * preguntan antes, y al cerrar o recargar la pestaña avisa el navegador.
 * `preguntar` devuelve true para salir. Con `alSalir` (hojas y paneles) «atrás» solo cierra; sin él, sigue a donde iba.
 */
export function useProteccionSalida(activa: boolean, preguntar: () => Promise<boolean>, alSalir?: () => void) {
  const fn = useRef({ preguntar, alSalir });
  fn.current = { preguntar, alSalir };
  useEffect(() => {
    if (!activa) return;
    // Entrada extra en el historial, con la misma dirección: «atrás» la consume y da tiempo de preguntar.
    const poner = () => { if (!enEntradaExtra()) window.history.pushState({ ...window.history.state, pzProteccion: true }, ''); ultima = window.location.href; };
    let preguntando = false, viva = true;
    activas++;
    poner();
    const soltar = () => {
      if (!viva) return;
      viva = false; activas--;
      window.removeEventListener('popstate', alVolver); document.removeEventListener('click', alPulsar, true); window.removeEventListener('beforeunload', alCerrar);
    };
    const salir = async (seguir: () => void) => {
      if (preguntando) return;
      preguntando = true;
      const ok = await fn.current.preguntar();
      preguntando = false;
      if (!ok || !viva) return;
      if (fn.current.alSalir) { fn.current.alSalir(); return; }
      soltar();
      seguir();
    };
    const direccion = window.location.href;
    const alVolver = () => {
      // Otra dirección (escrita a mano o ya navegada): no hay nada que preguntar.
      if (enEntradaExtra() || window.location.href !== direccion) return;
      poner();
      void salir(() => window.history.go(-2));
    };
    const alPulsar = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const href = a.getAttribute('href')!;
      if (!href.startsWith('#/') || href === window.location.hash) return;
      e.preventDefault(); e.stopPropagation();
      void salir(() => { window.location.hash = href; });
    };
    const alCerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('popstate', alVolver); document.addEventListener('click', alPulsar, true); window.addEventListener('beforeunload', alCerrar);
    return soltar;
  }, [activa]);
}
