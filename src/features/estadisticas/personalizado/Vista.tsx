import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ExternalLink } from 'lucide-react';
import { Aviso, Button, Spinner, TRAZO, useToast } from '@/components/ui';
import { cn, plural } from '@/lib/formato';
import { useRetardo } from '@/lib/hooks';
import type { Informe, SeccionDato } from '@/lib/informe/definicion';
import { dibujar, TIPO_GRAFICO, type RGB, type Trazo } from '@/lib/informe/dibujo';
import { escribir, escribirTotal, esNumero, partesDe, tipoCelda } from '@/lib/informe/formato';
import type { Contenido, Forma, Grafico, TablaInf } from '@/lib/informe/tipos';
import { useEstadisticas } from '../contexto';
import type { InformeEnCurso } from './estado';
import { armar, pdfDe } from './generar';

/** ¿Este navegador muestra un PDF dentro de la página? En celulares no, o solo la primera hoja: ahí se dibuja en pantalla. */
export const muestraPdf = () => typeof navigator !== 'undefined' && !!navigator.pdfViewerEnabled && matchMedia('(pointer: fine)').matches;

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

/** El PDF real junto al informe que se arma. Se regenera cuando se deja de escribir; lo que llega tarde se descarta. */
export function VistaPdf({ i }: { i: InformeEnCurso }) {
  const { datos, hoy } = useEstadisticas();
  const [espera, setEspera] = useState(500);
  const def = useRetardo(i.def, espera);
  const [r, setR] = useState<{ url: string; paginas: Record<string, number>; n: number } | null>(null);
  const [fallo, setFallo] = useState(false);
  const [vistas, setVistas] = useState<[string, string]>(['', '']), [frente, setFrente] = useState(0);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    if (!def.bloques.length) { setR(null); return; }
    let vigente = true; const t0 = performance.now();
    pdfDe(def, datos, hoy).then(({ blob, paginas }) => {
      if (!vigente) return;
      const url = URL.createObjectURL(blob); urls.current.push(url);
      // Quedan las dos últimas: la que se ve y la que está entrando.
      while (urls.current.length > 2) URL.revokeObjectURL(urls.current.shift()!);
      setR({ url, paginas, n: 0 }); setFallo(false); setEspera(Math.min(2500, Math.max(500, (performance.now() - t0) * 2)));
    }).catch((e) => { console.error(e); if (vigente) setFallo(true); });
    return () => { vigente = false; };
  }, [def, datos, hoy]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  // La página del elemento abierto queda a la vista. La nueva versión carga detrás y pasa adelante cuando está lista, sin parpadeo.
  const pag = (r && i.abierto && r.paginas[i.abierto]) || 1, src = r ? `${r.url}#page=${pag}&toolbar=0&navpanes=0&view=FitH` : '';
  useEffect(() => { if (src) setVistas((v) => { if (v[frente] === src) return v; const n: [string, string] = [...v]; n[1 - frente] = src; return n; }); }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const generando = i.def !== def;
  return (
    <div className="relative h-full overflow-hidden bg-surf2">
      {i.def.bloques.length ? vistas.map((u, k) => u && (
        <iframe key={k + u} src={u} title={k === frente ? 'Vista previa del PDF' : 'Cargando la vista previa'} aria-hidden={k !== frente} tabIndex={k === frente ? 0 : -1}
          onLoad={() => { if (k !== frente && u === src) setTimeout(() => setFrente(k), 120); }} className={cn('absolute inset-0 size-full border-0', k === frente ? 'z-[1]' : 'z-0')} />
      )) : <p className="grid h-full place-items-center px-8 text-center text-[13.5px] text-tinta2">Aquí verás el PDF a medida que armes el informe.</p>}
      {i.def.bloques.length > 0 && (generando || !r) && !fallo && <div role="status" className="absolute top-2 right-2 z-[2] flex items-center gap-2 rounded-[8px] bg-surf px-2.5 py-1.5 text-[12.5px] text-tinta2 sombra"><Spinner className="size-3.5" />Actualizando</div>}
      {fallo && <Aviso tono="peligro" className="absolute inset-x-3 top-3 z-[2]">No se pudo generar la vista previa. Cambia o quita el último elemento e intenta de nuevo.</Aviso>}
    </div>
  );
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
const FILAS = 15;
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
      {t.filas.length > FILAS && <p className="mt-1 text-[12px] text-[#465365]">Aquí se ven {FILAS} de {plural(t.filas.length, 'fila', 'filas')}. En el PDF van todas.</p>}
    </div>
  );
}
function Cuerpo({ c, forma, titulo, ancho }: { c: Contenido; forma: Forma; titulo: string; ancho: number }) {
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
}
function Seccion({ s, ancho }: { s: SeccionDato; ancho: number }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div><h4 className="font-serif text-[14.5px] leading-snug font-bold uppercase"><span className="mr-1.5">{s.n}.</span><span className="underline underline-offset-2">{s.titulo}</span></h4>{s.aparte && <p className="font-serif text-[12.5px] italic">{s.aparte}</p>}</div>
      <Cuerpo c={s.c} forma={s.forma} titulo={s.titulo} ancho={ancho} />
    </section>
  );
}
export function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => { const n = ref.current; if (!n) return; const o = new ResizeObserver(([x]) => setW(Math.round(x.contentRect.width))); o.observe(n); setW(Math.round(n.clientWidth)); return () => o.disconnect(); }, [ref]);
  return w;
}
export function VistaPantalla({ i }: { i: InformeEnCurso }) {
  const { datos, hoy } = useEstadisticas(), def = useRetardo(i.def, 300), caja = useRef<HTMLDivElement>(null), ancho = useAncho(caja);
  const inf: Informe = useMemo(() => armar(def, datos, hoy), [def, datos, hoy]);
  if (!i.def.bloques.length) return <p className="px-6 py-14 text-center text-[13.5px] text-tinta2">Aquí verás el informe a medida que lo armes.</p>;
  return (
    <div className="bg-white px-4 py-5 text-[#111418] sm:px-8" role="document" aria-label="Vista previa del informe">
      <div ref={caja} className="flex flex-col gap-6">
        <div className="text-center"><p className="text-left font-serif text-[13px]">{inf.fecha}</p><h3 className="mt-3 font-serif text-[16px] leading-snug font-bold underline underline-offset-2">{inf.titulo}</h3><p className="mt-1 font-serif text-[13px] italic">{inf.periodo}</p>{inf.filtros.length > 0 && <p className="font-serif text-[12.5px] italic">Filtros: {inf.filtros.join(' · ')}</p>}</div>
        {ancho > 0 && inf.secciones.map((s) => (s.tipo === 'texto' ? <section key={s.id} className="font-serif text-[14px]">{s.titulo && <h4 className="mb-1 font-bold">{s.titulo}</h4>}<p className="whitespace-pre-line">{s.texto}</p></section> : <Seccion key={s.id} s={s} ancho={ancho} />))}
        {inf.firmas.length > 0 && <div className="flex justify-around gap-4 pt-8 font-serif text-[12.5px] font-bold uppercase">{inf.firmas.map((x, k) => <span key={k} className="min-w-0 flex-1 border-t border-[#111418] pt-1 text-center">{x}</span>)}</div>}
      </div>
    </div>
  );
}
