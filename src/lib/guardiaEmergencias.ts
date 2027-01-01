import type { EmergenciaDelDia } from '@/api/types';
import { sumarDias } from '@/lib/fechas';
import { intervaloGuardia, type Horario } from '@/lib/guardiaHorario';

export interface EmergenciaGuardia extends EmergenciaDelDia {
  fecha: string;
}

/** Días cuyos partes hay que consultar para una guardia. */
export function diasDeGuardia(tipo: 'Diurna' | 'Nocturna', fecha: string, horario?: Horario): string[] {
  const manana = sumarDias(fecha, 1);
  return tipo === 'Nocturna' || (horario && intervaloGuardia(tipo, fecha, horario).fin > `${manana}T00:00`) ? [fecha, manana] : [fecha];
}

/**
 * Partes que se proponen para una guardia, usando fechas y horas locales de Chile: los del rango habitual
 * (con holgura: la diurna a veces empieza a las 11:00) y los del horario indicado, si es especial.
 */
export function seleccionarEmergenciasGuardia(
  tipo: 'Diurna' | 'Nocturna',
  fecha: string,
  emergencias: readonly EmergenciaGuardia[],
  horario?: Horario,
): EmergenciaGuardia[] {
  const diaSiguiente = sumarDias(fecha, 1);
  const especial = horario ? intervaloGuardia(tipo, fecha, horario) : null;
  return emergencias
    .filter((emergencia) => {
      const hora = emergencia.hora_inicio?.slice(0, 5) ?? '';
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return false;
      const momento = `${emergencia.fecha}T${hora}`;
      if (especial && momento >= especial.inicio && momento < especial.fin) return true;

      if (tipo === 'Diurna') {
        return emergencia.fecha === fecha && hora >= '11:00' && hora < '20:00';
      }

      return (emergencia.fecha === fecha && hora >= '20:00')
        || (emergencia.fecha === diaSiguiente && hora < '12:00');
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio));
}
