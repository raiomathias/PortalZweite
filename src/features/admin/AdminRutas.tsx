import { lazyConRecarga } from '@/lib/recarga';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { MenuAdmin } from '@/api/types';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { KpisSkeleton, ListaSkeleton, Skeleton, Spinner, useToast } from '@/components/ui';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import AuditoriaPage from './AuditoriaPage';
import CargosPage from './CargosPage';
import EmergenciasPage from './emergencias/EmergenciasPage';
import PersonalPage from './PersonalPage';
import PorRevisar from './PorRevisar';
import FichaPersonaPage from './ficha/FichaPersonaPage';
import PreseleccionesPage from './PreseleccionesPage';
import RolesPage from './RolesPage';
import { ICONO_REVISAR, seccionDe, useSecciones, type SeccionPanel, type VistaPanel } from './secciones';

const Estadisticas = lazyConRecarga(() => import('@/features/estadisticas/EstadisticasRutas'));
const Calendario = lazyConRecarga(() => import('./guardias/Calendario'));
const TurnosPage = lazyConRecarga(() => import('./guardias/TurnosPage'));

/** Entrar por URL a una vista sin permiso: aviso y vuelta al inicio del panel. */
function Permiso({ menu, children }: { menu: MenuAdmin; children: ReactNode }) {
  const { puedeMenuAdmin } = useSesion();
  const toast = useToast();
  const puede = puedeMenuAdmin(menu);
  useEffect(() => { if (!puede) toast.error(menu === 'roles' || menu === 'cargos' ? 'Acceso exclusivo del Administrador de sistema.' : 'No tienes acceso a esta parte del panel.'); }, [puede, menu, toast]);
  return puede ? <Suspense fallback={<div className="grid place-items-center py-16 text-pri"><Spinner /></div>}>{children}</Suspense> : <Navigate to="/admin" replace />;
}

/** Secciones del panel (en computador): la activa se marca también en sus vistas, que tienen rutas propias. */
function NavSecciones({ secciones, revisa, actual, ruta }: { secciones: SeccionPanel[]; revisa: boolean; actual: string | null; ruta: string }) {
  const tabs = [...(revisa ? [{ id: '', a: '/admin', texto: 'Por revisar', icono: ICONO_REVISAR }] : []), ...secciones.map((s) => ({ id: s.id, a: s.vistas[0].a, texto: s.texto, icono: s.icono }))];
  return (
    <nav aria-label="Secciones del panel" className="flex flex-wrap gap-1.5">
      {tabs.map((t) => {
        const on = t.id ? t.id === actual : ruta === '/admin' || ruta === '/admin/';
        return (
          <Link key={t.a} to={t.a} aria-current={on ? 'page' : undefined}
            className={cn('flex h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold whitespace-nowrap no-underline', on ? 'border-boton bg-boton text-white' : 'border-linea bg-surf text-tinta2 hover:text-tinta')}>{t.icono}{t.texto}</Link>
        );
      })}
    </nav>
  );
}
function NavVistas({ seccion, actual }: { seccion: SeccionPanel; actual: VistaPanel }) {
  return (
    <nav aria-label={`Vistas de ${seccion.texto}`} className="flex gap-x-5 border-b border-linea">
      {seccion.vistas.map((v) => (
        <Link key={v.a} to={v.a} aria-current={v === actual ? 'page' : undefined}
          className={cn('-mb-px flex min-h-11 items-center border-b-[3px] px-0.5 text-[14px] whitespace-nowrap no-underline lg:min-h-10', v === actual ? 'border-pri font-semibold text-pri' : 'border-transparent font-medium text-tinta2 hover:text-tinta')}>{v.texto}</Link>
      ))}
    </nav>
  );
}

/**
 * Panel admin. Computador: secciones arriba y, debajo, las vistas de la sección. Celular: la portada es una lista vertical
 * (qué hay por revisar y adónde ir) y cada sección solo muestra sus vistas. Al entrar se vuelven a pedir los accesos.
 */
export default function AdminRutas() {
  const { esAdminSistema, refrescarMenus } = useSesion();
  const { secciones, revisa } = useSecciones();
  const esc = useEsEscritorio();
  const toast = useToast();
  const nav = useNavigate();
  const ruta = useLocation().pathname;
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    void refrescarMenus().then((menus) => {
      if (!vigente) return;
      if (!esAdminSistema && !menus.length) { toast.error('No tienes acceso al Panel admin.'); nav('/', { replace: true }); return; }
      setListo(true);
    });
    return () => { vigente = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const abierta = listo ? seccionDe(secciones, ruta) : null;
  const historial = ruta.startsWith('/admin/auditoria');
  const enPortada = !abierta && !historial;
  const conVistas = !!abierta && abierta.seccion.vistas.length > 1;
  const cabecera = !listo ? <Skeleton className="h-[38px] w-full max-w-[420px] rounded-full" />
    : esc || conVistas ? (
      <div className="flex flex-col gap-1.5">
        {esc && <NavSecciones secciones={secciones} revisa={revisa} actual={abierta?.seccion.id ?? null} ruta={ruta} />}
        {conVistas && <NavVistas seccion={abierta.seccion} actual={abierta.vista} />}
      </div>
    ) : undefined;
  // En computador, sin nada que revisar se entra directo a la primera sección; en celular la portada es el menú.
  const inicio = esc && !revisa && secciones[0] ? <Navigate to={secciones[0].vistas[0].a} replace /> : <PorRevisar secciones={esc ? [] : secciones} revisa={revisa} />;
  return (
    <Pagina titulo={historial ? 'Historial de cambios' : abierta ? abierta.seccion.texto : 'Panel admin'} atras={enPortada ? '/' : '/admin'} cabecera={cabecera}>
      {!listo ? <><KpisSkeleton /><ListaSkeleton filas={5} /></> : (
        <Routes>
          <Route index element={inicio} />
          <Route path="emergencias/:id?" element={<Permiso menu="emergencias"><EmergenciasPage /></Permiso>} />
          <Route path="preselecciones" element={<Permiso menu="preselecciones"><PreseleccionesPage /></Permiso>} />
          <Route path="guardias" element={<Permiso menu="guardias"><Calendario key="calendario" /></Permiso>} />
          <Route path="guardias/lista" element={<Permiso menu="guardias"><Calendario key="lista" lista /></Permiso>} />
          <Route path="guardias/turnos" element={<Permiso menu="guardias"><TurnosPage /></Permiso>} />
          <Route path="personal" element={<Permiso menu="personal"><PersonalPage /></Permiso>} />
          <Route path="personal/:clave" element={<Permiso menu="personal"><FichaPersonaPage /></Permiso>} />
          <Route path="cargos" element={<Permiso menu="cargos"><CargosPage /></Permiso>} />
          <Route path="roles" element={<Permiso menu="roles"><RolesPage /></Permiso>} />
          <Route path="auditoria" element={<Permiso menu="auditoria"><AuditoriaPage /></Permiso>} />
          {/* El calendario estaba dentro de Estadísticas: los enlaces guardados siguen sirviendo. */}
          <Route path="estadisticas/calendario" element={<Navigate to="/admin/guardias" replace />} />
          <Route path="estadisticas/*" element={<Permiso menu="estadisticas"><Estadisticas /></Permiso>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      )}
    </Pagina>
  );
}
