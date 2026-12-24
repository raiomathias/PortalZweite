import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { cn } from '@/lib/formato';

export interface MetaPagina { titulo: string; atras?: string | null; sinNav?: boolean }
export const MetaCtx = createContext<(m: MetaPagina) => void>(() => {});

/**
 * Contenedor de cada pantalla. Define el título de la barra superior, el botón atrás (ruta de respaldo) y si se oculta la barra inferior.
 * `formulario` limita el ancho a 720 px; si no, 1200 px.
 */
export function Pagina({ titulo, atras = null, sinNav = false, formulario, cabecera, children, className }: MetaPagina & { formulario?: boolean; cabecera?: ReactNode; children: ReactNode; className?: string }) {
  const set = useContext(MetaCtx);
  useEffect(() => { set({ titulo, atras, sinNav }); document.title = titulo === 'Portal Zweite' ? titulo : `${titulo} · Portal Zweite`; }, [titulo, atras, sinNav, set]);
  return (
    <div className={cn('mx-auto flex w-full flex-col gap-4 px-4 pt-4 pb-6 lg:px-7 lg:pt-6 lg:pb-8', formulario ? 'max-w-[720px]' : 'max-w-[1200px]', className)}>
      {cabecera && <div data-cabecera className="sticky top-14 z-10 -mx-4 -mt-4 bg-fondo px-4 pt-2.5 pb-2 lg:top-14 lg:-mx-7 lg:-mt-6 lg:px-7 lg:pt-3.5">{cabecera}</div>}
      {children}
    </div>
  );
}

/** Barra de acciones fija abajo (encima de la barra inferior si está visible). Agrega espacio para no tapar contenido. */
export function BarraAcciones({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <div aria-hidden className="h-[68px]" />
      <div className={cn('no-imprimir fixed inset-x-0 bottom-[var(--pz-nav-h)] z-20 border-t border-linea bg-surf lg:left-[232px]', className)}>
        <div className="mx-auto flex max-w-[720px] gap-2.5 px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] [&>button]:flex-1 [&>a]:flex-1">{children}</div>
      </div>
    </>
  );
}

/** Título de sección dentro de una página. */
export function Titulo({ children, detalle, accion, className }: { children: ReactNode; detalle?: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <div className="min-w-0 flex-1"><h2 className="titulo text-[22px] leading-[1.15] text-balance">{children}</h2>{detalle && <p className="mt-0.5 text-[12.5px] text-tinta2">{detalle}</p>}</div>
      {accion}
    </div>
  );
}
