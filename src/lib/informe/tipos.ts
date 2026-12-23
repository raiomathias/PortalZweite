/** Contenido de un informe, sin formato: el PDF, el Excel y la vista en pantalla dibujan estos mismos datos. */
import type { Ctx, DatosStats, Filtrado, Filtros } from '../estadisticas';
import type { EtiquetaTiempo } from '../estadisticasVistas';

/** `horas` y `dur` llegan en minutos; `pct`, de 0 a 100; `fecha`, aaaa-mm-dd. */
export type TipoCol = 'texto' | 'num' | 'pct' | 'fecha' | 'horas' | 'dur';
export type Celda = string | number | null | undefined;
export interface Col { k: string; t: string; tipo: TipoCol; /** Peso relativo del ancho (1 = una columna numérica). */ ancho?: number }
export type FilaInf = Record<string, Celda>;
export interface TablaInf { cols: Col[]; filas: FilaInf[]; total?: FilaInf }
export interface CifraInf { t: string; txt: string; d?: string; /** Valor para Excel, si es un número. */ n?: number; tipo?: TipoCol }

export type FmtGraf = 'num' | 'horas';
export interface SerieInf { n: string; v: Array<number | null> }
export interface BarraInf { t: string; v: number; txt: string; /** Puesto (los empates lo comparten). */ puesto?: number; /** Desglose del valor en las partes de la leyenda. */ partes?: number[] }
export type Grafico =
  | { tipo: 'columnas'; etiquetas: EtiquetaTiempo[]; series: SerieInf[]; apilado?: boolean; fmt?: FmtGraf }
  | { tipo: 'lineas'; etiquetas: EtiquetaTiempo[]; series: SerieInf[] }
  | { tipo: 'multiples'; etiquetas: EtiquetaTiempo[]; series: SerieInf[] }
  | { tipo: 'barras'; items: BarraInf[]; leyenda?: string[] }
  | { tipo: 'calor'; filas: string[]; cols: string[]; M: number[][] };

export interface Contenido {
  cifras?: CifraInf[]; grafico?: Grafico; tabla?: TablaInf; notas?: string[];
  /** Sin datos: qué pasó. Reemplaza al resto. */
  vacio?: string;
  /** Una parte por persona o por parte de emergencia, cada una con su título. */
  grupos?: Array<{ titulo: string; c: Contenido }>; /** Encabezado de la columna que identifica al grupo en Excel. */ colGrupo?: string;
}

/** `ambos`: gráfico y tabla. */
export type Forma = 'cifras' | 'grafico' | 'tabla' | 'ambos';
export type ValorOp = string | boolean | string[];
export type Valores = Record<string, ValorOp>;
interface Base { k: string; t: string; ayuda?: string; /** Solo tiene efecto si se muestra de esta forma. */ solo?: 'grafico' | 'tabla' }
export type Opcion =
  | (Base & { tipo: 'lista'; ops: Array<[string, string]>; ini: string })
  | (Base & { tipo: 'si'; ini: boolean })
  | (Base & { tipo: 'varios'; ops: Array<[string, string]>; ini: string[] })
  | (Base & { tipo: 'personas' })
  | (Base & { tipo: 'partes' });

/** Filtros que una estadística puede cambiar solo para sí misma; vacío = los del informe. */
export type FiltroPropio = 'gran' | 'acto' | 'maq' | 'asis' | 'gt' | 'rentado';
export interface Entrada { datos: DatosStats; F: Filtrado; f: Filtros; ctx: Ctx; hoy: string }
export interface Estadistica {
  id: string; /** Sección del índice de Estadísticas. */ vista: string; nombre: string; detalle: string;
  formas: Forma[]; opciones: Opcion[]; filtros: FiltroPropio[];
  /** Filtros del informe que esta estadística no usa. */ fijos?: Partial<Filtros>;
  /** Título que lleva en el informe según lo elegido. */
  titulo?: (o: Valores) => string;
  generar: (x: Entrada, o: Valores) => Contenido;
}
