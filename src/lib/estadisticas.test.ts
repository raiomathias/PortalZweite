/**
 * Compara el port (`estadisticas.ts`, `pdf/informe.ts`) con la versión anterior (`legacy/admin-estadisticas.js`,
 * `legacy/informe-pdf.js`) usando los datos del mock. El script anterior es de navegador y vive en un IIFE:
 * se evalúa en memoria con un parche textual que (1) fija «hoy», (2) expone sus funciones puras y
 * (3) reemplaza sus funciones de dibujo (kpis, card, columnas…) por capturadores, para comparar los datos
 * que recibe cada gráfico y tabla en vez del HTML. El archivo en disco no se modifica.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { jsPDF } from 'jspdf';
import autoTable, { applyPlugin } from 'jspdf-autotable';
import type { StatsDatos } from '@/api/types';
import { fFecha } from '@/lib/fechas';
import * as E from './estadisticas';
import * as I from './pdf/informe';
import { INFORME_ASSETS } from './pdf/informe-assets';

const HOY = '2026-11-27';
const require = createRequire(import.meta.url);
const leer = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const datosMock = (): StatsDatos => require('../../docs/ui-mock/rpc.js').handle('pd_admin_stats_datos', {});

// ───────── Carga de la versión anterior ─────────
function cargarLegacy() {
  let src = leer('../../legacy/admin-estadisticas.js');
  const reHoy = /function hoyISO\(\) \{[^\n]*\}/;
  if (!reHoy.test(src)) throw new Error('No se encontró hoyISO() en legacy');
  src = src.replace(reHoy, 'function hoyISO() { return window.__HOY; }');
  const fin = src.lastIndexOf('})();');
  const parche = `
  var __CAP = [];
  function __tok(o) { __CAP.push(o); return '\\u0001' + (__CAP.length - 1) + '\\u0002'; }
  kpis = function (arr) { return __tok({ tipo: 'kpis', items: arr }); };
  card = function (t, body, o) { o = o || {}; return __tok({ tipo: 'tarjeta', titulo: t, sub: o.s, ancha: !!o.w, body: body }); };
  grid = function () { return __tok({ tipo: 'fila', body: Array.prototype.join.call(arguments, '') }); };
  columnas = function (labels, series, o) { o = o || {}; return __tok({ tipo: 'columnas', labels: labels, series: series, apilado: o.stacked !== false && series.length > 1, alto: o.h, aria: o.aria }); };
  lineas = function (labels, series, o) { o = o || {}; return __tok({ tipo: 'lineas', labels: labels, series: series, aria: o.aria }); };
  dona = function (items, o) { o = o || {}; return __tok({ tipo: 'dona', items: items, centro: o.centro }); };
  barrasH = function (items) { return __tok({ tipo: 'barras', items: items }); };
  heat = function (rows, cols, M) { return __tok({ tipo: 'calor', filas: rows, cols: cols, M: M }); };
  tabla = function (id, cols, rows, o) { o = o || {}; return __tok({ tipo: 'tabla', id: id, cols: cols, filas: rows, orden: o.sort, limite: o.lim || 15, csv: o.csv || id }); };
  window.__ES = { ES: ES, CAP: __CAP, prep: prep, filtrar: filtrar, cubetas: cubetas, vec: vec, personasPartes: personasPartes, personasGuardias: personasGuardias,
    personasTabla: personasTabla, escala: escala, normActo: normActo, famActo: famActo, durMin: durMin, fmtDur: fmtDur, topN: topN, totales: totales,
    SECCIONES: SECCIONES, llPartes: llPartes, llAsistentes: llAsistentes, nombre: nombre, nf: nf, granTxt: granTxt };
  `;
  src = src.slice(0, fin) + parche + src.slice(fin);
  const window: any = { __HOY: HOY, mostrarAdminTab() {} };
  // escapeHtml se deja como identidad (se comparan datos, no HTML) y las fechas usan el formato nuevo dd-mm-aaaa.
  new Function('window', 'document', 'escapeHtml', 'formatearFecha', 'console', src)(window, {}, (s: unknown) => String(s == null ? '' : s), (f: string) => fFecha(f), console);
  return window.__ES as any;
}

const L = cargarLegacy();
L.ES.datos = datosMock(); L.prep(L.ES.datos);
const datos = E.prep(datosMock());

// ───────── Normalización: captura de legacy → árbol comparable ─────────
type Nodo = Record<string, any>;
function htmlABloques(h: string): Nodo[] {
  const out: Array<[number, Nodo]> = [];
  let resto = h.replace(/<div class="es-ctl">.*?<\/label><\/div>/gs, '').replace(/<div class="es-seg"[^>]*>.*?<\/div>/gs, '');
  const toma = (re: RegExp, fn: (m: RegExpExecArray) => Nodo) => {
    resto = resto.replace(re, (...a) => { const m = a.slice(0, -2) as unknown as RegExpExecArray; out.push([a[a.length - 2] as number, fn(m)]); return ' '.repeat((a[0] as string).length); });
  };
  toma(/<ul class="es-cal">(.*?)<\/ul>/gs, (m) => ({
    tipo: 'calidad',
    filas: Array.from(m[1].matchAll(/<li><span>(.*?)<\/span><b class="[^"]*">(.*?)<\/b>(?:<details><summary>Ver códigos<\/summary><p class="nota">(.*?)<\/p><\/details>)?<\/li>/gs)).map((x) => ({ t: x[1], n: x[2], detalle: x[3] || '' })),
  }));
  toma(/<div class="es-mini">(.*)<\/div>/gs, (m) => ({
    tipo: 'mini', items: Array.from(m[1].matchAll(/<div><strong[^>]*>(.*?)<\/strong><span>(.*?)<\/span><span>(.*?)<\/span><\/div>/gs)).map((x) => ({ q: x[1], lineas: [x[2], x[3]] })),
  }));
  toma(/<details><summary>(.*?)<\/summary><p class="nota">(.*?)<\/p><\/details>/gs, (m) => ({ tipo: 'detalle', resumen: m[1], texto: m[2] }));
  toma(/<div class="admin-vacio"><strong>(.*?)<\/strong><p>(.*?)<\/p><\/div>/gs, (m) => ({ tipo: 'vacio', titulo: m[1], texto: m[2] }));
  toma(/<p class="nota">(.*?)<\/p>/gs, (m) => ({ tipo: 'nota', texto: m[1] }));
  toma(/<p>(.*?)<\/p>/gs, (m) => ({ tipo: 'texto', texto: m[1] }));
  toma(/<h4 class="es-h4">(.*?)<\/h4>/gs, (m) => ({ tipo: 'h4', texto: m[1] }));
  if (resto.trim()) throw new Error('HTML de legacy sin interpretar: ' + resto.trim().slice(0, 200));
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
function arbolLegacy(html: string): Nodo[] {
  const out: Nodo[] = [];
  html.split(/(\u0001\d+\u0002)/).forEach((trozo) => {
    const m = /^\u0001(\d+)\u0002$/.exec(trozo);
    if (!m) { if (trozo) out.push(...htmlABloques(trozo)); return; }
    const n = L.CAP[+m[1]];
    out.push(n.body != null ? { ...n, body: undefined, hijos: arbolLegacy(n.body) } : n);
  });
  return out;
}
/** Deja solo lo comparable: sin colores ni adornos de presentación. */
function norm(n: Nodo): Nodo {
  switch (n.tipo) {
    case 'kpis': return { tipo: n.tipo, items: n.items.map((k: any) => (Array.isArray(k) ? [k[0], k[1], k[2] || ''] : [k.etiqueta, k.texto, k.detalle || ''])) };
    case 'tarjeta': return { tipo: n.tipo, titulo: n.titulo, sub: n.sub || '', ancha: !!n.ancha, hijos: n.hijos.map(norm) };
    case 'fila': return { tipo: n.tipo, hijos: n.hijos.map(norm) };
    case 'columnas': return { tipo: n.tipo, labels: n.labels, series: n.series.map((s: any) => ({ n: s.n, v: s.v })), apilado: !!n.apilado, alto: n.alto || 0, aria: n.aria || '' };
    case 'lineas': return { tipo: n.tipo, labels: n.labels, series: n.series.map((s: any) => ({ n: s.n, v: s.v })), aria: n.aria || '' };
    case 'dona': return { tipo: n.tipo, items: n.items.map((i: any) => ({ label: i.label, v: i.v })), centro: n.centro || '' };
    case 'barras': return { tipo: n.tipo, items: n.items.map((i: any) => ({ label: i.label, v: i.v, txt: i.txt ?? null, tip: i.tip ?? null })) };
    case 'calor': return { tipo: n.tipo, filas: n.filas, cols: n.cols, M: n.M };
    case 'tabla': return { tipo: n.tipo, id: n.id, cols: n.cols.map((c: any) => ({ k: c.k, t: c.t, num: !!c.num, conFormato: !!(c.f || c.fmt) })), filas: n.filas, orden: n.orden || '', limite: n.limite, csv: n.csv };
    case 'calidad': return { tipo: n.tipo, filas: n.filas.map((f: any) => ({ t: f.t, n: typeof f.n === 'number' ? E.nf(f.n) : f.n, detalle: f.detalle })) };
    default: return { ...n };
  }
}
const cuenta = (ns: Nodo[], tipo: string): number => ns.reduce((s, n) => s + (n.tipo === tipo ? 1 : 0) + (n.hijos ? cuenta(n.hijos, tipo) : 0), 0);


// ───────── Cambios pedidos después de la migración ─────────
// Inasistencias (antes «justificados» y «fallas»), apoyos y atrasos (ver `guardiaEstado`). Para seguir comprobando que
// todo lo demás es idéntico a la versión anterior, se quitan de la salida nueva antes de comparar.
const RENOMBRES: Record<string, string> = {
  'Inas. justif.': 'Justif.', 'Inas. injustif.': 'Fallas', 'Inasistencias justificadas': 'Justificados', 'Inasistencias injustificadas': 'Fallas',
  'Inasistencias justif. / injustif.': 'Justificadas / fallas', 'Más inasistencias justificadas (top 10)': 'Más justificaciones (top 10)',
  'Más inasistencias injustificadas (top 10)': 'Más fallas', 'presentes ÷ (presentes + inasistencias)': 'presentes ÷ (presentes + justificados + fallas)',
};
// Asistencia «cubrió cuartel»: KPIs y columnas de desglose (llamado / cuartel).
const KPIS_NUEVOS = new Set(['Apoyos', 'Atrasos', 'Al llamado', 'Cubriendo cuartel']);
const TARJETAS_NUEVAS = new Set(['Más minutos de atraso (top 10)', 'Más atrasos (top 10)', 'Más apoyos (top 10)', 'Salidas por conductor']);
const CAMPOS_NUEVOS = ['atr', 'atrMin', 'll', 'cu'];
const ESTADO_ANTES: Record<string, string> = { 'Inasistencia justificada': 'Justificado', 'Inasistencia injustificada': 'Falla', Apoyo: 'No de turno' };
const ren = (x: string) => RENOMBRES[x] ?? x.replace(/^Inasistencias: (.*) justificadas · (.*) injustificadas$/, '$1 justificadas · $2 fallas');
const sinCampos = (o: any) => { if (!o || typeof o !== 'object') return o; const r = { ...o }; CAMPOS_NUEVOS.forEach((k) => delete r[k]); return r; };
const esNuevo = (n: Nodo) => n.tipo === 'tarjeta' && TARJETAS_NUEVAS.has(n.titulo) || (n.tipo === 'fila' && n.hijos.every(esNuevo));
function comoAntes(n: Nodo): Nodo {
  switch (n.tipo) {
    case 'kpis': return { ...n, items: n.items.filter((k: any) => !KPIS_NUEVOS.has(k[0])).map((k: any) => [ren(k[0]), k[1], ren(k[2])]) };
    case 'tarjeta': return { ...n, titulo: ren(n.titulo), hijos: n.hijos.filter((h: Nodo) => !esNuevo(h)).map(comoAntes) };
    case 'fila': return { ...n, hijos: n.hijos.filter((h: Nodo) => !esNuevo(h)).map(comoAntes) };
    case 'tabla': return { ...n, cols: n.cols.filter((c: any) => !CAMPOS_NUEVOS.includes(c.k)).map((c: any) => ({ ...c, t: ren(c.t) })),
      filas: n.filas.map((f: any) => { const r = sinCampos(f); if (typeof r.est === 'string') r.est = ESTADO_ANTES[r.est] ?? r.est.replace(/^Presente · atraso \d+ min$/, 'Presente'); return r; }) };
    default: return n;
  }
}
const nuevo = (bs: E.Bloque[]) => bs.map(norm).filter((n) => !esNuevo(n)).map(comoAntes);
const sinCamposMapa = (m: Map<string, any>) => new Map(Array.from(m.entries()).map(([k, v]) => [k, sinCampos(v)]));

// ───────── Juegos de filtros ─────────
const base = E.FILTROS_INICIALES;
const rap = (k: string) => E.aplicarRapido(base, k, HOY);
const actoTop = datos.actos[0][0];
const FILTROS: Record<string, E.Filtros> = {
  'todo': base,
  'año 2026': rap('y2026'),
  'año 2025': rap('y2025'),
  'mes actual': rap('mes'),
  'últimos 30 días': rap('30'),
  'últimos 90 días': rap('90'),
  'rango a mano': { ...base, rapido: '', desde: '2026-03-10', hasta: '2026-07-04' },
  'acto más frecuente': { ...base, acto: actoTop },
  'acto Citación': { ...base, acto: 'Citación' },
  'máquina B-2': { ...base, maq: 'B-2' },
  'máquina HX-2': { ...base, maq: 'HX-2' },
  'máquina H-2': { ...base, maq: 'H-2' },
  'guardia diurna': { ...base, gt: 'Diurna' },
  'guardia nocturna': { ...base, gt: 'Nocturna' },
  'todas (reales y de prueba)': { ...base, pruebas: 'todas' },
  'solo de prueba': { ...base, pruebas: 'pruebas' },
  'origen Excel': { ...base, origen: 'excel' },
  'origen app': { ...base, origen: 'app' },
  'agrupar por día (90 días)': { ...rap('90'), gran: 'dia' },
  'agrupar por semana': { ...base, gran: 'semana' },
  'agrupar por mes (30 días)': { ...rap('30'), gran: 'mes' },
  'combinado': { ...rap('y2026'), maq: 'B-2', origen: 'app', gt: 'Nocturna', gran: 'semana' },
  'sin datos': { ...base, rapido: '', desde: '2031-01-01', hasta: '2031-12-31' },
};

function seccionLegacy(id: string, f: E.Filtros, est: Record<string, unknown> = {}): Nodo[] {
  Object.assign(L.ES, { actoNivel: 'detalle', topMetrica: 'partes', topCat: 'todas', genCat: 'todas', persona: '' }, est);
  L.ES.f = { ...f };
  return arbolLegacy(L.SECCIONES[id][1](L.filtrar())).map(norm);
}
const ctxDe = (f: E.Filtros): E.Ctx => ({ datos, f, hoy: HOY });
const ids = (xs: Array<{ id: number }>) => xs.map((x) => x.id);

describe('utilidades', () => {
  it('normaliza actos, familias, duración y escalas igual que antes', () => {
    const actos = ['10-0-2', '10-2-1 Pastizal', ' citación ', 'CITACIÓN', 'ejercicio general', '6-11', '10–4—1', '', 'Asamblea', '10-12 apoyo'];
    actos.forEach((a) => { expect(E.normActo(a)).toBe(L.normActo(a)); expect(E.famActo(E.normActo(a))).toBe(L.famActo(L.normActo(a))); });
    const horas: Array<[string | null, string | null]> = [['13:09', '14:45'], ['23:50', '00:20'], ['10:00', '10:00'], ['08:00', '21:00'], [null, '10:00'], ['', ''], ['09:00', '21:00']];
    horas.forEach(([a, b]) => expect(E.durMin(a, b)).toBe(L.durMin(a, b)));
    [0, null, 1, 45.4, 59.6, 60, 109.3, 119.7, 600].forEach((m) => expect(E.fmtDur(m)).toBe(L.fmtDur(m)));
    [0, 0.4, 1, 3, 7, 12, 37, 99, 100, 252, 1000, 2143].forEach((m) => expect(E.escala(m)).toEqual(L.escala(m)));
  });
});

describe('prep()', () => {
  it('deriva los mismos campos por parte y guardia', () => {
    const campos = (p: any) => ({ id: p.id, acto: p.acto, fam: p.fam, dow: p.dow, h: p.h, dur: p.dur, mq: p.mq, nm: p.nm, as: p.as, na: p.na });
    expect(datos.partes.map(campos)).toEqual(L.ES.datos.partes.map(campos));
    expect(datos.guardias.map((g) => [g.id, g.dow])).toEqual(L.ES.datos.guardias.map((g: any) => [g.id, g.dow]));
    expect(datos.P).toEqual(L.ES.datos.P);
    expect(datos.actos).toEqual(L.ES.datos.actos);
    expect(datos.anios).toEqual(L.ES.datos.anios);
  });
  it('trae los datos de ejemplo esperados', () => {
    const F = E.filtrar(datos, base);
    expect(F.partes.length).toBe(252);
    expect(F.guardias.length).toBe(239);
  });
});

describe.each(Object.entries(FILTROS))('filtros: %s', (_nombre, f) => {
  const F = E.filtrar(datos, f);
  const ctx = ctxDe(f);

  it('filtrar() y cubetas()', () => {
    L.ES.f = { ...f };
    const FL = L.filtrar();
    expect(ids(F.partes)).toEqual(ids(FL.partes));
    expect(ids(F.guardias)).toEqual(ids(FL.guardias));
    const a = E.cubetas(F, f.gran), b = L.cubetas(FL);
    expect({ keys: a.keys, labels: a.labels, idx: a.idx, gran: a.gran }).toEqual({ keys: b.keys, labels: b.labels, idx: b.idx, gran: b.gran });
    expect(E.granTxt(a)).toBe(L.granTxt(b));
    expect(E.vec(a, F.partes)).toEqual(L.vec(b, FL.partes));
    expect(E.vec(a, F.guardias)).toEqual(L.vec(b, FL.guardias));
  });
  it('agregados por persona', () => {
    L.ES.f = { ...f };
    const FL = L.filtrar();
    for (const cat of [null, 'activos', 'honorarios', 'confederados', 'aspirantes']) {
      expect(E.personasPartes(F, cat)).toEqual(L.personasPartes(FL, cat));
      expect(E.personasTabla(F, datos, cat).map(sinCampos)).toEqual(L.personasTabla(FL, cat));
    }
    expect(sinCamposMapa(E.personasGuardias(F))).toEqual(L.personasGuardias(FL));
  });
  it('totales del período', () => {
    L.ES.f = { ...f };
    const t = arbolLegacy(L.totales(L.filtrar()).replace('<div class="es-totales">', '').replace(/<\/div>$/, '')).map(norm);
    expect([norm({ tipo: 'kpis', items: E.totales(F, f) })]).toEqual(t);
  });
  it('Resumen', () => { expect(E.sResumen(F, ctx).map(norm)).toEqual(seccionLegacy('resumen', f)); });
  it('Movimientos de máquinas', () => { expect(nuevo(E.sMaquinas(F, ctx))).toEqual(seccionLegacy('maquinas', f)); });
  it('Actos de servicio (código y familia)', () => {
    expect(E.sActos(F, ctx, 'detalle').map(norm)).toEqual(seccionLegacy('actos', f, { actoNivel: 'detalle' }));
    expect(E.sActos(F, ctx, 'familia').map(norm)).toEqual(seccionLegacy('actos', f, { actoNivel: 'familia' }));
  });
  it('Mejores asistencias (métricas y categorías)', () => {
    for (const met of ['partes', 'guardias', 'combinado'] as const) {
      for (const cat of ['todas', 'activos', 'honorarios', 'confederados', 'aspirantes']) {
        expect(nuevo(E.sTop(F, ctx, met, cat))).toEqual(seccionLegacy('top', f, { topMetrica: met, topCat: cat }));
      }
    }
  });
  it('Asistencia general', () => {
    for (const cat of ['todas', 'activos', 'honorarios', 'confederados', 'aspirantes']) {
      expect(nuevo(E.sAsistencia(F, ctx, cat))).toEqual(seccionLegacy('asistencia', f, { genCat: cat }));
    }
  });
  it('Canjes y participantes', () => { expect(nuevo(E.sCanjes(F, ctx))).toEqual(seccionLegacy('canjes', f)); });
  it('Aspirantes', () => { expect(nuevo(E.sAspirantes(F, ctx))).toEqual(seccionLegacy('aspirantes', f)); });
  it('Guardias', () => { expect(nuevo(E.sGuardias(F, ctx))).toEqual(seccionLegacy('guardias', f)); });
  it('Ficha por persona', () => {
    for (const c of ['', '225', '226', '215', 'Asp-3', datos.personas[5][0], 'no-existe']) {
      expect(nuevo(E.sPersona(F, ctx, c))).toEqual(seccionLegacy('persona', f, { persona: c }));
    }
  });
});

describe('claves radiales de cargos', () => {
  const crudo = datosMock();
  it('el mock usa la clave del cargo como conductor', () => {
    expect(crudo.partes.some((p) => (p.u || []).some((u) => u[1] === '42'))).toBe(true);
  });
  it('la clave del cargo se suma a quien lo tenía en la fecha (salidas por conductor y guardias)', () => {
    expect(datos.partes.some((p) => p.u.some((u) => u[1] === '42' || u[1] === '204'))).toBe(false);
    const F = E.filtrar(datos, base);
    const filas = E.salidasPorConductor(F.partes, datos, true).filas;
    expect(filas.some((r) => r.c === '42' || r.c === '204')).toBe(false);
    // Sin cargos, las mismas salidas quedarían repartidas entre la clave del cargo y la de voluntario.
    const sin = E.prep({ ...crudo, cargos: [] });
    const filasSin = E.salidasPorConductor(E.filtrar(sin, base).partes, sin, true).filas;
    const total = (l: E.Fila[], c: string) => Number(l.find((r) => r.c === c)?.total ?? 0);
    expect(total(filas, '225')).toBe(total(filasSin, '225') + total(filasSin, '42') - (total(filas, '211') - total(filasSin, '211')));
  });
});

describe('conductor rentado', () => {
  const R = '262';
  const salidas = (F: E.Filtrado) => F.partes.reduce((s, p) => s + p.u.length, 0);
  it('el mock tiene un rentado con salidas', () => {
    expect(datos.rentados.has(R)).toBe(true);
    expect(datos.partes.some((p) => p.u.some((u) => u[1] === R))).toBe(true);
  });
  it('oculto por defecto en «Salidas por conductor»; sus salidas se informan aparte', () => {
    const F = E.filtrar(datos, base);
    const sin = E.salidasPorConductor(F.partes, datos, false), con = E.salidasPorConductor(F.partes, datos, true);
    expect(sin.filas.some((r) => r.c === R)).toBe(false);
    const fr = con.filas.find((r) => r.c === R)!;
    expect(fr.n).toMatch(/\(rentado\)$/);
    expect(fr.total).toBe(sin.ocultas);
    expect(con.ocultas).toBe(0);
    const tot = (l: E.Fila[]) => l.reduce((s, r) => s + Number(r.total), 0);
    expect(tot(con.filas)).toBe(salidas(F));
    expect(tot(sin.filas) + sin.ocultas).toBe(salidas(F));
  });
  it('la tabla aparece en Movimientos de máquinas con la nota de las ocultas', () => {
    const tarjeta = (f: E.Filtros) => E.sMaquinas(E.filtrar(datos, f), ctxDe(f)).map(norm).find((n) => n.tipo === 'tarjeta' && n.titulo === 'Salidas por conductor')!;
    expect(tarjeta(base).hijos.some((h: Nodo) => h.tipo === 'nota')).toBe(true);
    expect(tarjeta({ ...base, rentado: true }).hijos.some((h: Nodo) => h.tipo === 'nota')).toBe(false);
  });
  it('en guardias no cuenta mientras está oculto', () => {
    const d = E.prep({ partes: [], personas: [['1', 'Uno', 'activos', true, 'Voluntario', false], [R, 'Rentado', 'activos', false, 'Voluntario', true]],
      guardias: [{ id: 1, f: '2026-05-04', t: 'Diurna', x: false, i: [['1', true, null, true, false], [R, true, null, false, true]] }] });
    const oculto = E.filtrar(d, { ...base, rapido: '' }), visible = E.filtrar(d, { ...base, rapido: '', rentado: true });
    expect(oculto.guardias[0].i.map((r) => r[0])).toEqual(['1']);
    expect(visible.guardias[0].i.map((r) => r[0])).toEqual(['1', R]);
    expect(E.filtrosActivos({ ...base, rentado: true })).toBe(1);
  });
});

describe('asistencia: llamado y cuartel', () => {
  const todas = E.filtrar(datos, base);
  const ll = E.filtrar(datos, { ...base, asis: 'llamado' });
  const cu = E.filtrar(datos, { ...base, asis: 'cuartel' });
  const n = (F: E.Filtrado) => F.partes.reduce((s, p) => s + p.na, 0);
  it('separa sin perder partes ni asistencias', () => {
    expect(ids(ll.partes)).toEqual(ids(todas.partes));
    expect(ids(cu.partes)).toEqual(ids(todas.partes));
    expect(n(cu)).toBeGreaterThan(0);
    expect(n(ll) + n(cu)).toBe(n(todas));
    expect(E.filtrosActivos({ ...base, asis: 'cuartel' })).toBe(1);
  });
  it('desglosa por persona (llamado + cuartel = partes)', () => {
    const filas = E.personasTabla(todas, datos, null);
    expect(filas.some((r) => r.cu > 0)).toBe(true);
    filas.forEach((r) => expect(r.ll + r.cu).toBe(r.partes));
    const soloCu = new Map(E.personasTabla(cu, datos, null).map((r) => [r.c, r.partes]));
    filas.forEach((r) => expect(soloCu.get(r.c) ?? 0).toBe(r.cu));
  });
  it('una persona con una fila de llamado y otra de cuartel en el mismo parte cuenta como llamado', () => {
    const d = E.prep({ partes: [{ id: 1, c: '2026-001', f: '2026-05-01', hi: '10:00', ht: '11:00', t: '10-0', d: 'X', m: [], p: false, x: false, a: [['1', 'activos', true], ['1', 'activos', false], ['2', 'activos', true], ['3', 'activos']] }], guardias: [], personas: [] });
    expect(d.partes[0].na).toBe(3);
    expect(d.partes[0].cu).toEqual(['2']);
  });
});

describe('las secciones traen contenido real (no comparan vacío con vacío)', () => {
  it('Resumen con todos los datos', () => {
    const bloques = E.sResumen(E.filtrar(datos, base), ctxDe(base));
    const k = (bloques[0] as Extract<E.Bloque, { tipo: 'kpis' }>).items;
    expect(k.map((x) => x.texto).slice(0, 6)).toEqual(['252', '2.143', '417', k[3].texto, '239', '1 h 49 min']);
    expect(cuenta(bloques, 'columnas')).toBe(2);
    expect(cuenta(bloques, 'calor')).toBe(1);
    expect(cuenta(bloques, 'calidad')).toBe(1);
    const leg = seccionLegacy('guardias', base);
    expect(cuenta(leg, 'tabla')).toBe(1);
    expect(cuenta(leg, 'barras')).toBe(5);
    expect(cuenta(leg, 'detalle') + cuenta(leg, 'texto')).toBeGreaterThan(0);
  });
});

describe('asistencia por llamado', () => {
  const casos: Array<[E.BusquedaLlamado, E.Filtros['pruebas']]> = [
    [{ fecha: '', q: '' }, 'reales'], [{ fecha: '', q: '' }, 'todas'], [{ fecha: '', q: '' }, 'pruebas'],
    [{ fecha: '2026-11-27', q: '' }, 'reales'], [{ fecha: '2026-11-26', q: '' }, 'todas'], [{ fecha: '', q: '10-2-1' }, 'reales'],
    [{ fecha: '', q: 'schwerter' }, 'reales'], [{ fecha: '', q: '225' }, 'todas'], [{ fecha: '', q: 'b-2' }, 'reales'], [{ fecha: '', q: ' Benavente ' }, 'reales'],
    [{ fecha: '2026-06-15', q: 'zzz' }, 'reales'],
  ];
  it.each(casos)('búsqueda %j · partes %s', (b, pr) => {
    L.ES.ll = { ...b, abierto: null }; L.ES.f = { ...base, pruebas: pr };
    const esperado = L.llPartes();
    const res = E.llPartes(datos, b, pr);
    expect(ids(res)).toEqual(ids(esperado));
    res.slice(0, 8).forEach((p, i) => expect(E.llAsistentes(datos, p).map(({ cu: _cu, ...a }) => a)).toEqual(L.llAsistentes(esperado[i])));
  });
  it('arma el texto para copiar y el CSV', () => {
    const p = E.llPartes(datos, { fecha: '', q: '' }, 'reales')[0];
    const txt = E.llTextoLista(datos, p).split('\n');
    expect(txt[0]).toBe('Parte ' + p.c + ' · ' + fFecha(p.f) + ' ' + p.hi + ' · ' + p.t);
    expect(txt.length).toBe(p.na + 1);
    const csv = E.llCsv(datos, p);
    expect(csv.nombre).toBe('asistencia_' + p.c + '.csv');
    expect(csv.filas[0]).toEqual(['Parte', 'Fecha', 'Hora', 'Acto', 'Clave', 'Nombre', 'Categoría', 'Asistencia']);
    const conCu = E.llPartes(datos, { fecha: '', q: '' }, 'reales').find((x) => x.cu.length)!;
    expect(E.llCsv(datos, conCu).filas.filter((f) => f[7] === 'Cubrió cuartel').length).toBe(conCu.cu.length);
    expect(csv.filas.length).toBe(p.na + 1);
  });
});

describe('informe PDF de ayudantía', () => {
  const win: any = { PZ_INFORME_ASSETS: INFORME_ASSETS };
  new Function('window', 'module', leer('../../legacy/informe-pdf.js'))(win, undefined);
  const PZ = win.PZInforme;
  const nombre = (c: string) => E.nombre(datos, c);
  const rangos: Array<[string, string]> = [['2026-01-01', '2026-06-30'], ['2025-12-01', '2026-11-27'], ['2026-11-01', '2026-11-27'], ['2026-03-10', '2026-03-20'], ['2026-07-01', '2026-07-31']];

  it('textos auxiliares', () => {
    [0, 7, 21, 30, 45, 100, 101, 417, 999, 1000, 2143, 21001].forEach((n) => expect(I.palabras(n)).toBe(PZ.palabras(n)));
    rangos.concat([['2025-12-01', '2026-02-28'], ['2026-02-01', '2026-02-28']]).forEach(([d, h]) => expect(I.periodoTexto(d, h)).toBe(PZ.periodoTexto(d, h)));
    expect(I.fechaHoyTexto(new Date('2026-11-27T15:42:00-03:00'))).toBe('Puerto Montt, 27 de Noviembre 2026');
  });
  it.each(rangos)('calcular() %s → %s', (desde, hasta) => {
    const legacy = L.ES.datos.partes.filter((p: any) => !p.p && p.f && p.f >= desde && p.f <= hasta);
    const mios = I.partesInforme(datos.partes, desde, hasta);
    expect(ids(mios)).toEqual(ids(legacy));
    expect(mios.length).toBeGreaterThan(0);
    expect(I.calcular(mios, nombre)).toEqual(PZ.calcular(legacy, L.nombre));
  });
  it('fechas propuestas y validación', () => {
    expect(I.fechasInforme(datos.partes, { desde: '', hasta: '' }, HOY)).toEqual({ desde: '2025-12-01', hasta: HOY });
    expect(I.fechasInforme(datos.partes, { desde: '2026-01-01', hasta: '2026-12-31' }, HOY)).toEqual({ desde: '2026-01-01', hasta: '2026-12-31' });
    expect(I.validarInforme(datos.partes, '', HOY)).toMatch(/dos fechas/);
    expect(I.validarInforme(datos.partes, '2026-05-02', '2026-05-01')).toMatch(/posterior/);
    expect(I.validarInforme(datos.partes, '2031-01-01', '2031-01-02')).toMatch(/No hay partes/);
    expect(I.validarInforme(datos.partes, '2026-01-01', '2026-06-30')).toBeNull();
    expect(I.nombreArchivoInforme('2026-01-01', '2026-06-30')).toBe('Informe_Ayudantia_2026-01-01_a_2026-06-30.pdf');
  });
  it.each(rangos.slice(0, 3))('el PDF sale idéntico al de la versión anterior (%s → %s)', (desde, hasta) => {
    const o = { desde, hasta, titulo: '', fechaTexto: 'Puerto Montt, 27 de Noviembre 2026' };
    const R = I.calcular(I.partesInforme(datos.partes, desde, hasta), nombre);
    const fijar = (doc: any) => { doc.setCreationDate(new Date('2026-11-27T12:00:00Z')); doc.setFileId('0123456789ABCDEF0123456789ABCDEF'); return doc.output() as string; };
    applyPlugin(jsPDF as any);
    const viejo = fijar(PZ.crearDocumento(jsPDF, R, o));
    const nuevo = fijar(I.crearDocumento(jsPDF, autoTable as any, R, o));
    expect(nuevo.length).toBeGreaterThan(40000);
    expect(nuevo === viejo).toBe(true);
  });
});

describe('sHorarios()', () => {
  const buscar = (bs: E.Bloque[], tipo: string): any[] => bs.flatMap((b: any) => [b.tipo === tipo ? b : null, ...(b.hijos ? buscar(b.hijos, tipo) : [])]).filter(Boolean);
  it('cuenta cada parte con hora una sola vez y ordena el ranking de mayor a menor', () => {
    const F = E.filtrar(datos, base);
    const conHora = F.partes.filter((p) => p.h != null);
    const bs = E.sHorarios(F);
    const col = buscar(bs, 'columnas')[0];
    expect(col.labels).toHaveLength(24);
    expect(col.series[0].v.reduce((a: number, b: number) => a + b, 0)).toBe(conHora.length);
    const ranking = buscar(bs, 'barras')[0].items as E.ItemBarra[];
    expect(ranking.length).toBeLessThanOrEqual(10);
    ranking.slice(1).forEach((it, i) => expect(it.v).toBeLessThanOrEqual(ranking[i].v));
    const kpis = buscar(bs, 'kpis')[0].items as E.Kpi[];
    expect(kpis[0].texto).toBe(ranking[0].label);
    const calor = buscar(bs, 'calor')[0];
    expect(calor.M.flat().reduce((a: number, b: number) => a + b, 0)).toBe(conHora.length);
  });
  it('sin partes muestra el aviso de datos vacíos', () => {
    expect(E.sHorarios(E.filtrar(datos, { ...base, rapido: '', desde: '2031-01-01', hasta: '2031-12-31' }))[0].tipo).toBe('vacio');
  });
  it('etiqueta las horas como rango', () => { expect(E.horaTxt(7)).toBe('07:00–07:59'); expect(E.horaTxt(19)).toBe('19:00–19:59'); });
});
