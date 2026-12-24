import { useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { Button, CLASE_CONTROL, ElegirDia, ElegirMes, FechaInput, Field, Segmented, Sheet, TRAZO } from '@/components/ui';
import { fFecha, hoyISO, rangoMes } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { mesCompleto, mesDe, tocarRango } from '@/lib/calendario';
import { fechasPeriodo, PERIODOS, textoPeriodo, type Periodo } from '@/lib/informe/definicion';

type Modo = 'rapido' | 'mes' | 'fechas';
export interface OpcionExtra { valor: Periodo | null; texto: string; detalle?: string }
const igual = (a: Periodo | null, b: Periodo | null) => a?.k === b?.k;

/** Elegir un período: atajos, un mes o un año, o dos días en el calendario. */
export function ElegirPeriodo({ valor, onElegir, extras = [] }: { valor: Periodo | null; onElegir: (p: Periodo | null) => void; extras?: OpcionExtra[] }) {
  const hoy = hoyISO(), mes = valor?.k === 'fijo' ? mesCompleto(valor.desde, valor.hasta) : null, anioFijo = valor?.k[0] === 'y' ? valor.k.slice(1) : '';
  const [modo, setModo] = useState<Modo>(mes || anioFijo ? 'mes' : valor?.k === 'fijo' ? 'fechas' : 'rapido');
  const [r, setR] = useState(() => { const f = valor && valor.k !== 'previo' ? fechasPeriodo(valor, hoy) : null; return { desde: f?.desde ?? '', hasta: f?.hasta ?? '' }; });
  const mal = !!r.desde && !!r.hasta && r.hasta < r.desde;
  const boton = 'flex min-h-11 w-full flex-col justify-center rounded-[10px] border px-3 py-1.5 text-left text-[13.5px] leading-tight';
  const opcion = (p: Periodo | null, texto: string, detalle?: string) => {
    const on = igual(p, valor);
    return <button key={texto} type="button" aria-pressed={on} aria-label={texto} data-foco={on ? '' : undefined} onClick={() => onElegir(p)} className={cn(boton, on ? 'border-boton bg-boton font-semibold text-white' : 'border-linea hover:border-pri hover:text-pri')}>{texto}{detalle && <span className={cn('text-[12px] font-normal tabular-nums', on ? 'text-white/85' : 'text-tinta2')}>{detalle}</span>}</button>;
  };
  const fechas = (k: string) => { if (k === 'todo') return undefined; const f = fechasPeriodo({ k }, hoy); return k === 'mes' || k === 'mes-anterior' || k === 'anio' || k === 'anio-anterior' ? (k.startsWith('mes') ? textoPeriodo({ k: 'fijo', ...rangoMes(f.desde) }) : f.desde.slice(0, 4)) : `Desde ${fFecha(f.desde)}`; };
  return (
    <div className="flex flex-col gap-3">
      <Segmented<Modo> etiqueta="Cómo elegir" valor={modo} onCambio={setModo} opciones={[{ valor: 'rapido', texto: 'Rápido' }, { valor: 'mes', texto: 'Mes o año' }, { valor: 'fechas', texto: 'Fechas' }]} />
      {modo === 'rapido' && (
        <div className="flex flex-col gap-1.5">
          {extras.map((x) => opcion(x.valor, x.texto, x.detalle))}
          <div className="grid grid-cols-2 gap-1.5">{PERIODOS.map(([k, t]) => opcion({ k }, t, fechas(k)))}</div>
        </div>
      )}
      {modo === 'mes' && (
        <ElegirMes valor={mes ?? (anioFijo ? anioFijo + '-00' : null)} max={mesDe(hoy)} onElegir={(m) => onElegir({ k: 'fijo', ...rangoMes(m + '-01') })}
          extra={(a) => <button type="button" aria-pressed={a === anioFijo} onClick={() => onElegir({ k: 'y' + a })} className={cn('h-11 rounded-[10px] border text-[13.5px]', a === anioFijo ? 'border-boton bg-boton font-semibold text-white' : 'border-linea hover:border-pri hover:text-pri')}>Todo el año {a}</button>} />
      )}
      {modo === 'fechas' && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Field etiqueta="Desde" htmlFor="per-desde"><FechaInput id="per-desde" sinCalendario value={r.desde} onChange={(v) => setR((x) => ({ ...x, desde: v }))} /></Field>
            <Field etiqueta="Hasta" htmlFor="per-hasta"><FechaInput id="per-hasta" sinCalendario value={r.hasta} invalido={mal} onChange={(v) => setR((x) => ({ ...x, hasta: v }))} /></Field>
          </div>
          <ElegirDia valor={r.desde} hasta={mal ? undefined : r.hasta} onElegir={(d) => setR(tocarRango(mal ? { desde: '', hasta: '' } : r, d))} />
          <p role="status" className={cn('text-[12.5px]', mal ? 'font-medium text-peligro' : 'text-tinta2')}>{mal ? 'La fecha «Hasta» es anterior a «Desde».' : r.desde && !r.hasta ? 'Toca el último día, o usa solo «Desde».' : 'Toca el primer día y después el último.'}</p>
          <Button className="sticky bottom-0 shrink-0" disabled={mal || (!r.desde && !r.hasta)} onClick={() => onElegir({ k: 'fijo', ...r })}>Usar estas fechas</Button>
        </>
      )}
    </div>
  );
}

/** Botón con el período elegido, que abre una hoja para cambiarlo. */
export function PeriodoInput({ id, valor, onCambio, extras, textoNulo = '', etiqueta }: { id?: string; valor: Periodo | null; onCambio: (p: Periodo | null) => void; extras?: OpcionExtra[]; /** Lo que se lee cuando no hay uno elegido. */ textoNulo?: string; /** Nombre del control, si no tiene un `label`. */ etiqueta?: string }) {
  const [abierto, setAbierto] = useState(false), texto = valor ? textoPeriodo(valor) : textoNulo;
  return (
    <>
      <button id={id} type="button" aria-haspopup="dialog" onClick={() => setAbierto(true)} aria-label={etiqueta ? `${etiqueta}: ${texto}` : undefined} className={CLASE_CONTROL}><CalendarDays size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-pri" /><span className="min-w-0 flex-1 truncate">{texto}</span><ChevronDown size={16} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta2" /></button>
      <Sheet abierto={abierto} onCerrar={() => setAbierto(false)} titulo={etiqueta ?? 'Período'}><ElegirPeriodo valor={valor} extras={extras} onElegir={(p) => { onCambio(p); setAbierto(false); }} /></Sheet>
    </>
  );
}
