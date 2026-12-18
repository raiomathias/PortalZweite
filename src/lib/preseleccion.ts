/** Preselección de asistencia: cómo se arma en pantalla y cómo se convierte en tramos de fecha y hora. */
import type { Tramo } from '@/api/types';
import { diasEntre, esHora, fFecha, sumarDias } from './fechas';

export type ModoPreseleccion = 'dias' | 'bloque' | 'franja';
export interface DiaFranja { fecha: string; hi: string; ht: string; activo: boolean }
export interface ConfigPreseleccion {
  modo: ModoPreseleccion;
  /** Fechas aaaa-mm-dd. En «bloque», `desde`+`hi` es el inicio y `hasta`+`ht` el término. */
  desde: string; hasta: string; hi: string; ht: string;
  /** Solo «franja»: un horario por día, editable uno a uno. */
  dias: DiaFranja[];
}
export const MAX_DIAS = 120;

export const configVacia = (hoy: string): ConfigPreseleccion => ({ modo: 'dias', desde: hoy, hasta: hoy, hi: '', ht: '', dias: [] });

/** Días de `desde` a `hasta` (incluidos); vacío si el rango no es válido o es muy largo. */
export function diasDelRango(desde: string, hasta: string): string[] {
  if (!desde || !hasta) return [];
  const n = diasEntre(desde, hasta);
  if (n < 0 || n >= MAX_DIAS) return [];
  return Array.from({ length: n + 1 }, (_, i) => sumarDias(desde, i));
}

/** Rehace la lista de días de la franja: conserva lo editado en los días que siguen en el rango; los nuevos toman el horario común. */
export function sincronizarDias(c: ConfigPreseleccion): DiaFranja[] {
  const previos = new Map(c.dias.map((d) => [d.fecha, d]));
  return diasDelRango(c.desde, c.hasta).map((f) => previos.get(f) ?? { fecha: f, hi: c.hi, ht: c.ht, activo: true });
}

/** Un tramo de un día; si el término es menor o igual al inicio, termina al día siguiente. */
function tramoDia(fecha: string, hi: string, ht: string): Tramo {
  return { inicio: `${fecha}T${hi}`, fin: ht > hi ? `${fecha}T${ht}` : `${sumarDias(fecha, 1)}T${ht}` };
}

/** Error legible o null si la configuración es válida. */
export function validarConfig(c: ConfigPreseleccion): string | null {
  if (!c.desde) return 'Indica la fecha de inicio.';
  if (c.modo !== 'bloque' && !c.hasta) return 'Indica la fecha de término.';
  if (c.modo === 'bloque') {
    if (!c.hasta) return 'Indica la fecha de término.';
    if (!esHora(c.hi) || !esHora(c.ht)) return 'Indica la hora de inicio y de término (HH:MM).';
    if (`${c.hasta}T${c.ht}` <= `${c.desde}T${c.hi}`) return 'El término debe ser después del inicio.';
    return null;
  }
  const n = diasEntre(c.desde, c.hasta);
  if (n < 0) return 'La fecha de término no puede ser anterior a la de inicio.';
  if (n >= MAX_DIAS) return `El rango no puede superar ${MAX_DIAS} días.`;
  if (c.modo === 'franja') {
    const activos = c.dias.filter((d) => d.activo);
    if (!activos.length) return 'Deja al menos un día activo.';
    const malo = activos.find((d) => !esHora(d.hi) || !esHora(d.ht) || d.hi === d.ht);
    if (malo) return `Revisa el horario del ${fFecha(malo.fecha)} (HH:MM, inicio distinto del término).`;
  }
  return null;
}

/** Tramos que se guardan. Supone una configuración válida. */
export function tramosDe(c: ConfigPreseleccion): Tramo[] {
  if (c.modo === 'dias') return [{ inicio: `${c.desde}T00:00`, fin: `${c.hasta}T23:59` }];
  if (c.modo === 'bloque') return [{ inicio: `${c.desde}T${c.hi}`, fin: `${c.hasta}T${c.ht}` }];
  return c.dias.filter((d) => d.activo).map((d) => tramoDia(d.fecha, d.hi, d.ht));
}

/** Resumen corto para la lista. */
export function resumenConfig(c: Partial<ConfigPreseleccion> | undefined, tramos: Tramo[]): string {
  const rango = (a: string, b: string) => (a === b ? fFecha(a) : `${fFecha(a)} al ${fFecha(b)}`);
  if (c?.modo === 'dias' && c.desde && c.hasta) return `Día completo · ${rango(c.desde, c.hasta)}`;
  if (c?.modo === 'bloque' && c.desde && c.hasta) return `Desde ${fFecha(c.desde)} ${c.hi} hasta ${fFecha(c.hasta)} ${c.ht}`;
  if (c?.modo === 'franja' && c.desde && c.hasta) {
    const act = (c.dias ?? []).filter((d) => d.activo);
    const iguales = act.every((d) => d.hi === act[0]?.hi && d.ht === act[0]?.ht);
    return `${rango(c.desde, c.hasta)} · ${iguales && act[0] ? `${act[0].hi} a ${act[0].ht} cada día` : `${act.length} días con horario propio`}`;
  }
  if (!tramos.length) return '—';
  return `${fFecha(tramos[0].inicio.slice(0, 10))} ${tramos[0].inicio.slice(11)} a ${fFecha(tramos[tramos.length - 1].fin.slice(0, 10))} ${tramos[tramos.length - 1].fin.slice(11)}`;
}
