/**
 * Gráfico protagonista de las pantallas de Estadísticas: columnas por mes, semana o día (una serie o apiladas).
 * Escribe el valor sobre cada columna cuando cabe; si no, muestra el eje y rotula solo la más alta.
 * Se recorre con el cursor, el dedo o las flechas del teclado, y siempre tiene su tabla equivalente.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChartColumn, Download, Table2 } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { escala, nf } from '@/lib/estadisticas';
import type { EtiquetaTiempo } from '@/lib/estadisticasVistas';
import { cn, descargarCSV, plural } from '@/lib/formato';
import { colorDe } from './colores';
import { Leyenda, TablaSimple, useGlobo, useVisto } from './graficos';

export interface SerieTiempo { n: string; c?: string; v: number[] }
interface Props {
  etiquetas: EtiquetaTiempo[]; series: SerieTiempo[]; aria: string; alto?: number;
  /** Texto de un valor en el detalle y en la tabla (p. ej. «386 h»). */
  txt?: (n: number) => string;
  /** Texto breve sobre la columna. */
  corto?: (n: number) => string;
  /** Control a la izquierda de la leyenda (p. ej. elegir qué dato se grafica). */
  control?: ReactNode;
  /** Línea adicional del detalle para la columna `i`. */
  nota?: (i: number) => string | undefined;
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const n = ref.current; if (!n) return;
    const o = new ResizeObserver(() => setW(n.clientWidth));
    o.observe(n); setW(n.clientWidth);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

export function GraficoTiempo({ etiquetas, series, aria, alto = 240, txt = nf, corto = (n) => nf(n, 0), nota }: Props) {
  const [ref, w] = useAncho<HTMLDivElement>();
  const [vRef, visto] = useVisto<HTMLDivElement>();
  const [act, setAct] = useState<number | null>(null);
  const n = etiquetas.length;
  // Un toque fuera del gráfico cierra el detalle (en táctil no hay «salir» con el cursor).
  useEffect(() => {
    if (act == null) return;
    const f = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setAct(null); };
    document.addEventListener('pointerdown', f);
    return () => document.removeEventListener('pointerdown', f);
  }, [act, ref]);
  useEffect(() => setAct(null), [n]);
  if (!n) return <p className="py-6 text-[13px] text-tinta2">Sin datos para graficar en este período.</p>;

  const tot = etiquetas.map((_, i) => series.reduce((s, x) => s + (x.v[i] || 0), 0));
  const mayor = Math.max(...tot), iMax = tot.indexOf(mayor), todos = w > 0 && w / n >= 42;
  // Con todos los valores a la vista el eje sobra: la columna mayor ocupa todo el alto.
  const sc = todos ? { mx: mayor || 1, n: 1, step: mayor } : escala(mayor);
  const eje = todos ? 0 : 38, celda = (w - eje) / n;
  const conAnio = etiquetas.some((e) => e.anio);
  const cada = Math.max(1, Math.ceil((conAnio ? 22 : 38) / Math.max(celda, 1)));
  const hueco = celda > 14 ? 0 : celda > 5 ? 1 : 0;
  const teclas = (e: KeyboardEvent) => {
    const m: Record<string, number> = { ArrowRight: (act ?? -1) + 1, ArrowLeft: (act ?? n) - 1, Home: 0, End: n - 1 };
    if (e.key === 'Escape') setAct(null);
    else if (e.key in m) { e.preventDefault(); setAct(Math.max(0, Math.min(n - 1, m[e.key]))); }
  };
  const pos = act == null ? 0 : (act + 0.5) / n;

  return (
    <div ref={ref} className="min-w-0">
      <div ref={vRef} role="img" tabIndex={0} aria-label={`${aria}. ${etiquetas[iMax].larga} es el valor más alto: ${txt(tot[iMax])}. Los mismos datos están en «Ver tabla».`}
        onKeyDown={teclas} onBlur={() => setAct(null)} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setAct(null); }} className="rounded-[6px]">
        <div className="relative mt-6" style={{ height: alto, marginLeft: eje }}>
          {Array.from({ length: sc.n + 1 }, (_, k) => (!todos || k === 0) && (
            <div key={k} aria-hidden className={cn('absolute inset-x-0 border-t', k ? 'border-linea/70' : 'border-tinta3/60')} style={{ bottom: `${(k / sc.n) * 100}%` }}>
              {!todos && <span className="absolute -top-2 right-full pr-2 text-[11px] text-tinta3 tabular-nums">{nf(sc.step * k)}</span>}
            </div>
          ))}
          <div className="absolute inset-0 flex">
            {etiquetas.map((e, i) => {
              const h = (tot[i] / sc.mx) * 100, rotulo = tot[i] > 0 && (todos || i === iMax) && act == null;
              return (
                <div key={i} className={cn('relative flex h-full min-w-0 flex-1 items-end justify-center', act === i && 'bg-surf2')} style={{ paddingInline: hueco / 2 }}
                  onPointerEnter={(ev) => { if (ev.pointerType !== 'touch') setAct(i); }} onClick={() => setAct(i)}>
                  {rotulo && <span className={cn('absolute left-1/2 -translate-x-1/2 pb-1 text-[12px] leading-none font-semibold whitespace-nowrap text-tinta tabular-nums', !visto && 'es-espera')} style={{ bottom: `${h}%` }}>{corto(tot[i])}</span>}
                  <div className={cn('flex w-[62%] max-w-[36px] min-w-[2px] flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]', visto ? 'pz-crecer-y' : 'es-espera')} style={{ height: `${h}%`, minHeight: tot[i] ? 2 : 0 }}>
                    {series.map((s) => (s.v[i] > 0 ? <i key={s.n} className="block w-full" style={{ flex: `${s.v[i]} 0 0`, background: colorDe(s.c) }} /> : null))}
                  </div>
                </div>
              );
            })}
          </div>
          {act != null && (
            <div className="pointer-events-none absolute z-10 min-w-[132px] rounded-[10px] bg-tinta px-3 py-2 text-[12px] leading-snug whitespace-nowrap text-fondo sombra"
              style={{ left: `${pos * 100}%`, bottom: `calc(${Math.min((tot[act] / sc.mx) * 100, 72)}% + 10px)`, transform: `translateX(-${pos * 100}%)` }}>
              <div className="opacity-80">{etiquetas[act].larga}</div>
              <div className="text-[15px] font-semibold">{txt(tot[act])}</div>
              {series.length > 1 && series.map((s) => (
                <div key={s.n} className="flex items-center gap-1.5"><i aria-hidden className="h-[3px] w-3 rounded-full" style={{ background: colorDe(s.c) }} /><b className="font-semibold tabular-nums">{txt(s.v[act])}</b><span className="opacity-80">{s.n.toLowerCase()}</span></div>
              ))}
              {nota?.(act) && <div className="opacity-80">{nota(act)}</div>}
            </div>
          )}
        </div>
        <div aria-hidden className={cn('flex', conAnio ? 'h-8' : 'h-5')} style={{ marginLeft: eje }}>
          {etiquetas.map((e, i) => (
            <span key={i} className="relative min-w-0 flex-1">
              {(i % cada === 0 || (e.anio && celda > 5)) && <span className={cn('absolute top-1.5 left-1/2 -translate-x-1/2 text-center text-[11px] leading-[1.25] whitespace-nowrap tabular-nums', act === i ? 'font-semibold text-tinta' : 'text-tinta3')}>{e.corta}{e.anio && !(celda < 34 && etiquetas[i + 1]?.anio) && <span className="block font-semibold text-tinta2">{e.anio}</span>}</span>}
            </span>
          ))}
        </div>
      </div>
      <span className="sr-only" role="status">{act != null ? `${etiquetas[act].larga}: ${txt(tot[act])}` : ''}</span>
    </div>
  );
}

type Celda = string | number;
/** Un gráfico con su leyenda y el botón que lo cambia por la tabla con los mismos datos (con descarga CSV si se indica). */
export function ConTabla({ control, leyenda, cols, filas, csv, children }: { control?: ReactNode; leyenda?: Array<{ n: string; c: string }>; cols: string[]; filas: Celda[][]; csv?: string; children: ReactNode }) {
  const [tabla, setTabla] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <div className={cn('flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1', !control && (leyenda?.length ?? 0) < 2 && '@[640px]:-mt-11')}>
        {control}
        {leyenda && <Leyenda series={leyenda} />}
        <div className="no-imprimir -mr-2.5 ml-auto flex">
          {tabla && csv && <Button variante="fantasma" tam="sm" className="max-lg:h-11" onClick={() => descargarCSV(csv, [cols, ...filas])} icono={<Download size={16} strokeWidth={TRAZO} />}>Descargar para Excel</Button>}
          <Button variante="fantasma" tam="sm" className="max-lg:h-11" aria-pressed={tabla} onClick={() => setTabla((t) => !t)}
            icono={tabla ? <ChartColumn size={16} strokeWidth={TRAZO} /> : <Table2 size={16} strokeWidth={TRAZO} />}>{tabla ? 'Ver gráfico' : 'Ver tabla'}</Button>
        </div>
      </div>
      {tabla ? <TablaSimple cols={cols} filas={filas} /> : children}
    </div>
  );
}
/** Gráfico de columnas con su leyenda y su tabla. */
export function GraficoConTabla({ extra = [], csv, eje = 'Período', ...p }: Props & {
  /** Columnas adicionales de la tabla. */ extra?: Array<{ t: string; v: (i: number) => Celda }>; csv?: string; /** Encabezado de la primera columna de la tabla. */ eje?: string;
}) {
  const txt = p.txt ?? nf, varias = p.series.length > 1;
  return (
    <ConTabla control={p.control} leyenda={p.series.map((s) => ({ n: s.n, c: s.c ?? 'c1' }))} csv={csv}
      cols={[eje, ...(varias ? ['Total'] : []), ...p.series.map((s) => s.n), ...extra.map((x) => x.t)]}
      filas={p.etiquetas.map((e, i) => [e.larga, ...(varias ? [txt(p.series.reduce((s, x) => s + x.v[i], 0))] : []), ...p.series.map((s) => txt(s.v[i])), ...extra.map((x) => x.v(i))])}>
      <GraficoTiempo {...p} />
    </ConTabla>
  );
}

/**
 * Varias series en el tiempo, una por recuadro y todas con la misma escala: se compara la forma de cada una sin apilar colores.
 * Para series que no son partes de un todo o cuando son más de tres.
 */
export function Multiples({ etiquetas, series, aria, unidad }: { etiquetas: EtiquetaTiempo[]; series: SerieTiempo[]; aria: string; /** «parte», «partes». */ unidad: [string, string] }) {
  const { sobre, globo } = useGlobo();
  const mx = Math.max(1, ...series.flatMap((s) => s.v)), n = etiquetas.length;
  const punta = (e: EtiquetaTiempo) => e.corta + (e.anio ? ' ' + e.anio : '');
  return (
    <ConTabla cols={['Período', ...series.map((s) => s.n)]} filas={etiquetas.map((e, i) => [e.larga, ...series.map((s) => s.v[i])])}>
      <ul aria-label={aria} className="grid gap-x-10 gap-y-5 @[560px]:grid-cols-2 @[860px]:grid-cols-3">
        {series.map((s) => {
          const tot = s.v.reduce((a, b) => a + b, 0), top = Math.max(...s.v);
          return (
            <li key={s.n} className="min-w-0">
              <div className="flex items-baseline gap-2 text-[13px]"><span className="min-w-0 flex-1 truncate font-medium">{s.n}</span><span className="text-[12px] text-tinta2">máx. {nf(top)}</span><b className="font-semibold tabular-nums">{nf(tot)}</b></div>
              <div role="img" aria-label={`${s.n}: ${plural(tot, ...unidad)}; el máximo es ${nf(top)}`} className="mt-1.5 flex h-14 items-end border-b border-tinta3/60">
                {s.v.map((v, i) => (
                  <span key={i} className="flex h-full min-w-0 flex-1 items-end justify-center hover:bg-surf2" {...sobre(<span><b>{etiquetas[i].larga}</b>: {plural(v, ...unidad)}</span>)}>
                    {v > 0 && <i className="block w-[70%] max-w-[22px] min-w-[1px] rounded-t-[2px]" style={{ height: `${(v / mx) * 100}%`, minHeight: 2, background: colorDe(s.c) }} />}
                  </span>
                ))}
              </div>
              <div aria-hidden className="mt-1 flex justify-between text-[11px] text-tinta3 tabular-nums"><span>{n > 0 && punta(etiquetas[0])}</span>{n > 1 && <span>{etiquetas[n - 1].corta}</span>}</div>
            </li>
          );
        })}
      </ul>
      {globo}
    </ConTabla>
  );
}
