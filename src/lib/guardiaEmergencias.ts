import type { EmergenciaDelDia } from '@/api/types';
import { sumarDias } from '@/lib/fechas';

export interface EmergenciaGuardia extends EmergenciaDelDia {
  fecha: string;
}

/** Devuelve los partes que caen dentro del horario de una guardia, usando fechas y horas locales de Chile. */
export function seleccionarEmergenciasGuardia(
  tipo: 'Diurna' | 'Nocturna',
  fecha: string,
  emergencias: readonly EmergenciaGuardia[],
): EmergenciaGuardia[] {
  const diaSiguiente = sumarDias(fecha, 1);
  return emergencias
    .filter((emergencia) => {
      const hora = emergencia.hora_inicio?.slice(0, 5) ?? '';
      if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(hora)) return false;

      if (tipo === 'Diurna') {
        return emergencia.fecha === fecha && hora >= '11:00' && hora < '20:00';
      }

      return (emergencia.fecha === fecha && hora >= '20:00')
        || (emergencia.fecha === diaSiguiente && hora < '12:00');
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio));
}
