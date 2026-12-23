import { createContext, useContext } from 'react';
import { FILTROS_INICIALES, type Ctx, type DatosStats, type Filtrado, type Filtros, type MetricaTop, type NivelActo } from '@/lib/estadisticas';

/** Opciones propias de cada sección (se conservan al cambiar de subpestaña). */
export interface OpcionesSeccion {
  actoNivel: NivelActo; topMetrica: MetricaTop; topCat: string; genCat: string; horasCat: string; /** Última persona consultada (preselecciona la ficha en PDF). */ persona: string;
  llamado: { fecha: string; q: string };
}
export const OPCIONES_INICIALES: OpcionesSeccion = { actoNivel: 'detalle', topMetrica: 'partes', topCat: 'todas', genCat: 'todas', horasCat: 'todas', persona: '', llamado: { fecha: '', q: '' } };

/** Filtros y opciones se recuerdan mientras dure la sesión, aunque se salga de Estadísticas (como en la versión anterior). */
export const memoria: { f: Filtros; op: OpcionesSeccion } = { f: FILTROS_INICIALES, op: OPCIONES_INICIALES };

export interface ValorEstadisticas {
  datos: DatosStats; f: Filtros; F: Filtrado; ctx: Ctx; hoy: string;
  op: OpcionesSeccion; setOp: (cambio: Partial<OpcionesSeccion>) => void;
  /** Cambia los filtros generales (la ficha de Personal tiene su propio período y no lo entrega). */
  setF?: (f: Filtros) => void;
}
const Contexto = createContext<ValorEstadisticas | null>(null);
export const ProveedorEstadisticas = Contexto.Provider;
export function useEstadisticas(): ValorEstadisticas {
  const c = useContext(Contexto);
  if (!c) throw new Error('useEstadisticas fuera de Estadísticas');
  return c;
}

export const OPCIONES_CATEGORIA: Array<[string, string]> = [['todas', 'Todas'], ['activos', 'Activos'], ['honorarios', 'Honorarios'], ['confederados', 'Canjes'], ['aspirantes', 'Aspirantes']];
/** Grupo de opciones excluyentes con etiqueta visible (se acomoda en varias líneas en celular). */
export function Opciones<T extends string>({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: T; opciones: Array<[T, string]>; onCambio: (v: T) => void }) {
  return (
    <div className="no-imprimir flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-tinta2">{etiqueta}</span>
      <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-1.5">
        {opciones.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={valor === v} onClick={() => onCambio(v)}
            className={'inline-flex h-11 items-center rounded-full border px-3.5 text-[13px] font-semibold whitespace-nowrap lg:h-9 ' + (valor === v ? 'border-boton bg-boton text-white' : 'border-linea bg-surf text-tinta2 hover:bg-surf2')}>{t}</button>
        ))}
      </div>
    </div>
  );
}
