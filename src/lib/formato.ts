/** Formatos es-CL. */
export const fNum = (n: number | string | null | undefined, dec = 0): string => {
  const v = typeof n === 'string' ? Number(n) : n;
  if (v == null || isNaN(v)) return '—';
  return v.toLocaleString('es-CL', { minimumFractionDigits: dec, maximumFractionDigits: dec });
};
export const fPct = (n: number, dec = 1) => `${fNum(n, dec)} %`;
export const plural = (n: number, uno: string, varios: string) => `${fNum(n)} ${n === 1 ? uno : varios}`;

/** Iniciales para el avatar: primer nombre + primer apellido (penúltima palabra si hay tres o más). */
export function iniciales(nombre: string): string {
  const w = nombre.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  const ap = w.length > 2 ? w[w.length - 2] : w[1];
  return (w[0][0] + (ap ? ap[0] : '')).toUpperCase();
}
/** «Nombre Apellido» corto para chips y listas compactas. */
export function nombreCorto(nombre: string): string {
  const w = nombre.trim().split(/\s+/);
  return w.length > 2 ? `${w[0]} ${w[w.length - 2]}` : nombre;
}
/** Tono azul estable por clave, para avatares sin foto. */
export function tonoDe(clave: string): number {
  let s = 0; for (const c of clave) s += c.charCodeAt(0) * 7;
  return 195 + (s % 50);
}
export const CATEGORIAS = { activos: 'Activos', honorarios: 'Honorarios', confederados: 'Canjes', aspirantes: 'Aspirantes' } as const;
export type Categoria = keyof typeof CATEGORIAS;
export const COLOR_CATEGORIA: Record<Categoria, string> = { activos: 'var(--pz-c1)', confederados: 'var(--pz-c2)', aspirantes: 'var(--pz-c3)', honorarios: 'var(--pz-c4)' };
const COLORES_MAQ = ['var(--pz-c1)', 'var(--pz-c2)', 'var(--pz-c3)', 'var(--pz-c4)'];
const MAQ_FIJAS: Record<string, string> = { 'B-2': COLORES_MAQ[0], 'HX-2': COLORES_MAQ[1], 'H-2': COLORES_MAQ[2] };
/** Color fijo por máquina en toda la app. */
export const colorMaquina = (m: string) => MAQ_FIJAS[m] ?? COLORES_MAQ[3];
export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** Descarga un CSV (con BOM para Excel). */
export function descargarCSV(nombre: string, filas: Array<Array<string | number | null | undefined>>) {
  const csv = filas.map((f) => f.map((v) => { const s = v == null ? '' : String(v); return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
