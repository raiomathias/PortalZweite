import { motion } from 'motion/react';
import { Camera } from 'lucide-react';
import type { FilaRanking } from '@/api/types';
import { Avatar, TRAZO } from '@/components/ui';
import { cn, nombreCorto } from '@/lib/formato';

const ESTILO = [
  { alto: 'h-[66px]', color: 'bg-plata text-[#232B36]', retraso: 0.08 },
  { alto: 'h-[92px]', color: 'bg-oro-400 text-[#4A3A00]', retraso: 0 },
  { alto: 'h-12', color: 'bg-bronce text-[#2E1C0B]', retraso: 0.16 },
];
const SALIDA = [0.22, 1, 0.36, 1] as const;

/** Podio: tres pedestales (2.º, 1.º, 3.º) con avatar. Los pedestales suben al entrar. */
export function Podio({ top, fotoDe, onFoto }: { top: FilaRanking[]; fotoDe: (p: FilaRanking) => string | null; onFoto?: (clave: string) => void }) {
  const orden = [top[1], top[0], top[2]];
  return (
    <div className="mx-auto grid w-full max-w-[460px] grid-cols-3 items-end gap-2 px-1 pt-2">
      {orden.map((p, i) => {
        const e = ESTILO[i];
        if (!p) return <div key={i} />;
        return (
          <div key={p.clave} className="flex min-w-0 flex-col items-center gap-1 text-center">
            <motion.div className="relative" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.28 + e.retraso, ease: SALIDA }}>
              <Avatar nombre={p.nombre} clave={p.clave} foto={fotoDe(p)} tam={i === 1 ? 'lg' : 'md'} className={cn(i !== 1 && 'size-11! text-[15px]!', i === 1 && 'ring-[3px] ring-oro-400 ring-offset-2 ring-offset-surf')} />
              {onFoto && (
                <button type="button" onClick={() => onFoto(p.clave)} aria-label={`Cambiar la foto de ${p.nombre}`} title="Cambiar foto"
                  className="absolute -right-3 -bottom-2 grid size-7 place-items-center rounded-full border-2 border-surf bg-surf2 text-tinta2 before:absolute before:-inset-2 before:content-[''] hover:text-pri">
                  <Camera size={14} strokeWidth={TRAZO} />
                </button>
              )}
            </motion.div>
            <span className="max-w-full text-[12.5px] leading-tight font-semibold [overflow-wrap:anywhere]">{nombreCorto(p.nombre)}</span>
            <span className="text-[12px] text-tinta2 tabular-nums">{p.total} emerg.</span>
            <motion.div aria-label={`Lugar ${p.pos}`} className={cn('titulo grid w-full origin-bottom place-items-start justify-center rounded-t-[10px] pt-2 text-2xl', e.alto, e.color)}
              initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.45, delay: e.retraso, ease: SALIDA }}>
              {p.pos}
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
