import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import * as api from '@/api';
import type { AuditoriaPd } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, Buscador, Button, EmptyState, ErrorState, Field, IconButton, KPI, Kpis, KpisSkeleton, ListaSkeleton, Select, TRAZO, usePaginado } from '@/components/ui';
import { fFechaHora } from '@/lib/fechas';
import { useRetardo } from '@/lib/hooks';
import { PanelFiltros } from './comunes';
import { DiffTabla, etiquetaCampo } from './DiffTabla';

const ENTIDADES: Record<string, string> = { '': 'Todo', parte: 'Emergencias', guardia: 'Guardias', turno: 'Turnos semanales', turno_dia: 'Turnos por día', usuario: 'Accesos al panel', cargo: 'Claves radiales', informe: 'Plantillas de informes' };
const ENTIDAD_UNA: Record<string, string> = { parte: 'Emergencia', guardia: 'Guardia', turno: 'Turno semanal', turno_dia: 'Turno por día', usuario: 'Acceso al panel', cargo: 'Clave radial', informe: 'Plantilla de informe' };
const ACCIONES: Record<string, { texto: string; tono: 'exito' | 'aviso' | 'peligro' | 'pri' }> = {
  crear: { texto: 'Creación', tono: 'exito' }, actualizar: { texto: 'Actualización', tono: 'aviso' }, actualizar_admin: { texto: 'Edición desde el panel', tono: 'aviso' },
  eliminar: { texto: 'Eliminación', tono: 'peligro' }, eliminar_admin: { texto: 'Eliminación desde el panel', tono: 'peligro' },
  menus_admin: { texto: 'Cambio de acceso al panel', tono: 'pri' }, marcar_prueba: { texto: 'Marca de prueba', tono: 'pri' },
};
const accionDe = (a: string) => ACCIONES[a] ?? { texto: etiquetaCampo(a || 'cambio'), tono: 'aviso' as const };

function Registro({ a }: { a: AuditoriaPd }) {
  const [abierto, setAbierto] = useState(false);
  const acc = accionDe(a.accion);
  return (
    <div className="border-b border-linea last:border-b-0">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((x) => !x)} className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-surf2">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="min-w-0">{a.nombre || 'Sin nombre'}</b>{a.clave && <span className="text-[12.5px] text-tinta2">{a.clave}</span>}<Badge tono={acc.tono}>{acc.texto}</Badge></span>
          <span className="mt-0.5 block text-[12.5px] text-tinta2"><span className="tabular-nums">{fFechaHora(a.fecha)}</span> · {ENTIDAD_UNA[a.entidad] ?? etiquetaCampo(a.entidad || 'registro')}{a.referencia ? <> · <b className="font-semibold text-tinta">{a.referencia}</b></> : null}</span>
        </span>
        {abierto ? <ChevronDown size={19} strokeWidth={TRAZO} className="mt-0.5 shrink-0 text-tinta3" /> : <ChevronRight size={19} strokeWidth={TRAZO} className="mt-0.5 shrink-0 text-tinta3" />}
      </button>
      {abierto && (
        <div className="px-3.5 pb-3.5">
          <div className="eyebrow mb-1.5">Cambios registrados</div>
          <DiffTabla antes={a.antes} despues={a.despues} />
        </div>
      )}
    </div>
  );
}

export default function AuditoriaPage() {
  const [entidad, setEntidad] = useState('');
  const [texto, setTexto] = useState('');
  const textoQ = useRetardo(texto.trim(), 300);
  const q = useQuery({ queryKey: ['admin', 'auditoria', entidad, textoQ], queryFn: () => api.pdAdminAuditoria(entidad || null, textoQ || null), placeholderData: (previo) => previo });
  const lista = Array.isArray(q.data) ? q.data : [];
  const { visibles, boton } = usePaginado(lista, 20, `${entidad}|${textoQ}`);
  const hayFiltros = !!(entidad || texto);
  const limpiar = () => { setEntidad(''); setTexto(''); };

  return (
    <>
      <Titulo detalle="Quién creó, editó o eliminó partes, guardias y accesos al panel."
        accion={<IconButton etiqueta="Actualizar" onClick={() => void q.refetch()} disabled={q.isFetching}><RefreshCw size={19} strokeWidth={TRAZO} className={q.isFetching ? '[animation:pz-spin_.8s_linear_infinite]' : undefined} /></IconButton>}>
        Auditoría
      </Titulo>
      {q.isPending ? <KpisSkeleton n={1} /> : q.isError ? null : <Kpis><KPI etiqueta="Registros encontrados" valor={lista.length} detalle="Máximo: los 300 más recientes" /></Kpis>}
      <PanelFiltros abiertoInicial resumen={<Badge tono="pri">{ENTIDADES[entidad]}</Badge>}
        fijo={<Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre o clave" etiqueta="Buscar en la auditoría" />}>
        <Field etiqueta="Tipo de registro" htmlFor="ad-au-ent">
          <Select id="ad-au-ent" value={entidad} onChange={(e) => setEntidad(e.target.value)}>{Object.entries(ENTIDADES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
        </Field>
        {hayFiltros && <Button variante="fantasma" tam="sm" className="self-start" onClick={limpiar}>Limpiar filtros</Button>}
      </PanelFiltros>
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar la auditoría" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="Sin registros" texto="Ningún registro coincide con los filtros." accion={hayFiltros ? <Button variante="secundario" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
        : (
          <>
            <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">{visibles.map((a, i) => <Registro key={`${a.fecha}|${a.referencia}|${a.accion}|${i}`} a={a} />)}</div>
            <div className="flex flex-col items-stretch lg:items-center">{boton}</div>
          </>
        )}
    </>
  );
}
