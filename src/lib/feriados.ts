/** Feriados legales de Chile (nacionales), calculados. No incluye los que se decretan por una vez, como elecciones. */
const iso = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10);
const dia = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d)).getUTCDay();

/** Domingo de Pascua (algoritmo gregoriano anónimo): [mes, día]. */
function pascua(a: number): [number, number] {
  const c = a % 19, s = Math.floor(a / 100), r = a % 100, q = Math.floor(s / 4), t = s % 4;
  const g = Math.floor((s - Math.floor((s + 8) / 25) + 1) / 3), h = (19 * c + s - q - g + 15) % 30;
  const l = (32 + 2 * t + 2 * Math.floor(r / 4) - h - (r % 4)) % 7, m = Math.floor((c + 11 * h + 22 * l) / 451);
  const x = h + l - 7 * m + 114;
  return [Math.floor(x / 31), (x % 31) + 1];
}
/** Ley 19.668: martes a jueves pasa al lunes de esa semana; viernes, al lunes siguiente. */
function alLunes(a: number, m: number, d: number): string {
  const w = dia(a, m, d);
  return iso(a, m, w >= 2 && w <= 4 ? d - (w - 1) : w === 5 ? d + 3 : d);
}

const cache = new Map<number, Set<string>>();
export function feriadosDe(a: number): Set<string> {
  const ya = cache.get(a);
  if (ya) return ya;
  const [pm, pd] = pascua(a), r = dia(a, 10, 31);
  const l = [
    iso(a, 1, 1), iso(a, pm, pd - 2), iso(a, pm, pd - 1), iso(a, 5, 1), iso(a, 5, 21),
    iso(a, 6, a % 4 < 2 ? 20 : 21), // Pueblos Indígenas: solsticio de invierno (20 o 21 de junio)
    alLunes(a, 6, 29), iso(a, 7, 16), iso(a, 8, 15), iso(a, 9, 18), iso(a, 9, 19), alLunes(a, 10, 12),
    iso(a, 10, r === 2 ? 27 : r === 3 ? 33 : 31), // Iglesias Evangélicas: martes → viernes anterior; miércoles → viernes siguiente
    iso(a, 11, 1), iso(a, 12, 8), iso(a, 12, 25),
  ];
  if (dia(a, 1, 2) === 1) l.push(iso(a, 1, 2));
  if (dia(a, 9, 17) === 1 || dia(a, 9, 17) === 5) l.push(iso(a, 9, 17));
  if (dia(a, 9, 20) === 5) l.push(iso(a, 9, 20));
  const s = new Set(l);
  cache.set(a, s);
  return s;
}
export const esFeriado = (fecha: string) => feriadosDe(Number(fecha.slice(0, 4))).has(fecha);
