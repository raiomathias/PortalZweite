/**
 * Piezas de las pantallas rediseñadas de Estadísticas. Cada pantalla es una sola hoja: la jerarquía la dan el tamaño del
 * texto, el espacio y las líneas finas, no una tarjeta por dato.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { Button, DataTable, IconButton, Input, puestos, Select, TRAZO, type Columna } from '@/components/ui';
import { CATS, nf, type Bloque, type ColTabla, type Fila, type ItemBarra } from '@/lib/estadisticas';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { useEsEscritorio, useImprimiendo } from '@/lib/hooks';
import { txtHoras, type Horas } from '@/lib/horasHombre';
import { leerPuesto, txtPct } from '@/lib/estadisticasVistas';
import { useEstadisticas } from './contexto';
import { FichaLlamado } from './FichaLlamado';
import { BASE_ESTADISTICAS } from './Navegacion';
import { VisorParte } from './VisorParte';

export function Hoja({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('@container min-w-0 rounded-[14px] border border-linea bg-surf px-4 lg:px-6', className)}>{children}</div>;
}
/** Bloque dentro de una hoja; se separa del anterior con una línea. */
export function Tramo({ titulo, detalle, accion, children, className }: { titulo?: string; detalle?: ReactNode; accion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={titulo} className={cn('es-tarjeta min-w-0 border-t border-linea py-5 first:border-t-0 lg:py-6', className)}>
      {titulo && (
        <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
          <h3 className="titulo text-[18px] leading-tight">{titulo}</h3>
          {accion && <div className="no-imprimir ml-auto">{accion}</div>}
          {detalle && <p className="basis-full text-[13px] text-tinta2">{detalle}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
/** Parte de una hoja que se abre a pedido. Lo de adentro se dibuja recién al abrirla, con su ancho real. */
export function Plegable({ titulo, detalle, children }: { titulo: string; detalle?: ReactNode; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <details className="group es-tarjeta border-t border-linea first:border-t-0" onToggle={(e) => { if (e.target === e.currentTarget) setAbierto(e.currentTarget.open); }}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1"><span className="titulo block text-[18px] leading-tight">{titulo}</span>{detalle && <span className="block text-[13px] text-tinta2">{detalle}</span>}</span>
        <ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta2 transition-transform group-open:rotate-180" />
      </summary>
      {abierto && <div className="border-t border-linea">{children}</div>}
    </details>
  );
}
/** Dos bloques lado a lado cuando hay ancho; si no, uno bajo el otro con su línea. */
export function Pareja({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-x-12 border-t border-linea *:first:border-t-0 @[760px]:grid-cols-2 @[760px]:*:border-t-0', className)}>{children}</div>;
}
export function Enlace({ a, children, className }: { a: string; children: ReactNode; className?: string }) {
  return <Link to={a} className={cn('-my-3 inline-flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-pri no-underline hover:underline', className)}>{children}<ChevronRight size={15} strokeWidth={TRAZO} aria-hidden /></Link>;
}
/** La cifra principal de la pantalla (una sola por pantalla). */
export function CifraMayor({ valor, texto, detalle }: { valor: ReactNode; texto: string; detalle?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="titulo text-[54px] leading-[0.95] @[640px]:text-[64px]">{valor}</p>
      <p className="mt-1.5 text-[15px] font-semibold">{texto}</p>
      {detalle && <p className="text-[13px] text-tinta2">{detalle}</p>}
    </div>
  );
}
export function Cifra({ valor, texto, detalle, a }: { valor: ReactNode; texto: string; detalle?: ReactNode; a?: string }) {
  return (
    <div className="min-w-0">
      <p className="titulo text-[26px] leading-tight">{valor}</p>
      <p className="text-[13px] leading-snug font-medium">{a ? <Link to={a} className="text-pri underline-offset-2 hover:underline">{texto}</Link> : texto}</p>
      {detalle && <p className="text-[12px] leading-snug text-tinta2">{detalle}</p>}
    </div>
  );
}
/** Pares dato/valor en una o dos columnas alineadas. */
export function Datos({ filas, columnas = 2 }: { filas: Array<[string, ReactNode, ReactNode?]>; columnas?: 1 | 2 }) {
  return (
    <dl className={cn('grid gap-x-10', columnas === 2 && '@[640px]:grid-cols-2')}>
      {filas.map(([t, v, d]) => (
        <div key={t} className="flex items-baseline justify-between gap-4 border-t border-linea/70 py-2">
          <dt className="shrink-0 text-[13px] text-tinta2">{t}</dt>
          <dd className="text-right"><span className="text-[14px] font-semibold">{v}</span>{d && <span className="block text-[12px] text-tinta2">{d}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
export interface Parte { t: string; v: number; color: string; txt: string }
/** Un total partido en partes: barra fina y, debajo, cada parte con su valor y porcentaje. */
export function Reparto({ partes, aria }: { partes: Parte[]; aria: string }) {
  const tot = partes.reduce((s, p) => s + p.v, 0);
  return (
    <div className="flex flex-col gap-2.5">
      <div role="img" aria-label={`${aria}: ${partes.map((p) => `${p.t} ${p.txt}, ${txtPct(p.v, tot)}`).join('; ')}`} className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-surf2">
        {partes.map((p) => (p.v > 0 ? <i key={p.t} className="block h-full min-w-[3px]" style={{ flex: `${p.v} 0 0`, background: p.color }} /> : null))}
      </div>
      <ul className="flex flex-col gap-1.5 text-[13px]">
        {partes.map((p) => (
          <li key={p.t} className="flex items-baseline gap-2">
            <i aria-hidden className="size-2.5 shrink-0 self-center rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 flex-1">{p.t}</span><b className="font-semibold tabular-nums">{p.txt}</b><span className="w-[46px] text-right text-tinta2 tabular-nums">{txtPct(p.v, tot)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
export const RepartoHoras = ({ h }: { h: Horas }) => (
  <Reparto aria="Horas hombre" partes={[
    { t: 'Al llamado', v: h.llamado, color: 'var(--pz-c1)', txt: txtHoras(h.llamado) },
    { t: 'Cubriendo cuartel', v: h.cuartel, color: 'var(--pz-c1b)', txt: txtHoras(h.cuartel) },
  ]} />
);
/** Horas con su barra proporcional al mayor de la lista (al llamado + en cuartel). */
export function BarraHoras({ h, max, className }: { h: Horas; max: number; className?: string }) {
  return (
    <span className={cn('flex items-center justify-end gap-2.5', className)}>
      <span aria-hidden className="flex h-1.5 min-w-0 flex-1 gap-px overflow-hidden rounded-r-[3px]">
        {h.llamado > 0 && <i className="block h-full bg-c1" style={{ width: `${(h.llamado / max) * 100}%`, minWidth: 2 }} />}
        {h.cuartel > 0 && <i className="block h-full" style={{ width: `${(h.cuartel / max) * 100}%`, minWidth: 2, background: 'var(--pz-c1b)' }} />}
      </span>
      <b className="min-w-[52px] text-right font-semibold whitespace-nowrap tabular-nums">{txtHoras(h.total)}</b>
    </span>
  );
}
export interface FilaBarra { t: string; v: number; txt: string; color?: string }
/** Lista corta con barra: nombre, valor y proporción respecto del mayor. `compacta` pone todo en una línea (listas largas de nombres cortos). */
export function ListaBarras({ filas, compacta }: { filas: FilaBarra[]; compacta?: boolean }) {
  const mx = Math.max(1, ...filas.map((f) => f.v));
  if (!filas.length) return <p className="text-[13px] text-tinta2">Sin datos en este período.</p>;
  if (compacta) return (
    <ul className="grid grid-cols-[fit-content(45%)_minmax(0,1fr)_auto_46px] items-center gap-x-3 gap-y-2 text-[13px]">
      {filas.map((f) => (
        <li key={f.t} className="contents">
          <span className="[overflow-wrap:anywhere]">{f.t}</span><i aria-hidden className="block h-1.5 rounded-r-[3px]" style={{ width: `${(f.v / mx) * 100}%`, minWidth: 2, background: f.color ?? 'var(--pz-c1)' }} />
          <b className="text-right font-semibold tabular-nums">{f.v.toLocaleString('es-CL')}</b><span className="text-right text-tinta2 tabular-nums">{f.txt}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <ul className="flex flex-col gap-2.5 text-[13px]">
      {filas.map((f) => (
        <li key={f.t}>
          <div className="flex items-baseline gap-3"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.t}</span><b className="font-semibold tabular-nums">{f.v.toLocaleString('es-CL')}</b><span className="w-[46px] text-right text-tinta2 tabular-nums">{f.txt}</span></div>
          <div aria-hidden className="mt-1 h-1.5"><div className="h-full rounded-r-[3px]" style={{ width: `${(f.v / mx) * 100}%`, minWidth: f.v ? 2 : 0, background: f.color ?? 'var(--pz-c1)' }} /></div>
        </li>
      ))}
    </ul>
  );
}
/** Nombre que abre la ficha de la persona. */
export function NombrePersona({ clave, children }: { clave: string; children: ReactNode }) {
  return <Link to={`${BASE_ESTADISTICAS}/persona/${encodeURIComponent(clave)}`} className="-my-1 inline-flex min-h-9 items-center font-semibold text-pri no-underline hover:underline lg:whitespace-nowrap">{children}</Link>;
}
/** Ranking corto de personas: posición a la izquierda (los empates la comparten), nombre, barra y valor. */
export function ListaPuestos({ items, vacio, color = 'var(--pz-c1)' }: { items: ItemBarra[]; vacio: string; color?: string }) {
  const filas = useMemo(() => items.map(leerPuesto), [items]), lugar = useMemo(() => puestos(filas, (f) => f.v), [filas]);
  const mx = Math.max(1, ...filas.map((f) => f.v)), conExtra = filas.some((f) => f.extra);
  if (!filas.length) return <p className="py-2 text-[13px] text-tinta2">{vacio}</p>;
  return (
    <ol className="text-[13.5px]">
      {filas.map((f) => (
        <li key={f.clave ?? f.nombre} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-linea/70 py-2 first:border-t-0 @[640px]:grid-cols-[24px_minmax(0,5fr)_minmax(0,6fr)_auto]">
          <span className="text-right font-semibold text-tinta2 tabular-nums">{lugar.get(f)}</span>
          <span className="min-w-0">
            {f.clave ? <NombrePersona clave={f.clave}>{f.nombre}</NombrePersona> : f.nombre}
            {f.clave && <span className="block text-[12px] text-tinta2">{f.clave}{f.detalle && ` · ${f.detalle}`}</span>}
          </span>
          <span aria-hidden className="order-last col-span-2 col-start-2 mt-1 h-1.5 @[640px]:order-none @[640px]:col-span-1 @[640px]:col-start-auto @[640px]:mt-0"><i className="block h-full rounded-r-[3px]" style={{ width: `${(f.v / mx) * 100}%`, minWidth: 2, background: color }} /></span>
          <span className="text-right whitespace-nowrap tabular-nums"><b className="font-semibold">{f.valor}</b>{conExtra && <span className="ml-2 inline-block min-w-[46px] text-tinta2">{f.extra}</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/** Tablas que son un ranking de personas: llevan el número de posición a la izquierda del nombre. */
const esRanking = (id: string) => id === 'top' || /^(gen|grp|guardias$|cond$)/.test(id);
/** Las salidas sin conductor registrado no son de nadie: no ocupan puesto. */
const conClave = (f: Fila) => !!f.c;
/**
 * Tabla de detalle de una sección. En celular muestra la primera columna y un dato a elección (por el que se ordena);
 * el CSV y la búsqueda incluyen siempre todas las columnas.
 */
export function TablaDetalle({ b, detalle, onParte }: {
  b: Extract<Bloque, { tipo: 'tabla' }>; /** Segunda línea de cada fila en celular (en personas: clave y categoría). */ detalle?: (f: Fila) => ReactNode; /** Convierte la primera columna en un botón que abre el parte. */ onParte?: (f: Fila) => void;
}) {
  const { hoy } = useEstadisticas();
  // En papel van todas las columnas, también al imprimir desde el celular.
  const pantallaAncha = useEsEscritorio(), imprimiendo = useImprimiendo(), esc = pantallaAncha || imprimiendo;
  const [elegido, setElegido] = useState<string | null>(null);
  const numericas = b.cols.filter((c) => c.num), inicial = b.orden && b.cols.some((c) => c.k === b.orden) ? b.orden : undefined;
  const dato = esc ? undefined : elegido ?? inicial ?? numericas[numericas.length - 1]?.k;
  const orden = esc ? inicial : dato, persona = b.cols[0].k === 'n' && b.cols[1]?.k === 'c';
  // Con muchas columnas, la clave y la categoría van bajo el nombre también en escritorio, para que quepan los datos.
  const juntas = !esc || (persona && b.cols.length > 7);
  const columnas = useMemo(() => b.cols.map((c: ColTabla, i): Columna<Fila> => {
    const v = (f: Fila) => f[c.k] as string | number | null | undefined, vacia = (f: Fila) => v(f) == null || v(f) === '';
    const base = c.fmt === 'fecha' ? (f: Fila) => <span className="whitespace-nowrap">{fFecha(v(f) as string | null)}</span>
      : c.fmt === 'cat' ? (f: Fila) => CATS[v(f) as string] || v(f) || '—'
      : c.fmt === 'pct' || /^%/.test(c.t) ? (f: Fila) => (vacia(f) ? '—' : nf(v(f) as number) + ' %')
      : c.num ? (f: Fila) => (vacia(f) ? '—' : nf(v(f) as number)) : c.k === 'c' ? (f: Fila) => <span className="whitespace-nowrap">{vacia(f) ? '—' : String(v(f))}</span> : (f: Fila) => (vacia(f) ? '—' : String(v(f)));
    const render = i ? base : (f: Fila) => (
      <>
        {persona && f.c ? <NombrePersona clave={String(f.c)}>{String(f.n)}</NombrePersona> : onParte ? <BotonParte onClick={() => onParte(f)}>{base(f)}</BotonParte> : base(f)}
        {juntas && (detalle || persona) && <span className="block text-[12px] text-tinta2">{detalle && !esc ? detalle(f) : [f.c, f.cat && (CATS[f.cat as string] || f.cat)].filter(Boolean).join(' · ')}</span>}
      </>
    );
    return { k: c.k, t: c.t, num: c.num, render, oculta: i > 0 && (esc ? juntas && (c.k === 'c' || c.k === 'cat') : c.k !== dato), valor: c.fmt === 'cat' ? (f) => CATS[v(f) as string] || v(f) : undefined };
  }), [b.cols, esc, juntas, dato, persona, detalle, onParte]);
  const filas = useMemo(() => {
    const k = b.orden;
    if (!k || inicial) return b.filas;
    return b.filas.slice().sort((x, y) => (typeof x[k] === 'number' && typeof y[k] === 'number' ? (y[k] as number) - (x[k] as number) : String(y[k] ?? '').localeCompare(String(x[k] ?? ''), 'es')));
  }, [b.filas, b.orden, inicial]);
  return (
    <>
      {!esc && b.cols.length > 3 && (
        <label className="no-imprimir mb-2.5 flex items-center gap-2 text-[13px] text-tinta2">Mostrar
          <Select value={dato} onChange={(e) => setElegido(e.target.value)} className="h-11! min-w-0 flex-1 text-[14px]">{b.cols.filter((c, i) => i > 0 && (c.num || c.fmt === 'fecha')).map((c) => <option key={c.k} value={c.k}>{c.t}</option>)}</Select>
        </label>
      )}
      <DataTable key={b.id + esc + dato} plana densa={columnas.filter((c) => !c.oculta).length > 7} puesto={b.orden && esRanking(b.id) ? { k: orden && numericas.some((c) => c.k === orden) ? orden : b.orden, cuenta: conClave } : undefined} columnas={columnas} filas={filas} orden={orden} dir={-1}
        limite={esc ? b.limite : Math.min(b.limite, 10)} csv={`estadisticas_${b.csv}_${hoy}.csv`} vacio="Sin filas." />
    </>
  );
}
/** Selector a la derecha del título de un bloque. */
export function Selector<T extends string>({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: T; opciones: Array<[T, string]>; onCambio: (v: T) => void }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-tinta2">{etiqueta}
      <Select aria-label={etiqueta} value={valor} onChange={(e) => onCambio(e.target.value as T)} className="h-11! w-auto! text-[13px] lg:h-9!">{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
    </label>
  );
}
/** Texto largo que se abre a pedido. */
export function Desplegable({ resumen, children }: { resumen: string; children: ReactNode }) {
  return (
    <details className="group mt-3 text-[13px]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-pri [&::-webkit-details-marker]:hidden"><ChevronRight size={16} strokeWidth={TRAZO} aria-hidden className="transition-transform group-open:rotate-90" />{resumen}</summary>
      <p className="leading-relaxed [overflow-wrap:anywhere] text-tinta2">{children}</p>
    </details>
  );
}
/** Ficha y PDF de un parte, en solo lectura, para abrirlos desde cualquier lista. */
export function useVerParte() {
  const [ficha, setFicha] = useState<number | null>(null);
  const [pdf, setPdf] = useState<number | null>(null);
  const nodo = <><FichaLlamado id={ficha} onCerrar={() => setFicha(null)} onPdf={(id) => { setFicha(null); setPdf(id); }} /><VisorParte id={pdf} onCerrar={() => setPdf(null)} /></>;
  return [setFicha, nodo, setPdf] as const;
}
/** Texto que abre un parte: se comporta como botón y mantiene un blanco táctil cómodo. */
export function BotonParte({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className="-my-2.5 min-h-11 text-left font-semibold text-pri underline-offset-2 hover:underline">{children}</button>;
}

/** Cargos que firman al final de un informe (hasta 3). */
export function CampoFirmas({ valor, onCambio }: { valor: string[]; onCambio: (v: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-[13px] font-semibold text-tinta2">Firmas al final <span className="font-normal text-tinta3">(hasta 3; quítalas todas para no incluir firmas)</span></legend>
      {valor.map((fi, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input aria-label={`Firma ${i + 1}`} value={fi} maxLength={60} onChange={(e) => onCambio(valor.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Cargo" />
          <IconButton etiqueta={`Quitar la firma ${i + 1}`} onClick={() => onCambio(valor.filter((_, j) => j !== i))}><X size={20} strokeWidth={TRAZO} /></IconButton>
        </div>
      ))}
      {valor.length < 3 && <Button variante="fantasma" tam="sm" className="self-start max-lg:h-11" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => onCambio([...valor, ''])}>Agregar firma</Button>}
    </fieldset>
  );
}
