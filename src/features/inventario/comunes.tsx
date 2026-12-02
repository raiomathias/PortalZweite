import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Check, ChevronDown, Package, X } from 'lucide-react';
import * as api from '@/api';
import type { DatosIniciales, ItemInventario, PermisosRol } from '@/api/types';
import { CLAVE_DATOS } from '@/auth/sesion';
import { Buscador, Button, Chip, EmptyState, Punto, Sheet, TRAZO, usePaginado } from '@/components/ui';
import { cn, fNum } from '@/lib/formato';
import { tonoOperativo } from '@/lib/inventario';

export const I = { size: 18, strokeWidth: TRAZO } as const;
export const msgError = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Ocurrió un problema inesperado. Intenta de nuevo.');
export const unicos = (a: Array<string | null | undefined>) => [...new Set(a.filter((x): x is string => !!x))];
/** Ubicación por defecto de un material: «máquina + cortina» (igual que la app anterior). */
export const ubicacionPorDefecto = (maquina: string, cortina?: string | null) => (maquina + ' ' + (cortina || '')).trim();
/** Columnas y filas del inventario para exportar a Excel. */
export const COLUMNAS_ITEM_EXCEL = ['UID', 'Nombre', 'Máquina', 'Cortina', 'Posición', 'Categoría', 'Subcategoría', 'Marca', 'Modelo', 'N.º de serie', 'Año de fabricación', 'Fecha de adquisición', 'Estado operativo', 'Condición', 'Estado de asignación', 'Ubicación actual', 'Requiere carga', 'Nivel de carga (%)', 'Fecha del nivel', 'Última intervención', 'Próxima intervención'];
export const filaItemExcel = (it: ItemInventario) => [it.uid_inventario, it.nombre, it.maquina, it.cortina, it.posicion, it.categoria, it.subcategoria, it.marca, it.modelo, it.numero_serie, it.ano_fabricacion ?? (it.anio_fabricacion as string | null), it.fecha_adquirida, it.estado_operativo, it.condicion, it.estado_asignacion, it.ubicacion_actual, it.requiere_carga ? 'Sí' : 'No', it.nivel_carga == null || it.nivel_carga === '' ? null : Number(it.nivel_carga), it.fecha_ultimo_nivel_carga, it.ultima_intervencion, it.proxima_intervencion];
export const esItem = (x: unknown): x is ItemInventario => !!x && typeof x === 'object' && typeof (x as ItemInventario).uid_inventario === 'string';

// ── Filtros (se conservan al cambiar de pestaña, como en la app anterior) ──
export type Nivel = '' | '50' | '20' | '0';
export interface Filtros { maquina: string; categoria: string; cortina: string; texto: string; nivel: Nivel }
export const FILTROS_VACIOS: Filtros = { maquina: '', categoria: '', cortina: '', texto: '', nivel: '' };
export type ClaveFiltros = 'lista' | 'bitacora' | 'cargas';

export function filtrarItems(inv: ItemInventario[], f: Filtros): ItemInventario[] {
  const texto = f.texto.trim().toLowerCase();
  return inv.filter((it) => {
    if (f.maquina && it.maquina !== f.maquina) return false;
    if (f.categoria && it.categoria !== f.categoria) return false;
    if (f.cortina && it.cortina !== f.cortina) return false;
    if (texto && !((it.nombre || '').toLowerCase().includes(texto) || (it.uid_inventario || '').toLowerCase().includes(texto))) return false;
    return true;
  });
}
/** Orden de las listas: categoría, subcategoría y nombre. */
export function ordenarItems(items: ItemInventario[]): ItemInventario[] {
  return items.slice().sort((a, b) =>
    (a.categoria || '').localeCompare(b.categoria || '') || (a.subcategoria || '').localeCompare(b.subcategoria || '') || (a.nombre || '').localeCompare(b.nombre || ''));
}

// ── Contexto del módulo ──
export type Vista = 'ficha' | 'editar' | 'mover' | 'bitacora' | 'historial';
export interface CtxInv {
  datos: DatosIniciales;
  permisos: PermisosRol;
  filtros: Record<ClaveFiltros, Filtros>;
  setFiltros: (k: ClaveFiltros, cambios: Partial<Filtros>) => void;
  /** Abre la hoja del ítem en la vista indicada. */
  abrir: (uid: string, vista?: Vista) => void;
  /** Cambia de pestaña aplicando filtros (desde el mapa o el escáner). */
  irA: (tab: 'lista' | 'bitacora', filtros: Partial<Filtros>) => void;
  abrirQR: () => void;
}
export const InvCtx = createContext<CtxInv | null>(null);
export function useInv(): CtxInv {
  const c = useContext(InvCtx);
  if (!c) throw new Error('useInv fuera del módulo de inventario');
  return c;
}

/** Actualiza la caché de `obtener_datos_iniciales` tras cada cambio. */
export function useCacheInventario() {
  const qc = useQueryClient();
  return useMemo(() => {
    const cambiar = (fn: (inv: ItemInventario[]) => ItemInventario[]) =>
      qc.setQueryData<DatosIniciales>(CLAVE_DATOS, (d) => (d ? { ...d, inventario: fn(d.inventario) } : d));
    /** Vuelve a pedir el inventario al servidor. Si falla se conserva lo que hay en pantalla (igual que la app anterior). */
    const refrescar = async () => {
      try { const d = await api.obtenerDatosIniciales(); if (d && Array.isArray(d.inventario)) qc.setQueryData(CLAVE_DATOS, d); } catch { /* se mantiene lo cargado */ }
    };
    return {
      refrescar,
      /** Reemplaza (o agrega) el ítem que devolvió el servidor. Si no devolvió uno, se vuelve a pedir el inventario. */
      reemplazar(uidAnterior: string | null, nuevo: unknown) {
        if (!esItem(nuevo)) { void refrescar(); return; }
        cambiar((inv) => { const i = uidAnterior ? inv.findIndex((x) => x.uid_inventario === uidAnterior) : -1; if (i === -1) return [...inv, nuevo]; const c = inv.slice(); c[i] = nuevo; return c; });
      },
      parchear(uid: string, cambios: Partial<ItemInventario>) { cambiar((inv) => inv.map((x) => (x.uid_inventario === uid ? { ...x, ...cambios } : x))); },
      quitar(uid: string) { cambiar((inv) => inv.filter((x) => x.uid_inventario !== uid)); },
    };
  }, [qc]);
}

// ── Piezas visuales ──
/** Entrada escalonada de listas (30 ms, máximo 12). */
export function Entrada({ i, children, className }: { i: number; children: ReactNode; className?: string }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: 'easeOut', delay: Math.min(i, 12) * 0.03 }}>{children}</motion.div>;
}

export function Miniatura({ item, className }: { item: ItemInventario; className?: string }) {
  if (item.foto_url) return <img src={item.foto_url} alt="" loading="lazy" className={cn('size-[46px] shrink-0 rounded-[10px] object-cover', className)} />;
  return <span aria-hidden className={cn('grid size-[46px] shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink', className)}><Package size={20} strokeWidth={TRAZO} /></span>;
}
/** Punto de estado con su texto. */
export function EstadoOperativo({ estado, className }: { estado?: string | null; className?: string }) {
  return <span className={cn('flex items-center gap-1.5 text-[12.5px] text-tinta2', className)}><Punto tono={tonoOperativo(estado)} />{estado || 'Sin estado'}</span>;
}
/** UID, ubicación (máquina y cortina) y subcategoría: los mismos datos de la lista anterior, con lo más útil primero. */
export const detalleItem = (it: ItemInventario) => [it.uid_inventario, [it.maquina, it.cortina].filter(Boolean).join(' '), it.subcategoria].filter(Boolean).join(' · ');

export function FilaItem({ item, detalle, onClick }: { item: ItemInventario; detalle?: string; onClick?: () => void }) {
  const cuerpo = (
    <>
      <Miniatura item={item} />
      <span className="min-w-0 flex-1">
        <b className="block truncate font-semibold">{item.nombre}</b>
        <span className="block truncate text-[12.5px] text-tinta2">{detalle ?? detalleItem(item)}</span>
      </span>
      <EstadoOperativo estado={item.estado_operativo} className="max-w-[104px] shrink-0 text-right leading-tight" />
    </>
  );
  const cls = 'flex min-h-[62px] w-full items-center gap-3 px-3 py-2 text-left';
  return onClick
    ? <button type="button" onClick={onClick} className={cn(cls, 'hover:bg-surf2')}>{cuerpo}</button>
    : <div className={cls}>{cuerpo}</div>;
}

/** Lista agrupada por categoría con encabezados fijos y carga incremental. */
export function ListaAgrupada({ items, detalle, onItem, reinicio, vacio }: {
  items: ItemInventario[]; detalle?: (it: ItemInventario) => string; onItem?: (it: ItemInventario) => void; reinicio?: unknown; vacio: ReactNode;
}) {
  const { visibles, boton } = usePaginado(items, 30, reinicio);
  const totales = useMemo(() => { const m = new Map<string, number>(); items.forEach((it) => m.set(it.categoria || '', (m.get(it.categoria || '') || 0) + 1)); return m; }, [items]);
  if (!items.length) return <>{vacio}</>;
  const grupos: Array<{ cat: string; lista: ItemInventario[]; desde: number }> = [];
  visibles.forEach((it, i) => { const u = grupos[grupos.length - 1]; if (u && u.cat === (it.categoria || '')) u.lista.push(it); else grupos.push({ cat: it.categoria || '', lista: [it], desde: i }); });
  return (
    <div className="flex flex-col gap-3.5">
      {grupos.map((g) => (
        <section key={g.cat} aria-label={g.cat || 'Sin categoría'}>
          <div className="sticky top-[var(--inv-top,112px)] z-[5] flex items-baseline justify-between gap-3 bg-fondo px-0.5 pt-2 pb-1.5">
            <h3 className="eyebrow min-w-0 truncate">{g.cat || 'Sin categoría'}</h3>
            <span className="text-[12.5px] text-tinta2 tabular-nums">{fNum(totales.get(g.cat) || 0)}</span>
          </div>
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {g.lista.map((it, j) => (
              <Entrada key={it.uid_inventario} i={g.desde + j} className="border-b border-linea last:border-b-0">
                <FilaItem item={it} detalle={detalle?.(it)} onClick={onItem ? () => onItem(it) : undefined} />
              </Entrada>
            ))}
          </div>
        </section>
      ))}
      <div className="flex flex-col items-stretch pt-1">{boton}</div>
    </div>
  );
}

// ── Filtros como chips que abren un selector ──
export interface OpcionFiltro { valor: string; texto: string }
export function FiltroChip({ etiqueta, todas, valor, opciones, onCambio }: { etiqueta: string; todas: string; valor: string; opciones: OpcionFiltro[]; onCambio: (v: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const actual = opciones.find((o) => o.valor === valor);
  return (
    <>
      <Chip activo={!!valor} contorno className="h-11 shrink-0 lg:h-9" aria-haspopup="dialog" aria-label={valor ? `${etiqueta}: ${actual?.texto ?? valor}. Cambiar` : `Filtrar por ${etiqueta.toLowerCase()}`} onClick={() => setAbierto(true)}>
        <span className="max-w-[150px] truncate">{valor ? actual?.texto ?? valor : etiqueta}</span><ChevronDown size={15} strokeWidth={TRAZO} />
      </Chip>
      <Sheet abierto={abierto} onCerrar={() => setAbierto(false)} titulo={etiqueta}>
        <div role="radiogroup" aria-label={etiqueta} className="overflow-hidden rounded-[14px] border border-linea bg-surf">
          {[{ valor: '', texto: todas }, ...opciones].map((o) => (
            <button key={o.valor} type="button" role="radio" aria-checked={valor === o.valor} onClick={() => { onCambio(o.valor); setAbierto(false); }}
              className={cn('flex min-h-11 w-full items-center gap-2.5 border-b border-linea px-3.5 py-2.5 text-left last:border-b-0 hover:bg-surf2', valor === o.valor && 'font-semibold text-pri')}>
              <span className="min-w-0 flex-1">{o.texto}</span>{valor === o.valor && <Check size={18} strokeWidth={2.2} />}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

const NIVELES: OpcionFiltro[] = [{ valor: '50', texto: 'Menos de 50 %' }, { valor: '20', texto: 'Menos de 20 %' }, { valor: '0', texto: 'En 0 %' }];
const aOpc = (a: string[]): OpcionFiltro[] => a.map((v) => ({ valor: v, texto: v }));

/**
 * Buscador y chips de filtro. `porMaquina`: las categorías y cortinas dependen de la máquina elegida y se reinician al cambiarla
 * (Bitácora y Niveles de carga); en la Lista se ofrecen todas, como antes.
 */
export function BarraFiltros({ clave, porMaquina, conNivel }: { clave: ClaveFiltros; porMaquina?: boolean; conNivel?: boolean }) {
  const { datos, filtros, setFiltros } = useInv();
  const f = filtros[clave];
  const set = useCallback((c: Partial<Filtros>) => setFiltros(clave, c), [clave, setFiltros]);
  const de = (m: string) => !porMaquina || !f.maquina || m === f.maquina;
  const cats = unicos(datos.categorias.filter((c) => de(c.maquina)).map((c) => c.categoria));
  const corts = unicos(datos.cortinas.filter((c) => de(c.maquina)).map((c) => c.cortina));
  const hay = !!(f.maquina || f.categoria || f.cortina || f.nivel || f.texto);
  return (
    <div className="flex flex-col gap-2.5">
      <Buscador value={f.texto} onChange={(texto) => set({ texto })} placeholder="Buscar por nombre o UID" etiqueta="Buscar por nombre o UID" />
      <div role="group" aria-label="Filtros" className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        <FiltroChip etiqueta="Máquina" todas="Todas las máquinas" valor={f.maquina} opciones={aOpc(datos.maquinas)} onCambio={(maquina) => set(porMaquina ? { maquina, categoria: '', cortina: '' } : { maquina })} />
        <FiltroChip etiqueta="Categoría" todas="Todas las categorías" valor={f.categoria} opciones={aOpc(cats)} onCambio={(categoria) => set({ categoria })} />
        <FiltroChip etiqueta="Cortina" todas="Todas las cortinas" valor={f.cortina} opciones={aOpc(corts)} onCambio={(cortina) => set({ cortina })} />
        {conNivel && <FiltroChip etiqueta="Nivel" todas="Todos los niveles" valor={f.nivel} opciones={NIVELES} onCambio={(nivel) => set({ nivel: nivel as Nivel })} />}
        {hay && <Button variante="fantasma" tam="sm" className="h-11 shrink-0 lg:h-9" icono={<X size={15} strokeWidth={TRAZO} />} onClick={() => set(FILTROS_VACIOS)}>Quitar filtros</Button>}
      </div>
    </div>
  );
}

export function SinCoincidencias({ clave, texto }: { clave: ClaveFiltros; texto: string }) {
  const { setFiltros } = useInv();
  return <EmptyState tipo="busqueda" titulo="Sin resultados" texto={texto} accion={<Button variante="secundario" tam="sm" onClick={() => setFiltros(clave, FILTROS_VACIOS)}>Quitar filtros</Button>} />;
}

/** Barra de acciones fija al pie del contenido de una hoja. */
export function PieHoja({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-[1] -mx-4 mt-auto -mb-[18px] flex gap-2.5 border-t border-linea bg-surf px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] [&>*]:flex-1">{children}</div>;
}
