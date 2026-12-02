import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { BatteryCharging, ClipboardList, History, IdCard, List, Map as MapIcon, Plus, QrCode, Truck, Users } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { IconButton, ListaSkeleton, Tabs, TRAZO, useToast, type TabDef } from '@/components/ui';
import { FILTROS_VACIOS, InvCtx, useCacheInventario, type ClaveFiltros, type CtxInv, type Filtros, type Vista } from './comunes';
import Mapa from './Mapa';
import Carros from './Carros';
import Conductores from './Conductores';
import Lista from './Lista';
import Bitacora from './Bitacora';
import Cargas from './Cargas';
import Agregar from './Agregar';
import Usuarios from './Usuarios';
import Auditoria from './Auditoria';
import { PanelItem, type EstadoPanel } from './FichaItem';
import EscanerQR from './EscanerQR';

const BASE = '/inventario';
const IT = { size: 16, strokeWidth: TRAZO };

/** Módulo Inventario: pestañas según permisos, hoja del ítem, escáner QR y actualización en tiempo real. */
export default function InventarioRutas() {
  const { datos, permisos, esAdminSistema } = useSesion();
  const cache = useCacheInventario();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();

  // Tiempo real: ante cualquier cambio en el inventario se vuelve a pedir al servidor.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const cancelar = api.escucharInventario(() => { clearTimeout(t); t = setTimeout(() => void cache.refrescar(), 250); });
    return () => { clearTimeout(t); cancelar(); };
  }, [cache]);

  const [filtros, setTodos] = useState<Record<ClaveFiltros, Filtros>>({ lista: FILTROS_VACIOS, bitacora: FILTROS_VACIOS, cargas: FILTROS_VACIOS });
  const setFiltros = useCallback((k: ClaveFiltros, c: Partial<Filtros>) => setTodos((f) => ({ ...f, [k]: { ...f[k], ...c } })), []);
  const [panel, setPanel] = useState<EstadoPanel | null>(null);
  const [qr, setQr] = useState(false);
  const abrir = useCallback((uid: string, vista: Vista = 'ficha') => setPanel((p) => (p && p.uid === uid ? { uid, pila: [...p.pila, vista] } : { uid, pila: [vista] })), []);
  const irA = useCallback((tab: 'lista' | 'bitacora', f: Partial<Filtros>) => { setFiltros(tab, { ...FILTROS_VACIOS, ...f }); nav(`${BASE}/${tab}`); }, [nav, setFiltros]);
  const abrirQR = useCallback(() => setQr(true), []);

  // Altura de la cabecera fija, para que los encabezados de categoría queden justo debajo.
  const cab = useRef<HTMLDivElement>(null);
  const [tope, setTope] = useState(112);
  useEffect(() => {
    const n = cab.current?.parentElement; if (!n) return;
    const medir = () => setTope(56 + n.offsetHeight);
    medir();
    const ro = new ResizeObserver(medir); ro.observe(n);
    return () => ro.disconnect();
  }, [!!datos]); // eslint-disable-line

  const ctx = useMemo<CtxInv | null>(() => (datos && permisos ? { datos, permisos, filtros, setFiltros, abrir, irA, abrirQR } : null), [datos, permisos, filtros, setFiltros, abrir, irA, abrirQR]);
  if (!ctx || !datos || !permisos) return <Pagina titulo="Inventario" atras="/"><ListaSkeleton /></Pagina>;

  // Mismas reglas de visibilidad que la app anterior.
  const ve = {
    bitacora: permisos.puede_ver === true, cargas: permisos.puede_ver === true, agregar: permisos.puede_agregar_eliminar_material === true,
    usuarios: permisos.acceso_panel_usuarios === true, auditoria: esAdminSistema,
  };
  const tabs: TabDef[] = [
    { a: `${BASE}/carros`, texto: 'Carros', icono: <Truck {...IT} /> },
    { a: `${BASE}/mapa`, texto: 'Mapa del carro', icono: <MapIcon {...IT} /> },
    { a: `${BASE}/lista`, texto: 'Lista', icono: <List {...IT} /> },
    ...(ve.bitacora ? [{ a: `${BASE}/bitacora`, texto: 'Bitácora', icono: <ClipboardList {...IT} /> }] : []),
    ...(ve.cargas ? [{ a: `${BASE}/cargas`, texto: 'Niveles de carga', icono: <BatteryCharging {...IT} /> }] : []),
    { a: `${BASE}/conductores`, texto: 'Conductores', icono: <IdCard {...IT} /> },
    ...(ve.agregar ? [{ a: `${BASE}/agregar`, texto: 'Agregar', icono: <Plus {...IT} /> }] : []),
    ...(ve.usuarios ? [{ a: `${BASE}/usuarios`, texto: 'Usuarios', icono: <Users {...IT} /> }] : []),
    ...(ve.auditoria ? [{ a: `${BASE}/auditoria`, texto: 'Auditoría', icono: <History {...IT} /> }] : []),
  ];
  const aMapa = <Navigate to={`${BASE}/mapa`} replace />;

  /** Igual que antes: en Bitácora abre el registro de bitácora; en el resto, lleva a la lista y abre el ítem. */
  const alLeerQR = (leido: string) => {
    setQr(false);
    const uid = leido.trim();
    const item = datos.inventario.find((i) => i.uid_inventario === uid);
    if (!item) { toast.error(`No se encontró ningún material con UID ${uid}`); return; }
    if (loc.pathname.startsWith(`${BASE}/bitacora`)) {
      setFiltros('bitacora', { ...FILTROS_VACIOS, maquina: item.maquina });
      setPanel({ uid, pila: [permisos.puede_editar_bitacora ? 'bitacora' : 'ficha'] });
    } else {
      irA('lista', { maquina: item.maquina });
      setPanel({ uid, pila: ['ficha'] });
    }
  };

  return (
    <InvCtx.Provider value={ctx}>
      <Pagina titulo="Inventario" atras="/" cabecera={
        <div ref={cab} className="flex items-start gap-1.5">
          <Tabs tabs={tabs} etiqueta="Secciones del inventario" className="min-w-0 flex-1" />
          <IconButton etiqueta="Escanear código QR" onClick={abrirQR} className="-my-[3px] border border-linea bg-surf text-pri"><QrCode size={20} strokeWidth={TRAZO} /></IconButton>
        </div>}>
        <div className="contents" style={{ ['--inv-top' as string]: `${tope}px` }}>
          <Routes>
            <Route index element={<Navigate to={`${BASE}/carros`} replace />} />
            <Route path="carros" element={<Carros />} />
            <Route path="conductores" element={<Conductores />} />
            <Route path="mapa" element={<Mapa />} />
            <Route path="lista" element={<Lista />} />
            <Route path="bitacora" element={ve.bitacora ? <Bitacora /> : aMapa} />
            <Route path="cargas" element={ve.cargas ? <Cargas /> : aMapa} />
            <Route path="agregar" element={ve.agregar ? <Agregar /> : aMapa} />
            <Route path="usuarios" element={ve.usuarios ? <Usuarios /> : aMapa} />
            <Route path="auditoria" element={ve.auditoria ? <Auditoria /> : aMapa} />
            <Route path="*" element={aMapa} />
          </Routes>
        </div>
      </Pagina>
      <PanelItem estado={panel} setEstado={setPanel} />
      {qr && <EscanerQR onLeer={alLeerQR} onCerrar={() => setQr(false)} />}
    </InvCtx.Provider>
  );
}
