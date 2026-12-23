import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/lib/formato';

export const BASE_ESTADISTICAS = '/admin/estadisticas';
interface Vista { id: string; /** Título de la pantalla y nombre en el índice. */ texto: string; /** Nombre en la segunda fila de pestañas del celular. */ corto?: string }
interface Grupo { id: string; texto: string; corto?: string; vistas: Vista[] }
/**
 * Índice de Estadísticas: cinco grupos, uno por pregunta (cuánto, cuántas horas, qué emergencias, quiénes, guardias).
 * Los informes en PDF no son una estadística: quedan aparte y también en «Exportar». Las rutas de cada vista no cambian.
 */
export const GRUPOS: Grupo[] = [
  { id: 'resumen', texto: 'Resumen', vistas: [{ id: 'resumen', texto: 'Resumen' }] },
  { id: 'horas', texto: 'Horas hombre', corto: 'Horas', vistas: [{ id: 'horas', texto: 'Horas hombre' }] },
  { id: 'emergencias', texto: 'Emergencias', vistas: [
    { id: 'actos', texto: 'Actos de servicio', corto: 'Actos' }, { id: 'maquinas', texto: 'Máquinas' }, { id: 'horarios', texto: 'Horarios' }, { id: 'llamados', texto: 'Asistencia por llamado', corto: 'Por llamado' },
  ] },
  { id: 'personas', texto: 'Personas', vistas: [
    { id: 'persona', texto: 'Por persona' }, { id: 'top', texto: 'Ranking' }, { id: 'asistencia', texto: 'Asistencia general', corto: 'Asistencia' }, { id: 'canjes', texto: 'Canjes' }, { id: 'aspirantes', texto: 'Aspirantes' },
  ] },
  { id: 'guardias', texto: 'Guardias', vistas: [{ id: 'guardias', texto: 'Indicadores' }, { id: 'calendario', texto: 'Calendario' }] },
];
export const PDFS: Vista = { id: 'pdfs', texto: 'Informes en PDF' };
/** Títulos que necesitan más contexto que su nombre en el índice. */
const TITULOS: Record<string, string> = { guardias: 'Indicadores de guardias', calendario: 'Calendario de guardias', top: 'Ranking de asistencia' };

/** Vista abierta según la ruta. */
export function useVista(): { id: string; titulo: string; grupo?: Grupo } {
  const id = useLocation().pathname.slice(BASE_ESTADISTICAS.length + 1).split('/')[0] || 'resumen';
  const grupo = GRUPOS.find((g) => g.vistas.some((v) => v.id === id));
  const v = grupo?.vistas.find((x) => x.id === id) ?? PDFS;
  return { id, titulo: TITULOS[id] ?? v.texto, grupo };
}
/** Última vista abierta en cada grupo, para volver a ella al tocar la pestaña. */
const ultima: Record<string, string> = {};

/**
 * Navegación de Estadísticas. En pantallas anchas es un índice fijo a la izquierda con todas las vistas a la vista;
 * en las demás, una fila con los cinco grupos y, debajo, las vistas del grupo abierto (sin deslizar).
 * El calendario de guardias necesita todo el ancho (siete columnas con nombres): ahí se usa siempre la segunda forma.
 */
export function NavEstadisticas({ indice }: { indice: boolean }) {
  const { id, grupo } = useVista();
  if (grupo) ultima[grupo.id] = id;
  const item = (v: Vista) => (
    <NavLink key={v.id} to={`${BASE_ESTADISTICAS}/${v.id}`} aria-current={v.id === id ? 'page' : undefined}
      className={cn('relative flex min-h-9 items-center rounded-r-[8px] border-l-2 pr-2 pl-3 text-[13.5px] no-underline',
        v.id === id ? 'border-pri bg-pri-soft font-semibold text-pri-ink' : 'border-linea text-tinta2 hover:border-tinta3 hover:text-tinta')}>{v.texto}</NavLink>
  );
  const bloque = (texto: string, vistas: Vista[]) => (
    <div key={texto} role="group" aria-label={texto}>
      <p className="mb-1 text-[12px] font-semibold text-tinta3">{texto}</p>
      {vistas.map(item)}
    </div>
  );
  return (
    <>
      {indice && (
        <nav aria-label="Secciones de estadísticas" className="no-imprimir sticky top-[132px] hidden w-[184px] shrink-0 flex-col gap-4 self-start xl:flex">
          {bloque('General', GRUPOS.filter((g) => g.vistas.length === 1).map((g) => g.vistas[0]))}
          {GRUPOS.filter((g) => g.vistas.length > 1).map((g) => bloque(g.texto, g.vistas))}
          {bloque('Documentos', [PDFS])}
        </nav>
      )}

      <div className={cn('no-imprimir flex min-w-0 flex-col', indice && 'xl:hidden')}>
        <nav aria-label="Secciones de estadísticas" className="flex justify-between gap-x-1 border-b border-linea sm:justify-start sm:gap-x-7">
          {GRUPOS.map((g) => {
            const on = g.id === grupo?.id;
            return (
              <NavLink key={g.id} to={`${BASE_ESTADISTICAS}/${ultima[g.id] ?? g.vistas[0].id}`} aria-current={on ? 'page' : undefined} aria-label={g.texto}
                className={cn('-mb-px flex min-h-11 items-center border-b-[3px] px-0.5 text-[13px] whitespace-nowrap no-underline min-[400px]:text-[14px]', on ? 'border-pri font-semibold text-pri' : 'border-transparent font-medium text-tinta2 hover:text-tinta')}>
                {g.corto ? <><span className="sm:hidden">{g.corto}</span><span className="max-sm:hidden">{g.texto}</span></> : g.texto}
              </NavLink>
            );
          })}
        </nav>
        {grupo && grupo.vistas.length > 1 && (
          <nav aria-label={`Vistas de ${grupo.texto}`} className="flex flex-wrap gap-x-4 pt-1 sm:gap-x-6">
            {grupo.vistas.map((v) => (
              <NavLink key={v.id} to={`${BASE_ESTADISTICAS}/${v.id}`} aria-current={v.id === id ? 'page' : undefined}
                className={cn('flex min-h-11 items-center text-[13px] whitespace-nowrap no-underline', v.id === id ? 'font-semibold text-tinta' : 'text-tinta2 hover:text-tinta')}>
                <span className={cn('border-b-2 py-0.5', v.id === id ? 'border-tinta' : 'border-transparent')}>{v.corto ?? v.texto}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </>
  );
}
