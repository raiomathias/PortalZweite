import { type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { TRAZO } from './basicos';

const ANCHOS = { md: 'lg:w-[560px]', lg: 'lg:w-[760px]', xl: 'lg:w-[980px]' };
export interface SheetProps {
  abierto: boolean; onCerrar: () => void; titulo: ReactNode; descripcion?: ReactNode; children: ReactNode;
  /** Barra de acciones fija abajo. */
  pie?: ReactNode; ancho?: keyof typeof ANCHOS;
  /** En celular ocupa toda la pantalla (editores largos). */
  completa?: boolean;
  /** En escritorio: panel lateral a la derecha, de alto completo (en celular sigue siendo una hoja). */
  lateral?: boolean;
}
/** En celular: hoja que sube desde abajo y se cierra arrastrando. En escritorio: modal centrado (escala .96 → 1). */
export function Sheet({ abierto, onCerrar, titulo, descripcion, children, pie, ancho = 'md', completa, lateral }: SheetProps) {
  const esc = useEsEscritorio();
  const drag = useDragControls();
  const lado = esc && !!lateral;
  return (
    <Dialog.Root open={abierto} onOpenChange={(o) => { if (!o) onCerrar(); }}>
      <AnimatePresence>
        {abierto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-40 bg-[rgba(4,14,30,.5)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
            </Dialog.Overlay>
            <div className={cn('pointer-events-none fixed inset-0 z-50 flex items-end justify-center lg:items-center', lado && 'lg:items-stretch lg:justify-end')}>
              <Dialog.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  className={cn('pointer-events-auto flex w-full flex-col bg-surf sombra outline-none', ANCHOS[ancho],
                    lado ? 'h-full max-w-full lg:rounded-l-[18px]' : cn('lg:max-h-[86vh] lg:rounded-[18px]', completa && !esc ? 'h-full' : 'max-h-[90vh] rounded-t-[20px]'))}
                  initial={lado ? { opacity: 0, x: 40 } : esc ? { opacity: 0, scale: 0.96 } : { y: '100%' }} animate={lado ? { opacity: 1, x: 0 } : esc ? { opacity: 1, scale: 1 } : { y: 0 }}
                  exit={lado ? { opacity: 0, x: 40 } : esc ? { opacity: 0, scale: 0.96 } : { y: '100%' }}
                  transition={{ duration: esc ? 0.18 : 0.26, ease: [0.22, 1, 0.36, 1] }}
                  drag={esc || completa ? false : 'y'} dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
                  onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) onCerrar(); }}>
                  {!esc && !completa && (
                    <div className="grid touch-none cursor-grab place-items-center pt-2 pb-0.5" onPointerDown={(e) => drag.start(e)} aria-hidden><span className="h-1 w-10 rounded-full bg-linea" /></div>
                  )}
                  <div className={cn('flex items-start gap-2 pr-1.5 pb-1.5 pl-4', completa && !esc ? 'pt-[max(8px,env(safe-area-inset-top))]' : 'pt-1 lg:pt-3')}>
                    <div className="min-w-0 flex-1 py-2">
                      <Dialog.Title className="titulo text-[19px] leading-tight">{titulo}</Dialog.Title>
                      {descripcion && <Dialog.Description className="mt-0.5 text-[12.5px] text-tinta2">{descripcion}</Dialog.Description>}
                    </div>
                    <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-xl text-tinta hover:bg-surf2" aria-label="Cerrar"><X size={20} strokeWidth={TRAZO} /></Dialog.Close>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pt-1 pb-[18px]">{children}</div>
                  {pie && <div className="flex gap-2.5 border-t border-linea px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] [&>*]:flex-1">{pie}</div>}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
