import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/formato';
import { BASE_ESTADISTICAS, GRUPOS, type Grupo } from '@/lib/seccionesEstadisticas';

export { BASE_ESTADISTICAS };

/** Vista abierta según la ruta. La ficha de una persona pertenece a «Personas». */
export function useVista(): { id: string; titulo: string; grupo?: Grupo } {
  const tramo = useLocation().pathname.slice(BASE_ESTADISTICAS.length + 1).split('/')[0] || 'resumen', id = tramo === 'persona' ? 'personas' : tramo;
  const grupo = GRUPOS.find((g) => g.vistas.some((v) => v.id === id)), v = grupo?.vistas.find((x) => x.id === id);
  return { id, titulo: v?.titulo ?? v?.texto ?? 'Estadísticas', grupo };
}
/** Última vista abierta en cada grupo, para volver a ella al tocar la pestaña. Informes parte siempre por los listos. */
const ultima: Record<string, string> = {};

/** Navegación de Estadísticas: una fila con las cinco entradas y, debajo, las vistas de la entrada abierta si tiene más de una. */
export function NavEstadisticas() {
  const { id, grupo } = useVista();
  if (grupo && grupo.id !== 'informes') ultima[grupo.id] = id;
  return (
    <div className="no-imprimir flex min-w-0 flex-col">
      <nav aria-label="Secciones de estadísticas" className="flex justify-between gap-x-1 border-b border-linea sm:justify-start sm:gap-x-7">
        {GRUPOS.map((g) => {
          const on = g.id === grupo?.id;
          return (
            <Link key={g.id} to={`${BASE_ESTADISTICAS}/${ultima[g.id] ?? g.vistas[0].id}`} aria-current={on ? 'page' : undefined}
              className={cn('-mb-px flex min-h-11 items-center border-b-[3px] px-0.5 text-[13px] whitespace-nowrap no-underline min-[400px]:text-[14px]', on ? 'border-pri font-semibold text-pri' : 'border-transparent font-medium text-tinta2 hover:text-tinta')}>{g.texto}</Link>
          );
        })}
      </nav>
      {grupo && grupo.vistas.length > 1 && (
        <nav aria-label={`Vistas de ${grupo.texto}`} className="flex flex-wrap gap-x-4 pt-1 sm:gap-x-6">
          {grupo.vistas.map((v) => (
            <Link key={v.id} to={`${BASE_ESTADISTICAS}/${v.id}`} aria-current={v.id === id ? 'page' : undefined}
              className={cn('flex min-h-11 items-center text-[13px] whitespace-nowrap no-underline', v.id === id ? 'font-semibold text-tinta' : 'text-tinta2 hover:text-tinta')}>
              <span className={cn('border-b-2 py-0.5', v.id === id ? 'border-tinta' : 'border-transparent')}>{v.texto}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
