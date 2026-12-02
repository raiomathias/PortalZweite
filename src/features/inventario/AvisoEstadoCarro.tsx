import { Wrench } from 'lucide-react';
import { textoEstadoCarro } from '@/lib/carros';
import { cn } from '@/lib/formato';

/** Aviso compacto del estado de un carro (mapa del inventario, parte de emergencia). Nada si está en servicio. */
export function AvisoEstadoCarro({ nombre, estado, motivo, className }: { nombre: string; estado?: string | null; motivo?: string | null; className?: string }) {
  if (!estado || estado === 'en_servicio') return null;
  return (
    <div role="status" className={cn('flex items-start gap-2 rounded-[12px] border px-3 py-2 text-[13px]', estado === 'en_reparacion' ? 'border-aviso bg-aviso-soft' : 'border-peligro bg-peligro-soft', className)}>
      <Wrench size={17} strokeWidth={2} className="mt-px shrink-0" />
      <span><b>{nombre} está {textoEstadoCarro(estado).toLowerCase()}</b>{motivo ? `: ${motivo}` : '.'}</span>
    </div>
  );
}
