import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Popover } from 'radix-ui';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/formato';
import { fFechaLarga, hoyISO, nombreMes, sumarDias } from '@/lib/fechas';
import { mesDe, mismoDia, semanas, sumarMeses, tituloMes } from '@/lib/calendario';
import { TRAZO } from './basicos';

const FLECHA = 'grid size-11 shrink-0 place-items-center rounded-[10px] text-tinta2 hover:bg-surf2 hover:text-tinta disabled:opacity-35 lg:size-9';
const I = { size: 18, strokeWidth: TRAZO, 'aria-hidden': true };

/** Ventana pequeña junto al control que la abre. Va por encima de hojas y diálogos. */
export function Globo({ abierto, onAbierto, control, children, etiqueta, alinear = 'start' }: { abierto: boolean; onAbierto: (v: boolean) => void; control: ReactNode; children: ReactNode; etiqueta: string; alinear?: 'start' | 'end' }) {
  return (
    <Popover.Root open={abierto} onOpenChange={onAbierto} modal>
      <Popover.Trigger asChild>{control}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content data-globo aria-label={etiqueta} align={alinear} sideOffset={6} collisionPadding={10}
          onOpenAutoFocus={(e) => { const d = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-foco]'); if (d) { e.preventDefault(); d.focus(); } }}
          className="z-[58] max-h-[var(--radix-popover-content-available-height)] w-[336px] max-w-[calc(100vw-20px)] overflow-y-auto rounded-[14px] border border-linea bg-surf p-3 text-tinta sombra outline-none">{children}</Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Paso({ texto, onAntes, onDespues, antes, despues, sinDespues, onTitulo }: { texto: string; onAntes: () => void; onDespues: () => void; antes: string; despues: string; sinDespues?: boolean; onTitulo?: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={antes} onClick={onAntes} className={FLECHA}><ChevronLeft {...I} /></button>
      {onTitulo ? <button type="button" onClick={onTitulo} aria-label={`${texto}, elegir mes y año`} className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] text-[15px] font-semibold hover:bg-surf2 lg:min-h-9"><span aria-live="polite">{texto}</span><ChevronDown size={15} strokeWidth={TRAZO} aria-hidden /></button>
        : <p aria-live="polite" className="flex-1 text-center text-[15px] font-semibold tabular-nums">{texto}</p>}
      <button type="button" aria-label={despues} disabled={sinDespues} onClick={onDespues} className={FLECHA}><ChevronRight {...I} /></button>
    </div>
  );
}

/** Los doce meses de un año, con flechas para cambiar de año. */
export function ElegirMes({ valor, onElegir, min, max, extra }: { /** aaaa-mm */ valor?: string | null; onElegir: (mes: string) => void; min?: string; max?: string; /** Algo sobre el año entero, entre las flechas y los meses. */ extra?: (anio: string) => ReactNode }) {
  const hoy = mesDe(hoyISO()), [anio, setAnio] = useState(+(valor || max || hoy).slice(0, 4));
  return (
    <div className="flex flex-col gap-2">
      <Paso texto={String(anio)} antes="Año anterior" despues="Año siguiente" sinDespues={!!max && anio >= +max.slice(0, 4)} onAntes={() => setAnio(anio - 1)} onDespues={() => setAnio(anio + 1)} />
      {extra?.(String(anio))}
      <div role="group" aria-label={`Meses de ${anio}`} className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 12 }, (_, k) => {
          const m = `${anio}-${String(k + 1).padStart(2, '0')}`, on = m === valor;
          return <button key={m} type="button" aria-label={tituloMes(m)} aria-pressed={on} data-foco={on ? '' : undefined} disabled={(!!max && m > max) || (!!min && m < min)} onClick={() => onElegir(m)}
            className={cn('h-11 rounded-[10px] text-[13.5px] capitalize disabled:opacity-35', on ? 'bg-boton font-semibold text-white' : cn('border border-linea enabled:hover:border-pri enabled:hover:text-pri', m === hoy && 'font-semibold text-pri'))}>{nombreMes(k + 1)}</button>;
        })}
      </div>
    </div>
  );
}

const SEMANA = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];
/** Calendario del mes para elegir un día. Con `hasta`, pinta el tramo entre `valor` y `hasta`. Flechas del teclado, Inicio/Fin y RePág/AvPág. */
export function ElegirDia({ valor, hasta, onElegir, min, max }: { valor: string; hasta?: string; onElegir: (iso: string) => void; min?: string; max?: string }) {
  const hoy = hoyISO(), caja = useRef<HTMLDivElement>(null), mover = useRef(false);
  const fuera = (d: string) => (!!min && d < min) || (!!max && d > max);
  const [foco, setFoco] = useState(() => valor || (max && hoy > max ? max : min && hoy < min ? min : hoy)), [meses, setMeses] = useState(false);
  useEffect(() => { if (valor) setFoco((f) => (mesDe(f) === mesDe(hasta || valor) || mesDe(f) === mesDe(valor) ? f : valor)); }, [valor, hasta]);
  useEffect(() => { if (mover.current) { mover.current = false; caja.current?.querySelector<HTMLElement>(`[data-d="${foco}"]`)?.focus(); } }, [foco]);
  const mes = mesDe(foco), cambiarMes = (n: number) => setFoco(mismoDia(foco, sumarMeses(mes, n)));
  const tecla = (e: KeyboardEvent) => {
    const sem = (new Date(foco + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const a = { ArrowLeft: () => sumarDias(foco, -1), ArrowRight: () => sumarDias(foco, 1), ArrowUp: () => sumarDias(foco, -7), ArrowDown: () => sumarDias(foco, 7), Home: () => sumarDias(foco, -sem), End: () => sumarDias(foco, 6 - sem), PageUp: () => mismoDia(foco, sumarMeses(mes, -1)), PageDown: () => mismoDia(foco, sumarMeses(mes, 1)) }[e.key];
    if (!a) return; e.preventDefault(); const d = a(); if (!fuera(d)) { mover.current = true; setFoco(d); }
  };
  if (meses) return <ElegirMes valor={mes} min={min && mesDe(min)} max={max && mesDe(max)} onElegir={(m) => { setMeses(false); mover.current = true; setFoco(mismoDia(foco, m)); }} />;
  const fin = hasta || valor;
  return (
    <div className="flex flex-col gap-1">
      <Paso texto={tituloMes(mes)} antes="Mes anterior" despues="Mes siguiente" sinDespues={!!max && mes >= mesDe(max)} onAntes={() => cambiarMes(-1)} onDespues={() => cambiarMes(1)} onTitulo={() => setMeses(true)} />
      <div ref={caja} role="grid" aria-label={tituloMes(mes)} onKeyDown={tecla}>
        <div role="row" className="grid grid-cols-7">{SEMANA.map((s) => <span key={s} role="columnheader" className="py-1 text-center text-[12px] font-medium text-tinta3">{s}</span>)}</div>
        {semanas(mes).map((sem) => (
          <div key={sem[0]} role="row" className="grid grid-cols-7">
            {sem.map((d) => {
              const otro = mesDe(d) !== mes, punta = !!valor && (d === valor || d === fin), dentro = !!valor && d >= valor && d <= fin;
              // Los días vecinos se dejan en blanco: así un mismo día no aparece en dos meses.
              if (otro) return <span key={d} role="gridcell" />;
              return (
                <div key={d} role="gridcell" aria-selected={dentro} className={cn('py-0.5', dentro && valor !== fin && 'bg-pri-soft', dentro && d === valor && 'rounded-l-[10px]', dentro && d === fin && 'rounded-r-[10px]')}>
                  <button type="button" data-d={d} data-foco={d === foco ? '' : undefined} tabIndex={d === foco ? 0 : -1} disabled={fuera(d)} aria-label={fFechaLarga(d)} aria-current={d === hoy ? 'date' : undefined} onClick={() => { setFoco(d); onElegir(d); }}
                    className={cn('grid h-10 w-full place-items-center rounded-[10px] text-[14px] tabular-nums disabled:opacity-30 lg:h-9 [@media(max-height:820px)]:lg:h-8', punta ? 'bg-boton font-semibold text-white' : cn('enabled:hover:bg-surf2', dentro && 'text-pri-ink', d === hoy && 'font-bold text-pri ring-1 ring-pri ring-inset'))}>{+d.slice(8)}</button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Control que abre una ventana y muestra lo elegido. */
export const CLASE_CONTROL = 'flex h-[46px] w-full min-w-0 items-center gap-2 rounded-[10px] border border-linea bg-surf px-3 text-left text-tinta hover:border-tinta3 focus-visible:outline-2 focus-visible:outline-pri';
/** Mes y año. `valor` es aaaa-mm. */
export function MesInput({ id, valor, onCambio, max }: { id?: string; valor: string; onCambio: (mes: string) => void; max?: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Globo abierto={abierto} onAbierto={setAbierto} etiqueta="Elegir mes" control={<button id={id} type="button" className={CLASE_CONTROL}><CalendarDays {...I} className="shrink-0 text-pri" /><span className="min-w-0 flex-1 truncate">{tituloMes(valor)}</span><ChevronDown size={16} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta2" /></button>}>
      <ElegirMes valor={valor} max={max} onElegir={(m) => { onCambio(m); setAbierto(false); }} />
    </Globo>
  );
}
/** Un año, con flechas. */
export const AnioInput = ({ valor, onCambio, max }: { valor: string; onCambio: (a: string) => void; max: string }) => (
  <div className="rounded-[10px] border border-linea bg-surf"><Paso texto={valor} antes="Año anterior" despues="Año siguiente" sinDespues={valor >= max} onAntes={() => onCambio(String(+valor - 1))} onDespues={() => onCambio(String(+valor + 1))} /></div>
);
