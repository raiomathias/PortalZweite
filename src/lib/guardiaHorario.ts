import { esFeriado } from './feriados';
import { sumarDias } from './fechas';

export type TipoGuardia = 'Diurna' | 'Nocturna';
export interface Horario { ingreso: string; egreso: string }

const diaSemana = (f: string) => new Date(f + 'T12:00:00Z').getUTCDay();
export const esFinDeSemanaOFeriado = (f: string) => diaSemana(f) === 0 || diaSemana(f) === 6 || esFeriado(f);

/**
 * Horario habitual (se puede cambiar en cada guardia). La diurna va de 12:00 a 20:00. La fecha de una nocturna es la del día en que empieza (20:00); termina a la mañana siguiente:
 * a las 07:00, o a las 11:00 si esa mañana es sábado, domingo o feriado.
 */
export function horarioHabitual(tipo: TipoGuardia, fecha: string): Horario {
  if (tipo === 'Diurna') return { ingreso: '12:00', egreso: '20:00' };
  return { ingreso: '20:00', egreso: esFinDeSemanaOFeriado(sumarDias(fecha, 1)) ? '11:00' : '07:00' };
}
/** Horario de una guardia guardada: las horas propias si las tiene; si no, las habituales. */
export function horarioDe(g: { tipo: TipoGuardia; fecha: string; hora_ingreso?: string | null; hora_egreso?: string | null }): Horario {
  const h = horarioHabitual(g.tipo, g.fecha.slice(0, 10));
  return { ingreso: g.hora_ingreso?.slice(0, 5) || h.ingreso, egreso: g.hora_egreso?.slice(0, 5) || h.egreso };
}
/** Inicio y término como aaaa-mm-ddTHH:MM. Una nocturna que empieza de madrugada es de la madrugada siguiente a su fecha. */
export function intervaloGuardia(tipo: TipoGuardia, fecha: string, h: Horario): { inicio: string; fin: string } {
  const d0 = tipo === 'Nocturna' && h.ingreso < '12:00' ? sumarDias(fecha, 1) : fecha;
  return { inicio: `${d0}T${h.ingreso}`, fin: `${h.egreso > h.ingreso ? d0 : sumarDias(d0, 1)}T${h.egreso}` };
}
/** Guardia que se propone al abrir el registro: de madrugada (y hasta que termina), la nocturna que empezó ayer. */
export function guardiaDelMomento(hoy: string, hora: string): { fecha: string; tipo: TipoGuardia } {
  const ayer = sumarDias(hoy, -1), egreso = horarioHabitual('Nocturna', ayer).egreso;
  if (hora < (egreso > '08:00' ? egreso : '08:00')) return { fecha: ayer, tipo: 'Nocturna' };
  return { fecha: hoy, tipo: hora < '20:00' ? 'Diurna' : 'Nocturna' };
}
/** ¿La propuesta depende de si ya se registró la noche anterior? (después de que termina y hasta las 20:00). */
export const nocheAnterior = (hoy: string, hora: string): string | null => (guardiaDelMomento(hoy, hora).tipo === 'Diurna' ? sumarDias(hoy, -1) : null);
/** Mientras falte registrar la noche anterior se propone esa (muchas se registran a la mañana siguiente); si no, la del momento. */
export function guardiaPropuesta(hoy: string, hora: string, faltaAnoche: boolean): { fecha: string; tipo: TipoGuardia } {
  const anoche = nocheAnterior(hoy, hora);
  return anoche && faltaAnoche ? { fecha: anoche, tipo: 'Nocturna' } : guardiaDelMomento(hoy, hora);
}
/** Guardias que podrían estar en curso en ese momento; se confirma con el horario de cada una. */
export const guardiasPosibles = (fecha: string): { fecha: string; tipo: TipoGuardia }[] => [{ fecha: sumarDias(fecha, -1), tipo: 'Nocturna' }, { fecha, tipo: 'Diurna' }, { fecha, tipo: 'Nocturna' }];
export function cubreMomento(g: { tipo: TipoGuardia; fecha: string; hora_ingreso?: string | null; hora_egreso?: string | null }, fecha: string, hora: string): boolean {
  const i = intervaloGuardia(g.tipo, g.fecha.slice(0, 10), horarioDe(g)), m = `${fecha}T${hora}`;
  return m >= i.inicio && m < i.fin;
}
