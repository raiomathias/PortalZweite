import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AlertDialog } from 'radix-ui';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CircleAlert, Info, Lock, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/formato';
import { Button, TRAZO } from './basicos';

// ── Toasts (reemplazan a alert) ──
type TipoToast = 'ok' | 'error' | 'info';
interface ToastItem { id: number; tipo: TipoToast; texto: string }
interface ToastApi { ok: (t: string) => void; error: (t: string) => void; info: (t: string) => void }
const ToastCtx = createContext<ToastApi | null>(null);
export function useToast(): ToastApi { const c = useContext(ToastCtx); if (!c) throw new Error('useToast fuera de ProveedorAvisos'); return c; }

// ── Confirmación (reemplaza a confirm) ──
export interface OpcionesConfirmar { titulo: string; texto?: ReactNode; accion?: string; cancelar?: string; destructivo?: boolean; /** Tercera opción: ejecuta `alElegir` y sigue como aceptada. */ alternativa?: { texto: string; alElegir: () => void } }
const ConfirmCtx = createContext<((o: OpcionesConfirmar) => Promise<boolean>) | null>(null);
/** `if (await confirmar({ titulo, texto, accion: 'Eliminar', destructivo: true })) …` */
export function useConfirmar() { const c = useContext(ConfirmCtx); if (!c) throw new Error('useConfirmar fuera de ProveedorAvisos'); return c; }

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const sec = useRef(0);
  const poner = useCallback((tipo: TipoToast, texto: string) => {
    const id = ++sec.current;
    setToasts((t) => [...t.slice(-2), { id, tipo, texto }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === 'error' ? 6000 : 3500);
  }, []);
  const api = useRef<ToastApi>({ ok: (t) => poner('ok', t), error: (t) => poner('error', t), info: (t) => poner('info', t) }).current;

  const [conf, setConf] = useState<(OpcionesConfirmar & { resolver: (v: boolean) => void }) | null>(null);
  const confirmar = useCallback((o: OpcionesConfirmar) => new Promise<boolean>((resolver) => setConf({ ...o, resolver })), []);
  const cerrar = (v: boolean) => { conf?.resolver(v); setConf(null); };

  return (
    <ToastCtx.Provider value={api}>
      <ConfirmCtx.Provider value={confirmar}>
        {children}
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div key={t.id} data-toast role={t.tipo === 'error' ? 'alert' : 'status'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.2 }}
                className={cn('pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border border-white/15 px-4 py-[11px] text-[13.5px] font-medium text-white sombra', t.tipo === 'error' ? 'bg-[#8f1515]' : 'bg-azul-900')}>
                {t.tipo === 'ok' ? <Check size={17} strokeWidth={2.2} className="mt-px shrink-0" /> : t.tipo === 'error' ? <CircleAlert size={17} strokeWidth={TRAZO} className="mt-px shrink-0" /> : <Info size={17} strokeWidth={TRAZO} className="mt-px shrink-0" />}
                <span>{t.texto}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <AlertDialog.Root open={!!conf} onOpenChange={(o) => { if (!o) cerrar(false); }}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-[60] bg-[rgba(4,14,30,.5)]" />
            <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[61] flex w-[min(380px,calc(100vw-40px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-[18px] bg-surf p-5 sombra outline-none">
              <AlertDialog.Title className="titulo text-[19px] leading-tight">{conf?.titulo}</AlertDialog.Title>
              <AlertDialog.Description asChild><div className="text-tinta2">{conf?.texto}</div></AlertDialog.Description>
              <div className={cn('mt-1 flex gap-2', conf?.alternativa ? 'flex-col-reverse [&>button]:h-11' : 'justify-end')}>
                <AlertDialog.Cancel asChild><Button variante="secundario" tam="sm">{conf?.cancelar ?? 'Cancelar'}</Button></AlertDialog.Cancel>
                {conf?.alternativa && <Button variante="secundario" tam="sm" className="text-peligro!" onClick={() => { conf.alternativa!.alElegir(); cerrar(true); }}>{conf.alternativa.texto}</Button>}
                <Button variante={conf?.destructivo ? 'peligro' : 'primario'} tam="sm" onClick={() => cerrar(true)}>{conf?.accion ?? 'Aceptar'}</Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}

const ICONOS_AVISO = { aviso: TriangleAlert, info: Info, candado: Lock, peligro: CircleAlert };
/** Tarjeta de aviso en línea (ámbar, azul o roja). */
export function Aviso({ tono = 'aviso', icono, titulo, children, className }: { tono?: 'aviso' | 'info' | 'peligro'; icono?: keyof typeof ICONOS_AVISO; titulo?: string; children?: ReactNode; className?: string }) {
  const I = ICONOS_AVISO[icono ?? tono];
  return (
    <div role={tono === 'peligro' ? 'alert' : 'note'} className={cn('flex gap-2.5 rounded-xl px-3.5 py-3 text-[13.5px]', tono === 'aviso' ? 'bg-aviso-soft text-aviso' : tono === 'info' ? 'bg-pri-soft text-pri-ink' : 'bg-peligro-soft text-peligro', className)}>
      <I size={20} strokeWidth={TRAZO} className="mt-px shrink-0" />
      <div className="min-w-0">{titulo && <b className="block">{titulo}</b>}{children}</div>
    </div>
  );
}
