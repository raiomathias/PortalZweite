import { fFecha, horaActual, hoyISO, sumarDias } from './fechas';

/**
 * Claves radiales de cargos (oficialidad y directorio).
 * Un voluntario votado como oficial usa por radio la clave del cargo (ej. Capitán 42) y conserva su clave de voluntario.
 * Lo registrado con la clave del cargo se suma a quien lo tenía en esa fecha y hora.
 */
export interface TramoCargo {
  cargo: string; usuario: string; desde: string; hasta: string | null;
  /** Hora (HH:MM) en que asume; sin dato, 00:00. Desde `cargos_hora.sql`. */
  desdeHora?: string | null;
  /** Hora en que termina el día «hasta»; sin dato, ese día completo. */
  hastaHora?: string | null;
}

/** Inicio del tramo como aaaa-mm-ddTHH:MM (incluido). */
export const inicioTramo = (t: Pick<TramoCargo, 'desde' | 'desdeHora'>) => `${t.desde}T${t.desdeHora || '00:00'}`;
/** Término del tramo como aaaa-mm-ddTHH:MM (no incluido), o null si sigue abierto. */
export const finTramo = (t: Pick<TramoCargo, 'hasta' | 'hastaHora'>) => (!t.hasta ? null : t.hastaHora ? `${t.hasta}T${t.hastaHora}` : `${sumarDias(t.hasta, 1)}T00:00`);
export const ahoraLocal = () => `${hoyISO()}T${horaActual()}`;
export function estadoTramo(t: Omit<TramoCargo, 'cargo' | 'usuario'>, momento: string = ahoraLocal()): 'anterior' | 'vigente' | 'proximo' {
  const fin = finTramo(t);
  return inicioTramo(t) > momento ? 'proximo' : fin && fin <= momento ? 'anterior' : 'vigente';
}
/** «31-12-2026» o «31-12-2026 a las 15:00» si la hora importa. */
export const fFechaCargo = (fecha: string, hora?: string | null) => fFecha(fecha) + (hora && hora !== '00:00' ? ` a las ${hora}` : '');

/**
 * Clave de voluntario de quien tenía el cargo (o null si nadie). Sin fecha: ahora en Chile.
 * Con fecha y sin hora, si ese día hubo cambio de titular se toma al último en asumir.
 */
export function titularEn(tramos: readonly TramoCargo[], cargo: string, fecha?: string | null, hora?: string | null): string | null {
  const f = fecha ? fecha.slice(0, 10) : hoyISO();
  const h = fecha ? hora?.slice(0, 5) || null : horaActual();
  let mejor: TramoCargo | null = null;
  for (const t of tramos) {
    if (t.cargo !== cargo) continue;
    const rige = h ? estadoTramo(t, `${f}T${h}`) === 'vigente' : t.desde <= f && (!t.hasta || t.hasta >= f);
    if (rige && (!mejor || inicioTramo(t) > inicioTramo(mejor))) mejor = t;
  }
  return mejor ? mejor.usuario : null;
}

/** Si la clave es de un cargo, la clave de voluntario de su titular en ese momento; si no, la misma clave. */
export function claveDePersona(tramos: readonly TramoCargo[], clave: string, fecha?: string | null, hora?: string | null): string {
  return titularEn(tramos, clave, fecha, hora) ?? clave;
}

export type TramoCompacto = readonly [string, string, string, string | null, (string | null)?, (string | null)?];
/** Tramos desde el formato compacto de `pd_admin_stats_datos` ([cargo, usuario, desde, hasta, desde_hora, hasta_hora]). */
export const tramosDe = (l?: ReadonlyArray<TramoCompacto> | null): TramoCargo[] =>
  (l || []).map(([cargo, usuario, desde, hasta, desdeHora, hastaHora]) => ({ cargo, usuario, desde, hasta: hasta || null, desdeHora: desdeHora || null, hastaHora: hastaHora || null }));

/** Permisos que da el cargo mientras dura: «Oficial», «Ayudante» o ninguno (administrativos). */
export const permisosDelCargo = (c: { categoria?: string; rol?: string | null }): 'Oficial' | 'Ayudante' | null =>
  (c.categoria ?? 'operativo') !== 'operativo' ? null : c.rol === 'ayudante' ? 'Ayudante' : 'Oficial';
