import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { guardarToken, tokenGuardado } from '@/api/client';
import type { CargosDatos, DatosIniciales, Directorio, MenuAdmin, Persona, PermisoRol, PermisosRol, Sesion } from '@/api/types';
import { titularEn, type TramoCargo } from '@/lib/cargos';

export const ROL_ADMIN = 'Administrador de sistema';
export const MENUS_ADMIN_ORDEN: MenuAdmin[] = ['emergencias', 'guardias', 'estadisticas', 'preselecciones', 'auditoria', 'personal', 'cargos', 'roles'];
/** Menús exclusivos del Administrador de sistema. */
const SOLO_ADMIN: MenuAdmin[] = ['personal', 'cargos', 'roles'];
export const CLAVE_DATOS = ['datos-iniciales'] as const;

interface Ctx {
  estado: 'cargando' | 'fuera' | 'dentro';
  sesion: Sesion | null;
  permisos: PermisosRol | null;
  datos: DatosIniciales | null;
  adminMenus: MenuAdmin[];
  esAdminSistema: boolean;
  /** Hay acceso al panel admin (admin de sistema o algún menú delegado). */
  tieneAdmin: boolean;
  /** «roles» es solo del Administrador de sistema. «personal»: el Administrador (gestiona) o quien tiene «estadisticas» (solo ve fichas). */
  puedeMenuAdmin: (m: MenuAdmin) => boolean;
  /** Permiso de rol o menú suelto (el Administrador de sistema los tiene todos). */
  tienePermiso: (p: PermisoRol) => boolean;
  primerMenuAdmin: () => MenuAdmin;
  ingresar: (usuario: string, contrasena: string) => Promise<void>;
  /** Entra con un token ya emitido por el servidor (p. ej. al activar la cuenta con una invitación). */
  entrarConToken: (token: string) => Promise<void>;
  salir: () => Promise<void>;
  /** Vuelve a pedir los menús permitidos (se llama al abrir el panel admin). */
  refrescarMenus: () => Promise<MenuAdmin[]>;
  /** Vuelve a pedir inventario y permisos. */
  refrescarDatos: () => Promise<void>;
}
const SesionCtx = createContext<Ctx | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(() => tokenGuardado());
  const [adminMenus, setAdminMenus] = useState<MenuAdmin[]>([]);
  const [permisosRol, setPermisosRol] = useState<PermisoRol[]>([]);

  const q = useQuery({ queryKey: CLAVE_DATOS, queryFn: api.obtenerDatosIniciales, enabled: !!token, staleTime: Infinity, retry: false });

  // Sesión inválida al recargar: se limpia el token, como hoy.
  useEffect(() => {
    // Solo en la carga inicial: si falla un refresco posterior (p. ej. un corte de red) se conservan los datos y la sesión.
    if (token && q.isError && !q.data) { guardarToken(null); setToken(null); qc.removeQueries({ queryKey: CLAVE_DATOS }); }
  }, [token, q.isError, q.data, qc]);

  const refrescarMenus = useCallback(async () => {
    try { const r = await api.pdAdminMenusDe(); const m = Array.isArray(r?.menus) ? r.menus : []; setAdminMenus(m); setPermisosRol(Array.isArray(r?.permisos) ? r.permisos : []); return m; }
    catch { setAdminMenus([]); setPermisosRol([]); return []; }
  }, []);
  useEffect(() => { if (token && q.data) void refrescarMenus(); }, [token, q.data?.sesion.usuario, refrescarMenus]); // eslint-disable-line

  const entrarConToken = useCallback(async (t: string) => {
    qc.clear();
    guardarToken(t);
    try { const d = await api.obtenerDatosIniciales(); qc.setQueryData(CLAVE_DATOS, d); }
    catch (e) { guardarToken(null); throw e; }
    setToken(t);
  }, [qc]);
  const ingresar = useCallback(async (usuario: string, contrasena: string) => {
    const r = await api.login(usuario.trim(), contrasena);
    await entrarConToken(r.token);
  }, [entrarConToken]);

  const salir = useCallback(async () => {
    try { await api.cerrarSesion(); } catch { /* se cierra igual en este equipo */ }
    guardarToken(null); setToken(null); setAdminMenus([]); setPermisosRol([]);
    try { localStorage.removeItem('pz-borrador-emergencia'); } catch { /* sin almacenamiento */ }
    qc.clear();
  }, [qc]);

  const refrescarDatos = useCallback(async () => { await qc.invalidateQueries({ queryKey: CLAVE_DATOS }); }, [qc]);

  const valor = useMemo<Ctx>(() => {
    const datos = token ? q.data ?? null : null;
    const sesion = datos?.sesion ?? null;
    const esAdminSistema = sesion?.permisos === ROL_ADMIN;
    const puedeMenuAdmin = (m: MenuAdmin) => esAdminSistema || (m === 'personal' ? adminMenus.includes('estadisticas') : !SOLO_ADMIN.includes(m) && adminMenus.includes(m));
    const tienePermiso = (p: PermisoRol) => esAdminSistema || permisosRol.includes(p);
    return {
      estado: !token ? 'fuera' : datos ? 'dentro' : 'cargando',
      sesion, permisos: datos?.permisos_rol ?? null, datos, adminMenus, esAdminSistema,
      tieneAdmin: esAdminSistema || adminMenus.length > 0,
      puedeMenuAdmin, tienePermiso, primerMenuAdmin: () => MENUS_ADMIN_ORDEN.find(puedeMenuAdmin) ?? 'emergencias',
      ingresar, entrarConToken, salir, refrescarMenus, refrescarDatos,
    };
  }, [token, q.data, adminMenus, permisosRol, ingresar, entrarConToken, salir, refrescarMenus, refrescarDatos]);

  return <SesionCtx.Provider value={valor}>{children}</SesionCtx.Provider>;
}

export function useSesion(): Ctx {
  const c = useContext(SesionCtx);
  if (!c) throw new Error('useSesion fuera de ProveedorSesion');
  return c;
}

const DIR_VACIO: Directorio = { honorarios: [], activos: [], confederados: [], aspirantes: [], conductores: [], jefes: [], todos: [], rentados: [] };
const CARGOS_VACIO: CargosDatos = { cargos: [], asignaciones: [] };
/** Cargos con clave radial (pd_cargos), en caché durante la sesión. Si falla, se sigue sin cargos. */
export function useCargos() {
  const q = useQuery({ queryKey: ['cargos'], queryFn: api.pdCargos, staleTime: 10 * 60_000, retry: 1 });
  const datos = q.data ?? CARGOS_VACIO;
  const tramos = useMemo<TramoCargo[]>(() => datos.asignaciones.map((a) => ({ cargo: a.cargo, usuario: a.usuario, desde: a.desde, hasta: a.hasta, desdeHora: a.desde_hora, hastaHora: a.hasta_hora })), [datos]);
  return { ...q, datos, tramos };
}

/** Directorio de personas (pd_directorio), en caché durante la sesión. Incluye las claves radiales de los cargos. */
export function useDirectorio() {
  const q = useQuery({ queryKey: ['directorio'], queryFn: api.pdDirectorio, staleTime: 10 * 60_000 });
  const { datos: cargos, tramos } = useCargos();
  const dir = q.data ?? DIR_VACIO;
  // Incluye a los conductores rentados (no están en `todos`) para mostrar su nombre donde figuren como conductor.
  const personas = useMemo(() => new Map([...(dir.rentados ?? []), ...dir.conductores, ...dir.todos].map((p) => [p.clave, p])), [dir]);
  /** Claves de cargo con titular en la fecha (sin fecha: ahora), como «Capitán · Nombre». Con `entre`, solo si el titular está en esa lista. */
  const cargosPara = useCallback((fecha?: string | null, hora?: string | null, entre?: Persona[]): Persona[] => {
    const ok = entre ? new Set(entre.map((p) => p.clave)) : null;
    return cargos.cargos.flatMap((c) => {
      const u = titularEn(tramos, c.clave, fecha, hora);
      const p = u ? personas.get(u) : undefined;
      return u && (!ok || ok.has(u)) ? [{ clave: c.clave, nombre: `${c.nombre} · ${p?.nombre ?? u}`, foto_url: p?.foto_url ?? null }] : [];
    });
  }, [cargos, tramos, personas]);
  const porClave = useMemo(() => { const m = new Map(personas); cargosPara().forEach((p) => { if (!m.has(p.clave)) m.set(p.clave, p); }); return m; }, [personas, cargosPara]);
  /** Nombre de la persona; con clave de cargo, el de quien lo tenía en `fecha` y `hora` (sin fecha: ahora). */
  const nombreDe = useCallback((clave?: string | null, fecha?: string | null, hora?: string | null) => {
    if (!clave) return '—';
    const u = cargos.cargos.length ? titularEn(tramos, clave, fecha, hora) : null;
    return (u ? personas.get(u)?.nombre ?? u : porClave.get(clave)?.nombre) ?? clave;
  }, [cargos, tramos, personas, porClave]);
  const fotoDe = useCallback((clave?: string | null) => (clave ? porClave.get(clave)?.foto_url ?? null : null), [porClave]);
  return { ...q, dir, porClave, nombreDe, fotoDe, cargosPara };
}
