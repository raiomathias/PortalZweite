import { type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Card, EmptyState, ErrorState, Skeleton, TRAZO } from '@/components/ui';
import { ProveedorEstadisticas } from '@/features/estadisticas/contexto';
import { BarraPeriodo } from '@/features/estadisticas/Filtros';
import { useDatosEstadisticas } from '@/features/estadisticas/useDatosEstadisticas';
import { FichaPersona } from './FichaPersona';

/** Personal › ficha de una persona. Es la misma ficha de Estadísticas, con su retorno a la lista de Personal. */
export default function FichaPersonaPage() {
  const { clave = '' } = useParams();
  const { q, valor } = useDatosEstadisticas(5 * 60_000);
  const marco = (contenido: ReactNode) => (
    <div className="flex min-w-0 flex-col gap-3.5">
      <Link to="/admin/personal" className="no-imprimir inline-flex min-h-11 items-center gap-1.5 self-start text-[13.5px] font-semibold text-pri no-underline lg:min-h-9"><ArrowLeft size={16} strokeWidth={TRAZO} aria-hidden />Personal</Link>
      {contenido}
    </div>
  );
  if (q.isPending) return marco(<div aria-busy className="flex flex-col gap-3.5"><span className="sr-only">Cargando ficha…</span><Skeleton className="h-11 rounded-[11px]" /><Skeleton className="h-[420px] rounded-[14px]" /></div>);
  if (q.isError || !valor) return marco(<Card><ErrorState titulo="No se pudo cargar la ficha" error={q.error} onReintentar={() => void q.refetch()} /></Card>);
  if (!valor.datos.P[clave]) return marco(<Card><EmptyState tipo="busqueda" titulo="No se encontró a esta persona" texto={`No hay nadie registrado con la clave ${clave}.`} /></Card>);
  return <ProveedorEstadisticas value={valor}>{marco(<><BarraPeriodo /><FichaPersona key={clave} clave={clave} nivel={2} /></>)}</ProveedorEstadisticas>;
}
