/**
 * Horas hombre: duración del parte (hora de inicio → hora de término) por cada asistente.
 * No usa la «hora de cierre», que es cuando se envió el parte. Todo se calcula en minutos y se redondea solo al mostrar.
 * Los partes sin duración válida (sin hora de término, o con más de 12 h) no suman y se informan aparte.
 */
import { cubetas, nombre, type Cubetas, type DatosStats, type Filtrado, type ParteStats } from './estadisticas';

/** Minutos hombre: total y su desglose entre quienes fueron al llamado y quienes cubrieron cuartel. */
export interface Horas { total: number; llamado: number; cuartel: number }
export interface HorasParte extends Horas { id: number; c: string; f: string; acto: string; d: string; /** Duración en minutos. */ dur: number; na: number }
export interface HorasPersona extends Horas { c: string; n: string; cat: string; partes: number }
/** Mes «aaaa-mm» con sus minutos hombre y los partes que los suman. */
export interface HorasMes extends Horas { mes: string; partes: number }
export interface ResumenHoras extends Horas {
  /** Partes que suman horas y partes sin duración válida. */
  conHoras: number; sinHoras: ParteStats[];
  personas: number;
}

const cero = (): Horas => ({ total: 0, llamado: 0, cuartel: 0 });
const sumar = (h: Horas, min: number, cuartel: boolean) => { h.total += min; if (cuartel) h.cuartel += min; else h.llamado += min; };

/** Horas hombre de un parte, o null si no tiene duración válida. */
export function horasDeParte(p: ParteStats): Horas | null {
  if (p.dur == null) return null;
  return { total: p.dur * p.na, llamado: p.dur * (p.na - p.cu.length), cuartel: p.dur * p.cu.length };
}
export function resumenHoras(P: ParteStats[]): ResumenHoras {
  const r = cero(), sinHoras: ParteStats[] = [], personas = new Set<string>(); let conHoras = 0;
  P.forEach((p) => {
    const h = horasDeParte(p);
    if (!h) { sinHoras.push(p); return; }
    conHoras++; r.total += h.total; r.llamado += h.llamado; r.cuartel += h.cuartel;
    p.as.forEach((a) => personas.add(a[0]));
  });
  return { ...r, conHoras, sinHoras, personas: personas.size };
}
/** Cada parte con duración válida, de más a menos horas hombre. */
export function horasPorParte(P: ParteStats[]): HorasParte[] {
  return P.flatMap((p) => { const h = horasDeParte(p); return h ? [{ ...h, id: p.id, c: p.c, f: p.f, acto: p.acto, d: p.d || '', dur: p.dur as number, na: p.na }] : []; })
    .sort((a, b) => b.total - a.total || b.f.localeCompare(a.f));
}
/** Horas de cada persona, de más a menos. Con `cat`, solo lo que asistió en esa categoría. */
export function horasPorPersona(P: ParteStats[], d: DatosStats, cat?: string | null): HorasPersona[] {
  const m = new Map<string, HorasPersona>();
  P.forEach((p) => {
    if (p.dur == null) return;
    const cu = new Set(p.cu), dur = p.dur;
    p.as.forEach(([c, k]) => {
      if (cat && k !== cat) return;
      let o = m.get(c);
      if (!o) { o = { ...cero(), c, n: nombre(d, c), cat: d.P[c]?.cat || k, partes: 0 }; m.set(c, o); }
      o.partes++; sumar(o, dur, cu.has(c));
    });
  });
  return Array.from(m.values()).sort((a, b) => b.total - a.total || a.n.localeCompare(b.n, 'es'));
}
/** Horas por mes calendario, sin saltarse los meses vacíos del rango. Con `clave`, solo las de esa persona. */
export function horasPorMes(P: ParteStats[], clave?: string): HorasMes[] {
  const m = new Map<string, HorasMes>();
  P.forEach((p) => {
    if (p.dur == null || !p.f || (clave && !p.as.some((a) => a[0] === clave))) return;
    const mes = p.f.slice(0, 7); let o = m.get(mes);
    if (!o) { o = { ...cero(), mes, partes: 0 }; m.set(mes, o); }
    o.partes++;
    if (clave) sumar(o, p.dur, p.cu.includes(clave));
    else { const h = horasDeParte(p) as Horas; o.total += h.total; o.llamado += h.llamado; o.cuartel += h.cuartel; }
  });
  const ks = Array.from(m.keys()).sort(), out: HorasMes[] = [];
  if (!ks.length) return out;
  for (let k = ks[0]; k <= ks[ks.length - 1]; k = siguiente(k)) out.push(m.get(k) ?? { ...cero(), mes: k, partes: 0 });
  return out;
}
function siguiente(mes: string): string {
  const [a, n] = mes.split('-').map(Number);
  return n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, '0')}`;
}
/** Horas en las mismas cubetas (día, semana o mes) que los demás gráficos de Estadísticas. */
export function horasEnTiempo(F: Filtrado, gran: Parameters<typeof cubetas>[1]): { bk: Cubetas; v: Horas[] } {
  const bk = cubetas(F, gran), v = bk.keys.map(cero);
  F.partes.forEach((p) => {
    const h = horasDeParte(p), k = p.f ? bk.keyOf(p.f) : null, i = k == null ? undefined : bk.idx[k];
    if (!h || i == null) return;
    v[i].total += h.total; v[i].llamado += h.llamado; v[i].cuartel += h.cuartel;
  });
  return { bk, v };
}
/** Minutos → horas con un decimal como máximo (para gráficos y tablas). */
export const enHoras = (min: number): number => Math.round(min / 6) / 10;
/** «1.234 h»; bajo 10 h, con un decimal: «7,5 h». */
export function txtHoras(min: number): string {
  const h = min / 60;
  return h.toLocaleString('es-CL', { maximumFractionDigits: h < 10 ? 1 : 0 }) + ' h';
}
