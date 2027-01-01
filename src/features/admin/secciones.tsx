import type { ReactNode } from 'react';
import { ChartColumn, ClipboardCheck, ClipboardList, Siren, Users } from 'lucide-react';
import type { MenuAdmin } from '@/api/types';
import { useSesion } from '@/auth/sesion';
import { TRAZO } from '@/components/ui';

const I = { size: 16, strokeWidth: TRAZO };
/** `a`: ruta de la vista. `solo`: nombre de la sección cuando la persona solo tiene acceso a esta vista. */
export interface VistaPanel { a: string; texto: string; menu: MenuAdmin; solo?: string }
export interface SeccionPanel { id: string; texto: string; detalle: string; icono: ReactNode; vistas: VistaPanel[] }

/** Secciones del Panel admin: cada una junta las vistas que se usan para lo mismo. Las rutas de cada vista no cambiaron al agruparlas. */
const SECCIONES: SeccionPanel[] = [
  { id: 'partes', texto: 'Partes', detalle: 'Corregir partes y preseleccionar asistencia', icono: <Siren {...I} />, vistas: [
    { a: '/admin/emergencias', texto: 'Partes', menu: 'emergencias' }, { a: '/admin/preselecciones', texto: 'Preselecciones', menu: 'preselecciones', solo: 'Preselecciones' }] },
  { id: 'guardias', texto: 'Guardias', detalle: 'Calendario, lista y turnos', icono: <ClipboardList {...I} />, vistas: [
    { a: '/admin/guardias', texto: 'Calendario', menu: 'guardias' }, { a: '/admin/guardias/lista', texto: 'Lista', menu: 'guardias' }, { a: '/admin/guardias/turnos', texto: 'Turnos', menu: 'guardias' }] },
  { id: 'personal', texto: 'Personal', detalle: 'Personas, cargos y permisos', icono: <Users {...I} />, vistas: [
    { a: '/admin/personal', texto: 'Personas', menu: 'personal' }, { a: '/admin/cargos', texto: 'Cargos', menu: 'cargos' }, { a: '/admin/roles', texto: 'Permisos', menu: 'roles' }] },
  { id: 'estadisticas', texto: 'Estadísticas', detalle: 'Indicadores, rankings e informes en PDF', icono: <ChartColumn {...I} />, vistas: [
    { a: '/admin/estadisticas', texto: 'Estadísticas', menu: 'estadisticas' }] },
];
export const ICONO_REVISAR = <ClipboardCheck {...I} />;
const enRuta = (ruta: string, a: string) => ruta === a || ruta.startsWith(a + '/');

/** Secciones y vistas que puede abrir la persona. Con una sola vista, la sección lleva su nombre y no muestra selector. */
export function useSecciones() {
  const { puedeMenuAdmin, tienePermiso, esAdminSistema } = useSesion();
  const secciones = SECCIONES.map((s) => ({ ...s, vistas: s.vistas.filter((v) => puedeMenuAdmin(v.menu)) })).filter((s) => s.vistas.length)
    .map((s) => (s.vistas.length === 1 ? { ...s, texto: s.vistas[0].solo ?? s.texto, detalle: s.vistas[0].solo ? 'Asistencia por actividades' : s.id === 'personal' ? 'Fichas de las personas' : s.id === 'partes' ? 'Partes de emergencia registrados' : s.detalle } : s));
  /** «Por revisar» solo aparece si hay algo que la persona pueda resolver, o si ve el historial (su enlace está ahí). */
  const revisa = esAdminSistema || tienePermiso('emergencias_editar') || puedeMenuAdmin('guardias') || puedeMenuAdmin('auditoria');
  return { secciones, revisa };
}
/** Sección y vista abiertas. Gana la ruta más larga: «/admin/guardias/lista» no es el calendario. */
export function seccionDe(secciones: SeccionPanel[], ruta: string) {
  const todas = secciones.flatMap((seccion) => seccion.vistas.map((vista) => ({ seccion, vista })));
  return todas.filter((x) => enRuta(ruta, x.vista.a)).sort((x, y) => y.vista.a.length - x.vista.a.length)[0] ?? null;
}
