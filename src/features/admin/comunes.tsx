import { useId, useState, type ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { ChevronDown, ChevronRight, Ellipsis, SlidersHorizontal } from 'lucide-react';
import { Badge, Card, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';

export const msgError = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Panel de filtros plegable: `resumen` se ve siempre en la cabecera; `fijo` (p. ej. el buscador) queda siempre visible. */
export function PanelFiltros({ resumen, children, fijo, abiertoInicial = false }: { resumen?: ReactNode; children: ReactNode; fijo?: ReactNode; abiertoInicial?: boolean }) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  const id = useId();
  return (
    <Card className="flex flex-col gap-3">
      <button type="button" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto((a) => !a)} className="-my-1.5 flex min-h-11 w-full items-center gap-2 text-left">
        <SlidersHorizontal size={19} strokeWidth={TRAZO} className="shrink-0 text-tinta2" />
        <b className="flex-1">Filtros</b>
        {resumen}
        {abierto ? <ChevronDown size={19} strokeWidth={TRAZO} className="shrink-0 text-tinta3" /> : <ChevronRight size={19} strokeWidth={TRAZO} className="shrink-0 text-tinta3" />}
      </button>
      {abierto && <div id={id} className="flex flex-col gap-3">{children}</div>}
      {fijo}
    </Card>
  );
}

export interface AccionMenu { texto: string; icono?: ReactNode; onSelect: () => void; peligro?: boolean; oculto?: boolean }
/** Menú «más acciones» (tres puntos). */
export function MenuMas({ acciones, etiqueta = 'Más acciones', borde, className }: { acciones: AccionMenu[]; etiqueta?: string; borde?: boolean; className?: string }) {
  const vis = acciones.filter((a) => !a.oculto);
  if (!vis.length) return null;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={etiqueta} title={etiqueta}
        className={cn('grid size-11 shrink-0 place-items-center rounded-xl text-tinta2 hover:bg-surf2', borde && 'h-[46px] w-[46px] border border-linea', className)}>
        <Ellipsis size={20} strokeWidth={TRAZO} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={10} className="z-[65] flex min-w-[230px] flex-col gap-0.5 rounded-[14px] border border-linea bg-surf p-1.5 sombra">
          {vis.map((a) => (
            <DropdownMenu.Item key={a.texto} onSelect={a.onSelect}
              className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-[14px] font-medium outline-none data-[highlighted]:bg-surf2', a.peligro ? 'text-peligro' : 'text-tinta')}>
              {a.icono}{a.texto}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Estado del PDF con texto claro («PDF: sin archivo», no «PDFSin archivo»). */
export function BadgePdf({ estado }: { estado?: string | null }) {
  if (estado === 'ok') return <Badge tono="exito">PDF listo</Badge>;
  if (estado === 'error') return <Badge tono="peligro">PDF con error</Badge>;
  return <Badge>PDF: sin archivo</Badge>;
}

/** Tarjeta de sección dentro de un editor. */
export function Seccion({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-linea bg-surf p-3.5">
      <div className="flex items-center gap-2"><h3 className="titulo flex-1 text-[18px]">{titulo}</h3>{extra}</div>
      {children}
    </section>
  );
}
