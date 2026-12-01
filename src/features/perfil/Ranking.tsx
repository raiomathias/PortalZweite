import { type ReactNode } from 'react';
import { Camera } from 'lucide-react';
import type { FilaRanking } from '@/api/types';
import { Avatar, Badge, Barra, IconButton, TRAZO } from '@/components/ui';
import { cn, nombreCorto, plural } from '@/lib/formato';

/** «Empatado con …» si alguien más de la lista tiene el mismo total; si no, la clave. */
export function textoEmpate(p: FilaRanking, otros: FilaRanking[]): string {
  const iguales = otros.filter((o) => o.clave !== p.clave && o.total === p.total);
  if (!iguales.length) return `Clave ${p.clave}`;
  return `Empatado con ${iguales.length === 1 ? nombreCorto(iguales[0].nombre) : `${iguales.length} personas`}`;
}
/** Distancia respecto de quien está justo arriba o abajo (sin «A 0 emergencia(s)» en los empates). */
export function textoDistancia(otro: FilaRanking, yo: FilaRanking, lado: 'arriba' | 'abajo'): string {
  const d = Math.abs(otro.total - yo.total);
  if (d === 0) return 'Empatado contigo';
  return lado === 'arriba' ? `Te supera por ${plural(d, 'emergencia', 'emergencias')}` : `Te sigue a ${plural(d, 'emergencia', 'emergencias')}`;
}

export function FilaRank({ p, max, yo, detalle, foto, onFoto }: { p: FilaRanking; max: number; yo?: boolean; detalle: ReactNode; foto: string | null; onFoto?: (clave: string) => void }) {
  return (
    <div className={cn('flex items-center gap-2.5 border-b border-linea px-3 py-2.5 last:border-b-0', yo && 'bg-pri-soft')}>
      <span className="titulo w-[26px] shrink-0 text-center text-[17px] text-tinta3" aria-label={`Lugar ${p.pos}`}>{p.pos}</span>
      <Avatar nombre={p.nombre} clave={p.clave} foto={foto} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <b className="min-w-0 truncate">{p.nombre}</b>
          {yo && <Badge tono="pri" className="bg-boton! text-white!">Tú</Badge>}
          <b className="ml-auto shrink-0 tabular-nums">{p.total}</b>
        </div>
        <div className="text-[12.5px] text-tinta2">{detalle}</div>
        <Barra pct={max ? (p.total / max) * 100 : 0} className="mt-1.5" />
      </div>
      {onFoto && <IconButton etiqueta={`Cambiar la foto de ${p.nombre}`} onClick={() => onFoto(p.clave)} className="-mr-1.5"><Camera size={18} strokeWidth={TRAZO} /></IconButton>}
    </div>
  );
}
export function ListaRank({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">{children}</div>;
}
