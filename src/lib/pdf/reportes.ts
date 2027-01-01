/**
 * Informes en PDF de la subsección «PDFs» de Estadísticas. Todos usan la hoja oficial (`hoja.ts`): mismo
 * tamaño, membrete y pie que el Informe de Ayudantía. Cada función es pura: recibe los datos ya filtrados y
 * devuelve el documento.
 */
import type { ItemInventario, ParteAdmin } from '@/api/types';
import { CAT_ORD, CATS, nombre, personasGuardias, personasPartes, type DatosStats, type Filtrado, type ParteStats } from '@/lib/estadisticas';
import { diasHasta, estadoCarga, nivelDe } from '@/lib/inventario';
import { leerIntegrante } from '@/lib/guardiaEstado';
import { claveDePersona } from '@/lib/cargos';
import { comparar, guardiasPersona, guardiasRegistradas, partesAsistidos, partesRegistrados, type FilaParte, type SeccionesFicha } from '@/lib/fichaPersona';
import { horasDePersona, etiquetaMes } from '@/lib/estadisticasVistas';
import { txtHoras } from '@/lib/horasHombre';
import { ACTOS_NOMBRE, periodoTexto, palabras } from './informe';
import { CW, crearHoja, fechaCorta, fechaLarga, pct1, type Hoja, type Libs } from './hoja';

export interface OpcionesReporte {
  desde: string; hasta: string;
  /** «Puerto Montt, 27 de Noviembre 2026». */
  fechaTexto: string;
  /** Vacío: título automático. */
  titulo?: string;
  firmas: string[];
}
const MAQS = ['B-2', 'HX-2', 'H-2'];
const CORTINAS = ['Cabina', 'Techo', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'GR'];
const tit = (o: OpcionesReporte, auto: string) => (o.titulo || '').trim() || auto;
const periodo = (o: OpcionesReporte) => 'Período: ' + fechaLarga(o.desde) + ' al ' + fechaLarga(o.hasta);
const rango = (o: OpcionesReporte) => 'entre el ' + fechaLarga(o.desde) + ' y el ' + fechaLarga(o.hasta);
const descActo = (a: string) => ACTOS_NOMBRE[a] || ACTOS_NOMBRE[a.replace(/\s.*$/, '')] || '';
const porFecha = (a: { f: string; hi?: string }, b: { f: string; hi?: string }) => a.f.localeCompare(b.f) || String(a.hi || '').localeCompare(String(b.hi || ''));
const cat = (d: DatosStats, c: string) => (d.P[c] && d.P[c].cat) || '';
/** Clave de voluntario de quien usaba la clave (de cargo o propia) en esa fecha. */
const persona = (d: DatosStats, c: string, f: string, h?: string | null) => (d.cargos?.length ? claveDePersona(d.cargos, c, f, h) : c);
/** «Nombre (clave)»; con clave de cargo, el nombre de quien lo tenía en esa fecha. */
const nombreYClave = (d: DatosStats, c: string, f: string, h?: string | null) => { const n = nombre(d, persona(d, c, f, h)); return n === c ? c : n + ' (' + c + ')'; };

/** Horas hombre de una persona: totales del período y detalle por mes (minutos → horas solo al escribir). */
function seccionHoras(h: Hoja, d: DatosStats, F: Filtrado, clave: string, o: OpcionesReporte, titulo: () => void) {
  const x = horasDePersona(F, d, clave), asis = F.partes.filter((p) => p.as.some((a) => a[0] === clave)).length, sin = asis - x.partes;
  // Hasta dos años de meses, la sección completa queda en una sola página.
  h.reservar(!x.partes ? 90 : x.meses.length <= 24 ? 120 + 15 * (x.meses.length + 2) : 200);
  titulo();
  const falta = sin ? ' ' + (sin === 1 ? 'Un parte al que asistió no suma' : sin + ' partes a los que asistió no suman') + ' porque no tiene' + (sin === 1 ? '' : 'n') + ' una duración válida registrada.' : '';
  if (!x.partes) { h.parrafo('No registra horas hombre ' + rango(o) + '.' + falta); return; }
  h.parrafo('Suma ' + txtHoras(x.total).replace(' h', ' horas') + ' hombre en ' + x.partes + (x.partes === 1 ? ' parte ' : ' partes ') + rango(o) + ', contadas desde la hora de inicio hasta la hora de término de cada parte.' + falta, { primera: 28, despues: 10 });
  const fila = (t: string, m: { llamado: number; cuartel: number; total: number; partes: number }) => [t, m.partes, txtHoras(m.llamado), txtHoras(m.cuartel), txtHoras(m.total)];
  const c = { halign: 'center' };
  h.tabla({ ancho: 400, head: ['Mes', 'Partes', 'Al llamado', 'Cubriendo cuartel', 'Total'], borde: 'negro',
    body: [...x.meses.map((m) => fila(etiquetaMes(m.mes, false).larga, m)), fila('TOTAL', x)], negritas: [x.meses.length],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 110 }, 1: { ...c, cellWidth: 55 }, 2: { ...c, cellWidth: 75 }, 3: { ...c, cellWidth: 90 }, 4: { ...c, cellWidth: 70 } } });
}

// ───────── 1. Ficha individual del voluntario ─────────
export function pdfFichaVoluntario(libs: Libs, d: DatosStats, F: Filtrado, clave: string, o: OpcionesReporte) {
  const n = nombre(d, clave), info = d.P[clave];
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Ficha de Voluntario · ' + n), bajada: periodo(o) });
  const pp = personasPartes(F).get(clave), pg = personasGuardias(F).get(clave);
  const total = F.partes.length, asis = pp ? pp.partes : 0;
  h.datos([['Nombre', n], ['Clave', clave], ['Categoría', CATS[info?.cat || ''] || info?.cat || '—'], ['Rol', info?.perm || '—'],
    ['Actos del período', String(total)], ['Asistencias', asis + ' (' + pct1(asis, total) + ')']]);
  h.espacio(6);

  h.titulo('1.  ASISTENCIA A ACTOS DE SERVICIO:');
  if (!asis) h.parrafo('No registra asistencias a actos de servicio ' + rango(o) + '.');
  else {
    h.parrafo('Registra ' + palabras(asis) + ' (' + asis + ') asistencias de un total de ' + total + ' actos de servicio ' + rango(o) + ', equivalente al ' + pct1(asis, total) +
      '. Su primera asistencia del período fue el ' + fechaLarga(pp!.pri!) + ' y la última el ' + fechaLarga(pp!.ult!) + '.', { primera: 28, despues: 10 });
    const actos = Array.from(pp!.actos.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    h.tabla({ ancho: 380, head: ['Nomenclatura', 'Acto', 'Cantidad', '%'], borde: 'negro',
      body: [...actos.map(([a, k]) => [a, descActo(a), k, pct1(k, asis)]), ['TOTAL', '', asis, '100,0%']], negritas: [actos.length],
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 80 }, 1: { cellWidth: 190 }, 2: { halign: 'center', cellWidth: 55 }, 3: { halign: 'center', cellWidth: 55 } } });
    const maq = MAQS.map((m) => [m, pp!.maq.get(m) || 0] as [string, number]);
    h.tabla({ ancho: 240, head: ['MÁQUINA', 'ACTOS CON LA MÁQUINA', '%'], cabeceraOscura: true, borde: 'negro',
      body: maq.map(([m, k]) => [m, k, pct1(k, asis)]), columnStyles: { 0: { halign: 'center', fontStyle: 'bold' }, 1: { halign: 'center' }, 2: { halign: 'center' } } });
  }

  h.titulo('2.  GUARDIAS:');
  const g = pg || { gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 };
  const asig = g.gd + g.gn + g.just + g.falla;
  h.tabla({ head: ['Diurnas', 'Nocturnas', 'Total', 'Jefe', 'Conductor', 'Apoyos', 'Inas. justif.', 'Inas. injustif.', 'Atrasos', 'Min. atraso', 'Cumplim.'], borde: 'negro', tam: 7.5,
    body: [[g.gd, g.gn, g.gd + g.gn, g.jefe, g.cond, g.apoyo, g.just, g.falla, g.atr, g.atrMin, asig ? pct1(g.gd + g.gn, asig) : '—']], columnStyles: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i, { halign: 'center' }])) });
  seccionHoras(h, d, F, clave, o, () => h.titulo('3.  HORAS HOMBRE:'));
  if (asis) {
    h.titulo('4.  DETALLE DE ACTOS ASISTIDOS:');
    const ps = F.partes.filter((p) => p.as.some((a) => a[0] === clave)).sort(porFecha);
    h.tabla({ head: ['N°', 'Parte', 'Fecha', 'Hora', 'Acto', 'Dirección'], tam: 8,
      body: ps.map((p, i) => [i + 1, p.c, fechaCorta(p.f), p.hi || '', p.acto, p.d || '']),
      columnStyles: { 0: { halign: 'center', cellWidth: 24 }, 1: { cellWidth: 56 }, 2: { halign: 'center', cellWidth: 58 }, 3: { halign: 'center', cellWidth: 34 }, 4: { cellWidth: 82 }, 5: { cellWidth: 190 } } });
  }
  return h.cerrar(o.firmas);
}

// ───────── 2. Nómina de asistencia de todo el personal ─────────
export function pdfNominaAsistencia(libs: Libs, d: DatosStats, F: Filtrado, o: OpcionesReporte) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Nómina de Asistencia periodo ' + periodoTexto(o.desde, o.hasta)) });
  const total = F.partes.length;
  const pp = personasPartes(F), pg = personasGuardias(F);
  const claves = new Set<string>([...pp.keys(), ...pg.keys(), ...Object.keys(d.P).filter((c) => d.P[c].lista)]);
  h.parrafo('En la siguiente nómina se presenta la asistencia a actos de servicio y guardias, las inasistencias y los minutos de atraso de todo el personal ' + rango(o) +
    ', ordenada por categoría y por número de asistencias. Se incluye al personal sin participación en el período. Total de actos de servicio del período: ' + total + '.', { primera: 28, despues: 14 });
  let sec = 0;
  const catDe = (c: string) => cat(d, c) || 'activos';
  const cats = [...CAT_ORD, ...Array.from(new Set(Array.from(claves).map(catDe))).filter((c) => !CAT_ORD.includes(c)).sort()];
  cats.forEach((ct) => {
    const filas = Array.from(claves).filter((c) => catDe(c) === ct)
      .map((c) => { const a = pp.get(c), g = pg.get(c); return { c, n: nombre(d, c), p: a ? a.partes : 0, g: g ? g.gd + g.gn : 0, j: g ? g.just : 0, f: g ? g.falla : 0, m: g ? g.atrMin : 0 }; })
      .sort((a, b) => b.p - a.p || b.g - a.g || a.n.localeCompare(b.n, 'es'));
    if (!filas.length) return;
    sec++;
    h.titulo(sec + '.  ' + (CATS[ct] || ct || 'Sin categoría').toUpperCase() + ':');
    h.tabla({ head: ['LUGAR', 'NOMBRE', 'CLAVE', 'ASIST.', '%', 'GUARDIAS', 'INAS. JUSTIF.', 'INAS. INJUST.', 'MIN. ATRASO'], tam: 8,
      body: filas.map((r, i) => [i + 1, r.n, r.c, r.p, pct1(r.p, total), r.g, r.j, r.f, r.m]),
      columnStyles: { 0: { halign: 'center', cellWidth: 34 }, 1: { cellWidth: 130 }, 2: { halign: 'center', cellWidth: 44 }, 3: { halign: 'center', cellWidth: 38 }, 4: { halign: 'center', cellWidth: 40 }, 5: { halign: 'center', cellWidth: 44 }, 6: { halign: 'center', cellWidth: 38 }, 7: { halign: 'center', cellWidth: 38 }, 8: { halign: 'center', cellWidth: 38 } } });
  });
  return h.cerrar(o.firmas);
}

// ───────── 3. Libro de guardias ─────────
export function pdfLibroGuardias(libs: Libs, d: DatosStats, F: Filtrado, o: OpcionesReporte) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Libro de Guardias periodo ' + periodoTexto(o.desde, o.hasta)) });
  const gs = F.guardias.slice().sort((a, b) => a.f.localeCompare(b.f) || (a.t === 'Diurna' ? -1 : 1));
  const nd = gs.filter((g) => g.t === 'Diurna').length;
  h.parrafo('Se registraron ' + palabras(gs.length) + ' (' + gs.length + ') guardias ' + rango(o) + ': ' + nd + ' diurnas y ' + (gs.length - nd) +
    ' nocturnas. Para cada guardia se indica el jefe, el conductor, el personal de turno y las novedades (inasistencias justificadas e injustificadas, atrasos y apoyos).', { primera: 28, despues: 12 });
  const nm = (c: string) => nombre(d, c);
  h.tabla({ head: ['Fecha', 'Turno', 'Jefe de guardia', 'Conductor', 'Personal de turno', 'Novedades'], tam: 7.5,
    body: gs.map((g) => {
      const est = g.i.map((r) => ({ r, e: leerIntegrante(!!r[1], r[2]) }));
      const de = est.filter((x) => x.e.estado === 'presente').map((x) => x.r), jefe = de.find((r) => r[3]), cond = de.find((r) => r[4]);
      const resto = de.filter((r) => r !== jefe && r !== cond).map((r) => nm(r[0]));
      const nov = (k: string, l: string[]) => (l.length ? k + ': ' + l.join(', ') + '.' : '');
      const con = (x: { r: typeof g.i[number]; e: ReturnType<typeof leerIntegrante> }) => nm(x.r[0]) + (x.e.motivo ? ' (' + x.e.motivo + ')' : '');
      return [fechaCorta(g.f), g.t, jefe ? nm(jefe[0]) : '—', cond ? nm(cond[0]) : '—', resto.join(', ') || '—',
        [nov('Inasistencia justificada', est.filter((x) => x.e.estado === 'justificada').map(con)),
          nov('Inasistencia injustificada', est.filter((x) => x.e.estado === 'injustificada').map(con)),
          nov('Atraso', est.filter((x) => x.e.atraso).map((x) => nm(x.r[0]) + ' (' + x.e.atraso + ' min)')),
          nov('Apoyo', est.filter((x) => x.e.estado === 'apoyo').map((x) => nm(x.r[0])))].filter(Boolean).join(' ') || 'Sin novedades'];
    }),
    columnStyles: { 0: { halign: 'center', cellWidth: 50 }, 1: { halign: 'center', cellWidth: 44 }, 2: { cellWidth: 70 }, 3: { cellWidth: 70 }, 4: { cellWidth: 120 }, 5: { cellWidth: 90 } } });
  if (!gs.length) h.parrafo('No hay guardias registradas en el período.');
  return h.cerrar(o.firmas);
}

// ───────── 4. Resumen de guardias por voluntario ─────────
export function pdfResumenGuardias(libs: Libs, d: DatosStats, F: Filtrado, o: OpcionesReporte) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Resumen de Guardias periodo ' + periodoTexto(o.desde, o.hasta)) });
  const filas = Array.from(personasGuardias(F).values()).map((g) => ({ ...g, n: nombre(d, g.c), t: g.gd + g.gn, asig: g.gd + g.gn + g.just + g.falla }))
    .sort((a, b) => b.t - a.t || a.falla - b.falla || a.n.localeCompare(b.n, 'es'));
  h.parrafo('En el siguiente cuadro se presenta, por voluntario, el número de guardias cumplidas ' + rango(o) + ' (' + F.guardias.length +
    ' guardias registradas), los turnos como jefe y conductor, las inasistencias justificadas e injustificadas y los atrasos. El cumplimiento se calcula sobre las guardias asignadas (presentes más inasistencias).', { primera: 28, despues: 12 });
  h.tabla({ head: ['LUGAR', 'NOMBRE', 'CLAVE', 'DIUR.', 'NOCT.', 'TOTAL', 'JEFE', 'COND.', 'INAS. J.', 'INAS. I.', 'ATR.', 'MIN. ATR.', 'CUMPL.'], tam: 7.5,
    body: filas.map((r, i) => [i + 1, r.n, r.c, r.gd, r.gn, r.t, r.jefe, r.cond, r.just, r.falla, r.atr, r.atrMin, r.asig ? pct1(r.t, r.asig) : '—']),
    columnStyles: { 0: { halign: 'center', cellWidth: 30 }, 1: { cellWidth: 108 }, 2: { halign: 'center', cellWidth: 36 }, ...Object.fromEntries([3, 4, 5, 6, 7, 8, 9, 10].map((i) => [i, { halign: 'center', cellWidth: 26 }])), 11: { halign: 'center', cellWidth: 30 }, 12: { halign: 'center', cellWidth: 32 } } });
  return h.cerrar(o.firmas);
}

// ───────── 5. Libro de partes ─────────
export interface ExtraParte { mando?: string | null; ciudad?: string | null }
export function pdfLibroPartes(libs: Libs, d: DatosStats, F: Filtrado, extra: Map<number, ExtraParte> | null, o: OpcionesReporte) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Libro de Partes periodo ' + periodoTexto(o.desde, o.hasta)) });
  const ps = F.partes.slice().sort(porFecha);
  const asis = ps.reduce((s, p) => s + p.na, 0);
  h.parrafo('Se registraron ' + palabras(ps.length) + ' (' + ps.length + ') partes de emergencia ' + rango(o) + ', con un total de ' + asis +
    ' asistencias. Se detallan a continuación en orden cronológico.', { primera: 28, despues: 12 });
  const conMando = !!extra;
  const fila = (p: ParteStats) => {
    const e = extra?.get(p.id);
    const dir = [p.d, e?.ciudad].filter(Boolean).join(', ');
    const base: Array<string | number> = [p.c, fechaCorta(p.f), (p.hi || '') + (p.ht ? '–' + p.ht : ''), p.acto, dir, p.mq.join(', ') || '—', p.na];
    if (conMando) base.splice(5, 0, e?.mando ? nombreYClave(d, e.mando, p.f, p.hi) : '—');
    return base;
  };
  const head = ['Parte', 'Fecha', 'Horario', 'Acto', 'Dirección', 'Máquinas', 'Asist.'];
  if (conMando) head.splice(5, 0, 'Mando de Compañía');
  const cols: Record<number, Record<string, unknown>> = conMando
    ? { 0: { cellWidth: 46 }, 1: { halign: 'center', cellWidth: 48 }, 2: { halign: 'center', cellWidth: 46 }, 3: { cellWidth: 50 }, 4: { cellWidth: 104 }, 5: { cellWidth: 70 }, 6: { cellWidth: 50 }, 7: { halign: 'center', cellWidth: 30 } }
    : { 0: { cellWidth: 50 }, 1: { halign: 'center', cellWidth: 52 }, 2: { halign: 'center', cellWidth: 52 }, 3: { cellWidth: 60 }, 4: { cellWidth: 140 }, 5: { cellWidth: 58 }, 6: { halign: 'center', cellWidth: 32 } };
  h.tabla({ head, tam: 7.5, body: [...ps.map(fila), conMando ? ['TOTAL', '', '', '', '', '', '', asis] : ['TOTAL', '', '', '', '', '', asis]], negritas: [ps.length], columnStyles: cols });
  return h.cerrar(o.firmas);
}

// ───────── 6. Movimiento de máquinas con kilometraje y conductores ─────────
const km = (v: string | null | undefined) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : null; };
/** Kilómetros de una salida, o null si faltan datos o no son coherentes (regreso menor que salida o más de 2.000 km). */
export function kmRecorridos(salida: string | null | undefined, regreso: string | null | undefined): number | null {
  const a = km(salida), b = km(regreso);
  if (a == null || b == null || b < a || b - a > 2000) return null;
  return Math.round((b - a) * 10) / 10;
}
export function pdfMovimientoMaquinas(libs: Libs, d: DatosStats, partes: ParteAdmin[], o: OpcionesReporte & { conRentado?: boolean }) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Movimiento de Máquinas periodo ' + periodoTexto(o.desde, o.hasta)) });
  // La clave de un cargo (ej. 42) se suma a quien lo tenía en la fecha del parte.
  const sal = partes.flatMap((p) => (p.unidades || []).map((u) => ({ p, u: u.conductor ? { ...u, conductor: persona(d, u.conductor, p.fecha_inicio, p.hora_inicio) } : u, cond: u.conductor, km: kmRecorridos(u.km_salida, u.km_regreso) })));
  const maqs = [...MAQS, ...Array.from(new Set(sal.map((s) => s.u.unidad))).filter((m) => !MAQS.includes(m)).sort()];
  const totKm = sal.reduce((s, x) => s + (x.km || 0), 0);
  h.parrafo('El movimiento de material en actos de servicio ' + rango(o) + ' fue de ' + palabras(sal.length) + ' (' + sal.length + ') salidas, con un total de ' +
    totKm.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' km recorridos según el kilometraje registrado en los partes.', { primera: 28, despues: 12 });

  h.titulo('1.  RESUMEN POR MÁQUINA:');
  const res = maqs.map((m) => { const s = sal.filter((x) => x.u.unidad === m), v = s.filter((x) => x.km != null); const k = v.reduce((a, x) => a + x.km!, 0);
    return [m, s.length, k.toLocaleString('es-CL', { maximumFractionDigits: 1 }), v.length ? (k / v.length).toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—', s.filter((x) => x.u.bomba_interna).length, s.length - v.length]; });
  h.tabla({ head: ['MÁQUINA', 'SALIDAS', 'KM RECORRIDOS', 'PROMEDIO KM', 'BOMBA INTERNA', 'SIN KM VÁLIDO'], cabeceraOscura: true, borde: 'negro',
    body: [...res, ['TOTAL', sal.length, totKm.toLocaleString('es-CL', { maximumFractionDigits: 1 }), '', sal.filter((x) => x.u.bomba_interna).length, sal.filter((x) => x.km == null).length]],
    negritas: [res.length], columnStyles: Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [i, { halign: 'center' }])) });

  h.titulo('2.  SALIDAS POR CONDUCTOR:');
  const cond = new Map<string, { s: Record<string, number>; k: number; t: number }>();
  // El conductor rentado (no voluntario) se puede dejar fuera de esta tabla; sus salidas siguen en el resumen y el detalle.
  const rentados = d.rentados ?? new Set<string>();
  const ocultas = o.conRentado ? 0 : sal.filter((x) => x.u.conductor && rentados.has(x.u.conductor)).length;
  sal.forEach((x) => { if (!o.conRentado && x.u.conductor && rentados.has(x.u.conductor)) return; const c = x.u.conductor || '(sin conductor)'; const r = cond.get(c) || { s: {}, k: 0, t: 0 }; r.s[x.u.unidad] = (r.s[x.u.unidad] || 0) + 1; r.k += x.km || 0; r.t++; cond.set(c, r); });
  const fc = Array.from(cond.entries()).sort((a, b) => b[1].t - a[1].t || nombre(d, a[0]).localeCompare(nombre(d, b[0]), 'es'));
  const anchoM = Math.min(46, 200 / maqs.length);
  h.tabla({ head: ['CONDUCTOR', 'CLAVE', ...maqs, 'TOTAL', 'KM'], tam: 8,
    body: fc.map(([c, r]) => [c.startsWith('(') ? c : nombre(d, c) + (rentados.has(c) ? ' (rentado)' : ''), c.startsWith('(') ? '' : c, ...maqs.map((m) => r.s[m] || 0), r.t, r.k.toLocaleString('es-CL', { maximumFractionDigits: 1 })]),
    columnStyles: { 0: { cellWidth: CW - 44 - anchoM * maqs.length - 40 - 56 }, 1: { halign: 'center', cellWidth: 44 }, ...Object.fromEntries(maqs.map((_, i) => [i + 2, { halign: 'center', cellWidth: anchoM }])), [maqs.length + 2]: { halign: 'center', cellWidth: 40 }, [maqs.length + 3]: { halign: 'center', cellWidth: 56 } } });

  if (ocultas) h.parrafo('No se incluyen ' + ocultas + ' salida(s) del conductor rentado.', { tam: 8, despues: 8 });

  h.titulo('3.  DETALLE DE SALIDAS POR MÁQUINA:');
  maqs.forEach((m) => {
    const s = sal.filter((x) => x.u.unidad === m).sort((a, b) => porFecha({ f: a.p.fecha_inicio, hi: a.p.hora_inicio }, { f: b.p.fecha_inicio, hi: b.p.hora_inicio }));
    if (!s.length) return;
    h.subtitulo('MÁQUINA ' + m + ' (' + s.length + ' salidas)');
    h.tabla({ head: ['Parte', 'Fecha', 'Acto', 'Conductor', 'Km salida', 'Km regreso', 'Recorrido'], tam: 7.5,
      body: s.map((x) => [x.p.codigo, fechaCorta(x.p.fecha_inicio), x.p.tipo_acto, x.cond ? nombreYClave(d, x.cond, x.p.fecha_inicio, x.p.hora_inicio) : '—', x.u.km_salida || '—', x.u.km_regreso || '—', x.km == null ? '—' : x.km.toLocaleString('es-CL', { maximumFractionDigits: 1 })]),
      columnStyles: { 0: { cellWidth: 52 }, 1: { halign: 'center', cellWidth: 54 }, 2: { cellWidth: 66 }, 3: { cellWidth: 122 }, 4: { halign: 'right', cellWidth: 52 }, 5: { halign: 'right', cellWidth: 52 }, 6: { halign: 'right', cellWidth: 46 } } });
  });
  return h.cerrar(o.firmas);
}

// ───────── 7. Inventario por carro y compartimento ─────────
const ordCortina = (a: string, b: string) => { const i = CORTINAS.indexOf(a), j = CORTINAS.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); };
export function pdfInventarioCarro(libs: Libs, inventario: ItemInventario[], maquinas: string[], o: Omit<OpcionesReporte, 'desde' | 'hasta'> & { hoy: string }) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit({ ...o, desde: o.hoy, hasta: o.hoy }, 'Inventario de Material Menor' + (maquinas.length === 1 ? ' · ' + maquinas[0] : '')), bajada: 'Situación al ' + fechaLarga(o.hoy) });
  const items = inventario.filter((it) => maquinas.includes(it.maquina));
  h.parrafo('El presente documento detalla el material menor asignado ' + (maquinas.length === 1 ? 'a la máquina ' + maquinas[0] : 'a las máquinas ' + maquinas.join(', ')) +
    ', ordenado por compartimento, con su estado operativo y condición según el registro del sistema al ' + fechaLarga(o.hoy) + '. La columna «Rev.» queda disponible para la revisión física del material.', { primera: 28, despues: 12 });
  maquinas.forEach((m, mi) => {
    const deM = items.filter((it) => it.maquina === m);
    h.titulo((mi + 1) + '.  MÁQUINA ' + m + ' (' + deM.length + ' ítems):');
    if (!deM.length) { h.parrafo('Sin material registrado.'); return; }
    const porC = new Map<string, ItemInventario[]>();
    deM.forEach((it) => { const c = it.cortina || 'Sin compartimento'; porC.set(c, [...(porC.get(c) || []), it]); });
    Array.from(porC.keys()).sort(ordCortina).forEach((c) => {
      const l = porC.get(c)!.sort((a, b) => (a.categoria || '').localeCompare(b.categoria || '') || a.nombre.localeCompare(b.nombre, 'es'));
      h.subtitulo((c === 'GR' ? 'TRASERA (GR)' : c.toUpperCase()) + ' · ' + l.length + ' ítems');
      h.tabla({ head: ['N°', 'UID', 'Material', 'Marca / modelo', 'Estado', 'Condición', 'Rev.'], tam: 7.5,
        body: l.map((it, i) => [i + 1, it.uid_inventario, it.nombre, [it.marca, it.modelo].filter(Boolean).join(' ') || '—', it.estado_operativo || '—', it.condicion || '—', '']),
        columnStyles: { 0: { halign: 'center', cellWidth: 22 }, 1: { cellWidth: 78 }, 2: { cellWidth: 128 }, 3: { cellWidth: 90 }, 4: { cellWidth: 56 }, 5: { halign: 'center', cellWidth: 44 }, 6: { cellWidth: 26 } } });
    });
  });
  return h.cerrar(o.firmas);
}

// ───────── 8. Material no operativo y cargas ─────────
export function pdfMaterialNoOperativo(libs: Libs, inventario: ItemInventario[], o: Omit<OpcionesReporte, 'desde' | 'hasta'> & { hoy: string }) {
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit({ ...o, desde: o.hoy, hasta: o.hoy }, 'Material No Operativo y Niveles de Carga'), bajada: 'Situación al ' + fechaLarga(o.hoy) });
  const noOp = inventario.filter((it) => (it.estado_operativo || '').toLowerCase() !== 'operativo')
    .sort((a, b) => a.maquina.localeCompare(b.maquina) || a.nombre.localeCompare(b.nombre, 'es'));
  const cargas = inventario.filter((it) => it.requiere_carga === true && estadoCarga(it) !== 'al-dia')
    .sort((a, b) => (diasHasta(a.proxima_intervencion) ?? 0) - (diasHasta(b.proxima_intervencion) ?? 0));
  h.parrafo('Se informa el material menor que no se encuentra operativo y los equipos con intervención de carga vencida o próxima a vencer (15 días o menos), según el registro del sistema al ' + fechaLarga(o.hoy) + '.', { primera: 28, despues: 12 });
  h.titulo('1.  MATERIAL NO OPERATIVO O EN MANTENCIÓN (' + noOp.length + '):');
  if (!noOp.length) h.parrafo('Todo el material registrado se encuentra operativo.');
  else h.tabla({ head: ['Máquina', 'UID', 'Material', 'Estado', 'Ubicación actual', 'Condición'], tam: 7.5,
    body: noOp.map((it) => [it.maquina, it.uid_inventario, it.nombre, it.estado_operativo || '—', it.ubicacion_actual || '—', it.condicion || '—']),
    columnStyles: { 0: { halign: 'center', cellWidth: 44 }, 1: { cellWidth: 76 }, 2: { cellWidth: 120 }, 3: { cellWidth: 66 }, 4: { cellWidth: 90 }, 5: { halign: 'center', cellWidth: 48 } } });
  h.titulo('2.  CARGAS VENCIDAS O POR VENCER (' + cargas.length + '):');
  if (!cargas.length) h.parrafo('No hay equipos con intervención de carga vencida ni por vencer.');
  else h.tabla({ head: ['Máquina', 'UID', 'Material', 'Nivel', 'Último registro', 'Próx. intervención', 'Situación'], tam: 7.5,
    body: cargas.map((it) => { const dd = diasHasta(it.proxima_intervencion); const nv = nivelDe(it);
      return [it.maquina, it.uid_inventario, it.nombre, nv == null ? '—' : nv + '%', fechaCorta(it.fecha_ultimo_nivel_carga), fechaCorta(it.proxima_intervencion),
        dd == null ? '—' : dd < 0 ? 'Vencida hace ' + -dd + ' días' : dd === 0 ? 'Vence hoy' : 'Vence en ' + dd + ' días']; }),
    resaltadas: cargas.map((it, i) => (estadoCarga(it) === 'vencida' ? i : -1)).filter((i) => i >= 0),
    columnStyles: { 0: { halign: 'center', cellWidth: 42 }, 1: { cellWidth: 72 }, 2: { cellWidth: 108 }, 3: { halign: 'center', cellWidth: 34 }, 4: { halign: 'center', cellWidth: 56 }, 5: { halign: 'center', cellWidth: 60 }, 6: { cellWidth: 72 } } });
  return h.cerrar(o.firmas);
}

/** Nombre de archivo seguro: «Libro_de_Partes_2026-01-01_a_2026-11-27.pdf». */
export function nombreArchivo(base: string, desde?: string, hasta?: string): string {
  const b = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return b + (desde && hasta ? '_' + desde + '_a_' + hasta : desde ? '_' + desde : '') + '.pdf';
}

// ───────── Ficha individual (Estadísticas y Personal) ─────────
/**
 * Ficha individual con secciones a elegir. `F` ya viene filtrado por período (solo partes reales).
 */
export function pdfFichaPersona(libs: Libs, d: DatosStats, F: Filtrado, clave: string, o: OpcionesReporte, s: SeccionesFicha) {
  const n = nombre(d, clave), info = d.P[clave];
  const h = crearHoja(libs, { fechaTexto: o.fechaTexto, titulo: tit(o, 'Ficha de Personal · ' + n), bajada: periodo(o) });
  const pp = personasPartes(F).get(clave), g = personasGuardias(F).get(clave) || { gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 };
  const total = F.partes.length, asis = pp ? pp.partes : 0, asig = g.gd + g.gn + g.just + g.falla;
  const centro = (k: number) => Object.fromEntries(Array.from({ length: k }, (_, i) => [i, { halign: 'center' }]));
  h.datos([['Nombre', n], ['Clave', clave], ['Categoría', CATS[info?.cat || ''] || info?.cat || '—'], ['Rol', info?.perm || '—'],
    ['Partes del período', String(total)], ['Asistencias', asis + ' (' + pct1(asis, total) + ')'],
    ['Guardias cumplidas', String(g.gd + g.gn)], ['Cumplimiento', asig ? pct1(g.gd + g.gn, asig) : '—']]);
  h.espacio(6);
  let sec = 0;
  const T = (t: string) => h.titulo(++sec + '.  ' + t);

  if (s.resumen) {
    T('ASISTENCIA A ACTOS DE SERVICIO:');
    if (!asis) h.parrafo('No registra asistencias a actos de servicio ' + rango(o) + '.');
    else {
      h.parrafo('Registra ' + palabras(asis) + ' (' + asis + ') asistencias de un total de ' + total + ' actos de servicio ' + rango(o) + ', equivalente al ' + pct1(asis, total) +
        '. Su primera asistencia del período fue el ' + fechaLarga(pp!.pri!) + ' y la última el ' + fechaLarga(pp!.ult!) + '.', { primera: 28, despues: 10 });
      const actos = Array.from(pp!.actos.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      h.tabla({ ancho: 380, head: ['Nomenclatura', 'Acto', 'Cantidad', '%'], borde: 'negro',
        body: [...actos.map(([a, k]) => [a, descActo(a), k, pct1(k, asis)]), ['TOTAL', '', asis, '100,0%']], negritas: [actos.length],
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 80 }, 1: { cellWidth: 190 }, 2: { halign: 'center', cellWidth: 55 }, 3: { halign: 'center', cellWidth: 55 } } });
      h.tabla({ ancho: 240, head: ['MÁQUINA', 'ACTOS CON LA MÁQUINA', '%'], cabeceraOscura: true, borde: 'negro',
        body: MAQS.map((m) => [m, pp!.maq.get(m) || 0, pct1(pp!.maq.get(m) || 0, asis)]), columnStyles: centro(3) });
    }
    T('GUARDIAS:');
    h.tabla({ head: ['Diurnas', 'Nocturnas', 'Total', 'Jefe', 'Conductor', 'Apoyos', 'Inas. justif.', 'Inas. injustif.', 'Atrasos', 'Min. atraso', 'Cumplim.'], borde: 'negro', tam: 7.5,
      body: [[g.gd, g.gn, g.gd + g.gn, g.jefe, g.cond, g.apoyo, g.just, g.falla, g.atr, g.atrMin, asig ? pct1(g.gd + g.gn, asig) : '—']], columnStyles: centro(11) });
  }
  if (s.horas) seccionHoras(h, d, F, clave, o, () => T('HORAS HOMBRE:'));
  if (s.comparacion) {
    const k = comparar(F, d, clave), ct = (CATS[k.cat] || k.cat).toLowerCase(), r1 = (v: number) => v.toFixed(1).replace('.', ',');
    T('COMPARACIÓN CON LA COMPAÑÍA:');
    h.parrafo('Se compara con el personal en las listas y quienes participaron ' + rango(o) + ' (' + k.de + ' personas). El puesto se asigna por número de partes asistidos.', { primera: 28, despues: 10 });
    h.tabla({ ancho: 400, head: ['Indicador', 'Esta persona', 'Referencia'], borde: 'negro',
      body: [
        ['Partes asistidos', k.n, 'Promedio Cía: ' + r1(k.promCia) + ' · ' + ct + ': ' + r1(k.promCat)],
        ['Puesto en la Compañía', k.n ? k.puesto + '° de ' + k.de : '—', 'Máximo: ' + k.max + ' (' + k.maxNombre + ')'],
        ['Puesto en su categoría', k.n ? k.puestoCat + '° de ' + k.deCat : '—', CATS[k.cat] || k.cat],
        ['Guardias cumplidas', k.guardias, 'Promedio Cía: ' + r1(k.promGuardias)],
        ['Cumplimiento de guardias', k.cumpl == null ? '—' : pct1(k.cumpl, 100), 'Compañía: ' + (k.cumplCia == null ? '—' : pct1(k.cumplCia, 100))],
      ],
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 140 }, 1: { halign: 'center', cellWidth: 90 }, 2: { cellWidth: 170 } } });
  }
  const tablaPartes = (filas: FilaParte[], conCat: boolean) => h.tabla({ head: ['N°', 'Parte', 'Fecha', 'Hora', 'Acto', 'Dirección', conCat ? 'Categoría' : 'Asist.'], tam: 8,
    body: filas.slice().reverse().map((p, i) => [i + 1, p.c, fechaCorta(p.f), p.hi, p.acto, p.d, conCat ? (CATS[p.cat] || p.cat || '') + (p.modo === 'Cuartel' ? ' (cuartel)' : '') : p.na]),
    columnStyles: { 0: { halign: 'center', cellWidth: 24 }, 1: { cellWidth: 52 }, 2: { halign: 'center', cellWidth: 56 }, 3: { halign: 'center', cellWidth: 32 }, 4: { cellWidth: 56 }, 5: { cellWidth: 170 }, 6: { halign: 'center', cellWidth: 54 } } });
  if (s.partes) {
    T('DETALLE DE PARTES ASISTIDOS:');
    const l = partesAsistidos(F, d, clave);
    if (l.length) tablaPartes(l, true); else h.parrafo('Sin partes asistidos en el período.');
  }
  if (s.guardias) {
    T('DETALLE DE GUARDIAS:');
    const l = guardiasPersona(F, clave);
    if (!l.length) h.parrafo('Sin guardias en el período.');
    else h.tabla({ head: ['N°', 'Fecha', 'Turno', 'Estado', 'Rol', 'Observación'], tam: 8,
      body: l.slice().reverse().map((r, i) => [i + 1, fechaCorta(r.f), r.t, r.est, r.rol || '—', r.obs || '—']),
      columnStyles: { 0: { halign: 'center', cellWidth: 24 }, 1: { halign: 'center', cellWidth: 56 }, 2: { halign: 'center', cellWidth: 52 }, 3: { cellWidth: 110 }, 4: { cellWidth: 90 }, 5: { cellWidth: 112 } } });
  }
  if (s.registros) {
    T('PARTES Y GUARDIAS QUE REGISTRÓ:');
    const lp = partesRegistrados(F, d, clave), lg = guardiasRegistradas(F, d, clave);
    h.parrafo('Partes reportados: ' + lp.length + '. Guardias creadas: ' + lg.length + '.', { despues: 6 });
    if (lp.length) tablaPartes(lp, false);
    if (lg.length) h.tabla({ ancho: 300, head: ['N°', 'Fecha', 'Turno', 'Personal'], tam: 8,
      body: lg.slice().reverse().map((r, i) => [i + 1, fechaCorta(r.f), r.t, r.est]), columnStyles: centro(4) });
  }
  return h.cerrar(o.firmas);
}
