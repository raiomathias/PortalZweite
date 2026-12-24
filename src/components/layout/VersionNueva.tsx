import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { recargarUnaVez } from '@/lib/recarga';
import { alCambiarVersion, hayVersionNueva, puedeRecargar } from '@/lib/version';

/** Al salir una versión nueva recarga sola si no se pierde nada; si no, avisa y espera a que se cambie de sección. */
export function VersionNueva() {
  const hay = useSyncExternalStore(alCambiarVersion, hayVersionNueva);
  const { pathname } = useLocation();
  const qc = useQueryClient();
  const tocado = useRef(false);
  const [aviso, setAviso] = useState(false);

  useEffect(() => {
    const marcar = () => { tocado.current = true; };
    const tipos = ['click', 'keydown', 'input'] as const;
    tipos.forEach((t) => window.addEventListener(t, marcar, true));
    return () => tipos.forEach((t) => window.removeEventListener(t, marcar, true));
  }, []);
  const intentar = useCallback(() => {
    const abierto = !!document.querySelector('[role="dialog"],[role="alertdialog"],[data-toast]');
    if (!puedeRecargar({ ruta: pathname, tocado: tocado.current, abierto, guardando: qc.isMutating() > 0 }) || !recargarUnaVez()) setAviso(true);
  }, [pathname, qc]);
  // En una sección recién abierta todavía no hay nada que perder.
  useEffect(() => { tocado.current = false; }, [pathname]);
  useEffect(() => { if (hay) intentar(); }, [hay, intentar]);

  if (!aviso) return null;
  return (
    <div role="status" className="no-imprimir fixed inset-x-4 top-[calc(66px+env(safe-area-inset-top))] z-[45] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-linea bg-surf py-2.5 pr-2.5 pl-4 text-[13.5px] sombra">
      <p className="min-w-0 flex-1"><b className="font-semibold">Hay una versión nueva del portal.</b> <span className="text-tinta2">Termina lo que estás haciendo y actualiza.</span></p>
      <div className="flex shrink-0 flex-col gap-1 min-[400px]:flex-row">
        <Button variante="secundario" tam="sm" onClick={() => setAviso(false)}>Después</Button>
        <Button tam="sm" icono={<RefreshCw size={15} strokeWidth={TRAZO} />} onClick={() => window.location.reload()}>Actualizar</Button>
      </div>
    </div>
  );
}
