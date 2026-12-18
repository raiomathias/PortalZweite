import { useCallback, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import * as api from '@/api';
import { Button, Card, ErrorState, KpisSkeleton, Skeleton, TRAZO, useToast } from '@/components/ui';
import { hoyISO } from '@/lib/fechas';
import { filtrar, prep, SECCIONES, type Ctx, type Filtros } from '@/lib/estadisticas';
import { memoria, ProveedorEstadisticas, type OpcionesSeccion, type ValorEstadisticas } from './contexto';
import { PanelFiltros } from './Filtros';
import { NavEstadisticas } from './Navegacion';
import { DialogoInforme } from './Informe';
import Actos from './secciones/Actos';
import Asistencia from './secciones/Asistencia';
import Calendario from './secciones/Calendario';
import { Aspirantes, Canjes } from './secciones/Grupo';
import Guardias from './secciones/Guardias';
import Horarios from './secciones/Horarios';
import Llamados from './secciones/Llamados';
import Maquinas from './secciones/Maquinas';
import Persona from './secciones/Persona';
import Pdfs from './secciones/Pdfs';
import Resumen from './secciones/Resumen';
import Top from './secciones/Top';

const BASE = '/admin/estadisticas';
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
    <div aria-busy className="flex flex-col gap-3">
      <span className="sr-only">Cargando estadísticas…</span>
      <Skeleton className="h-[52px] rounded-[14px]" />
      <KpisSkeleton n={8} />
      <Card className="flex flex-col gap-3"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-[200px] rounded-[10px]" /></Card>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="flex flex-col gap-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-[150px] rounded-[10px]" /></Card>
        <Card className="flex flex-col gap-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-[150px] rounded-[10px]" /></Card>
      </div>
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
  // El calendario tiene sus propios filtros (jefe, reportante, fechas, tipo); los generales no le aplican.
  const enCalendario = useLocation().pathname.startsWith(`${BASE}/calendario`);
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
    return { datos, f, F: filtrar(datos, f), ctx, hoy, op, setOp };
  }, [datos, f, hoy, op, setOp]);
  const actualizar = async () => {
    const r = await q.refetch();
    if (r.isError) toast.error('No se pudieron actualizar los datos. Intenta de nuevo.'); else toast.ok('Datos actualizados.');
  };

  return (
    <div className="es-raiz flex min-w-0 flex-col gap-3.5">
      <style>{ESTILOS}</style>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-[240px]">
          <h2 className="titulo text-[22px] leading-[1.15]">Estadísticas</h2>
          <p className="mt-0.5 text-[12.5px] text-tinta2">Partes de emergencia y guardias. Todos los gráficos respetan los filtros.</p>
        </div>
        <Button variante="secundario" tam="sm" className="no-imprimir h-11 lg:h-9" onClick={actualizar} cargando={q.isFetching && !q.isPending} disabled={q.isPending}
          icono={<RefreshCw size={16} strokeWidth={TRAZO} />}>Actualizar datos</Button>
      </div>
      {q.isPending ? <Cargando />
        : q.isError || !valor ? <Card><ErrorState titulo="No se pudieron cargar las estadísticas" error={q.error} onReintentar={() => void q.refetch()} /></Card>
        : (
          <ProveedorEstadisticas value={valor}>
            {!enCalendario && <PanelFiltros f={f} setF={setF} datos={valor.datos} F={valor.F} hoy={hoy} onInforme={() => setInforme(true)} />}
            <NavEstadisticas />
            <Routes>
              <Route index element={<Navigate to={`${BASE}/resumen`} replace />} />
              {SECCIONES.map((s) => <Route key={s.id} path={s.id} element={PANTALLAS[s.id]} />)}
              <Route path="general" element={<Navigate to={`${BASE}/asistencia`} replace />} />
              <Route path="*" element={<Navigate to={`${BASE}/resumen`} replace />} />
            </Routes>
            <DialogoInforme abierto={informe} onCerrar={() => setInforme(false)} />
          </ProveedorEstadisticas>
        )}
    </div>
  );
}
