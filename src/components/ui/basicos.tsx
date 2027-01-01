import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn, iniciales, tonoDe } from '@/lib/formato';

/** Trazo único para todos los íconos lucide de la app. */
export const TRAZO = 1.75;

export function Spinner({ className }: { className?: string }) {
  return <span role="status" aria-label="Cargando" className={cn('inline-block size-[18px] rounded-full border-[2.5px] border-current/30 border-t-current [animation:pz-spin_.7s_linear_infinite]', className)} />;
}

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante; tam?: 'md' | 'sm'; cargando?: boolean; bloque?: boolean; icono?: ReactNode;
}
const V: Record<Variante, string> = {
  primario: 'bg-boton text-white hover:bg-boton-hover',
  secundario: 'bg-surf text-pri border border-linea hover:bg-surf2',
  fantasma: 'text-pri hover:bg-pri-soft',
  peligro: 'bg-rojo-600 text-white hover:brightness-90',
};
/** Botón con escala al presionar y spinner mientras `cargando`. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variante = 'primario', tam = 'md', cargando, bloque, icono, className, children, disabled, type = 'button', ...p }, ref) {
  return (
    <button ref={ref} type={type} disabled={disabled || cargando} aria-busy={cargando || undefined}
      className={cn('inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-[transform,background-color,filter] duration-150 ease-out active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100',
        tam === 'md' ? 'h-[46px] px-[18px] rounded-xl' : 'h-9 px-3 rounded-[10px] text-[13px]', variante === 'fantasma' && tam === 'sm' && 'px-2.5',
        bloque && 'w-full', V[variante], className)} {...p}>
      {cargando ? <Spinner /> : icono}{children}
    </button>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { etiqueta: string }>(function IconButton(
  { etiqueta, className, children, type = 'button', ...p }, ref) {
  return <button ref={ref} type={type} aria-label={etiqueta} title={etiqueta} className={cn('grid size-11 shrink-0 place-items-center rounded-xl text-tinta2 hover:bg-surf2 disabled:opacity-40', className)} {...p}>{children}</button>;
});

type Tono = 'neutro' | 'exito' | 'aviso' | 'peligro' | 'pri';
const TONOS: Record<Tono, string> = {
  neutro: 'bg-surf2 text-tinta2', exito: 'bg-exito-soft text-exito', aviso: 'bg-aviso-soft text-aviso', peligro: 'bg-peligro-soft text-peligro', pri: 'bg-pri-soft text-pri-ink',
};
export function Badge({ tono = 'neutro', className, children, ...p }: HTMLAttributes<HTMLSpanElement> & { tono?: Tono }) {
  return <span className={cn('inline-flex h-[22px] items-center gap-1 rounded-md px-2 text-[11.5px] font-semibold whitespace-nowrap', TONOS[tono], className)} {...p}>{children}</span>;
}

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> { activo?: boolean; contorno?: boolean; como?: 'button' | 'span' }
/** Chip: como botón (filtros, selección múltiple) o como etiqueta (`como="span"`). */
export function Chip({ activo, contorno, como = 'button', className, children, type = 'button', ...p }: ChipProps) {
  const cls = cn('inline-flex items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap', como === 'button' ? 'h-9' : 'h-8',
    activo ? 'bg-boton text-white' : contorno ? 'bg-surf border border-linea text-tinta2' : 'bg-pri-soft text-pri-ink', className);
  if (como === 'span') return <span className={cls}>{children}</span>;
  return <button type={type} aria-pressed={activo} className={cls} {...p}>{children}</button>;
}

export function Card({ className, children, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-[14px] border border-linea bg-surf p-3.5', className)} {...p}>{children}</div>;
}

const TAM_AV = { xs: 'size-6 text-[10px]', sm: 'size-7 text-[11px]', md: 'size-9 text-[13px]', lg: 'size-14 text-[19px]', xl: 'size-[84px] text-[30px] font-titulo' };
/** Avatar con foto o iniciales sobre un azul estable por clave. */
export function Avatar({ nombre, clave, foto, tam = 'md', className }: { nombre: string; clave?: string; foto?: string | null; tam?: keyof typeof TAM_AV; className?: string }) {
  if (foto) return <img src={foto} alt="" loading="lazy" className={cn('shrink-0 rounded-full object-cover', TAM_AV[tam], className)} />;
  return <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full font-semibold text-white', TAM_AV[tam], className)} style={{ background: `hsl(${tonoDe(clave || nombre)} 48% 36%)` }}>{iniciales(nombre)}</span>;
}

export function Skeleton({ className }: { className?: string }) { return <div aria-hidden className={cn('pz-skeleton', className)} />; }

export function Switch({ activo, onCambio, etiqueta, disabled }: { activo: boolean; onCambio: (v: boolean) => void; etiqueta: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={disabled} onClick={() => onCambio(!activo)}
      className={cn('relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-50', activo ? 'bg-boton' : 'bg-linea')}>
      <span className={cn('absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow transition-transform duration-150 ease-out', activo && 'translate-x-[18px]')} />
    </button>
  );
}

/** Marca de selección (visual). Úsala dentro de un botón con aria-pressed o role="checkbox". */
export function Marca({ activa, className }: { activa: boolean; className?: string }) {
  return <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-[7px] border-2', activa ? 'border-boton bg-boton text-white' : 'border-linea text-transparent', className)}><Check size={16} strokeWidth={2.5} /></span>;
}

export interface OpcionSeg<T extends string> { valor: T; texto: ReactNode; icono?: ReactNode }
/** Control segmentado (2 a 4 opciones). */
export function Segmented<T extends string>({ valor, onCambio, opciones, etiqueta, className }: { valor: T; onCambio: (v: T) => void; opciones: OpcionSeg<T>[]; etiqueta: string; className?: string }) {
  return (
    <div role="group" aria-label={etiqueta} className={cn('flex gap-0.5 rounded-xl bg-surf2 p-[3px]', className)}>
      {opciones.map((o) => (
        <button key={o.valor} type="button" aria-pressed={valor === o.valor} onClick={() => onCambio(o.valor)}
          className={cn('flex h-[38px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[9px] px-2.5 text-[13.5px] font-semibold whitespace-nowrap', valor === o.valor ? 'bg-surf text-pri shadow-sm' : 'text-tinta2')}>
          {o.icono}{o.texto}
        </button>
      ))}
    </div>
  );
}

/** Selector de botones pequeños etiquetados (p. ej. Pieza 1–3, Cama 1–4). */
export function SelectorNumero({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: string | null; opciones: string[]; onCambio: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[13px] font-semibold text-tinta2">{etiqueta}</span>
      <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-1">
        {opciones.map((o) => (
          <button key={o} type="button" aria-pressed={valor === o} onClick={() => onCambio(o)}
            className={cn('size-[34px] rounded-lg border text-[13px] font-semibold', valor === o ? 'border-boton bg-boton text-white' : 'border-linea bg-surf')}>{o}</button>
        ))}
      </div>
    </div>
  );
}

/** Pares etiqueta/valor. */
export function Kv({ filas, className }: { filas: Array<[string, ReactNode]>; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-[minmax(110px,38%)_1fr] gap-x-3 gap-y-1.5 text-[13.5px]', className)}>
      {filas.map(([k, v]) => (<div key={k} className="contents"><dt className="text-tinta3">{k}</dt><dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{v ?? '—'}</dd></div>))}
    </dl>
  );
}

export function Punto({ tono }: { tono: 'exito' | 'aviso' | 'peligro' }) {
  return <span aria-hidden className={cn('size-[9px] shrink-0 rounded-full', tono === 'exito' ? 'bg-exito' : tono === 'aviso' ? 'bg-aviso' : 'bg-rojo-600')} />;
}
