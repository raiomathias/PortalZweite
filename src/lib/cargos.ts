/**
 * Claves radiales de cargos (oficialidad y directorio).
 * Un voluntario votado como oficial usa por radio la clave del cargo (ej. Capitán 42) y conserva su clave de voluntario.
 * Lo registrado con la clave del cargo se suma a quien lo tenía en esa fecha.
 */
export interface TramoCargo { cargo: string; usuario: string; desde: string; hasta: string | null }

const hoyIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Clave de voluntario de quien tenía el cargo en la fecha (o null si nadie). Sin fecha: hoy. */
export function titularEn(tramos: readonly TramoCargo[], cargo: string, fecha?: string | null): string | null {
  const f = (fecha || hoyIso()).slice(0, 10);
  let mejor: TramoCargo | null = null;
  for (const t of tramos) if (t.cargo === cargo && t.desde <= f && (!t.hasta || t.hasta >= f) && (!mejor || t.desde > mejor.desde)) mejor = t;
  return mejor ? mejor.usuario : null;
}

/** Si la clave es de un cargo, la clave de voluntario de su titular en esa fecha; si no, la misma clave. */
export function claveDePersona(tramos: readonly TramoCargo[], clave: string, fecha?: string | null): string {
  return titularEn(tramos, clave, fecha) ?? clave;
}

/** Tramos desde el formato compacto de `pd_admin_stats_datos` ([cargo, usuario, desde, hasta]). */
export const tramosDe = (l?: ReadonlyArray<readonly [string, string, string, string | null]> | null): TramoCargo[] =>
  (l || []).map(([cargo, usuario, desde, hasta]) => ({ cargo, usuario, desde, hasta: hasta || null }));
