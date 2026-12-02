import type { MenuAdmin, PermisoCargo } from '@/api/types';

export interface DefPermiso { k: PermisoCargo; texto: string; detalle: string; delicado?: boolean }
/** Permisos que se configuran por cargo, agrupados como se muestran. «puede_ver» no aparece: sin él no se puede entrar al portal. */
export const GRUPOS_PERMISOS: Array<{ titulo: string; permisos: DefPermiso[] }> = [
  {
    titulo: 'Material menor (inventario)',
    permisos: [
      { k: 'puede_editar_basico', texto: 'Editar material y fotos', detalle: 'Categoría, marca, cortina, estado, condición y foto.' },
      { k: 'puede_editar_bitacora', texto: 'Registrar bitácora', detalle: 'Uso, lavado, daños, niveles de carga e intervenciones.' },
      { k: 'puede_agregar_eliminar_material', texto: 'Agregar y eliminar material', detalle: 'Altas y bajas de ítems del inventario.' },
      { k: 'puede_cambiar_uid_maquina', texto: 'Mover material entre carros', detalle: 'Cambia el carro y el UID del ítem.' },
    ],
  },
  {
    titulo: 'Material mayor y conductores',
    permisos: [
      { k: 'puede_gestionar_material_mayor', texto: 'Administrar carros', detalle: 'Datos, foto, estado (en servicio, en reparación, fuera de servicio) y bajas.' },
      { k: 'puede_gestionar_conductores', texto: 'Habilitar conductores', detalle: 'Quién puede conducir cada carro.' },
    ],
  },
  {
    titulo: 'Usuarios',
    permisos: [
      { k: 'acceso_panel_usuarios', texto: 'Gestionar usuarios', detalle: 'Crear, editar y eliminar personas (nunca a un Administrador de sistema).', delicado: true },
      { k: 'puede_ver_contrasenas', texto: 'Ver contraseñas', detalle: 'Muestra las contraseñas en la lista de usuarios del inventario.', delicado: true },
    ],
  },
];
export const TODOS_PERMISOS: DefPermiso[] = GRUPOS_PERMISOS.flatMap((g) => g.permisos);
export const TEXTO_PERMISO: Record<string, string> = Object.fromEntries(TODOS_PERMISOS.map((p) => [p.k, p.texto]));

/** Menús del Panel admin que un cargo (o una persona) puede ver en modo lectura. */
export const MENUS_DELEGABLES: Array<[MenuAdmin, string]> = [['estadisticas', 'Estadísticas'], ['emergencias', 'Emergencias'], ['guardias', 'Guardias'], ['auditoria', 'Auditoría']];
export const ETIQUETA_MENU: Record<string, string> = Object.fromEntries(MENUS_DELEGABLES);
