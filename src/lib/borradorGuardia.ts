/** Guardias sin terminar, guardadas en este equipo y separadas por usuario: nadie ve las de otra persona. */
export interface BorradorGuardia<F> { fecha: string; tipo: 'Diurna' | 'Nocturna'; guardado: string; /** Versión de la guardia que se estaba editando; null = nueva. */ version: number | null; form: F }
const clave = (usuario: string) => `pz-borrador-guardia:${usuario}`;
const de = (fecha: string, tipo: string) => `${fecha}|${tipo}`;

function todos<F>(usuario: string): Record<string, BorradorGuardia<F>> {
  try {
    const x = JSON.parse(localStorage.getItem(clave(usuario)) || '{}') as unknown;
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    return Object.fromEntries(Object.entries(x as Record<string, BorradorGuardia<F>>).filter(([k, b]) => b && b.form && typeof b.form === 'object' && k === de(b.fecha, b.tipo)));
  } catch { return {}; }
}
/** False si el equipo no permite guardar. */
function escribir(usuario: string, x: Record<string, unknown>): boolean {
  try { if (Object.keys(x).length) localStorage.setItem(clave(usuario), JSON.stringify(x)); else localStorage.removeItem(clave(usuario)); return true; } catch { return false; }
}
export const borradoresGuardia = <F>(usuario: string): BorradorGuardia<F>[] => Object.values(todos<F>(usuario)).sort((a, b) => b.guardado.localeCompare(a.guardado));
export const leerBorradorGuardia = <F>(usuario: string, fecha: string, tipo: string): BorradorGuardia<F> | null => todos<F>(usuario)[de(fecha, tipo)] ?? null;
export const guardarBorradorGuardia = <F>(usuario: string, b: BorradorGuardia<F>) => escribir(usuario, { ...todos(usuario), [de(b.fecha, b.tipo)]: b });
export function borrarBorradorGuardia(usuario: string, fecha: string, tipo: string) { const x = todos(usuario); delete x[de(fecha, tipo)]; escribir(usuario, x); }
export const borrarBorradoresGuardia = (usuario: string) => { escribir(usuario, {}); };
