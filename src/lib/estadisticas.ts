/**
 * Cálculos de Estadísticas (partes y guardias).
 * Port fiel de `legacy/admin-estadisticas.js`: mismas reglas, redondeos y textos. Todo son funciones puras:
 * «hoy» y los filtros llegan como parámetros. Cada sección devuelve una lista de bloques (KPIs, gráficos, tablas)
 * que la interfaz dibuja; `estadisticas.test.ts` compara esos bloques con los que produce la versión anterior.
 */
import { claveDePersona, tramosDe, type TramoCargo } from './cargos';
import { leerIntegrante, textoIntegrante } from './guardiaEstado';
import type { StatsDatos } from '@/api/types';
import { fFecha } from '@/lib/fechas';

// ───────── Constantes ─────────
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const FRANJAS: Array<[string, number, number]> = [['00–06', 0, 6], ['06–12', 6, 12], ['12–18', 12, 18], ['18–24', 18, 24]];
export const CATS: Record<string, string> = { activos: 'Activos', honorarios: 'Honorarios', confederados: 'Confederados (canje)', aspirantes: 'Aspirantes' };
export const CAT_ORD = ['activos', 'honorarios', 'confederados', 'aspirantes'];
export const MAQS = ['B-2', 'HX-2', 'H-2'];
/** Descripción opcional de cada código de acto (se muestra junto al código). */
const ACTOS_DESC: Record<string, string> = {};

// ───────── Tipos ─────────
export type ParteCrudo = StatsDatos['partes'][number];
export type GuardiaCruda = StatsDatos['guardias'][number];
export interface ParteStats extends ParteCrudo {
  acto: string; fam: string; dow: number | null; h: number | null; dur: number | null;
  mq: string[]; nm: number; as: Array<[string, string]>; na: number;
  /** Claves de `as` que solo cubrieron cuartel (no fueron al lugar). */
  cu: string[];
  /** Máquinas que salieron y su conductor: [unidad, clave o null]. */
  u: Array<[string, string | null]>;
}
export interface GuardiaStats extends GuardiaCruda { dow: number }
export interface PersonaInfo { n: string; cat: string; lista: boolean; perm: string }
export interface DatosStats {
  partes: ParteStats[]; guardias: GuardiaStats[]; personas: StatsDatos['personas'];
  P: Record<string, PersonaInfo>; actos: Array<[string, number]>; anios: string[];
  /** Claves de conductores rentados (no voluntarios). */
  rentados: Set<string>;
  /** Personas en cargos con clave radial (para unir la clave del cargo con la de voluntario). */
  cargos: TramoCargo[];
}
export type Granularidad = 'auto' | 'dia' | 'semana' | 'mes';
/** Qué asistencia a partes se cuenta: todas, solo quienes fueron al llamado o solo quienes cubrieron cuartel. */
export type ModoAsistencia = 'todas' | 'llamado' | 'cuartel';
export interface Filtros {
  rapido: string; desde: string; hasta: string; pruebas: 'reales' | 'pruebas' | 'todas'; origen: 'todos' | 'excel' | 'app';
  acto: string; maq: string; gt: string; gran: Granularidad; asis: ModoAsistencia;
  /** Mostrar al conductor rentado en las estadísticas de conductores y guardias (por defecto, oculto). */
  rentado?: boolean;
}
export const FILTROS_INICIALES: Filtros = { rapido: 'todo', desde: '', hasta: '', pruebas: 'reales', origen: 'todos', acto: '', maq: '', gt: '', gran: 'auto', asis: 'todas', rentado: false };
export interface Filtrado { partes: ParteStats[]; guardias: GuardiaStats[] }
/** Contexto de cálculo: datos preparados, filtros activos y «hoy» (aaaa-mm-dd). */
export interface Ctx { datos: DatosStats; f: Filtros; hoy: string }

/** Color lógico de una serie; la interfaz lo traduce a tokens del tema. `c1` serie única · `cat:` categoría · `maq:` máquina · `gt:` tipo de guardia · `p:n` paleta · `otros`. */
export type ColorSerie = string;
export interface Kpi { etiqueta: string; texto: string; detalle?: string; /** Valor entero para el contador animado (si aplica). */ num?: number }
export interface Serie { n: string; c: ColorSerie; v: Array<number | null> }
export interface ItemBarra { label: string; v: number; c?: ColorSerie; txt?: string; tip?: string; /** Puesto en el ranking (0 = primero). */ puesto?: number }
export interface ColTabla { k: string; t: string; num?: boolean; fmt?: 'fecha' | 'cat' | 'pct' }
export type Fila = Record<string, unknown>;
export type Bloque =
  | { tipo: 'kpis'; items: Kpi[] }
  | { tipo: 'tarjeta'; titulo: string; sub?: string; ancha?: boolean; hijos: Bloque[]; /** Identificador para insertar controles propios de la sección. */ id?: string }
  | { tipo: 'fila'; hijos: Bloque[] }
  | { tipo: 'columnas'; labels: string[]; series: Serie[]; apilado?: boolean; alto?: number; aria?: string }
  | { tipo: 'lineas'; labels: string[]; series: Serie[]; aria?: string }
  | { tipo: 'dona'; items: Array<{ label: string; v: number; c: ColorSerie }>; centro?: string }
  | { tipo: 'barras'; items: ItemBarra[] }
  | { tipo: 'calor'; filas: string[]; cols: string[]; M: number[][] }
  | { tipo: 'tabla'; id: string; cols: ColTabla[]; filas: Fila[]; orden?: string; limite: number; csv: string }
  | { tipo: 'calidad'; filas: Array<{ t: string; n: number; detalle: string }> }
  | { tipo: 'mini'; items: Array<{ q: string; lineas: string[] }> }
  | { tipo: 'nota'; texto: string }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'h4'; texto: string }
  | { tipo: 'detalle'; resumen: string; texto: string }
  | { tipo: 'vacio'; titulo: string; texto: string };

// ───────── Utilidades ─────────
export function nf(n: number | null | undefined, d?: number): string { return Number(n || 0).toLocaleString('es-CL', { maximumFractionDigits: d == null ? 1 : d }); }
export function pct(a: number, b: number): number { return b ? (a / b * 100) : 0; }
function sum<T>(arr: T[], fn: (x: T) => number): number { let s = 0; for (let i = 0; i < arr.length; i++) s += fn(arr[i]); return s; }
function avg(arr: number[]): number { return arr.length ? sum(arr, (x) => x) / arr.length : 0; }
const fecha = (f?: string | null) => (f ? fFecha(f) : '—');
export function sumDias(iso: string, n: number): string { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const ms = (iso: string) => new Date(iso).getTime();
export function normActo(t: string | null | undefined): string {
  const s = String(t || '').trim().replace(/[–—]/g, '-');
  if (!s) return 'Sin especificar';
  if (/^citaci[oó]n$/i.test(s)) return 'Citación';
  const m = s.match(/^(\d+(?:-\d+)*)/);
  if (m) return m[1];
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
export function famActo(a: string): string { const m = a.match(/^(\d+-\d+)/); return m ? m[1] : a; }
export function lblActo(a: string): string { return ACTOS_DESC[a] ? a + ' · ' + ACTOS_DESC[a] : a; }
function esCodigo(a: string): boolean { return /^\d/.test(a); }
export function durMin(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  const x = +a.slice(0, 2) * 60 + +a.slice(3, 5), y = +b.slice(0, 2) * 60 + +b.slice(3, 5);
  let d = y - x;
  if (d < 0) d += 1440;
  return d > 0 && d <= 720 ? d : null;
}
export function fmtDur(m: number | null | undefined): string { return m ? (m >= 60 ? Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min' : Math.round(m) + ' min') : '—'; }
export function dowDe(f: string): number { return (new Date(f + 'T00:00:00Z').getUTCDay() + 6) % 7; }
export function topN<K>(map: Map<K, number>, n: number): Array<[K, number]> {
  return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'es')).slice(0, n);
}
export function inc<K>(map: Map<K, number>, k: K, v?: number) { map.set(k, (map.get(k) || 0) + (v == null ? 1 : v)); }

// ───────── Preparación de datos ─────────
/** Normaliza los datos compactos de `pd_admin_stats_datos` (no modifica el original). */
export function prep(d: StatsDatos): DatosStats {
  const P: Record<string, PersonaInfo> = {};
  d.personas.forEach((r) => { P[r[0]] = { n: r[1], cat: r[2], lista: r[3], perm: r[4] }; });
  // La clave radial de un cargo (ej. Capitán 42) se suma a quien lo tenía en la fecha.
  const cargos = tramosDe(d.cargos), unir = (c: string, f: string) => (cargos.length ? claveDePersona(cargos, c, f) : c);
  const partes: ParteStats[] = d.partes.map((p) => {
    const acto = normActo(p.t);
    const mq = Array.from(new Set(p.m || []));
    const seen: Record<string, number> = {}; const as: Array<[string, string]> = [];
    const filas = (p.a || []).map((r) => [unir(r[0], p.f), r[1], r[2]] as const);
    filas.forEach((r) => { if (!seen[r[0]]) { seen[r[0]] = 1; as.push([r[0], r[1] || (P[r[0]] && P[r[0]].cat) || 'activos']); } });
    // Cuartel solo si todas sus filas en el parte dicen cuartel (si alguna dice llamado, fue al llamado).
    const llamado = new Set(filas.filter((r) => !r[2]).map((r) => r[0]));
    const cu = as.filter((a) => !llamado.has(a[0])).map((a) => a[0]);
    return {
      ...p, acto, fam: famActo(acto), dow: p.f ? dowDe(p.f) : null, h: p.hi ? parseInt(p.hi.slice(0, 2), 10) : null,
      dur: durMin(p.hi, p.ht), mq, nm: mq.length, as, na: as.length, cu, u: (p.u || []).map((x): [string, string | null] => [x[0], x[1] ? unir(x[1], p.f) : null]),
    };
  });
  const guardias: GuardiaStats[] = d.guardias.map((g) => ({ ...g, i: cargos.length ? g.i.map((r) => [unir(r[0], g.f), ...r.slice(1)] as typeof r) : g.i, dow: dowDe(g.f) }));
  const cuenta: Record<string, number> = {};
  partes.forEach((p) => { cuenta[p.acto] = (cuenta[p.acto] || 0) + 1; });
  const actos = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]).map((a): [string, number] => [a, cuenta[a]]);
  const anios = Array.from(new Set([...partes, ...guardias].map((x) => (x.f ? x.f.slice(0, 4) : null)).filter(Boolean) as string[])).sort();
  const rentados = new Set(d.personas.filter((r) => r[5] === true).map((r) => r[0]));
  return { partes, guardias, personas: d.personas, P, actos, anios, rentados, cargos };
}

// ───────── Filtros ─────────
export function filtrar(d: DatosStats, f: Filtros): Filtrado {
  const ok = (x: string | null | undefined) => !!x && (!f.desde || x >= f.desde) && (!f.hasta || x <= f.hasta);
  const partes = d.partes.filter((p) =>
    ok(p.f) && (f.pruebas === 'todas' || (f.pruebas === 'pruebas') === !!p.p) &&
    (f.origen === 'todos' || (f.origen === 'excel') === !!p.x) &&
    (!f.acto || p.acto === f.acto) && (!f.maq || p.mq.indexOf(f.maq) >= 0))
    .map((p) => soloAsistencia(p, f.asis));
  const sinRentado = !f.rentado && d.rentados && d.rentados.size > 0;
  const guardias = d.guardias.filter((g) => ok(g.f) && (!f.gt || g.t === f.gt) && (f.origen === 'todos' || (f.origen === 'excel') === !!g.x))
    // El conductor rentado no es voluntario: oculto (por defecto) no suma guardias ni turnos de conductor.
    .map((g) => (sinRentado && g.i.some((r) => d.rentados.has(r[0])) ? { ...g, i: g.i.filter((r) => !d.rentados.has(r[0])) } : g));
  return { partes, guardias };
}
/** Deja en `as` solo la asistencia del modo pedido (el parte se mantiene aunque quede sin asistentes). */
export function soloAsistencia(p: ParteStats, modo: ModoAsistencia | undefined): ParteStats {
  if (!modo || modo === 'todas') return p;
  const cu = new Set(p.cu);
  const as = p.as.filter((a) => cu.has(a[0]) === (modo === 'cuartel'));
  return { ...p, as, na: as.length, cu: modo === 'cuartel' ? p.cu : [] };
}
/** Atajos de período: `todo`, `y<año>`, `mes`, `30`, `90`. */
export function aplicarRapido(f: Filtros, k: string, hoy: string): Filtros {
  const r: Filtros = { ...f, rapido: k, hasta: '' };
  if (k === 'todo') r.desde = '';
  else if (k[0] === 'y') { r.desde = k.slice(1) + '-01-01'; r.hasta = k.slice(1) + '-12-31'; }
  else if (k === 'mes') r.desde = hoy.slice(0, 8) + '01';
  else r.desde = sumDias(hoy, -(+k - 1));
  return r;
}
export function opcionesRapido(d: DatosStats): Array<[string, string]> {
  return ([['todo', 'Todo']] as Array<[string, string]>).concat(d.anios.map((a): [string, string] => ['y' + a, 'Año ' + a])).concat([['mes', 'Mes actual'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']]);
}
export function resumenFiltro(F: Filtrado): string {
  return nf(F.partes.length) + ' parte(s) y ' + nf(F.guardias.length) + ' guardia(s) con los filtros actuales. Acto y máquina filtran solo partes; el tipo de guardia filtra solo guardias.';
}
/** Cuántos filtros se apartan del valor inicial (para el botón «Filtros (n)»). */
export function filtrosActivos(f: Filtros): number {
  let n = 0;
  if (f.desde || f.hasta) n++;
  (['pruebas', 'origen', 'acto', 'maq', 'gt', 'gran', 'asis', 'rentado'] as const).forEach((k) => { if ((f[k] ?? FILTROS_INICIALES[k]) !== FILTROS_INICIALES[k]) n++; });
  return n;
}

// ───────── Cubetas de tiempo (día / semana / mes) ─────────
export interface Cubetas { keys: string[]; labels: string[]; idx: Record<string, number>; keyOf: (s: string) => string | null; gran: 'dia' | 'semana' | 'mes' }
export function cubetas(F: Filtrado, granF: Granularidad): Cubetas {
  const fechas = F.partes.map((p) => p.f).concat(F.guardias.map((g) => g.f)).sort();
  if (!fechas.length) return { keys: [], labels: [], idx: {}, keyOf: () => null, gran: 'mes' };
  const ini = fechas[0], fin = fechas[fechas.length - 1];
  const span = (ms(fin) - ms(ini)) / 864e5 + 1;
  const gran: 'dia' | 'semana' | 'mes' = granF === 'auto' ? (span <= 45 ? 'dia' : span <= 180 ? 'semana' : 'mes') : granF;
  function keyOf(s: string): string {
    if (gran === 'mes') return s.slice(0, 7);
    if (gran === 'dia') return s;
    return sumDias(s, -dowDe(s));
  }
  const keys: string[] = [], idx: Record<string, number> = {};
  let cur = ini, guard = 0;
  while (cur <= fin && guard++ < 4000) { const k = keyOf(cur); if (!(k in idx)) { idx[k] = keys.length; keys.push(k); } cur = sumDias(cur, 1); }
  const labels = keys.map((k) => {
    if (gran === 'mes') return MESES[+k.slice(5, 7) - 1] + ' ' + k.slice(2, 4);
    return k.slice(8, 10) + '/' + k.slice(5, 7);
  });
  return { keys, labels, idx, keyOf, gran };
}
export function vec<T extends { f: string }>(bk: Cubetas, items: T[], fn?: (it: T) => number): number[] {
  const v = bk.keys.map(() => 0);
  items.forEach((it) => { const k = bk.keyOf(it.f); const i = k == null ? null : bk.idx[k]; if (i != null) v[i] += fn ? fn(it) : 1; });
  return v;
}
export function granTxt(bk: Cubetas): string { return bk.gran === 'mes' ? 'por mes' : bk.gran === 'semana' ? 'por semana (inicio lunes)' : 'por día'; }
const indice = (bk: Cubetas, f: string): number | null => { const k = bk.keyOf(f); if (k == null) return null; const i = bk.idx[k]; return i == null ? null : i; };

// ───────── Agregados por persona ─────────
export interface PersonaPartes { c: string; partes: number; pri: string | null; ult: string | null; actos: Map<string, number>; maq: Map<string, number>; dow: number[] }
/** `just` y `falla`: inasistencias justificadas e injustificadas. `atr` y `atrMin`: atrasos y sus minutos (ver `guardiaEstado`). */
export interface PersonaGuardias { c: string; gd: number; gn: number; just: number; falla: number; apoyo: number; jefe: number; cond: number; atr: number; atrMin: number }
export function personasPartes(F: { partes: ParteStats[] }, cat?: string | null): Map<string, PersonaPartes> {
  const m = new Map<string, PersonaPartes>();
  F.partes.forEach((p) => {
    p.as.forEach((a) => {
      if (cat && a[1] !== cat) return;
      let o = m.get(a[0]);
      if (!o) { o = { c: a[0], partes: 0, pri: null, ult: null, actos: new Map(), maq: new Map(), dow: [0, 0, 0, 0, 0, 0, 0] }; m.set(a[0], o); }
      o.partes++; if (!o.pri || p.f < o.pri) o.pri = p.f; if (!o.ult || p.f > o.ult) o.ult = p.f;
      inc(o.actos, p.acto); p.mq.forEach((q) => { inc(o!.maq, q); }); if (p.dow != null) o.dow[p.dow]++;
    });
  });
  return m;
}
export function personasGuardias(F: { guardias: GuardiaStats[] }): Map<string, PersonaGuardias> {
  const m = new Map<string, PersonaGuardias>();
  F.guardias.forEach((g) => {
    g.i.forEach((r) => {
      let o = m.get(r[0]);
      if (!o) { o = { c: r[0], gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 }; m.set(r[0], o); }
      const e = leerIntegrante(!!r[1], r[2]);
      if (e.estado === 'presente') { if (g.t === 'Diurna') o.gd++; else o.gn++; if (r[3]) o.jefe++; if (r[4]) o.cond++; if (e.atraso) { o.atr++; o.atrMin += e.atraso; } }
      else if (e.estado === 'justificada') o.just++;
      else if (e.estado === 'injustificada') o.falla++;
      else o.apoyo++;
    });
  });
  return m;
}
export function nombre(d: DatosStats, c: string | null | undefined): string { const p = c == null ? undefined : d.P[c]; return String((p && p.n) || (c != null ? c : '(sin nombre)')); }
function catDe(d: DatosStats, c: string, fb?: string): string { const p = d.P[c]; return (p && p.cat) || fb || ''; }
const sinPartes = (): Omit<PersonaPartes, 'c'> => ({ partes: 0, pri: null, ult: null, actos: new Map(), maq: new Map(), dow: [0, 0, 0, 0, 0, 0, 0] });

export interface FilaPersona extends Fila {
  /** `ll` partes en que fue al llamado · `cu` partes en que cubrió cuartel (ll + cu = partes). */
  ll: number; cu: number;
  c: string; n: string; cat: string; partes: number; pct: number; gd: number; gn: number; g: number; just: number; falla: number; apoyo: number;
  jefe: number; cond: number; atr: number; atrMin: number; cumpl: number | null; comb: number; pri: string | null; ult: string | null; topActo: string; a: Omit<PersonaPartes, 'c'> | PersonaPartes;
}
export function personasTabla(F: Filtrado, d: DatosStats, cat: string | null): FilaPersona[] {
  const pp = personasPartes(F, cat), pg = personasGuardias(F), claves = new Set(pp.keys());
  const cuP = new Map<string, number>(); F.partes.forEach((p) => p.cu.forEach((c) => inc(cuP, c)));
  pg.forEach((_, c) => { if (!cat || catDe(d, c) === cat) claves.add(c); });
  return Array.from(claves).map((c) => {
    const a = pp.get(c) || sinPartes(), g = pg.get(c) || { gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 };
    const asig = g.gd + g.gn + g.just + g.falla;
    return {
      c, n: nombre(d, c), cat: catDe(d, c), partes: a.partes, ll: a.partes - (cuP.get(c) || 0), cu: cuP.get(c) || 0, pct: Math.round(pct(a.partes, F.partes.length) * 10) / 10, gd: g.gd, gn: g.gn, g: g.gd + g.gn,
      just: g.just, falla: g.falla, apoyo: g.apoyo, jefe: g.jefe, cond: g.cond, atr: g.atr, atrMin: g.atrMin, cumpl: asig ? Math.round(pct(g.gd + g.gn, asig) * 10) / 10 : null,
      comb: a.partes + g.gd + g.gn, pri: a.pri, ult: a.ult, topActo: (topN(a.actos, 1)[0] || [''])[0], a,
    };
  });
}

// ───────── Escala de ejes ─────────
export function escala(max: number): { mx: number; n: number; step: number } {
  if (!(max > 0)) max = 1;
  const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / p;
  const s = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p, n = Math.max(1, Math.ceil(max / s - 1e-9));
  return { mx: n * s, n, step: s };
}

// ───────── Bloques ─────────
export function kp(etiqueta: string, texto: string, detalle?: string, num?: number): Kpi { return { etiqueta, texto, detalle, num: num != null && Number.isInteger(num) ? num : undefined }; }
/** KPI cuyo valor es un número: se muestra con `nf` y se anima si es entero. */
export function kn(etiqueta: string, n: number, detalle?: string): Kpi { return kp(etiqueta, nf(n), detalle, n); }
export function card(titulo: string, hijos: Bloque | Bloque[], o: { s?: string; w?: boolean; id?: string } = {}): Bloque {
  return { tipo: 'tarjeta', titulo, sub: o.s, ancha: !!o.w, hijos: Array.isArray(hijos) ? hijos : [hijos], id: o.id };
}
export function grid(...hijos: Bloque[]): Bloque { return { tipo: 'fila', hijos }; }
function vacio(t?: string): Bloque { return { tipo: 'vacio', titulo: t || 'No hay datos con estos filtros', texto: 'Prueba otro período o limpia los filtros.' }; }
export function columnas(labels: string[], series: Serie[], o: { aria?: string; h?: number; stacked?: boolean } = {}): Bloque {
  return { tipo: 'columnas', labels, series, apilado: o.stacked !== false && series.length > 1, alto: o.h, aria: o.aria };
}
function lineas(labels: string[], series: Serie[], o: { aria?: string } = {}): Bloque { return { tipo: 'lineas', labels, series, aria: o.aria }; }
export function dona(items: Array<{ label: string; v: number; c: ColorSerie }>, o: { centro?: string } = {}): Bloque { return { tipo: 'dona', items, centro: o.centro }; }
export function barrasH(items: ItemBarra[]): Bloque { return { tipo: 'barras', items }; }
function heat(filas: string[], cols: string[], M: number[][]): Bloque { return { tipo: 'calor', filas, cols, M }; }
function tabla(id: string, cols: ColTabla[], filas: Fila[], o: { sort?: string; lim?: number; csv?: string } = {}): Bloque {
  return { tipo: 'tabla', id, cols, filas, orden: o.sort, limite: o.lim || 15, csv: o.csv || id };
}
const FRANJAS_H = FRANJAS.map((f) => f[0] + ' h');
const SEMANA = [0, 1, 2, 3, 4, 5, 6];
const catColor = (c: string): ColorSerie => 'cat:' + c;
export const maqColor = (q: string): ColorSerie => 'maq:' + q;

// ───────── Secciones ─────────
export function sResumen(F: Filtrado, ctx: Ctx): Bloque[] {
  const P = F.partes, G = F.guardias;
  if (!P.length && !G.length) return [vacio()];
  const bk = cubetas(F, ctx.f.gran), asis = sum(P, (p) => p.na), sal = sum(P, (p) => p.nm);
  const pers = new Set<string>(); P.forEach((p) => { p.as.forEach((a) => { pers.add(a[0]); }); });
  const durs = P.map((p) => p.dur).filter((x): x is number => x != null);
  const porDia = new Map<string, number>(); P.forEach((p) => { inc(porDia, p.f); });
  const dm = topN(porDia, 1)[0];
  const fs = P.map((p) => p.f).sort(), spanSem = fs.length ? ((ms(fs[fs.length - 1]) - ms(fs[0])) / 864e5 + 1) / 7 : 0;
  const M = SEMANA.map(() => [0, 0, 0, 0]); let sinHora = 0;
  P.forEach((p) => { if (p.h == null) { sinHora++; return; } const h = p.h; FRANJAS.forEach((fr, j) => { if (h >= fr[1] && h < fr[2]) M[p.dow as number][j]++; }); });
  const horas: number[] = []; for (let h = 0; h < 24; h++) horas.push(0); P.forEach((p) => { if (p.h != null) horas[p.h]++; });
  const tmp = bk.keys.map(() => [0, 0]);
  P.forEach((p) => { const i = indice(bk, p.f); if (i != null) { tmp[i][0] += p.na; tmp[i][1]++; } });
  const promAs = tmp.map((t) => (t[1] ? Math.round(t[0] / t[1] * 10) / 10 : null));
  const catAs: Record<string, number> = {}; P.forEach((p) => { p.as.forEach((a) => { catAs[a[1]] = (catAs[a[1]] || 0) + 1; }); });
  const actos = new Map<string, number>(); P.forEach((p) => { inc(actos, p.acto); });
  const maq: Record<string, number> = {}; MAQS.forEach((q) => { maq[q] = 0; }); P.forEach((p) => { p.mq.forEach((q) => { maq[q] = (maq[q] || 0) + 1; }); });
  const a1 = topN(actos, 1)[0];
  return [
    { tipo: 'kpis', items: [
      kn('Partes de emergencia', P.length, nf(P.length / (spanSem || 1)) + ' por semana'),
      kn('Asistencias (persona-parte)', asis, nf(P.length ? asis / P.length : 0) + ' por parte'),
      kn('Salidas de máquinas', sal, nf(P.length ? sal / P.length : 0) + ' de promedio por parte'),
      kn('Personas distintas', pers.size, 'asistieron al menos 1 vez'),
      kn('Guardias registradas', G.length, nf(G.filter((g) => g.t === 'Nocturna').length) + ' noct. · ' + nf(G.filter((g) => g.t === 'Diurna').length) + ' diurnas'),
      kp('Duración promedio', fmtDur(avg(durs)), nf(durs.length) + ' partes con horas válidas'),
      kp('Día más activo', dm ? fecha(dm[0]) : '—', dm ? nf(dm[1]) + ' partes' : ''),
      kp('Tipo de acto más frecuente', a1 ? a1[0] : '—', a1 ? nf(pct(a1[1], P.length)) + '% de los partes' : ''),
    ] },
    card('Partes de emergencia en el tiempo', columnas(bk.labels, [{ n: 'Partes', c: 'c1', v: vec(bk, P) }], { aria: 'Partes por período' }), { s: 'Cantidad de partes ' + granTxt(bk) + '.', w: true }),
    grid(
      card('Promedio de asistentes por parte', lineas(bk.labels, [{ n: 'Asistentes por parte', c: 'c1', v: promAs }], { aria: 'Promedio de asistentes por parte' }), { s: 'Qué tan concurrida fue cada emergencia, ' + granTxt(bk) + '.' }),
      card('Asistencias por categoría', dona(CAT_ORD.map((k) => ({ label: CATS[k], v: catAs[k] || 0, c: catColor(k) })), { centro: 'asistencias' })),
    ),
    grid(
      card('¿Cuándo ocurren? Día de semana × franja horaria', heat(DIAS, FRANJAS_H, M), { s: 'Cantidad de partes' + (sinHora ? ' (' + sinHora + ' sin hora registrada no se cuentan).' : '.') }),
      card('Distribución por hora de inicio', columnas(horas.map((_, i) => String(i).padStart(2, '0')), [{ n: 'Partes', c: 'c1', v: horas }], { aria: 'Partes por hora', h: 200 })),
    ),
    grid(
      card('Actos más frecuentes', barrasH(topN(actos, 6).map((a) => ({ label: lblActo(a[0]), v: a[1], txt: nf(a[1]) + ' · ' + nf(pct(a[1], P.length)) + '%' }))), { s: 'Detalle completo en la pestaña «Actos de servicio».' }),
      card('Salidas por máquina', barrasH(MAQS.map((q) => ({ label: q, v: maq[q] || 0, c: maqColor(q), txt: nf(maq[q] || 0) + ' · ' + nf(pct(maq[q] || 0, P.length)) + '% de partes' })))),
    ),
    sCalidad(P),
  ];
}
export function sCalidad(P: ParteStats[]): Bloque {
  const sinHi = P.filter((p) => !p.hi), sinHt = P.filter((p) => !p.ht), sinDir = P.filter((p) => !String(p.d || '').trim());
  const sinAs = P.filter((p) => !p.na), sinMq = P.filter((p) => !p.nm);
  const xs = P.filter((p) => p.x).map((p) => ({ p, n: parseInt((p.c || '').replace(/\D+/g, '').slice(4) || '0', 10) })).sort((a, b) => a.n - b.n);
  const raros: ParteStats[] = [];
  for (let i = 1; i < xs.length - 1; i++) {
    const a = xs[i - 1].p.f, b = xs[i].p.f, c = xs[i + 1].p.f;
    if (a <= c && (b < sumDias(a, -3) || b > sumDias(c, 3))) raros.push(xs[i].p);
  }
  const fila = (t: string, arr: ParteStats[]) => ({ t, n: arr.length, detalle: arr.length ? arr.slice(0, 80).map((p) => p.c).join(', ') + (arr.length > 80 ? '…' : '') : '' });
  return card('Calidad de los datos', { tipo: 'calidad', filas: [
    fila('Partes sin hora de inicio', sinHi), fila('Partes sin hora de término', sinHt), fila('Partes sin dirección', sinDir),
    fila('Partes sin asistentes', sinAs), fila('Partes sin máquinas', sinMq), fila('Fechas sospechosas fuera de secuencia (serie Excel)', raros),
  ] }, { s: 'Ayuda a detectar qué información falta o conviene corregir en el panel de Emergencias. Se calcula sobre los partes del filtro actual.', w: true });
}

export function sMaquinas(F: Filtrado, ctx: Ctx): Bloque[] {
  const P = F.partes; if (!P.length) return [vacio()];
  const bk = cubetas(F, ctx.f.gran), tot = sum(P, (p) => p.nm);
  const info = MAQS.map((q) => {
    const ps = P.filter((p) => p.mq.indexOf(q) >= 0);
    return { q, n: ps.length, as: avg(ps.map((p) => p.na)), dur: avg(ps.map((p) => p.dur).filter((x): x is number => x != null)) };
  });
  const comb = new Map<string, number>(); P.forEach((p) => { inc(comb, p.nm ? p.mq.slice().sort().join(' + ') : 'Sin máquinas'); });
  const cuentaActos = new Map<string, number>(); P.forEach((p) => { inc(cuentaActos, p.acto); });
  const actosTop = topN(cuentaActos, 12).map((a) => a[0]);
  const MA = actosTop.map((a) => MAQS.map((q) => P.filter((p) => p.acto === a && p.mq.indexOf(q) >= 0).length));
  const MD = MAQS.map((q) => SEMANA.map((d) => P.filter((p) => p.dow === d && p.mq.indexOf(q) >= 0).length));
  const MH = MAQS.map((q) => FRANJAS.map((fr) => P.filter((p) => p.h != null && p.h >= fr[1] && p.h < fr[2] && p.mq.indexOf(q) >= 0).length));
  const porMaq: Record<string, number[]> = {}; MAQS.forEach((q) => { porMaq[q] = vec(bk, P.filter((p) => p.mq.indexOf(q) >= 0)); });
  const cond = salidasPorConductor(P, ctx.datos, !!ctx.f.rentado);
  const filas = bk.keys.map((_, i) => { const o: Record<string, string | number> = { periodo: bk.labels[i] }; MAQS.forEach((q) => { o[q] = porMaq[q][i]; }); o.total = MAQS.reduce((s, q) => s + (o[q] as number), 0); return o; });
  return [
    { tipo: 'kpis', items: info.map((i) => kn(i.q + ' · salidas', i.n, nf(pct(i.n, P.length)) + '% de los partes')).concat([kn('Total de salidas', tot, nf(P.length ? tot / P.length : 0) + ' de promedio por parte')]) },
    card('Movimientos de máquinas en el tiempo', columnas(bk.labels, MAQS.map((q) => ({ n: q, c: maqColor(q), v: porMaq[q] })), { aria: 'Salidas por máquina' }), { s: 'Salidas de cada máquina ' + granTxt(bk) + ' (apiladas).', w: true }),
    grid(
      card('Participación de cada máquina', dona(info.map((i) => ({ label: i.q, v: i.n, c: maqColor(i.q) })), { centro: 'salidas' })),
      card('Combinaciones de máquinas', barrasH(topN(comb, 8).map((a) => ({ label: a[0], v: a[1], txt: nf(a[1]) + ' · ' + nf(pct(a[1], P.length)) + '%' }))), { s: 'Qué máquinas salen juntas en un mismo parte.' }),
    ),
    grid(
      card('Asistentes y duración por máquina', { tipo: 'mini', items: info.map((i) => ({ q: i.q, lineas: [nf(i.as) + ' asistentes por parte', fmtDur(i.dur) + ' de duración media'] })) }),
      card('Máquina × día de la semana', heat(MAQS, DIAS, MD)),
    ),
    grid(
      card('Máquina × franja horaria', heat(MAQS, FRANJAS_H, MH)),
      card('Máquina × tipo de acto (12 más frecuentes)', heat(actosTop.map(lblActo), MAQS, MA)),
    ),
    card('Salidas por conductor', ([tabla('cond', [{ k: 'n', t: 'Conductor' }, { k: 'c', t: 'Clave' }, { k: 'B-2', t: 'B-2', num: true }, { k: 'HX-2', t: 'HX-2', num: true }, { k: 'H-2', t: 'H-2', num: true }, { k: 'total', t: 'Total', num: true }, { k: 'pct', t: '% salidas', num: true }], cond.filas, { sort: 'total', lim: 15, csv: 'salidas_conductor' })] as Bloque[])
      .concat(cond.ocultas ? [{ tipo: 'nota', texto: nf(cond.ocultas) + ' salida(s) del conductor rentado no se muestran. Para verlas, en Filtros elige «Conductor rentado: mostrar».' }] : []),
      { s: 'Cuántas veces condujo cada persona cada máquina (según los partes registrados en la app).', w: true }),
    card('Detalle de salidas por período', tabla('maq', [{ k: 'periodo', t: 'Período' }, { k: 'B-2', t: 'B-2', num: true }, { k: 'HX-2', t: 'HX-2', num: true }, { k: 'H-2', t: 'H-2', num: true }, { k: 'total', t: 'Total', num: true }], filas, { lim: 24, csv: 'maquinas' }), { w: true }),
  ];
}

export type NivelActo = 'detalle' | 'familia';
export function sActos(F: Filtrado, ctx: Ctx, nivel: NivelActo): Bloque[] {
  const P = F.partes; if (!P.length) return [vacio()];
  const bk = cubetas(F, ctx.f.gran), fam = nivel === 'familia', kf = (p: ParteStats) => (fam ? p.fam : p.acto);
  const cnt = new Map<string, number>(); P.forEach((p) => { inc(cnt, kf(p)); });
  const orden = topN(cnt, 9999), top = orden.slice(0, 6).map((a) => a[0]);
  const conCod = P.filter((p) => esCodigo(p.acto)).length, top3 = sum(orden.slice(0, 3), (a) => a[1]);
  const serie: Serie[] = top.map((a, i) => ({ n: lblActo(a), c: 'p:' + i, v: vec(bk, P.filter((p) => kf(p) === a)) }));
  const otros = vec(bk, P.filter((p) => top.indexOf(kf(p)) < 0)); if (otros.some(Boolean)) serie.push({ n: 'Otros', c: 'otros', v: otros });
  const t10 = orden.slice(0, 10).map((a) => a[0]);
  const MD = t10.map((a) => SEMANA.map((d) => P.filter((p) => kf(p) === a && p.dow === d).length));
  const MH = t10.map((a) => FRANJAS.map((fr) => P.filter((p) => kf(p) === a && p.h != null && p.h >= fr[1] && p.h < fr[2]).length));
  const filas = orden.map((a) => {
    const ps = P.filter((p) => kf(p) === a[0]), fs = ps.map((p) => p.f).sort();
    return {
      acto: a[0], desc: ACTOS_DESC[a[0]] || '', n: a[1], pct: Math.round(pct(a[1], P.length) * 10) / 10, as: Math.round(avg(ps.map((p) => p.na)) * 10) / 10,
      mq: Math.round(avg(ps.map((p) => p.nm)) * 10) / 10, dur: Math.round(avg(ps.map((p) => p.dur).filter((x): x is number => x != null))), pri: fs[0], ult: fs[fs.length - 1],
    };
  });
  let colsT: ColTabla[] = [{ k: 'acto', t: fam ? 'Familia' : 'Acto' }];
  if (Object.keys(ACTOS_DESC).length) colsT.push({ k: 'desc', t: 'Descripción' });
  colsT = colsT.concat([{ k: 'n', t: 'Cantidad', num: true }, { k: 'pct', t: '% del total', num: true }, { k: 'as', t: 'Asist. prom.', num: true }, { k: 'mq', t: 'Máq. prom.', num: true }, { k: 'dur', t: 'Duración prom. (min)', num: true }, { k: 'pri', t: 'Primero', fmt: 'fecha' }, { k: 'ult', t: 'Último', fmt: 'fecha' }]);
  return [
    { tipo: 'kpis', items: [
      kn(fam ? 'Familias distintas' : 'Tipos de acto distintos', orden.length),
      kp('Más frecuente', orden[0][0], nf(orden[0][1]) + ' partes · ' + nf(pct(orden[0][1], P.length)) + '%'),
      kp('Concentración top 3', nf(pct(top3, P.length)) + '%', 'de todos los partes'),
      kn('Con código radial', conCod, nf(pct(conCod, P.length)) + '% (el resto: citaciones, ejercicios, asambleas…)'),
    ] },
    grid(
      card('Ranking de actos', barrasH(orden.slice(0, 15).map((a) => ({ label: lblActo(a[0]), v: a[1], txt: nf(a[1]) + ' · ' + nf(pct(a[1], P.length)) + '%' }))), { s: 'Los 15 más frecuentes.' }),
      card('Composición', dona(orden.slice(0, 8).map((a, i) => ({ label: lblActo(a[0]), v: a[1], c: 'p:' + (i % 7) })).concat(orden.length > 8 ? [{ label: 'Otros', v: sum(orden.slice(8), (a) => a[1]), c: 'otros' }] : []), { centro: 'partes' })),
    ),
    card('Evolución de los actos principales', columnas(bk.labels, serie, { aria: 'Actos en el tiempo' }), { s: 'Los 6 actos más frecuentes ' + granTxt(bk) + '; el resto se agrupa en «Otros».', w: true }),
    grid(
      card('Acto × día de la semana (top 10)', heat(t10.map(lblActo), DIAS, MD)),
      card('Acto × franja horaria (top 10)', heat(t10.map(lblActo), FRANJAS_H, MH)),
    ),
    card('Detalle por tipo de acto', tabla('actos' + (fam ? 'f' : 'd'), colsT, filas, { sort: 'n', lim: 20, csv: 'actos' }), { w: true }),
  ];
}

/** Etiqueta de una hora del día: 19 → «19:00–19:59». */
export function horaTxt(h: number): string { const x = String(h).padStart(2, '0'); return x + ':00–' + x + ':59'; }
/** Hora más común de un grupo de partes (la más temprana si hay empate) y cuántos partes la tienen. */
function horaTop(ps: ParteStats[]): { h: number; n: number } | null {
  const c: number[] = new Array(24).fill(0); ps.forEach((p) => { if (p.h != null) c[p.h]++; });
  let h = -1, n = 0; c.forEach((v, i) => { if (v > n) { n = v; h = i; } });
  return h < 0 ? null : { h, n };
}
function franjaDe(h: number): string { const fr = FRANJAS.find((x) => h >= x[1] && h < x[2]); return fr ? fr[0] + ' h' : '—'; }
/** Horarios de salida: a qué hora del día empiezan las emergencias (hora de inicio del parte), agrupado por hora. */
export function sHorarios(F: Filtrado): Bloque[] {
  const T = F.partes; if (!T.length) return [vacio()];
  const P = T.filter((p) => p.h != null); const sinHora = T.length - P.length;
  if (!P.length) return [vacio('Los partes de este período no tienen hora de inicio registrada')];
  const H = Array.from({ length: 24 }, (_, h) => P.filter((p) => p.h === h));
  const cuenta = H.map((ps) => ps.length);
  const orden = cuenta.map((n, h) => ({ h, n })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.h - b.h);
  const fr = FRANJAS.map((x) => ({ t: x[0] + ' h', n: P.filter((p) => (p.h as number) >= x[1] && (p.h as number) < x[2]).length })).sort((a, b) => b.n - a.n);
  const diurnas = P.filter((p) => (p.h as number) >= 8 && (p.h as number) < 20).length;
  const M = H.map((ps) => SEMANA.map((d) => ps.filter((p) => p.dow === d).length));
  const top = orden[0];
  const cntActos = new Map<string, number>(); P.forEach((p) => { inc(cntActos, p.acto); });
  const filasActo = topN(cntActos, 15).map(([a, n]) => {
    const t = horaTop(P.filter((p) => p.acto === a)) as { h: number; n: number };
    return { acto: lblActo(a), n, hora: horaTxt(t.h), nh: t.n, pct: Math.round(pct(t.n, n) * 10) / 10 };
  });
  const maqs = MAQS.map((q) => { const ps = P.filter((p) => p.mq.indexOf(q) >= 0), t = horaTop(ps); return { q, n: ps.length, t }; }).filter((m) => m.n > 0);
  const filasHora = H.map((ps, h) => ({
    hora: horaTxt(h), n: ps.length, pct: Math.round(pct(ps.length, P.length) * 10) / 10,
    as: ps.length ? Math.round(avg(ps.map((p) => p.na)) * 10) / 10 : 0,
    dur: Math.round(avg(ps.map((p) => p.dur).filter((x): x is number => x != null))),
  }));
  const nota = sinHora ? ' ' + nf(sinHora) + (sinHora === 1 ? ' parte sin hora de inicio no se cuenta.' : ' partes sin hora de inicio no se cuentan.') : '';
  return [
    { tipo: 'kpis', items: [
      kp('Hora más común', horaTxt(top.h), nf(top.n) + ' partes · ' + nf(pct(top.n, P.length)) + '%'),
      kp('Franja más activa', fr[0].t, nf(fr[0].n) + ' partes · ' + nf(pct(fr[0].n, P.length)) + '%'),
      kp('Diurnas (08–20 h)', nf(pct(diurnas, P.length)) + '%', nf(diurnas) + ' partes; nocturnas: ' + nf(P.length - diurnas)),
      kn('Partes con hora', P.length, sinHora ? nf(sinHora) + ' sin hora registrada' : 'Todos tienen hora de inicio'),
    ] },
    grid(
      card('Horarios más comunes', barrasH(orden.slice(0, 10).map((x, i) => ({ label: horaTxt(x.h), v: x.n, puesto: i, txt: nf(x.n) + ' · ' + nf(pct(x.n, P.length)) + '%' }))), { s: 'Las 10 horas del día con más salidas (hora de inicio del parte).' + nota }),
      card('Salidas por franja del día', dona(FRANJAS.map((x, i) => ({ label: x[0] + ' h', v: P.filter((p) => (p.h as number) >= x[1] && (p.h as number) < x[2]).length, c: 'p:' + i })), { centro: 'partes' })),
    ),
    card('Salidas por hora del día', columnas(cuenta.map((_, h) => String(h).padStart(2, '0')), [{ n: 'Partes', c: 'c1', v: cuenta }], { aria: 'Partes por hora de inicio', h: 220 }), { s: 'Cantidad de partes según la hora en que empezaron (00 = 00:00–00:59).' + nota, w: true }),
    grid(
      card('Hora × día de la semana', heat(H.map((_, h) => String(h).padStart(2, '0') + ' h'), DIAS, M), { s: 'Qué horas concentran salidas cada día.' }),
      card('Hora más común por máquina', { tipo: 'mini', items: maqs.map((m) => ({ q: m.q, lineas: m.t ? [horaTxt(m.t.h) + ' · ' + nf(m.t.n) + ' de ' + nf(m.n) + ' salidas', 'Franja más común: ' + franjaDe(m.t.h)] : ['Sin hora registrada'] })) }),
    ),
    card('Hora más común por tipo de acto', tabla('horas-acto', [{ k: 'acto', t: 'Acto' }, { k: 'n', t: 'Partes', num: true }, { k: 'hora', t: 'Hora más común' }, { k: 'nh', t: 'Partes en esa hora', num: true }, { k: 'pct', t: '% del acto', num: true }], filasActo, { sort: 'n', lim: 15, csv: 'horarios-por-acto' }), { s: 'Los 15 actos más frecuentes.', w: true }),
    card('Detalle por hora', tabla('horas', [{ k: 'hora', t: 'Hora' }, { k: 'n', t: 'Partes', num: true }, { k: 'pct', t: '% del total', num: true }, { k: 'as', t: 'Asist. prom.', num: true }, { k: 'dur', t: 'Duración prom. (min)', num: true }], filasHora, { lim: 24, csv: 'horarios' }), { w: true }),
  ];
}

export type MetricaTop = 'partes' | 'guardias' | 'combinado';
export function sTop(F: Filtrado, ctx: Ctx, met: MetricaTop, topCat: string): Bloque[] {
  if (!F.partes.length && !F.guardias.length) return [vacio()];
  const cat = topCat === 'todas' ? null : topCat;
  const rows = personasTabla(F, ctx.datos, cat).filter((r) => !cat || r.cat === cat || r.partes > 0 || r.g > 0);
  const key: 'partes' | 'g' | 'comb' = met === 'partes' ? 'partes' : met === 'guardias' ? 'g' : 'comb';
  const rk = rows.filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key] || a.n.localeCompare(b.n, 'es'));
  const top = rk.slice(0, 10), corte = top.length === 10 ? top[9][key] : null, empatados = corte != null ? rk.slice(10).filter((r) => r[key] === corte).length : 0;
  const totBase = met === 'partes' ? F.partes.length : met === 'guardias' ? F.guardias.length : F.partes.length + F.guardias.length;
  const lbl = { partes: 'asistencias a emergencias', guardias: 'guardias cumplidas', combinado: 'asistencias + guardias' }[met];
  const tp = rows.slice().sort((a, b) => b.comb - a.comb);
  const cuerpo: Bloque[] = top.length
    ? [barrasH(top.map((r, i) => ({ puesto: i, label: r.n + ' (' + r.c + ')', v: r[key], c: 'c1', txt: nf(r[key]) + ' · ' + nf(pct(r[key], totBase)) + '%', tip: r.n + ' · ' + CATS[r.cat] + ' · Partes: ' + r.partes + ' · Guardias: ' + r.g }))) as Bloque]
      .concat(empatados ? [{ tipo: 'nota', texto: 'Hay ' + empatados + ' persona(s) más empatada(s) con ' + nf(corte) + ' en el puesto 10.' }] : [])
    : [{ tipo: 'nota', texto: 'Nadie con registros en este filtro.' }];
  return [
    card('Top 10 · ' + lbl, cuerpo, { s: 'El porcentaje se calcula sobre ' + nf(totBase) + (met === 'partes' ? ' partes' : met === 'guardias' ? ' guardias' : ' partes y guardias') + ' del período.', w: true }),
    card('Ranking completo', tabla('top', [{ k: 'n', t: 'Nombre' }, { k: 'c', t: 'Clave' }, { k: 'cat', t: 'Categoría', fmt: 'cat' }, { k: 'partes', t: 'Partes', num: true }, { k: 'pct', t: '% partes', num: true }, { k: 'gd', t: 'G. diurnas', num: true }, { k: 'gn', t: 'G. nocturnas', num: true }, { k: 'comb', t: 'Combinado', num: true }, { k: 'ult', t: 'Última asistencia', fmt: 'fecha' }], tp.filter((r) => r.comb > 0), { sort: key, lim: 20, csv: 'ranking' }), { w: true }),
  ];
}

/** Salidas por conductor (máquina y total). Sin `conRentado`, quita al conductor rentado y cuenta sus salidas en `ocultas`. */
export function salidasPorConductor(P: ParteStats[], d: DatosStats, conRentado: boolean): { filas: Fila[]; ocultas: number } {
  const m = new Map<string, Record<string, number>>(); let ocultas = 0, total = 0;
  P.forEach((p) => p.u.forEach(([unidad, c]) => {
    if (c && !conRentado && d.rentados.has(c)) { ocultas++; return; }
    const k = c || ''; const o = m.get(k) || {}; o[unidad] = (o[unidad] || 0) + 1; m.set(k, o); total++;
  }));
  const filas = Array.from(m.entries()).map(([c, o]) => {
    const t = Object.keys(o).reduce((s, q) => s + o[q], 0);
    return { n: c ? nombre(d, c) + (d.rentados.has(c) ? ' (rentado)' : '') : '(sin conductor registrado)', c, 'B-2': o['B-2'] || 0, 'HX-2': o['HX-2'] || 0, 'H-2': o['H-2'] || 0, total: t, pct: Math.round(pct(t, total) * 10) / 10 };
  });
  return { filas, ocultas };
}

export function sAsistencia(F: Filtrado, ctx: Ctx, genCat: string): Bloque[] {
  const P = F.partes; if (!P.length) return [vacio()];
  const d = ctx.datos, bk = cubetas(F, ctx.f.gran), tot = sum(P, (p) => p.na), cats = CAT_ORD;
  const porCat: Record<string, { as: number; pers: Set<string>; partes: number }> = {}; cats.forEach((c) => { porCat[c] = { as: 0, pers: new Set(), partes: 0 }; });
  P.forEach((p) => { const vistos: Record<string, number> = {}; p.as.forEach((a) => { const o = porCat[a[1]]; if (!o) return; o.as++; o.pers.add(a[0]); if (!vistos[a[1]]) { vistos[a[1]] = 1; o.partes++; } }); });
  const enCat: Record<string, number> = {}; Object.keys(d.P).forEach((c) => { const k = d.P[c].cat; enCat[k] = (enCat[k] || 0) + 1; });
  const hist: Record<number, number> = {}; P.forEach((p) => { const b = Math.floor(p.na / 5) * 5; hist[b] = (hist[b] || 0) + 1; });
  const mxB = Math.max.apply(null, Object.keys(hist).map(Number)), hl: string[] = [], hv: number[] = []; for (let b = 0; b <= mxB; b += 5) { hl.push(b + '–' + (b + 4)); hv.push(hist[b] || 0); }
  const llenos = P.slice().sort((a, b) => b.na - a.na).slice(0, 10).map((p) => ({ c: p.c, f: p.f, acto: p.acto, na: p.na, d: p.d || '' }));
  const rows = personasTabla(F, d, null);
  const enLista = Object.keys(d.P).filter((c) => d.P[c].lista);
  const sinAs = enLista.filter((c) => !rows.some((r) => r.c === c && (r.partes > 0 || r.g > 0)));
  const gcat = genCat === 'todas' ? rows : rows.filter((r) => r.cat === genCat);
  const totCu = sum(P, (p) => p.cu.length), conCu = P.filter((p) => p.cu.length).length;
  return [
    { tipo: 'kpis', items: cats.map((c) => { const o = porCat[c]; return kn(CATS[c], o.as, nf(o.pers.size) + (enCat[c] ? ' de ' + nf(enCat[c]) : '') + ' personas · ' + nf(pct(o.as, tot)) + '%'); }).concat([kn('Sin ninguna asistencia', sinAs.length, 'personas de la lista sin partes ni guardias'),
      kn('Al llamado', tot - totCu, nf(pct(tot - totCu, tot)) + '% de las asistencias · fueron al lugar'),
      kn('Cubriendo cuartel', totCu, nf(pct(totCu, tot)) + '% de las asistencias · en ' + nf(conCu) + ' partes')]) },
    grid(
      card('Participación por categoría', dona(cats.map((c) => ({ label: CATS[c], v: porCat[c].as, c: catColor(c) })), { centro: 'asistencias' })),
      card('Asistentes por parte (histograma)', columnas(hl, [{ n: 'Partes', c: 'c1', v: hv }], { aria: 'Histograma de asistentes por parte', h: 220 }), { s: 'Cuántos partes tuvieron entre X e Y asistentes.' }),
    ),
    card('Asistencias por categoría en el tiempo', columnas(bk.labels, cats.map((c) => ({ n: CATS[c], c: catColor(c), v: vec(bk, P, (p) => p.as.filter((a) => a[1] === c).length) })), { aria: 'Asistencias por categoría' }), { s: 'Asistencias ' + granTxt(bk) + ', apiladas por categoría.', w: true }),
    card('Partes con más asistentes', tabla('llenos', [{ k: 'c', t: 'Parte' }, { k: 'f', t: 'Fecha', fmt: 'fecha' }, { k: 'acto', t: 'Acto' }, { k: 'd', t: 'Dirección' }, { k: 'na', t: 'Asistentes', num: true }], llenos, { sort: 'na', lim: 10, csv: 'partes_concurridos' }), { w: true }),
    card('Asistencia por persona', ([tabla('gen' + genCat, [{ k: 'n', t: 'Nombre' }, { k: 'c', t: 'Clave' }, { k: 'cat', t: 'Categoría', fmt: 'cat' }, { k: 'partes', t: 'Partes', num: true }, { k: 'll', t: 'Al llamado', num: true }, { k: 'cu', t: 'En cuartel', num: true }, { k: 'pct', t: '% partes', num: true }, { k: 'g', t: 'Guardias', num: true }, { k: 'just', t: 'Inas. justif.', num: true }, { k: 'falla', t: 'Inas. injustif.', num: true }, { k: 'atrMin', t: 'Min. de atraso', num: true }, { k: 'ult', t: 'Última asistencia', fmt: 'fecha' }], gcat, { sort: 'partes', lim: 20, csv: 'asistencia_personas' })] as Bloque[])
      .concat(sinAs.length ? [{ tipo: 'detalle', resumen: 'Ver personas de la lista sin ninguna asistencia (' + sinAs.length + ')', texto: sinAs.map((c) => nombre(d, c) + ' (' + c + ')').join(' · ') }] : []), { w: true, id: 'genCat' }),
  ];
}

/** Sección de un grupo (canjes o aspirantes). */
export function sGrupo(cat: string, titulo: string, singular: string) {
  return function (F: Filtrado, ctx: Ctx): Bloque[] {
    const P = F.partes; if (!P.length) return [vacio()];
    const d = ctx.datos, bk = cubetas(F, ctx.f.gran), pp = personasPartes(F, cat), pg = personasGuardias(F);
    const conGr = P.filter((p) => p.as.some((a) => a[1] === cat)), totAs = sum(P, (p) => p.na);
    const asGr = sum(P, (p) => p.as.filter((a) => a[1] === cat).length);
    const enCat = Object.keys(d.P).filter((c) => d.P[c].cat === cat);
    const filas = Array.from(new Set(enCat.concat(Array.from(pp.keys())))).map((c) => {
      const a = pp.get(c) || sinPartes(), g = pg.get(c) || { gd: 0, gn: 0, just: 0, falla: 0, atr: 0, atrMin: 0 };
      return {
        n: nombre(d, c), c, partes: a.partes, pct: Math.round(pct(a.partes, P.length) * 10) / 10, g: g.gd + g.gn, just: g.just, falla: g.falla, atrMin: g.atrMin, pri: a.pri, ult: a.ult,
        acto: (topN(a.actos, 1)[0] || [''])[0], dias: a.ult ? Math.round((ms(ctx.hoy) - ms(a.ult)) / 864e5) : null,
      };
    });
    const activos = filas.filter((r) => r.partes > 0).sort((a, b) => b.partes - a.partes);
    const actos = new Map<string, number>(), dowv = [0, 0, 0, 0, 0, 0, 0], maq = new Map<string, number>();
    conGr.forEach((p) => { const n = p.as.filter((a) => a[1] === cat).length; inc(actos, p.acto, n); if (p.dow != null) dowv[p.dow] += n; p.mq.forEach((q) => { inc(maq, q, n); }); });
    const serPers: Serie[] = activos.slice(0, 5).map((r, i) => ({ n: r.n, c: 'p:' + i, v: vec(bk, P.filter((p) => p.as.some((a) => a[0] === r.c && a[1] === cat))) }));
    const serTot: Serie[] = [{ n: 'Asistencias', c: catColor(cat), v: vec(bk, P, (p) => p.as.filter((a) => a[1] === cat).length) }];
    const promPar = conGr.length ? asGr / conGr.length : 0;
    return [
      { tipo: 'kpis', items: [
        kn(singular + ' con asistencia', activos.length, 'de ' + nf(enCat.length) + ' registrados en la categoría'),
        kn('Asistencias (persona-parte)', asGr, nf(pct(asGr, totAs)) + '% de todas las asistencias'),
        kn('Partes con al menos 1', conGr.length, nf(pct(conGr.length, P.length)) + '% de los partes'),
        kn('Promedio por parte (donde asisten)', promPar, 'personas de la categoría'),
        kn('Guardias cumplidas', sum(filas, (r) => r.g), 'Inasistencias: ' + nf(sum(filas, (r) => r.just)) + ' justificadas · ' + nf(sum(filas, (r) => r.falla)) + ' injustificadas'),
      ] },
      card(titulo + ' en el tiempo', columnas(bk.labels, serTot, { aria: 'Asistencias de ' + titulo }), { s: 'Asistencias ' + granTxt(bk) + '.', w: true }),
      grid(
        card('Ranking por persona', barrasH(activos.slice(0, 20).map((r, i) => ({ puesto: i, label: r.n + ' (' + r.c + ')', v: r.partes, c: catColor(cat), txt: nf(r.partes) + ' · ' + nf(r.pct) + '%' }))), { s: '% sobre el total de partes del filtro.' }),
        card('Actos a los que asisten', barrasH(topN(actos, 8).map((a) => ({ label: lblActo(a[0]), v: a[1], c: catColor(cat) })))),
      ),
      ...(serPers.length > 1 ? [card('Evolución por persona (top 5)', columnas(bk.labels, serPers, { stacked: false, aria: 'Asistencias por persona' }), { s: 'Partes asistidos por cada una, ' + granTxt(bk) + '.', w: true })] : []),
      grid(
        card('Día de la semana', columnas(DIAS, [{ n: 'Asistencias', c: catColor(cat), v: dowv }], { h: 200, aria: 'Asistencias por día' })),
        card('Máquinas en las que participan', barrasH(MAQS.map((q) => ({ label: q, v: maq.get(q) || 0, c: maqColor(q) }))), { s: 'Asistencias en partes donde salió cada máquina.' }),
      ),
      card('Detalle por persona', tabla('grp' + cat, [{ k: 'n', t: 'Nombre' }, { k: 'c', t: 'Clave' }, { k: 'partes', t: 'Partes', num: true }, { k: 'pct', t: '% partes', num: true }, { k: 'g', t: 'Guardias', num: true }, { k: 'just', t: 'Inas. justif.', num: true }, { k: 'falla', t: 'Inas. injustif.', num: true }, { k: 'atrMin', t: 'Min. de atraso', num: true }, { k: 'pri', t: 'Primera', fmt: 'fecha' }, { k: 'ult', t: 'Última', fmt: 'fecha' }, { k: 'dias', t: 'Días desde la última', num: true }, { k: 'acto', t: 'Acto más frecuente' }], filas, { sort: 'partes', lim: 20, csv: 'detalle_' + cat }), { w: true }),
    ];
  };
}
export const sCanjes = sGrupo('confederados', 'Asistencia de canjes y participantes', 'Confederados');
export const sAspirantes = sGrupo('aspirantes', 'Asistencia de aspirantes', 'Aspirantes');

/** Noches del período sin guardia nocturna registrada. `f.hasta` ya no debe pasar de hoy; sin límites, va de la primera a la última guardia. */
export function nochesSinGuardia(G: GuardiaStats[], f: { desde: string; hasta: string }): { ini: string; fin: string; faltan: string[]; dias: number } {
  const fechas = G.map((g) => g.f).sort(), ini = f.desde || fechas[0], fin = f.hasta || fechas[fechas.length - 1];
  const tengo = new Set(G.filter((g) => g.t === 'Nocturna').map((g) => g.f)), faltan: string[] = [];
  let c = ini, k = 0;
  while (c <= fin && k++ < 1500) { if (!tengo.has(c)) faltan.push(c); c = sumDias(c, 1); }
  return { ini, fin, faltan, dias: Math.round((ms(fin) - ms(ini)) / 864e5) + 1 };
}
export function sGuardias(F: Filtrado, ctx: Ctx): Bloque[] {
  const G = F.guardias; if (!G.length) return [vacio('No hay guardias en este período')];
  const d = ctx.datos, bk = cubetas({ partes: [], guardias: G }, ctx.f.gran), pers = personasGuardias(F);
  const ND = G.filter((g) => g.t === 'Nocturna'), DD = G.filter((g) => g.t === 'Diurna');
  let pres = 0, jus = 0, fal = 0, apo = 0, atr = 0, atrMin = 0;
  G.forEach((g) => { g.i.forEach((r) => { const e = leerIntegrante(!!r[1], r[2]); if (e.estado === 'presente') { pres++; if (e.atraso) { atr++; atrMin += e.atraso; } } else if (e.estado === 'justificada') jus++; else if (e.estado === 'injustificada') fal++; else apo++; }); });
  const asig = pres + jus + fal, presG = (g: GuardiaStats) => g.i.filter((r) => r[1]).length;
  const { ini, fin, faltan, dias: diasRango } = nochesSinGuardia(G, ctx.f);
  const avgV = (items: GuardiaStats[]) => { const t = bk.keys.map(() => [0, 0]); items.forEach((g) => { const i = indice(bk, g.f); if (i != null) { t[i][0] += presG(g); t[i][1]++; } }); return t.map((x) => (x[1] ? Math.round(x[0] / x[1] * 10) / 10 : null)); };
  const dN = [0, 0, 0, 0, 0, 0, 0], dD = [0, 0, 0, 0, 0, 0, 0]; ND.forEach((g) => { dN[g.dow]++; }); DD.forEach((g) => { dD[g.dow]++; });
  const rows = Array.from(pers.values()).map((r) => { const asg = r.gd + r.gn + r.just + r.falla; return { n: nombre(d, r.c), c: r.c, cat: catDe(d, r.c), gd: r.gd, gn: r.gn, g: r.gd + r.gn, just: r.just, falla: r.falla, apoyo: r.apoyo, jefe: r.jefe, cond: r.cond, atr: r.atr, atrMin: r.atrMin, cumpl: asg ? Math.round(pct(r.gd + r.gn, asg) * 10) / 10 : null }; });
  type KeyG = 'g' | 'just' | 'falla' | 'jefe' | 'cond' | 'apoyo' | 'atr' | 'atrMin';
  const rk = (key: KeyG, txt?: (r: (typeof rows)[number]) => string) => barrasH(rows.filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key] || a.n.localeCompare(b.n, 'es')).slice(0, 10)
    .map((r) => ({ label: r.n + ' (' + r.c + ')', v: r[key], c: 'c1', ...(txt ? { txt: txt(r) } : {}) })));
  const vacioRk = (t: string): Bloque => ({ tipo: 'texto', texto: t });
  return [
    { tipo: 'kpis', items: [
      kn('Guardias registradas', G.length, nf(ND.length) + ' nocturnas · ' + nf(DD.length) + ' diurnas'),
      kn('Presencias (de turno)', pres, nf(G.length ? pres / G.length : 0) + ' por guardia'),
      kn('Inasistencias justificadas', jus, nf(pct(jus, asig)) + '% de las asignaciones'),
      kn('Inasistencias injustificadas', fal, nf(pct(fal, asig)) + '% de las asignaciones'),
      kp('Cumplimiento', nf(pct(pres, asig)) + '%', 'presentes ÷ (presentes + inasistencias)'),
      kn('Apoyos', apo, 'en la guardia sin estar de turno'),
      kn('Atrasos', atr, nf(atrMin) + ' min en total' + (atr ? ' · ' + nf(atrMin / atr) + ' min promedio' : '')),
      kp('Noches con guardia registrada', nf(ND.length) + ' de ' + nf(diasRango), nf(pct(ND.length, diasRango)) + '% del período'),
      kn('Personas distintas', pers.size, nf(apo) + ' participaciones de apoyo (no de turno)'),
    ] },
    card('Guardias en el tiempo', columnas(bk.labels, [{ n: 'Nocturnas', c: 'gt:Nocturna', v: vec(bk, ND) }, { n: 'Diurnas', c: 'gt:Diurna', v: vec(bk, DD) }], { aria: 'Guardias por período' }), { s: 'Guardias registradas ' + granTxt(bk) + '.', w: true }),
    grid(
      card('Integrantes presentes por guardia', lineas(bk.labels, [{ n: 'Nocturna', c: 'gt:Nocturna', v: avgV(ND) }, { n: 'Diurna', c: 'gt:Diurna', v: avgV(DD) }], { aria: 'Promedio de presentes por guardia' }), { s: 'Dotación promedio ' + granTxt(bk) + '.' }),
      card('Guardias por día de la semana', columnas(DIAS, [{ n: 'Nocturnas', c: 'gt:Nocturna', v: dN }, { n: 'Diurnas', c: 'gt:Diurna', v: dD }], { stacked: false, h: 220, aria: 'Guardias por día' })),
    ),
    grid(
      card('Más guardias cumplidas (top 10)', rk('g')),
      card('Más inasistencias justificadas (top 10)', rk('just')),
    ),
    grid(
      card('Más inasistencias injustificadas (top 10)', rk('falla')),
      card('Jefes de guardia y conductores', [{ tipo: 'h4', texto: 'Jefe de guardia' }, rk('jefe'), { tipo: 'h4', texto: 'Conductor' }, rk('cond')]),
    ),
    grid(
      card('Más minutos de atraso (top 10)', atr ? rk('atrMin', (r) => nf(r.atrMin) + ' min · ' + nf(r.atr) + (r.atr === 1 ? ' atraso' : ' atrasos')) : vacioRk('Sin atrasos registrados en el período.'), { s: 'Suma de minutos de atraso por persona.' }),
      card('Más atrasos (top 10)', atr ? rk('atr', (r) => nf(r.atr) + ' · ' + nf(r.atrMin) + ' min') : vacioRk('Sin atrasos registrados en el período.'), { s: 'Cantidad de guardias en que llegó atrasado.' }),
    ),
    card('Más apoyos (top 10)', apo ? rk('apoyo') : vacioRk('Sin apoyos en el período.'), { s: 'Veces en la guardia sin estar de turno.' }),
    card('Noches sin guardia registrada', ([{ tipo: 'texto', texto: nf(faltan.length) + ' noche(s) del período no tienen guardia nocturna registrada.' }] as Bloque[])
      .concat(faltan.length ? [{ tipo: 'detalle', resumen: 'Ver fechas', texto: faltan.slice(0, 200).map(fecha).join(' · ') + (faltan.length > 200 ? '…' : '') }] : []),
    { s: 'Considera desde ' + fecha(ini) + ' hasta ' + fecha(fin) + '. Útil para detectar guardias que faltan por cargar.', w: true }),
    card('Detalle por persona', tabla('guardias', [{ k: 'n', t: 'Nombre' }, { k: 'c', t: 'Clave' }, { k: 'cat', t: 'Categoría', fmt: 'cat' }, { k: 'gn', t: 'Nocturnas', num: true }, { k: 'gd', t: 'Diurnas', num: true }, { k: 'g', t: 'Total', num: true }, { k: 'just', t: 'Inas. justif.', num: true }, { k: 'falla', t: 'Inas. injustif.', num: true }, { k: 'apoyo', t: 'Apoyo', num: true }, { k: 'atr', t: 'Atrasos', num: true }, { k: 'atrMin', t: 'Min. de atraso', num: true }, { k: 'jefe', t: 'Jefe', num: true }, { k: 'cond', t: 'Conductor', num: true }, { k: 'cumpl', t: 'Cumplimiento %', num: true, fmt: 'pct' }], rows, { sort: 'g', lim: 20, csv: 'guardias_personas' }), { w: true }),
  ];
}

/** Personas para el selector de la ficha, ordenadas por nombre: [clave, «Nombre (clave)»]. */
export function opcionesPersona(d: DatosStats): Array<[string, string]> {
  return Object.keys(d.P).sort((a, b) => nombre(d, a).localeCompare(nombre(d, b), 'es')).map((c): [string, string] => [c, nombre(d, c) + ' (' + c + ')']);
}
export function sPersona(F: Filtrado, ctx: Ctx, c: string): Bloque[] {
  if (!c) return [{ tipo: 'vacio', titulo: 'Elige una persona para ver su ficha', texto: 'Muestra sus asistencias a emergencias y guardias dentro de los filtros activos.' }];
  const d = ctx.datos, ps = F.partes.filter((p) => p.as.some((a) => a[0] === c)), gs = F.guardias.filter((g) => g.i.some((r) => r[0] === c));
  const bk = cubetas({ partes: ps, guardias: gs }, ctx.f.gran), pg = personasGuardias({ guardias: gs }).get(c) || { gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 };
  const actos = new Map<string, number>(), maq = new Map<string, number>(), dow = [0, 0, 0, 0, 0, 0, 0]; ps.forEach((p) => { inc(actos, p.acto); p.mq.forEach((q) => { inc(maq, q); }); if (p.dow != null) dow[p.dow]++; });
  const info: Partial<PersonaInfo> = d.P[c] || {};
  const fs = ps.map((p) => p.f).sort(), asg = pg.gd + pg.gn + pg.just + pg.falla;
  const filas = ps.slice().sort((a, b) => (a.f < b.f ? 1 : -1)).map((p) => ({ c: p.c, f: p.f, acto: p.acto, d: p.d || '', cat: (p.as.filter((a) => a[0] === c)[0] || [])[1] }));
  const gl = gs.slice().sort((a, b) => (a.f < b.f ? 1 : -1)).map((g) => { const r = g.i.filter((x) => x[0] === c)[0]; return { f: g.f, t: g.t, est: textoIntegrante(leerIntegrante(!!r[1], r[2])) }; });
  return [
    { tipo: 'kpis', items: [
      kp('Persona', info.n || c, (CATS[info.cat || ''] || info.cat || '') + ' · ' + (info.perm || '')),
      kn('Partes asistidos', ps.length, nf(pct(ps.length, F.partes.length)) + '% de los partes del filtro'),
      kn('Guardias cumplidas', pg.gd + pg.gn, nf(pg.gn) + ' noct. · ' + nf(pg.gd) + ' diurnas'),
      kp('Inasistencias justif. / injustif.', nf(pg.just) + ' / ' + nf(pg.falla), asg ? nf(pct(pg.gd + pg.gn, asg)) + '% de cumplimiento' : ''),
      kp('Atrasos', nf(pg.atr), nf(pg.atrMin) + ' min en total'),
      kp('Primera / última asistencia', fs.length ? fecha(fs[0]) + ' → ' + fecha(fs[fs.length - 1]) : '—'),
    ] },
    card('Partes asistidos en el tiempo', columnas(bk.labels, [{ n: 'Partes', c: 'c1', v: vec(bk, ps) }], { aria: 'Partes por período', h: 200 }), { w: true }),
    grid(
      card('Actos más frecuentes', barrasH(topN(actos, 8).map((a) => ({ label: lblActo(a[0]), v: a[1] })))),
      card('Día de la semana', columnas(DIAS, [{ n: 'Partes', c: 'c1', v: dow }], { h: 200, aria: 'Partes por día' })),
    ),
    card('Máquinas en las que participó', barrasH(MAQS.map((q) => ({ label: q, v: maq.get(q) || 0, c: maqColor(q) })))),
    card('Partes asistidos', tabla('pers_partes', [{ k: 'c', t: 'Parte' }, { k: 'f', t: 'Fecha', fmt: 'fecha' }, { k: 'acto', t: 'Acto' }, { k: 'd', t: 'Dirección' }, { k: 'cat', t: 'Categoría', fmt: 'cat' }], filas, { sort: 'f', lim: 10, csv: 'partes_persona' }), { w: true }),
    card('Guardias', tabla('pers_guardias', [{ k: 'f', t: 'Fecha', fmt: 'fecha' }, { k: 't', t: 'Tipo' }, { k: 'est', t: 'Estado' }], gl, { sort: 'f', lim: 10, csv: 'guardias_persona' }), { w: true }),
  ];
}

/** Totales del período (se muestran sobre cada sección, salvo Resumen y Asistencia por llamado). */
export function totales(F: Filtrado, f: Filtros): Kpi[] {
  const P = F.partes, G = F.guardias;
  const fs = P.map((p) => p.f).concat(G.map((g) => g.f)).filter(Boolean).sort();
  const d = f.desde || fs[0], h = f.hasta || fs[fs.length - 1];
  const rango = d && h ? fecha(d) + ' → ' + fecha(h) : 'sin datos';
  const nn = G.filter((g) => g.t === 'Nocturna').length;
  return [
    kn('Total de partes', P.length, rango),
    kn('Total de salidas de máquinas', sum(P, (p) => p.nm), MAQS.map((q) => q + ': ' + nf(P.filter((p) => p.mq.indexOf(q) >= 0).length)).join(' · ')),
    kn('Total de guardias', G.length, nf(nn) + ' noct. · ' + nf(G.length - nn) + ' diurnas'),
    kn('Total de asistencias', sum(P, (p) => p.na), 'persona-parte en el período'),
  ];
}

// ───────── Asistencia por llamado (solo lectura) ─────────
export interface BusquedaLlamado { fecha: string; q: string }
/** Partes para «Asistencia por llamado»: no usa los filtros generales, salvo «Partes» (reales / de prueba). */
export function llPartes(d: DatosStats, L: BusquedaLlamado, pr: Filtros['pruebas']): ParteStats[] {
  const q = String(L.q || '').trim().toLowerCase();
  return d.partes.filter((p) => {
    if (pr === 'reales' && p.p) return false;
    if (pr === 'pruebas' && !p.p) return false;
    if (L.fecha && p.f !== L.fecha) return false;
    if (!q) return true;
    return [p.c, p.t, p.acto, p.d, p.hi, p.mq.join(' ')].some((x) => String(x || '').toLowerCase().indexOf(q) >= 0) ||
      p.as.some((a) => a[0].toLowerCase().indexOf(q) >= 0 || nombre(d, a[0]).toLowerCase().indexOf(q) >= 0);
  }).sort((a, b) => (b.f || '').localeCompare(a.f || '') || (b.hi || '').localeCompare(a.hi || '') || b.id - a.id);
}
/** Cuántos partes se muestran: 100 si hay fecha o búsqueda; si no, los 30 más recientes. */
export function llLimite(L: BusquedaLlamado): number { return L.fecha || L.q ? 100 : 30; }
/** `cu`: cubrió cuartel (no fue al lugar). */
export interface AsistenteLlamado { c: string; n: string; cat: string; cu: boolean }
export function llAsistentes(d: DatosStats, p: ParteStats): AsistenteLlamado[] {
  const cu = new Set(p.cu);
  return p.as.map((a) => ({ c: a[0], n: nombre(d, a[0]), cat: a[1], cu: cu.has(a[0]) })).sort((x, y) => {
    const i = CAT_ORD.indexOf(x.cat), j = CAT_ORD.indexOf(y.cat);
    return (i < 0 ? 9 : i) - (j < 0 ? 9 : j) || x.n.localeCompare(y.n, 'es');
  });
}
/** Texto que se copia al portapapeles con la lista de asistentes de un parte. */
export function llTextoLista(d: DatosStats, p: ParteStats): string {
  return 'Parte ' + (p.c || p.id) + ' · ' + fecha(p.f) + (p.hi ? ' ' + p.hi : '') + ' · ' + (p.t || '') + '\n' +
    llAsistentes(d, p).map((a, i) => (i + 1) + '. ' + a.c + ' - ' + a.n + ' (' + (CATS[a.cat] || a.cat || '') + ')' + (a.cu ? ' · cubrió cuartel' : '')).join('\n');
}
/** Filas del CSV de asistencia de un parte (la primera es el encabezado) y nombre del archivo. */
export function llCsv(d: DatosStats, p: ParteStats): { nombre: string; filas: Array<Array<string | number | null | undefined>> } {
  const filas: Array<Array<string | number | null | undefined>> = [['Parte', 'Fecha', 'Hora', 'Acto', 'Clave', 'Nombre', 'Categoría', 'Asistencia']];
  llAsistentes(d, p).forEach((a) => { filas.push([p.c, p.f, p.hi, p.t, a.c, a.n, CATS[a.cat] || a.cat, a.cu ? 'Cubrió cuartel' : 'Al llamado']); });
  return { nombre: 'asistencia_' + String(p.c || p.id).replace(/[^\w-]+/g, '_') + '.csv', filas };
}

// ───────── Secciones (orden y títulos de las subpestañas) ─────────
export const SECCIONES: Array<{ id: string; titulo: string }> = [
  { id: 'resumen', titulo: 'Resumen' }, { id: 'maquinas', titulo: 'Movimientos de máquinas' }, { id: 'actos', titulo: 'Actos de servicio' }, { id: 'horarios', titulo: 'Horarios de salida' },
  { id: 'top', titulo: 'Mejores asistencias (10)' }, { id: 'asistencia', titulo: 'Asistencia general' }, { id: 'canjes', titulo: 'Canjes y participantes' },
  { id: 'aspirantes', titulo: 'Aspirantes' }, { id: 'guardias', titulo: 'Guardias' }, { id: 'calendario', titulo: 'Calendario de guardias' }, { id: 'persona', titulo: 'Ficha por persona' }, { id: 'llamados', titulo: 'Asistencia por llamado' },
  { id: 'pdfs', titulo: 'PDFs' },
];
