/** Formas de respuesta de las RPC (tomadas de docs/ui-mock/rpc.js y del código actual). */
import type { Categoria } from '@/lib/formato';

export interface Sesion { nombre: string; permisos: string; usuario: string }
export interface PermisosRol {
  puede_ver: boolean; puede_agregar_eliminar_material: boolean; acceso_panel_usuarios: boolean; puede_editar_basico: boolean;
  puede_editar_bitacora: boolean; puede_cambiar_uid_maquina: boolean; puede_ver_contrasenas: boolean;
  /** Nuevos (diciembre 2026); ausentes si el servidor aún no se actualiza. */
  puede_gestionar_material_mayor?: boolean; puede_gestionar_conductores?: boolean; admin_menus?: string[];
}
export type PermisoCargo = 'puede_ver' | 'puede_editar_basico' | 'puede_editar_bitacora' | 'puede_agregar_eliminar_material' | 'puede_cambiar_uid_maquina'
  | 'puede_gestionar_material_mayor' | 'puede_gestionar_conductores' | 'acceso_panel_usuarios' | 'puede_ver_contrasenas';
export interface Cargo {
  rol: string; descripcion: string | null; orden: number; sistema: boolean; admin_menus: MenuAdmin[];
  permisos: Record<PermisoCargo, boolean>; personas: number;
}

// ── Material mayor ──
export type EstadoCarro = 'en_servicio' | 'en_reparacion' | 'fuera_servicio';
export interface CarroBreve { nombre: string; estado: EstadoCarro; estado_motivo: string | null; descripcion: string | null }
export interface Carro {
  nombre: string; activa: boolean; tipo: string | null; descripcion: string | null; marca: string | null; modelo: string | null; anio: number | null;
  patente: string | null; estado: EstadoCarro; estado_motivo: string | null; estado_desde: string | null; estado_por: string | null;
  foto_url: string | null; observaciones: string | null; orden: number; baja_motivo: string | null; baja_fecha: string | null;
  material: { total: number; no_operativos: number; con_carga: number; cargas_vencidas: number; cargas_por_vencer: number };
  conductores: string[];
  salidas: { anio: number; mes: number };
  ultima_salida: { parte_id: number; codigo: string; fecha: string; tipo_acto: string; conductor: string | null } | null;
  km: number | null;
}
export interface CarroDetalle extends Carro {
  compartimentos: Array<{ cortina: string; total: number; no_operativos: number }>;
  habilitados: Array<{ usuario: string; nombre: string; foto_url: string | null; desde: string | null; conducciones_anio: number; ultima_conduccion: string | null }>;
  historial: Array<{ id: number; fecha: string; estado_anterior: string | null; estado: string; motivo: string | null; clave: string | null; nombre: string | null }>;
  ultimas_salidas: Array<{ parte_id: number; codigo: string; fecha: string; tipo_acto: string; direccion: string; conductor: string | null; km_salida: string | null; km_regreso: string | null }>;
}
export interface DatosCarro {
  nombre: string; tipo?: string; descripcion?: string; marca?: string; modelo?: string; anio?: string; patente?: string; observaciones?: string; orden?: string; copiarDe?: string;
}
export interface Conductor {
  usuario: string; nombre: string; foto_url: string | null; categoria: string | null;
  habilitaciones: Array<{ maquina: string; desde: string | null }>; conducciones_anio: number; ultima_conduccion: string | null;
}
export interface ItemInventario {
  uid_inventario: string; nombre: string; maquina: string; categoria: string; subcategoria: string | null;
  marca: string | null; modelo: string | null; numero_serie: string | null; ano_fabricacion: number | string | null; fecha_adquirida: string | null;
  cortina: string | null; posicion: string | null; estado_asignacion: string | null; estado_operativo: string | null; condicion: string | null;
  ubicacion_actual: string | null; requiere_carga: boolean; foto_url: string | null;
  nivel_carga?: number | string | null; fecha_ultimo_nivel_carga?: string | null;
  historial_calibracion?: string | null; fecha_ultima_calibracion?: string | null;
  ultima_intervencion?: string | null; proxima_intervencion?: string | null;
  [extra: string]: unknown;
}
export interface DatosIniciales {
  sesion: Sesion; permisos_rol: PermisosRol; inventario: ItemInventario[];
  categorias: Array<{ maquina: string; categoria: string; subcategoria?: string | null }>;
  cortinas: Array<{ maquina: string; cortina: string }>;
  posiciones: string[]; estados: Array<{ tipo: string; opcion: string }>; maquinas: string[];
  /** Estado de cada carro activo (nuevo; puede faltar). */
  carros?: CarroBreve[];
}
export interface Persona { clave: string; nombre: string; foto_url?: string | null }
export interface Directorio {
  honorarios: Persona[]; activos: Persona[]; confederados: Persona[]; aspirantes: Persona[];
  conductores: Persona[]; jefes: Persona[]; todos: Persona[];
  /** Persona → carros que puede conducir (nuevo; puede faltar). */
  habilitaciones?: Record<string, string[]>;
}
export type MenuAdmin = 'emergencias' | 'guardias' | 'estadisticas' | 'auditoria' | 'personal' | 'cargos';
export interface MenusAdmin { admin?: boolean; menus: MenuAdmin[]; menus_cargo?: MenuAdmin[] }

export interface RegistroBitacora {
  uid_inventario: string; nombre_material: string; maquina: string; fecha_registro: string; ubicacion_actual: string | null;
  nivel_carga: string | null; historial_calibracion: string | null; ultima_intervencion: string | null; proxima_intervencion: string | null;
  historial_danos: string | null; ultimo_uso: string | null; ultimo_lavado: string | null; observaciones_adicionales: string | null; usuario_registro: string;
  [extra: string]: unknown;
}
/** Datos que se envían a `registrar_bitacora` (camelCase, como hoy). */
export interface DatosBitacora {
  ubicacionActual: string; nivelCarga: string; historialCalibracion: string; ultimaIntervencion: string; proximaIntervencion: string;
  historialDanos: string; ultimoUso: string; ultimoLavado: string; observacionesAdicionales: string; fechaRegistro?: string;
}
/** Datos que se envían a `agregar_material` (camelCase, como hoy). */
export interface DatosMaterial {
  maquina: string; nombre: string; categoria: string; subcategoria: string; marca: string; modelo: string; numeroSerie: string;
  anoFabricacion: string; fechaAdquirida: string; cortina: string; posicion: string; estadoAsignacion: string; estadoOperativo: string;
  condicion: string; ubicacionActual: string; requiereCarga: boolean;
}
export interface Usuario {
  usuario: string; nombre: string; nombre_persona?: string; permisos: string; contrasena?: string | null;
  es_encargado: boolean; es_conductor: boolean; lista: boolean; categoria: Categoria | string; foto_url: string | null;
}
export interface AuditoriaSistema {
  id: number; accion: string; tabla_afectada: string; registro_afectado: string; usuario_responsable: string; created_at: string;
  detalles: Record<string, unknown> | null;
}

export interface EmergenciaDelDia { parte_id: number; codigo: string; hora_inicio: string; tipo_acto: string; mando: string }
export interface UnidadPayload { unidad: string; conductor: string | null; kmSalida: string; kmRegreso: string; bombaInterna: boolean; materialMenor: string }
/** Payload de `pd_guardar_emergencia` (idéntico al de la app actual). */
export interface EmergenciaPayload {
  fechaInicio: string; horaInicio: string; horaTermino: string; horaCierre: string; mandoCBPM: string; mandoCompania: string;
  maquinas: string; tipoActo: string; direccion: string; ciudad: string; propietarioRut: string; encargadoRut: string; contacto: string;
  observacionesAntecedentes: string; materialMayor: string[]; bombaInterna: string[]; observacionesMaterialMayor: string;
  unidades: UnidadPayload[]; asistentes: Array<{ clave: string; nombre: string; categoria: string }>;
}
export interface IntegranteGuardia {
  clave: string; nombre: string; pieza: string | null; cama: string | null; observacion: string | null;
  de_turno: boolean; es_jefe: boolean; es_conductor: boolean; foto_url?: string | null;
}
export interface Guardia {
  id: number; uid: string; fecha: string; tipo: 'Diurna' | 'Nocturna'; version: number; creado_por: string; observaciones: string | null;
  integrantes: IntegranteGuardia[]; emergencias: Array<{ parte_id: number; codigo: string }>;
}
export interface GuardiaPayload {
  fecha: string; tipo: string; observaciones: string; versionBase: string | null;
  integrantes: Array<{ clave: string; esJefe: boolean; esConductor: boolean; pieza: string | null; cama: string | null; observacion: string | null; deTurno: boolean }>;
  parteIds: Array<string | number>;
}
export interface Perfil {
  desde: string; hasta: string; diurnaV: number; diurnaC: number; diurnaJ: number; nocturnaV: number; nocturnaC: number; nocturnaJ: number;
  totalGuardias: number; emergenciasEnGuardia: number; pctAsistencia: number;
  emergenciasFuera: Array<{ codigo: string; fecha: string; tipoActo: string; enGuardia: boolean }>;
  [extra: string]: unknown;
}
export interface FilaRanking { clave: string; nombre: string; total: number; foto_url: string | null; pos: number }
export interface Ranking { top: FilaRanking[]; yo: FilaRanking | null; arriba: FilaRanking | null; abajo: FilaRanking | null }

export interface Parte {
  id: number; codigo: string; anio: number; numero: number; es_prueba: boolean; reportado_por: string; reportado_por_nombre: string;
  fecha_inicio: string; hora_inicio: string; hora_termino: string; hora_cierre: string | null; mando_cbpm: string | null; mando_compania: string | null;
  maquinas_concurrentes: string | null; tipo_acto: string; direccion: string; ciudad: string; propietario_rut: string | null; encargado_rut: string | null;
  contacto: string | null; observaciones_antecedentes: string | null; material_mayor: string[]; bomba_interna: string[];
  observaciones_material_mayor: string | null; pdf_estado: 'ok' | 'error' | null | string; pdf_url: string | null; slides_url: string | null;
  pdf_error: string | null; creado_en: string; legacy: Record<string, unknown> | null;
  [extra: string]: unknown;
}
export interface UnidadParte { id?: number; parte_id?: number; unidad: string; conductor: string | null; km_salida: string | null; km_regreso: string | null; bomba_interna: boolean; material_menor: string | null }
export interface AsistenteParte { id?: number; parte_id?: number; clave: string; nombre: string; categoria: Categoria | string }
export interface ParteAdmin extends Parte { unidades: UnidadParte[]; asistentes: AsistenteParte[] }
export interface FichaParte {
  parte: Parte; unidades: UnidadParte[]; asistencia: AsistenteParte[];
  guardias: Array<{ id: number; uid: string; fecha: string; tipo: string }>;
}
export interface AuditoriaPd {
  nombre: string; clave: string; accion: string; referencia: string; fecha: string; entidad: string;
  antes: Record<string, unknown> | null; despues: Record<string, unknown> | null;
}
/** Datos compactos de estadísticas (`pd_admin_stats_datos`). */
export interface StatsDatos {
  partes: Array<{ id: number; c: string; f: string; hi: string; ht: string; t: string; d: string; m: string[]; p: boolean; x: boolean; a: Array<[string, string]> }>;
  guardias: Array<{ id: number; f: string; t: string; x: boolean; i: Array<[string, boolean, string | null, boolean, boolean]> }>;
  personas: Array<[string, string, string, boolean, string]>;
}
/** Payload para el PDF del parte (`pd_payload_pdf`); se pasa tal cual al generador. */
export type PayloadPdf = Record<string, unknown> & { idParte: string };
