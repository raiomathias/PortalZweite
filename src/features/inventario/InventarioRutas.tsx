import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { BatteryCharging, History, Package, QrCode } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina } from '@/components/layout/Pagina';
import { IconButton, ListaSkeleton, Tabs, TRAZO, useToast, type TabDef } from '@/components/ui';
import { FILTROS_VACIOS, InvCtx, useCacheInventario, type ClaveFiltros, type CtxInv, type Filtros, type Vista } from './comunes';
import Material from './Material';
import Historial from './Historial';
import Cargas from './Cargas';
import Agregar from './Agregar';
import { PanelItem, type EstadoPanel } from './FichaItem';
import EscanerQR from './EscanerQR';

const BASE = '/inventario';
const IT = { size: 16, strokeWidth: TRAZO };
/** Última vista de Material abierta (mapa o lista): la pestaña vuelve a ella. */
let ultimaVista: 'mapa' | 'lista' = 'mapa';

/** Módulo Inventario: Material, Cargas e Historial, hoja del ítem, escáner QR y actualización en tiempo real. */
export default function InventarioRutas() {
  const { datos, permisos } = useSesion();
  const cache = useCacheInventario();
  const nav = useNavigate();
  const ruta = useLocation().pathname;
  const toast = useToast();

  // Tiempo real: ante cualquier cambio en el inventario se vuelve a pedir al servidor.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const cancelar = api.escucharInventario(() => { clearTimeout(t); t = setTimeout(() => void cache.refrescar(), 250); });
    return () => { clearTimeout(t); cancelar(); };
  }, [cache]);

  const [filtros, setTodos] = useState<Record<ClaveFiltros, Filtros>>({ lista: FILTROS_VACIOS, cargas: FILTROS_VACIOS });
  const setFiltros = useCallback((k: ClaveFiltros, c: Partial<Filtros>) => setTodos((f) => ({ ...f, [k]: { ...f[k], ...c } })), []);
  const [panel, setPanel] = useState<EstadoPanel | null>(null);
  const [qr, setQr] = useState(false);
  const abrir = useCallback((uid: string, vista: Vista = 'ficha') => setPanel((p) => (p && p.uid === uid ? { uid, pila: [...p.pila, vista] } : { uid, pila: [vista] })), []);
  const irALista = useCallback((f: Partial<Filtros>) => { setFiltros('lista', { ...FILTROS_VACIOS, ...f }); nav(`${BASE}/lista`); }, [nav, setFiltros]);
  const agregarEn = useCallback((lugar?: { maquina: string; cortina?: string }) => nav(`${BASE}/agregar`, { state: lugar }), [nav]);
  if (ruta === `${BASE}/mapa` || ruta === `${BASE}/lista`) ultimaVista = ruta === `${BASE}/lista` ? 'lista' : 'mapa';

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

  const ctx = useMemo<CtxInv | null>(() => (datos && permisos ? { datos, permisos, filtros, setFiltros, abrir, irALista, agregarEn } : null), [datos, permisos, filtros, setFiltros, abrir, irALista, agregarEn]);
  if (!ctx || !datos || !permisos) return <Pagina titulo="Inventario" atras="/"><ListaSkeleton /></Pagina>;

  const ve = permisos.puede_ver === true, agrega = permisos.puede_agregar_eliminar_material === true;
  const aMaterial = <Navigate to={`${BASE}/${ultimaVista}`} replace />;
  const tabs: TabDef[] = [
    { a: `${BASE}/${ultimaVista}`, texto: 'Material', icono: <Package {...IT} />, tambien: [`${BASE}/mapa`, `${BASE}/lista`, `${BASE}/agregar`] },
    ...(ve ? [{ a: `${BASE}/cargas`, texto: 'Cargas', icono: <BatteryCharging {...IT} /> }, { a: `${BASE}/historial`, texto: 'Historial', icono: <History {...IT} /> }] : []),
  ];

  /** Abre la ficha del material leído sin salir de donde se está. */
  const alLeerQR = (leido: string) => {
    setQr(false);
    const uid = leido.trim();
    if (!datos.inventario.some((i) => i.uid_inventario === uid)) { toast.error(`No se encontró ningún material con UID ${uid}`); return; }
    setPanel({ uid, pila: ['ficha'] });
  };

  return (
    <InvCtx.Provider value={ctx}>
      <Pagina titulo="Inventario" atras={ruta === `${BASE}/agregar` ? `${BASE}/${ultimaVista}` : '/'} cabecera={
        <div ref={cab} className="flex items-start gap-1.5">
          <Tabs tabs={tabs} etiqueta="Secciones del inventario" className="min-w-0 flex-1" />
          <IconButton etiqueta="Escanear código QR" onClick={() => setQr(true)} className="-my-[3px] border border-linea bg-surf text-pri"><QrCode size={20} strokeWidth={TRAZO} /></IconButton>
        </div>}>
        <div className="contents" style={{ ['--inv-top' as string]: `${tope}px` }}>
          <Routes>
            <Route path="mapa" element={<Material vista="mapa" />} />
            <Route path="lista" element={<Material vista="lista" />} />
            <Route path="cargas" element={ve ? <Cargas /> : aMaterial} />
            <Route path="historial" element={ve ? <Historial /> : aMaterial} />
            <Route path="agregar" element={agrega ? <Agregar /> : aMaterial} />
            {/* Direcciones de antes: los enlaces guardados siguen sirviendo. */}
            <Route path="bitacora" element={<Navigate to={`${BASE}/historial`} replace />} />
            <Route path="usuarios" element={<Navigate to="/admin/personal" replace />} />
            <Route path="auditoria" element={<Navigate to="/admin/auditoria?de=inventario" replace />} />
            <Route path="*" element={aMaterial} />
          </Routes>
        </div>
      </Pagina>
      <PanelItem estado={panel} setEstado={setPanel} />
      {qr && <EscanerQR onLeer={alLeerQR} onCerrar={() => setQr(false)} />}
    </InvCtx.Provider>
  );
}
