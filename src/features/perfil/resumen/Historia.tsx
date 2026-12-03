import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { useQuery } from '@tanstack/react-query';
import { Download, Pause, Play, RotateCcw, Share2, X } from 'lucide-react';
import * as api from '@/api';
import type { ResumenAnual } from '@/api/types';
import escudoUrl from '@/illustrations/escudo.webp';
import { ESTILO, laminasDe, type IdLamina } from './datos';
import { ContenidoLamina } from './Laminas';
import { compartirImagen, imagenDe, nombreArchivo } from './compartir';
import { ExportarVideo } from '@/lib/video/ExportarVideo';
import { armarHistoria } from '@/lib/video/lienzo';
import { laminasVoluntario } from './video';
import './resumen.css';

const DURACION = 6500;
const MARCA = '2ª Compañía de Bomberos «Germania» · Puerto Montt';
const mensajeError = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un problema inesperado. Intenta de nuevo.');
const ETIQUETA: Record<IdLamina, string> = {
  portada: 'portada', emergencias: 'emergencias', horas: 'horas', tipos: 'tipos', guardias: 'guardias',
  mes: 'mes', compartidos: 'llamados-compartidos', dupla: 'dupla', insignias: 'insignias', resumen: 'resumen',
};

export interface PropsHistoria { abierto: boolean; onCerrar: () => void; anio: number; enCurso: boolean; clave: string | null }

/** «Tu año en la Segunda»: historia a pantalla completa con un botón «Compartir» en cada lámina. */
export function HistoriaAnual({ abierto, onCerrar, anio, enCurso, clave }: PropsHistoria) {
  const [fondo, setFondo] = useState(ESTILO.portada.fondo);
  return (
    <Dialog.Root open={abierto} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <Dialog.Portal>
        <Dialog.Content className="rs rs-telon" style={{ background: fondo }} aria-describedby={undefined}
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus?.(); }}>
          <Dialog.Title className="sr-only">Tu {anio} en la Segunda</Dialog.Title>
          {abierto && <Cargador key={`${anio}-${clave ?? 'yo'}`} anio={anio} enCurso={enCurso} clave={clave} onCerrar={onCerrar} onFondo={setFondo} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Cargador({ anio, enCurso, clave, onCerrar, onFondo }: { anio: number; enCurso: boolean; clave: string | null; onCerrar: () => void; onFondo: (f: string) => void }) {
  const q = useQuery({ queryKey: ['resumen-anual', anio, clave ?? ''], queryFn: () => api.pdResumenAnual(anio, clave), staleTime: 5 * 60_000 });
  if (q.data) return <Reproductor r={q.data} enCurso={enCurso} onCerrar={onCerrar} onFondo={onFondo} />;
  return (
    <div className="rs-historia" style={{ background: ESTILO.portada.fondo }}>
      <div className="rs-cabecera"><span style={{ flex: 1 }} /><button type="button" className="rs-ic" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button></div>
      <div className="rs-estado" role={q.isError ? 'alert' : 'status'}>
        {q.isError ? (
          <div style={{ display: 'grid', gap: 14, justifyItems: 'center' }}>
            <p>No pudimos preparar el resumen. {mensajeError(q.error)}</p>
            <button type="button" className="rs-btn oro" onClick={() => void q.refetch()}>Reintentar</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14, justifyItems: 'center' }}><span className="rs-giro" /><p>Preparando tu {anio}…</p></div>
        )}
      </div>
    </div>
  );
}

function Reproductor({ r, enCurso, onCerrar, onFondo }: { r: ResumenAnual; enCurso: boolean; onCerrar: () => void; onFondo: (f: string) => void }) {
  const lista = useMemo(() => laminasDe(r), [r]);
  const [idx, setIdx] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [video, setVideo] = useState(false);
  const historiaVideo = useMemo(() => armarHistoria(laminasVoluntario(r, enCurso), MARCA), [r, enCurso]);
  const id = lista[idx];
  const final = id === 'resumen';

  const barras = useRef<Array<HTMLElement | null>>([]);
  const pausadoRef = useRef(false);
  const acum = useRef(0);
  const t0 = useRef(performance.now());
  const captura = useRef<HTMLDivElement>(null);
  const imagenes = useRef(new Map<IdLamina, Promise<Blob>>());

  const ir = useCallback((i: number) => setIdx(Math.max(0, Math.min(lista.length - 1, i))), [lista.length]);
  const pausar = useCallback((v: boolean) => {
    if (v === pausadoRef.current) return;
    if (v) acum.current += performance.now() - t0.current; else t0.current = performance.now();
    pausadoRef.current = v; setPausado(v);
  }, []);

  useEffect(() => { onFondo(ESTILO[id].fondo); }, [id, onFondo]);

  // Barras de progreso y avance automático (sin re-renderizar en cada cuadro).
  useEffect(() => {
    acum.current = 0; t0.current = performance.now();
    barras.current.forEach((b, k) => { if (b) b.style.width = k < idx ? '100%' : '0%'; });
    let raf = 0;
    const tick = (t: number) => {
      const trans = pausadoRef.current ? acum.current : acum.current + (t - t0.current);
      const p = final ? 1 : Math.min(1, trans / DURACION);
      const b = barras.current[idx]; if (b) b.style.width = `${p * 100}%`;
      if (!pausadoRef.current && !final && p >= 1) { setIdx((i) => Math.min(lista.length - 1, i + 1)); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [idx, final, lista.length]);

  // Se pausa si la app pasa a segundo plano (p. ej., al abrir Instagram).
  useEffect(() => {
    const f = () => { if (document.hidden) pausar(true); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [pausar]);

  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3200); return () => clearTimeout(t); }, [aviso]);

  // La imagen de cada lámina se prepara en segundo plano para que «Compartir» abra el menú al instante
  // (Safari solo lo permite justo después del toque).
  const imagen = useCallback((l: IdLamina) => {
    let p = imagenes.current.get(l);
    if (!p && captura.current && captura.current.dataset.lamina === l) {
      p = imagenDe(captura.current);
      p.catch(() => imagenes.current.delete(l));
      imagenes.current.set(l, p);
    }
    return p ?? null;
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { void imagen(id); }, 900);
    return () => clearTimeout(t);
  }, [id, imagen]);

  const compartir = async () => {
    pausar(true);
    setOcupado(true);
    try {
      const p = imagen(id);
      if (!p) throw new Error('La imagen aún no está lista. Intenta de nuevo.');
      const blob = await p;
      const res = await compartirImagen(blob, nombreArchivo(r.anio, r.clave, ETIQUETA[id]), `Mi ${r.anio} en la Segunda`);
      if (res === 'descargado') setAviso('Imagen descargada. Súbela a Instagram o WhatsApp desde tu galería.');
      if (res === 'reintentar') setAviso('La imagen está lista. Toca «Compartir» otra vez.');
    } catch (e) {
      setAviso(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  // Mantener presionado pausa; un toque corto avanza o retrocede.
  const presion = useRef<{ t: ReturnType<typeof setTimeout> | null; larga: boolean }>({ t: null, larga: false });
  const zona = (dir: 1 | -1) => ({
    onPointerDown: () => { presion.current.larga = false; presion.current.t = setTimeout(() => { presion.current.larga = true; pausar(true); }, 280); },
    onPointerUp: () => { if (presion.current.t) clearTimeout(presion.current.t); if (presion.current.larga) pausar(false); },
    onPointerLeave: () => { if (presion.current.t) clearTimeout(presion.current.t); if (presion.current.larga) { pausar(false); presion.current.larga = false; } },
    onClick: () => { if (presion.current.larga) { presion.current.larga = false; return; } ir(idx + dir); },
  });

  // Flechas para avanzar o retroceder; espacio para pausar (Esc lo cierra el diálogo).
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (video) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); ir(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(idx - 1); }
      else if (e.key === ' ' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') { e.preventDefault(); pausar(!pausadoRef.current); }
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [idx, ir, pausar, video]);

  const est = ESTILO[id];
  return (
    <div className="rs-historia" style={{ background: est.fondo, '--rs-acento': est.acento } as React.CSSProperties}
      aria-roledescription="historia" aria-label={`Lámina ${idx + 1} de ${lista.length}`}>
      <div className="rs-progreso" aria-hidden>{lista.map((l, k) => <span key={l}><b ref={(el) => { barras.current[k] = el; }} /></span>)}</div>
      <div className="rs-cabecera">
        <img src={escudoUrl} alt="" />
        <div><strong>Tu {r.anio} en la Segunda</strong><small>{r.nombre} · Clave {r.clave}</small></div>
        {!final && (
          <button type="button" className="rs-ic" onClick={() => pausar(!pausado)} aria-label={pausado ? 'Reanudar' : 'Pausar'}>
            {pausado ? <Play size={16} fill="#fff" /> : <Pause size={16} fill="#fff" />}
          </button>
        )}
        <button type="button" className="rs-ic" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
      </div>

      <div key={id} style={{ position: 'absolute', inset: 0 }}>
        <ContenidoLamina id={id} r={r} enCurso={enCurso} />
      </div>

      <div className="rs-zonas">
        <button type="button" className="rs-zona" aria-label="Lámina anterior" {...zona(-1)} />
        <button type="button" className="rs-zona" aria-label="Lámina siguiente" {...zona(1)} />
      </div>

      <div className="rs-pie">
        {final
          ? <button type="button" className="rs-ic" onClick={() => { pausar(false); ir(0); }} aria-label="Ver de nuevo" title="Ver de nuevo"><RotateCcw size={17} /></button>
          : <p>Toca a los lados para avanzar · mantén presionado para pausar</p>}
        {final && <span style={{ flex: 1 }} />}
        <button type="button" className={`rs-btn ${final ? 'sec' : 'oro'}`} onClick={() => void compartir()} disabled={ocupado}><Share2 size={16} />{ocupado ? 'Preparando…' : 'Compartir'}</button>
        {final && <button type="button" className="rs-btn oro" onClick={() => { pausar(true); setVideo(true); }}><Download size={16} />Descargar animación</button>}
      </div>
      {aviso && <div className="rs-aviso" role="status">{aviso}</div>}
      {video && (
        <ExportarVideo historia={historiaVideo} escudoUrl={escudoUrl} nombre={`segunda-${r.anio}-${r.clave}`.replace(/[^\w.-]+/g, '-')}
          titulo={`Mi ${r.anio} en la Segunda`} onCerrar={() => setVideo(false)} />
      )}

      {/* Copia fija de la lámina para la imagen (1080 × 1920). */}
      <div className="rs-captura" aria-hidden>
        <div ref={captura} data-lamina={id} className="rs rs-estatica" style={{ position: 'relative', width: 360, height: 640, overflow: 'hidden', background: est.fondo, '--rs-acento': est.acento } as React.CSSProperties}>
          {!final && (
            <div className="rs-cabecera">
              <img src={escudoUrl} alt="" />
              <div><strong>Mi {r.anio} en la Segunda</strong><small>{r.nombre} · Clave {r.clave}</small></div>
            </div>
          )}
          <ContenidoLamina id={id} r={r} enCurso={enCurso} fijo />
          <div className="rs-marca">2ª Compañía de Bomberos «Germania» · Puerto Montt</div>
        </div>
      </div>
    </div>
  );
}
