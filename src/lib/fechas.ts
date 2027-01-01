/** Fechas y horas siempre en America/Santiago, formato chileno (dd-mm-aaaa, 24 h). */
export const ZONA = 'America/Santiago';

const partes = (d: Date) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { a: g('year'), m: g('month'), d: g('day'), h: g('hour'), min: g('minute') };
};

/** En modo simulado el reloj queda fijo en el de los datos de ejemplo (27-11-2026 15:42). */
/** Solo en modo mock: reloj fijo; las pruebas pueden moverlo con localStorage «pz-reloj-mock» (ISO). */
const relojMock = () => { try { return localStorage.getItem('pz-reloj-mock'); } catch { return null; } };
const RELOJ_MOCK = import.meta.env?.VITE_MOCK === '1' ? new Date(relojMock() || '2026-11-27T15:42:00-03:00') : null;
export const ahora = (): Date => RELOJ_MOCK ?? new Date();
/** Hoy en Chile como aaaa-mm-dd. */
export function hoyISO(d: Date = ahora()): string { const p = partes(d); return `${p.a}-${p.m}-${p.d}`; }
/** Hora actual en Chile como HH:MM (24 h). */
export function horaActual(d: Date = ahora()): string { const p = partes(d); return `${p.h}:${p.min}`; }

/** aaaa-mm-dd (o timestamp ISO) → dd-mm-aaaa. Devuelve «—» si no hay fecha. */
export function fFecha(iso?: string | null): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}
/** HH:MM[:SS] → HH:MM. */
export function fHora(h?: string | null): string { return h ? h.slice(0, 5) : '—'; }

/** Timestamp ISO con zona → «dd-mm-aaaa a las HH:MM» en hora de Chile. */
export function fFechaHora(ts?: string | null): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  const p = partes(d);
  return `${p.d}-${p.m}-${p.a} a las ${p.h}:${p.min}`;
}

/** dd-mm-aaaa → aaaa-mm-dd, o null si no es una fecha válida. */
export function parseFecha(txt: string): string | null {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(txt.trim());
  if (!m) return null;
  const d = +m[1], mes = +m[2], a = +m[3];
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return `${m[3]}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export const esHora = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

export function sumarDias(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function diasEntre(desdeISO: string, hastaISO: string = hoyISO()): number {
  return Math.round((Date.parse(hastaISO.slice(0, 10) + 'T12:00:00Z') - Date.parse(desdeISO.slice(0, 10) + 'T12:00:00Z')) / 864e5);
}
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = MESES.map((m) => m.slice(0, 3));
export const nombreMes = (n: number) => MESES[n - 1];
/** aaaa-mm-dd → «Viernes 27 de noviembre de 2026». */
export function fFechaLarga(iso: string): string {
  const d = new Date(iso + 'T12:00:00Z');
  const t = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
  return t[0].toUpperCase() + t.slice(1);
}
/** «Jueves 26 de noviembre»: sin año, para fechas recientes. */
export const fFechaDia = (iso: string) => fFechaLarga(iso).replace(/ de \d{4}$/, '');
/** Primer y último día del mes de una fecha ISO. */
export function rangoMes(iso: string = hoyISO()): { desde: string; hasta: string } {
  const [a, m] = iso.split('-').map(Number);
  const fin = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${iso.slice(0, 8)}01`, hasta: `${iso.slice(0, 8)}${String(fin).padStart(2, '0')}` };
}
export function rangoAnio(iso: string = hoyISO()): { desde: string; hasta: string } {
  return { desde: `${iso.slice(0, 4)}-01-01`, hasta: `${iso.slice(0, 4)}-12-31` };
}
