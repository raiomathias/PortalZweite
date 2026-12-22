import { lazyConRecarga } from '@/lib/recarga';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { CalendarCheck, ChartColumn, ClipboardList, History, RadioTower, ShieldCheck, Siren, Users } from 'lucide-react';
import type { MenuAdmin } from '@/api/types';
import { MENUS_ADMIN_ORDEN, useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { KpisSkeleton, ListaSkeleton, Skeleton, Spinner, Tabs, TRAZO, useToast } from '@/components/ui';
import AuditoriaPage from './AuditoriaPage';
import CargosPage from './CargosPage';
import EmergenciasPage from './emergencias/EmergenciasPage';
import GuardiasPage from './GuardiasPage';
import PersonalPage from './PersonalPage';
import FichaPersonaPage from './ficha/FichaPersonaPage';
import PreseleccionesPage from './PreseleccionesPage';
import RolesPage from './RolesPage';

const Estadisticas = lazyConRecarga(() => import('@/features/estadisticas/EstadisticasRutas'));

const I = { size: 16, strokeWidth: TRAZO };
const PESTANAS: Record<MenuAdmin, { texto: string; icono: ReactNode }> = {
  emergencias: { texto: 'Emergencias', icono: <Siren {...I} /> },
  guardias: { texto: 'Guardias', icono: <ClipboardList {...I} /> },
  estadisticas: { texto: 'Estadísticas', icono: <ChartColumn {...I} /> },
  auditoria: { texto: 'Auditoría', icono: <History {...I} /> },
  personal: { texto: 'Personal', icono: <Users {...I} /> },
  preselecciones: { texto: 'Preselecciones', icono: <CalendarCheck {...I} /> },
  cargos: { texto: 'Claves radiales', icono: <RadioTower {...I} /> },
  roles: { texto: 'Roles', icono: <ShieldCheck {...I} /> },
};

/** Entrar por URL a una pestaña sin permiso: aviso y vuelta a la primera pestaña permitida. */
function Permiso({ menu, children }: { menu: MenuAdmin; children: ReactNode }) {
  const { puedeMenuAdmin, primerMenuAdmin } = useSesion();
  const toast = useToast();
  const puede = puedeMenuAdmin(menu);
  useEffect(() => { if (!puede) toast.error(menu === 'roles' || menu === 'cargos' ? 'Acceso exclusivo del Administrador de sistema.' : 'No tienes acceso a este menú del panel.'); }, [puede, menu, toast]);
  return puede ? <>{children}</> : <Navigate to={`/admin/${primerMenuAdmin()}`} replace />;
}

/** Panel admin: refresca los menús permitidos al entrar y muestra solo las pestañas que corresponden. */
export default function AdminRutas() {
  const { esAdminSistema, puedeMenuAdmin, primerMenuAdmin, refrescarMenus } = useSesion();
  const toast = useToast();
  const nav = useNavigate();
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    void refrescarMenus().then((menus) => {
      if (!vigente) return;
      if (!esAdminSistema && !menus.length) { toast.error('No tienes acceso al Panel Administrador.'); nav('/', { replace: true }); return; }
      setListo(true);
    });
    return () => { vigente = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs = MENUS_ADMIN_ORDEN.filter(puedeMenuAdmin).map((m) => ({ a: `/admin/${m}`, texto: PESTANAS[m].texto, icono: PESTANAS[m].icono }));
  return (
    <Pagina titulo="Panel admin" atras="/" cabecera={listo ? <Tabs tabs={tabs} etiqueta="Secciones del panel" /> : <Skeleton className="h-[38px] w-full max-w-[420px] rounded-full" />}>
      {!listo ? <><KpisSkeleton /><ListaSkeleton filas={5} /></> : (
        <Routes>
          <Route index element={<Navigate to={`/admin/${primerMenuAdmin()}`} replace />} />
          <Route path="emergencias/:id?" element={<Permiso menu="emergencias"><EmergenciasPage /></Permiso>} />
          <Route path="guardias" element={<Permiso menu="guardias"><GuardiasPage /></Permiso>} />
          <Route path="auditoria" element={<Permiso menu="auditoria"><AuditoriaPage /></Permiso>} />
          <Route path="personal" element={<Permiso menu="personal"><PersonalPage /></Permiso>} />
          <Route path="personal/:clave" element={<Permiso menu="personal"><FichaPersonaPage /></Permiso>} />
          <Route path="cargos" element={<Permiso menu="cargos"><CargosPage /></Permiso>} />
          <Route path="roles" element={<Permiso menu="roles"><RolesPage /></Permiso>} />
          <Route path="preselecciones" element={<Permiso menu="preselecciones"><PreseleccionesPage /></Permiso>} />
          <Route path="estadisticas/*" element={<Permiso menu="estadisticas"><Suspense fallback={<div className="grid place-items-center py-16 text-pri"><Spinner /></div>}><Estadisticas /></Suspense></Permiso>} />
          <Route path="*" element={<Navigate to={`/admin/${primerMenuAdmin()}`} replace />} />
        </Routes>
      )}
    </Pagina>
  );
}
