/** Calendario de guardias (Estadísticas › Guardias › Calendario): filtros, períodos y resumen de cada tarjeta. Sin UI. */
import type { Guardia, TurnoDia, TurnoSemanal } from '@/api/types';
import { MESES_CORTOS, nombreMes, rangoMes, sumarDias } from '@/lib/fechas';
import { leerIntegrante } from '@/lib/guardiaEstado';

export type VistaCal = 'mes' | 'semana' | 'lista';
export type TipoGuardia = 'Diurna' | 'Nocturna';
export interface FiltrosCal { jefe: string; rep: string; desde: string; hasta: string; tipo: '' | TipoGuardia }
export const FILTROS_CAL: FiltrosCal = { jefe: '', rep: '', desde: '', hasta: '', tipo: '' };
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const fechaDe = (g: Pick<Guardia, 'fecha'>) => String(g.fecha).slice(0, 10);
/** Día de la semana con domingo = 0 (las semanas de turno van de domingo a sábado). */
export const diaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
export const hayFiltros = (f: FiltrosCal) => !!(f.jefe || f.rep || f.desde || f.hasta || f.tipo);

export function coincide(g: Guardia, f: FiltrosCal): boolean {
  const d = fechaDe(g);
  if (f.tipo && g.tipo !== f.tipo) return false;
  if (f.rep && (g.creado_por || '') !== f.rep) return false;
  if (f.desde && d < f.desde) return false;
  if (f.hasta && d > f.hasta) return false;
  if (f.jefe && !(g.integrantes || []).some((i) => i.es_jefe && i.clave === f.jefe)) return false;
  return true;
}

export interface ResumenGuardia {
  jefe: string | null; jefeClave: string | null; conductor: string | null; total: number; presentes: number;
  injustificadas: number; justificadas: number; atrasos: number; emergencias: number;
  /** Aviso corto para la tarjeta («2 inasistencias», «1 atraso») o null. */
  alerta: string | null;
}
export function resumir(g: Guardia): ResumenGuardia {
  const ints = g.integrantes || [];
  const jefe = ints.find((i) => i.es_jefe) ?? null, cond = ints.find((i) => i.es_conductor) ?? null;
  let presentes = 0, injustificadas = 0, justificadas = 0, atrasos = 0;
  for (const i of ints) {
    const e = leerIntegrante(i.de_turno, i.observacion);
    if (e.estado === 'presente') { presentes++; if (e.atraso) atrasos++; }
    else if (e.estado === 'injustificada') injustificadas++;
    else if (e.estado === 'justificada') justificadas++;
  }
  const alerta = injustificadas ? `${injustificadas} ${injustificadas === 1 ? 'inasistencia' : 'inasistencias'}` : atrasos ? `${atrasos} ${atrasos === 1 ? 'atraso' : 'atrasos'}` : null;
  return {
    jefe: jefe?.nombre ?? null, jefeClave: jefe?.clave ?? null, conductor: cond?.nombre ?? null, total: ints.length, presentes,
    injustificadas, justificadas, atrasos, emergencias: (g.emergencias || []).length, alerta,
  };
}
/** «Matías Fuentes Soto» → «M. Fuentes Soto». */
export const nombreCorto = (n: string | null) => { if (!n) return 'Sin jefe'; const p = n.trim().split(/\s+/); return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n; };

/** Días del período que muestra cada vista. En Lista, con fechas filtradas, el período es ese rango (máx. 366 días). */
export function periodo(vista: VistaCal, cursor: string, f: FiltrosCal, hoy: string): { desde: string; hasta: string } {
  if (vista === 'semana') { const desde = sumarDias(cursor, -diaSemana(cursor)); return { desde, hasta: sumarDias(desde, 6) }; }
  if (vista === 'lista' && (f.desde || f.hasta)) {
    const desde = f.desde || sumarDias(f.hasta, -30);
    let hasta = f.hasta || hoy;
    if (hasta < desde) hasta = desde;
    if (hasta > sumarDias(desde, 365)) hasta = sumarDias(desde, 365);
    return { desde, hasta };
  }
  return rangoMes(cursor);
}
export function dias(desde: string, hasta: string): string[] {
  const r: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) r.push(d);
  return r;
}
/** Celdas de la cuadrícula mensual: semanas completas de domingo a sábado. */
export function celdasMes(cursor: string): Array<{ fecha: string; dentro: boolean }> {
  const { desde, hasta } = rangoMes(cursor);
  return dias(sumarDias(desde, -diaSemana(desde)), sumarDias(hasta, 6 - diaSemana(hasta))).map((fecha) => ({ fecha, dentro: fecha >= desde && fecha <= hasta }));
}
export function moverCursor(vista: VistaCal, cursor: string, paso: 1 | -1): string {
  if (vista === 'semana') return sumarDias(cursor, 7 * paso);
  const ini = cursor.slice(0, 8) + '01';
  return paso < 0 ? sumarDias(ini, -1).slice(0, 8) + '01' : sumarDias(ini, 32).slice(0, 8) + '01';
}
const dm = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES_CORTOS[Number(iso.slice(5, 7)) - 1]}`;
export function tituloPeriodo(vista: VistaCal, p: { desde: string; hasta: string }, conRango: boolean): string {
  if (vista === 'semana' || (vista === 'lista' && conRango)) return `${dm(p.desde)} – ${dm(p.hasta)} ${p.hasta.slice(0, 4)}`;
  const m = nombreMes(Number(p.desde.slice(5, 7)));
  return `${m[0].toUpperCase()}${m.slice(1)} ${p.desde.slice(0, 4)}`;
}

/** Guardias agrupadas por fecha → { Diurna, Nocturna }. */
export function porFecha(lista: Guardia[]): Map<string, Partial<Record<TipoGuardia, Guardia>>> {
  const m = new Map<string, Partial<Record<TipoGuardia, Guardia>>>();
  for (const g of lista) { const d = fechaDe(g); const x = m.get(d) ?? {}; x[g.tipo] = g; m.set(d, x); }
  return m;
}
/** Jefes y reportantes que aparecen en las guardias, ordenados por nombre (para los filtros). */
export function opcionesFiltros(lista: Guardia[]): { jefes: Array<{ clave: string; nombre: string }>; reportantes: string[] } {
  const jefes = new Map<string, string>(), reps = new Set<string>();
  for (const g of lista) {
    for (const i of g.integrantes || []) if (i.es_jefe) jefes.set(i.clave, i.nombre);
    if (g.creado_por) reps.add(g.creado_por);
  }
  return {
    jefes: [...jefes].map(([clave, nombre]) => ({ clave, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    reportantes: [...reps].sort((a, b) => a.localeCompare(b, 'es')),
  };
}

/** Turno semanal que cubre una fecha (o null). */
export const turnoDe = (turnos: TurnoSemanal[], fecha: string) => turnos.find((t) => t.desde <= fecha && fecha <= t.hasta) ?? null;
/** Turnos que se cruzan con un rango, ordenados por fecha. */
export const turnosEn = (turnos: TurnoSemanal[], desde: string, hasta: string) =>
  turnos.filter((t) => t.desde <= hasta && t.hasta >= desde).sort((a, b) => a.desde.localeCompare(b.desde));
/** Parte una lista plana de días en filas de 7. */
export function enSemanas<T>(celdas: T[]): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < celdas.length; i += 7) r.push(celdas.slice(i, i + 7));
  return r;
}
export const OFICIALES = ['201', '202', '203', '204'] as const;
/** «01-11 al 07-11». */
export const rangoTurno = (t: Pick<TurnoSemanal, 'desde' | 'hasta'>) => {
  const f = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}`;
  return `${f(t.desde)} al ${f(t.hasta)}`;
};

/** Turnos por día indexados por fecha → { Diurna, Nocturna }. */
export function turnosDiaPorFecha(lista: TurnoDia[]): Map<string, Partial<Record<TipoGuardia, TurnoDia>>> {
  const m = new Map<string, Partial<Record<TipoGuardia, TurnoDia>>>();
  for (const t of lista) { const d = String(t.fecha).slice(0, 10); const x = m.get(d) ?? {}; x[t.tipo] = t; m.set(d, x); }
  return m;
}
/** Persona destacada del turno por día: oficial a cargo, si no el conductor, si no nadie. */
export const destacadoTurnoDia = (t: Pick<TurnoDia, 'a_cargo' | 'conductor'>): { rol: string; nombre: string } | null =>
  t.a_cargo ? { rol: 'A cargo', nombre: t.a_cargo } : t.conductor ? { rol: 'Conductor', nombre: t.conductor } : null;
