/** Una función tipada por RPC. Mismos nombres, parámetros y permisos que la app actual; sin lógica de UI. */
import { BUCKET_FOTOS, ErrorApi, ES_MOCK, rpc, supabase } from './client';
import type * as T from './types';

export * from './types';
export { ErrorApi, ES_MOCK, supabase } from './client';

type Fecha = string | null;

// ── Sesión ──
export const login = (usuario: string, contrasena: string) => rpc<{ token: string }>('login', { p_usuario: usuario, p_contrasena: contrasena }, false);
export const cerrarSesion = () => rpc<null>('cerrar_sesion');
export const obtenerDatosIniciales = () => rpc<T.DatosIniciales>('obtener_datos_iniciales');
export const cambiarContrasena = (actual: string, nueva: string) => rpc<unknown>('cambiar_contrasena', { p_actual: actual, p_nueva: nueva });

// ── Inventario ──
export const agregarMaterial = (datos: T.DatosMaterial) => rpc<T.ItemInventario>('agregar_material', { p_datos: datos });
export const editarMaterialBasico = (uid: string, cambios: Record<string, unknown>) => rpc<T.ItemInventario>('editar_material_basico', { p_uid: uid, p_cambios: cambios });
export const moverMaterial = (uid: string, maquinaNueva: string) => rpc<T.ItemInventario>('mover_material', { p_uid: uid, p_maquina_nueva: maquinaNueva });
export const eliminarMaterial = (uid: string) => rpc<unknown>('eliminar_material', { p_uid: uid });
export const setFotoMaterial = (uid: string, url: string) => rpc<unknown>('set_foto_material', { p_uid: uid, p_url: url });
export const cambiarRequiereCarga = (uid: string, valor: boolean) => rpc<T.ItemInventario>('cambiar_requiere_carga', { p_uid: uid, p_valor: valor });
export const registrarBitacora = (uid: string, datos: T.DatosBitacora) => rpc<{ ok?: boolean; item?: T.ItemInventario }>('registrar_bitacora', { p_uid: uid, p_datos: datos });
export const obtenerHistorialBitacora = (uid: string) => rpc<T.RegistroBitacora[]>('obtener_historial_bitacora', { p_uid: uid });
export const obtenerTodasLasBitacoras = (desde: Fecha, hasta: Fecha, maquina: string | null) =>
  rpc<T.RegistroBitacora[]>('obtener_todas_las_bitacoras', { p_fecha_inicio: desde, p_fecha_fin: hasta, p_maquina: maquina });
export const obtenerAuditoriaSistema = (desde: Fecha, hasta: Fecha, maquina: string | null) =>
  rpc<T.AuditoriaSistema[]>('obtener_auditoria_sistema', { p_fecha_inicio: desde, p_fecha_fin: hasta, p_maquina: maquina });

// ── Usuarios ──
export const listarUsuarios = () => rpc<T.Usuario[]>('listar_usuarios');
export interface DatosUsuario { usuario: string; nombre: string; contrasena: string | null; permisos: string; esEncargado?: boolean; esConductor?: boolean; lista?: boolean; categoria?: string }
const pUsuario = (d: DatosUsuario) => ({
  p_usuario: d.usuario, p_nombre: d.nombre, p_contrasena: d.contrasena, p_permisos: d.permisos,
  p_es_encargado: !!d.esEncargado, p_es_conductor: !!d.esConductor, p_lista: d.lista !== false, p_categoria: d.categoria,
});
export const agregarUsuario = (d: DatosUsuario) => rpc<unknown>('agregar_usuario', pUsuario(d));
export const editarUsuario = (d: DatosUsuario) => rpc<unknown>('editar_usuario', pUsuario(d));
/** Da de baja (o reactiva) a una persona. `turnos`: turnos próximos en los que sigue asignada. */
export const pdAdminBaja = (usuario: string, baja: boolean) => rpc<{ ok: boolean; turnos: number }>('pd_admin_baja', { p_usuario: usuario, p_baja: baja });
export const eliminarUsuario = (usuario: string) => rpc<unknown>('eliminar_usuario', { p_usuario: usuario });
/** Marca o desmarca a una persona como conductor rentado (no voluntario). */
export const pdSetConductorRentado = (usuario: string, rentado: boolean) => rpc<unknown>('pd_set_conductor_rentado', { p_usuario: usuario, p_rentado: rentado });

// ── Portal: directorio, emergencias, guardias, perfil ──
export const pdDirectorio = () => rpc<T.Directorio>('pd_directorio');
export const pdEmergenciasDelDia = (fecha: string) => rpc<T.EmergenciaDelDia[]>('pd_emergencias_del_dia', { p_fecha: fecha });
export const pdGuardarEmergencia = (datos: T.EmergenciaPayload) => rpc<{ id: number; codigo: string }>('pd_guardar_emergencia', { p_datos: datos });
/** Datos del parte para armar su PDF oficial en el navegador (`@/lib/pdf/parte`). El PDF no se guarda: se genera al abrirlo. */
export const pdPayloadPdf = (id: number) => rpc<T.PayloadPdf>('pd_payload_pdf', { p_id: id });
export const pdObtenerGuardia = (fecha: string, tipo: string) => rpc<T.Guardia | null>('pd_obtener_guardia', { p_fecha: fecha, p_tipo: tipo });
/** Última guardia del mismo tipo y turno cargado para esa fecha, para no marcar a todos uno por uno. */
export const pdSugerenciaGuardia = (fecha: string, tipo: string) => rpc<T.SugerenciaGuardia>('pd_sugerencia_guardia', { p_fecha: fecha, p_tipo: tipo });
export const pdGuardarGuardia = (datos: T.GuardiaPayload) => rpc<{ id: number; uid: string; version: number }>('pd_guardar_guardia', { p_datos: datos });
export const pdPerfil = (desde: Fecha, hasta: Fecha, clave: string | null = null) => rpc<T.Perfil>('pd_perfil', { p_clave: clave, p_desde: desde, p_hasta: hasta });
export const pdRankingAsistencia = (desde: Fecha, hasta: Fecha) => rpc<T.Ranking>('pd_ranking_asistencia', { p_desde: desde, p_hasta: hasta });
export const pdResumenAnual = (anio: number, clave: string | null = null) => rpc<T.ResumenAnual>('pd_resumen_anual', { p_anio: anio, p_clave: clave });
export const pdResumenCia = (anio: number) => rpc<T.ResumenCia>('pd_resumen_cia', { p_anio: anio });
export const pdSetFotoPerfil = (clave: string, url: string) => rpc<unknown>('pd_set_foto_perfil', { p_clave: clave, p_url: url });

// ── Pizarra de la guardia nocturna ──
export const pdPizarra = () => rpc<T.Pizarra>('pd_pizarra');
/** Televisor de la entrada: sin sesión, con el código que se recibe al escribir el PIN. */
export const pdPizarraTv = (codigo: string) => rpc<T.Pizarra>('pd_pizarra_tv', { p_codigo: codigo }, false);
export const pdPizarraTvEntrar = (pin: string) => rpc<{ codigo: string; error?: undefined } | { error: string }>('pd_pizarra_tv_entrar', { p_pin: pin }, false);
/** PIN del televisor; con `nuevo`, lo cambia y los televisores abiertos vuelven a pedirlo. */
export const pdPizarraPin = (nuevo: string | null = null) => rpc<string | null>('pd_pizarra_pin', { p_pin: nuevo });
/** Identificación en el televisor. Sin ella actúa la persona de la sesión. */
export interface IdentidadTv { codigo: string; usuario: string; contrasena: string }
const quien = (i?: IdentidadTv) => ({ p_usuario: i?.usuario ?? null, p_contrasena: i?.contrasena ?? null, ...(i ? { p_token: i.codigo } : {}) });
export const pdPizarraAnotar = (cama: number, tipo: 'apoyo' | 'reemplazo' | null = null, reemplaza: string | null = null, tv?: IdentidadTv) =>
  rpc<T.RespuestaAnotar>('pd_pizarra_anotar', { p_cama: cama, p_tipo: tipo, p_reemplaza: reemplaza, ...quien(tv) }, !tv);
export const pdPizarraSalir = (cama: number, tv?: IdentidadTv) => rpc<{ ok: boolean; nombre: string; cama: number }>('pd_pizarra_salir', { p_cama: cama, ...quien(tv) }, !tv);
export const pdPizarraAsignar = (clave: string, carros: string[], llamados: string[]) => rpc<unknown>('pd_pizarra_asignar', { p_clave: clave, p_carros: carros, p_llamados: llamados });
export const pdPizarraAviso = (texto: string) => rpc<unknown>('pd_pizarra_aviso', { p_texto: texto });
/** Quiénes durmieron esa noche según la pizarra, para prellenar el libro de guardia. */
export const pdPizarraDeNoche = (fecha: string) => rpc<T.NochePizarra>('pd_pizarra_de_noche', { p_fecha: fecha });

// ── Panel admin ──
export const pdAdminMenusDe = () => rpc<T.MenusAdmin>('pd_admin_menus_de');
export const pdAdminMenusUsuarios = () => rpc<Record<string, T.MenuAdmin[]>>('pd_admin_menus_usuarios');
export const pdAdminSetMenus = (usuario: string, menus: T.MenuAdmin[]) => rpc<unknown>('pd_admin_set_menus', { p_usuario: usuario, p_menus: menus });
export const pdAdminEmergencias = (f: { texto?: string | null; desde?: Fecha; hasta?: Fecha; pruebas?: 'reales' | 'todas' | 'pruebas' }) =>
  rpc<T.ParteAdmin[]>('pd_admin_emergencias', { p_texto: f.texto || null, p_desde: f.desde || null, p_hasta: f.hasta || null, p_pruebas: f.pruebas || 'reales' });
export const pdAdminObtenerParte = (id: number) => rpc<T.FichaParte>('pd_admin_obtener_parte', { p_id: id });
export const pdAdminGuardarParte = (id: number, datos: { parte: Record<string, unknown>; unidades: unknown[]; asistencia: unknown[] }) =>
  rpc<unknown>('pd_admin_guardar_parte', { p_id: id, p_datos: datos });
export const pdAdminEliminarParte = (id: number) => rpc<unknown>('pd_admin_eliminar_parte', { p_id: id });
export const pdAdminMarcarPrueba = (id: number, valor: boolean) => rpc<unknown>('pd_admin_marcar_prueba', { p_id: id, p_valor: valor });
export const pdAdminGuardias = (desde: Fecha, hasta: Fecha) => rpc<T.Guardia[]>('pd_admin_guardias', { p_desde: desde, p_hasta: hasta });
/** Edita una guardia por id (puede moverla de fecha o tipo). Mismo payload que `pdGuardarGuardia`. */
export const pdAdminEditarGuardia = (id: number, datos: T.GuardiaPayload) => rpc<{ id: number; uid: string; version: number }>('pd_admin_editar_guardia', { p_id: id, p_datos: datos });
// Turnos semanales (Orden del Día)
export const pdAdminTurnos = (desde: Fecha, hasta: Fecha) => rpc<T.TurnoSemanal[]>('pd_admin_turnos', { p_desde: desde, p_hasta: hasta });
export const pdAdminGuardarTurno = (datos: T.TurnoPayload) => rpc<T.TurnoSemanal>('pd_admin_guardar_turno', { p_datos: datos });
export const pdAdminEliminarTurno = (id: number) => rpc<{ ok: boolean }>('pd_admin_eliminar_turno', { p_id: id });
export const pdAdminTurnosDia = (desde: Fecha, hasta: Fecha) => rpc<T.TurnoDia[]>('pd_admin_turnos_dia', { p_desde: desde, p_hasta: hasta });
export const pdAdminGuardarTurnoDia = (datos: T.TurnoDiaPayload) => rpc<T.TurnoDia>('pd_admin_guardar_turno_dia', { p_datos: datos });
export const pdAdminEliminarTurnoDia = (id: number) => rpc<{ ok: boolean }>('pd_admin_eliminar_turno_dia', { p_id: id });
export const pdAdminAuditoria = (entidad: string | null, texto: string | null) => rpc<T.AuditoriaPd[]>('pd_admin_auditoria', { p_entidad: entidad, p_texto: texto });
export const pdAdminStatsDatos = () => rpc<T.StatsDatos>('pd_admin_stats_datos');
/** Plantillas compartidas del informe personalizado (menú «Estadísticas»). `sql/informe_plantillas.sql`. */
export const pdInformePlantillas = () => rpc<T.PlantillaInforme[]>('pd_informe_plantillas');
export const pdInformePlantillaGuardar = (id: number | null, nombre: string, config: Record<string, unknown>) => rpc<{ ok: boolean; id: number }>('pd_informe_plantilla_guardar', { p_id: id, p_nombre: nombre, p_config: config });
export const pdInformePlantillaEliminar = (id: number) => rpc<{ ok: boolean }>('pd_informe_plantilla_eliminar', { p_id: id });
// Roles (solo Administrador de sistema)
export const pdAdminRoles = () => rpc<T.RolesAdmin>('pd_admin_roles');
export const pdAdminGuardarRol = (rol: string, permisos: T.PermisoRol[], personas: string[]) => rpc<unknown>('pd_admin_guardar_rol', { p_rol: rol, p_permisos: permisos, p_personas: personas });
/** Cargos con clave radial y quién los tiene (cualquier sesión). */
export const pdCargos = () => rpc<T.CargosDatos>('pd_cargos');
export const pdAdminCargoGuardar = (original: string | null, clave: string, nombre: string, orden: number, categoria: T.CategoriaCargo, rol: T.RolCargo | null) =>
  rpc<unknown>('pd_admin_cargo_guardar', { p_clave_original: original, p_clave: clave, p_nombre: nombre, p_orden: orden, p_categoria: categoria, p_rol: rol });
export const pdAdminCargoEliminar = (clave: string) => rpc<unknown>('pd_admin_cargo_eliminar', { p_clave: clave });
export const pdAdminAsignacionGuardar = (id: number | null, cargo: string, usuario: string, desde: string, hasta: string | null, desdeHora = '', hastaHora = '') =>
  rpc<unknown>('pd_admin_asignacion_guardar', { p_id: id, p_cargo: cargo, p_usuario: usuario, p_desde: desde, p_hasta: hasta, p_desde_hora: desdeHora, p_hasta_hora: hastaHora });
/** Prepara el próximo período de una vez (usuario null = vacante). Los cargos que no van en la lista no cambian. */
export const pdAdminPeriodoGuardar = (desde: string, hasta: string | null, titulares: Array<{ cargo: string; usuario: string | null }>, desdeHora = '') =>
  rpc<unknown>('pd_admin_periodo_guardar', { p_desde: desde, p_hasta: hasta, p_titulares: titulares, p_desde_hora: desdeHora });
export const pdAdminAsignacionEliminar = (id: number) => rpc<unknown>('pd_admin_asignacion_eliminar', { p_id: id });
// Preselección de asistencia
export const pdPreseleccionesListar = (desde: Fecha, hasta: Fecha) => rpc<T.Preseleccion[]>('pd_preselecciones_listar', { p_desde: desde, p_hasta: hasta });
export const pdPreseleccionGuardar = (datos: T.PreseleccionPayload) => rpc<T.Preseleccion>('pd_preseleccion_guardar', { p_datos: datos });
export const pdPreseleccionEliminar = (id: number) => rpc<{ ok: boolean; partes: number }>('pd_preseleccion_eliminar', { p_id: id });
export const pdPreseleccionadosPara = (fecha: string, horaInicio: string, horaTermino: string) =>
  rpc<T.Preseleccionado[]>('pd_preseleccionados_para', { p_fecha: fecha, p_hora_inicio: horaInicio, p_hora_termino: horaTermino });
export const pdPreseleccionExcluir = (parteId: number, clave: string, excluir: boolean) => rpc<unknown>('pd_preseleccion_excluir', { p_parte: parteId, p_clave: clave, p_excluir: excluir });
export const pdStatsVerParte = (id: number) => rpc<T.FichaParte>('pd_stats_ver_parte', { p_id: id });

// ── Invitaciones personales (cada voluntario crea su contraseña) ──
export const pdAdminCrearInvitaciones = (usuarios: string[], dias: number) => rpc<T.InvitacionNueva[]>('pd_admin_crear_invitaciones', { p_usuarios: usuarios, p_dias: dias });
export const pdAdminInvitaciones = () => rpc<Record<string, T.EstadoInvitacion>>('pd_admin_invitaciones');
export const pdInvitacionInfo = (codigo: string) => rpc<{ usuario: string; nombre: string; expira_en: string }>('pd_invitacion_info', { p_codigo: codigo }, false);
export const pdActivarCuenta = (codigo: string, contrasena: string) => rpc<{ token: string; nombre: string; permisos: string }>('pd_activar_cuenta', { p_codigo: codigo, p_contrasena: contrasena }, false);

// ── Storage (fotos) ──
/** Sube una foto al bucket y devuelve su URL pública. */
export async function subirFoto(nombreArchivo: string, archivo: Blob): Promise<string> {
  if (ES_MOCK) return URL.createObjectURL(archivo);
  const { error } = await supabase.storage.from(BUCKET_FOTOS).upload(nombreArchivo, archivo, { upsert: true });
  if (error) throw new ErrorApi('No se pudo subir la foto: ' + error.message);
  return supabase.storage.from(BUCKET_FOTOS).getPublicUrl(nombreArchivo).data.publicUrl;
}

// ── Realtime ──
/** Se suscribe al canal `cambios-inventario-global`; devuelve la función para cancelar. */
export function escucharInventario(alCambiar: () => void): () => void {
  if (ES_MOCK) return () => {};
  const canal = supabase.channel('cambios-inventario-global')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'inventario_materiales' }, () => alCambiar())
    .subscribe();
  return () => { void supabase.removeChannel(canal); };
}

/** Aviso «la pizarra cambió» entre equipos, sin datos: cada uno vuelve a pedirla. Si el aviso no llega, se actualiza igual cada pocos segundos. */
const canalPizarra = () => supabase.channel('pizarra-guardia');
let canalAbierto: ReturnType<typeof canalPizarra> | null = null;
const oyentesPizarra = new Set<() => void>();
export function escucharPizarra(alCambiar: () => void): () => void {
  if (ES_MOCK) return () => {};
  oyentesPizarra.add(alCambiar);
  canalAbierto ??= canalPizarra().on('broadcast', { event: 'cambio' }, () => oyentesPizarra.forEach((f) => f())).subscribe();
  return () => {
    oyentesPizarra.delete(alCambiar);
    if (!oyentesPizarra.size && canalAbierto) { void supabase.removeChannel(canalAbierto); canalAbierto = null; }
  };
}
export function avisarPizarra() { void canalAbierto?.send({ type: 'broadcast', event: 'cambio', payload: {} }); }
