import { useQuery } from '@tanstack/react-query';
import * as api from '@/api';
import { horaActual, hoyISO } from '@/lib/fechas';
import { guardiaPropuesta, nocheAnterior, type TipoGuardia } from '@/lib/guardiaHorario';

/** Guardia que se propone ahora. Null mientras se averigua si falta registrar la noche anterior; si no se puede saber, la del momento. */
export function useGuardiaPropuesta(activa = true): { fecha: string; tipo: TipoGuardia } | null {
  const hoy = hoyISO(), hora = horaActual(), anoche = nocheAnterior(hoy, hora);
  const q = useQuery({ queryKey: ['guardia', anoche, 'Nocturna'], queryFn: () => api.pdObtenerGuardia(anoche!, 'Nocturna'), enabled: activa && !!anoche });
  return anoche && activa && q.isPending ? null : guardiaPropuesta(hoy, hora, q.isSuccess && !q.data);
}
