import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useIsMutating } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { alCambiarVersion, hayVersionNueva, recargarNueva } from '@/lib/version';

/** Aviso con botón para recargar cuando se está usando una versión antigua. «Después» lo esconde hasta cambiar de sección. */
export function VersionNueva() {
  const hay = useSyncExternalStore(alCambiarVersion, hayVersionNueva);
  const { pathname } = useLocation();
  const guardando = useIsMutating() > 0;
  const [oculto, setOculto] = useState(false), [recargando, setRecargando] = useState(false);
  useEffect(() => { setOculto(false); }, [pathname]);

  if (!hay || oculto) return null;
  return (
    <div role="status" className="no-imprimir fixed inset-x-4 top-[calc(66px+env(safe-area-inset-top))] z-[45] mx-auto flex max-w-sm flex-col gap-3 rounded-2xl border-2 border-pri bg-surf p-4 text-tinta sombra">
      <div>
        <p className="titulo text-[18px]">Hay una nueva versión</p>
        <p className="text-[13.5px] text-tinta2">Recarga para usarla. Si estás llenando algo, termínalo antes.</p>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" disabled={guardando || recargando} icono={<RefreshCw size={17} strokeWidth={TRAZO} />} onClick={() => { setRecargando(true); void recargarNueva(); }}>{recargando ? 'Recargando…' : 'Recargar'}</Button>
        <Button variante="secundario" onClick={() => setOculto(true)}>Después</Button>
      </div>
    </div>
  );
}
