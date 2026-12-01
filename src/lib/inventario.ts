import type { ItemInventario } from '@/api/types';
import { diasEntre, hoyISO } from './fechas';

/** Días de anticipación con que se avisa una intervención próxima (igual que la app anterior). */
export const DIAS_ALERTA_INTERVENCION = 15;
/** Días que faltan para una fecha ISO (negativo si ya pasó); null si no hay fecha. */
export function diasHasta(iso?: string | null): number | null {
  if (!iso) return null;
  const m = /^\d{4}-\d{2}-\d{2}/.exec(String(iso));
  return m ? diasEntre(hoyISO(), m[0]) : null;
}
export type EstadoCarga = 'vencida' | 'por-vencer' | 'al-dia';
/** Misma regla que hoy: se basa en `proxima_intervencion`. */
export function estadoCarga(it: ItemInventario): EstadoCarga {
  const d = diasHasta(it.proxima_intervencion);
  if (d !== null && d < 0) return 'vencida';
  if (d !== null && d <= DIAS_ALERTA_INTERVENCION) return 'por-vencer';
  return 'al-dia';
}
export const nivelDe = (it: ItemInventario): number | null => (it.nivel_carga == null || it.nivel_carga === '' ? null : Number(it.nivel_carga));
export const cargasVencidas = (inv: ItemInventario[]) => inv.filter((i) => i.requiere_carga === true && estadoCarga(i) === 'vencida');
/** Tono del punto de estado operativo. */
export function tonoOperativo(estado?: string | null): 'exito' | 'aviso' | 'peligro' {
  const e = (estado || '').toLowerCase();
  if (e === 'operativo') return 'exito';
  return e.includes('manten') ? 'aviso' : 'peligro';
}
