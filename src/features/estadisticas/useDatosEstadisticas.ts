import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as api from '@/api';
import { filtrar, prep, type Filtros } from '@/lib/estadisticas';
import { filtrosIniciales, hastaHoy } from '@/lib/estadisticasVistas';
import { hoyISO } from '@/lib/fechas';
import { memoria, type OpcionesSeccion, type ValorEstadisticas } from './contexto';

/**
 * Datos, período y filtros de Estadísticas. Los usan la sección completa y la ficha de Personal: es la misma consulta
 * (`pd_admin_stats_datos`) y el período elegido se conserva al pasar de una a otra.
 */
export function useDatosEstadisticas(staleTime: number) {
  const hoy = hoyISO();
  const q = useQuery({ queryKey: ['stats-datos'], queryFn: api.pdAdminStatsDatos, staleTime });
  const datos = useMemo(() => (q.data ? prep(q.data) : null), [q.data]);
  const [f, setFiltros] = useState<Filtros>(() => memoria.f ?? filtrosIniciales(hoy));
  const [op, setOpciones] = useState<OpcionesSeccion>(memoria.op);
  const setF = useCallback((n: Filtros) => { memoria.f = n; setFiltros(n); }, []);
  const setOp = useCallback((c: Partial<OpcionesSeccion>) => setOpciones((o) => (memoria.op = { ...o, ...c })), []);
  const valor = useMemo((): ValorEstadisticas | null => (datos ? { datos, f, F: filtrar(datos, f), ctx: { datos, f: hastaHoy(datos, f, hoy), hoy }, hoy, op, setOp, setF } : null), [datos, f, hoy, op, setOp, setF]);
  return { q, valor };
}
