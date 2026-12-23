/** Cómo se escribe cada valor del informe en el PDF y en pantalla (en Excel va el valor con su formato de celda). */
import { fmtDur, nf } from '../estadisticas';
import { fFecha } from '../fechas';
import { txtHoras } from '../horasHombre';
import type { Celda, Col, Contenido, FilaInf, Forma, TablaInf, TipoCol } from './tipos';

export function escribir(v: Celda, tipo: TipoCol): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'string') return tipo === 'fecha' ? fFecha(v) : v;
  return tipo === 'pct' ? nf(v) + ' %' : tipo === 'horas' ? txtHoras(v) : tipo === 'dur' ? fmtDur(v) : nf(v);
}
/** Tipo de una celda: el de su columna, salvo en tablas cuyas filas miden cosas distintas (`_tipo`). */
export const tipoCelda = (f: FilaInf, c: Col): TipoCol => (c.tipo === 'num' && f._tipo ? (f._tipo as TipoCol) : c.tipo);
/** Fila de totales: las columnas que no suman quedan en blanco. */
export const escribirTotal = (t: TablaInf['total'], c: Col): string => (t && t[c.k] != null ? escribir(t[c.k], c.tipo) : '');
export const esNumero = (t: TipoCol) => t !== 'texto' && t !== 'fecha';

/** Los indicadores como tabla de tres columnas. */
export function tablaCifras(c: Contenido): TablaInf {
  const d = (c.cifras ?? []).some((x) => x.d);
  return { cols: [{ k: 't', t: 'Dato', tipo: 'texto', ancho: 2.4 }, { k: 'v', t: 'Valor', tipo: 'texto', ancho: 1.6 }, ...(d ? [{ k: 'd', t: 'Detalle', tipo: 'texto' as const, ancho: 3 }] : [])], filas: (c.cifras ?? []).map((x) => ({ t: x.t, v: x.txt, d: x.d ?? '' })) };
}
/** Qué se dibuja según la forma elegida; si la forma no aplica, lo que haya. */
export function partesDe(c: Contenido, forma: Forma): { cifras: boolean; grafico: boolean; tabla: TablaInf | null } {
  if (c.cifras) return { cifras: forma !== 'tabla', grafico: false, tabla: forma === 'tabla' ? tablaCifras(c) : null };
  const grafico = !!c.grafico && forma !== 'tabla';
  return { cifras: false, grafico, tabla: c.tabla && (forma === 'tabla' || forma === 'ambos' || !grafico) ? c.tabla : null };
}
