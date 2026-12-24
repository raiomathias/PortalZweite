import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button, TRAZO, useToast } from '@/components/ui';
import { cn, plural } from '@/lib/formato';
import { Escudo } from '@/illustrations';
import type { DefInforme, Informe, SeccionDato, SeccionTexto } from '@/lib/informe/definicion';
import { dibujar, TIPO_GRAFICO, type RGB, type Trazo } from '@/lib/informe/dibujo';
import { escribir, escribirTotal, esNumero, partesDe, tipoCelda } from '@/lib/informe/formato';
import type { Contenido, Forma, Grafico, TablaInf } from '@/lib/informe/tipos';
import { useEstadisticas } from '../contexto';
import type { InformeEnCurso } from './estado';
import { armar, pdfDe } from './generar';

/** Abre el PDF en otra pestaña (la ventana se pide antes de generar, para que el navegador no la bloquee). */
export function BotonAbrirPdf({ i, className }: { i: InformeEnCurso; className?: string }) {
  const { datos, hoy } = useEstadisticas(), toast = useToast(), [ocupado, setOcupado] = useState(false);
  const abrir = async () => {
    const v = window.open('', '_blank'); setOcupado(true);
    try {
      const url = URL.createObjectURL((await pdfDe(i.def, datos, hoy)).blob);
      if (v) v.location.href = url; else location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch (e) { console.error(e); v?.close(); toast.error('No se pudo abrir el PDF. Prueba con «Descargar PDF».'); } finally { setOcupado(false); }
  };
  return <Button variante="secundario" tam="sm" className={className} cargando={ocupado} disabled={!i.def.bloques.length} onClick={abrir} icono={<ExternalLink size={16} strokeWidth={TRAZO} />}>Abrir PDF</Button>;
}

// ───────── Vista dibujada en pantalla: mismos datos y mismos trazos que el PDF ─────────
const hex = (c?: RGB) => (c ? `rgb(${c.join(' ')})` : 'none');
let lienzo: CanvasRenderingContext2D | null = null;
const medir = (s: string, tam: number, n?: boolean) => { lienzo ??= document.createElement('canvas').getContext('2d'); if (!lienzo) return s.length * tam * 0.5; lienzo.font = `${n ? 700 : 400} ${tam}px Helvetica, Arial, sans-serif`; return lienzo.measureText(s).width; };
function Trazado({ t }: { t: Trazo }) {
  if (t.t === 'rect') return <rect x={t.x} y={t.y} width={t.w} height={t.h} fill={hex(t.f)} stroke={hex(t.b)} strokeWidth={0.5} />;
  if (t.t === 'linea') return <line x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={hex(t.c)} strokeWidth={t.g ?? 0.5} strokeDasharray={t.raya?.join(' ')} />;
  if (t.t === 'punto') return <circle cx={t.x} cy={t.y} r={t.r} fill={hex(t.f)} stroke={hex(t.b)} strokeWidth={1} />;
  return <text x={t.x} y={t.y} fontSize={t.tam} fontWeight={t.n ? 700 : 400} textAnchor={t.a === 'c' ? 'middle' : t.a === 'd' ? 'end' : 'start'} fill={hex(t.c)}>{t.s}</text>;
}
function GraficoSvg({ g, titulo, ancho }: { g: Grafico; titulo: string; ancho: number }) {
  const w = Math.max(270, Math.min(500, ancho / 1.18)), trozos = useMemo(() => dibujar(g, w, medir), [g, w]);
  return <div role="img" aria-label={`${TIPO_GRAFICO[g.tipo]}: ${titulo}`}>{trozos.map((t, k) => <svg key={k} viewBox={`0 0 ${w} ${t.alto}`} className="block w-full overflow-visible" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{t.trazos.map((x, j) => <Trazado key={j} t={x} />)}</svg>)}</div>;
}
const FILAS = 10;
function Tabla({ t }: { t: TablaInf }) {
  const d = (c: TablaInf['cols'][number]) => cn('border border-[#b9c6d8] px-1.5 py-1', c.k === '_p' ? 'text-center font-bold' : esNumero(c.tipo) && 'text-right whitespace-nowrap tabular-nums');
  return (
    <div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla">
        <table className="w-full border-collapse text-[12px] leading-tight">
          <thead><tr>{t.cols.map((c) => <th key={c.k} className="border border-[#b9c6d8] bg-[#ececec] px-1.5 py-1 font-bold">{c.t}</th>)}</tr></thead>
          <tbody>
            {t.filas.slice(0, FILAS).map((f, k) => <tr key={k}>{t.cols.map((c) => <td key={c.k} className={d(c)}>{escribir(f[c.k], tipoCelda(f, c))}</td>)}</tr>)}
            {t.total && <tr className="font-bold">{t.cols.map((c) => <td key={c.k} className={d(c)}>{escribirTotal(t.total, c)}</td>)}</tr>}
          </tbody>
        </table>
      </div>
      {t.filas.length > FILAS && <p className="mt-1 text-[12px] text-[#465365]">… y {plural(t.filas.length - FILAS, 'fila', 'filas')} más en el PDF y el Excel.</p>}
    </div>
  );
}
const Cuerpo = memo(function Cuerpo({ c, forma, titulo, ancho }: { c: Contenido; forma: Forma; titulo: string; ancho: number }) {
  if (c.vacio) return <p className="text-[13.5px] italic">{c.vacio}</p>;
  const notas = c.notas?.map((n) => <p key={n} className="font-serif text-[12.5px] italic">{n}</p>);
  if (c.grupos) return <>{c.grupos.map((g, k) => <div key={k} className="flex flex-col gap-2"><h5 className="font-serif text-[13.5px] font-bold">{g.titulo}</h5><Cuerpo c={g.c} forma={forma} titulo={`${titulo}, ${g.titulo}`} ancho={ancho} /></div>)}{notas}</>;
  const p = partesDe(c, forma);
  return (
    <>
      {p.cifras && <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">{c.cifras!.map((x) => <div key={x.t} className="flex flex-col"><dt className="order-2 text-[12px] leading-snug">{x.t}</dt><dd className="order-1 text-[18px] leading-tight font-bold">{x.txt}</dd>{x.d && <dd className="order-3 text-[11.5px] leading-snug text-[#5e6b7c]">{x.d}</dd>}</div>)}</dl>}
      {p.grafico && <GraficoSvg g={c.grafico!} titulo={titulo} ancho={ancho} />}
      {p.tabla && <Tabla t={p.tabla} />}
      {notas}
    </>
  );
});

/** Ancho del elemento, aunque aparezca o cambie después del primer dibujo (si no, quedaría en 0 y no se vería el contenido). */
export function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0), [nodo, setNodo] = useState<HTMLElement | null>(null);
  useEffect(() => { if (ref.current !== nodo) setNodo(ref.current); });
  useEffect(() => { if (!nodo) return; const o = new ResizeObserver(([x]) => setW(Math.round(x.contentRect.width))); o.observe(nodo); return () => o.disconnect(); }, [nodo]);
  return w;
}
export function CuerpoSeccion({ s, ancho, editable }: { s: SeccionDato; ancho: number; /** Deja lugar para el botón «Cambiar». */ editable?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className={cn(editable && 'min-h-11 pr-28 lg:min-h-8')}><h4 className="font-serif text-[14.5px] leading-snug font-bold uppercase"><span className="mr-1.5">{s.n}.</span><span className="underline underline-offset-2">{s.titulo}</span></h4>{s.aparte && <p className="font-serif text-[12.5px] italic">{s.aparte}</p>}</div>
      {ancho > 0 && <Cuerpo c={s.c} forma={s.forma} titulo={s.titulo} ancho={ancho} />}
    </div>
  );
}
export const CuerpoTexto = ({ s }: { s: SeccionTexto }) => <div className="font-serif text-[14px]">{s.titulo && <h4 className="mb-1 font-bold">{s.titulo}</h4>}<p className="whitespace-pre-line [overflow-wrap:anywhere]">{s.texto}</p></div>;
export function Membrete() {
  return (
    <div className="mb-5 flex items-center gap-3 border-b-2 border-[#111418] pb-2" aria-hidden>
      <p className="min-w-0 flex-1 font-serif text-[9.5px] leading-[1.35] font-bold sm:text-[10.5px]">SEGUNDA COMPAÑÍA DE BOMBEROS "GERMANIA"<br />DEUTSCHE FEUERWEHRKOMPANIE<br />TECHNIK UND UMWELTSCHUTZWACHE<br />STADT "PUERTO MONTT"</p>
      <Escudo tam={44} />
    </div>
  );
}
export function Portada({ inf }: { inf: Informe }) {
  return (
    <div className="text-center">
      <p className="text-left font-serif text-[13px]">{inf.fecha}</p><h3 className="mt-3 font-serif text-[17px] leading-snug font-bold underline underline-offset-2">{inf.titulo}</h3><p className="mt-1 font-serif text-[13px] italic">{inf.periodo}</p>
      {inf.filtros.length > 0 && <p className="font-serif text-[12.5px] italic">Filtros: {inf.filtros.join(' · ')}</p>}
    </div>
  );
}
export const Firmas = ({ inf }: { inf: Informe }) => (inf.firmas.length ? <div className="flex justify-around gap-6 pt-12 font-serif text-[12.5px] font-bold uppercase">{inf.firmas.map((x, k) => <span key={k} className="min-w-0 flex-1 border-t border-[#111418] pt-1 text-center">{x}</span>)}</div> : null);

/** Primera página en pequeño, con los datos reales del portal. Solo se mira. Se dibuja cuando está por verse. */
export function Miniatura({ def }: { def: DefInforme }) {
  const ref = useRef<HTMLDivElement>(null), ancho = useAncho(ref), [cerca, setCerca] = useState(false), w = 600;
  useEffect(() => { const n = ref.current; if (!n || cerca) return; const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) setCerca(true); }, { rootMargin: '300px' }); o.observe(n); return () => o.disconnect(); }, [cerca]);
  return (
    <div ref={ref} aria-hidden {...{ inert: '' }} className="relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[8px] border border-linea bg-white sm:h-[170px] sm:w-full">
      {cerca && ancho > 0 && <div className="absolute top-0 left-0 origin-top-left px-10 py-7 text-[#111418]" style={{ width: w, transform: `scale(${ancho / w})` }}><Primera def={def} ancho={w - 80} /></div>}
    </div>
  );
}
const Primera = memo(function Primera({ def, ancho }: { def: DefInforme; ancho: number }) {
  const { datos, hoy } = useEstadisticas(), inf = useMemo(() => armar({ ...def, bloques: def.bloques.slice(0, 2) }, datos, hoy), [def, datos, hoy]);
  return <div className="flex flex-col gap-6"><Membrete /><Portada inf={inf} />{inf.secciones.map((s) => (s.tipo === 'dato' ? <CuerpoSeccion key={s.id} s={s} ancho={ancho} /> : <CuerpoTexto key={s.id} s={s} />))}</div>;
});
