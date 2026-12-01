import { type ReactNode } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { IlustracionVacio, type TipoVacio } from '@/illustrations';
import { cn } from '@/lib/formato';
import { useEnLinea } from '@/lib/hooks';
import { Button, Skeleton, TRAZO } from './basicos';

/** Estado vacío: ilustración, texto y acción. */
export function EmptyState({ tipo = 'busqueda', titulo, texto, accion, className }: { tipo?: TipoVacio; titulo: string; texto?: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2.5 px-4 py-7 text-center', className)}>
      <IlustracionVacio tipo={tipo} />
      <h3 className="titulo text-[18px]">{titulo}</h3>
      {texto && <p className="max-w-[36ch] text-tinta2">{texto}</p>}
      {accion}
    </div>
  );
}
/** Estado de error con mensaje humano y «Reintentar». */
export function ErrorState({ error, onReintentar, titulo = 'No pudimos cargar los datos', className }: { error?: unknown; onReintentar?: () => void; titulo?: string; className?: string }) {
  const msg = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Ocurrió un problema inesperado. Intenta de nuevo.';
  return <EmptyState tipo="error" titulo={titulo} texto={msg} className={className}
    accion={onReintentar && <Button onClick={onReintentar} icono={<RefreshCw size={18} strokeWidth={TRAZO} />}>Reintentar</Button>} />;
}
/** Skeleton de lista (filas con miniatura y dos líneas). */
export function ListaSkeleton({ filas = 5, className }: { filas?: number; className?: string }) {
  return (
    <div aria-busy className={cn('overflow-hidden rounded-[14px] border border-linea bg-surf', className)}>
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-linea px-3.5 py-3 last:border-b-0">
          <Skeleton className="size-[46px] rounded-[10px]" />
          <div className="flex flex-1 flex-col gap-2"><Skeleton className="h-[13px]" /><Skeleton className="h-[11px] w-2/5" /></div>
        </div>
      ))}
    </div>
  );
}
export function KpisSkeleton({ n = 4 }: { n?: number }) {
  return <div aria-hidden className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">{Array.from({ length: n }, (_, i) => (<div key={i} className="rounded-[14px] border border-linea bg-surf px-3.5 py-3"><Skeleton className="h-3 w-3/5" /><Skeleton className="mt-2 h-7 w-2/5" /></div>))}</div>;
}
/** Resuelve cargando / error / contenido para una consulta de react-query. */
export function Consulta<T>({ q, children, cargando, vacio, esVacio }: { q: UseQueryResult<T>; children: (datos: T) => ReactNode; cargando?: ReactNode; vacio?: ReactNode; esVacio?: (d: T) => boolean }) {
  if (q.isPending) return <>{cargando ?? <ListaSkeleton />}</>;
  if (q.isError) return <ErrorState error={q.error} onReintentar={() => void q.refetch()} />;
  if (vacio && (esVacio ? esVacio(q.data) : Array.isArray(q.data) && !q.data.length)) return <>{vacio}</>;
  return <>{children(q.data)}</>;
}
/** Franja «sin conexión» bajo la barra superior. */
export function BannerSinConexion() {
  const enLinea = useEnLinea();
  if (enLinea) return null;
  return <div role="status" className="flex items-center gap-2 bg-aviso-soft px-4 py-2 text-[13px] font-medium text-aviso"><WifiOff size={16} strokeWidth={TRAZO} />Sin conexión. Revisa tu señal: no se puede guardar hasta que vuelva.</div>;
}
