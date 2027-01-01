import type { MenuAdmin, PermisoRol, Rol } from '@/api/types';

/** Texto de cada permiso, en el orden en que se muestran. */
export const PERMISOS_ROL: Array<{ p: PermisoRol; titulo: string; detalle: string }> = [
  { p: 'preselecciones', titulo: 'Preseleccionar asistencia', detalle: 'Crear preselecciones (capacitaciones y otras actividades) y editar o borrar las propias.' },
  { p: 'preselecciones_todas', titulo: 'Gestionar todas las preselecciones', detalle: 'Editar o borrar también las que crearon otras personas.' },
  { p: 'emergencias', titulo: 'Ver partes', detalle: 'Sección Partes del panel, solo lectura.' },
  { p: 'emergencias_editar', titulo: 'Editar partes', detalle: 'Corregir partes y quitar a un preseleccionado de un parte. Incluye ver partes.' },
  { p: 'guardias', titulo: 'Guardias', detalle: 'Sección Guardias del panel: ver y editar guardias y turnos.' },
  { p: 'estadisticas', titulo: 'Ver Estadísticas', detalle: 'Sección Estadísticas del panel y fichas del personal.' },
  { p: 'auditoria', titulo: 'Ver el historial de cambios', detalle: 'Quién creó, editó o eliminó algo.' },
  { p: 'tarjeta_cia', titulo: 'Tarjeta «La Segunda en el año»', detalle: 'Resumen anual de la compañía en Inicio (diciembre y enero).' },
];
const ADMIN = 'Administrador de sistema';

/** Qué puede hacer cada tipo de usuario en Inventario, según `permisos_rol` en la base (no se edita desde el portal). */
const INVENTARIO: Record<string, string> = {
  Aspirante: 'Ver el material y su historial',
  Voluntario: 'Ver y editar material, y registrar bitácora',
  'Encargado de material menor': 'Ver, editar, agregar, mover y eliminar material, y registrar bitácora',
  Oficial: 'Ver, editar, agregar, mover y eliminar material, registrar bitácora y habilitar conductores',
  [ADMIN]: 'Todo',
};

export interface Acceso { p: PermisoRol; titulo: string; /** De dónde viene. Con más de una razón, quitar una no lo quita. */ porque: string[] }
export interface Accesos { admin: boolean; inventario: string; panel: Acceso[] }
interface Persona { usuario: string; permisos: string }
/** Cargo vigente que da permisos (Oficial o Ayudante). */
export interface CargoVigente { clave: string; nombre: string; da: 'Oficial' | 'Ayudante' }

/** Todo lo que puede hacer una persona y por qué: se suman el tipo de usuario, los accesos extra, los grupos y el cargo. */
export function accesosDe(u: Persona, extras: readonly MenuAdmin[], roles: readonly Rol[], cargo?: CargoVigente | null): Accesos {
  const admin = u.permisos === ADMIN;
  const razones = new Map<PermisoRol, string[]>();
  const sumar = (p: PermisoRol, r: string) => { const l = razones.get(p) ?? []; if (!l.includes(r)) razones.set(p, [...l, r]); };
  if (admin) PERMISOS_ROL.forEach((x) => sumar(x.p, ADMIN));
  else {
    extras.forEach((m) => { if (PERMISOS_ROL.some((x) => x.p === m)) sumar(m as PermisoRol, 'Acceso extra'); });
    roles.forEach((r) => {
      const deCargo = cargo && cargo.da.toLowerCase() === r.rol;
      if (r.personas.includes(u.usuario)) r.permisos.forEach((p) => sumar(p, `Grupo ${r.nombre}`));
      if (deCargo || r.por_cargo?.includes(u.usuario)) r.permisos.forEach((p) => sumar(p, cargo && deCargo ? `Cargo ${cargo.nombre} (${cargo.clave})` : `Cargo de ${r.nombre}`));
    });
  }
  // Editar incluye ver, y gestionar todas incluye las propias.
  const incluido = (p: PermisoRol) => (p === 'emergencias' && razones.has('emergencias_editar')) || (p === 'preselecciones' && razones.has('preselecciones_todas'));
  const tipo = cargo?.da === 'Oficial' && !admin ? 'Oficial' : u.permisos;
  return { admin, inventario: INVENTARIO[tipo] ?? 'Según su tipo de usuario', panel: PERMISOS_ROL.filter((x) => razones.has(x.p) && !incluido(x.p)).map((x) => ({ p: x.p, titulo: x.titulo, porque: razones.get(x.p)! })) };
}

const SECCION: Partial<Record<PermisoRol, string>> = { emergencias: 'Partes', emergencias_editar: 'Partes', preselecciones: 'Preselecciones', preselecciones_todas: 'Preselecciones', guardias: 'Guardias', estadisticas: 'Estadísticas', auditoria: 'Historial' };
/** Secciones del panel que puede abrir, para la lista: «Partes, Guardias». */
export const seccionesDe = (a: Accesos): string => (a.admin ? 'Todo' : [...new Set(a.panel.flatMap((x) => SECCION[x.p] ?? []))].join(', '));

/** Contraseña aleatoria que nadie conoce: la cuenta queda cerrada hasta que la persona cree la suya con la invitación. */
export const contrasenaAleatoria = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
