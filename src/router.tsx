import { Suspense, type ReactNode } from 'react';
import { lazyConRecarga as lazy } from '@/lib/recarga';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSesion } from '@/auth/sesion';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui';
import { Escudo } from '@/illustrations';
import Login from '@/pages/Login';
import Activar from '@/pages/Activar';
import Inicio from '@/pages/Inicio';

const Emergencia = lazy(() => import('@/features/emergencia/EmergenciaPage'));
const ParteListo = lazy(() => import('@/features/emergencia/ParteListoPage'));
const Guardia = lazy(() => import('@/features/guardia/GuardiaPage'));
const Pizarra = lazy(() => import('@/features/guardia/pizarra/PizarraPage'));
const PizarraTv = lazy(() => import('@/features/guardia/pizarra/PizarraTv'));
const Perfil = lazy(() => import('@/features/perfil/PerfilPage'));
const Inventario = lazy(() => import('@/features/inventario/InventarioRutas'));
const Admin = lazy(() => import('@/features/admin/AdminRutas'));
const Muestrario = lazy(() => import('@/pages/Muestrario'));

function Arranque() {
  return <div className="grid min-h-full place-items-center bg-azul-900 text-white"><div className="flex flex-col items-center gap-4"><Escudo tam={96} /><Spinner /></div></div>;
}
const Espera = ({ children }: { children: ReactNode }) => <Suspense fallback={<div className="grid place-items-center py-16 text-pri"><Spinner /></div>}>{children}</Suspense>;

function Protegida() {
  const { estado } = useSesion();
  const loc = useLocation();
  if (estado === 'cargando') return <Arranque />;
  if (estado === 'fuera') return <Navigate to="/ingreso" replace state={{ desde: loc.pathname }} />;
  return <AppShell />;
}
function SoloAdmin({ children }: { children: ReactNode }) {
  // AdminRutas refresca los menús al abrir el panel y redirige si no hay acceso. No se filtra aquí con `tieneAdmin`
  // porque al recargar la página los menús delegados aún no han llegado y se expulsaría a quien sí tiene acceso.
  return <>{children}</>;
}

/** Rutas con hash: #/emergencia, #/inventario/mapa, #/admin/estadisticas/llamados… */
export function Rutas() {
  return (
    <Routes>
      <Route path="/ingreso" element={<Login />} />
      <Route path="/activar/:codigo" element={<Activar />} />
      <Route path="/pizarra-tv/:codigo?" element={<Espera><PizarraTv /></Espera>} />
      <Route element={<Protegida />}>
        <Route index element={<Inicio />} />
        <Route path="emergencia" element={<Espera><Emergencia /></Espera>} />
        <Route path="emergencia/listo" element={<Espera><ParteListo /></Espera>} />
        <Route path="guardia" element={<Espera><Guardia /></Espera>} />
        <Route path="guardia/pizarra" element={<Espera><Pizarra /></Espera>} />
        <Route path="perfil" element={<Espera><Perfil /></Espera>} />
        <Route path="inventario/*" element={<Espera><Inventario /></Espera>} />
        <Route path="admin/*" element={<Espera><SoloAdmin><Admin /></SoloAdmin></Espera>} />
        <Route path="_ui" element={<Espera><Muestrario /></Espera>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
