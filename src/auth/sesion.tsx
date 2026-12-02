import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { guardarToken, tokenGuardado } from '@/api/client';
import type { DatosIniciales, Directorio, MenuAdmin, PermisosRol, Sesion } from '@/api/types';

export const ROL_ADMIN = 'Administrador de sistema';
export const MENUS_ADMIN_ORDEN: MenuAdmin[] = ['emergencias', 'guardias', 'estadisticas', 'auditoria', 'personal', 'cargos'];
/** Menús que nunca se delegan: solo el Administrador de sistema. */
export const MENUS_SOLO_ADMIN: MenuAdmin[] = ['personal', 'cargos'];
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
  /** «personal» y «cargos» son solo para el Administrador de sistema. */
  puedeMenuAdmin: (m: MenuAdmin) => boolean;
  primerMenuAdmin: () => MenuAdmin;
  ingresar: (usuario: string, contrasena: string) => Promise<void>;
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

  const q = useQuery({ queryKey: CLAVE_DATOS, queryFn: api.obtenerDatosIniciales, enabled: !!token, staleTime: Infinity, retry: false });

  // Sesión inválida al recargar: se limpia el token, como hoy.
  useEffect(() => {
    // Solo en la carga inicial: si falla un refresco posterior (p. ej. un corte de red) se conservan los datos y la sesión.
    if (token && q.isError && !q.data) { guardarToken(null); setToken(null); qc.removeQueries({ queryKey: CLAVE_DATOS }); }
  }, [token, q.isError, q.data, qc]);

  const refrescarMenus = useCallback(async () => {
    try { const r = await api.pdAdminMenusDe(); const m = Array.isArray(r?.menus) ? r.menus : []; setAdminMenus(m); return m; }
    catch { setAdminMenus([]); return []; }
  }, []);
  useEffect(() => { if (token && q.data) void refrescarMenus(); }, [token, q.data?.sesion.usuario, refrescarMenus]); // eslint-disable-line

  const ingresar = useCallback(async (usuario: string, contrasena: string) => {
    const r = await api.login(usuario.trim(), contrasena);
    guardarToken(r.token);
    try { const d = await api.obtenerDatosIniciales(); qc.setQueryData(CLAVE_DATOS, d); }
    catch (e) { guardarToken(null); throw e; }
    setToken(r.token);
  }, [qc]);

  const salir = useCallback(async () => {
    try { await api.cerrarSesion(); } catch { /* se cierra igual en este equipo */ }
    guardarToken(null); setToken(null); setAdminMenus([]);
    try { localStorage.removeItem('pz-borrador-emergencia'); } catch { /* sin almacenamiento */ }
    qc.clear();
  }, [qc]);

  const refrescarDatos = useCallback(async () => { await qc.invalidateQueries({ queryKey: CLAVE_DATOS }); }, [qc]);

  const valor = useMemo<Ctx>(() => {
    const datos = token ? q.data ?? null : null;
    const sesion = datos?.sesion ?? null;
    const esAdminSistema = sesion?.permisos === ROL_ADMIN;
    const puedeMenuAdmin = (m: MenuAdmin) => esAdminSistema || (!MENUS_SOLO_ADMIN.includes(m) && adminMenus.includes(m));
    return {
      estado: !token ? 'fuera' : datos ? 'dentro' : 'cargando',
      sesion, permisos: datos?.permisos_rol ?? null, datos, adminMenus, esAdminSistema,
      tieneAdmin: esAdminSistema || adminMenus.length > 0,
      puedeMenuAdmin, primerMenuAdmin: () => MENUS_ADMIN_ORDEN.find(puedeMenuAdmin) ?? 'emergencias',
      ingresar, salir, refrescarMenus, refrescarDatos,
    };
  }, [token, q.data, adminMenus, ingresar, salir, refrescarMenus, refrescarDatos]);

  return <SesionCtx.Provider value={valor}>{children}</SesionCtx.Provider>;
}

export function useSesion(): Ctx {
  const c = useContext(SesionCtx);
  if (!c) throw new Error('useSesion fuera de ProveedorSesion');
  return c;
}

const DIR_VACIO: Directorio = { honorarios: [], activos: [], confederados: [], aspirantes: [], conductores: [], jefes: [], todos: [] };
/** Directorio de personas (pd_directorio), en caché durante la sesión. */
export function useDirectorio() {
  const q = useQuery({ queryKey: ['directorio'], queryFn: api.pdDirectorio, staleTime: 10 * 60_000 });
  const dir = q.data ?? DIR_VACIO;
  const porClave = useMemo(() => new Map(dir.todos.map((p) => [p.clave, p])), [dir]);
  const nombreDe = useCallback((clave?: string | null) => (clave ? porClave.get(clave)?.nombre ?? clave : '—'), [porClave]);
  const fotoDe = useCallback((clave?: string | null) => (clave ? porClave.get(clave)?.foto_url ?? null : null), [porClave]);
  return { ...q, dir, porClave, nombreDe, fotoDe };
}

/** Cargos por omisión (si el servidor aún no tiene cargos configurables o no hay permiso para listarlos). */
export const CARGOS_BASE = ['Aspirante', 'Voluntario', 'Encargado de material menor', 'Oficial', ROL_ADMIN];
/** Cargos configurados por el administrador (`pd_cargos`), en caché. `nombres` siempre trae al menos los cargos base. */
export function useCargos(habilitado = true) {
  const q = useQuery({ queryKey: ['cargos'], queryFn: api.pdCargos, enabled: habilitado, staleTime: 5 * 60_000, retry: false });
  const nombres = useMemo(() => (q.data?.length ? q.data.map((c) => c.rol) : CARGOS_BASE), [q.data]);
  return { ...q, nombres };
}
