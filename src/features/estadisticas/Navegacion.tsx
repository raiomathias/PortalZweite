import { type ComponentType } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Activity, BedDouble, FileText, LayoutDashboard, PhoneCall, Users, type LucideProps } from 'lucide-react';
import { TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';

export const BASE_ESTADISTICAS = '/admin/estadisticas';
interface Vista { id: string; texto: string }
interface Grupo { id: string; texto: string; icono: ComponentType<LucideProps>; vistas: Vista[] }
/** Las 13 secciones agrupadas en 6 pestañas. Las rutas de cada sección no cambian. */
export const GRUPOS: Grupo[] = [
  { id: 'resumen', texto: 'Resumen', icono: LayoutDashboard, vistas: [{ id: 'resumen', texto: 'Resumen' }] },
  { id: 'actividad', texto: 'Actividad', icono: Activity, vistas: [{ id: 'maquinas', texto: 'Máquinas' }, { id: 'actos', texto: 'Actos de servicio' }, { id: 'horarios', texto: 'Horarios' }] },
  { id: 'asistencia', texto: 'Asistencia', icono: Users, vistas: [
    { id: 'top', texto: 'Mejores 10' }, { id: 'asistencia', texto: 'General' }, { id: 'canjes', texto: 'Canjes' }, { id: 'aspirantes', texto: 'Aspirantes' }, { id: 'persona', texto: 'Por persona' },
  ] },
  { id: 'guardias', texto: 'Guardias', icono: BedDouble, vistas: [{ id: 'guardias', texto: 'Indicadores' }, { id: 'calendario', texto: 'Calendario' }] },
  { id: 'llamados', texto: 'Llamados', icono: PhoneCall, vistas: [{ id: 'llamados', texto: 'Asistencia por llamado' }] },
  { id: 'pdfs', texto: 'PDFs', icono: FileText, vistas: [{ id: 'pdfs', texto: 'PDFs' }] },
];
/** Última vista abierta en cada grupo, para volver a ella al tocar la pestaña. */
const ultima: Record<string, string> = {};

/**
 * Navegación de Estadísticas en dos niveles. Pestañas: grilla de 3 × 2 en pantallas angostas (ícono sobre el texto
 * bajo 340 px) y una sola fila desde ~560 px de ancho disponible. Vistas internas (Actividad y Asistencia): botones que pasan a la línea
 * siguiente en vez de deslizarse.
 */
export function NavEstadisticas() {
  const loc = useLocation();
  const actual = loc.pathname.slice(BASE_ESTADISTICAS.length + 1).split('/')[0] || 'resumen';
  const grupo = GRUPOS.find((g) => g.vistas.some((v) => v.id === actual)) ?? GRUPOS[0];
  ultima[grupo.id] = actual;
  return (
    <div className="no-imprimir @container flex flex-col gap-2.5">
      <nav aria-label="Secciones de estadísticas" className="grid grid-cols-3 gap-1 rounded-[14px] bg-surf2 p-1 @[560px]:grid-cols-6">
        {GRUPOS.map((g) => {
          const on = g.id === grupo.id, I = g.icono;
          return (
            <NavLink key={g.id} to={`${BASE_ESTADISTICAS}/${ultima[g.id] ?? g.vistas[0].id}`} aria-current={on ? 'page' : undefined}
              className={cn('flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 text-[12px] font-semibold no-underline transition-colors duration-150 @[340px]:flex-row @[340px]:gap-1.5 @[340px]:px-2 @[340px]:text-[13.5px]',
                on ? 'bg-surf text-pri shadow-sm' : 'text-tinta2 hover:text-tinta')}>
              <I size={18} strokeWidth={TRAZO} className="shrink-0" aria-hidden /><span className="truncate">{g.texto}</span>
            </NavLink>
          );
        })}
      </nav>
      {grupo.vistas.length > 1 && (
        <nav aria-label={`Vistas de ${grupo.texto}`} className="flex flex-wrap gap-1.5">
          {grupo.vistas.map((v) => (
            <NavLink key={v.id} to={`${BASE_ESTADISTICAS}/${v.id}`} aria-current={v.id === actual ? 'page' : undefined}
              className={cn('flex h-9 items-center rounded-full border px-3.5 text-[13px] whitespace-nowrap no-underline',
                v.id === actual ? 'border-pri-soft bg-pri-soft font-semibold text-pri-ink' : 'border-linea bg-surf text-tinta2 hover:text-tinta')}>
              {v.texto}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
