import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { animate, useInView } from 'motion/react';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { cn, descargarCSV, fNum } from '@/lib/formato';
import { useMovimientoReducido } from '@/lib/hooks';
import { Button, TRAZO } from './basicos';
import { Buscador } from './campos';
import { coincide, plano } from '@/lib/buscar';

/** Número que sube de 0 al valor al entrar en pantalla. */
export function Contador({ valor, dec = 0 }: { valor: number; dec?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visto = useInView(ref, { once: true });
  const reducido = useMovimientoReducido();
  useEffect(() => {
    if (!visto || reducido || !ref.current) return;
    const c = animate(0, valor, { duration: 0.65, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = fNum(v, dec); } });
    return () => c.stop();
  }, [visto, valor, dec, reducido]);
  return <span ref={ref} className="tabular-nums">{fNum(valor, dec)}</span>;
}
/** Tarjeta de indicador. `valor` numérico se anima; si es texto se muestra tal cual. */
export function KPI({ etiqueta, valor, detalle, dec, className }: { etiqueta: string; valor: number | string; detalle?: ReactNode; dec?: number; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-[14px] border border-linea bg-surf px-3.5 py-3', className)}>
      <div className="text-xs text-tinta2">{etiqueta}</div>
      <div className="titulo text-[28px] leading-[1.1] tabular-nums">{typeof valor === 'number' ? <Contador valor={valor} dec={dec} /> : valor}</div>
      {detalle && <div className="text-[11.5px] text-tinta3">{detalle}</div>}
    </div>
  );
}
export function Kpis({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5', className)}>{children}</div>;
}

export interface TabDef { a: string; texto: string; icono?: ReactNode; fin?: boolean; /** Otras rutas que también pertenecen a esta pestaña. */ tambien?: string[] }
/** Pestañas por ruta. En celular: control con scroll, sombra que indica que hay más y la activa siempre a la vista. */
export function Tabs({ tabs, sub, etiqueta = 'Pestañas', className }: { tabs: TabDef[]; sub?: boolean; etiqueta?: string; className?: string }) {
  const ruta = useLocation().pathname;
  const ref = useRef<HTMLElement>(null);
  const [borde, setBorde] = useState({ izq: false, der: false });
  const medir = () => { const n = ref.current; if (!n) return; const izq = n.scrollLeft > 4, der = n.scrollLeft + n.clientWidth < n.scrollWidth - 4; setBorde((b) => (b.izq === izq && b.der === der ? b : { izq, der })); };
  useEffect(() => {
    const n = ref.current; if (!n) return;
    const act = n.querySelector<HTMLElement>('[aria-current="page"]');
    if (act) n.scrollLeft = act.offsetLeft - (n.clientWidth - act.clientWidth) / 2;
    medir();
  });
  const mascara = `linear-gradient(90deg, ${borde.izq ? 'transparent 0, #000 22px' : '#000 0'}, ${borde.der ? '#000 calc(100% - 36px), transparent 100%' : '#000 100%'})`;
  return (
    <nav ref={ref} aria-label={etiqueta} onScroll={medir} style={{ maskImage: mascara, WebkitMaskImage: mascara }}
      className={cn('sin-barra flex gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible lg:[mask-image:none]!', className)}>
      {tabs.map((t) => (
        <NavLink key={t.a} to={t.a} end={t.fin} {...(t.tambien?.includes(ruta) ? { 'aria-current': 'page' as const } : {})}
          className={({ isActive: propia }) => { const isActive = propia || !!t.tambien?.includes(ruta); return cn('flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 whitespace-nowrap no-underline',
            sub ? 'h-8 text-[12.5px]' : 'h-[38px] text-[13.5px] font-semibold',
            isActive ? (sub ? 'border-pri-soft bg-pri-soft font-semibold text-pri-ink' : 'border-boton bg-boton text-white') : sub ? 'border-linea text-tinta2' : 'border-linea bg-surf text-tinta2'); }}>
          {t.icono}{t.texto}
        </NavLink>
      ))}
    </nav>
  );
}

/** Barra de progreso animada (0–100). */
export function Barra({ pct, color = 'var(--pz-c1)', alto = 6, className }: { pct: number; color?: string; alto?: number; className?: string }) {
  return <div className={cn('overflow-hidden rounded-full bg-surf2', className)} style={{ height: alto }}><div className="pz-crecer-x h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>;
}

/** Posición de cada fila de mayor a menor valor. Los empates comparten puesto (1, 2, 2, 4) y las filas sin dato no tienen. */
export function puestos<F>(filas: F[], valor: (f: F) => unknown): Map<F, number> {
  const con = filas.map((f) => [f, valor(f)] as const).filter((x): x is readonly [F, number] => typeof x[1] === 'number').sort((a, b) => b[1] - a[1]);
  const m = new Map<F, number>(); let n = 0;
  con.forEach(([f, v], i) => { if (!i || v !== con[i - 1][1]) n = i + 1; m.set(f, n); });
  return m;
}

export interface Columna<F> { k: string; t: string; num?: boolean; render?: (f: F) => ReactNode; valor?: (f: F) => string | number | null | undefined; sinOrden?: boolean; ancho?: string; /** No se dibuja, pero cuenta para buscar y sale en el CSV (p. ej. columnas que no caben en celular). */ oculta?: boolean }
/** Tabla con orden por columna, búsqueda, «ver más» y descarga CSV. */
export function DataTable<F extends Record<string, any>>({ columnas, filas, orden, dir = -1, limite = 15, csv, buscar = true, buscarTexto = 'Buscar en la tabla', vacio = 'Sin datos para mostrar.', onFila, puesto, plana, densa, className }: {
  /** Sin marco ni fondo propios, para usarla dentro de una hoja; más compacta, con encabezados en varias líneas si hace falta. */
  plana?: boolean;
  /** Menos espacio entre columnas, para tablas con muchas. */
  densa?: boolean;
  /** `puesto`: agrega una primera columna con la posición de cada fila (ver `puestos`). `k` es el dato inicial del ranking; `cuenta` excluye filas. */
  puesto?: { k: string; cuenta?: (f: F) => boolean };
  columnas: Columna<F>[]; filas: F[]; orden?: string; dir?: 1 | -1; limite?: number; csv?: string; buscar?: boolean; buscarTexto?: string; vacio?: string; onFila?: (f: F) => void; className?: string;
}) {
  const [q, setQ] = useState('');
  const [ord, setOrd] = useState<{ k: string | null; d: 1 | -1 }>({ k: orden ?? null, d: dir });
  const [todo, setTodo] = useState(false);
  const val = (f: F, c: Columna<F>) => (c.valor ? c.valor(f) : f[c.k]);
  const lista = useMemo(() => {
    const t = plano(q);
    let r = t ? filas.filter((f) => coincide(t, ...columnas.map((c) => val(f, c)))) : filas.slice();
    const c = columnas.find((x) => x.k === ord.k);
    if (c) r.sort((a, b) => { const x = val(a, c), y = val(b, c); if (x == null) return 1; if (y == null) return -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })) * ord.d; });
    return r;
  }, [filas, columnas, q, ord]); // eslint-disable-line
  // El puesto sale del último dato numérico por el que se ordenó: al ordenar por nombre o buscar, cada fila conserva el suyo.
  const [kPuesto, setKPuesto] = useState(puesto?.k);
  const lugar = useMemo(() => {
    if (!puesto || !kPuesto) return null;
    const c = columnas.find((x) => x.k === kPuesto);
    return puestos(puesto.cuenta ? filas.filter(puesto.cuenta) : filas, (f) => (c ? val(f, c) : f[kPuesto]));
  }, [filas, columnas, puesto?.k, puesto?.cuenta, kPuesto]); // eslint-disable-line
  const ordenar = (c: Columna<F>) => { if (c.num) setKPuesto(c.k); setOrd((o) => ({ k: c.k, d: o.k === c.k ? (o.d === 1 ? -1 : 1) : c.num ? -1 : 1 })); };
  const cols = columnas.filter((c) => !c.oculta);
  const vis = todo ? lista : lista.slice(0, limite);
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {(buscar || csv) && (
        <div className="no-imprimir flex flex-wrap items-center gap-2">
          {buscar && <Buscador value={q} onChange={setQ} placeholder={buscarTexto} className="min-w-[180px] flex-1" />}
          {csv && <Button variante="secundario" tam="sm" icono={<Download size={16} strokeWidth={TRAZO} />} onClick={() => descargarCSV(csv, [[...(lugar ? ['N°'] : []), ...columnas.map((c) => c.t)], ...lista.map((f) => [...(lugar ? [lugar.get(f)] : []), ...columnas.map((c) => val(f, c))])])}>Descargar para Excel</Button>}
        </div>
      )}
      <div className={cn('overflow-x-auto', plana ? 'border-t border-linea' : 'rounded-[14px] border border-linea bg-surf')}>
        <table className={cn('w-full border-collapse text-[13.5px]', densa && 'print:text-[10.5px]')}>
          <thead><tr>
            {lugar && <th scope="col" className={cn('w-10 border-b border-linea py-2.5 pr-1 pl-3 text-right text-xs font-semibold text-tinta3', plana && 'align-bottom')}><abbr title="Posición en el ranking" className="no-underline">N°</abbr></th>}
            {cols.map((c) => (
            <th key={c.k} scope="col" aria-sort={ord.k === c.k ? (ord.d === 1 ? 'ascending' : 'descending') : undefined} style={{ width: c.ancho }} className={cn('border-b border-linea py-2.5 font-semibold text-tinta3', densa ? 'text-[11px] print:text-[8.5px]' : 'text-xs', plana ? cn('align-bottom', densa ? 'px-1' : 'px-2') : 'px-3 whitespace-nowrap', c.num ? 'text-right' : 'text-left')}>
              {c.sinOrden ? c.t : <button type="button" className={cn('inline-flex items-center gap-1 font-semibold hover:text-pri', c.num && 'text-right')} onClick={() => ordenar(c)}>{c.t}{ord.k === c.k && (ord.d === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}</button>}
            </th>))}</tr></thead>
          <tbody>
            {vis.map((f, i) => (
              <tr key={i} onClick={onFila ? () => onFila(f) : undefined} className={cn('border-b border-linea last:border-b-0', onFila && 'cursor-pointer hover:bg-surf2')}>
                {lugar && <td className="py-2.5 pr-1 pl-3 text-right font-semibold text-tinta2 tabular-nums">{lugar.get(f) ?? '—'}</td>}
                {cols.map((c) => <td key={c.k} className={cn('py-2.5 align-middle', plana ? (densa ? 'px-1' : 'px-2') : 'px-3', c.num && 'text-right whitespace-nowrap tabular-nums')}>{c.render ? c.render(f) : (typeof val(f, c) === 'number' ? fNum(val(f, c) as number) : (val(f, c) ?? '—'))}</td>)}
              </tr>))}
            {!vis.length && <tr><td colSpan={cols.length + (lugar ? 1 : 0)} className="px-3 py-6 text-center text-tinta2">{vacio}</td></tr>}
          </tbody>
        </table>
      </div>
      {lista.length > limite && <Button variante="fantasma" tam="sm" className="no-imprimir self-center" onClick={() => setTodo((t) => !t)}>{todo ? 'Ver menos' : `Ver las ${fNum(lista.length)} filas`}</Button>}
    </div>
  );
}

/** Paginación incremental en el cliente: devuelve las visibles y el botón «Cargar más». */
export function usePaginado<F>(lista: F[], paso = 20, reinicio: unknown = null) {
  const [n, setN] = useState(paso);
  useEffect(() => setN(paso), [reinicio, paso]);
  const visibles = lista.slice(0, n);
  const boton = lista.length > n
    ? <Button variante="secundario" onClick={() => setN((x) => x + paso)}>Cargar {paso} más · {fNum(n)} de {fNum(lista.length)}</Button>
    : lista.length > 0 ? <p className="text-center text-[12.5px] text-tinta2">{fNum(lista.length)} en total</p> : null;
  return { visibles, boton };
}
