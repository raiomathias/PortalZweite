/** Pizarra de la guardia nocturna: camas, textos y traspaso al libro de guardia. Datos en `sql/pizarra_guardia.sql`. */
import type { CamaPizarra, NochePizarra, Persona, PersonaTurno } from '@/api/types';
import { nombreCorto } from './formato';

/** Camas de cada pieza, con la numeración de la pizarra física. */
export const PIEZAS_PIZARRA: ReadonlyArray<{ pieza: string; camas: readonly number[] }> = [
  { pieza: '1', camas: [1, 2, 3, 4] }, { pieza: '2', camas: [5, 6, 7, 8] }, { pieza: '3', camas: [9, 10, 11] },
];
export const CAMAS_PIZARRA = PIEZAS_PIZARRA.flatMap((p) => p.camas);
export const piezaDeCama = (cama: number | string): string => PIEZAS_PIZARRA.find((p) => p.camas.includes(Number(cama)))?.pieza ?? '';
/** Camas que se ofrecen en una guardia nocturna: las de la pieza elegida, o todas. */
export const camasDePieza = (pieza: string): string[] => (PIEZAS_PIZARRA.find((p) => p.pieza === pieza)?.camas ?? CAMAS_PIZARRA).map(String);

export const CARROS = ['B-2', 'H-2', 'HX-2'] as const;
export const LLAMADOS = ['Incendio', 'Rescate', 'Mat-Pel', 'Gas', 'Otros'] as const;
const TODOS: readonly string[] = LLAMADOS;
export const saleATodo = (l: readonly string[]) => TODOS.every((x) => l.includes(x));
/** «Todos los llamados», «Incendio, Gas»… en el orden de siempre y al final los agregados a mano. */
export function textoLlamados(l: readonly string[]): string {
  const extra = l.filter((x) => !TODOS.includes(x));
  return [...(saleATodo(l) ? ['Todos los llamados'] : TODOS.filter((x) => l.includes(x))), ...extra].join(', ');
}
export const asignado = (c: CamaPizarra) => c.carros.length > 0 && c.llamados.length > 0;

/** Nombre y apellido. El directorio escribe «Vargas A. Agustín S.»; si está en la Orden del Día, se usa como sale ahí. */
export function nombreApellido(nombre: string, clave?: string | null, turno: readonly PersonaTurno[] = []): string {
  const od = clave ? turno.find((p) => p.clave === clave) : undefined;
  const m = /^(.+?)\s+\p{L}\.\s+(.+?)(?:\s+\p{L}\.)?$/u.exec((od?.nombre ?? nombre).trim());
  if (od) return od.nombre.replace(/\s+\p{L}\.$/u, '');
  return m ? `${m[2]} ${m[1]}` : nombreCorto(nombre);
}
export function textoEstado(c: CamaPizarra, turno: readonly PersonaTurno[] = []): string {
  if (c.estado === 'turno') return 'Turno';
  if (c.estado === 'apoyo') return 'Apoyo';
  return `Reemplaza a ${nombreApellido(c.reemplaza_nombre ?? c.reemplaza ?? '', c.reemplaza, turno)}`;
}

export interface DeLaPizarra { persona: Persona; pieza: string; cama: string; deTurno: boolean; nota: string }
/** Anotados de esa noche → jefe e integrantes del libro. El responsable queda de jefe; quien conduce lo elige el jefe. */
export function prellenarGuardia(n: NochePizarra, porClave: ReadonlyMap<string, Persona>): { jefe: DeLaPizarra | null; integrantes: DeLaPizarra[] } {
  let jefe: DeLaPizarra | null = null;
  const integrantes: DeLaPizarra[] = [];
  for (const c of n.personas) {
    const p: DeLaPizarra = {
      persona: porClave.get(c.clave) ?? { clave: c.clave, nombre: c.nombre }, pieza: piezaDeCama(c.cama), cama: String(c.cama),
      deTurno: c.estado !== 'apoyo', nota: c.estado === 'reemplazo' ? textoEstado(c) : '',
    };
    if (c.clave === n.responsable_clave) jefe = p; else integrantes.push(p);
  }
  return { jefe, integrantes };
}
