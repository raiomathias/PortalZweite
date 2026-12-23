/**
 * Gráficos propios de Estadísticas (HTML/CSS y un poco de SVG, sin librerías).
 * Se dibujan al entrar en pantalla, muestran un globo con el detalle al pasar o tocar,
 * y usan solo tokens del tema: el color identifica la serie; los textos van siempre en tinta.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent, type FocusEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useInView } from 'motion/react';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { escala, nf, type Serie } from '@/lib/estadisticas';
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
    <div>
      <div ref={ref} role="img" aria-label={aria || 'Gráfico de líneas'} className="px-2">
        <Marco sc={sc} alto={alto}>
          <div className="absolute inset-0 transition-[clip-path] duration-[900ms] ease-out print:[clip-path:none]! print:transition-none" style={{ clipPath: visto ? 'inset(-10px -10px -10px -10px)' : 'inset(-10px 100% -10px -10px)' }}>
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

// ───────── Mapa de calor ─────────
/** Tabla de cantidades con fondo proporcional: se lee igual con el color, con los números o con un lector de pantalla. */
export function Calor({ filas, cols, M, aria }: { filas: string[]; cols: string[]; M: number[][]; aria: string }) {
  const { sobre, globo } = useGlobo();
  let mx = 1; M.forEach((r) => r.forEach((v) => { if (v > mx) mx = v; }));
  if (!filas.length) return <SinDatos>Sin datos.</SinDatos>;
  const largo = Math.min(Math.max(...filas.map((f) => f.length)) * 7 + 14, 130), denso = cols.length > 12;
  return (
    <>
      <table aria-label={aria} className="w-full table-fixed border-separate border-spacing-[2px] text-[12px]">
        <colgroup><col style={{ width: largo }} />{cols.map((c) => <col key={c} />)}</colgroup>
        <thead><tr><td />{cols.map((c) => <th key={c} scope="col" className="px-0 pb-0.5 text-center text-[11px] leading-tight font-normal text-tinta2 tabular-nums">{c}</th>)}</tr></thead>
        <tbody>
          {filas.map((r, i) => (
            <tr key={r}>
              <th scope="row" className="pr-1.5 text-left text-[12px] leading-tight font-normal [overflow-wrap:anywhere] text-tinta2">{r}</th>
              {M[i].map((v, j) => {
                const t = v / mx;
                return (
                  <td key={j} className={cn('h-[28px] rounded-[4px] p-0 text-center font-semibold tabular-nums', denso && 'text-[11px]')}
                    style={{ background: v ? `color-mix(in srgb, var(--pz-c1) ${Math.round(12 + t * 88)}%, var(--pz-surf2))` : 'var(--pz-surf2)', color: t > 0.7 ? 'var(--pz-heat-ink)' : 'var(--pz-tinta)' }}
                    {...sobre(<span><b>{r}</b> · {cols[j]}: <b className="tabular-nums">{nf(v)}</b></span>)}>{v ? nf(v) : <span className="sr-only">0</span>}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {globo}
    </>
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
