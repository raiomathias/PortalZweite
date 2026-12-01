import { useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { motion } from 'motion/react';
import jsQR from 'jsqr';
import { X } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { mensajeCamara, pedirCamara } from './CamaraFoto';

/** Escáner QR a pantalla completa. El código contiene el UID del material; la búsqueda es local, sin red. */
export default function EscanerQR({ onLeer, onCerrar }: { onLeer: (texto: string) => void; onCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const alLeer = useRef(onLeer); alLeer.current = onLeer;
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true; let stream: MediaStream | null = null; let cuadro = 0;
    const lienzo = document.createElement('canvas');
    setError(null);
    const escanear = () => {
      const v = video.current; if (!vivo || !v) return;
      if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth) {
        lienzo.width = v.videoWidth; lienzo.height = v.videoHeight;
        const ctx = lienzo.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
          const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
          const codigo = jsQR(img.data, img.width, img.height);
          if (codigo && codigo.data) { alLeer.current(codigo.data); return; }
        }
      }
      cuadro = requestAnimationFrame(escanear);
    };
    pedirCamara({ facingMode: 'environment' }).then(async (s) => {
      if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      const v = video.current; if (!v) return;
      v.srcObject = s;
      try { await v.play(); } catch { /* el navegador la inicia al tocar */ }
      escanear();
    }).catch((e) => { if (vivo) setError(mensajeCamara(e)); });
    return () => { vivo = false; cancelAnimationFrame(cuadro); stream?.getTracks().forEach((t) => t.stop()); };
  }, [intento]);

  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-[18px] overflow-hidden bg-[#040C18] px-5 text-white outline-none">
          <video ref={video} playsInline muted aria-hidden className="absolute inset-0 size-full object-cover" />
          <Dialog.Close aria-label="Cerrar escáner" className="absolute top-[max(8px,env(safe-area-inset-top))] right-2 z-[2] grid size-11 place-items-center rounded-xl bg-black/30 hover:bg-black/50"><X size={22} strokeWidth={TRAZO} /></Dialog.Close>
          <Dialog.Title className="titulo relative z-[1] text-[22px] [text-shadow:0_1px_6px_rgba(0,0,0,.7)]">Escanear código QR</Dialog.Title>
          <div aria-hidden className="relative size-[230px] shrink-0 overflow-hidden rounded-[22px] bg-white/5 shadow-[0_0_0_2000px_rgba(4,12,24,.55)]">
            {(['top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-[22px]', 'top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-[22px]', 'bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[22px]', 'bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-[22px]']).map((c) => (
              <span key={c} className={`absolute size-14 border-oro-400 ${c}`} />
            ))}
            {!error && <motion.span className="absolute right-[8%] left-[8%] h-0.5 rounded-full bg-azul-300" initial={{ top: '10%' }} animate={{ top: '88%' }} transition={{ duration: 1.8, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }} />}
          </div>
          {error
            ? <p role="alert" className="relative z-[1] max-w-[36ch] rounded-xl bg-black/50 px-3.5 py-2.5 text-center text-[14px] text-[#FFC9C9]">{error}</p>
            : <p className="relative z-[1] max-w-[36ch] text-center [text-shadow:0_1px_6px_rgba(0,0,0,.7)]">Apunta al código QR del material</p>}
          <div className="relative z-[1] flex gap-2.5">
            <Button variante="secundario" onClick={onCerrar}>Cancelar</Button>
            {error && <Button onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
