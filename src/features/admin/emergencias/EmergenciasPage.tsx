import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, FlaskConical, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { ParteAdmin } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, BotonExcel, Buscador, Button, EmptyState, ErrorState, FechaInput, Field, IconButton, KPI, Kpis, KpisSkeleton, ListaSkeleton, Segmented, TRAZO, usePaginado } from '@/components/ui';
import { fFecha, fHora, hoyISO } from '@/lib/fechas';
import { nombreCorto, plural } from '@/lib/formato';
import { useEsEscritorio, useRetardo } from '@/lib/hooks';
import { MenuMas, PanelFiltros, type AccionMenu } from '../comunes';
import { useAccionesParte } from './acciones';
import { EditorParte } from './EditorParte';
import { VisorPdf } from './VisorPdf';

type Tipo = 'reales' | 'todas' | 'pruebas';
const TIPOS: Record<Tipo, string> = { reales: 'Solo reales', todas: 'Todos', pruebas: 'De prueba' };
const I = { size: 18, strokeWidth: TRAZO };

export default function EmergenciasPage() {
  const { esAdminSistema } = useSesion();
  const { nombreDe } = useDirectorio();
  const esc = useEsEscritorio();
  const nav = useNavigate();
  const loc = useLocation();
  const params = useParams();
  const idEditor = esAdminSistema && params.id && /^\d+$/.test(params.id) ? Number(params.id) : null;

  const [texto, setTexto] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [tipo, setTipo] = useState<Tipo>('reales');
  const [pdf, setPdf] = useState<number | null>(null);
  const textoQ = useRetardo(texto.trim(), 250);
  const acciones = useAccionesParte();

  // Se piden reales y de prueba juntos (mismos filtros de texto y fechas) para que el indicador «De prueba» no dependa del tipo elegido.
  const q = useQuery({
    queryKey: ['admin', 'emergencias', textoQ, desde, hasta],
    queryFn: () => api.pdAdminEmergencias({ texto: textoQ || null, desde: desde || null, hasta: hasta || null, pruebas: 'todas' }),
    placeholderData: (previo) => previo,
  });
  const todos = useMemo(() => (Array.isArray(q.data) ? q.data : []), [q.data]);
  const lista = useMemo(() => (tipo === 'todas' ? todos : todos.filter((p) => (tipo === 'pruebas') === !!p.es_prueba)), [todos, tipo]);
  const { visibles, boton } = usePaginado(lista, 20, `${textoQ}|${desde}|${hasta}|${tipo}`);
  const nPrueba = todos.filter((p) => p.es_prueba).length;
  const hayFiltros = !!(texto || desde || hasta || tipo !== 'reales');
  const limpiar = () => { setTexto(''); setDesde(''); setHasta(''); setTipo('reales'); };

  const abrir = (p: ParteAdmin) => nav(`/admin/emergencias/${p.id}`, { state: { desdeLista: true } });
  const cerrarEditor = () => { if ((loc.state as { desdeLista?: boolean } | null)?.desdeLista) nav(-1); else nav('/admin/emergencias', { replace: true }); };
  const mando = (p: ParteAdmin) => (p.mando_compania ? (nombreDe(p.mando_compania) === p.mando_compania ? p.mando_compania : `${nombreCorto(nombreDe(p.mando_compania))} (${p.mando_compania})`) : '—');
  const codigo = (p: ParteAdmin) => p.codigo || `Parte #${p.id}`;
  const cuando = (p: ParteAdmin) => `${p.fecha_inicio ? fFecha(p.fecha_inicio) : 'Sin fecha'} · ${fHora(p.hora_inicio)}`;
  const lugar = (p: ParteAdmin) => [p.direccion, p.ciudad].filter(Boolean).join(', ') || 'Sin ubicación';
  const mayor = (p: ParteAdmin) => (Array.isArray(p.material_mayor) && p.material_mayor.length ? p.material_mayor.join(', ') : 'No indicado');
  const reporto = (p: ParteAdmin) => p.reportado_por_nombre || p.reportado_por || 'Sin reportante';
  const menu = (p: ParteAdmin, conEditar: boolean): AccionMenu[] => [
    { texto: 'Ver y editar la ficha', icono: <Pencil {...I} />, onSelect: () => abrir(p), oculto: !conEditar },
    { texto: 'Ver o descargar el PDF', icono: <FileText {...I} />, onSelect: () => setPdf(p.id) },
    { texto: p.es_prueba ? 'Marcar como real' : 'Marcar como prueba', icono: <FlaskConical {...I} />, onSelect: () => void acciones.marcarPrueba(p) },
    { texto: 'Eliminar parte', icono: <Trash2 {...I} />, peligro: true, onSelect: () => void acciones.eliminar(p) },
  ];

  return (
    <>
      <Titulo detalle={esAdminSistema ? 'Consulta y administra la ficha completa de cada parte.' : 'Consulta de los partes registrados (solo lectura).'}
        accion={<div className="flex items-center gap-1.5">
          {lista.length > 0 && <BotonExcel archivo={`partes_${hoyISO()}`} hoja="Partes" texto="Excel"
            columnas={['Código', 'Fecha', 'Hora inicio', 'Hora término', 'Acto', 'Dirección', 'Ciudad', 'Mando CBPM', 'Mando Compañía', 'Material mayor', 'Conductores', 'Máquinas concurrentes', 'Asistentes', 'Reportado por', 'Prueba']}
            filas={() => lista.map((p) => [codigo(p), p.fecha_inicio, fHora(p.hora_inicio), fHora(p.hora_termino), p.tipo_acto, p.direccion, p.ciudad, p.mando_cbpm, p.mando_compania, mayor(p),
              (p.unidades ?? []).filter((u) => u.conductor).map((u) => `${u.unidad}: ${nombreDe(u.conductor)}`).join(', '), p.maquinas_concurrentes, p.asistentes?.length ?? 0, reporto(p), p.es_prueba ? 'Sí' : 'No'])} />}
          <IconButton etiqueta="Actualizar" onClick={() => void q.refetch()} disabled={q.isFetching}><RefreshCw size={19} strokeWidth={TRAZO} className={q.isFetching ? '[animation:pz-spin_.8s_linear_infinite]' : undefined} /></IconButton>
        </div>}>
        Partes de emergencia
      </Titulo>

      {q.isPending ? <KpisSkeleton /> : q.isError ? null : (
        <Kpis>
          <KPI etiqueta="Partes encontrados" valor={lista.length} detalle={TIPOS[tipo]} />
          <KPI etiqueta="Reales" valor={todos.length - nPrueba} />
          <KPI etiqueta="De prueba" valor={nPrueba} />
        </Kpis>
      )}

      <PanelFiltros resumen={<Badge tono="pri">{TIPOS[tipo]}{desde || hasta ? ' · con fechas' : ''}</Badge>}
        fijo={<Buscador value={texto} onChange={setTexto} placeholder="Buscar por código, dirección, acto o reportante" etiqueta="Buscar partes" />}>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Desde" htmlFor="ad-em-desde"><FechaInput id="ad-em-desde" value={desde} onChange={setDesde} max={hasta || undefined} /></Field>
          <Field etiqueta="Hasta" htmlFor="ad-em-hasta"><FechaInput id="ad-em-hasta" value={hasta} onChange={setHasta} min={desde || undefined} /></Field>
        </div>
        <div className="flex flex-col gap-[5px]">
          <span className="text-[13px] font-semibold text-tinta2">Tipo de parte</span>
          <Segmented<Tipo> etiqueta="Tipo de parte" valor={tipo} onCambio={setTipo} opciones={(Object.keys(TIPOS) as Tipo[]).map((v) => ({ valor: v, texto: TIPOS[v] }))} />
        </div>
        {hayFiltros && <Button variante="fantasma" tam="sm" className="self-start" onClick={limpiar}>Limpiar filtros</Button>}
      </PanelFiltros>

      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar los partes" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="partes" titulo="No hay partes que coincidan" texto="Prueba con otras fechas o limpia los filtros." accion={hayFiltros ? <Button variante="secundario" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
        : esc ? (
          <div className="overflow-x-auto rounded-[14px] border border-linea bg-surf">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:px-3 [&>th]:py-2.5 [&>th]:text-left [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-tinta3">
                  <th scope="col">Código</th><th scope="col">Fecha</th><th scope="col">Acto y lugar</th><th scope="col">Mando de Compañía</th><th scope="col">Material mayor</th>
                  <th scope="col" className="text-right!">Asist.</th>{esAdminSistema && <th scope="col"><span className="sr-only">Acciones</span></th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.id} className="border-b border-linea last:border-b-0 [&>td]:px-2.5 [&>td]:py-2 [&>td]:align-middle">
                    <td className="whitespace-nowrap"><b>{codigo(p)}</b>{p.es_prueba && <Badge tono="aviso" className="ml-1.5">Prueba</Badge>}</td>
                    <td className="whitespace-nowrap tabular-nums">{cuando(p)}</td>
                    <td className="max-w-[210px]"><div className="truncate font-medium" title={p.tipo_acto}>{p.tipo_acto || 'Sin especificar'}</div><div className="truncate text-[12.5px] text-tinta2" title={`${lugar(p)} · Reportó ${reporto(p)}`}>{lugar(p)}</div></td>
                    <td>{mando(p)}</td>
                    <td className="whitespace-nowrap">{mayor(p)}</td>
                    <td className="text-right tabular-nums">{(p.asistentes || []).length}</td>
                    {esAdminSistema && (
                      <td className="w-px whitespace-nowrap pl-0! text-right">
                        <div className="flex items-center justify-end">
                          <Button variante="fantasma" tam="sm" icono={<Pencil size={16} strokeWidth={TRAZO} />} onClick={() => abrir(p)}>Editar</Button>
                          <MenuMas etiqueta={`Más acciones para ${codigo(p)}`} acciones={menu(p, false)} className="size-9!" />
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {visibles.map((p) => {
              const cuerpo = (
                <>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="min-w-0">{codigo(p)} · {p.tipo_acto || 'Sin especificar'}</b>{p.es_prueba && <Badge tono="aviso">Prueba</Badge>}</span>
                  <span className="text-[12.5px] text-tinta2 tabular-nums">{cuando(p)}–{fHora(p.hora_termino)} · {mayor(p)}</span>
                  <span className="text-[13px] [overflow-wrap:anywhere]">{lugar(p)}</span>
                  <span className="text-[12.5px] text-tinta2">Mando: {mando(p)} · {plural((p.asistentes || []).length, 'asistente', 'asistentes')}</span>
                  <span className="text-[12.5px] text-tinta2">Reportó {reporto(p)}</span>
                </>
              );
              return (
                <div key={p.id} className="flex items-start border-b border-linea last:border-b-0">
                  {esAdminSistema
                    ? <button type="button" onClick={() => abrir(p)} aria-label={`Abrir la ficha de ${codigo(p)}`} className="flex min-w-0 flex-1 flex-col gap-1 py-3 pr-1 pl-3.5 text-left hover:bg-surf2">{cuerpo}</button>
                    : <div className="flex min-w-0 flex-1 flex-col gap-1 px-3.5 py-3">{cuerpo}</div>}
                  {esAdminSistema && <MenuMas etiqueta={`Más acciones para ${codigo(p)}`} acciones={menu(p, true)} className="mt-1 mr-1" />}
                </div>
              );
            })}
          </div>
        )}
      {!q.isPending && !q.isError && lista.length > 0 && <div className="flex flex-col items-stretch lg:items-center">{boton}</div>}

      {esAdminSistema && <EditorParte id={idEditor} onCerrar={cerrarEditor} />}
      {esAdminSistema && <VisorPdf id={pdf} onCerrar={() => setPdf(null)} />}
    </>
  );
}
