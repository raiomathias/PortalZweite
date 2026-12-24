/** Cuentas del calendario propio (fechas aaaa-mm-dd, semana de lunes a domingo). */
import { nombreMes, rangoMes, sumarDias } from './fechas';

export const mesDe = (iso: string) => iso.slice(0, 7);
export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number), t = a * 12 + m - 1 + n;
  return `${String(Math.floor(t / 12)).padStart(4, '0')}-${String((t % 12) + 1).padStart(2, '0')}`;
}
/** Semanas que cubren el mes, con los días vecinos que las completan. */
export function semanas(mes: string): string[][] {
  const { desde, hasta } = rangoMes(mes + '-01'), sem = (new Date(desde + 'T12:00:00Z').getUTCDay() + 6) % 7, r: string[][] = [];
  for (let d = sumarDias(desde, -sem); d <= hasta; d = sumarDias(d, 7)) r.push(Array.from({ length: 7 }, (_, k) => sumarDias(d, k)));
  return r;
}
export const tituloMes = (mes: string) => { const n = nombreMes(+mes.slice(5, 7)); return `${n[0].toUpperCase()}${n.slice(1)} ${mes.slice(0, 4)}`; };
/** El mismo día en otro mes, sin pasarse del último. */
export function mismoDia(iso: string, mes: string): string { const { hasta } = rangoMes(mes + '-01'), d = `${mes}-${iso.slice(8, 10)}`; return d > hasta ? hasta : d; }
/** El mismo día un año antes; el último día de un mes queda en el último de ese mes. */
export function unAnioAntes(iso: string): string {
  const mes = sumarMeses(mesDe(iso), -12), { hasta } = rangoMes(mes + '-01');
  return iso === rangoMes(iso).hasta ? hasta : mismoDia(iso, mes);
}
/** Elección de un rango tocando dos días: el primero lo empieza, el segundo lo cierra en cualquier orden y el tercero empieza otro. */
export function tocarRango(r: { desde: string; hasta: string }, d: string): { desde: string; hasta: string } {
  if (!r.desde || r.hasta) return { desde: d, hasta: '' };
  return d < r.desde ? { desde: d, hasta: r.desde } : { desde: r.desde, hasta: d };
}
/** Si las fechas son un mes completo, ese mes. */
export const mesCompleto = (desde?: string, hasta?: string): string | null => (desde && hasta && desde.endsWith('-01') && rangoMes(desde).hasta === hasta ? mesDe(desde) : null);
