import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Card, ErrorState, Skeleton, useToast } from '@/components/ui';
import { lazyConRecarga } from '@/lib/recarga';
import { ProveedorEstadisticas, useEstadisticas, type OpcionesSeccion } from './contexto';
import { BarraPeriodo, MenuMas } from './Filtros';
import { BASE_ESTADISTICAS as BASE, NavEstadisticas, useVista } from './Navegacion';
import { useDatosEstadisticas } from './useDatosEstadisticas';
import Actos from './secciones/Actos';
import Guardias from './secciones/Guardias';
import Horarios from './secciones/Horarios';
import Llamados from './secciones/Llamados';
import Maquinas from './secciones/Maquinas';
import Persona from './secciones/Persona';
import Personas from './secciones/Personas';
import Pdfs from './secciones/Pdfs';
import Resumen from './secciones/Resumen';

/** Vistas que no usan el período general: los informes eligen el suyo. */
const SIN_PERIODO = ['pdfs', 'informe'];
const InformePersonalizado = lazyConRecarga(() => import('./personalizado/InformePersonalizado'));
/** Vistas que se juntaron en otras: los enlaces guardados abren la nueva, ya filtrada. */
const ANTERIORES: Array<[ruta: string, a: string, op?: Partial<OpcionesSeccion>]> = [
  ['horas', 'resumen'], ['persona', 'personas'], ['general', 'personas'], ['asistencia', 'personas', { perDato: 'asistencia', perCat: 'todas' }], ['top', 'personas', { perCat: 'todas' }],
  ['canjes', 'personas', { perCat: 'confederados' }], ['aspirantes', 'personas', { perCat: 'aspirantes' }], ['emergencias', 'llamados'], ['informes', 'pdfs'], ['plantillas', 'informe'],
];
function Redirigir({ a, op }: { a: string; op?: Partial<OpcionesSeccion> }) {
  const { setOp } = useEstadisticas(), nav = useNavigate();
  useEffect(() => { if (op) setOp(op); nav(`${BASE}/${a}`, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
/** Al imprimir: todo visible aunque no se haya desplazado hasta ahí, y sin cortar tarjetas entre páginas. */
const ESTILOS = `
.es-espera { opacity: 0; }
@media print {
  .es-espera { opacity: 1 !important; }
  .es-raiz [class*="pz-crecer"] { animation: none !important; }
  .es-raiz * { transition: none !important; }
  .es-tarjeta { break-inside: avoid; }
  .es-raiz { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

function Cargando() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <span className="sr-only">Cargando estadísticas…</span>
      <Skeleton className="h-11 rounded-[11px]" />
      <Card className="flex flex-col gap-6 p-6"><Skeleton className="h-16 w-2/5" /><Skeleton className="h-[240px] rounded-[10px]" /><Skeleton className="h-4 w-3/5" /><Skeleton className="h-4 w-2/5" /></Card>
    </div>
  );
}

/**
 * Estadísticas del panel admin (partes de emergencia y guardias). Todos los datos llegan con una sola
 * consulta (`pd_admin_stats_datos`) y se filtran y agregan en el navegador. Solo contenido: la página y
 * las pestañas principales las pone el panel.
 */
export default function EstadisticasRutas() {
  const toast = useToast();
  const { id, titulo } = useVista();
  const { q, valor } = useDatosEstadisticas(Infinity);
  const actualizar = async () => {
    const r = await q.refetch();
    if (r.isError) toast.error('No se pudieron actualizar los datos. Intenta de nuevo.'); else toast.ok('Datos actualizados.');
  };

  return (
    <div className="es-raiz flex min-w-0 flex-col gap-4">
      <style>{ESTILOS}</style>
      <NavEstadisticas />
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <div className="flex items-center gap-1.5">
          <h2 className="titulo min-w-0 flex-1 text-[24px] leading-[1.1] text-balance xl:text-[28px]">{titulo}</h2>
          <div className="no-imprimir"><MenuMas onActualizar={() => void actualizar()} actualizando={q.isFetching && !q.isPending} imprimir={!SIN_PERIODO.includes(id)} /></div>
        </div>
        {q.isPending ? <Cargando />
          : q.isError || !valor ? <Card><ErrorState titulo="No se pudieron cargar las estadísticas" error={q.error} onReintentar={() => void q.refetch()} /></Card>
          : (
            <ProveedorEstadisticas value={valor}>
              {!SIN_PERIODO.includes(id) && <BarraPeriodo />}
              <Routes>
                <Route path="resumen" element={<Resumen />} />
                <Route path="llamados" element={<Llamados />} />
                <Route path="actos" element={<Actos />} />
                <Route path="maquinas" element={<Maquinas />} />
                <Route path="horarios" element={<Horarios />} />
                <Route path="personas" element={<Personas />} />
                <Route path="persona/:clave" element={<Persona />} />
                <Route path="guardias" element={<Guardias />} />
                <Route path="pdfs" element={<Pdfs />} />
                <Route path="informe" element={<Suspense fallback={<Cargando />}><InformePersonalizado /></Suspense>} />
                {ANTERIORES.map(([r, a, op]) => <Route key={r} path={r} element={<Redirigir key={r} a={a} op={op} />} />)}
                <Route path="*" element={<Navigate to={`${BASE}/resumen`} replace />} />
              </Routes>
            </ProveedorEstadisticas>
          )}
      </div>
    </div>
  );
}
