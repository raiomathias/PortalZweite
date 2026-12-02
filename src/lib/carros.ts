import type { CarroBreve, EstadoCarro } from '@/api/types';

/** Texto y tono de cada estado operativo de un carro (material mayor). */
export const ESTADOS_CARRO: Record<EstadoCarro, { texto: string; tono: 'exito' | 'aviso' | 'peligro' }> = {
  en_servicio: { texto: 'En servicio', tono: 'exito' },
  en_reparacion: { texto: 'En reparación', tono: 'aviso' },
  fuera_servicio: { texto: 'Fuera de servicio', tono: 'peligro' },
};
export const textoEstadoCarro = (e?: string | null) => (e && e in ESTADOS_CARRO ? ESTADOS_CARRO[e as EstadoCarro].texto : e === 'baja' ? 'Dado de baja' : e || '—');
export const tonoEstadoCarro = (e?: string | null) => (e && e in ESTADOS_CARRO ? ESTADOS_CARRO[e as EstadoCarro].tono : 'peligro');
/** Estado breve de un carro activo según los datos iniciales; null si el servidor no lo envía. */
export const carroDe = (carros: CarroBreve[] | undefined, nombre: string) => carros?.find((c) => c.nombre === nombre) ?? null;
/** «Renault Camiva Midlum 260 · 2008» */
export const modeloCarro = (c: { marca?: string | null; modelo?: string | null; anio?: number | null }) =>
  [[c.marca, c.modelo].filter(Boolean).join(' '), c.anio].filter(Boolean).join(' · ');
/** Kilómetros con separador de miles. */
export const fKm = (km?: number | null) => (km == null ? '—' : `${km.toLocaleString('es-CL')} km`);
