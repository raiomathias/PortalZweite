import { ETIQUETA_ESTADO, leerIntegrante } from '@/lib/guardiaEstado';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Moon, RefreshCw, Sun } from 'lucide-react';
import * as api from '@/api';
import type { Guardia, IntegranteGuardia } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Avatar, Badge, BotonExcel, Button, EmptyState, ErrorState, FechaInput, Field, IconButton, KPI, Kpis, KpisSkeleton, Kv, ListaSkeleton, Sheet, TRAZO, usePaginado } from '@/components/ui';
import { fFecha, fFechaLarga, hoyISO } from '@/lib/fechas';
import { textoIntegrante } from '@/lib/guardiaEstado';
import { plural } from '@/lib/formato';
import { PanelFiltros } from './comunes';

const IconoTipo = ({ tipo }: { tipo: string }) => (tipo === 'Nocturna' ? <Moon size={19} strokeWidth={TRAZO} /> : <Sun size={19} strokeWidth={TRAZO} />);
const orden = (i: IntegranteGuardia) => (i.es_jefe ? 0 : i.es_conductor ? 1 : 2);

function Detalle({ g }: { g: Guardia }) {
  const { fotoDe } = useDirectorio();
  const { esAdminSistema } = useSesion();
  const integrantes = (g.integrantes || []).slice().sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre, 'es'));
  return (
    <>
      <Kv filas={[
        ['Fecha', /^\d{4}-\d{2}-\d{2}/.test(g.fecha) ? fFechaLarga(g.fecha.slice(0, 10)) : fFecha(g.fecha)], ['Tipo', g.tipo], ['Versión', `v${g.version}`], ['Creada por', g.creado_por || '—'],
        ['Observaciones', g.observaciones || 'Sin observaciones'],
      ]} />
      <div className="eyebrow">Integrantes · {integrantes.length}</div>
      {integrantes.length ? (
        <div className="overflow-hidden rounded-[14px] border border-linea">
          {integrantes.map((i) => (
            <div key={i.clave} className="flex items-start gap-2.5 border-b border-linea px-3 py-2.5 last:border-b-0">
              <Avatar nombre={i.nombre} clave={i.clave} foto={i.foto_url ?? fotoDe(i.clave)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b className="min-w-0">{i.nombre}</b><span className="text-[12.5px] text-tinta2">{i.clave}</span>
                  {i.es_jefe && <Badge tono="pri">Jefe de guardia</Badge>}
                  {i.es_conductor && <Badge tono="pri">Conductor</Badge>}
                  {!i.es_jefe && !i.es_conductor && <Badge>Voluntario</Badge>}
                  <EstadoBadges deTurno={i.de_turno} observacion={i.observacion} />
                </div>
                <div className="mt-0.5 text-[12.5px] text-tinta2">Pieza {i.pieza || '—'} · Cama {i.cama || '—'}</div>
                <DetalleObs deTurno={i.de_turno} observacion={i.observacion} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="text-tinta2">Esta guardia no tiene integrantes registrados.</p>}
      <div className="eyebrow">Emergencias asociadas · {(g.emergencias || []).length}</div>
      {(g.emergencias || []).length ? (
        <div className="flex flex-wrap gap-1.5">
          {g.emergencias.map((e) => esAdminSistema
            ? <Link key={e.parte_id} to={`/admin/emergencias/${e.parte_id}`} className="inline-flex h-9 items-center rounded-full bg-pri-soft px-3 text-[13px] font-semibold text-pri-ink no-underline hover:underline">{e.codigo}</Link>
            : <span key={e.parte_id} className="inline-flex h-8 items-center rounded-full bg-pri-soft px-3 text-[13px] font-semibold text-pri-ink">{e.codigo}</span>)}
        </div>
      ) : <p className="text-tinta2">Sin emergencias asociadas.</p>}
    </>
  );
}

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
        accion={<div className="flex items-center gap-1.5">
          {lista.length > 0 && <BotonExcel archivo={`guardias_${hoyISO()}`} hoja="Guardias"
            columnas={['Fecha', 'Tipo', 'Rol', 'Clave', 'Nombre', 'Estado', 'Pieza', 'Cama', 'Observaciones de la guardia', 'Emergencias']}
            filas={() => lista.flatMap((g) => g.integrantes.map((i) => [g.fecha, g.tipo, i.es_jefe ? 'Jefe de guardia' : i.es_conductor ? 'Conductor' : 'Integrante', i.clave, i.nombre,
              textoIntegrante(leerIntegrante(i.de_turno, i.observacion)), i.pieza, i.cama, g.observaciones, g.emergencias.map((e) => e.codigo).join(', ')]))} />}
          <IconButton etiqueta="Actualizar" onClick={() => void q.refetch()} disabled={q.isFetching}><RefreshCw size={19} strokeWidth={TRAZO} className={q.isFetching ? '[animation:pz-spin_.8s_linear_infinite]' : undefined} /></IconButton>
        </div>}>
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
        {mostrada && <Detalle g={mostrada} />}
      </Sheet>
    </>
  );
}

/** Estado del integrante (presente, apoyo, inasistencia) y atraso, leídos de «de turno» + «observación». */
function EstadoBadges({ deTurno, observacion }: { deTurno: boolean; observacion: string | null }) {
  const e = leerIntegrante(deTurno, observacion);
  return (
    <>
      <Badge tono={e.estado === 'presente' ? 'exito' : e.estado === 'apoyo' ? 'pri' : e.estado === 'justificada' ? 'aviso' : 'peligro'}>{ETIQUETA_ESTADO[e.estado]}</Badge>
      {e.atraso != null && <Badge tono="aviso">Atraso {e.atraso} min</Badge>}
    </>
  );
}
function DetalleObs({ deTurno, observacion }: { deTurno: boolean; observacion: string | null }) {
  const e = leerIntegrante(deTurno, observacion);
  const t = e.motivo ? 'Motivo: ' + e.motivo : e.nota ? 'Observación: ' + e.nota : '';
  return t ? <div className="mt-0.5 text-[13px] [overflow-wrap:anywhere]">{t}</div> : null;
}
