import type { DatosBitacora } from '@/api/types';

/** Qué se puede registrar de un material. Se pueden elegir varias cosas a la vez. */
export type Suceso = 'uso' | 'lavado' | 'carga' | 'dano' | 'mantencion';
export const SUCESOS: Array<[Suceso, string]> = [['uso', 'Uso'], ['lavado', 'Lavado'], ['carga', 'Carga'], ['dano', 'Daño'], ['mantencion', 'Mantención']];

export interface CamposBitacora {
  sucesos: Suceso[]; fecha: string; nivel: string; dano: string;
  /** Solo se pregunta con un daño; null mientras no se responda. */ sigueOperativo: boolean | null;
  mantencion: string; proxima: string; ubicacion: string; observaciones: string;
}
export type ErroresBitacora = Partial<Record<'sucesos' | 'fecha' | 'nivel' | 'dano' | 'operativo' | 'mantencion' | 'proxima', string>>;

/** `pideNivel`: el material requiere carga. `preguntaOperativo`: hoy está operativo y quien registra puede cambiar su estado. */
export function revisarBitacora(c: CamposBitacora, { pideNivel, preguntaOperativo, hoy }: { pideNivel: boolean; preguntaOperativo: boolean; hoy: string }): ErroresBitacora {
  const e: ErroresBitacora = {}, hay = (s: Suceso) => c.sucesos.includes(s), nivel = c.nivel.trim();
  if (!c.sucesos.length && !c.observaciones.trim()) e.sucesos = 'Elige qué pasó o escribe una observación.';
  if (!c.fecha) e.fecha = 'Elige la fecha (dd-mm-aaaa).';
  else if (c.fecha > hoy) e.fecha = 'La fecha no puede ser futura.';
  if (pideNivel || hay('carga')) {
    if (!nivel) e.nivel = pideNivel ? 'Este material requiere carga: escribe el nivel (0 a 100).' : 'Escribe el nivel (0 a 100).';
    else if (!/^\d{1,3}$/.test(nivel) || Number(nivel) > 100) e.nivel = 'Debe ser un número entero entre 0 y 100.';
  }
  if (hay('dano')) {
    if (!c.dano.trim()) e.dano = 'Describe el daño.';
    if (preguntaOperativo && c.sigueOperativo === null) e.operativo = 'Responde si sigue operativo.';
  }
  if (hay('mantencion')) {
    if (!c.mantencion.trim()) e.mantencion = 'Escribe qué se le hizo.';
    if (c.proxima && c.fecha && c.proxima < c.fecha) e.proxima = 'No puede ser anterior a la fecha del registro.';
  }
  return e;
}

/** Datos para `registrar_bitacora`: solo lo que corresponde a lo elegido. El uso, el lavado y la mantención toman la fecha del registro. */
export function datosBitacora(c: CamposBitacora, pideNivel: boolean): DatosBitacora {
  const si = (s: Suceso, v: string) => (c.sucesos.includes(s) ? v.trim() : '');
  return {
    fechaRegistro: c.fecha, ubicacionActual: c.ubicacion.trim(), nivelCarga: pideNivel ? c.nivel.trim() : si('carga', c.nivel),
    historialCalibracion: si('mantencion', c.mantencion), ultimaIntervencion: si('mantencion', c.fecha), proximaIntervencion: si('mantencion', c.proxima),
    historialDanos: si('dano', c.dano), ultimoUso: si('uso', c.fecha), ultimoLavado: si('lavado', c.fecha), observacionesAdicionales: c.observaciones.trim(),
  };
}

/** Estado del catálogo para un material que dejó de servir. */
export const estadoNoOperativo = (estados: string[]): string => estados.find((e) => /^no operativo$/i.test(e)) ?? estados.find((e) => !/^operativo$/i.test(e)) ?? 'No operativo';
