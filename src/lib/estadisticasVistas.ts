/**
 * Composición de las pantallas de Estadísticas. Funciones puras que ordenan
 * lo que ya calculan `estadisticas.ts` y `horasHombre.ts`; no repiten sus reglas.
 */
import {
  aplicarRapido, CAT_ORD, CATS, cubetas, DIAS, FILTROS_INICIALES, fmtDur, FRANJAS, inc, MAQS, nf, opcionesRapido, pct, topN,
  type Bloque, type Cubetas, type DatosStats, type Filtrado, type Filtros, type ItemBarra, type Kpi, type ParteStats,
} from './estadisticas';
import { fFecha, nombreMes } from './fechas';
import { horasPorMes, horasPorPersona, type HorasMes, type HorasParte } from './horasHombre';

/** Etiqueta de una columna del gráfico: texto corto, año (solo donde cambia) y nombre completo para el detalle. */
export interface EtiquetaTiempo { corta: string; anio?: string; larga: string }
const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function etiquetaMes(k: string, primera: boolean): EtiquetaTiempo {
  const m = +k.slice(5, 7), a = k.slice(0, 4), n = nombreMes(m);
  return { corta: n.slice(0, 3), anio: primera || m === 1 ? a : undefined, larga: `${may(n)} ${a}` };
}
export function etiquetasDe(bk: Cubetas): EtiquetaTiempo[] {
  return bk.keys.map((k, i) => (bk.gran === 'mes' ? etiquetaMes(k, i === 0) : { corta: bk.labels[i], larga: (bk.gran === 'semana' ? 'Semana del ' : '') + fFecha(k) }));
}
export const TITULO_GRAN: Record<Cubetas['gran'], string> = { mes: 'por mes', semana: 'por semana', dia: 'por día' };

/** Etiquetas de un eje que no es de tiempo (horas del día, días de la semana, tramos). */
export const etiquetasFijas = (l: string[], larga: (t: string, i: number) => string = (t) => t): EtiquetaTiempo[] => l.map((t, i) => ({ corta: t, larga: larga(t, i) }));

// ───────── Período ─────────
/** Estadísticas se abre en el año en curso. */
export const filtrosIniciales = (hoy: string): Filtros => aplicarRapido(FILTROS_INICIALES, 'y' + hoy.slice(0, 4), hoy);
/** Atajos de período: los años con datos y siempre el año en curso, aunque todavía no tenga registros. */
export function atajosPeriodo(d: DatosStats, hoy: string): Array<[string, string]> {
  const anio = hoy.slice(0, 4), anios = d.anios.includes(anio) ? d.anios : [...d.anios, anio].sort();
  return [...opcionesRapido({ ...d, anios }), ['365', 'Últimos 12 meses']];
}
/** Los mismos filtros con «hasta» no más allá de hoy (o de la última fecha con datos), para promedios, noches faltantes y PDF. */
export function hastaHoy(d: DatosStats, f: Filtros, hoy: string): Filtros {
  if (!f.hasta) return f;
  const ult = [...d.partes, ...d.guardias].reduce((m, x) => (x.f > m ? x.f : m), hoy);
  const hasta = f.hasta < ult ? f.hasta : ult;
  return { ...f, hasta: hasta < f.desde ? f.desde : hasta };
}

/** Período efectivo de lo que se está mirando (los límites abiertos toman la primera y la última fecha con datos). */
export function rangoVisible(F: Filtrado, f: Filtros, hoy: string): { desde: string; hasta: string } | null {
  const fs = [...F.partes, ...F.guardias].map((x) => x.f).filter(Boolean).sort();
  if (!fs.length && !(f.desde || f.hasta)) return null;
  const hasta = f.hasta || fs[fs.length - 1] || hoy;
  return { desde: f.desde || fs[0] || hasta, hasta: hasta > hoy && f.hasta ? hoy : hasta };
}

export interface DatosResumen {
  partes: number; porSemana: number; asistencias: number; porParte: number; salidas: number; personas: number;
  nocturnas: number; diurnas: number; guardias: number; duracion: string; conDuracion: number;
  diaTop: [string, number] | null; actos: Array<[string, number]>; maquinas: Array<[string, number]>; categorias: Array<{ c: string; t: string; n: number }>;
  calor: number[][]; sinHora: number;
}
export function datosResumen(F: Filtrado): DatosResumen {
  const P = F.partes, G = F.guardias;
  const asistencias = P.reduce((s, p) => s + p.na, 0), durs = P.flatMap((p) => (p.dur == null ? [] : [p.dur]));
  const fs = P.map((p) => p.f).sort(), dias = fs.length ? (Date.parse(fs[fs.length - 1]) - Date.parse(fs[0])) / 864e5 + 1 : 7;
  const pers = new Set<string>(), actos = new Map<string, number>(), maq = new Map<string, number>(), cat = new Map<string, number>(), porDia = new Map<string, number>();
  const calor = DIAS.map(() => FRANJAS.map(() => 0)); let sinHora = 0;
  P.forEach((p) => {
    inc(actos, p.acto); inc(porDia, p.f); p.mq.forEach((q) => inc(maq, q)); p.as.forEach((a) => { pers.add(a[0]); inc(cat, a[1]); });
    if (p.h == null || p.dow == null) sinHora++; else calor[p.dow][FRANJAS.findIndex((x) => p.h! >= x[1] && p.h! < x[2])]++;
  });
  const nocturnas = G.filter((g) => g.t === 'Nocturna').length;
  return {
    partes: P.length, porSemana: P.length / (dias / 7), asistencias, porParte: P.length ? asistencias / P.length : 0, salidas: P.reduce((s, p) => s + p.nm, 0), personas: pers.size,
    guardias: G.length, nocturnas, diurnas: G.length - nocturnas, duracion: fmtDur(durs.length ? durs.reduce((s, x) => s + x, 0) / durs.length : 0), conDuracion: durs.length,
    diaTop: topN(porDia, 1)[0] ?? null, actos: topN(actos, 6), maquinas: MAQS.map((q): [string, number] => [q, maq.get(q) || 0]),
    categorias: CAT_ORD.map((c) => ({ c, t: CATS[c], n: cat.get(c) || 0 })), calor, sinHora,
  };
}
/** Partes por período y promedio de asistentes, en las mismas cubetas. */
export function partesEnTiempo(F: Filtrado, gran: Filtros['gran']): { bk: Cubetas; partes: number[]; promedio: number[] } {
  const bk = cubetas(F, gran), n = bk.keys.map(() => 0), a = bk.keys.map(() => 0);
  F.partes.forEach((p) => { const k = bk.keyOf(p.f), i = k == null ? undefined : bk.idx[k]; if (i != null) { n[i]++; a[i] += p.na; } });
  return { bk, partes: n, promedio: n.map((x, i) => (x ? a[i] / x : 0)) };
}

/** Qué tan concentradas están las horas: mediana por parte y peso de los 10 partes mayores (`H` ya viene de más a menos). */
export function concentracion(H: HorasParte[]): { mediana: number; top: number; pctTop: number } {
  if (!H.length) return { mediana: 0, top: 0, pctTop: 0 };
  const n = H.length, mediana = n % 2 ? H[(n - 1) / 2].total : (H[n / 2 - 1].total + H[n / 2].total) / 2;
  const top = Math.min(10, n), tot = H.reduce((s, h) => s + h.total, 0);
  return { mediana, top, pctTop: pct(H.slice(0, top).reduce((s, h) => s + h.total, 0), tot) };
}
/** Por qué un parte no suma horas. */
export function motivoSinHoras(p: ParteStats): string {
  if (!p.hi && !p.ht) return 'Sin hora de inicio ni de término';
  if (!p.hi) return 'Sin hora de inicio';
  if (!p.ht) return 'Sin hora de término';
  return p.hi.slice(0, 5) === p.ht.slice(0, 5) ? 'Inicio y término a la misma hora' : 'Duración de más de 12 horas';
}

export interface HorasDePersona {
  total: number; llamado: number; cuartel: number; partes: number;
  /** Todos los meses en que la Compañía sumó horas en el período, también aquellos en que esta persona no asistió. */
  meses: HorasMes[];
  puesto: number | null; de: number; promedio: number; promedioCat: number; categoria: string; mejor: HorasMes | null;
}
/** Horas de una persona en el período y su lugar entre quienes sumaron horas. Los empates comparten puesto. */
export function horasDePersona(F: Filtrado, d: DatosStats, clave: string): HorasDePersona {
  const todas = horasPorPersona(F.partes, d), yo = todas.find((x) => x.c === clave);
  const suyos = new Map(horasPorMes(F.partes, clave).map((m) => [m.mes, m]));
  const meses = horasPorMes(F.partes).map((m) => suyos.get(m.mes) ?? { mes: m.mes, total: 0, llamado: 0, cuartel: 0, partes: 0 });
  const cat = d.P[clave]?.cat || yo?.cat || '', enCat = todas.filter((x) => x.cat === cat);
  const prom = (l: typeof todas) => (l.length ? l.reduce((s, x) => s + x.total, 0) / l.length : 0);
  const mejor = meses.reduce<HorasMes | null>((a, m) => (m.total > (a?.total ?? 0) ? m : a), null);
  return {
    total: yo?.total ?? 0, llamado: yo?.llamado ?? 0, cuartel: yo?.cuartel ?? 0, partes: yo?.partes ?? 0, meses, mejor,
    puesto: yo ? 1 + todas.filter((x) => x.total > yo.total).length : null, de: todas.length, promedio: prom(todas), promedioCat: prom(enCat), categoria: CATS[cat] || cat,
  };
}
/** «23 %» con un decimal como máximo. */
export function txtPct(a: number, b: number): string {
  const p = pct(a, b);
  // Con una parte mínima en el resto, 99,7 % no se redondea a 100 %.
  if (p >= 99 && p < 100) return nf(Math.min(99.9, Math.round(p * 10) / 10)) + ' %';
  return nf(p, p < 10 ? 1 : 0) + ' %';
}

// ───────── Lectura de los bloques de `estadisticas.ts` ─────────
type De<T extends Bloque['tipo']> = Extract<Bloque, { tipo: T }>;
/** Porcentajes con espacio («28 %»), como en el resto de las pantallas. */
const conEspacio = (t?: string) => t?.replace(/(\d)%/g, '$1 %');
/**
 * Busca por su título lo que calcula cada sección (`sActos`, `sGuardias`…) para componerlo de otra forma en pantalla.
 * Los números salen siempre de ahí. Si un título no existe es un error de programación, no un dato vacío.
 */
export function leerBloques(bloques: Bloque[]) {
  const kpis = new Map<string, Kpi>(), tarjetas = new Map<string, De<'tarjeta'>>();
  const andar = (l: Bloque[]) => l.forEach((b) => {
    if (b.tipo === 'kpis') b.items.forEach((k) => kpis.set(k.etiqueta, { ...k, texto: conEspacio(k.texto)!, detalle: conEspacio(k.detalle) }));
    else if (b.tipo === 'fila') andar(b.hijos);
    else if (b.tipo === 'tarjeta') tarjetas.set(b.titulo, b);
  });
  andar(bloques);
  const tarjeta = (titulo: string) => { const t = tarjetas.get(titulo); if (!t) throw new Error(`No existe el bloque «${titulo}»`); return t; };
  return {
    vacio: bloques.find((b): b is De<'vacio'> => b.tipo === 'vacio') ?? null,
    hay: (titulo: string) => tarjetas.has(titulo),
    kpi: (etiqueta: string) => { const k = kpis.get(etiqueta); if (!k) throw new Error(`No existe el dato «${etiqueta}»`); return k; },
    /** Todos los hijos de un tipo dentro de una tarjeta (vacío si no trae ninguno). */
    de: <T extends Bloque['tipo']>(titulo: string, tipo: T) => tarjeta(titulo).hijos.filter((h): h is De<T> => h.tipo === tipo),
  };
}
export type LecturaBloques = ReturnType<typeof leerBloques>;

/** Un elemento de los rankings de `estadisticas.ts` («Nombre (clave)», «12 · 5%») separado para mostrarlo en columnas. */
export interface FilaPuesto { nombre: string; clave: string | null; v: number; valor: string; extra: string; detalle: string }
export function leerPuesto(i: ItemBarra): FilaPuesto {
  const m = /^(.*) \(([^()]+)\)$/.exec(i.label), [valor, ...extra] = (conEspacio(i.txt) ?? nf(i.v)).split(' · ');
  return { nombre: m ? m[1] : i.label, clave: m ? m[2] : null, v: i.v, valor, extra: extra.join(' · '), detalle: (i.tip ?? '').split(' · ').slice(1).join(' · ') };
}
