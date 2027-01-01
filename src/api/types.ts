/** Formas de respuesta de las RPC (tomadas de docs/ui-mock/rpc.js y del código actual). */
import type { Categoria } from '@/lib/formato';

export interface Sesion { nombre: string; permisos: string; usuario: string }
export interface PermisosRol {
  puede_ver: boolean; puede_agregar_eliminar_material: boolean; acceso_panel_usuarios: boolean; puede_editar_basico: boolean;
  puede_editar_bitacora: boolean; puede_cambiar_uid_maquina: boolean; puede_ver_contrasenas: boolean;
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
}
export interface Persona { clave: string; nombre: string; foto_url?: string | null }
export interface Directorio {
  honorarios: Persona[]; activos: Persona[]; confederados: Persona[]; aspirantes: Persona[];
  conductores: Persona[]; jefes: Persona[]; todos: Persona[];
  /** Conductores rentados (no voluntarios, sin lista): solo se eligen como conductor. Incluidos también en `conductores`. */
  rentados?: Persona[];
}
export type MenuAdmin = 'emergencias' | 'guardias' | 'estadisticas' | 'auditoria' | 'personal' | 'preselecciones' | 'cargos' | 'roles';
/** Permisos que se dan a un rol (Ayudante, Oficial…). Los menús del panel salen de aquí. */
export type PermisoRol = 'emergencias' | 'emergencias_editar' | 'guardias' | 'estadisticas' | 'auditoria' | 'tarjeta_cia' | 'preselecciones' | 'preselecciones_todas';
export interface MenusAdmin { admin?: boolean; menus: MenuAdmin[]; permisos?: PermisoRol[] }
export interface Rol { rol: string; nombre: string; permisos: PermisoRol[]; personas: string[];
  /** Quienes tienen hoy el rol por su cargo (desde `cargos_periodos.sql`). */ por_cargo?: string[] }
export interface RolesAdmin { permisos: PermisoRol[]; roles: Rol[] }
/** Tramo de una preselección, en hora local: «YYYY-MM-DDTHH:MM». */
export interface Tramo { inicio: string; fin: string }
export interface Preseleccion {
  id: number; motivo: string; config: Record<string, unknown>; creado_por: string; creado_nombre: string | null; creado_en: string; actualizado_en: string;
  puede_editar: boolean; personas: Persona[]; tramos: Tramo[]; partes: number;
}
export interface PreseleccionPayload { id?: number; motivo: string; config: Record<string, unknown>; personas: string[]; tramos: Tramo[] }
/** Quien tendrá lista por preselección en un horario (formulario de parte). */
export interface Preseleccionado { clave: string; nombre: string; categoria: string; preseleccion_id: number; motivo: string }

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
  /** Conductor contratado, no voluntario (`conductor_rentado.sql`). */
  conductor_rentado?: boolean;
  /** Fecha en que se dio de baja (`dar_de_baja.sql`); sin esa función instalada no llega. */
  baja_en?: string | null;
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
  unidades: UnidadPayload[]; asistentes: Array<{ clave: string; nombre: string; categoria: string; cuartel: boolean }>;
}
export interface IntegranteGuardia {
  clave: string; nombre: string; pieza: string | null; cama: string | null; observacion: string | null;
  de_turno: boolean; es_jefe: boolean; es_conductor: boolean; foto_url?: string | null;
}
export interface Guardia {
  id: number; uid: string; fecha: string; tipo: 'Diurna' | 'Nocturna'; version: number; creado_por: string; observaciones: string | null;
  /** HH:MM, desde `guardia_horas.sql`; null = horario habitual. */
  hora_ingreso?: string | null; hora_egreso?: string | null;
  integrantes: IntegranteGuardia[]; emergencias: Array<{ parte_id: number; codigo: string }>;
}
/** Turno con los nombres tal como están en la Orden del Día (sin clave). */
export interface SugerenciaGuardia { anterior: Guardia | null; turno: { titulo: string; conductor: string | null; personas: string[] } | null }
/** Turno semanal de la Orden del Día: oficial (201–204 o null), responsable, integrantes y refuerzos (texto tal cual). Fechas YYYY-MM-DD. */
export interface TurnoSemanal {
  id: number; desde: string; hasta: string; oficial: string | null; responsable: string; integrantes: string[];
  refuerzo_viernes: string | null; refuerzo_sabado: string | null; orden: string | null;
}
export type TurnoPayload = Omit<TurnoSemanal, 'id'> & { id?: number };
/** Turno de un día y tipo (diurnos de fin de semana, turnos especiales). Conductor y oficial a cargo opcionales; nombres tal cual. */
export interface TurnoDia {
  id: number; fecha: string; tipo: 'Diurna' | 'Nocturna'; titulo: string; nota: string | null; conductor: string | null; a_cargo: string | null;
  integrantes: string[]; orden: string | null;
}
export type TurnoDiaPayload = Omit<TurnoDia, 'id'> & { id?: number };
/** Persona de un turno: el nombre tal como sale en la Orden del Día y su clave, si se reconoció. */
export interface PersonaTurno { nombre: string; clave: string | null }
export interface CamaPizarra {
  cama: number; clave: string; nombre: string; estado: 'turno' | 'apoyo' | 'reemplazo'; reemplaza: string | null; reemplaza_nombre: string | null;
  carros: string[]; llamados: string[]; anotado_en: string; /** Noche en que se anotó (aaaa-mm-dd). */ noche: string;
}
export interface TopPizarra { clave: string; nombre: string; n: number; foto_url?: string | null }
/** Pizarra de la guardia nocturna (`sql/pizarra_guardia.sql`). `mando`: puede asignar carros y llamados (no llega en el televisor). */
export interface Pizarra {
  fecha: string; aviso: string; /** aaaa-mm */ mes: string; mando?: boolean; camas: CamaPizarra[];
  turno: { oficial: string | null; grupo: number | null; responsable: string | null; responsable_clave: string | null; orden: string | null; personas: PersonaTurno[] };
  top_emergencias: TopPizarra[]; top_guardias: TopPizarra[];
}
export interface NochePizarra { responsable_clave: string | null; personas: CamaPizarra[] }
export type RespuestaAnotar = { falta_tipo: true; nombre: string; reemplazables: PersonaTurno[] } | { falta_tipo?: undefined; ok: true; nombre: string; cama: number; cambio: boolean };
export interface GuardiaPayload {
  fecha: string; tipo: string; observaciones: string; versionBase: string | null;
  /** HH:MM; null = horario habitual. */
  horaIngreso: string | null; horaEgreso: string | null;
  integrantes: Array<{ clave: string; esJefe: boolean; esConductor: boolean; pieza: string | null; cama: string | null; observacion: string | null; deTurno: boolean }>;
  parteIds: Array<string | number>;
}
export interface ParteConAsistencia { codigo: string; fecha: string; tipoActo: string; enGuardia: boolean }
export interface Perfil {
  desde: string; hasta: string; diurnaV: number; diurnaC: number; diurnaJ: number; nocturnaV: number; nocturnaC: number; nocturnaJ: number;
  totalGuardias: number; emergenciasEnGuardia: number; pctAsistencia: number;
  /** Todos los partes del período en que la persona tiene asistencia (en guardia o no). */
  partesAsistencia: ParteConAsistencia[];
  /** Solo los partes fuera de guardia (lo usaba la app anterior). */
  emergenciasFuera: ParteConAsistencia[];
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
/** `cuartel`: no fue al lugar de la emergencia, cubrió el cuartel (también cuenta como asistencia). Ausente o false = fue al llamado. */
/** `preseleccion_id`: tiene lista por una preselección (actividad); la agrega el servidor, no se edita en el parte. */
export interface AsistenteParte { id?: number; parte_id?: number; clave: string; nombre: string; categoria: Categoria | string; cuartel?: boolean | null; preseleccion_id?: number | null }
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
  partes: Array<{ id: number; c: string; f: string; hi: string; ht: string; t: string; d: string; m: string[]; p: boolean; x: boolean;
    /** Clave de quien reportó el parte (desde `ficha_persona.sql`). */ r?: string | null; a: Array<[string, string] | [string, string, boolean]>;
    /** Máquinas que salieron y su conductor: [unidad, clave del conductor] (desde `conductor_rentado.sql`). */ u?: Array<[string, string | null]> }>;
  guardias: Array<{ id: number; f: string; t: string; x: boolean;
    /** Nombre de quien creó la guardia (desde `ficha_persona.sql`). */ cp?: string | null; i: Array<[string, boolean, string | null, boolean, boolean]> }>;
  /** Personas en cargos con clave radial: [clave del cargo, clave de voluntario, desde, hasta, desde_hora, hasta_hora] (horas desde `cargos_hora.sql`). */
  cargos?: Array<[string, string, string, string | null, (string | null)?, (string | null)?]>;
  /** [clave, nombre, categoría, lista, permisos, conductor rentado (desde `conductor_rentado.sql`)]. */
  personas: Array<[string, string, string, boolean, string] | [string, string, string, boolean, string, boolean]>;
}
/** Plantilla del informe personalizado. `config` es la definición (se valida al abrirla); `editable`: es suya o es Administrador de sistema. */
export interface PlantillaInforme { id: number; nombre: string; config: Record<string, unknown>; autor: string; autor_nombre: string; actualizado_en: string; editable: boolean }
/** Cargo con clave radial propia (oficialidad y directorio). */
export type CategoriaCargo = 'operativo' | 'administrativo';
export type RolCargo = 'oficial' | 'ayudante';
export interface Cargo { clave: string; nombre: string; orden: number; /** Desde `cargos_categorias.sql`. */ categoria?: CategoriaCargo;
  /** Permisos que recibe el titular mientras dura el cargo; los administrativos, ninguno. Desde `cargos_permisos.sql`. */ rol?: RolCargo | null }
/** Persona en un cargo durante un período (`hasta` null = vigente). */
export interface AsignacionCargo {
  id: number; cargo: string; usuario: string; nombre: string | null; desde: string; hasta: string | null;
  /** HH:MM, desde `cargos_hora.sql`. Sin `hasta_hora`, el día «hasta» va completo. */
  desde_hora?: string | null; hasta_hora?: string | null;
}
export interface CargosDatos { cargos: Cargo[]; asignaciones: AsignacionCargo[] }
/** Payload para el PDF del parte (`pd_payload_pdf`); se pasa tal cual al generador. */
export type PayloadPdf = Record<string, unknown> & { idParte: string };

/** Invitación personal recién generada: el código solo existe en este momento. */
export interface InvitacionNueva { usuario: string; nombre: string; codigo: string; expira_en: string }
export interface EstadoInvitacion { creado_en: string; expira_en: string; usado_en: string | null; estado: 'pendiente' | 'usada' | 'vencida' }

/** `pd_resumen_anual`: «Tu año en la Segunda» de un voluntario (emergencias 10-x y 6-x). */
export interface ResumenAnual {
  anio: number; clave: string; nombre: string;
  emergencias: number; totalCia: number;
  /** Minutos sumados de las emergencias con hora de inicio y término válidas. */
  minutos: number; conDuracion: number;
  larga: { min: number; fecha: string; tipo: string } | null;
  tipos: Array<{ acto: string; n: number }>;
  meses: number[];
  guardias: number; noches: number; jefe: number; conductor: number;
  /** Con quién más llamados compartió (no siempre es recíproco). */
  companero: { clave: string; nombre: string; juntos: number } | null;
  /** Los 3 con más llamados compartidos. */
  companeros?: Array<{ clave: string; nombre: string; juntos: number }>;
  /** Pareja armada para toda la compañía: la misma para ambos (mínimo 3 llamados juntos). */
  dupla?: { clave: string; nombre: string; juntos: number } | null;
}

/** «La Segunda en <año>»: resumen de la compañía (admin, Oficial o menú Estadísticas). */
export interface ResumenCia {
  anio: number;
  /** Fecha del último llamado considerado (ISO). */
  hasta: string | null;
  total: number; minutos: number;
  larga: { min: number; fecha: string; tipo: string } | null;
  diaPeak: { fecha: string; n: number } | null;
  tipos: Array<{ acto: string; n: number }>;
  carros: Array<{ unidad: string; n: number }>;
  top: Array<{ clave: string; nombre: string; n: number }>;
  /** 12 meses; 7 días (lunes a domingo); 24 horas. */
  meses: number[]; dias: number[]; horas: number[];
  asistencias: number; voluntarios: number;
}
