import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import * as api from '@/api';
import type { AuditoriaPd } from '@/api/types';
import { useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, Buscador, Button, EmptyState, ErrorState, IconButton, ListaSkeleton, Segmented, Select, TRAZO, usePaginado } from '@/components/ui';
import { fFechaHora } from '@/lib/fechas';
import { useRetardo } from '@/lib/hooks';
import AuditoriaInventario from './AuditoriaInventario';
import { DiffTabla, etiquetaCampo } from './DiffTabla';

/** Tipos de registro: plural para el filtro y singular para cada fila. */
const TIPOS: Record<string, [string, string]> = {
  parte: ['Partes', 'Parte'], guardia: ['Guardias', 'Guardia'], turno: ['Turnos de la semana', 'Turno de la semana'], turno_dia: ['Turnos de un día', 'Turno de un día'],
  preseleccion: ['Preselecciones', 'Preselección'], usuario: ['Cuentas y accesos', 'Cuenta'], perfil: ['Fotos de perfil', 'Perfil'],
  cargo: ['Cargos', 'Cargo'], rol: ['Permisos por rol', 'Rol'], informe: ['Plantillas de informes', 'Plantilla de informe'],
};
const ACCIONES: Record<string, { texto: string; tono: 'exito' | 'aviso' | 'peligro' | 'pri' }> = {
  crear: { texto: 'Creación', tono: 'exito' }, editar: { texto: 'Edición', tono: 'aviso' }, actualizar: { texto: 'Edición', tono: 'aviso' }, actualizar_admin: { texto: 'Edición desde el panel', tono: 'aviso' },
  eliminar: { texto: 'Eliminación', tono: 'peligro' }, eliminar_admin: { texto: 'Eliminación desde el panel', tono: 'peligro' },
  menus_admin: { texto: 'Cambio de acceso al panel', tono: 'pri' }, marcar_prueba: { texto: 'Marca de prueba', tono: 'pri' },
  pdf_ok: { texto: 'PDF generado', tono: 'exito' }, pdf_error: { texto: 'Falló el PDF', tono: 'peligro' }, foto: { texto: 'Cambio de foto', tono: 'pri' },
  invitaciones: { texto: 'Invitación creada', tono: 'pri' }, activar_cuenta: { texto: 'Cuenta activada', tono: 'exito' }, conductor_rentado: { texto: 'Cambio de conductor rentado', tono: 'pri' },
  crear_plantilla: { texto: 'Creación', tono: 'exito' }, editar_plantilla: { texto: 'Edición', tono: 'aviso' }, eliminar_plantilla: { texto: 'Eliminación', tono: 'peligro' },
  crear_cargo: { texto: 'Cargo creado', tono: 'exito' }, editar_cargo: { texto: 'Cargo editado', tono: 'aviso' }, eliminar_cargo: { texto: 'Cargo eliminado', tono: 'peligro' },
  asignar_cargo: { texto: 'Nuevo titular', tono: 'exito' }, editar_asignacion: { texto: 'Cambio de fechas del titular', tono: 'aviso' }, quitar_asignacion: { texto: 'Titular quitado', tono: 'peligro' },
  preparar_periodo: { texto: 'Próximo período preparado', tono: 'pri' }, oficial_por_cargo: { texto: 'Permisos de Oficial por cargo', tono: 'pri' }, permisos_por_cargo: { texto: 'Permisos según el cargo', tono: 'pri' },
  dar_baja: { texto: 'Dada de baja', tono: 'peligro' }, reactivar: { texto: 'Reactivada', tono: 'exito' },
  editar_rol: { texto: 'Cambio de permisos del rol', tono: 'pri' },
};
const accionDe = (a: string) => ACCIONES[(a || '').toLowerCase()] ?? { texto: etiquetaCampo((a || 'cambio').toLowerCase()), tono: 'aviso' as const };

function Registro({ a }: { a: AuditoriaPd }) {
  const [abierto, setAbierto] = useState(false);
  const acc = accionDe(a.accion);
  return (
    <div className="border-b border-linea last:border-b-0">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((x) => !x)} className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left hover:bg-surf2">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="min-w-0">{a.nombre || 'Sin nombre'}</b>{a.clave && <span className="text-[12.5px] text-tinta2">{a.clave}</span>}<Badge tono={acc.tono}>{acc.texto}</Badge></span>
          <span className="mt-0.5 block text-[12.5px] text-tinta2"><span className="tabular-nums">{fFechaHora(a.fecha)}</span> · {TIPOS[a.entidad]?.[1] ?? etiquetaCampo(a.entidad || 'registro')}{a.referencia ? <> · <b className="font-semibold text-tinta">{a.referencia}</b></> : null}</span>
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

/** Historial de cambios: el del portal y, para el Administrador de sistema, también el del inventario. */
export default function AuditoriaPage() {
  const { esAdminSistema } = useSesion();
  const [params, setParams] = useSearchParams();
  const inventario = esAdminSistema && params.get('de') === 'inventario';
  return (
    <>
      <Titulo detalle="Quién creó, editó o eliminó algo, y qué cambió.">Historial de cambios</Titulo>
      {esAdminSistema && <Segmented etiqueta="Qué historial ver" valor={inventario ? 'inventario' : 'portal'} onCambio={(v) => setParams(v === 'inventario' ? { de: v } : {}, { replace: true })} className="w-full max-w-[420px]"
        opciones={[{ valor: 'portal', texto: 'Partes y personas' }, { valor: 'inventario', texto: 'Inventario' }]} />}
      {inventario ? <AuditoriaInventario /> : <AuditoriaPortal />}
    </>
  );
}

function AuditoriaPortal() {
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
      <div className="grid gap-3 sm:grid-cols-[1fr_260px_auto] sm:items-end">
        <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, clave o código" etiqueta="Buscar en el historial" />
        <Select aria-label="Tipo de registro" value={entidad} onChange={(e) => setEntidad(e.target.value)}><option value="">Todos los tipos</option>{Object.entries(TIPOS).map(([v, [t]]) => <option key={v} value={v}>{t}</option>)}</Select>
        <IconButton etiqueta="Actualizar" className="max-sm:hidden" onClick={() => void q.refetch()} disabled={q.isFetching}><RefreshCw size={19} strokeWidth={TRAZO} className={q.isFetching ? '[animation:pz-spin_.8s_linear_infinite]' : undefined} /></IconButton>
      </div>
      {lista.length >= 300 && <p className="text-[12.5px] text-tinta2">Se ven los 300 registros más recientes. Busca o filtra para ver anteriores.</p>}
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar el historial" error={q.error} onReintentar={() => void q.refetch()} />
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
