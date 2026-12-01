/**
 * Gráficos propios de Estadísticas (HTML/CSS y un poco de SVG, sin librerías).
 * Se dibujan al entrar en pantalla, muestran un globo con el detalle al pasar o tocar,
 * y usan solo tokens del tema: el color identifica la serie; los textos van siempre en tinta.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type FocusEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useInView } from 'motion/react';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { escala, nf, pct, type ItemBarra, type Serie } from '@/lib/estadisticas';
import { colorDe } from './colores';

// ───────── Piezas comunes ─────────
/** Marca cuándo el gráfico entra en pantalla (una sola vez) para dibujarlo en ese momento. */
export function useVisto<T extends Element>() {
  const ref = useRef<T>(null);
  const visto = useInView(ref, { once: true, amount: 0.2 });
  return [ref, visto] as const;
}

interface Globo { x: number; y: number; nodo: ReactNode }
/** Globo de detalle: aparece al pasar el cursor, al enfocar o al tocar (en táctil se cierra solo). */
export function useGlobo() {
  const [g, setG] = useState<Globo | null>(null);
  const reloj = useRef<number>();
  const cerrar = useCallback(() => { window.clearTimeout(reloj.current); setG(null); }, []);
  useEffect(() => {
    if (!g) return;
    window.addEventListener('scroll', cerrar, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', cerrar, { capture: true });
  }, [g, cerrar]);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  const abrir = (el: Element, nodo: ReactNode, tactil: boolean) => {
    const r = el.getBoundingClientRect();
    window.clearTimeout(reloj.current);
    setG({ x: r.left + r.width / 2, y: r.top, nodo });
    if (tactil) reloj.current = window.setTimeout(() => setG(null), 2800);
  };
  const sobre = (nodo: ReactNode) => ({
    onPointerEnter: (e: PointerEvent<HTMLElement>) => abrir(e.currentTarget, nodo, e.pointerType === 'touch'),
    onPointerLeave: (e: PointerEvent<HTMLElement>) => { if (e.pointerType !== 'touch') cerrar(); },
    onFocus: (e: FocusEvent<HTMLElement>) => abrir(e.currentTarget, nodo, false),
    onBlur: cerrar,
  });
  const globo = g && createPortal(
    <div role="tooltip" className="pointer-events-none fixed z-[70] max-w-[250px] -translate-x-1/2 -translate-y-full rounded-[10px] bg-tinta px-2.5 py-1.5 text-[12px] leading-snug text-fondo sombra"
      style={{ left: `clamp(132px, ${g.x}px, calc(100vw - 132px))`, top: Math.max(g.y - 8, 70) }}>{g.nodo}</div>, document.body);
  return { sobre, globo };
}
const Cuadro = ({ color }: { color: string }) => <i aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />;

/** Leyenda: solo cuando hay dos o más series. */
export function Leyenda({ series }: { series: Array<{ n: string; c: string }> }) {
  if (series.length < 2) return null;
  return <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-tinta2">{series.map((s) => <span key={s.n} className="flex items-center gap-1.5"><Cuadro color={colorDe(s.c)} />{s.n}</span>)}</div>;
}
const SinDatos = ({ children = 'Sin datos para graficar.' }: { children?: ReactNode }) => <p className="py-3 text-[13px] text-tinta2">{children}</p>;

function DetalleSeries({ titulo, series, i, total, sufijo = '' }: { titulo: string; series: Serie[]; i: number; total?: number; sufijo?: string }) {
  if (series.length === 1) return <span><b>{titulo}</b>: {series[0].v[i] == null ? '—' : nf(series[0].v[i]) + sufijo}</span>;
  return (
    <div className="flex flex-col gap-0.5">
      <b>{titulo}</b>
      {series.map((s) => <span key={s.n} className="flex items-center gap-1.5"><Cuadro color={colorDe(s.c)} />{s.n}: <b className="tabular-nums">{s.v[i] == null ? '—' : nf(s.v[i]) + sufijo}</b></span>)}
      {total != null && <span className="opacity-80">Total: <b className="tabular-nums">{nf(total)}</b></span>}
    </div>
  );
}

/** Marco con líneas guía y eje vertical; el contenido se dibuja encima. */
function Marco({ sc, alto, children }: { sc: { n: number; step: number }; alto: number; children: ReactNode }) {
  return (
    <div className="relative mt-4 mr-2 ml-9" style={{ height: alto }}>
      {Array.from({ length: sc.n + 1 }, (_, k) => (
        <div key={k} aria-hidden className="absolute inset-x-0 border-t border-linea" style={{ bottom: `${(k / sc.n) * 100}%` }}>
          <span className="absolute -top-2 -left-9 w-8 text-right text-[11px] tabular-nums text-tinta3">{nf(sc.step * k)}</span>
        </div>
      ))}
      {children}
    </div>
  );
}

// ───────── Columnas (una serie, apiladas o agrupadas) ─────────
export function Columnas({ labels, series, apilado, alto = 220, aria }: { labels: string[]; series: Serie[]; apilado?: boolean; alto?: number; aria?: string }) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  const esc = useEsEscritorio();
  const { sobre, globo } = useGlobo();
  if (!labels.length) return <SinDatos />;
  const n = labels.length;
  const tot = labels.map((_, i) => (apilado ? series.reduce((s, x) => s + (x.v[i] || 0), 0) : Math.max(...series.map((x) => x.v[i] || 0))));
  const sc = escala(Math.max(...tot));
  const cada = Math.ceil(n / (esc ? 16 : 7));
  const conValor = n <= (esc ? 18 : 9);
  const hueco = n > 90 ? 0 : n > 40 ? 1 : 2;
  const retraso = (i: number): CSSProperties => ({ animationDelay: `${Math.min(i * (400 / n), 400)}ms` });
  return (
    <div className="flex flex-col gap-1.5">
      <Leyenda series={series} />
      <div ref={ref} role="img" aria-label={aria || 'Gráfico de columnas'}>
        <Marco sc={sc} alto={Math.min(alto, esc ? alto : 200)}>
          <div className="absolute inset-0 flex items-end" style={{ gap: hueco }}>
            {labels.map((l, i) => (
              <div key={i} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-[4px] hover:bg-[color-mix(in_srgb,var(--pz-pri)_8%,transparent)]"
                {...sobre(<DetalleSeries titulo={l} series={series} i={i} total={apilado && series.length > 1 ? tot[i] : undefined} />)}>
                {conValor && tot[i] > 0 && <span className={cn('mb-0.5 text-[11px] leading-none font-semibold tabular-nums text-tinta', !visto && 'es-espera')}>{nf(tot[i])}</span>}
                {apilado || series.length === 1 ? (
                  <div className={cn('flex w-[72%] max-w-[34px] min-w-[2px] flex-col-reverse gap-px overflow-hidden rounded-t-[4px]', visto ? 'pz-crecer-y' : 'es-espera')}
                    style={{ height: `${(tot[i] / sc.mx) * 100}%`, minHeight: tot[i] > 0 ? 2 : 0, ...retraso(i) }}>
                    {series.map((s) => ((s.v[i] || 0) > 0 ? <i key={s.n} className="block w-full" style={{ flex: `${s.v[i]} 0 0`, background: colorDe(s.c) }} /> : null))}
                  </div>
                ) : (
                  <div className="flex h-full w-[84%] max-w-[44px] items-end gap-px">
                    {series.map((s) => <i key={s.n} className={cn('block min-w-[2px] flex-1 rounded-t-[3px]', visto ? 'pz-crecer-y' : 'es-espera')} style={{ height: `${((s.v[i] || 0) / sc.mx) * 100}%`, minHeight: (s.v[i] || 0) > 0 ? 2 : 0, background: colorDe(s.c), ...retraso(i) }} />)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Marco>
        <div aria-hidden className="mr-2 ml-9 flex pt-1" style={{ gap: hueco }}>
          {labels.map((l, i) => <span key={i} className="relative h-4 min-w-0 flex-1">{i % cada === 0 && <span className="absolute left-1/2 -translate-x-1/2 text-[10.5px] whitespace-nowrap tabular-nums text-tinta3">{l}</span>}</span>)}
        </div>
      </div>
      {globo}
    </div>
  );
}

// ───────── Líneas ─────────
export function Lineas({ labels, series, alto = 200, aria }: { labels: string[]; series: Serie[]; alto?: number; aria?: string }) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  const esc = useEsEscritorio();
  const { sobre, globo } = useGlobo();
  if (!labels.length) return <SinDatos />;
  const n = labels.length;
  const sc = escala(Math.max(...series.map((s) => Math.max(...s.v.map((x) => x || 0)))));
  const X = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const Y = (v: number) => (v / sc.mx) * 100;
  const cada = Math.ceil(n / (esc ? 12 : 6));
  const ancho = 100 / Math.max(n - 1, 1);
  return (
    <div className="flex flex-col gap-1.5">
      <Leyenda series={series} />
      <div ref={ref} role="img" aria-label={aria || 'Gráfico de líneas'} className="px-2">
        <Marco sc={sc} alto={alto}>
          <div className="absolute inset-0 transition-[clip-path] duration-[900ms] ease-out" style={{ clipPath: visto ? 'inset(-10px -10px -10px -10px)' : 'inset(-10px 100% -10px -10px)' }}>
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              {series.map((s) => {
                const tramos: string[][] = []; let t: string[] = [];
                s.v.forEach((v, i) => { if (v == null) { if (t.length) tramos.push(t); t = []; } else t.push(`${X(i)},${100 - Y(v)}`); });
                if (t.length) tramos.push(t);
                return tramos.filter((x) => x.length > 1).map((x, j) => <polyline key={s.n + j} points={x.join(' ')} fill="none" stroke={colorDe(s.c)} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />);
              })}
            </svg>
            {n <= 40 && series.map((s) => s.v.map((v, i) => (v == null ? null : <i key={s.n + i} className="absolute size-[7px] -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-surf" style={{ left: `${X(i)}%`, bottom: `${Y(v)}%`, background: colorDe(s.c) }} />)))}
          </div>
          {labels.map((l, i) => (
            <div key={i} className="absolute inset-y-0 -translate-x-1/2 hover:bg-[color-mix(in_srgb,var(--pz-pri)_8%,transparent)]" style={{ left: `${X(i)}%`, width: `${ancho}%` }}
              {...sobre(<DetalleSeries titulo={l} series={series} i={i} />)} />
          ))}
        </Marco>
        <div aria-hidden className="relative mr-2 ml-9 h-5 pt-1">
          {labels.map((l, i) => (i % cada === 0 ? <span key={i} className="absolute -translate-x-1/2 text-[10.5px] whitespace-nowrap tabular-nums text-tinta3" style={{ left: `${X(i)}%` }}>{l}</span> : null))}
        </div>
      </div>
      {globo}
    </div>
  );
}

// ───────── Dona con leyenda ─────────
export function Dona({ items, centro = 'total', aria }: { items: Array<{ label: string; v: number; c: string }>; centro?: string; aria?: string }) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  const [sel, setSel] = useState<number | null>(null);
  const tot = items.reduce((s, i) => s + i.v, 0);
  if (!tot) return <SinDatos>Sin datos.</SinDatos>;
  const R = 56, C = 2 * Math.PI * R;
  let off = 0;
  const activo = sel != null ? items[sel] : null;
  return (
    <div ref={ref} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
      <svg viewBox="0 0 160 160" role="img" aria-label={aria || `Distribución de ${nf(tot)} ${centro}`} className="size-[150px] shrink-0">
        <circle r={R} cx={80} cy={80} fill="none" stroke="var(--pz-surf2)" strokeWidth={24} />
        {items.map((it, i) => {
          if (!it.v) return null;
          const len = (C * it.v) / tot, hueco = items.length > 1 ? 2 : 0, arco = Math.max(len - hueco, 0.5), desde = off;
          off += len;
          return <circle key={it.label} r={R} cx={80} cy={80} fill="none" stroke={colorDe(it.c)} strokeWidth={sel === i ? 28 : 24}
            strokeDasharray={visto ? `${arco} ${C - arco}` : `0 ${C}`} strokeDashoffset={-desde} transform="rotate(-90 80 80)"
            className="cursor-pointer transition-[stroke-dasharray,stroke-width] duration-700 ease-out" style={{ transitionDelay: visto ? `${i * 60}ms` : undefined }}
            onPointerEnter={() => setSel(i)} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setSel(null); }} onClick={() => setSel(sel === i ? null : i)} />;
        })}
        <text x={80} y={activo ? 76 : 79} textAnchor="middle" className="titulo fill-tinta text-[24px] tabular-nums">{nf(activo ? activo.v : tot)}</text>
        <text x={80} y={activo ? 93 : 96} textAnchor="middle" className="fill-tinta3 text-[11px]">{activo ? nf(pct(activo.v, tot)) + ' %' : centro}</text>
      </svg>
      <ul className="grid min-w-[170px] flex-1 grid-cols-[auto_1fr_auto_auto] items-center gap-x-2 gap-y-1.5 text-[13px]">
        {items.map((it, i) => (it.v ? (
          <li key={it.label} className={cn('contents', sel != null && sel !== i && '[&>*]:opacity-55')} onPointerEnter={() => setSel(i)} onPointerLeave={() => setSel(null)}>
            <Cuadro color={colorDe(it.c)} /><span className="min-w-0 [overflow-wrap:anywhere]">{it.label}</span><b className="text-right tabular-nums">{nf(it.v)}</b><span className="text-right tabular-nums text-tinta2">{nf(pct(it.v, tot))} %</span>
          </li>
        ) : null))}
      </ul>
    </div>
  );
}

// ───────── Barras horizontales ─────────
const PODIO = ['var(--color-oro-400)', 'var(--pz-plata)', 'var(--pz-bronce)'];
export function BarrasH({ items }: { items: ItemBarra[] }) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  const { sobre, globo } = useGlobo();
  if (!items.length) return <SinDatos>Sin datos.</SinDatos>;
  const mx = Math.max(...items.map((i) => i.v)) || 1;
  const largo = items.some((i) => i.label.length > 12);
  const barra = (it: ItemBarra, i: number) => (
    <div className="h-3 min-w-0 rounded-r-[4px] bg-surf2">
      <div className={cn('h-full min-w-[2px] rounded-r-[4px]', visto ? 'pz-crecer-x' : 'es-espera')} style={{ width: `${(it.v / mx) * 100}%`, background: colorDe(it.c), animationDelay: `${Math.min(i * 35, 420)}ms`, minWidth: it.v ? 2 : 0 }} />
    </div>
  );
  const puesto = (it: ItemBarra) => (it.puesto == null ? null : (
    <span className={cn('grid size-[22px] shrink-0 place-items-center rounded-full text-[11.5px] font-bold tabular-nums', it.puesto < 3 ? 'text-azul-950' : 'bg-surf2 text-tinta2')} style={it.puesto < 3 ? { background: PODIO[it.puesto] } : undefined}>{it.puesto + 1}</span>
  ));
  const valor = (it: ItemBarra) => <span className="text-[12.5px] whitespace-nowrap tabular-nums text-tinta2">{it.txt != null ? it.txt : nf(it.v)}</span>;
  return (
    <div ref={ref} className={largo ? 'flex flex-col gap-2.5' : 'grid grid-cols-[minmax(52px,auto)_1fr_auto] items-center gap-x-2.5 gap-y-2 text-[13px]'}>
      {items.map((it, i) => {
        const tip = sobre(it.tip || `${it.label}: ${nf(it.v)}`);
        return largo ? (
          <div key={i} className="flex flex-col gap-1" {...tip}>
            <div className="flex items-center gap-2 text-[13px]">{puesto(it)}<span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{it.label}</span>{valor(it)}</div>
            {barra(it, i)}
          </div>
        ) : (
          <div key={i} className="contents" {...tip}><span className="flex items-center gap-2 font-semibold">{puesto(it)}{it.label}</span>{barra(it, i)}{valor(it)}</div>
        );
      })}
      {globo}
    </div>
  );
}

// ───────── Mapa de calor ─────────
export function Calor({ filas, cols, M, aria }: { filas: string[]; cols: string[]; M: number[][]; aria?: string }) {
  const [ref, visto] = useVisto<HTMLDivElement>();
  const { sobre, globo } = useGlobo();
  let mx = 1; M.forEach((r) => r.forEach((v) => { if (v > mx) mx = v; }));
  if (!filas.length) return <SinDatos>Sin datos.</SinDatos>;
  return (
    <div ref={ref} role="img" aria-label={aria || 'Mapa de calor'} className="grid gap-[2px] text-[12px]" style={{ gridTemplateColumns: `minmax(34px, max-content) repeat(${cols.length}, minmax(0, 1fr))` }}>
      <span />
      {cols.map((c) => <span key={c} className="grid place-items-center px-0.5 pb-0.5 text-center text-[11px] leading-tight tabular-nums text-tinta3">{c}</span>)}
      {filas.map((r, i) => [
        <span key={r} className="flex max-w-[120px] items-center pr-1.5 text-[11.5px] leading-tight [overflow-wrap:anywhere] text-tinta2">{r}</span>,
        ...M[i].map((v, j) => {
          const t = v / mx;
          return (
            <span key={r + j} className={cn('grid h-[30px] place-items-center rounded-[4px] font-semibold tabular-nums transition-opacity duration-500', !visto && 'es-espera')}
              style={{ background: v ? `color-mix(in srgb, var(--pz-c1) ${Math.round(12 + t * 88)}%, var(--pz-surf2))` : 'var(--pz-surf2)', color: t > 0.5 ? 'var(--pz-heat-ink)' : 'var(--pz-tinta)', transitionDelay: `${i * 40 + j * 25}ms` }}
              {...sobre(<span><b>{r}</b> · {cols[j]}: <b className="tabular-nums">{nf(v)}</b></span>)}>{v ? nf(v) : ''}</span>
          );
        }),
      ])}
      {globo}
    </div>
  );
}

// ───────── Alternativa «Ver tabla» ─────────
export function TablaSimple({ cols, filas }: { cols: string[]; filas: Array<Array<string | number>> }) {
  return (
    <div className="max-h-[320px] overflow-auto rounded-[12px] border border-linea">
      <table className="w-full border-collapse text-[13px]">
        <thead className="sticky top-0 bg-surf"><tr>{cols.map((c, i) => <th key={i} scope="col" className={cn('border-b border-linea px-3 py-2 text-xs font-semibold whitespace-nowrap text-tinta3', i ? 'text-right' : 'text-left')}>{c}</th>)}</tr></thead>
        <tbody>
          {filas.map((f, i) => <tr key={i} className="border-b border-linea last:border-b-0">{f.map((v, j) => <td key={j} className={cn('px-3 py-1.5', j ? 'text-right tabular-nums' : 'text-left')}>{typeof v === 'number' ? nf(v) : v}</td>)}</tr>)}
          {!filas.length && <tr><td colSpan={cols.length} className="px-3 py-4 text-center text-tinta2">Sin datos.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
