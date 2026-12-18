/**
 * Ficha individual de una persona (Panel admin → Personal → Ver ficha). Funciones puras sobre los datos de
 * Estadísticas (`pd_admin_stats_datos`): partes asistidos, guardias, lo que la persona registró en el sistema
 * y su comparación con el resto de la Compañía dentro del período elegido. Solo partes reales (sin pruebas).
 */
import { leerIntegrante, textoIntegrante } from './guardiaEstado';
import {
  barrasH, card, CATS, columnas, cubetas, DIAS, filtrar, FILTROS_INICIALES, grid, inc, kn, kp, lblActo, MAQS, maqColor, nf, nombre, pct,
  personasGuardias, personasPartes, sumDias, topN, vec,
  type Bloque, type DatosStats, type Filtrado, type Filtros, type GuardiaStats, type ParteStats, type PersonaGuardias,
} from './estadisticas';
import { fFecha } from './fechas';

// ───────── Período ─────────
export type AtajoPeriodo = 'anio' | 'anio-ant' | 'mes' | '12m' | 'todo' | 'libre';
export interface Periodo { atajo: AtajoPeriodo; desde: string; hasta: string }
export const ATAJOS: Array<[AtajoPeriodo, string]> = [['anio', 'Este año'], ['anio-ant', 'Año anterior'], ['mes', 'Este mes'], ['12m', 'Últimos 12 meses'], ['todo', 'Todo']];
/** Rango de cada atajo («todo» = sin límites). `hoy` en aaaa-mm-dd. */
export function rangoAtajo(a: AtajoPeriodo, hoy: string): { desde: string; hasta: string } {
  const y = +hoy.slice(0, 4);
  switch (a) {
    case 'anio': return { desde: y + '-01-01', hasta: y + '-12-31' };
    case 'anio-ant': return { desde: (y - 1) + '-01-01', hasta: (y - 1) + '-12-31' };
    case 'mes': return { desde: hoy.slice(0, 8) + '01', hasta: hoy };
    case '12m': return { desde: sumDias(hoy, -364), hasta: hoy };
    default: return { desde: '', hasta: '' };
  }
}
export const periodoInicial = (hoy: string): Periodo => ({ atajo: 'anio', ...rangoAtajo('anio', hoy) });
/** Filtros de Estadísticas para el período: solo partes reales, sin otros filtros. */
export function filtrosFicha(p: Periodo): Filtros { return { ...FILTROS_INICIALES, rapido: '', desde: p.desde, hasta: p.hasta, pruebas: 'reales' }; }
export const filtrarFicha = (d: DatosStats, p: Periodo): Filtrado => filtrar(d, filtrosFicha(p));
/** Desde/hasta efectivos para textos y PDF (si el período está abierto, usa la primera/última fecha con datos). */
export function rangoEfectivo(F: Filtrado, p: Periodo, hoy: string): { desde: string; hasta: string } {
  const fs = [...F.partes, ...F.guardias].map((x) => x.f).filter(Boolean).sort();
  return { desde: p.desde || fs[0] || hoy, hasta: p.hasta || (fs.length && fs[fs.length - 1] > hoy ? fs[fs.length - 1] : hoy) };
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
  guardias: number; promGuardias: number; cumpl: number | null; cumplCia: number | null;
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
  const tg = filas.reduce((s, x) => s + x.g, 0), ta = filas.reduce((s, x) => s + x.asig, 0);
  return {
    total: F.partes.length, n: yo.n, pct: pct(yo.n, F.partes.length),
    puesto: 1 + filas.filter((x) => x.n > yo.n).length, de: filas.length,
    puestoCat: 1 + enCat.filter((x) => x.n > yo.n).length, deCat: enCat.length,
    promCia: prom(filas, (x) => x.n), promCat: prom(enCat, (x) => x.n),
    max: top?.n || 0, maxNombre: top && top.n ? nombre(d, top.k) : '—',
    guardias: yo.g, promGuardias: prom(filas, (x) => x.g),
    cumpl: yo.asig ? pct(yo.g, yo.asig) : null, cumplCia: ta ? pct(tg, ta) : null,
    cat,
  };
}

// ───────── Bloques del resumen ─────────
export function bloquesResumen(F: Filtrado, d: DatosStats, c: string, gran: Filtros['gran'] = 'auto'): Bloque[] {
  const ps = F.partes.filter((p) => p.as.some((a) => a[0] === c)), gs = F.guardias.filter((g) => g.i.some((r) => r[0] === c));
  const g = personasGuardias({ guardias: gs }).get(c) || { ...PG0, c };
  const k = comparar(F, d, c), asig = g.gd + g.gn + g.just + g.falla;
  const fs = ps.map((p) => p.f).sort();
  const cuartel = ps.filter((p) => p.cu.includes(c)).length;
  const regP = F.partes.filter((p) => p.r === c).length, regG = F.guardias.filter((x) => guardiaCreadaPor(x, d, c)).length;
  const catTxt = CATS[k.cat] || k.cat;
  const bloques: Bloque[] = [{ tipo: 'kpis', items: [
    kn('Partes asistidos', ps.length, nf(k.pct) + '% de ' + nf(k.total) + ' partes · ' + nf(ps.length - cuartel) + ' al llamado · ' + nf(cuartel) + ' en cuartel'),
    kp('Puesto en la Compañía', k.n ? nf(k.puesto) + '° de ' + nf(k.de) : '—', 'Por partes asistidos · ' + nf(k.puestoCat) + '° de ' + nf(k.deCat) + ' en ' + catTxt),
    kn('Guardias cumplidas', g.gd + g.gn, nf(g.gn) + ' noct. · ' + nf(g.gd) + ' diurnas · ' + nf(g.jefe) + ' como jefe · ' + nf(g.cond) + ' como conductor'),
    kp('Cumplimiento de guardias', asig ? nf(pct(g.gd + g.gn, asig)) + '%' : '—', nf(g.just) + ' justif. · ' + nf(g.falla) + ' injustif. · ' + nf(g.atr) + ' atrasos (' + nf(g.atrMin) + ' min)'),
    kp('Primera / última asistencia', fs.length ? fFecha(fs[0]) + ' → ' + fFecha(fs[fs.length - 1]) : '—'),
    kp('Registró en el sistema', nf(regP) + ' partes · ' + nf(regG) + ' guardias', 'Partes que reportó y guardias que creó'),
  ] }];
  bloques.push(card('Comparación con la Compañía', [
    barrasH([
      { label: 'Esta persona', v: k.n, c: 'c1' },
      { label: 'Promedio ' + catTxt.toLowerCase(), v: Math.round(k.promCat * 10) / 10, c: 'otros', txt: nf(k.promCat) },
      { label: 'Promedio Compañía', v: Math.round(k.promCia * 10) / 10, c: 'otros', txt: nf(k.promCia) },
      { label: 'Máximo (' + k.maxNombre + ')', v: k.max, c: 'otros' },
    ]),
    { tipo: 'nota', texto: 'Partes asistidos en el período. Promedios sobre el personal en las listas y quienes participaron (' + nf(k.de) + ' personas). Guardias: '
      + nf(k.guardias) + ' cumplidas frente a ' + nf(k.promGuardias) + ' en promedio; cumplimiento ' + (k.cumpl == null ? '—' : nf(k.cumpl) + '%') + ' frente a ' + (k.cumplCia == null ? '—' : nf(k.cumplCia) + '%') + ' de la Compañía.' },
  ], { w: true }));
  if (!ps.length && !gs.length) {
    bloques.push({ tipo: 'vacio', titulo: 'Sin actividad en este período', texto: 'No registra partes ni guardias. Prueba con otro período.' });
    return bloques;
  }
  const bk = cubetas({ partes: ps, guardias: gs }, gran);
  const actos = new Map<string, number>(), maq = new Map<string, number>(), dow = [0, 0, 0, 0, 0, 0, 0];
  ps.forEach((p) => { inc(actos, p.acto); p.mq.forEach((q) => { inc(maq, q); }); if (p.dow != null) dow[p.dow]++; });
  bloques.push(card('Actividad en el tiempo', columnas(bk.labels, [
    { n: 'Partes', c: 'c1', v: vec(bk, ps) },
    { n: 'Guardias cumplidas', c: 'gt:Diurna', v: vec(bk, gs, (x) => { const r = x.i.find((i) => i[0] === c)!; return leerIntegrante(!!r[1], r[2]).estado === 'presente' ? 1 : 0; }) },
  ], { aria: 'Partes y guardias por período', h: 220, stacked: false }), { w: true }));
  bloques.push(grid(
    card('Actos más frecuentes', ps.length ? barrasH(topN(actos, 8).map((a) => ({ label: lblActo(a[0]), v: a[1] }))) : { tipo: 'nota', texto: 'Sin partes en el período.' }),
    card('Día de la semana', columnas(DIAS, [{ n: 'Partes', c: 'c1', v: dow }], { h: 200, aria: 'Partes por día de la semana' })),
  ));
  bloques.push(card('Máquinas en las que participó', barrasH(MAQS.map((q) => ({ label: q, v: maq.get(q) || 0, c: maqColor(q) })))));
  return bloques;
}

// ───────── PDF ─────────
export interface SeccionesFicha { resumen: boolean; comparacion: boolean; partes: boolean; guardias: boolean; registros: boolean }
export const SECCIONES_FICHA: Array<{ k: keyof SeccionesFicha; t: string; d: string }> = [
  { k: 'resumen', t: 'Resumen', d: 'Asistencia por acto y máquina, y totales de guardias.' },
  { k: 'comparacion', t: 'Comparación con la Compañía', d: 'Puesto, promedios y cumplimiento frente al resto del personal.' },
  { k: 'partes', t: 'Detalle de partes asistidos', d: 'Cada parte del período con fecha, hora, acto y dirección.' },
  { k: 'guardias', t: 'Detalle de guardias', d: 'Cada guardia con su estado, rol y observación.' },
  { k: 'registros', t: 'Partes y guardias que registró', d: 'Lo que la persona ingresó en el sistema.' },
];
