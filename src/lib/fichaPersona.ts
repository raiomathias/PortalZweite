/**
 * Ficha individual de una persona (Estadísticas › Por persona y Panel admin › Personal). Funciones puras sobre los datos de
 * Estadísticas (`pd_admin_stats_datos`): partes asistidos, guardias, lo que la persona registró en el sistema
 * y su comparación con el resto de la Compañía dentro del período elegido. Solo partes reales (sin pruebas).
 */
import { leerIntegrante, textoIntegrante } from './guardiaEstado';
import {
  cubetas, filtrar, FILTROS_INICIALES, inc, MAQS, nf, nombre, pct, personasGuardias, personasPartes, topN,
  type DatosStats, type Filtrado, type Filtros, type GuardiaStats, type ParteStats, type PersonaGuardias,
} from './estadisticas';

// ───────── Período ─────────
export interface Periodo { desde: string; hasta: string }
/** Filtros de Estadísticas para el período: solo partes reales, sin otros filtros. */
export function filtrosFicha(p: Periodo): Filtros { return { ...FILTROS_INICIALES, rapido: '', desde: p.desde, hasta: p.hasta, pruebas: 'reales' }; }
export const filtrarFicha = (d: DatosStats, p: Periodo): Filtrado => filtrar(d, filtrosFicha(p));
/** Desde/hasta efectivos para textos y PDF: si el período está abierto usa la primera fecha con datos y no pasa de hoy. */
export function rangoEfectivo(F: Filtrado, p: Periodo, hoy: string): { desde: string; hasta: string } {
  const fs = [...F.partes, ...F.guardias].map((x) => x.f).filter(Boolean).sort();
  const ult = fs.length && fs[fs.length - 1] > hoy ? fs[fs.length - 1] : hoy, desde = p.desde || fs[0] || hoy;
  const hasta = p.hasta && p.hasta < ult ? p.hasta : ult;
  return { desde, hasta: hasta < desde ? desde : hasta };
}

// ───────── Quién registró ─────────
const norm = (s: string | null | undefined) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** `creado_por` de una guardia es texto (nombre); se acepta también la clave. */
export function guardiaCreadaPor(g: GuardiaStats, d: DatosStats, clave: string): boolean {
  const cp = norm(g.cp);
  if (!cp) return false;
  return cp === norm(clave) || cp === norm(d.P[clave]?.n);
}
/** Si los datos traen quién registró (requiere `sql/ficha_persona.sql`). */
export function hayRegistros(d: DatosStats): boolean {
  return d.partes.some((p) => p.r !== undefined) || d.guardias.some((g) => g.cp !== undefined);
}

// ───────── Filas de las listas ─────────
export interface FilaParte { [k: string]: unknown; id: number; c: string; f: string; hi: string; acto: string; d: string; cat: string; mq: string; na: number; reporto: string;
  /** «Llamado» si fue al lugar · «Cuartel» si solo cubrió cuartel. */ modo: string }
export interface FilaGuardia { [k: string]: unknown; id: number; f: string; t: string; est: string; rol: string; obs: string; n: number; creo: string }

const PG0: Omit<PersonaGuardias, 'c'> = { gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 };
const desc = <T extends { f: string; hi?: string }>(a: T, b: T) => b.f.localeCompare(a.f) || String(b.hi || '').localeCompare(String(a.hi || ''));

export function partesAsistidos(F: Filtrado, d: DatosStats, c: string): FilaParte[] {
  return F.partes.filter((p) => p.as.some((a) => a[0] === c)).sort(desc).map((p) => filaParte(p, d, c));
}
function filaParte(p: ParteStats, d: DatosStats, c: string): FilaParte {
  const a = p.as.find((x) => x[0] === c);
  return { id: p.id, c: p.c, f: p.f, hi: p.hi || '', acto: p.acto, d: p.d || '', cat: a ? a[1] : '', mq: p.mq.join(', '), na: p.na, reporto: p.r ? nombre(d, p.r) : '', modo: a ? (p.cu.includes(c) ? 'Cuartel' : 'Llamado') : '' };
}
export function guardiasPersona(F: Filtrado, c: string): FilaGuardia[] {
  return F.guardias.filter((g) => g.i.some((r) => r[0] === c)).sort(desc).map((g) => {
    const r = g.i.find((x) => x[0] === c)!;
    const e = leerIntegrante(!!r[1], r[2]);
    const rol = e.estado === 'presente' ? [r[3] && 'Jefe de guardia', r[4] && 'Conductor'].filter(Boolean).join(' · ') : '';
    return { id: g.id, f: g.f, t: g.t, est: textoIntegrante(e), rol, obs: e.motivo || e.nota || '', n: g.i.length, creo: g.cp || '' };
  });
}
export function partesRegistrados(F: Filtrado, d: DatosStats, c: string): FilaParte[] {
  return F.partes.filter((p) => p.r === c).sort(desc).map((p) => filaParte(p, d, c));
}
export function guardiasRegistradas(F: Filtrado, d: DatosStats, c: string): FilaGuardia[] {
  return F.guardias.filter((g) => guardiaCreadaPor(g, d, c)).sort(desc).map((g) => {
    const pres = g.i.filter((r) => leerIntegrante(!!r[1], r[2]).estado === 'presente').length;
    return { id: g.id, f: g.f, t: g.t, est: nf(pres) + ' de turno', rol: '', obs: '', n: g.i.length, creo: g.cp || '' };
  });
}

// ───────── Comparación con la Compañía ─────────
export interface Comparacion {
  total: number; n: number; pct: number;
  /** Puesto por partes asistidos (1 = el que más fue) y tamaño del grupo. */
  puesto: number; de: number; puestoCat: number; deCat: number;
  promCia: number; promCat: number; max: number; maxNombre: string;
  guardias: number; promGuardias: number; promGuardiasCat: number; cumpl: number | null; cumplCia: number | null; cumplCat: number | null;
  cat: string;
}
/**
 * Universo de comparación: personas en las listas más quienes participaron en el período.
 * El puesto es de competición (empates comparten puesto).
 */
export function comparar(F: Filtrado, d: DatosStats, c: string): Comparacion {
  const pp = personasPartes(F), pg = personasGuardias(F);
  const claves = new Set<string>([...pp.keys(), ...pg.keys(), ...Object.keys(d.P).filter((k) => d.P[k].lista), c]);
  const catDe = (k: string) => d.P[k]?.cat || 'activos';
  const cat = catDe(c);
  const filas = Array.from(claves).map((k) => {
    const g = pg.get(k) || { ...PG0, c: k };
    return { k, cat: catDe(k), n: pp.get(k)?.partes || 0, g: g.gd + g.gn, asig: g.gd + g.gn + g.just + g.falla };
  });
  const yo = filas.find((x) => x.k === c)!;
  const enCat = filas.filter((x) => x.cat === cat);
  const prom = (l: typeof filas, fn: (x: typeof filas[number]) => number) => (l.length ? l.reduce((s, x) => s + fn(x), 0) / l.length : 0);
  const top = filas.slice().sort((a, b) => b.n - a.n || nombre(d, a.k).localeCompare(nombre(d, b.k), 'es'))[0];
  const cumplDe = (l: typeof filas) => { const a = l.reduce((s, x) => s + x.asig, 0); return a ? pct(l.reduce((s, x) => s + x.g, 0), a) : null; };
  return {
    total: F.partes.length, n: yo.n, pct: pct(yo.n, F.partes.length),
    puesto: 1 + filas.filter((x) => x.n > yo.n).length, de: filas.length,
    puestoCat: 1 + enCat.filter((x) => x.n > yo.n).length, deCat: enCat.length,
    promCia: prom(filas, (x) => x.n), promCat: prom(enCat, (x) => x.n),
    max: top?.n || 0, maxNombre: top && top.n ? nombre(d, top.k) : '—',
    guardias: yo.g, promGuardias: prom(filas, (x) => x.g), promGuardiasCat: prom(enCat, (x) => x.g),
    cumpl: yo.asig ? pct(yo.g, yo.asig) : null, cumplCia: cumplDe(filas), cumplCat: cumplDe(enCat),
    cat,
  };
}

// ───────── Resumen de la persona ─────────
export interface MesPersona { mes: string; llamado: number; cuartel: number; nocturnas: number; diurnas: number }
export interface ResumenPersona {
  partes: number; cuartel: number; primera: string; ultima: string;
  guardias: PersonaGuardias; asignadas: number;
  actos: Array<[string, number]>; maquinas: Array<[string, number]>; dias: number[];
  /** Partes que reportó y guardias que creó. */
  regPartes: number; regGuardias: number;
  /** Partes asistidos y guardias cumplidas de cada mes del período con datos de la Compañía. */
  meses: MesPersona[];
}
export function resumenPersona(F: Filtrado, d: DatosStats, c: string): ResumenPersona {
  const ps = F.partes.filter((p) => p.as.some((a) => a[0] === c)), g = personasGuardias(F).get(c) || { ...PG0, c };
  const actos = new Map<string, number>(), maq = new Map<string, number>(), dias = [0, 0, 0, 0, 0, 0, 0];
  const bk = cubetas(F, 'mes'), meses = bk.keys.map((mes): MesPersona => ({ mes, llamado: 0, cuartel: 0, nocturnas: 0, diurnas: 0 }));
  ps.forEach((p) => {
    inc(actos, p.acto); p.mq.forEach((q) => inc(maq, q)); if (p.dow != null) dias[p.dow]++;
    meses[bk.idx[p.f.slice(0, 7)]][p.cu.includes(c) ? 'cuartel' : 'llamado']++;
  });
  F.guardias.forEach((x) => {
    const r = x.i.find((i) => i[0] === c);
    if (r && leerIntegrante(!!r[1], r[2]).estado === 'presente') meses[bk.idx[x.f.slice(0, 7)]][x.t === 'Diurna' ? 'diurnas' : 'nocturnas']++;
  });
  const fs = ps.map((p) => p.f).sort();
  return {
    partes: ps.length, cuartel: ps.filter((p) => p.cu.includes(c)).length, primera: fs[0] || '', ultima: fs[fs.length - 1] || '',
    guardias: g, asignadas: g.gd + g.gn + g.just + g.falla, actos: topN(actos, 8), maquinas: MAQS.map((q) => [q, maq.get(q) || 0]), dias,
    regPartes: F.partes.filter((p) => p.r === c).length, regGuardias: F.guardias.filter((x) => guardiaCreadaPor(x, d, c)).length, meses,
  };
}

// ───────── PDF ─────────
export interface SeccionesFicha { resumen: boolean; horas: boolean; comparacion: boolean; partes: boolean; guardias: boolean; registros: boolean }
export const SECCIONES_FICHA: Array<{ k: keyof SeccionesFicha; t: string; d: string }> = [
  { k: 'resumen', t: 'Resumen', d: 'Asistencia por acto y máquina, y totales de guardias.' },
  { k: 'horas', t: 'Horas hombre', d: 'Total del período, al llamado y cubriendo cuartel, y horas de cada mes.' },
  { k: 'comparacion', t: 'Comparación con la Compañía', d: 'Puesto, promedios y cumplimiento frente al resto del personal.' },
  { k: 'partes', t: 'Detalle de partes asistidos', d: 'Cada parte del período con fecha, hora, acto y dirección.' },
  { k: 'guardias', t: 'Detalle de guardias', d: 'Cada guardia con su estado, rol y observación.' },
  { k: 'registros', t: 'Partes y guardias que registró', d: 'Lo que la persona ingresó en el sistema.' },
];
