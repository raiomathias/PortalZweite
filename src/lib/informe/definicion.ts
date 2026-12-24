/**
 * Definición del informe personalizado: qué se eligió, en qué orden y con qué opciones (nunca los resultados).
 * Es lo que se guarda en el borrador y en las plantillas, con versión; al abrirla se valida pieza por pieza, de modo que
 * una plantilla antigua se abre siempre y avisa lo que tuvo que dejar fuera.
 */
import { aplicarRapido, FILTROS_INICIALES, filtrar, lblActo, MAQS, nombre, type DatosStats, type Filtros, type Granularidad, type ModoAsistencia } from '../estadisticas';
import { hastaHoy } from '../estadisticasVistas';
import { fFecha, rangoMes, sumarDias } from '../fechas';
import { estadistica, valoresIniciales } from './catalogo';
import { lista } from './piezas';
import type { Contenido, Entrada, Estadistica, FiltroPropio, Forma, Opcion, ValorOp, Valores } from './tipos';

export const VERSION = 1;
export const MAX_BLOQUES = 80, MAX_TEXTO = 4000, MAX_TITULO = 160;

// ───────── Período ─────────
/** `k`: atajo que se vuelve a calcular cada vez («mes», «mes-anterior», «anio», «anio-anterior», «30», «90», «365», «todo»), un año fijo («y2025») o fechas a mano («fijo»). */
export interface Periodo { k: string; desde?: string; hasta?: string }
export const PERIODOS: Array<[string, string]> = [['mes', 'Mes actual'], ['mes-anterior', 'Mes anterior'], ['anio', 'Este año'], ['anio-anterior', 'Año anterior'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['365', 'Últimos 12 meses'], ['todo', 'Todo el historial']];
const RELATIVOS = new Set(PERIODOS.map((p) => p[0]));
export const esRelativo = (p: Periodo) => RELATIVOS.has(p.k);
/** Fechas del período el día `hoy`. Los atajos que también existen en pantalla usan la misma función. */
export function fechasPeriodo(p: Periodo, hoy: string): { rapido: string; desde: string; hasta: string } {
  const a = +hoy.slice(0, 4), r = (k: string) => { const f = aplicarRapido(FILTROS_INICIALES, k, hoy); return { rapido: k, desde: f.desde, hasta: f.hasta }; };
  if (p.k === 'fijo') return { rapido: '', desde: p.desde || '', hasta: p.hasta || '' };
  if (p.k === 'anio') return r('y' + a);
  if (p.k === 'anio-anterior') return r('y' + (a - 1));
  if (p.k === 'mes-anterior') return { rapido: '', ...rangoMes(sumarDias(hoy.slice(0, 8) + '01', -1)) };
  return r(p.k);
}
export function textoPeriodo(p: Periodo): string {
  if (p.k === 'fijo') return p.desde && p.hasta ? `${fFecha(p.desde)} al ${fFecha(p.hasta)}` : p.desde ? `Desde el ${fFecha(p.desde)}` : p.hasta ? `Hasta el ${fFecha(p.hasta)}` : 'Entre dos fechas';
  return PERIODOS.find((x) => x[0] === p.k)?.[1] ?? 'Año ' + p.k.slice(1);
}
/** El período de los filtros de Estadísticas, como atajo cuando lo es. */
export function periodoDe(f: Pick<Filtros, 'rapido' | 'desde' | 'hasta'>, hoy: string): Periodo {
  if (f.rapido === 'y' + hoy.slice(0, 4)) return { k: 'anio' };
  if (f.rapido === 'y' + (+hoy.slice(0, 4) - 1)) return { k: 'anio-anterior' };
  if (f.rapido) return { k: f.rapido };
  return f.desde || f.hasta ? { k: 'fijo', desde: f.desde, hasta: f.hasta } : { k: 'todo' };
}

// ───────── Definición ─────────
export interface FiltrosInforme { pruebas: Filtros['pruebas']; origen: Filtros['origen']; /** '' todos · «a:10-0-1» un acto · «f:10-0» una familia. */ acto: string; maq: string; gt: string; asis: ModoAsistencia; rentado: boolean; gran: Granularidad }
export const FILTROS_INFORME: FiltrosInforme = { pruebas: 'reales', origen: 'todos', acto: '', maq: '', gt: '', asis: 'todas', rentado: false, gran: 'auto' };
export interface BloqueDato { id: string; tipo: 'dato'; dato: string; titulo: string; forma: Forma; op: Valores; /** Ausente: el del informe. */ periodo?: Periodo; /** Ausentes: los del informe. */ filtros: Partial<Record<FiltroPropio, string>>; pagina?: boolean }
export interface BloqueTexto { id: string; tipo: 'texto'; titulo: string; texto: string; pagina?: boolean }
export type BloqueInforme = BloqueDato | BloqueTexto;
export interface DefInforme { version: 1; titulo: string; /** Vacío: la de hoy. */ fecha: string; firmas: string[]; periodo: Periodo; filtros: FiltrosInforme; bloques: BloqueInforme[] }

export const FIRMAS = ['Ayudante', 'Capitán'];
export const defVacia = (periodo: Periodo = { k: 'anio' }, filtros: FiltrosInforme = FILTROS_INFORME): DefInforme => ({ version: 1, titulo: '', fecha: '', firmas: [...FIRMAS], periodo, filtros, bloques: [] });
export function filtrosDe(f: Filtros): FiltrosInforme {
  return { pruebas: f.pruebas, origen: f.origen, acto: f.acto ? 'a:' + f.acto : '', maq: f.maq, gt: f.gt, asis: f.asis, rentado: !!f.rentado, gran: f.gran };
}
/** Identificador libre dentro del informe. */
export function nuevoId(l: BloqueInforme[]): string { return 'b' + (Math.max(0, ...l.map((b) => +b.id.slice(1) || 0)) + 1); }
export function bloqueDe(e: Estadistica, id: string, op: Valores = {}, forma: Forma = e.formas[0]): BloqueDato {
  return { id, tipo: 'dato', dato: e.id, titulo: '', forma, op: { ...valoresIniciales(e), ...op }, filtros: {} };
}
export const tituloAuto = (b: BloqueDato): string => { const e = estadistica(b.dato); return e ? e.titulo?.(b.op) ?? e.nombre : ''; };
export const tituloDe = (b: BloqueDato): string => b.titulo.trim() || tituloAuto(b);

// ───────── Textos de los filtros ─────────
export const OPS_FILTRO = {
  gran: [['auto', 'Automático'], ['dia', 'Por día'], ['semana', 'Por semana'], ['mes', 'Por mes']],
  asis: [['todas', 'Llamado y cuartel'], ['llamado', 'Solo al llamado'], ['cuartel', 'Solo cubriendo cuartel']],
  maq: [['', 'Todas'], ...MAQS.map((q) => [q, q])], gt: [['', 'Diurna y nocturna'], ['Diurna', 'Solo diurna'], ['Nocturna', 'Solo nocturna']],
  rentado: [['no', 'Ocultar'], ['si', 'Mostrar']], pruebas: [['reales', 'Solo reales'], ['pruebas', 'Solo de prueba'], ['todas', 'Todos']], origen: [['todos', 'Todos'], ['excel', 'Histórico (Excel)'], ['app', 'Registrados en la app']],
} as Record<'gran' | 'asis' | 'maq' | 'gt' | 'rentado' | 'pruebas' | 'origen', Array<[string, string]>>;
/** Actos y familias presentes en los datos, para elegir uno. */
export function opcionesActo(d: DatosStats): { actos: Array<[string, string]>; familias: Array<[string, string]> } {
  const fam = new Map<string, Set<string>>(); d.partes.forEach((p) => fam.set(p.fam, (fam.get(p.fam) ?? new Set()).add(p.acto)));
  return { actos: d.actos.map(([a, n]) => ['a:' + a, `${lblActo(a)} (${n})`]), familias: Array.from(fam).filter(([f, a]) => a.size > 1 || !a.has(f)).map(([f]): [string, string] => ['f:' + f, 'Familia ' + f]).sort((a, b) => a[1].localeCompare(b[1], 'es', { numeric: true })) };
}
export const textoActo = (v: string) => (v.startsWith('f:') ? 'Familia ' : 'Acto ') + v.slice(2);
/** Filtros que se apartan de lo habitual, escritos para el lector del informe. */
export function textoFiltros(f: Partial<FiltrosInforme>): string[] {
  const r: string[] = [];
  if (f.pruebas && f.pruebas !== 'reales') r.push(f.pruebas === 'todas' ? 'Partes reales y de prueba' : 'Solo partes de prueba');
  if (f.origen && f.origen !== 'todos') r.push(f.origen === 'excel' ? 'Solo partes y guardias del histórico (Excel)' : 'Solo lo registrado en la app');
  if (f.acto) r.push(textoActo(f.acto));
  if (f.maq) r.push('Máquina ' + f.maq);
  if (f.gt) r.push('Guardia ' + f.gt.toLowerCase());
  if (f.asis && f.asis !== 'todas') r.push(f.asis === 'llamado' ? 'Solo asistencia al llamado' : 'Solo asistencia en cuartel');
  if (f.rentado) r.push('Con conductor rentado');
  return r;
}
const deVuelta: Partial<Record<FiltroPropio, string>> = { acto: 'Todos los actos', maq: 'Todas las máquinas', asis: 'Asistencia al llamado y en cuartel', gt: 'Guardias diurnas y nocturnas', rentado: 'Sin conductor rentado' };

// ───────── De la definición al contenido ─────────
/** Filtros de un bloque: los del informe con sus excepciones. */
function filtrosBloque(d: DefInforme, b: BloqueDato | null): FiltrosInforme {
  const f = { ...d.filtros }, p = b?.filtros ?? {};
  if (p.acto != null) f.acto = p.acto; if (p.maq != null) f.maq = p.maq; if (p.gt != null) f.gt = p.gt;
  if (p.asis != null) f.asis = p.asis as ModoAsistencia; if (p.gran != null) f.gran = p.gran as Granularidad; if (p.rentado != null) f.rentado = p.rentado === 'si';
  return f;
}
const memoria = new WeakMap<DatosStats, { entradas: Map<string, Entrada>; contenidos: Map<string, Contenido> }>();
const guardar = <T,>(m: Map<string, T>, k: string, v: T, tope: number): T => { if (m.size >= tope) m.delete(m.keys().next().value!); m.set(k, v); return v; };
function cache(d: DatosStats) { let m = memoria.get(d); if (!m) memoria.set(d, m = { entradas: new Map(), contenidos: new Map() }); return m; }
function entrada(datos: DatosStats, p: Periodo, fi: FiltrosInforme, hoy: string, fijos: Partial<Filtros> = {}): Entrada {
  const f: Filtros = { ...FILTROS_INICIALES, ...fechasPeriodo(p, hoy), pruebas: fi.pruebas, origen: fi.origen, acto: fi.acto.startsWith('a:') ? fi.acto.slice(2) : '', maq: fi.maq, gt: fi.gt, asis: fi.asis, rentado: fi.rentado, gran: fi.gran, ...fijos };
  const fam = fi.acto.startsWith('f:') ? fi.acto.slice(2) : '', k = JSON.stringify([f, fam, hoy]), m = cache(datos).entradas, ya = m.get(k);
  if (ya) return ya;
  const F = filtrar(datos, f); if (fam) F.partes = F.partes.filter((x) => x.fam === fam);
  return guardar(m, k, { datos, F, f, ctx: { datos, f: hastaHoy(datos, f, hoy), hoy }, hoy }, 40);
}
/** Fechas que cubre un período con datos: los límites abiertos toman la primera fecha con registros y hoy. */
function rango(x: Entrada): { desde: string; hasta: string } {
  const fs = [...x.datos.partes, ...x.datos.guardias].map((y) => y.f).filter(Boolean).sort(), desde = x.f.desde || fs[0] || x.hoy, hasta = x.ctx.f.hasta || x.hoy;
  return { desde, hasta: hasta < desde ? desde : hasta };
}
export interface SeccionTexto { id: string; tipo: 'texto'; titulo: string; texto: string; pagina?: boolean }
export interface SeccionDato { id: string; tipo: 'dato'; /** Número de la sección en el informe. */ n: number; titulo: string; /** Período y filtros propios, si los tiene. */ aparte: string; forma: Forma; c: Contenido; pagina?: boolean }
export type Seccion = SeccionTexto | SeccionDato;
export interface Informe { titulo: string; fecha: string; firmas: string[]; desde: string; hasta: string; periodo: string; filtros: string[]; secciones: Seccion[] }

export function contenidoDe(def: DefInforme, b: BloqueDato, datos: DatosStats, hoy: string): Contenido {
  const e = estadistica(b.dato); if (!e) return { vacio: 'Esta estadística ya no existe.' };
  const p = b.periodo ?? def.periodo, f = filtrosBloque(def, b), k = JSON.stringify([b.dato, b.op, p, f, hoy]), m = cache(datos).contenidos, ya = m.get(k);
  if (ya) return ya;
  try { return guardar(m, k, e.generar(entrada(datos, p, f, hoy, e.fijos), b.op), 300); }
  catch (err) { console.error(err); return { vacio: 'No se pudo calcular esta estadística.' }; }
}
/** Arma el informe completo, listo para dibujar en PDF, en Excel o en pantalla. */
export function prepararInforme(def: DefInforme, datos: DatosStats, hoy: string, fechaHoy: string): Informe {
  const g = rango(entrada(datos, def.periodo, def.filtros, hoy)); let n = 0;
  return {
    titulo: def.titulo.trim() || 'Informe de Estadísticas', fecha: def.fecha.trim() || fechaHoy, firmas: def.firmas.map((x) => x.trim()).filter(Boolean), ...g,
    periodo: `Período: ${fFecha(g.desde)} al ${fFecha(g.hasta)}`, filtros: textoFiltros(def.filtros),
    secciones: def.bloques.flatMap((b): Seccion[] => {
      if (b.tipo === 'texto') return b.titulo.trim() || b.texto.trim() ? [{ id: b.id, tipo: 'texto', titulo: b.titulo.trim(), texto: b.texto.trim(), pagina: b.pagina }] : [];
      const aparte: string[] = [];
      if (b.periodo) { const r = rango(entrada(datos, b.periodo, filtrosBloque(def, b), hoy)); aparte.push(`Período propio: ${fFecha(r.desde)} al ${fFecha(r.hasta)}`); }
      (Object.keys(b.filtros) as FiltroPropio[]).forEach((k) => {
        const v = b.filtros[k]!; if (k === 'gran' || String(def.filtros[k] === true ? 'si' : def.filtros[k] === false ? 'no' : def.filtros[k]) === v) return;
        aparte.push(textoFiltros({ [k]: k === 'rentado' ? v === 'si' : v })[0] ?? deVuelta[k] ?? '');
      });
      return [{ id: b.id, tipo: 'dato', n: ++n, titulo: tituloDe(b), aparte: aparte.filter(Boolean).join(' · '), forma: b.forma, c: contenidoDe(def, b, datos, hoy), pagina: b.pagina }];
    }),
  };
}
// ───────── Validación ─────────
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const cad = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
function leerPeriodo(v: unknown): Periodo | null {
  const o = obj(v), k = typeof o?.k === 'string' ? o.k : '';
  if (RELATIVOS.has(k) || /^y\d{4}$/.test(k)) return { k };
  if (k !== 'fijo') return null;
  const f = (x: unknown) => (typeof x === 'string' && FECHA.test(x) ? x : ''), desde = f(o!.desde), hasta = f(o!.hasta);
  return desde && hasta && hasta < desde ? { k, desde: hasta, hasta: desde } : { k, desde, hasta };
}
const enOps = (k: keyof typeof OPS_FILTRO, v: unknown): v is string => OPS_FILTRO[k].some((o) => o[0] === v);
const esActo = (v: unknown): v is string => v === '' || (typeof v === 'string' && /^[af]:.{1,60}$/.test(v));

export interface Lectura { def: DefInforme; /** Lo que se omitió o cambió al abrirla. */ avisos: string[] }
/** Lee una definición guardada. Devuelve null solo si no es una definición; si algo ya no existe, lo omite y lo informa. */
export function leerDefinicion(crudo: unknown, datos: DatosStats): Lectura | null {
  const o = obj(crudo); if (!o || !Array.isArray(o.bloques)) return null;
  const avisos: string[] = [], version = typeof o.version === 'number' ? o.version : 0;
  if (version > VERSION) avisos.push('Se guardó con una versión más nueva del portal: puede faltar algo. Recarga la página para actualizarlo.');
  const fo = obj(o.filtros) ?? {}, f: FiltrosInforme = { ...FILTROS_INFORME };
  (['pruebas', 'origen', 'maq', 'gt', 'asis', 'gran'] as const).forEach((k) => { if (enOps(k, fo[k])) (f as unknown as Record<string, unknown>)[k] = fo[k]; });
  if (esActo(fo.acto)) f.acto = fo.acto; f.rentado = fo.rentado === true;
  const periodo = leerPeriodo(o.periodo); if (!periodo) avisos.push('El período guardado no es válido: se usa «Este año».');
  const def: DefInforme = { version: 1, titulo: cad(o.titulo, MAX_TITULO), fecha: cad(o.fecha, 80), firmas: Array.isArray(o.firmas) ? o.firmas.filter((x): x is string => typeof x === 'string').slice(0, 3).map((x) => x.slice(0, 60)) : [...FIRMAS], periodo: periodo ?? { k: 'anio' }, filtros: f, bloques: [] };
  let perdidas = 0; const sinPersona = new Set<string>(), sinParte = new Set<string>(), cambiadas = new Set<string>();
  o.bloques.slice(0, MAX_BLOQUES).forEach((c) => {
    const b = obj(c); if (!b) { perdidas++; return; }
    const id = nuevoId(def.bloques), pagina = b.pagina === true ? { pagina: true } : {};
    if (b.tipo === 'texto') { def.bloques.push({ id, tipo: 'texto', titulo: cad(b.titulo, MAX_TITULO), texto: cad(b.texto, MAX_TEXTO), ...pagina }); return; }
    const e = b.tipo === 'dato' && typeof b.dato === 'string' ? estadistica(b.dato) : undefined;
    if (!e) { perdidas++; return; }
    const r = bloqueDe(e, id), op = obj(b.op) ?? {}, tit = cad(b.titulo, MAX_TITULO);
    r.titulo = tit; Object.assign(r, pagina);
    if (e.formas.includes(b.forma as Forma)) r.forma = b.forma as Forma; else if (b.forma != null) cambiadas.add(tituloAuto(r));
    e.opciones.forEach((q) => { if (q.k in op) { const v = leerOpcion(q, op[q.k], datos, sinPersona, sinParte); if (v === undefined) cambiadas.add(e.nombre); else r.op[q.k] = v; } });
    const fp = obj(b.filtros) ?? {};
    e.filtros.forEach((k) => { if (k in fp) { if (k === 'acto' ? esActo(fp[k]) : enOps(k, fp[k])) r.filtros[k] = fp[k] as string; else cambiadas.add(e.nombre); } });
    if (b.periodo != null) { const p = leerPeriodo(b.periodo); if (p) r.periodo = p; else cambiadas.add(e.nombre); }
    def.bloques.push(r);
  });
  if (o.bloques.length > MAX_BLOQUES) avisos.push(`Se abrieron los primeros ${MAX_BLOQUES} elementos.`);
  if (perdidas) avisos.push(perdidas === 1 ? 'Se omitió una estadística que ya no existe.' : `Se omitieron ${perdidas} estadísticas que ya no existen.`);
  if (sinPersona.size) avisos.push(sinPersona.size === 1 ? `Se quitó a una persona que ya no está en los datos (clave ${[...sinPersona][0]}).` : `Se quitó a ${sinPersona.size} personas que ya no están en los datos (claves ${[...sinPersona].join(', ')}).`);
  if (sinParte.size) avisos.push(sinParte.size === 1 ? 'Se quitó un parte que ya no está en los datos.' : `Se quitaron ${sinParte.size} partes que ya no están en los datos.`);
  if (cambiadas.size) avisos.push(`Se usaron opciones iniciales en: ${[...cambiadas].join(', ')}.`);
  return { def, avisos };
}
/** Valor válido para la opción, o undefined si no sirve (se usa el inicial). */
function leerOpcion(q: Opcion, v: unknown, d: DatosStats, sinPersona: Set<string>, sinParte: Set<string>): ValorOp | undefined {
  if (q.tipo === 'si') return typeof v === 'boolean' ? v : undefined;
  if (q.tipo === 'lista') return q.ops.some((x) => x[0] === v) ? (v as string) : undefined;
  if (!Array.isArray(v)) return undefined;
  const l = Array.from(new Set(v.map(String)));
  if (q.tipo === 'varios') { const ok = q.ops.map((x) => x[0]).filter((x) => l.includes(x)); return ok.length ? ok : undefined; }
  const ids = q.tipo === 'partes' ? new Set(d.partes.map((p) => String(p.id))) : null;
  return l.filter((x) => { const si = ids ? ids.has(x) : !!d.P[x]; if (!si) (ids ? sinParte : sinPersona).add(x); return si; });
}
/** Lo que se guarda en una plantilla: sin la fecha escrita a mano, que quedaría vieja. */
export const paraPlantilla = (d: DefInforme): Record<string, unknown> => ({ ...d, fecha: '' });

/** Opciones distintas de las iniciales, en pocas palabras, para leer el bloque sin abrirlo. */
export function resumenBloque(b: BloqueDato, datos: DatosStats): string {
  const e = estadistica(b.dato); if (!e) return '';
  const r: string[] = [{ cifras: 'Cifras', grafico: 'Gráfico', tabla: 'Tabla', ambos: 'Gráfico y tabla' }[b.forma]];
  if (b.periodo) r.push(textoPeriodo(b.periodo));
  e.opciones.forEach((q) => {
    const v = b.op[q.k];
    if (q.tipo === 'personas') { const l = lista(v); r.push(!l.length ? 'Falta elegir personas' : l.length <= 2 ? l.map((c) => nombre(datos, c)).join(' y ') : `${l.length} personas`); }
    else if (q.tipo === 'partes') { const l = lista(v); if (l.length) r.push(l.length === 1 ? '1 parte elegido' : `${l.length} partes elegidos`); }
    else if (q.tipo === 'lista' && (v !== q.ini || q.k === 'cuantos') && !(q.k === 'cuantos' && lista(b.op.partes).length)) r.push(q.ops.find((x) => x[0] === v)?.[1] ?? '');
  });
  (Object.keys(b.filtros) as FiltroPropio[]).forEach((k) => { const v = b.filtros[k]!; r.push(k === 'acto' ? (v ? textoActo(v) : 'Todos los actos') : k === 'gran' ? OPS_FILTRO.gran.find((x) => x[0] === v)![1] : textoFiltros({ [k]: k === 'rentado' ? v === 'si' : v })[0] ?? deVuelta[k] ?? ''); });
  return r.filter(Boolean).join(' · ');
}

// ───────── Puntos de partida ─────────
type Pieza = [string, Valores?, Forma?];
const armar = (titulo: string, periodo: string, l: Pieza[]): DefInforme => {
  const d = { ...defVacia({ k: periodo }), titulo };
  l.forEach(([id, op, forma]) => d.bloques.push(bloqueDe(estadistica(id)!, nuevoId(d.bloques), op, forma)));
  return d;
};
export interface PuntoPartida { id: string; nombre: string; texto: string; crear: () => DefInforme }
export const PUNTOS_PARTIDA: PuntoPartida[] = [
  { id: 'mensual', nombre: 'Resumen mensual', texto: 'Mes anterior: partes, actos, máquinas, asistencia y guardias.', crear: () => armar('Resumen mensual de actividades', 'mes-anterior', [
    ['resumen.cifras'], ['resumen.tiempo', {}, 'grafico'], ['actos.ranking', {}, 'grafico'], ['maquinas.comparacion'], ['resumen.cuando'], ['top.ranking', { cuantos: '10' }], ['guardias.cifras'], ['guardias.personas', { cuantos: '10' }]]) },
  { id: 'asistencia', nombre: 'Asistencia y horas', texto: 'Este año: horas hombre, ranking y personas sin asistencia.', crear: () => armar('Informe de asistencia y horas hombre', 'anio', [
    ['horas.cifras'], ['horas.tiempo', {}, 'ambos'], ['horas.personas', { cuantos: '0' }], ['top.ranking'], ['asistencia.categorias'], ['asistencia.sin']]) },
  { id: 'guardias', nombre: 'Guardias', texto: 'Mes anterior: cumplimiento, detalle por persona, listado y noches sin guardia.', crear: () => armar('Informe de guardias', 'mes-anterior', [
    ['guardias.cifras'], ['guardias.dias', {}, 'grafico'], ['guardias.personas'], ['calendario.lista'], ['calendario.noches']]) },
];
