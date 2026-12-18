import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Moon, RefreshCw, Sun } from 'lucide-react';
import * as api from '@/api';
import type { Guardia } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, Button, EmptyState, ErrorState, FechaInput, Field, IconButton, KPI, Kpis, KpisSkeleton, ListaSkeleton, Sheet, TRAZO, usePaginado } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { PanelFiltros } from './comunes';
import { DetalleGuardia } from './DetalleGuardia';

const IconoTipo = ({ tipo }: { tipo: string }) => (tipo === 'Nocturna' ? <Moon size={19} strokeWidth={TRAZO} /> : <Sun size={19} strokeWidth={TRAZO} />);
export default function GuardiasPage() {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [sel, setSel] = useState<Guardia | null>(null);
  const [ultima, setUltima] = useState<Guardia | null>(null);
  const q = useQuery({ queryKey: ['admin', 'guardias', desde, hasta], queryFn: () => api.pdAdminGuardias(desde || null, hasta || null), placeholderData: (previo) => previo });
  const lista = Array.isArray(q.data) ? q.data : [];
  const { visibles, boton } = usePaginado(lista, 20, `${desde}|${hasta}`);
  const abrir = (g: Guardia) => { setUltima(g); setSel(g); };
  const mostrada = sel ?? ultima;
  const hayFiltros = !!(desde || hasta);
  const limpiar = () => { setDesde(''); setHasta(''); };

  return (
    <>
      <Titulo detalle="Guardias diurnas y nocturnas registradas, con sus integrantes."
        accion={<IconButton etiqueta="Actualizar" onClick={() => void q.refetch()} disabled={q.isFetching}><RefreshCw size={19} strokeWidth={TRAZO} className={q.isFetching ? '[animation:pz-spin_.8s_linear_infinite]' : undefined} /></IconButton>}>
        Guardias
      </Titulo>
      {q.isPending ? <KpisSkeleton n={3} /> : q.isError ? null : (
        <Kpis>
          <KPI etiqueta="Total de guardias" valor={lista.length} />
          <KPI etiqueta="Diurnas" valor={lista.filter((g) => g.tipo === 'Diurna').length} />
          <KPI etiqueta="Nocturnas" valor={lista.filter((g) => g.tipo === 'Nocturna').length} />
        </Kpis>
      )}
      <PanelFiltros abiertoInicial resumen={<Badge tono="pri">{hayFiltros ? `${desde ? fFecha(desde) : 'Inicio'} a ${hasta ? fFecha(hasta) : 'hoy'}` : 'Todas las fechas'}</Badge>}>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Desde" htmlFor="ad-gu-desde"><FechaInput id="ad-gu-desde" value={desde} onChange={setDesde} max={hasta || undefined} /></Field>
          <Field etiqueta="Hasta" htmlFor="ad-gu-hasta"><FechaInput id="ad-gu-hasta" value={hasta} onChange={setHasta} min={desde || undefined} /></Field>
        </div>
        {hayFiltros && <Button variante="fantasma" tam="sm" className="self-start" onClick={limpiar}>Limpiar filtros</Button>}
      </PanelFiltros>

      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar las guardias" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="guardias" titulo="No hay guardias en esas fechas" texto="Prueba con otro rango o limpia los filtros." accion={hayFiltros ? <Button variante="secundario" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
        : (
          <>
            <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
              {visibles.map((g) => (
                <button key={g.id} type="button" onClick={() => abrir(g)} className="flex w-full items-center gap-3 border-b border-linea px-3.5 py-3 text-left last:border-b-0 hover:bg-surf2">
                  <span className="grid size-[46px] shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink"><IconoTipo tipo={g.tipo} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="tabular-nums">{fFecha(g.fecha)} · {g.tipo}</b><Badge>v{g.version}</Badge></span>
                    <span className="block text-[12.5px] text-tinta2">{g.uid} · {plural((g.integrantes || []).length, 'integrante', 'integrantes')} · {plural((g.emergencias || []).length, 'emergencia', 'emergencias')}</span>
                    <span className="block truncate text-[12.5px] text-tinta2">Creada por {g.creado_por || '—'}</span>
                  </span>
                  <ChevronRight size={19} strokeWidth={TRAZO} className="shrink-0 text-tinta3" />
                </button>
              ))}
            </div>
            <div className="flex flex-col items-stretch lg:items-center">{boton}</div>
          </>
        )}

      <Sheet abierto={!!sel} onCerrar={() => setSel(null)} ancho="lg" titulo={mostrada ? `Guardia ${mostrada.tipo.toLowerCase()} del ${fFecha(mostrada.fecha)}` : 'Guardia'} descripcion={mostrada?.uid}>
        {mostrada && <DetalleGuardia g={mostrada} />}
      </Sheet>
    </>
  );
}
