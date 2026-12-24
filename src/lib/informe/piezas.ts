/** Piezas con que el catálogo arma el contenido de cada estadística a partir de lo que ya calculan `estadisticas.ts` y compañía. */
import { CATS, nf, pct, type Bloque, type ColTabla, type Cubetas, type Kpi } from '../estadisticas';
import { etiquetasDe, leerBloques, txtPct, type EtiquetaTiempo, type LecturaBloques } from '../estadisticasVistas';
import { enHoras, txtHoras } from '../horasHombre';
import type { BarraInf, Celda, CifraInf, Col, Contenido, Entrada, FilaInf, Grafico, SerieInf, TablaInf, TipoCol, ValorOp, Valores } from './tipos';

export const lista = (v: ValorOp | undefined): string[] => (Array.isArray(v) ? v : []);
export const txt = (v: ValorOp | undefined): string => (typeof v === 'string' ? v : '');
/** «12,3 asistentes» → 12.3; null si no empieza con un número chileno. */
export function numEs(t: string): number | null {
  const m = /^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|^-?\d+(?:,\d+)?/.exec(t.trim());
  return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null;
}
/** «1 h 12 min» → 72. */
export function minDe(t: string): number | null {
  const m = /^(?:(\d+) h )?(\d+) min$/.exec(t.trim());
  return m ? +(m[1] || 0) * 60 + +m[2] : null;
}

// ───────── Cifras ─────────
/** Un indicador de las secciones, con su valor numérico cuando lo tiene (para Excel). */
export function cifraDe(k: Kpi, t = k.etiqueta): CifraInf {
  const c: CifraInf = { t, txt: k.texto, d: k.detalle || undefined };
  if (k.num != null) return { ...c, n: k.num, tipo: 'num' };
  if (/^[\d.,]+ ?%$/.test(k.texto)) return { ...c, n: numEs(k.texto) ?? undefined, tipo: 'pct' };
  if (minDe(k.texto) != null) return { ...c, n: minDe(k.texto)!, tipo: 'dur' };
  if (/^[\d.]+(,\d+)?$/.test(k.texto)) return { ...c, n: numEs(k.texto) ?? undefined, tipo: 'num' };
  return c;
}
export const cifraHoras = (t: string, min: number, d?: string): CifraInf => ({ t, txt: txtHoras(min), d, n: min, tipo: 'horas' });
export const cifraNum = (t: string, n: number, d?: string): CifraInf => ({ t, txt: nf(n), d, n, tipo: 'num' });
export const elegidas = (c: CifraInf[], o: Valores): Contenido => { const q = lista(o.cuales); return { cifras: q.length ? c.filter((x) => q.includes(x.t)) : c }; };

// ───────── Lectura de secciones (una sola vez por entrada) ─────────
const leidas = new WeakMap<Entrada, Map<string, LecturaBloques>>();
export function leer(x: Entrada, clave: string, bloques: () => Bloque[]): LecturaBloques {
  let m = leidas.get(x); if (!m) leidas.set(x, m = new Map());
  let b = m.get(clave); if (!b) m.set(clave, b = leerBloques(bloques()));
  return b;
}

// ───────── Tablas ─────────
const TIPO_FMT = { fecha: 'fecha', cat: 'texto', pct: 'pct' } as const;
export const col = (k: string, t: string, tipo: TipoCol = 'num', ancho?: number): Col => ({ k, t, tipo, ancho });
export function colsDe(cols: ColTabla[]): Col[] {
  return cols.map((c) => col(c.k, c.t, c.fmt ? TIPO_FMT[c.fmt] : c.k === 'pct' || c.k === 'cumpl' ? 'pct' : c.num ? 'num' : 'texto', c.k === 'n' && !c.num ? 3 : undefined));
}
/** Solo las columnas pedidas de cada fila, con la categoría escrita con su nombre. */
export function filasDe(cols: Col[], filas: Array<Record<string, unknown>>): FilaInf[] {
  return filas.map((f) => Object.fromEntries(cols.map((c) => [c.k, (c.k === 'cat' ? CATS[String(f.cat)] || f.cat : f[c.k]) as Celda])));
}
/** Tabla de `estadisticas.ts` tal como viene. */
export function tablaDe(b: Extract<Bloque, { tipo: 'tabla' }>): TablaInf { const cols = colsDe(b.cols); return { cols, filas: filasDe(cols, b.filas) }; }

/** Puesto de cada valor, de mayor a menor; los empates lo comparten (1, 2, 2, 4). */
export function puestosDe(v: Array<number | null>): Array<number | null> {
  const orden = v.filter((x): x is number => x != null).sort((a, b) => b - a), p = new Map<number, number>();
  orden.forEach((x, i) => { if (!p.has(x)) p.set(x, i + 1); });
  return v.map((x) => (x == null ? null : p.get(x)!));
}
export const cuantos = (o: Valores): number => Number(txt(o.cuantos)) || Infinity;

export interface Listado {
  cols: Col[]; filas: FilaInf[]; /** Columna que ordena: texto de la A a la Z; números y fechas de mayor a menor. Con «+» al final, al revés. */ orden: string; o: Valores;
  /** Columna de desempate. */ luego?: string;
  /** Barras del gráfico (por defecto, sin gráfico). */
  barra?: (f: FilaInf) => Omit<BarraInf, 'puesto'>; leyenda?: string[];
  /** Muestra el N° a la izquierda cuando el orden es numérico. */ puesto?: boolean;
  total?: FilaInf; notas?: string[]; que?: [string, string]; vacio: string;
}
/** Lista ordenada, recortada a «cuántos» y con las columnas elegidas: tabla, y barras si corresponde. */
export function listado(l: Listado): Contenido {
  if (!l.filas.length) return { vacio: l.vacio };
  const inversa = l.orden.endsWith('+'), k = inversa ? l.orden.slice(0, -1) : l.orden, c = l.cols.find((x) => x.k === k), num = !!c && !['texto', 'fecha'].includes(c.tipo);
  const sube = (c?.tipo === 'texto') !== inversa;
  const cmp = (a: Celda, b: Celda) => (a == null || a === '' ? (b == null || b === '' ? 0 : 1) : b == null || b === '' ? -1 : (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es')) * (sube ? 1 : -1));
  const luego = l.luego ?? 'n';
  const todas = l.filas.slice().sort((a, b) => cmp(a[k], b[k]) || String(a[luego] ?? '').localeCompare(String(b[luego] ?? ''), 'es'));
  const filas = todas.slice(0, cuantos(l.o)), conPuesto = !!l.puesto && num && !inversa;
  const ps = conPuesto ? puestosDe(filas.map((f) => f[k] as number | null)) : [];
  const elegir = lista(l.o.cols), cols = (elegir.length ? l.cols.filter((x) => elegir.includes(x.k)) : l.cols);
  const notas = [...(l.notas ?? [])], [uno, varios] = l.que ?? ['persona', 'personas'];
  if (filas.length < todas.length) {
    const corte = filas[filas.length - 1][k], emp = conPuesto ? todas.slice(filas.length).filter((f) => f[k] === corte).length : 0;
    notas.unshift(`Se muestran ${nf(filas.length)} de ${nf(todas.length)} ${varios}${emp ? `; ${nf(emp)} ${emp === 1 ? uno : varios} más con el mismo valor del último lugar` : ''}.`);
  }
  return {
    tabla: { cols: conPuesto ? [col('_p', 'N°', 'num', 0.6), ...cols] : cols, filas: conPuesto ? filas.map((f, i) => ({ ...f, _p: ps[i] })) : filas, total: l.total },
    grafico: l.barra ? { tipo: 'barras', leyenda: l.leyenda, items: filas.map((f, i) => ({ ...l.barra!(f), puesto: ps[i] ?? undefined })) } : undefined,
    notas: notas.length ? notas : undefined,
  };
}

// ───────── Gráficos con su tabla ─────────
interface SerieCruda { n: string; v: Array<number | null> }
const sumar = (v: Array<number | null>) => v.reduce<number>((s, x) => s + (x ?? 0), 0);
/** Columnas por período (o por cualquier eje) y la misma información en tabla. `horas`: los valores vienen en minutos. */
export function enEje(eje: string, etiquetas: EtiquetaTiempo[], series: SerieCruda[], o: { horas?: boolean; lineas?: boolean; multiples?: boolean; juntas?: boolean; sinTotal?: boolean; pct?: boolean; total?: string } = {}): Contenido {
  const tipo: TipoCol = o.horas ? 'horas' : 'num', suma = !o.sinTotal && !o.lineas;
  const totalFila = (i: number) => series.reduce((s, x) => s + (x.v[i] ?? 0), 0), todo = series.reduce((s, x) => s + sumar(x.v), 0);
  const cols = [col('e', eje, 'texto', 2), ...series.map((s, j) => col('s' + j, s.n, tipo)), ...(suma && series.length > 1 ? [col('t', 'Total', tipo)] : []), ...(o.pct ? [col('p', '% del total', 'pct')] : [])];
  const filas = etiquetas.map((e, i): FilaInf => ({ e: e.larga, ...Object.fromEntries(series.map((s, j) => ['s' + j, s.v[i]])), t: totalFila(i), p: Math.round(pct(totalFila(i), todo) * 10) / 10 }));
  const total: FilaInf | undefined = suma ? { e: o.total ?? 'Total', ...Object.fromEntries(series.map((s, j) => ['s' + j, sumar(s.v)])), t: todo, p: todo ? 100 : 0 } : undefined;
  const graf: SerieInf[] = series.map((s) => ({ n: s.n, v: o.horas ? s.v.map((v) => (v == null ? null : enHoras(v))) : s.v }));
  const grafico: Grafico = o.lineas ? { tipo: 'lineas', etiquetas, series: graf } : o.multiples ? { tipo: 'multiples', etiquetas, series: graf }
    : { tipo: 'columnas', etiquetas, series: graf, apilado: series.length > 1 && !o.juntas, fmt: o.horas ? 'horas' : 'num' };
  return { grafico, tabla: { cols, filas, total } };
}
export const enTiempo = (bk: Cubetas, series: SerieCruda[], o?: Parameters<typeof enEje>[3]) => enEje({ mes: 'Mes', semana: 'Semana', dia: 'Día' }[bk.gran], etiquetasDe(bk), series, o);

export function calor(eje: string, filas: string[], cols: string[], M: number[][], notas?: string[]): Contenido {
  const porCol = cols.map((_, j) => M.reduce((s, r) => s + (r[j] || 0), 0));
  return {
    grafico: { tipo: 'calor', filas, cols, M }, notas,
    tabla: {
      cols: [col('e', eje, 'texto', 2), ...cols.map((c, j) => col('c' + j, c)), col('t', 'Total')],
      filas: filas.map((f, i) => ({ e: f, ...Object.fromEntries(cols.map((_, j) => ['c' + j, M[i][j] || 0])), t: M[i].reduce((s, x) => s + x, 0) })),
      total: { e: 'Total', ...Object.fromEntries(porCol.map((v, j) => ['c' + j, v])), t: porCol.reduce((s, x) => s + x, 0) },
    },
  };
}
/** Un total repartido: barras con cantidad y porcentaje. `base`: sobre qué se calcula el porcentaje (por defecto, la suma). */
export function reparto(eje: string, medida: string, items: Array<[string, number]>, base = items.reduce((s, x) => s + x[1], 0), o: { pct?: string; sinTotal?: boolean; notas?: string[] } = {}): Contenido {
  const suma = items.reduce((s, x) => s + x[1], 0);
  return {
    grafico: { tipo: 'barras', items: items.map(([t, v]) => ({ t, v, txt: `${nf(v)} · ${txtPct(v, base)}` })) }, notas: o.notas,
    tabla: { cols: [col('t', eje, 'texto', 3), col('v', medida), col('p', o.pct ?? '% del total', 'pct')], filas: items.map(([t, v]) => ({ t, v, p: Math.round(pct(v, base) * 10) / 10 })), total: o.sinTotal ? undefined : { t: 'Total', v: suma, p: Math.round(pct(suma, base) * 10) / 10 } },
  };
}
