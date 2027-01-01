import { plano } from './buscar';

const palabras = (s: string) => plano(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean);

/**
 * Persona del directorio que corresponde a un nombre de la Orden del Día («Agustín Vargas», «Martín Ercoreca B.»).
 * El directorio escribe «Vargas A. Agustín S.»: se comparan las palabras sin importar el orden y, si hay más de una
 * coincidencia, decide la inicial. Null si no calza nadie o si queda la duda: nunca se adivina.
 */
export function personaDeNombre<P extends { nombre: string }>(nombre: string, personas: readonly P[]): P | null {
  const t = palabras(nombre), largas = t.filter((w) => w.length > 1), iniciales = t.filter((w) => w.length === 1);
  if (largas.length < 2) return null;
  let r = personas.filter((p) => { const q = palabras(p.nombre); return largas.every((w) => q.includes(w)); });
  if (r.length > 1 && iniciales.length) r = r.filter((p) => { const q = palabras(p.nombre).filter((w) => !largas.includes(w)); return iniciales.every((i) => q.some((w) => w.startsWith(i))); });
  return r.length === 1 ? r[0] : null;
}
/** Separa los nombres de un turno en personas del directorio (sin repetir) y los que no se pudieron reconocer. */
export function personasDelTurno<P extends { clave: string; nombre: string }>(nombres: readonly string[], personas: readonly P[]): { personas: P[]; sinCalzar: string[] } {
  const m = new Map<string, P>(), sinCalzar: string[] = [];
  for (const n of nombres) { const p = personaDeNombre(n, personas); if (p) m.set(p.clave, p); else if (n.trim()) sinCalzar.push(n.trim()); }
  return { personas: [...m.values()], sinCalzar };
}

/** Quienes comparten pieza y cama en una guardia: clave → nombres de las otras personas. Quien no asistió no cuenta. */
export function camasRepetidas(gente: readonly { clave: string; nombre: string; pieza: string; cama: string; inasistencia: boolean }[]): Map<string, string[]> {
  const unicos = [...new Map(gente.map((g) => [g.clave, g])).values()].filter((g) => g.pieza && g.cama && !g.inasistencia);
  const r = new Map<string, string[]>();
  for (const g of unicos) {
    const otros = unicos.filter((x) => x !== g && x.pieza === g.pieza && x.cama === g.cama).map((x) => x.nombre);
    if (otros.length) r.set(g.clave, otros);
  }
  return r;
}
