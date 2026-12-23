import { useCallback, useMemo, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import * as api from '@/api';
import { Card, ErrorState, IconButton, Skeleton, Spinner, TRAZO, useToast } from '@/components/ui';
import { cn } from '@/lib/formato';
import { hoyISO } from '@/lib/fechas';
import { filtrar, prep, SECCIONES, type Ctx, type Filtros } from '@/lib/estadisticas';
import { memoria, ProveedorEstadisticas, type OpcionesSeccion, type ValorEstadisticas } from './contexto';
import { BarraPeriodo, MenuExportar } from './Filtros';
import { BASE_ESTADISTICAS as BASE, NavEstadisticas, useVista } from './Navegacion';
import { DialogoInforme } from './Informe';
import Actos from './secciones/Actos';
import Asistencia from './secciones/Asistencia';
import Calendario from './secciones/Calendario';
import { Aspirantes, Canjes } from './secciones/Grupo';
import Guardias from './secciones/Guardias';
import Horas from './secciones/Horas';
import Horarios from './secciones/Horarios';
import Llamados from './secciones/Llamados';
import Maquinas from './secciones/Maquinas';
import Persona from './secciones/Persona';
import Pdfs from './secciones/Pdfs';
import Resumen from './secciones/Resumen';
import Top from './secciones/Top';

/** Vistas que no usan el período general: el calendario tiene sus propios filtros y los llamados se buscan por fecha. */
const SIN_PERIODO = ['calendario', 'llamados'];
const PANTALLAS: Record<string, JSX.Element> = {
  resumen: <Resumen />, maquinas: <Maquinas />, actos: <Actos />, horarios: <Horarios />, top: <Top />, asistencia: <Asistencia />,
  canjes: <Canjes />, aspirantes: <Aspirantes />, guardias: <Guardias />, calendario: <Calendario />, persona: <Persona />, llamados: <Llamados />, pdfs: <Pdfs />,
};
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
  const indice = id !== 'calendario';
  const q = useQuery({ queryKey: ['stats-datos'], queryFn: api.pdAdminStatsDatos, staleTime: Infinity });
  const datos = useMemo(() => (q.data ? prep(q.data) : null), [q.data]);
  const [f, setFiltros] = useState<Filtros>(memoria.f);
  const [op, setOpciones] = useState<OpcionesSeccion>(memoria.op);
  const [informe, setInforme] = useState(false);
  const hoy = hoyISO();
  const setF = useCallback((n: Filtros) => { memoria.f = n; setFiltros(n); }, []);
  const setOp = useCallback((c: Partial<OpcionesSeccion>) => setOpciones((o) => (memoria.op = { ...o, ...c })), []);
  const valor = useMemo((): ValorEstadisticas | null => {
    if (!datos) return null;
    const ctx: Ctx = { datos, f, hoy };
    return { datos, f, F: filtrar(datos, f), ctx, hoy, op, setOp, setF };
  }, [datos, f, hoy, op, setOp, setF]);
  const actualizar = async () => {
    const r = await q.refetch();
    if (r.isError) toast.error('No se pudieron actualizar los datos. Intenta de nuevo.'); else toast.ok('Datos actualizados.');
  };

  return (
    <div className={cn('es-raiz flex min-w-0 flex-col gap-4', indice && 'xl:flex-row xl:gap-8')}>
      <style>{ESTILOS}</style>
      <NavEstadisticas indice={indice} />
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <div className="flex items-center gap-1.5">
          <h2 className="titulo min-w-0 flex-1 text-[24px] leading-[1.1] text-balance xl:text-[28px]">{titulo}</h2>
          <IconButton etiqueta="Actualizar datos" className="no-imprimir" onClick={actualizar} disabled={q.isFetching}>{q.isFetching && !q.isPending ? <Spinner /> : <RefreshCw size={18} strokeWidth={TRAZO} />}</IconButton>
          {valor && <div className="no-imprimir"><MenuExportar onInforme={() => setInforme(true)} /></div>}
        </div>
        {q.isPending ? <Cargando />
          : q.isError || !valor ? <Card><ErrorState titulo="No se pudieron cargar las estadísticas" error={q.error} onReintentar={() => void q.refetch()} /></Card>
          : (
            <ProveedorEstadisticas value={valor}>
              {!SIN_PERIODO.includes(id) && <BarraPeriodo f={f} setF={setF} datos={valor.datos} F={valor.F} hoy={hoy} />}
              <Routes>
                <Route index element={<Navigate to={`${BASE}/resumen`} replace />} />
                <Route path="horas" element={<Horas />} />
                <Route path="persona/:clave" element={<Persona />} />
                {SECCIONES.map((s) => <Route key={s.id} path={s.id} element={PANTALLAS[s.id]} />)}
                <Route path="general" element={<Navigate to={`${BASE}/asistencia`} replace />} />
                <Route path="*" element={<Navigate to={`${BASE}/resumen`} replace />} />
              </Routes>
              <DialogoInforme abierto={informe} onCerrar={() => setInforme(false)} />
            </ProveedorEstadisticas>
          )}
      </div>
    </div>
  );
}
