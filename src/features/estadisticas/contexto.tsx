import { createContext, useContext } from 'react';
import type { Ctx, DatosStats, Filtrado, Filtros, NivelActo } from '@/lib/estadisticas';

export type DatoPersonas = 'asistencia' | 'horas' | 'guardias';
export type OrdenPartes = 'recientes' | 'horas' | 'asistentes';
/** Opciones propias de cada sección (se conservan al cambiar de subpestaña). */
export interface OpcionesSeccion {
  actoNivel: NivelActo; /** «Personas»: de qué categoría y qué dato se muestra. */ perCat: string; perDato: DatoPersonas; /** «Partes»: por qué se ordenan. */ parOrden: OrdenPartes; /** Última persona consultada (preselecciona la ficha en PDF). */ persona: string;
  llamado: { fecha: string; q: string };
}
export const OPCIONES_INICIALES: OpcionesSeccion = { actoNivel: 'detalle', perCat: 'todas', perDato: 'asistencia', parOrden: 'recientes', persona: '', llamado: { fecha: '', q: '' } };

/** Filtros y opciones se recuerdan mientras dure la sesión, aunque se salga de Estadísticas. `f` es nulo hasta que se abre por primera vez (año en curso). */
export const memoria: { f: Filtros | null; /** Los de «Informes en PDF», que tienen sus propias fechas. */ informes: Filtros | null; op: OpcionesSeccion } = { f: null, informes: null, op: OPCIONES_INICIALES };

export interface ValorEstadisticas {
  datos: DatosStats; f: Filtros; F: Filtrado; /** Para las funciones de cálculo: su «hasta» no pasa de hoy. */ ctx: Ctx; hoy: string;
  op: OpcionesSeccion; setOp: (cambio: Partial<OpcionesSeccion>) => void;
  /** Cambia los filtros generales. */
  setF: (f: Filtros) => void;
}
const Contexto = createContext<ValorEstadisticas | null>(null);
export const ProveedorEstadisticas = Contexto.Provider;
export function useEstadisticas(): ValorEstadisticas {
  const c = useContext(Contexto);
  if (!c) throw new Error('useEstadisticas fuera de Estadísticas');
  return c;
}

export const OPCIONES_CATEGORIA: Array<[string, string]> = [['todas', 'Todas'], ['activos', 'Activos'], ['honorarios', 'Honorarios'], ['confederados', 'Canjes'], ['aspirantes', 'Aspirantes']];
