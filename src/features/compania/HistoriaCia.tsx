import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { useQuery } from '@tanstack/react-query';
import { Download, Pause, Play, RotateCcw, X } from 'lucide-react';
import * as api from '@/api';
import type { ResumenCia } from '@/api/types';
import escudoUrl from '@/illustrations/escudo.webp';
import { ExportarVideo } from '@/lib/video/ExportarVideo';
import { armarHistoria, dibujarCuadro, durDe, indiceEn, Pintor, prepararLienzo, type Historia } from '@/lib/video/lienzo';
import { laminasCia } from './laminas';
import '@/features/perfil/resumen/resumen.css';

const MARCA = '2ª Compañía de Bomberos «Germania» · Puerto Montt';
const mensajeError = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un problema inesperado. Intenta de nuevo.');

export interface PropsHistoriaCia { abierto: boolean; onCerrar: () => void; anio: number; enCurso: boolean }

/** «La Segunda en <año>»: historia de la compañía dibujada en canvas, con «Descargar animación» al final. */
export function HistoriaCia({ abierto, onCerrar, anio, enCurso }: PropsHistoriaCia) {
  return (
    <Dialog.Root open={abierto} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <Dialog.Portal>
        <Dialog.Content className="rs rs-telon" aria-describedby={undefined}
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus?.(); }}>
          <Dialog.Title className="sr-only">La Segunda en {anio}</Dialog.Title>
          {abierto && <Cargador anio={anio} enCurso={enCurso} onCerrar={onCerrar} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Cargador({ anio, enCurso, onCerrar }: { anio: number; enCurso: boolean; onCerrar: () => void }) {
  const q = useQuery({ queryKey: ['resumen-cia', anio], queryFn: () => api.pdResumenCia(anio), staleTime: 5 * 60_000 });
  const escudo = useQuery({ queryKey: ['lienzo-escudo'], queryFn: () => prepararLienzo(escudoUrl), staleTime: Infinity });
  if (q.data && escudo.data) return <Reproductor r={q.data} enCurso={enCurso} escudo={escudo.data} onCerrar={onCerrar} />;
  return (
    <div className="rs-historia" style={{ background: '#0b2a52' }}>
      <div className="rs-cabecera"><span style={{ flex: 1 }} /><button type="button" className="rs-ic" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button></div>
      <div className="rs-estado" role={q.isError ? 'alert' : 'status'}>
        {q.isError ? (
          <div style={{ display: 'grid', gap: 14, justifyItems: 'center' }}>
            <p>No pudimos preparar el resumen. {mensajeError(q.error)}</p>
            <button type="button" className="rs-btn oro" onClick={() => void q.refetch()}>Reintentar</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14, justifyItems: 'center' }}><span className="rs-giro" /><p>Preparando el {anio} de la compañía…</p></div>
        )}
      </div>
    </div>
  );
}

function Reproductor({ r, enCurso, escudo, onCerrar }: { r: ResumenCia; enCurso: boolean; escudo: HTMLImageElement; onCerrar: () => void }) {
  const historia = useMemo<Historia>(() => armarHistoria(laminasCia(r, enCurso), MARCA), [r, enCurso]);
  const n = historia.laminas.length;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const barras = useRef<Array<HTMLElement | null>>([]);
  const t = useRef(0);
  const pausado = useRef(false);
  const [idx, setIdx] = useState(0);
  const [enPausa, setEnPausa] = useState(false);
  const [video, setVideo] = useState(false);
  const final = idx === n - 1;

  const pausar = (v: boolean) => { pausado.current = v; setEnPausa(v); };
  const ir = (i: number) => { t.current = historia.inicios[Math.max(0, Math.min(n - 1, i))]; };

  useEffect(() => {
    const cv = lienzo.current; if (!cv) return;
    const p = new Pintor(cv.getContext('2d')!, escudo);
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, ult = 0, iPrev = -1;
    const marco = (ahora: number) => {
      if (ult && !pausado.current) t.current = Math.min(historia.total - 0.001, t.current + (ahora - ult) / 1000);
      ult = ahora;
      const i = indiceEn(historia, t.current);
      // Con movimiento reducido, cada lámina se muestra ya completa.
      dibujarCuadro(p, historia, reducido ? historia.inicios[i] + durDe(historia, i) - 0.01 : t.current);
      barras.current.forEach((b, k) => { if (b) b.style.width = k < i ? '100%' : k > i ? '0%' : `${Math.min(1, (t.current - historia.inicios[i]) / durDe(historia, i)) * 100}%`; });
      if (i !== iPrev) { iPrev = i; setIdx(i); }
      raf = requestAnimationFrame(marco);
    };
    raf = requestAnimationFrame(marco);
    return () => cancelAnimationFrame(raf);
  }, [historia, escudo]);

  // Se pausa si la app pasa a segundo plano o mientras se arma el video.
  useEffect(() => {
    const f = () => { if (document.hidden) pausar(true); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (video) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(indiceEn(historia, t.current) + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(indiceEn(historia, t.current) - 1); }
      else if (e.key === ' ' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') { e.preventDefault(); pausar(!pausado.current); }
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [historia, video]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mantener presionado pausa; un toque corto avanza o retrocede.
  const presion = useRef<{ t: ReturnType<typeof setTimeout> | null; larga: boolean }>({ t: null, larga: false });
  const zona = (dir: 1 | -1) => ({
    onPointerDown: () => { presion.current.larga = false; presion.current.t = setTimeout(() => { presion.current.larga = true; pausar(true); }, 280); },
    onPointerUp: () => { if (presion.current.t) clearTimeout(presion.current.t); if (presion.current.larga) pausar(false); },
    onPointerLeave: () => { if (presion.current.t) clearTimeout(presion.current.t); if (presion.current.larga) { pausar(false); presion.current.larga = false; } },
    onClick: () => { if (presion.current.larga) { presion.current.larga = false; return; } ir(indiceEn(historia, t.current) + dir); },
  });

  const fondo = historia.laminas[idx].fondo;
  return (
    <div className="rs-historia" style={{ background: `linear-gradient(${fondo.join(', ')})` }} aria-roledescription="historia" aria-label={`Lámina ${idx + 1} de ${n}`}>
      <canvas ref={lienzo} width={1080} height={1920} className="absolute inset-0 h-full w-full object-contain"
        role="img" aria-label={`La Segunda en ${r.anio}: ${r.total} emergencias`} />
      <div className="rs-progreso" aria-hidden>{historia.laminas.map((_, k) => <span key={k}><b ref={(el) => { barras.current[k] = el; }} /></span>)}</div>
      <div className="rs-cabecera">
        <span style={{ flex: 1 }} />
        {!final && (
          <button type="button" className="rs-ic" onClick={() => pausar(!enPausa)} aria-label={enPausa ? 'Reanudar' : 'Pausar'}>
            {enPausa ? <Play size={16} fill="#fff" /> : <Pause size={16} fill="#fff" />}
          </button>
        )}
        <button type="button" className="rs-ic" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
      </div>
      <div className="rs-zonas">
        <button type="button" className="rs-zona" aria-label="Lámina anterior" {...zona(-1)} />
        <button type="button" className="rs-zona" aria-label="Lámina siguiente" {...zona(1)} />
      </div>
      {final && (
        <div className="rs-pie">
          <button type="button" className="rs-btn sec" onClick={() => { pausar(false); ir(0); }}><RotateCcw size={16} />Ver de nuevo</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="rs-btn oro" onClick={() => { pausar(true); setVideo(true); }}><Download size={16} />Descargar animación</button>
        </div>
      )}
      {video && (
        <ExportarVideo historia={historia} escudoUrl={escudoUrl} nombre={`segunda-${r.anio}-compania`} titulo={`La Segunda en ${r.anio}`}
          onCerrar={() => setVideo(false)} />
      )}
    </div>
  );
}
