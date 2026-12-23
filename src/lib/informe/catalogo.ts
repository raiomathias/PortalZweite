/**
 * Catálogo del informe personalizado: todas las estadísticas que se pueden poner en un informe, agrupadas como el índice
 * de Estadísticas. Los números salen de las mismas funciones que usan las pantallas; aquí solo se eligen y se ordenan.
 */
import { leerIntegrante, type DetalleIntegrante } from '../guardiaEstado';
import {
  CATS, CAT_ORD, cubetas, DIAS, FRANJAS, horaTxt, lblActo, llAsistentes, MAQS, nf, nochesSinGuardia, nombre, personasTabla, pct,
  sActos, sAsistencia, sAspirantes, sCanjes, sGuardias, sHorarios, sMaquinas, sResumen, sTop,
  type GuardiaStats, type MetricaTop, type NivelActo, type ParteStats,
} from '../estadisticas';
import { concentracion, datosResumen, etiquetaMes, etiquetasFijas, horasDePersona, motivoSinHoras, partesEnTiempo, txtPct } from '../estadisticasVistas';
import { fFecha } from '../fechas';
import { comparar, guardiasPersona, guardiasRegistradas, hayRegistros, partesAsistidos, partesRegistrados, resumenPersona } from '../fichaPersona';
import { horasEnTiempo, horasPorParte, horasPorPersona, resumenHoras, txtHoras } from '../horasHombre';
import { calor, cifraDe, cifraHoras, cifraNum, col, elegidas, enEje, enTiempo, filasDe, leer, lista, listado, minDe, numEs, reparto, tablaDe, txt } from './piezas';
import type { Contenido, Col, Entrada, Estadistica, FilaInf, FiltroPropio, Opcion, Valores } from './tipos';

// ───────── Opciones que se repiten ─────────
const PARTES: FiltroPropio[] = ['acto', 'maq', 'asis'], CON_GRAN: FiltroPropio[] = ['gran', ...PARTES];
const CATEGORIA: Opcion = { k: 'cat', tipo: 'lista', t: 'Categoría', ini: 'todas', ops: [['todas', 'Todas'], ...CAT_ORD.map((c): [string, string] => [c, CATS[c]])] };
const cuantosOp = (ini: string, t = 'Cuántos mostrar'): Opcion => ({ k: 'cuantos', tipo: 'lista', t, ini, ops: [['5', 'Los 5 primeros'], ['10', 'Los 10 primeros'], ['20', 'Los 20 primeros'], ['50', 'Los 50 primeros'], ['0', 'Todos']] });
const NIVEL: Opcion = { k: 'nivel', tipo: 'lista', t: 'Agrupar actos por', ini: 'detalle', ops: [['detalle', 'Código completo'], ['familia', 'Familia (ej. 10-0)']] };
const separarOp = (ini: boolean): Opcion => ({ k: 'separar', tipo: 'si', t: 'Separar llamado y cuartel', ini });
const colsOp = (cols: Col[], ini: string): Opcion => ({ k: 'cols', tipo: 'varios', t: 'Columnas de la tabla', ini: ini.split(' '), ops: cols.map((c) => [c.k, c.t]), solo: 'tabla' });
const ordenOp = (ini: string, ops: Array<[string, string]>): Opcion => ({ k: 'orden', tipo: 'lista', t: 'Ordenar por', ini, ops });
const cuales = (t: string[]): Opcion => ({ k: 'cuales', tipo: 'varios', t: 'Datos que incluye', ini: t, ops: t.map((x) => [x, x]) });
const PERSONAS: Opcion = { k: 'personas', tipo: 'personas', t: 'Personas' };
const cat = (o: Valores) => (!o.cat || o.cat === 'todas' ? null : txt(o.cat));
const deCat = (o: Valores) => (cat(o) ? ` · ${CATS[cat(o)!]}` : '');
const nivel = (o: Valores): NivelActo => (o.nivel === 'familia' ? 'familia' : 'detalle');
const sinPartes = 'No hay partes en este período con los filtros elegidos.', sinGuardias = 'No hay guardias en este período.';
const FRANJAS_H = FRANJAS.map((x) => x[0] + ' h');
/** Contenido de la sección, o el aviso de que no hay datos. */
const siHay = (x: Entrada, que: 'partes' | 'guardias', fn: () => Contenido): Contenido => (x.F[que].length ? fn() : { vacio: que === 'partes' ? sinPartes : sinGuardias });
const E = (vista: string, id: string, nombre: string, detalle: string, formas: Estadistica['formas'], filtros: FiltroPropio[], opciones: Opcion[], generar: Estadistica['generar'], titulo?: Estadistica['titulo']): Estadistica =>
  ({ vista, id: `${vista}.${id}`, nombre, detalle, formas, filtros, opciones, generar, titulo });
const GT: Estadistica['formas'] = ['grafico', 'tabla', 'ambos'], TG: Estadistica['formas'] = ['tabla', 'grafico', 'ambos'], CIFRAS: Estadistica['formas'] = ['cifras', 'tabla'];
const lineaHoras = (h: { llamado: number; cuartel: number; total: number }, separar: boolean) => (separar ? [h.llamado, h.cuartel] : undefined);
const LEYENDA_ASIS = ['Al llamado', 'Cubriendo cuartel'];

// ───────── Resumen ─────────
const resumen = (x: Entrada) => leer(x, 'resumen', () => sResumen(x.F, x.ctx));
const K_RESUMEN = ['Partes de emergencia', 'Horas hombre', 'Horas hombre por parte', 'Asistencias (persona-parte)', 'Asistentes por parte', 'Salidas de máquinas', 'Personas distintas', 'Guardias registradas', 'Duración promedio', 'Día más activo', 'Tipo de acto más frecuente'];
const RESUMEN: Estadistica[] = [
  E('resumen', 'cifras', 'Cifras del período', 'Partes, horas hombre, asistencias, salidas, personas y guardias.', CIFRAS, PARTES, [cuales(K_RESUMEN)], (x, o) => {
    if (!x.F.partes.length && !x.F.guardias.length) return { vacio: 'No hay partes ni guardias en este período.' };
    const b = resumen(x), h = resumenHoras(x.F.partes), r = datosResumen(x.F);
    return elegidas([
      cifraDe(b.kpi('Partes de emergencia')), cifraHoras('Horas hombre', h.total, `${nf(h.conHoras)} partes con duración`), cifraHoras('Horas hombre por parte', h.conHoras ? h.total / h.conHoras : 0),
      cifraDe(b.kpi('Asistencias (persona-parte)')), cifraNum('Asistentes por parte', r.porParte),
      ...K_RESUMEN.slice(5).map((k) => cifraDe(b.kpi(k))),
    ], o);
  }),
  E('resumen', 'tiempo', 'Evolución en el tiempo', 'Partes, horas hombre o asistentes en cada período.', GT, CON_GRAN,
    [{ k: 'dato', tipo: 'lista', t: 'Dato', ini: 'partes', ops: [['partes', 'Partes de emergencia'], ['horas', 'Horas hombre'], ['asistentes', 'Promedio de asistentes por parte']] }],
    (x, o) => siHay(x, 'partes', () => {
      if (o.dato === 'horas') { const t = horasEnTiempo(x.F, x.f.gran); return enTiempo(t.bk, LEYENDA_ASIS.map((n, i) => ({ n, v: t.v.map((h) => (i ? h.cuartel : h.llamado)) })), { horas: true }); }
      const t = partesEnTiempo(x.F, x.f.gran);
      return o.dato === 'asistentes' ? enTiempo(t.bk, [{ n: 'Asistentes por parte', v: t.promedio.map((v, i) => (t.partes[i] ? Math.round(v * 10) / 10 : null)) }], { sinTotal: true }) : enTiempo(t.bk, [{ n: 'Partes', v: t.partes }]);
    }), (o) => ({ horas: 'Horas hombre en el tiempo', asistentes: 'Asistentes por parte en el tiempo' }[txt(o.dato)] ?? 'Partes de emergencia en el tiempo')),
  E('resumen', 'cuando', 'Cuándo ocurren', 'Partes por día de la semana y franja horaria.', ['grafico', 'tabla'], PARTES, [], (x) => siHay(x, 'partes', () => {
    const r = datosResumen(x.F); return calor('Día', DIAS, FRANJAS_H, r.calor, r.sinHora ? [`${nf(r.sinHora)} ${r.sinHora === 1 ? 'parte sin hora no se cuenta' : 'partes sin hora no se cuentan'}.`] : undefined);
  })),
  E('resumen', 'categorias', 'Quiénes asisten', 'Asistencias de cada categoría y su porcentaje.', GT, PARTES, [], (x) => siHay(x, 'partes', () => reparto('Categoría', 'Asistencias', datosResumen(x.F).categorias.map((c) => [c.t, c.n]))), () => 'Asistencias por categoría'),
  E('resumen', 'calidad', 'Calidad de los datos', 'Qué información falta en los partes del período.', ['tabla'], PARTES, [{ k: 'detalle', tipo: 'si', t: 'Nombrar los partes', ini: true }], (x, o) => siHay(x, 'partes', () => {
    const filas = resumen(x).de('Calidad de los datos', 'calidad')[0].filas;
    return { tabla: { cols: [col('t', 'Revisar', 'texto', 3), col('n', 'Partes', 'num', 0.8), ...(o.detalle ? [col('d', 'Cuáles', 'texto', 5)] : [])], filas: filas.map((f) => ({ t: f.t, n: f.n, d: f.detalle })) } };
  })),
];

// ───────── Horas hombre ─────────
const COL_HP = [col('c', 'Parte', 'texto', 1.3), col('f', 'Fecha', 'fecha', 1.3), col('acto', 'Acto', 'texto', 1.4), col('d', 'Dirección', 'texto', 3), col('dur', 'Duración', 'dur', 1.3), col('na', 'Asistentes'), col('llamado', 'Al llamado', 'horas'), col('cuartel', 'En cuartel', 'horas'), col('total', 'Horas hombre', 'horas')];
const COL_HV = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 1.9), col('partes', 'Partes'), col('llamado', 'Al llamado', 'horas'), col('cuartel', 'En cuartel', 'horas'), col('total', 'Horas hombre', 'horas')];
const K_HORAS = ['Horas hombre', 'Al llamado', 'Cubriendo cuartel', 'Promedio por parte', 'Mediana por parte', 'Promedio por persona', 'Personas con horas', 'Partes que suman', 'Partes sin duración'];
const NOTA_HORAS = 'Horas hombre: duración del parte (hora de inicio a hora de término) por la cantidad de asistentes.';
const totalHoras = (x: Entrada, et: string): FilaInf => { const r = resumenHoras(x.F.partes); return { [et]: 'Total del período', llamado: r.llamado, cuartel: r.cuartel, total: r.total }; };
const HORAS: Estadistica[] = [
  E('horas', 'cifras', 'Cifras de horas hombre', 'Total, al llamado y en cuartel, promedios y partes que suman.', CIFRAS, PARTES, [cuales(K_HORAS)], (x, o) => siHay(x, 'partes', () => {
    const r = resumenHoras(x.F.partes), c = concentracion(horasPorParte(x.F.partes));
    return { ...elegidas([
      cifraHoras('Horas hombre', r.total, 'en el período'), cifraHoras('Al llamado', r.llamado, txtPct(r.llamado, r.total) + ' del total'), cifraHoras('Cubriendo cuartel', r.cuartel, txtPct(r.cuartel, r.total) + ' del total'),
      cifraHoras('Promedio por parte', r.conHoras ? r.total / r.conHoras : 0), cifraHoras('Mediana por parte', c.mediana, 'la mitad suma esto o menos'), cifraHoras('Promedio por persona', r.personas ? r.total / r.personas : 0),
      cifraNum('Personas con horas', r.personas), cifraNum('Partes que suman', r.conHoras), cifraNum('Partes sin duración', r.sinHoras.length, 'no suman horas'),
    ], o), notas: [NOTA_HORAS] };
  })),
  E('horas', 'tiempo', 'Horas en el tiempo', 'Horas hombre de cada período.', GT, CON_GRAN, [separarOp(true)], (x, o) => siHay(x, 'partes', () => {
    const t = horasEnTiempo(x.F, x.f.gran);
    return enTiempo(t.bk, o.separar ? [{ n: LEYENDA_ASIS[0], v: t.v.map((h) => h.llamado) }, { n: LEYENDA_ASIS[1], v: t.v.map((h) => h.cuartel) }] : [{ n: 'Horas hombre', v: t.v.map((h) => h.total) }], { horas: true });
  }), () => 'Horas hombre en el tiempo'),
  E('horas', 'personas', 'Horas por persona', 'Ranking de horas hombre de cada voluntario.', TG, PARTES,
    [CATEGORIA, cuantosOp('20'), separarOp(true), ordenOp('total', [['total', 'Horas hombre'], ['partes', 'Partes'], ['n', 'Nombre']]), colsOp(COL_HV, 'n c partes llamado cuartel total')],
    (x, o) => listado({ cols: COL_HV, filas: filasDe(COL_HV, horasPorPersona(x.F.partes, x.datos, cat(o)) as never), o, orden: txt(o.orden), puesto: true, vacio: 'Nadie sumó horas en este período.',
      leyenda: o.separar ? LEYENDA_ASIS : undefined, barra: (f) => ({ t: String(f.n), v: f.total as number, txt: txtHoras(f.total as number), partes: lineaHoras(f as never, !!o.separar) }) }),
    (o) => 'Horas hombre por persona' + deCat(o)),
  E('horas', 'partes', 'Horas por parte', 'Las emergencias que más horas hombre sumaron.', TG, PARTES,
    [cuantosOp('20'), separarOp(true), ordenOp('total', [['total', 'Horas hombre'], ['dur', 'Duración'], ['na', 'Asistentes'], ['f', 'Fecha: más recientes primero'], ['f+', 'Fecha: más antiguos primero']]), colsOp(COL_HP, 'c f acto dur na total')],
    (x, o) => listado({ cols: COL_HP, filas: filasDe(COL_HP, horasPorParte(x.F.partes).map((p) => ({ ...p, c: p.c || `#${p.id}`, acto: lblActo(p.acto) }))), o, orden: txt(o.orden), luego: 'f', puesto: true, que: ['parte', 'partes'], vacio: x.F.partes.length ? 'Ningún parte del período tiene duración válida.' : sinPartes,
      total: totalHoras(x, 'c'), leyenda: o.separar ? LEYENDA_ASIS : undefined,
      barra: (f) => ({ t: `${f.c} · ${f.acto} · ${fFecha(String(f.f))}`, v: f.total as number, txt: txtHoras(f.total as number), partes: lineaHoras(f as never, !!o.separar) }) }),
    () => 'Horas hombre por parte de emergencia'),
  E('horas', 'faltan', 'Partes sin duración', 'Partes que no suman horas y por qué.', ['tabla'], PARTES, [cuantosOp('0')], (x, o) => {
    const cols = [col('c', 'Parte', 'texto'), col('f', 'Fecha', 'fecha'), col('acto', 'Acto', 'texto', 1.5), col('m', 'Motivo', 'texto', 3)];
    return listado({ cols, filas: resumenHoras(x.F.partes).sinHoras.map((p) => ({ c: p.c || `#${p.id}`, f: p.f, acto: lblActo(p.acto), m: motivoSinHoras(p) })), o, orden: 'f', luego: 'c', que: ['parte', 'partes'], vacio: x.F.partes.length ? 'Todos los partes del período tienen duración válida.' : sinPartes });
  }),
];

// ───────── Actos ─────────
const actos = (x: Entrada, o: Valores) => leer(x, 'actos' + nivel(o), () => sActos(x.F, x.ctx, nivel(o)));
const COL_ACTO = [col('acto', 'Acto', 'texto', 1.8), col('n', 'Cantidad'), col('pct', '% del total', 'pct'), col('as', 'Asist. prom.'), col('mq', 'Máq. prom.'), col('dur', 'Duración prom.', 'dur', 1.3), col('pri', 'Primero', 'fecha', 1.2), col('ult', 'Último', 'fecha', 1.2)];
const deNivel = (t: string) => (o: Valores) => t + (nivel(o) === 'familia' ? ' (por familia)' : '');
const ACTOS: Estadistica[] = [
  E('actos', 'cifras', 'Cifras de actos', 'Tipos distintos, el más frecuente y cuánto concentran los tres primeros.', CIFRAS, PARTES, [NIVEL], (x, o) => siHay(x, 'partes', () => {
    const b = actos(x, o), fam = nivel(o) === 'familia';
    return { cifras: [cifraDe(b.kpi('Más frecuente'), fam ? 'Familia más frecuente' : 'Acto más frecuente'), cifraDe(b.kpi(fam ? 'Familias distintas' : 'Tipos de acto distintos')), cifraDe(b.kpi('Concentración top 3'), 'En los 3 principales'), cifraDe(b.kpi('Con código radial'), 'Partes con código radial')] };
  }), deNivel('Cifras de actos de servicio')),
  E('actos', 'ranking', 'Ranking de actos', 'A qué se sale más, con promedios de asistentes, máquinas y duración.', GT, PARTES,
    [NIVEL, cuantosOp('10'), ordenOp('n', [['n', 'Cantidad'], ['as', 'Asistentes promedio'], ['dur', 'Duración promedio'], ['acto', 'Código']]), colsOp(COL_ACTO, 'acto n pct as mq dur')],
    (x, o) => siHay(x, 'partes', () => listado({ cols: COL_ACTO, filas: filasDe(COL_ACTO, actos(x, o).de('Detalle por tipo de acto', 'tabla')[0].filas.map((f) => ({ ...f, acto: lblActo(String(f.acto)), dur: f.dur || null }))), o, orden: txt(o.orden), luego: 'acto', puesto: true, que: ['tipo', 'tipos'], vacio: sinPartes,
      barra: (f) => ({ t: String(f.acto), v: f.n as number, txt: `${nf(f.n as number)} · ${txtPct(f.n as number, x.F.partes.length)}` }) })), deNivel('Actos más frecuentes')),
  E('actos', 'tiempo', 'Evolución de los principales', 'Los 6 actos más frecuentes y el resto, con la misma escala.', GT, CON_GRAN, [NIVEL], (x, o) => siHay(x, 'partes', () => {
    const c = actos(x, o).de('Evolución de los actos principales', 'columnas')[0]; return enTiempo(cubetas(x.F, x.f.gran), c.series, { multiples: true });
  }), deNivel('Evolución de los actos principales')),
  E('actos', 'dia', 'Acto por día de la semana', 'Los 10 más frecuentes en cada día.', ['grafico', 'tabla'], PARTES, [NIVEL], (x, o) => siHay(x, 'partes', () => { const c = actos(x, o).de('Acto × día de la semana (top 10)', 'calor')[0]; return calor('Acto', c.filas, c.cols, c.M); }), deNivel('Actos por día de la semana')),
  E('actos', 'franja', 'Acto por franja horaria', 'Los 10 más frecuentes según la hora de inicio.', ['grafico', 'tabla'], PARTES, [NIVEL], (x, o) => siHay(x, 'partes', () => { const c = actos(x, o).de('Acto × franja horaria (top 10)', 'calor')[0]; return calor('Acto', c.filas, c.cols, c.M); }), deNivel('Actos por franja horaria')),
];

// ───────── Máquinas ─────────
const maquinas = (x: Entrada) => leer(x, 'maquinas', () => sMaquinas(x.F, x.ctx));
const COL_COND = [col('n', 'Conductor', 'texto', 3), col('c', 'Clave', 'texto'), ...MAQS.map((q) => col(q, q)), col('total', 'Total'), col('pct', '% salidas', 'pct')];
const calorMaq = (id: string, nombre: string, detalle: string, bloque: string, eje: string) => E('maquinas', id, nombre, detalle, ['grafico', 'tabla'], PARTES, [], (x) => siHay(x, 'partes', () => { const c = maquinas(x).de(bloque, 'calor')[0]; return calor(eje, c.filas, c.cols, c.M); }), () => 'Máquinas: ' + nombre.replace(/^Máquina /, ''));
const MAQUINAS: Estadistica[] = [
  E('maquinas', 'comparacion', 'Comparación entre máquinas', 'Salidas, participación, asistentes y duración media de cada una.', TG, PARTES, [], (x) => siHay(x, 'partes', () => {
    const b = maquinas(x), tot = b.kpi('Total de salidas').num ?? 0, mini = b.de('Asistentes y duración por máquina', 'mini')[0].items;
    const filas = b.de('Participación de cada máquina', 'dona')[0].items.map((u): FilaInf => { const l = mini.find((m) => m.q === u.label)!.lineas; return { q: u.label, n: u.v, p: Math.round(pct(u.v, tot) * 10) / 10, pp: numEs(b.kpi(`${u.label} · salidas`).detalle ?? '') ?? 0, as: numEs(l[0]), dur: minDe(l[1].replace(' de duración media', '')) }; });
    return {
      grafico: { tipo: 'barras', items: filas.map((f) => ({ t: String(f.q), v: f.n as number, txt: `${nf(f.n as number)} · ${txtPct(f.n as number, tot)}` })) },
      tabla: { cols: [col('q', 'Máquina', 'texto', 1.2), col('n', 'Salidas'), col('p', '% de las salidas', 'pct'), col('pp', 'En los partes', 'pct'), col('as', 'Asistentes por parte'), col('dur', 'Duración media', 'dur')], filas, total: { q: 'Total', n: tot, p: tot ? 100 : 0 } },
      notas: ['«En los partes»: en qué porcentaje de los partes salió cada máquina.'],
    };
  })),
  E('maquinas', 'tiempo', 'Salidas en el tiempo', 'Salidas de cada máquina en cada período.', GT, CON_GRAN, [], (x) => siHay(x, 'partes', () => enTiempo(cubetas(x.F, x.f.gran), maquinas(x).de('Movimientos de máquinas en el tiempo', 'columnas')[0].series)), () => 'Salidas de máquinas en el tiempo'),
  E('maquinas', 'juntas', 'Qué máquinas salen juntas', 'Combinaciones en un mismo parte.', GT, PARTES, [], (x) => siHay(x, 'partes', () => reparto('Combinación', 'Partes', maquinas(x).de('Combinaciones de máquinas', 'barras')[0].items.map((i) => [i.label, i.v]), x.F.partes.length, { pct: '% de los partes', sinTotal: true }))),
  calorMaq('dia', 'Máquina por día de la semana', 'Salidas de cada máquina en cada día.', 'Máquina × día de la semana', 'Máquina'),
  calorMaq('franja', 'Máquina por franja horaria', 'Salidas de cada máquina según la hora.', 'Máquina × franja horaria', 'Máquina'),
  calorMaq('actos', 'Máquina por tipo de acto', 'A qué va cada una, en los 12 actos más frecuentes.', 'Máquina × tipo de acto (12 más frecuentes)', 'Acto'),
  E('maquinas', 'conductores', 'Salidas por conductor', 'Cuántas veces condujo cada persona cada máquina.', TG, ['acto', 'maq', 'rentado'],
    [cuantosOp('20'), ordenOp('total', [['total', 'Total de salidas'], ...MAQS.map((q): [string, string] => [q, 'Salidas de ' + q]), ['n', 'Nombre']]), colsOp(COL_COND, 'n c B-2 HX-2 H-2 total pct')],
    (x, o) => siHay(x, 'partes', () => {
      const b = maquinas(x), nota = b.de('Salidas por conductor', 'nota')[0], ocultas = nota ? numEs(nota.texto) : 0;
      return listado({ cols: COL_COND, filas: filasDe(COL_COND, b.de('Salidas por conductor', 'tabla')[0].filas), o, orden: txt(o.orden), puesto: true, que: ['conductor', 'conductores'], vacio: 'No hay conductores registrados en este período.',
        notas: ['Según los partes registrados en la app.', ...(ocultas ? [`${nf(ocultas)} ${ocultas === 1 ? 'salida' : 'salidas'} del conductor rentado no se ${ocultas === 1 ? 'muestra' : 'muestran'}.`] : [])],
        barra: (f) => { const v = (MAQS.includes(txt(o.orden)) ? f[txt(o.orden)] : f.total) as number; return { t: String(f.n), v, txt: nf(v) }; } });
    })),
];

// ───────── Horarios ─────────
const sinHora = 'Los partes de este período no tienen hora de inicio registrada.';
const horarios = (x: Entrada, fn: (b: ReturnType<typeof leer>) => Contenido): Contenido => {
  if (!x.F.partes.length) return { vacio: sinPartes };
  const b = leer(x, 'horarios', () => sHorarios(x.F)); if (b.vacio) return { vacio: sinHora };
  const falta = x.F.partes.length - (b.kpi('Partes con hora').num ?? 0), c = fn(b);
  return falta ? { ...c, notas: [...(c.notas ?? []), `${nf(falta)} ${falta === 1 ? 'parte sin hora de inicio no se cuenta' : 'partes sin hora de inicio no se cuentan'}.`] } : c;
};
const HORARIOS: Estadistica[] = [
  E('horarios', 'cifras', 'Cifras de horarios', 'Hora más común, franja más activa y partes diurnos.', CIFRAS, PARTES, [cuales(['Hora más común', 'Franja más activa', 'Diurnas (08–20 h)', 'Partes con hora'])], (x, o) => horarios(x, (b) => elegidas(['Hora más común', 'Franja más activa', 'Diurnas (08–20 h)', 'Partes con hora'].map((k) => cifraDe(b.kpi(k))), o)), () => 'Cifras de horarios de salida'),
  E('horarios', 'hora', 'Salidas por hora del día', 'Partes según la hora en que empezaron, de 00 a 23.', GT, PARTES, [], (x) => horarios(x, (b) => {
    const f = b.de('Detalle por hora', 'tabla')[0].filas, n = f.map((r) => r.n as number);
    return { grafico: { tipo: 'columnas', etiquetas: etiquetasFijas(f.map((_, h) => String(h).padStart(2, '0')), (_, h) => horaTxt(h)), series: [{ n: 'Partes', v: n }] },
      tabla: { cols: [col('hora', 'Hora', 'texto', 1.6), col('n', 'Partes'), col('pct', '% del total', 'pct'), col('as', 'Asist. prom.'), col('dur', 'Duración prom.', 'dur')], filas: f.map((r) => ({ hora: r.hora as string, n: r.n as number, pct: r.pct as number, as: r.n ? (r.as as number) : null, dur: (r.dur as number) || null })), total: { hora: 'Total', n: n.reduce((s, v) => s + v, 0), pct: 100 } } };
  })),
  E('horarios', 'comunes', 'Horarios más comunes', 'Ranking de las horas con más salidas.', TG, PARTES, [cuantosOp('10', 'Cuántas mostrar')], (x, o) => horarios(x, (b) => {
    const cols = [col('hora', 'Hora', 'texto', 2), col('n', 'Partes'), col('pct', '% del total', 'pct')];
    return listado({ cols, filas: filasDe(cols, b.de('Detalle por hora', 'tabla')[0].filas.filter((f) => (f.n as number) > 0)), o, orden: 'n', luego: 'hora', puesto: true, que: ['hora', 'horas'], vacio: sinHora, barra: (f) => ({ t: String(f.hora), v: f.n as number, txt: `${nf(f.n as number)} · ${nf(f.pct as number)} %` }) });
  })),
  E('horarios', 'franja', 'Franja del día', 'Madrugada, mañana, tarde y noche.', GT, PARTES, [], (x) => horarios(x, (b) => reparto('Franja', 'Partes', b.de('Salidas por franja del día', 'dona')[0].items.map((i) => [i.label, i.v]))), () => 'Salidas por franja del día'),
  E('horarios', 'dia', 'Hora por día de la semana', 'Qué horas concentran salidas cada día.', ['grafico', 'tabla'], PARTES, [], (x) => horarios(x, (b) => { const c = b.de('Hora × día de la semana', 'calor')[0]; return calor('Hora', c.filas, c.cols, c.M); })),
  E('horarios', 'maquinas', 'Hora más común por máquina', 'La hora y la franja con más salidas de cada una.', ['tabla'], PARTES, [], (x) => horarios(x, (b) => ({
    tabla: { cols: [col('q', 'Máquina', 'texto'), col('h', 'Hora más común', 'texto', 3), col('fr', 'Franja', 'texto')], filas: b.de('Hora más común por máquina', 'mini')[0].items.map((m) => ({ q: m.q, h: m.lineas[0], fr: (m.lineas[1] ?? '—').replace('Franja más común: ', '') })) },
  }))),
  E('horarios', 'actos', 'Hora más común por acto', 'Los 15 actos más frecuentes y a qué hora ocurren.', ['tabla'], PARTES, [], (x) => horarios(x, (b) => ({ tabla: tablaDe(b.de('Hora más común por tipo de acto', 'tabla')[0]) })), () => 'Hora más común por tipo de acto'),
];

// ───────── Asistencia por llamado ─────────
const COL_LL = [col('c', 'Parte', 'texto', 1.3), col('f', 'Fecha', 'fecha', 1.3), col('hi', 'Inicio', 'texto', 0.8), col('ht', 'Término', 'texto', 0.9), col('acto', 'Acto', 'texto', 1.3), col('d', 'Dirección', 'texto', 3), col('mq', 'Máquinas', 'texto', 1.6), col('na', 'Asistentes'), col('ll', 'Al llamado'), col('cu', 'En cuartel')];
const filaLl = (p: ParteStats): FilaInf => ({ c: p.c || `#${p.id}`, f: p.f, hi: p.hi?.slice(0, 5) || '—', ht: p.ht?.slice(0, 5) || '—', acto: p.t || lblActo(p.acto), d: p.d || '—', mq: p.mq.join(', ') || '—', na: p.na, ll: p.na - p.cu.length, cu: p.cu.length });
const LLAMADOS: Estadistica[] = [
  E('llamados', 'lista', 'Listado de partes', 'Cada parte con fecha, acto, dirección, máquinas y asistentes.', ['tabla'], PARTES,
    [cuantosOp('0'), ordenOp('f+', [['f+', 'Fecha: más antiguos primero'], ['f', 'Fecha: más recientes primero'], ['na', 'Asistentes']]), colsOp(COL_LL, 'c f hi acto d mq na')],
    (x, o) => listado({ cols: COL_LL, filas: x.F.partes.slice().sort((a, b) => (a.f + (a.hi || '')).localeCompare(b.f + (b.hi || ''))).map((p) => ({ ...filaLl(p), k: (p.hi || '') + String(p.id).padStart(8, '0') })), o, orden: txt(o.orden), luego: 'k', que: ['parte', 'partes'], vacio: sinPartes, total: { c: 'Total', na: x.F.partes.reduce((s, p) => s + p.na, 0), ll: x.F.partes.reduce((s, p) => s + p.na - p.cu.length, 0), cu: x.F.partes.reduce((s, p) => s + p.cu.length, 0) } }),
    () => 'Partes de emergencia del período'),
  E('llamados', 'asistentes', 'Asistentes de cada parte', 'Quiénes fueron al llamado y quiénes cubrieron cuartel.', ['tabla'], PARTES,
    [{ k: 'partes', tipo: 'partes', t: 'Partes', ayuda: 'Sin elegir ninguno, usa los más recientes del período.' }, { ...cuantosOp('10'), ayuda: 'Solo si no eliges los partes uno a uno.' },
      { k: 'formato', tipo: 'lista', t: 'Mostrar', ini: 'nombres', ops: [['nombres', 'Un renglón por parte, con los nombres'], ['detalle', 'Una lista por parte, con clave y categoría']] }],
    (x, o) => {
      const ids = new Set(lista(o.partes)), reciente = (a: ParteStats, b: ParteStats) => (b.f + (b.hi || '')).localeCompare(a.f + (a.hi || '')) || b.id - a.id;
      const todos = (ids.size ? x.datos.partes.filter((p) => ids.has(String(p.id))) : x.F.partes).slice().sort(reciente), n = Number(txt(o.cuantos)) || Infinity, ps = ids.size ? todos : todos.slice(0, n);
      if (!ps.length) return { vacio: sinPartes };
      const notas = ps.length < todos.length ? [`Se muestran los ${nf(ps.length)} partes más recientes de ${nf(todos.length)}.`] : undefined;
      if (o.formato === 'detalle') {
        const cols = [col('c', 'Clave', 'texto'), col('n', 'Nombre', 'texto', 3), col('cat', 'Categoría', 'texto', 1.9), col('a', 'Asistencia', 'texto', 1.6)];
        return { colGrupo: 'Parte', notas, grupos: ps.map((p) => ({ titulo: `${p.c || '#' + p.id} · ${lblActo(p.acto)} · ${fFecha(p.f)}`, c: p.na ? { tabla: { cols, filas: llAsistentes(x.datos, p).map((a) => ({ c: a.c, n: a.n, cat: CATS[a.cat] || a.cat, a: a.cu ? 'Cubrió cuartel' : 'Al llamado' })) } } : { vacio: 'Sin asistentes registrados.' } })) };
      }
      const nombres = (p: ParteStats, cu: boolean) => llAsistentes(x.datos, p).filter((a) => a.cu === cu).map((a) => a.n).join(', ') || '—';
      return { notas, tabla: { cols: [col('c', 'Parte', 'texto', 1.1), col('f', 'Fecha', 'fecha', 1.1), col('acto', 'Acto', 'texto', 1), col('na', 'Total', 'num', 0.6), col('ll', 'Al llamado', 'texto', 4), col('cu', 'Cubriendo cuartel', 'texto', 2)], filas: ps.map((p) => ({ c: p.c || `#${p.id}`, f: p.f, acto: lblActo(p.acto), na: p.na, ll: nombres(p, false), cu: nombres(p, true) })) } };
    }),
];

// ───────── Por persona ─────────
const rotulo = (x: Entrada, c: string) => `${nombre(x.datos, c)} (${c})`;
/** Una parte por persona elegida. */
const porPersona = (x: Entrada, o: Valores, fn: (c: string) => Contenido): Contenido => {
  const cs = lista(o.personas);
  if (!cs.length) return { vacio: 'Elige al menos una persona en las opciones.' };
  const grupos = cs.map((c) => ({ titulo: rotulo(x, c), c: fn(c) })), notas = grupos.find((g) => g.c.notas)?.c.notas, iguales = notas && grupos.every((g) => !g.c.notas || g.c.notas.join() === notas.join());
  // Una nota que se repite en todas las personas se escribe una sola vez, al final.
  return iguales && cs.length > 1 ? { colGrupo: 'Persona', notas, grupos: grupos.map((g) => ({ ...g, c: { ...g.c, notas: undefined } })) } : { colGrupo: 'Persona', grupos };
};
const EP = (id: string, nombre: string, detalle: string, formas: Estadistica['formas'], opciones: Opcion[], fn: (x: Entrada, o: Valores, c: string) => Contenido, titulo?: Estadistica['titulo'], filtros = PARTES) =>
  E('persona', id, nombre, detalle, formas, filtros, [PERSONAS, ...opciones], (x, o) => (x.F.partes.length || x.F.guardias.length ? porPersona(x, o, (c) => fn(x, o, c)) : { vacio: 'No hay partes ni guardias en este período.' }), titulo);
const K_PERSONA = ['Horas hombre', 'Puesto por horas', 'Partes asistidos', 'Al llamado', 'En cuartel', 'Puesto por partes', 'Guardias cumplidas', 'Cumplimiento de guardias', 'Inasistencias', 'Atrasos', 'Apoyos', 'Jefe de guardia', 'Conductor de guardia', 'Primera asistencia', 'Última asistencia'];
const COL_PP = [col('c', 'Parte', 'texto', 1.3), col('f', 'Fecha', 'fecha', 1.3), col('hi', 'Hora', 'texto', 0.8), col('acto', 'Acto', 'texto', 1.3), col('d', 'Dirección', 'texto', 3), col('mq', 'Máquinas', 'texto', 1.6), col('modo', 'Asistió', 'texto', 1.3), col('min', 'Horas', 'horas')];
const COL_PG = [col('f', 'Fecha', 'fecha'), col('t', 'Turno', 'texto'), col('est', 'Estado', 'texto', 2), col('rol', 'Rol', 'texto', 2), col('obs', 'Observación', 'texto', 2.5)];
const COL_LADO = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 1.9), col('partes', 'Partes'), col('pct', '% partes', 'pct'), col('horas', 'Horas hombre', 'horas'), col('g', 'Guardias'), col('cumpl', 'Cumplimiento', 'pct', 1.2), col('just', 'Inas. justif.'), col('falla', 'Inas. injustif.'), col('atr', 'Atrasos')];
const PERSONA: Estadistica[] = [
  EP('cifras', 'Cifras de la persona', 'Horas, partes, puesto, guardias, cumplimiento y atrasos.', CIFRAS, [cuales(K_PERSONA)], (x, o, c) => {
    const h = horasDePersona(x.F, x.datos, c), r = resumenPersona(x.F, x.datos, c), k = comparar(x.F, x.datos, c), g = r.guardias, cu = g.gd + g.gn;
    return elegidas([
      cifraHoras('Horas hombre', h.total, `${nf(h.partes)} ${h.partes === 1 ? 'parte' : 'partes'} con duración`), { t: 'Puesto por horas', txt: h.puesto ? `${h.puesto}° de ${h.de}` : '—' },
      cifraNum('Partes asistidos', r.partes, txtPct(r.partes, x.F.partes.length) + ' de los partes'), cifraNum('Al llamado', r.partes - r.cuartel), cifraNum('En cuartel', r.cuartel), { t: 'Puesto por partes', txt: k.n ? `${k.puesto}° de ${k.de}` : '—', d: k.n ? `${k.puestoCat}° de ${k.deCat} en ${CATS[k.cat] || k.cat}` : undefined },
      cifraNum('Guardias cumplidas', cu, `${nf(g.gn)} nocturnas · ${nf(g.gd)} diurnas`), { t: 'Cumplimiento de guardias', txt: r.asignadas ? txtPct(cu, r.asignadas) : '—', n: r.asignadas ? Math.round(pct(cu, r.asignadas) * 10) / 10 : undefined, tipo: 'pct' },
      cifraNum('Inasistencias', g.just + g.falla, `${nf(g.just)} justif. · ${nf(g.falla)} injustif.`), cifraNum('Atrasos', g.atr, g.atr ? `${nf(g.atrMin)} min en total` : undefined), cifraNum('Apoyos', g.apoyo, 'sin estar de turno'),
      cifraNum('Jefe de guardia', g.jefe), cifraNum('Conductor de guardia', g.cond), { t: 'Primera asistencia', txt: fFecha(r.primera) }, { t: 'Última asistencia', txt: fFecha(r.ultima) },
    ], o);
  }, undefined, [...PARTES, 'gt']),
  EP('meses', 'Evolución por mes', 'Horas, partes o guardias de cada mes.', GT, [{ k: 'dato', tipo: 'lista', t: 'Dato', ini: 'horas', ops: [['horas', 'Horas hombre'], ['partes', 'Partes asistidos'], ['guardias', 'Guardias cumplidas']] }], (x, o, c) => {
    const et = (l: Array<{ mes: string }>) => l.map((m, i) => etiquetaMes(m.mes, i === 0));
    if (o.dato === 'horas') { const { meses: m, total } = horasDePersona(x.F, x.datos, c); return total ? enEje('Mes', et(m), [{ n: LEYENDA_ASIS[0], v: m.map((h) => h.llamado) }, { n: LEYENDA_ASIS[1], v: m.map((h) => h.cuartel) }], { horas: true }) : { vacio: 'No suma horas hombre en este período.' }; }
    const m = resumenPersona(x.F, x.datos, c).meses, g = o.dato === 'guardias';
    if (!m.some((h) => (g ? h.nocturnas + h.diurnas : h.llamado + h.cuartel))) return { vacio: g ? 'No cumplió guardias en este período.' : 'No asistió a partes en este período.' };
    return enEje('Mes', et(m), g ? [{ n: 'Nocturnas', v: m.map((h) => h.nocturnas) }, { n: 'Diurnas', v: m.map((h) => h.diurnas) }] : [{ n: LEYENDA_ASIS[0], v: m.map((h) => h.llamado) }, { n: LEYENDA_ASIS[1], v: m.map((h) => h.cuartel) }]);
  }, (o) => ({ partes: 'Partes asistidos por mes', guardias: 'Guardias cumplidas por mes' }[txt(o.dato)] ?? 'Horas hombre por mes'), [...PARTES, 'gt']),
  EP('reparto', 'Actos, días o máquinas', 'A qué asiste más cada persona.', GT, [{ k: 'por', tipo: 'lista', t: 'Agrupar por', ini: 'actos', ops: [['actos', 'Tipo de acto (los 8 principales)'], ['dias', 'Día de la semana'], ['maquinas', 'Máquina']] }], (x, o, c) => {
    const r = resumenPersona(x.F, x.datos, c); if (!r.partes) return { vacio: 'No asistió a partes en este período.' };
    return o.por === 'dias' ? reparto('Día', 'Partes', DIAS.map((t, i) => [t, r.dias[i]]), r.partes) : reparto(o.por === 'maquinas' ? 'Máquina' : 'Acto', 'Partes', o.por === 'maquinas' ? r.maquinas : r.actos.map(([a, n]) => [lblActo(a), n]), r.partes, { pct: '% de sus partes', sinTotal: true });
  }, (o) => 'Partes de la persona por ' + ({ dias: 'día de la semana', maquinas: 'máquina' }[txt(o.por)] ?? 'tipo de acto')),
  EP('comparacion', 'Comparación con la Compañía', 'Frente al promedio de su categoría y de todos.', ['tabla'], [], (x, _o, c) => {
    const h = horasDePersona(x.F, x.datos, c), k = comparar(x.F, x.datos, c);
    return { tabla: { cols: [col('t', 'Dato', 'texto', 2.2), col('a', 'La persona', 'num', 1.2), col('b', 'Promedio ' + (CATS[k.cat] || k.cat).toLowerCase(), 'num', 1.4), col('d', 'Promedio Compañía', 'num', 1.4)], filas: [
      { t: 'Horas hombre', a: h.total, b: h.promedioCat, d: h.promedio, _tipo: 'horas' }, { t: 'Partes asistidos', a: k.n, b: k.promCat, d: k.promCia },
      { t: 'Guardias cumplidas', a: k.guardias, b: k.promGuardiasCat, d: k.promGuardias }, { t: 'Cumplimiento de guardias', a: k.cumpl, b: k.cumplCat, d: k.cumplCia, _tipo: 'pct' }] },
      notas: ['Horas: promedio entre quienes sumaron horas. Partes y guardias: entre las personas de las listas o que participaron.'] };
  }, undefined, [...PARTES, 'gt']),
  EP('partes', 'Partes asistidos', 'Cada parte al que fue o en que cubrió cuartel.', ['tabla'], [cuantosOp('0'), ordenOp('f', [['f', 'Fecha: más recientes primero'], ['f+', 'Fecha: más antiguos primero'], ['min', 'Horas']]), colsOp(COL_PP, 'c f hi acto d modo min')], (x, o, c) => {
    const dur = new Map(x.F.partes.map((p) => [p.id, p.dur]));
    return listado({ cols: COL_PP, filas: filasDe(COL_PP, partesAsistidos(x.F, x.datos, c).map((p) => ({ ...p, acto: lblActo(p.acto), min: dur.get(p.id) ?? null, modo: p.modo === 'Cuartel' ? 'En cuartel' : 'Al llamado' }))), o, orden: txt(o.orden), luego: 'c', que: ['parte', 'partes'], vacio: 'Sin partes asistidos en este período.' });
  }),
  EP('guardias', 'Guardias de la persona', 'Cada guardia con su estado, rol y observación.', ['tabla'], [cuantosOp('0'), colsOp(COL_PG, 'f t est rol obs')], (x, o, c) => listado({ cols: COL_PG, filas: filasDe(COL_PG, guardiasPersona(x.F, c)), o, orden: 'f', luego: 't', que: ['guardia', 'guardias'], vacio: 'Sin guardias en este período.' }), undefined, ['gt']),
  EP('registros', 'Lo que registró en el sistema', 'Partes que reportó o guardias que creó.', ['tabla'], [{ k: 'que', tipo: 'lista', t: 'Registros', ini: 'partes', ops: [['partes', 'Partes que reportó'], ['guardias', 'Guardias que creó']] }], (x, o, c) => {
    if (!hayRegistros(x.datos)) return { vacio: 'Los datos no indican quién registró cada parte o guardia.' };
    if (o.que === 'guardias') { const cols = [col('f', 'Fecha', 'fecha'), col('t', 'Turno', 'texto'), col('est', 'Personal', 'texto', 2), col('n', 'Integrantes')]; return listado({ cols, filas: filasDe(cols, guardiasRegistradas(x.F, x.datos, c)), o: {}, orden: 'f', luego: 't', vacio: 'No creó guardias en este período.' }); }
    const cols = [...COL_PP.slice(0, 6), col('na', 'Asistentes')];
    return listado({ cols, filas: filasDe(cols, partesRegistrados(x.F, x.datos, c).map((p) => ({ ...p, acto: lblActo(p.acto) }))), o: {}, orden: 'f', luego: 'c', vacio: 'No reportó partes en este período.' });
  }, (o) => (o.que === 'guardias' ? 'Guardias que creó en el sistema' : 'Partes que reportó en el sistema')),
  E('persona', 'lado', 'Personas lado a lado', 'Una fila por persona, para comparar entre varias.', TG, [...PARTES, 'gt'],
    [PERSONAS, { k: 'medida', tipo: 'lista', t: 'Ordenar y graficar por', ini: 'partes', ops: [['partes', 'Partes'], ['horas', 'Horas hombre'], ['g', 'Guardias'], ['cumpl', 'Cumplimiento']] }, colsOp(COL_LADO, 'n c partes horas g cumpl just falla')],
    (x, o) => {
      const cs = lista(o.personas); if (!cs.length) return { vacio: 'Elige al menos una persona en las opciones.' };
      if (!x.F.partes.length && !x.F.guardias.length) return { vacio: 'No hay partes ni guardias en este período.' };
      const t = new Map(personasTabla(x.F, x.datos, null).map((f) => [f.c, f])), h = new Map(horasPorPersona(x.F.partes, x.datos).map((f) => [f.c, f.total])), m = txt(o.medida);
      const filas = cs.map((c) => ({ partes: 0, pct: 0, g: 0, cumpl: null, just: 0, falla: 0, atr: 0, ...t.get(c), c, n: nombre(x.datos, c), cat: x.datos.P[c]?.cat, horas: h.get(c) ?? 0 }));
      return listado({ cols: COL_LADO, filas: filasDe(COL_LADO, filas), o, orden: m, puesto: true, vacio: '', barra: (f) => ({ t: String(f.n), v: (f[m] as number) ?? 0, txt: m === 'horas' ? txtHoras(f.horas as number) : f[m] == null ? '—' : nf(f[m] as number) + (m === 'cumpl' ? ' %' : '') }) });
    }, () => 'Comparación entre personas'),
];

// ───────── Ranking ─────────
const COL_TOP = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 1.9), col('partes', 'Partes'), col('pct', '% partes', 'pct'), col('ll', 'Al llamado'), col('cu', 'En cuartel'), col('gd', 'G. diurnas'), col('gn', 'G. nocturnas'), col('g', 'Guardias'), col('comb', 'Combinado', 'num', 1.1), col('ult', 'Última asistencia', 'fecha', 1.3)];
const TIT_TOP: Record<string, string> = { partes: 'Ranking de asistencia a emergencias', guardias: 'Ranking de guardias cumplidas', combinado: 'Ranking de asistencias y guardias' };
const TOP: Estadistica[] = [
  E('top', 'ranking', 'Ranking de asistencia', 'Por partes, guardias o ambos, con el N° a la izquierda.', TG, [...PARTES, 'gt'],
    [{ k: 'metrica', tipo: 'lista', t: 'Ordenar por', ini: 'partes', ops: [['partes', 'Partes'], ['guardias', 'Guardias cumplidas'], ['combinado', 'Partes y guardias']] }, CATEGORIA, cuantosOp('20'), colsOp(COL_TOP, 'n c cat partes pct gd gn comb')],
    (x, o) => {
      if (!x.F.partes.length && !x.F.guardias.length) return { vacio: 'No hay partes ni guardias en este período.' };
      const met = (txt(o.metrica) || 'partes') as MetricaTop, k = { partes: 'partes', guardias: 'g', combinado: 'comb' }[met], base = met === 'partes' ? x.F.partes.length : met === 'guardias' ? x.F.guardias.length : x.F.partes.length + x.F.guardias.length;
      const filas = leer(x, 'top' + met + txt(o.cat), () => sTop(x.F, x.ctx, met, txt(o.cat) || 'todas')).de('Ranking completo', 'tabla')[0].filas.filter((f) => (f[k] as number) > 0);
      return listado({ cols: COL_TOP, filas: filasDe(COL_TOP, filas), o, orden: k, puesto: true, vacio: 'Nadie con registros en este período.', barra: (f) => ({ t: String(f.n), v: f[k] as number, txt: `${nf(f[k] as number)} · ${txtPct(f[k] as number, base)}` }),
        notas: [`Porcentaje sobre ${nf(base)} ${met === 'partes' ? 'partes' : met === 'guardias' ? 'guardias' : 'partes y guardias'} del período.`] });
    }, (o) => TIT_TOP[txt(o.metrica) || 'partes'] + deCat(o)),
];

// ───────── Asistencia general ─────────
const asistencia = (x: Entrada, c = 'todas') => leer(x, 'asis' + c, () => sAsistencia(x.F, x.ctx, c));
const COL_AS = [...COL_TOP.slice(0, 7), col('g', 'Guardias'), col('just', 'Inas. justif.'), col('falla', 'Inas. injustif.'), col('atrMin', 'Min. de atraso'), col('ult', 'Última asistencia', 'fecha', 1.3)];
const K_ASIS = [...CAT_ORD.map((c) => CATS[c]), 'Al llamado', 'Cubriendo cuartel', 'Sin ninguna asistencia'];
const ASISTENCIA: Estadistica[] = [
  E('asistencia', 'cifras', 'Cifras de asistencia', 'Asistencias por categoría, al llamado y en cuartel.', CIFRAS, PARTES, [cuales(K_ASIS)], (x, o) => siHay(x, 'partes', () => elegidas(K_ASIS.map((k) => cifraDe(asistencia(x).kpi(k))), o))),
  E('asistencia', 'categorias', 'Participación por categoría', 'Qué parte de las asistencias aporta cada una.', GT, PARTES, [], (x) => siHay(x, 'partes', () => reparto('Categoría', 'Asistencias', asistencia(x).de('Participación por categoría', 'dona')[0].items.map((i) => [i.label, i.v])))),
  E('asistencia', 'tiempo', 'Categorías en el tiempo', 'Asistencias de cada categoría en cada período.', GT, CON_GRAN, [CATEGORIA], (x, o) => siHay(x, 'partes', () => {
    const s = asistencia(x).de('Asistencias por categoría en el tiempo', 'columnas')[0].series; return enTiempo(cubetas(x.F, x.f.gran), cat(o) ? s.filter((y) => y.n === CATS[cat(o)!]) : s);
  }), (o) => 'Asistencias en el tiempo' + (deCat(o) || ' por categoría')),
  E('asistencia', 'histograma', 'Asistentes por parte', 'Cuántos partes tuvieron pocos o muchos asistentes.', GT, PARTES, [], (x) => siHay(x, 'partes', () => { const c = asistencia(x).de('Asistentes por parte (histograma)', 'columnas')[0]; return enEje('Asistentes', etiquetasFijas(c.labels), [{ n: 'Partes', v: c.series[0].v }], { pct: true }); }), () => 'Partes según su cantidad de asistentes'),
  E('asistencia', 'personas', 'Asistencia por persona', 'Partes, guardias, inasistencias y atrasos de cada una.', TG, [...PARTES, 'gt'],
    [CATEGORIA, cuantosOp('0'), separarOp(false), ordenOp('partes', [['partes', 'Partes'], ['g', 'Guardias'], ['falla', 'Inasistencias injustificadas'], ['n', 'Nombre']]), colsOp(COL_AS, 'n c cat partes pct ll cu g')],
    (x, o) => siHay(x, 'partes', () => listado({ cols: COL_AS, filas: filasDe(COL_AS, asistencia(x, txt(o.cat) || 'todas').de('Asistencia por persona', 'tabla')[0].filas), o, orden: txt(o.orden), puesto: true, vacio: 'Nadie con registros en este período.', leyenda: o.separar ? LEYENDA_ASIS : undefined,
      barra: (f) => ({ t: String(f.n), v: f.partes as number, txt: `${nf(f.partes as number)} · ${nf(f.pct as number)} %`, partes: o.separar ? [f.ll as number, f.cu as number] : undefined }) })), (o) => 'Asistencia por persona' + deCat(o)),
  E('asistencia', 'llenos', 'Partes con más asistentes', 'Las emergencias más concurridas.', TG, PARTES, [cuantosOp('10')], (x, o) => {
    const cols = [col('c', 'Parte', 'texto', 1.2), col('f', 'Fecha', 'fecha', 1.2), col('acto', 'Acto', 'texto', 1.2), col('d', 'Dirección', 'texto', 3), col('na', 'Asistentes')];
    return listado({ cols, filas: filasDe(cols, x.F.partes.map(filaLl).map((f, i) => ({ ...f, acto: lblActo(x.F.partes[i].acto) }))), o, orden: 'na', luego: 'f', puesto: true, que: ['parte', 'partes'], vacio: sinPartes, barra: (f) => ({ t: `${f.c} · ${f.acto} · ${fFecha(String(f.f))}`, v: f.na as number, txt: nf(f.na as number) }) });
  }),
  E('asistencia', 'sin', 'Personas sin asistencia', 'Quienes están en la lista sin partes ni guardias.', ['tabla'], [], [CATEGORIA], (x, o) => {
    const con = new Set(personasTabla(x.F, x.datos, null).filter((r) => r.partes > 0 || r.g > 0).map((r) => r.c)), P = x.datos.P, cols = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 2)];
    const filas = Object.keys(P).filter((c) => P[c].lista && !con.has(c) && (!cat(o) || P[c].cat === cat(o))).map((c) => ({ n: nombre(x.datos, c), c, cat: P[c].cat }));
    return listado({ cols, filas: filasDe(cols, filas), o: {}, orden: 'n', luego: 'c', vacio: 'Todas las personas de la lista tienen al menos una asistencia.', notas: [`${nf(filas.length)} ${filas.length === 1 ? 'persona' : 'personas'} sin partes ni guardias en el período.`] });
  }, (o) => 'Personas sin ninguna asistencia' + deCat(o)),
];

// ───────── Canjes y aspirantes ─────────
function grupo(vista: 'canjes' | 'aspirantes'): Estadistica[] {
  const canje = vista === 'canjes', T = canje ? 'Canjes' : 'Aspirantes', tt = canje ? 'Asistencia de canjes y participantes' : 'Asistencia de aspirantes', con = (canje ? 'Confederados' : 'Aspirantes') + ' con asistencia';
  const b = (x: Entrada) => leer(x, vista, () => (canje ? sCanjes : sAspirantes)(x.F, x.ctx));
  const K = [con, 'Asistencias (persona-parte)', 'Partes con al menos 1', 'Promedio por parte (donde asisten)', 'Guardias cumplidas'];
  const COLS = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('partes', 'Partes'), col('pct', '% partes', 'pct'), col('g', 'Guardias'), col('just', 'Inas. justif.'), col('falla', 'Inas. injustif.'), col('atrMin', 'Min. de atraso'), col('pri', 'Primera', 'fecha', 1.2), col('ult', 'Última', 'fecha', 1.2), col('dias', 'Días desde la última'), col('acto', 'Acto más frecuente', 'texto', 1.4)];
  const barras = (x: Entrada, t: string) => b(x).de(t, 'barras')[0].items.map((i): [string, number] => [i.label, i.v]), nadie: Contenido = { vacio: `No hay asistencias de ${T.toLowerCase()} en este período.` };
  const hay = (x: Entrada, fn: () => Contenido) => siHay(x, 'partes', () => (b(x).kpi('Asistencias (persona-parte)').num ? fn() : nadie));
  return [
    E(vista, 'cifras', `Cifras de ${T.toLowerCase()}`, 'Cuántos asisten, a cuántos partes y sus guardias.', CIFRAS, PARTES, [cuales(K)], (x, o) => siHay(x, 'partes', () => elegidas(K.map((k) => cifraDe(b(x).kpi(k))), o))),
    E(vista, 'tiempo', 'Asistencia en el tiempo', 'Asistencias del grupo en cada período.', GT, CON_GRAN, [], (x) => hay(x, () => enTiempo(cubetas(x.F, x.f.gran), b(x).de(tt + ' en el tiempo', 'columnas')[0].series)), () => tt + ' en el tiempo'),
    E(vista, 'personas', 'Ranking por persona', 'Partes, guardias, inasistencias y última vez de cada una.', TG, [...PARTES, 'gt'], [cuantosOp('0'), ordenOp('partes', [['partes', 'Partes'], ['g', 'Guardias'], ['dias', 'Días desde la última asistencia'], ['n', 'Nombre']]), colsOp(COLS, 'n c partes pct g just falla ult')],
      (x, o) => siHay(x, 'partes', () => listado({ cols: COLS, filas: filasDe(COLS, b(x).de('Detalle por persona', 'tabla')[0].filas), o, orden: txt(o.orden), puesto: true, vacio: `No hay ${T.toLowerCase()} registrados.`, barra: (f) => ({ t: String(f.n), v: f.partes as number, txt: `${nf(f.partes as number)} · ${nf(f.pct as number)} %` }) })), () => `${T}: ranking por persona`),
    E(vista, 'evolucion', 'Evolución de las 5 principales', 'Las personas con más partes, cada una por separado.', GT, CON_GRAN, [], (x) => hay(x, () => {
      const t = 'Evolución por persona (top 5)'; return b(x).hay(t) ? enTiempo(cubetas(x.F, x.f.gran), b(x).de(t, 'columnas')[0].series, { multiples: true, sinTotal: true }) : { vacio: 'Hace falta que asistan al menos dos personas para comparar.' };
    }), () => `${T}: evolución de las 5 personas con más partes`),
    E(vista, 'actos', 'Actos a los que asisten', 'Los 8 más frecuentes del grupo.', GT, PARTES, [], (x) => hay(x, () => reparto('Acto', 'Asistencias', barras(x, 'Actos a los que asisten'), b(x).kpi('Asistencias (persona-parte)').num, { sinTotal: true })), () => `${T}: actos a los que asisten`),
    E(vista, 'dias', 'Día de la semana', 'Asistencias del grupo en cada día.', GT, PARTES, [], (x) => hay(x, () => enEje('Día', etiquetasFijas(DIAS), b(x).de('Día de la semana', 'columnas')[0].series, { pct: true })), () => `${T}: asistencias por día de la semana`),
    E(vista, 'maquinas', 'Máquinas en que participan', 'Asistencias en partes donde salió cada una.', GT, PARTES, [], (x) => hay(x, () => reparto('Máquina', 'Asistencias', barras(x, 'Máquinas en las que participan'), b(x).kpi('Asistencias (persona-parte)').num, { sinTotal: true, pct: '% de sus asistencias' })), () => `${T}: máquinas en las que participan`),
  ];
}

// ───────── Guardias ─────────
const guardias = (x: Entrada) => leer(x, 'guardias', () => sGuardias(x.F, x.ctx));
const bkG = (x: Entrada) => cubetas({ partes: [], guardias: x.F.guardias }, x.f.gran);
const FG: FiltroPropio[] = ['gt', 'rentado'];
const K_G = ['Guardias registradas', 'Presencias (de turno)', 'Cumplimiento', 'Inasistencias justificadas', 'Inasistencias injustificadas', 'Atrasos', 'Apoyos', 'Noches con guardia registrada', 'Personas distintas'];
const COL_G = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 1.9), col('gn', 'Nocturnas'), col('gd', 'Diurnas'), col('g', 'Total'), col('just', 'Inas. justif.'), col('falla', 'Inas. injustif.'), col('cumpl', 'Cumpl.', 'pct'), col('apoyo', 'Apoyo'), col('atr', 'Atrasos'), col('atrMin', 'Min. de atraso'), col('jefe', 'Jefe'), col('cond', 'Conductor')];
const METRICAS: Array<[string, string]> = [['g', 'Guardias cumplidas'], ['just', 'Inasistencias justificadas'], ['falla', 'Inasistencias injustificadas'], ['cumpl', 'Cumplimiento'], ['jefe', 'Turnos como jefe'], ['cond', 'Turnos como conductor'], ['atrMin', 'Minutos de atraso'], ['atr', 'Atrasos'], ['apoyo', 'Apoyos']];
const GUARDIAS: Estadistica[] = [
  E('guardias', 'cifras', 'Cifras de guardias', 'Guardias, presencias, cumplimiento, inasistencias, atrasos y apoyos.', CIFRAS, FG, [cuales(K_G)], (x, o) => siHay(x, 'guardias', () => elegidas(K_G.map((k) => cifraDe(guardias(x).kpi(k))), o))),
  E('guardias', 'tiempo', 'Guardias en el tiempo', 'Nocturnas y diurnas de cada período.', GT, ['gran', ...FG], [], (x) => siHay(x, 'guardias', () => enTiempo(bkG(x), guardias(x).de('Guardias en el tiempo', 'columnas')[0].series))),
  E('guardias', 'dotacion', 'Integrantes por guardia', 'Promedio de presentes en cada período.', GT, ['gran', ...FG], [], (x) => siHay(x, 'guardias', () => enTiempo(bkG(x), guardias(x).de('Integrantes presentes por guardia', 'lineas')[0].series, { lineas: true })), () => 'Promedio de integrantes por guardia'),
  E('guardias', 'dias', 'Guardias por día de la semana', 'Nocturnas y diurnas de lunes a domingo.', GT, FG, [], (x) => siHay(x, 'guardias', () => enEje('Día', etiquetasFijas(DIAS), guardias(x).de('Guardias por día de la semana', 'columnas')[0].series, { juntas: true }))),
  E('guardias', 'ranking', 'Ranking de guardias', 'Quiénes más cumplen, faltan, se atrasan, apoyan, conducen o son jefes.', TG, FG, [{ k: 'metrica', tipo: 'lista', t: 'Ranking de', ini: 'g', ops: METRICAS }, CATEGORIA, cuantosOp('10')], (x, o) => siHay(x, 'guardias', () => {
    const k = txt(o.metrica) || 'g', t = METRICAS.find((m) => m[0] === k)![1], cols = [col('n', 'Nombre', 'texto', 3), col('c', 'Clave', 'texto'), col('cat', 'Categoría', 'texto', 1.9), col(k, t, k === 'cumpl' ? 'pct' : 'num', 1.4), ...(k === 'atrMin' ? [col('atr', 'Atrasos')] : k === 'atr' ? [col('atrMin', 'Min. de atraso')] : k === 'cumpl' ? [col('g', 'Guardias cumplidas')] : [])];
    const filas = guardias(x).de('Detalle por persona', 'tabla')[0].filas.filter((f) => (f[k] as number) > 0 && (!cat(o) || f.cat === cat(o)));
    return listado({ cols, filas: filasDe(cols, filas), o: { cuantos: o.cuantos }, orden: k, puesto: true, vacio: 'Nadie con este registro en el período.', barra: (f) => ({ t: String(f.n), v: f[k] as number, txt: nf(f[k] as number) + (k === 'cumpl' ? ' %' : k === 'atrMin' ? ' min' : '') }) });
  }), (o) => 'Ranking de ' + (METRICAS.find((m) => m[0] === (txt(o.metrica) || 'g'))![1]).toLowerCase() + deCat(o)),
  E('guardias', 'personas', 'Detalle por persona', 'Todas las cuentas de guardia de cada persona.', ['tabla'], FG, [CATEGORIA, cuantosOp('0'), ordenOp('g', [['g', 'Total de guardias'], ['cumpl', 'Cumplimiento'], ['falla', 'Inasistencias injustificadas'], ['n', 'Nombre']]), colsOp(COL_G, 'n c gn gd g just falla cumpl')],
    (x, o) => siHay(x, 'guardias', () => listado({ cols: COL_G, filas: filasDe(COL_G, guardias(x).de('Detalle por persona', 'tabla')[0].filas.filter((f) => !cat(o) || f.cat === cat(o))), o, orden: txt(o.orden), puesto: true, vacio: 'Nadie con guardias en esta categoría.' })), (o) => 'Guardias por persona' + deCat(o)),
];

// ───────── Calendario ─────────
const COL_CAL = [col('f', 'Fecha', 'fecha', 1.2), col('dia', 'Día', 'texto', 0.7), col('t', 'Turno', 'texto', 1.1), col('jefe', 'Jefe', 'texto', 2), col('cond', 'Conductor', 'texto', 2), col('n', 'Presentes', 'num', 1.1), col('quienes', 'De turno', 'texto', 4), col('nov', 'Novedades', 'texto', 3)];
/** «Inasistencia injustificada: A, B. Apoyo: C. Atraso: D (15 min)». */
function novedades(i: Array<{ n: string; e: DetalleIntegrante }>): string {
  const de = (t: string, l: string[]) => (l.length ? [`${t}: ${l.join(', ')}`] : []), con = (k: DetalleIntegrante['estado']) => i.filter((r) => r.e.estado === k).map((r) => r.n);
  return [...de('Inasistencia justificada', con('justificada')), ...de('Inasistencia injustificada', con('injustificada')), ...de('Apoyo', con('apoyo')), ...de('Atraso', i.filter((r) => r.e.estado === 'presente' && r.e.atraso).map((r) => `${r.n} (${r.e.atraso} min)`))].join('. ') || '—';
}
function filaGuardia(x: Entrada, g: GuardiaStats): FilaInf {
  const i = g.i.map((r) => ({ n: nombre(x.datos, r[0]), jefe: r[3], cond: r[4], e: leerIntegrante(!!r[1], r[2]) })), pres = i.filter((r) => r.e.estado === 'presente'), y = (l: typeof i) => l.map((r) => r.n).join(', ') || '—';
  return { f: g.f, dia: DIAS[g.dow], t: g.t, jefe: y(pres.filter((r) => r.jefe)), cond: y(pres.filter((r) => r.cond)), n: pres.length, quienes: y(pres), nov: novedades(i) };
}
const CALENDARIO: Estadistica[] = [
  E('calendario', 'lista', 'Listado de guardias', 'Cada guardia con jefe, conductor, presentes y novedades.', ['tabla'], FG,
    [cuantosOp('0', 'Cuántas mostrar'), ordenOp('f+', [['f+', 'Fecha: más antiguas primero'], ['f', 'Fecha: más recientes primero']]), colsOp(COL_CAL, 'f dia t jefe cond n nov')],
    (x, o) => listado({ cols: COL_CAL, filas: x.F.guardias.map((g) => filaGuardia(x, g)), o, orden: txt(o.orden), luego: 't', que: ['guardia', 'guardias'], vacio: sinGuardias }), () => 'Guardias del período'),
  E('calendario', 'noches', 'Noches sin guardia', 'Noches del período que no tienen guardia registrada.', ['tabla', 'grafico', 'ambos'], ['rentado'],
    [{ k: 'formato', tipo: 'lista', t: 'Tabla', ini: 'mes', solo: 'tabla', ops: [['mes', 'Un renglón por mes, con los días'], ['noche', 'Un renglón por noche']] }],
    (x, o) => siHay(x, 'guardias', () => {
      const s = nochesSinGuardia(x.F.guardias, x.ctx.f), m = new Map<string, string[]>();
      s.faltan.forEach((f) => m.set(f.slice(0, 7), [...(m.get(f.slice(0, 7)) ?? []), f]));
      if (!s.faltan.length) return { vacio: 'Todas las noches del período tienen guardia registrada.' };
      const ms = Array.from(m), et = ms.map(([k], i) => etiquetaMes(k, i === 0));
      return {
        notas: [`${nf(s.faltan.length)} de ${nf(s.dias)} noches, del ${fFecha(s.ini)} al ${fFecha(s.fin)}.`],
        grafico: { tipo: 'columnas', etiquetas: et, series: [{ n: 'Noches sin guardia', v: ms.map(([, l]) => l.length) }] },
        tabla: o.formato === 'noche' ? { cols: [col('f', 'Fecha', 'fecha'), col('d', 'Día', 'texto')], filas: s.faltan.map((f) => ({ f, d: DIAS[(new Date(f + 'T00:00:00Z').getUTCDay() + 6) % 7] })) }
          : { cols: [col('m', 'Mes', 'texto', 1.4), col('n', 'Noches', 'num', 0.8), col('d', 'Días', 'texto', 5)], filas: ms.map(([, l], i) => ({ m: et[i].larga, n: l.length, d: l.map((f) => +f.slice(8)).join(', ') })), total: { m: 'Total', n: s.faltan.length } },
      };
    }), () => 'Noches sin guardia registrada'),
];
// Las noches sin guardia se buscan siempre entre las nocturnas, aunque el informe muestre solo diurnas.
CALENDARIO[1].fijos = { gt: '' };

export const CATALOGO: Estadistica[] = [...RESUMEN, ...HORAS, ...ACTOS, ...MAQUINAS, ...HORARIOS, ...LLAMADOS, ...PERSONA, ...TOP, ...ASISTENCIA, ...grupo('canjes'), ...grupo('aspirantes'), ...GUARDIAS, ...CALENDARIO];
const POR_ID = new Map(CATALOGO.map((e) => [e.id, e]));
export const estadistica = (id: string): Estadistica | undefined => POR_ID.get(id);
/** Valores con que se agrega una estadística: sirve sin configurar nada. */
export const valoresIniciales = (e: Estadistica): Valores => Object.fromEntries(e.opciones.map((o) => [o.k, 'ini' in o ? (Array.isArray(o.ini) ? [...o.ini] : o.ini) : []]));
