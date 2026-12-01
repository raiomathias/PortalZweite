import { useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { Camera, X } from 'lucide-react';
import { Button, Spinner, TRAZO } from '@/components/ui';

/** Explica en palabras simples por qué no se pudo usar la cámara. */
export function mensajeCamara(e: unknown): string {
  const n = (e as { name?: string } | null)?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio y vuelve a intentarlo.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Este equipo no tiene una cámara disponible.';
  if (n === 'NotReadableError') return 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.';
  return 'No se pudo acceder a la cámara. Vuelve a intentarlo.';
}
export async function pedirCamara(video: MediaTrackConstraints): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin cámara'), { name: 'NotFoundError' });
  return navigator.mediaDevices.getUserMedia({ video });
}

/** Cámara con vista previa. La foto se recorta en un cuadrado centrado (lo mismo que se ve en pantalla) y se entrega como JPEG. */
export default function CamaraFoto({ onCaptura, onCerrar }: { onCaptura: (foto: Blob) => void; onCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true; let stream: MediaStream | null = null;
    setError(null); setLista(false);
    pedirCamara({ facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }).then(async (s) => {
      if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      const v = video.current; if (!v) return;
      v.srcObject = s;
      try { await v.play(); } catch { /* el navegador la inicia al tocar */ }
      if (vivo) setLista(true);
    }).catch((e) => { if (vivo) setError(mensajeCamara(e)); });
    return () => { vivo = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, [intento]);

  const capturar = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const lado = Math.min(v.videoWidth, v.videoHeight);
    const lienzo = document.createElement('canvas'); lienzo.width = lado; lienzo.height = lado;
    const ctx = lienzo.getContext('2d'); if (!ctx) { setError('No se pudo procesar la imagen.'); return; }
    ctx.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, lado, lado);
    lienzo.toBlob((b) => { if (b) onCaptura(b); else setError('No se pudo procesar la imagen.'); }, 'image/jpeg', 0.85);
  };

  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-[#040C18] px-5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] text-white outline-none">
          <Dialog.Title className="titulo text-[20px]">Tomar foto del material</Dialog.Title>
          <Dialog.Close aria-label="Cerrar cámara" className="absolute top-[max(8px,env(safe-area-inset-top))] right-2 grid size-11 place-items-center rounded-xl hover:bg-white/10"><X size={22} strokeWidth={TRAZO} /></Dialog.Close>
          <div className="relative aspect-square w-full max-w-[min(420px,56vh)] overflow-hidden rounded-[22px] bg-white/5 ring-2 ring-white/25">
            <video ref={video} playsInline muted className="size-full object-cover" />
            {!lista && !error && <div className="absolute inset-0 grid place-items-center"><Spinner /></div>}
          </div>
          {error
            ? <p role="alert" className="max-w-[38ch] text-center text-[14px] text-[#FFC9C9]">{error}</p>
            : <p className="max-w-[38ch] text-center text-[13px] text-[#B7C6DA]">La foto se guarda cuadrada, tal como se ve en el recuadro.</p>}
          <div className="flex w-full max-w-[420px] gap-2.5 [&>*]:flex-1">
            <Button variante="secundario" onClick={onCerrar}>Cancelar</Button>
            {error ? <Button onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>
              : <Button disabled={!lista} icono={<Camera size={18} strokeWidth={TRAZO} />} onClick={capturar}>Capturar</Button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
