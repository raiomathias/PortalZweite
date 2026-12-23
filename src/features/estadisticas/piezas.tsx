/**
 * Piezas de las pantallas rediseñadas de Estadísticas. Cada pantalla es una sola hoja: la jerarquía la dan el tamaño del
 * texto, el espacio y las líneas finas, no una tarjeta por dato.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { txtHoras, type Horas } from '@/lib/horasHombre';
import { txtPct } from '@/lib/estadisticasVistas';
import { FichaLlamado } from './FichaLlamado';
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
export function Datos({ filas, className }: { filas: Array<[string, ReactNode, ReactNode?]>; className?: string }) {
  return (
    <dl className={cn('grid gap-x-10 @[640px]:grid-cols-2', className)}>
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
/** Lista corta con barra: nombre, valor y proporción respecto del mayor. */
export function ListaBarras({ filas }: { filas: FilaBarra[] }) {
  const mx = Math.max(1, ...filas.map((f) => f.v));
  if (!filas.length) return <p className="text-[13px] text-tinta2">Sin datos en este período.</p>;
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
/** Ficha y PDF de un parte, en solo lectura, para abrirlos desde cualquier lista. */
export function useVerParte() {
  const [ficha, setFicha] = useState<number | null>(null);
  const [pdf, setPdf] = useState<number | null>(null);
  const nodo = <><FichaLlamado id={ficha} onCerrar={() => setFicha(null)} onPdf={(id) => { setFicha(null); setPdf(id); }} /><VisorParte id={pdf} onCerrar={() => setPdf(null)} /></>;
  return [setFicha, nodo] as const;
}
/** Texto que abre un parte: se comporta como botón y mantiene un blanco táctil cómodo. */
export function BotonParte({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className="-my-2.5 min-h-11 text-left font-semibold text-pri underline-offset-2 hover:underline">{children}</button>;
}
