/** «Por revisar» del Panel admin: qué falta por corregir en los últimos días. Sin UI. */
import type { AsignacionCargo, Cargo, Guardia, TurnoDia, TurnoSemanal } from '@/api/types';
import { diaSemana, dias, turnoDe } from './calendarioGuardias';
import { estadoTramo, inicioTramo } from './cargos';
import { durMin } from './estadisticas';
import { sumarDias } from './fechas';
import { guardiaDelMomento } from './guardiaHorario';

/** Cuántos días hacia atrás se revisa y con cuántos días de aviso se anuncia el fin de un cargo. */
export const DIAS_REVISAR = 30;

interface ConHoras { fecha_inicio: string; hora_inicio?: string | null; hora_termino?: string | null }
/** Por qué hay que corregir las horas del parte, o null si están bien. Un parte de hoy sin término puede seguir en curso. */
export function problemaHoras(p: ConHoras, hoy: string): string | null {
  const hi = p.hora_inicio, ht = p.hora_termino;
  if (!hi) return ht ? 'Sin hora de inicio' : 'Sin hora de inicio ni de término';
  if (!ht) return p.fecha_inicio.slice(0, 10) >= hoy ? null : 'Sin hora de término';
  if (durMin(hi, ht) != null) return null;
  return hi.slice(0, 5) === ht.slice(0, 5) ? 'Inicio y término a la misma hora' : 'Duración de más de 12 horas';
}

/** Noches ya terminadas sin guardia registrada, de la más reciente a la más antigua. */
export function nochesSinGuardia(guardias: Guardia[], hoy: string, hora: string): string[] {
  const con = new Set(guardias.filter((g) => g.tipo === 'Nocturna').map((g) => String(g.fecha).slice(0, 10)));
  const hasta = sumarDias(guardiaDelMomento(hoy, hora).fecha, -1);
  return dias(sumarDias(hoy, -DIAS_REVISAR), hasta).filter((d) => !con.has(d)).reverse();
}

/**
 * Teniente (titular de la clave radial del turno semanal al empezar la noche) y encargado de una noche.
 * Un turno especial de esa noche con oficial a cargo reemplaza al encargado de la semana. Null = no asignado.
 */
export function turnoDeNoche(fecha: string, semanales: TurnoSemanal[], porDia: TurnoDia[], titular: (cargo: string, fecha: string, hora: string) => string | null): { teniente: string | null; encargado: string | null } {
  const s = turnoDe(semanales, fecha), e = porDia.find((t) => t.tipo === 'Nocturna' && String(t.fecha).slice(0, 10) === fecha);
  const nombre = s?.oficial ? titular(s.oficial, fecha, '20:00') : null;
  return { teniente: !s?.oficial ? null : nombre ? `${nombre} (${s.oficial})` : `clave ${s.oficial}, sin titular en esa fecha`, encargado: e?.a_cargo || s?.responsable || null };
}

/** Domingo de la semana que contiene la fecha. */
export const domingoDe = (fecha: string) => sumarDias(fecha, -diaSemana(fecha));
/** Semana actual y próxima que no tienen turno (ningún día cubierto). */
export function semanasSinTurno(turnos: TurnoSemanal[], hoy: string): Array<{ desde: string; hasta: string; actual: boolean }> {
  const esta = domingoDe(hoy);
  return [esta, sumarDias(esta, 7)].map((desde, i) => ({ desde, hasta: sumarDias(desde, 6), actual: i === 0 }))
    .filter((s) => !dias(s.desde, s.hasta).some((d) => turnoDe(turnos, d)));
}
/** Primera semana sin turno desde la que contiene `fecha`: la que se propone al asignar uno nuevo. */
export function semanaLibre(turnos: TurnoSemanal[], fecha: string): string {
  let d = domingoDe(fecha);
  for (let i = 0; i < 104 && dias(d, sumarDias(d, 6)).some((x) => turnoDe(turnos, x)); i++) d = sumarDias(d, 7);
  return d;
}
/** Primer día sin turno propio desde `fecha`: el que se propone para un turno de un día. */
export function diaLibre(turnos: TurnoDia[], fecha: string): string {
  const con = new Set(turnos.map((t) => String(t.fecha).slice(0, 10)));
  let d = fecha;
  while (con.has(d)) d = sumarDias(d, 1);
  return d;
}

export interface AvisoCargo { cargo: Cargo; tipo: 'sin-titular' | 'termina'; hasta?: string }
/** Cargos sin titular ahora, o que terminan en los próximos días sin nadie asignado después. */
export function avisosCargos(cargos: Cargo[], asignaciones: AsignacionCargo[], momento: string): AvisoCargo[] {
  const limite = sumarDias(momento.slice(0, 10), DIAS_REVISAR);
  return cargos.flatMap((cargo): AvisoCargo[] => {
    const t = asignaciones.filter((a) => a.cargo === cargo.clave).map((a) => ({ desde: a.desde, hasta: a.hasta, desdeHora: a.desde_hora, hastaHora: a.hasta_hora }));
    const vigente = t.filter((a) => estadoTramo(a, momento) === 'vigente').sort((a, b) => inicioTramo(b).localeCompare(inicioTramo(a)))[0];
    const sigue = t.some((a) => estadoTramo(a, momento) === 'proximo');
    if (!vigente) return sigue ? [] : [{ cargo, tipo: 'sin-titular' }];
    return vigente.hasta && vigente.hasta <= limite && !sigue ? [{ cargo, tipo: 'termina', hasta: vigente.hasta }] : [];
  });
}
