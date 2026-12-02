import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Filter } from 'lucide-react';
import * as api from '@/api';
import type { AuditoriaSistema } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { Badge, BotonExcel, Button, Card, EmptyState, ErrorState, FechaInput, Field, Input, ListaSkeleton, TRAZO, usePaginado } from '@/components/ui';
import { fFecha, fFechaHora, hoyISO } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { Entrada, I } from './comunes';

// ── De `detalles` (JSON) a una tabla de campos cambiados ──
type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const PARES: Array<[string, string]> = [['antes', 'despues'], ['anterior', 'nuevo'], ['datos_anteriores', 'datos_nuevos'], ['valores_anteriores', 'valores_nuevos'], ['old', 'new'], ['before', 'after']];
const NOMBRES: Record<string, string> = {
  uid_inventario: 'UID', maquina: 'Máquina', categoria: 'Categoría', subcategoria: 'Subcategoría', numero_serie: 'N.º de serie', ano_fabricacion: 'Año de fabricación',
  fecha_adquirida: 'Fecha de adquisición', posicion: 'Posición', estado_asignacion: 'Estado de asignación', condicion: 'Condición', ubicacion_actual: 'Ubicación actual',
  foto_url: 'Foto', contrasena: 'Contraseña', historial_calibracion: 'Historial de calibración', ultima_intervencion: 'Última intervención',
  proxima_intervencion: 'Próxima intervención', historial_danos: 'Historial de daños', ultimo_uso: 'Último uso', ultimo_lavado: 'Último lavado', fecha_ultimo_nivel_carga: 'Fecha del último nivel de carga',
  fecha_ultima_calibracion: 'Fecha de la última calibración', observaciones_adicionales: 'Observaciones adicionales', usuario_registro: 'Registrado por', es_encargado: 'Es encargado',
};
export function nombreCampo(k: string): string {
  if (NOMBRES[k]) return NOMBRES[k];
  const t = k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim().toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : k;
}
export function valorCampo(k: string, v: unknown): string {
  if (v == null || v === '') return '—';
  if (/contrasena|password|token/i.test(k)) return '••••••••';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}T/.test(v) ? fFechaHora(v) : /^\d{4}-\d{2}-\d{2}$/.test(v) ? fFecha(v) : v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) return v.length ? v.join(', ') : '—';
  return JSON.stringify(v);
}
export interface FilaCambio { campo: string; antes: string; despues: string }
/** Devuelve solo los campos que cambiaron. Si el detalle no trae «antes/después», se ubica según la acción. */
export function cambiosDe(detalles: unknown, accion: string): { filas: FilaCambio[]; modo: 'diff' | 'datos' } {
  if (!esObj(detalles)) return { filas: detalles == null || detalles === '' ? [] : [{ campo: 'Detalle', antes: '—', despues: valorCampo('', detalles) }], modo: 'datos' };
  const par = PARES.find(([a, d]) => a in detalles || d in detalles);
  if (par) {
    const a = esObj(detalles[par[0]]) ? (detalles[par[0]] as Obj) : {};
    const d = esObj(detalles[par[1]]) ? (detalles[par[1]] as Obj) : {};
    const claves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
    const filas = claves.filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(d[k] ?? null)).map((k) => ({ campo: nombreCampo(k), antes: valorCampo(k, a[k]), despues: valorCampo(k, d[k]) }));
    // Otros datos sueltos que acompañan al cambio.
    Object.keys(detalles).filter((k) => k !== par[0] && k !== par[1]).forEach((k) => filas.push({ campo: nombreCampo(k), antes: '—', despues: valorCampo(k, detalles[k]) }));
    return { filas, modo: 'diff' };
  }
  const elimina = accion === 'ELIMINAR';
  return { filas: Object.keys(detalles).map((k) => ({ campo: nombreCampo(k), antes: elimina ? valorCampo(k, detalles[k]) : '—', despues: elimina ? '—' : valorCampo(k, detalles[k]) })), modo: 'datos' };
}

const ACCIONES: Record<string, { texto: string; tono: 'exito' | 'aviso' | 'peligro' }> = {
  CREAR: { texto: 'Creación', tono: 'exito' }, ACTUALIZAR: { texto: 'Cambio', tono: 'aviso' }, ELIMINAR: { texto: 'Eliminación', tono: 'peligro' },
};
const TABLAS: Record<string, string> = { inventario_materiales: 'Inventario', bitacora_materiales: 'Bitácora', usuarios: 'Usuarios' };
const LIMITE_ABIERTO = 4;

function TarjetaAuditoria({ log }: { log: AuditoriaSistema }) {
  const acc = ACCIONES[log.accion];
  const { filas } = cambiosDe(log.detalles, log.accion);
  const [abierto, setAbierto] = useState(filas.length <= LIMITE_ABIERTO);
  const id = useId();
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-linea bg-surf p-3.5">
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Badge tono={acc?.tono ?? 'neutro'}>{acc?.texto ?? log.accion}</Badge>
        <b className="min-w-0 flex-1 [overflow-wrap:anywhere]">{log.registro_afectado || 'General'}</b>
        <span className="text-[12.5px] text-tinta2 tabular-nums">{fFechaHora(log.created_at)}</span>
      </header>
      <p className="text-[12.5px] text-tinta2">{TABLAS[log.tabla_afectada] ?? log.tabla_afectada} · Por {log.usuario_responsable || 'Desconocido'}</p>
      {filas.length > LIMITE_ABIERTO && (
        <button type="button" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto((v) => !v)} className="flex h-11 items-center gap-1.5 self-start rounded-[10px] px-2 text-[13px] font-semibold text-pri hover:bg-pri-soft lg:h-9">
          <ChevronDown size={16} strokeWidth={TRAZO} className={cn('transition-transform duration-150', abierto && 'rotate-180')} />{abierto ? 'Ocultar detalle' : `Ver detalle · ${plural(filas.length, 'campo', 'campos')}`}
        </button>
      )}
      {!filas.length ? <p className="text-[13px] text-tinta2">Sin detalle registrado.</p> : abierto && (
        <div id={id} className="overflow-x-auto rounded-[10px] border border-linea">
          <table className="w-full border-collapse text-[13px]">
            <thead><tr className="bg-surf2 text-left text-xs text-tinta2">{['Campo', 'Antes', 'Después'].map((t) => <th key={t} scope="col" className="px-2.5 py-2 font-semibold">{t}</th>)}</tr></thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={i} className="border-t border-linea align-top">
                  <th scope="row" className="px-2.5 py-2 text-left font-medium text-tinta2">{f.campo}</th>
                  <td className={cn('px-2.5 py-2 [overflow-wrap:anywhere]', f.antes === '—' ? 'text-tinta3' : 'text-tinta2 line-through decoration-peligro/60')}>{f.antes}</td>
                  <td className={cn('px-2.5 py-2 font-semibold [overflow-wrap:anywhere]', f.despues === '—' && 'font-normal text-tinta3')}>{f.despues}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

interface Aplicados { desde: string | null; hasta: string | null; maquina: string | null }
/** Auditoría del inventario (solo Administrador de sistema), con los mismos filtros que la app anterior. */
export default function Auditoria() {
  const id = useId();
  const [f, setF] = useState({ desde: '', hasta: '', maquina: '' });
  const [aplicados, setAplicados] = useState<Aplicados>({ desde: null, hasta: null, maquina: null });
  const q = useQuery({ queryKey: ['inv-auditoria', aplicados], queryFn: () => api.obtenerAuditoriaSistema(aplicados.desde, aplicados.hasta, aplicados.maquina) });
  const lista = q.data ?? [];
  const { visibles, boton } = usePaginado(lista, 20, aplicados);
  const rangoMalo = !!f.desde && !!f.hasta && f.desde > f.hasta;
  const aplicar = () => {
    const a = { desde: f.desde || null, hasta: f.hasta || null, maquina: f.maquina.trim() || null };
    const igual = a.desde === aplicados.desde && a.hasta === aplicados.hasta && a.maquina === aplicados.maquina;
    setAplicados(a);
    if (igual) void q.refetch();
  };
  return (
    <>
      <Titulo detalle="Registro de creaciones, cambios y eliminaciones. Solo lo ve el Administrador de sistema.">Auditoría del inventario</Titulo>
      <Card>
        <form className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_1fr_1.3fr_auto]" onSubmit={(e) => { e.preventDefault(); if (!rangoMalo) aplicar(); }}>
          <Field etiqueta="Desde" htmlFor={`${id}-d`}><FechaInput id={`${id}-d`} value={f.desde} onChange={(desde) => setF((v) => ({ ...v, desde }))} /></Field>
          <Field etiqueta="Hasta" htmlFor={`${id}-h`}><FechaInput id={`${id}-h`} value={f.hasta} onChange={(hasta) => setF((v) => ({ ...v, hasta }))} invalido={rangoMalo} /></Field>
          <Field etiqueta="Máquina, UID o detalle" htmlFor={`${id}-m`} className="col-span-2 lg:col-span-1"><Input id={`${id}-m`} value={f.maquina} placeholder="Ej.: B20002" onChange={(e) => setF((v) => ({ ...v, maquina: e.target.value }))} /></Field>
          <Button type="submit" className="col-span-2 lg:col-span-1" disabled={rangoMalo} cargando={q.isFetching} icono={<Filter {...I} />}>Aplicar filtros</Button>
          {rangoMalo && <p role="alert" className="col-span-full text-[12.5px] font-medium text-peligro">La fecha «Desde» no puede ser posterior a «Hasta».</p>}
        </form>
      </Card>
      {q.isPending ? <ListaSkeleton filas={5} />
        : q.isError ? <ErrorState error={q.error} onReintentar={() => void q.refetch()} />
          : !lista.length ? <EmptyState tipo="busqueda" titulo="Sin registros" texto="No se encontraron registros de auditoría con estos filtros." />
            : (
              <>
                <div className="flex items-center gap-2">
                  <p className="flex-1 text-[12.5px] text-tinta2" role="status">{plural(lista.length, 'registro', 'registros')}</p>
                  <BotonExcel archivo={`auditoria_inventario_${hoyISO()}`} hoja="Auditoría inventario" columnas={['Fecha', 'Acción', 'Tabla', 'Registro', 'Responsable', 'Campo', 'Antes', 'Después']}
                    filas={() => lista.flatMap((l) => { const c = cambiosDe(l.detalles, l.accion).filas; const base = [fFechaHora(l.created_at), ACCIONES[l.accion]?.texto ?? l.accion, TABLAS[l.tabla_afectada] ?? l.tabla_afectada, l.registro_afectado, l.usuario_responsable]; return c.length ? c.map((x) => [...base, x.campo, x.antes, x.despues]) : [base]; })} />
                </div>
                <div className="grid items-start gap-3 lg:grid-cols-2">{visibles.map((log, i) => <Entrada key={log.id ?? i} i={i % 20}><TarjetaAuditoria log={log} /></Entrada>)}</div>
                <div className="flex flex-col items-stretch">{boton}</div>
              </>
            )}
    </>
  );
}
