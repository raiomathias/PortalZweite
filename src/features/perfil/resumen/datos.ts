import type { ResumenAnual } from '@/api/types';
import { nombreMes } from '@/lib/fechas';

export type IdLamina = 'portada' | 'emergencias' | 'horas' | 'tipos' | 'guardias' | 'mes' | 'compartidos' | 'dupla' | 'insignias' | 'resumen';

/** Fondo y color de acento de cada lámina (la historia tiene una sola estética oscura). */
export const ESTILO: Record<IdLamina, { fondo: string; acento: string }> = {
  portada: { fondo: 'radial-gradient(120% 70% at 50% 30%, #14508f 0%, #0b2a52 45%, #061428 100%)', acento: '#f2c318' },
  emergencias: { fondo: 'linear-gradient(170deg, #5b0d0d 0%, #8f1515 45%, #2a0707 100%)', acento: '#ffcf4a' },
  horas: { fondo: 'linear-gradient(175deg, #0b2a52 0%, #123c73 50%, #071a33 100%)', acento: '#f2c318' },
  tipos: { fondo: 'linear-gradient(170deg, #3a1608 0%, #6e2a0c 50%, #1f0b04 100%)', acento: '#ffb547' },
  guardias: { fondo: 'linear-gradient(175deg, #1a1550 0%, #2a2470 55%, #0e0b33 100%)', acento: '#b8b3ff' },
  mes: { fondo: 'linear-gradient(170deg, #0b3a3a 0%, #0f5450 50%, #062424 100%)', acento: '#f2c318' },
  compartidos: { fondo: 'linear-gradient(170deg, #0d4a63 0%, #0b3550 55%, #061c2c 100%)', acento: '#7fd6ff' },
  dupla: { fondo: 'linear-gradient(170deg, #14508f 0%, #0b2a52 60%, #061428 100%)', acento: '#f2c318' },
  insignias: { fondo: 'radial-gradient(110% 60% at 50% 25%, #2b5a2f 0%, #123a1d 50%, #08200f 100%)', acento: '#f2c318' },
  resumen: { fondo: 'linear-gradient(160deg, #123c73 0%, #0b2a52 45%, #2a0b0b 100%)', acento: '#f2c318' },
};

/** Láminas que tienen algo que mostrar; la portada, las insignias y el resumen van siempre. */
export function laminasDe(r: ResumenAnual): IdLamina[] {
  const l: IdLamina[] = ['portada'];
  if (r.emergencias > 0) l.push('emergencias');
  if (r.minutos > 0) l.push('horas');
  if (r.tipos.length > 0) l.push('tipos');
  if (r.guardias > 0) l.push('guardias');
  if (r.emergencias > 0) l.push('mes');
  // Si la dupla es la misma persona con quien más salió, va una sola lámina («dupla»).
  if (r.companero && !mismaDupla(r)) l.push('compartidos');
  if (r.dupla) l.push('dupla');
  l.push('insignias', 'resumen');
  return l;
}

/** La dupla de la compañía coincide con quien más llamados compartió. */
export const mismaDupla = (r: ResumenAnual) => !!r.dupla && r.dupla.clave === r.companero?.clave;

export interface Insignia { id: 'noche' | 'listo' | 'maraton' | 'mando'; titulo: string; detalle: string; ok: boolean; color: string }
/** Umbrales: 10 noches, 50 emergencias, una emergencia de 5 h o más, 5 guardias como jefe. */
export function insignias(r: ResumenAnual): Insignia[] {
  const larga = r.larga?.min ?? 0;
  return [
    { id: 'noche', titulo: 'Guardián de la noche', detalle: `${r.noches} ${r.noches === 1 ? 'noche' : 'noches'} de guardia`, ok: r.noches >= 10, color: '#7a86ff' },
    { id: 'listo', titulo: 'Siempre listo', detalle: `${r.emergencias} emergencias en el año`, ok: r.emergencias >= 50, color: '#ff7a45' },
    { id: 'maraton', titulo: 'Hasta el final', detalle: larga ? `Emergencia de ${hm(larga)}` : 'Sin emergencias con duración', ok: larga >= 300, color: '#3fc68a' },
    { id: 'mando', titulo: 'A cargo', detalle: `${r.jefe} ${r.jefe === 1 ? 'guardia' : 'guardias'} como jefe`, ok: r.jefe >= 5, color: '#f2c318' },
  ];
}

/** «6 h 40 min», «45 min», «3 h». */
export function hm(min: number): string {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
/** «2026-10-18» → «18 de octubre». */
export function fechaLarga(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} de ${nombreMes(m)}`;
}
/** Los nombres se guardan como «Vargas A. Agustín S.»: el primer nombre va después de la primera inicial. */
export function primerNombre(nombre: string): string {
  const m = /\b\p{Lu}\.\s+([\p{L}'-]+)/u.exec(nombre);
  if (m) return m[1];
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}
/** Iniciales para los cascos: «Vargas A. Agustín S.» → «AV»; «Felipe Andrade Gallardo» → «FA». */
export function iniciales(nombre: string): string {
  const w = nombre.trim().split(/\s+/);
  if (/\b\p{Lu}\.\s/u.test(nombre)) return ((primerNombre(nombre)[0] ?? '') + (w[0]?.[0] ?? '')).toUpperCase();
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase() || '·';
}
/** Los 4 tipos más frecuentes y el resto sumado en «Otros». */
export function tiposTop(r: ResumenAnual, n = 4): Array<{ acto: string; n: number }> {
  const orden = [...r.tipos].sort((a, b) => b.n - a.n || a.acto.localeCompare(b.acto, 'es'));
  if (orden.length <= n + 1) return orden;
  const resto = orden.slice(n).reduce((s, t) => s + t.n, 0);
  return [...orden.slice(0, n), { acto: 'Otros', n: resto }];
}
export function mesMax(r: ResumenAnual): { i: number; n: number } {
  let i = 0;
  r.meses.forEach((v, k) => { if (v > r.meses[i]) i = k; });
  return { i, n: r.meses[i] ?? 0 };
}
export const MESES_CORTOS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const nf = (n: number) => n.toLocaleString('es-CL');
