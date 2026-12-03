import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { compartirArchivo } from '@/features/perfil/resumen/compartir';
import { crearVideo, extensionDe, prepararLienzo, type Historia } from './lienzo';

interface Props {
  historia: Historia;
  escudoUrl: string;
  /** Nombre del archivo sin extensión, p. ej. «segunda-2026-217». */
  nombre: string;
  titulo: string;
  onCerrar: () => void;
}

/**
 * Capa sobre la historia: arma el video y, cuando está listo, lo muestra con un botón para guardarlo
 * o compartirlo. El menú de compartir se abre con un toque nuevo porque Safari lo exige.
 */
export function ExportarVideo({ historia, escudoUrl, nombre, titulo, onCerrar }: Props) {
  const [avance, setAvance] = useState(0);
  const [tiempoReal, setTiempoReal] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    (async () => {
      try {
        const escudo = await prepararLienzo(escudoUrl);
        const blob = await crearVideo(historia, escudo, (p, tr) => { if (vivo.current) { setAvance(p); setTiempoReal(tr); } }, () => !vivo.current);
        if (!vivo.current) return;
        const f = new File([blob], `${nombre}.${extensionDe(blob)}`, { type: blob.type });
        setArchivo(f); setUrl(URL.createObjectURL(f));
      } catch (e) {
        if (vivo.current) setError(e instanceof Error && e.message !== 'sin-h264' ? e.message : 'No se pudo crear el video. Prueba con Chrome o Safari actualizados.');
      }
    })();
    return () => { vivo.current = false; };
  }, [historia, escudoUrl, nombre]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const guardar = async () => {
    if (!archivo) return;
    const r = await compartirArchivo(archivo, titulo);
    if (r === 'descargado') setAviso('Video descargado. Súbelo a Instagram, TikTok o WhatsApp desde tu galería.');
    if (r === 'reintentar') setAviso('Toca «Guardar o compartir» otra vez.');
  };

  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-[rgba(6,12,24,.94)] p-5 text-white" role="dialog" aria-modal="true" aria-labelledby="ev-titulo">
      <div className="grid w-full max-w-[340px] gap-3.5 text-center">
        <h2 id="ev-titulo" className="titulo text-[24px] leading-tight">{error ? 'No se pudo crear el video' : archivo ? 'Video listo' : 'Preparando el video…'}</h2>
        {!archivo && !error && (
          <>
            <div className="h-2 overflow-hidden rounded bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(avance * 100)}>
              <b className="block h-full bg-oro-400" style={{ width: `${avance * 100}%` }} />
            </div>
            <p className="text-[13.5px] text-white/70">
              {tiempoReal ? 'Tu navegador graba la animación en tiempo real: tarda lo mismo que dura. No cierres esta pantalla.' : 'Se dibuja cada cuadro en 1080 × 1920, listo para Instagram, TikTok o WhatsApp.'}
            </p>
          </>
        )}
        {error && <p className="text-[13.5px] text-white/75" role="alert">{error}</p>}
        {url && archivo && (
          <>
            <video src={url} controls playsInline muted className="max-h-[48dvh] w-full rounded-xl bg-black" />
            <p className="text-[12.5px] text-white/60">{Math.round(historia.total)} s · {(archivo.size / 1e6).toFixed(1)} MB</p>
            <button type="button" onClick={() => void guardar()}
              className="inline-flex h-[46px] items-center justify-center gap-2 rounded-full bg-oro-400 px-5 font-semibold text-[#1a1400] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <Download size={17} />Guardar o compartir
            </button>
            {aviso && <p className="text-[13px] text-white/80" role="status">{aviso}</p>}
          </>
        )}
        <button type="button" onClick={onCerrar}
          className="inline-flex h-[42px] items-center justify-center gap-1.5 justify-self-center rounded-full bg-white/15 px-4 text-[14px] font-semibold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white">
          <X size={16} />{archivo || error ? 'Cerrar' : 'Cancelar'}
        </button>
      </div>
    </div>
  );
}
