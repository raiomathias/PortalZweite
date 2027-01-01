import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import * as api from '@/api';
import type { AuditoriaSistema } from '@/api/types';
import { Badge, Buscador, EmptyState, ErrorState, FechaInput, Field, ListaSkeleton, TRAZO, usePaginado } from '@/components/ui';
import { fFecha, fFechaHora } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useRetardo } from '@/lib/hooks';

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

/** Cambios en el material del inventario (solo Administrador de sistema). Los filtros se aplican solos. */
export default function AuditoriaInventario() {
  const id = useId();
  const [f, setF] = useState({ desde: '', hasta: '', texto: '' });
  const texto = useRetardo(f.texto.trim(), 300);
  const malo = !!f.desde && !!f.hasta && f.desde > f.hasta;
  const filtro = [f.desde || null, f.hasta || null, texto || null] as const;
  const q = useQuery({ queryKey: ['inv-auditoria', ...filtro], enabled: !malo, queryFn: () => api.obtenerAuditoriaSistema(...filtro), placeholderData: (previo) => previo });
  const lista = q.data ?? [];
  const { visibles, boton } = usePaginado(lista, 20, filtro.join('|'));
  return (
    <>
      <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_170px_170px]">
        <div className="col-span-2 lg:col-span-1"><Buscador value={f.texto} onChange={(t) => setF((v) => ({ ...v, texto: t }))} placeholder="Buscar por UID, máquina o dato cambiado" etiqueta="Buscar en los cambios del inventario" /></div>
        <Field etiqueta="Desde" htmlFor={`${id}-d`}><FechaInput id={`${id}-d`} value={f.desde} onChange={(desde) => setF((v) => ({ ...v, desde }))} /></Field>
        <Field etiqueta="Hasta" htmlFor={`${id}-h`}><FechaInput id={`${id}-h`} value={f.hasta} onChange={(hasta) => setF((v) => ({ ...v, hasta }))} invalido={malo} /></Field>
        {malo && <p role="alert" className="col-span-full text-[12.5px] font-medium text-peligro">La fecha «Desde» no puede ser posterior a «Hasta».</p>}
      </div>
      {malo ? null : q.isPending ? <ListaSkeleton filas={5} />
        : q.isError ? <ErrorState error={q.error} onReintentar={() => void q.refetch()} />
          : !lista.length ? <EmptyState tipo="busqueda" titulo="Sin registros" texto="No hay cambios del inventario con estos filtros." />
            : (
              <>
                <p className="text-[12.5px] text-tinta2" role="status">{lista.length >= 150 ? 'Los 150 cambios más recientes. Usa las fechas para ver anteriores.' : plural(lista.length, 'cambio', 'cambios')}</p>
                <div className="grid items-start gap-3 lg:grid-cols-2">{visibles.map((log, i) => <TarjetaAuditoria key={log.id ?? i} log={log} />)}</div>
                <div className="flex flex-col items-stretch">{boton}</div>
              </>
            )}
    </>
  );
}
