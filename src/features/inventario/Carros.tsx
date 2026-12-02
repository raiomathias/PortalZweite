import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Camera, ClipboardList, Gauge, List, Map as MapIcon, Pencil, Plus, RefreshCw, Truck, Users, Wrench } from 'lucide-react';
import * as api from '@/api';
import type { Carro, CarroDetalle, DatosCarro, EstadoCarro } from '@/api/types';
import { CLAVE_DATOS, useDirectorio } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import {
  Aviso, Badge, BotonExcel, Button, Card, Chip, Consulta, EmptyState, Field, Input, KPI, Kpis, Kv, ListaSkeleton, Punto, Segmented, Select, Sheet, Spinner, Textarea, useConfirmar, useToast,
} from '@/components/ui';
import { ESTADOS_CARRO, fKm, modeloCarro, textoEstadoCarro, tonoEstadoCarro } from '@/lib/carros';
import { fFecha, fFechaHora, hoyISO } from '@/lib/fechas';
import { cn, colorMaquina, fNum, nombreCorto, plural } from '@/lib/formato';
import { I, msgError, PieHoja, useInv } from './comunes';

export const CLAVE_CARROS = ['carros'] as const;

/** Refresca todo lo que depende de los carros: lista, ficha, datos iniciales (inventario) y directorio. */
export function useRefrescarCarros() {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: CLAVE_CARROS }), qc.invalidateQueries({ queryKey: ['carro'] }), qc.invalidateQueries({ queryKey: ['conductores'] }),
    qc.invalidateQueries({ queryKey: CLAVE_DATOS }), qc.invalidateQueries({ queryKey: ['directorio'] }),
  ]);
}

export function EstadoCarroBadge({ estado, className }: { estado?: string | null; className?: string }) {
  const tono = tonoEstadoCarro(estado);
  return <Badge tono={tono} className={className}><Punto tono={tono} />{textoEstadoCarro(estado)}</Badge>;
}

/** Material mayor: la flota con su estado y el material menor que lleva cada carro. */
export default function Carros() {
  const { permisos } = useInv();
  const q = useQuery({ queryKey: CLAVE_CARROS, queryFn: api.pdCarros });
  const [abierto, setAbierto] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ nuevo: true } | { nuevo: false; carro: Carro } | null>(null);
  const [verBajas, setVerBajas] = useState(false);
  const puede = permisos.puede_gestionar_material_mayor === true;

  return (
    <>
      <Titulo detalle="Estado de cada carro, su material menor, conductores y últimas salidas."
        accion={puede ? <Button tam="sm" className="h-11 lg:h-9" icono={<Plus {...I} />} onClick={() => setEditor({ nuevo: true })}>Nuevo carro</Button> : undefined}>
        Material mayor
      </Titulo>
      <Consulta q={q} cargando={<ListaSkeleton filas={3} />} esVacio={(d) => !d?.length}
        vacio={<EmptyState tipo="inventario" titulo="Aún no hay carros" texto={puede ? 'Agrega el primero con «Nuevo carro».' : 'Cuando se registren aparecerán aquí.'} />}>
        {(todos) => {
          const activos = todos.filter((c) => c.activa);
          const bajas = todos.filter((c) => !c.activa);
          const enServicio = activos.filter((c) => c.estado === 'en_servicio').length;
          const vencidas = activos.reduce((s, c) => s + (c.material?.cargas_vencidas ?? 0), 0);
          return (
            <>
              <Kpis>
                <KPI etiqueta="En servicio" valor={`${enServicio} de ${activos.length}`} detalle={enServicio < activos.length ? <span className="text-aviso">Revisa los que no están en servicio</span> : 'Toda la flota operativa'} />
                <KPI etiqueta="Salidas este año" valor={activos.reduce((s, c) => s + (c.salidas?.anio ?? 0), 0)} />
                <KPI etiqueta="Material menor" valor={activos.reduce((s, c) => s + (c.material?.total ?? 0), 0)} detalle={`${fNum(activos.reduce((s, c) => s + (c.material?.no_operativos ?? 0), 0))} no operativos`} />
                <KPI etiqueta="Cargas vencidas" valor={vencidas} />
              </Kpis>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {activos.map((c) => <TarjetaCarro key={c.nombre} c={c} onAbrir={() => setAbierto(c.nombre)} />)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {bajas.length > 0 && <Button variante="fantasma" tam="sm" icono={<Archive {...I} />} onClick={() => setVerBajas((v) => !v)}>{verBajas ? 'Ocultar dados de baja' : `Ver dados de baja (${bajas.length})`}</Button>}
                <span className="flex-1" />
                <BotonExcel archivo={`material_mayor_${hoyISO()}`} hoja="Material mayor"
                  columnas={['Carro', 'Activo', 'Estado', 'Motivo', 'Desde', 'Tipo', 'Descripción', 'Marca', 'Modelo', 'Año', 'Patente', 'Km (último parte)', 'Salidas del año', 'Salidas del mes', 'Última salida', 'Material menor', 'No operativos', 'Cargas vencidas', 'Conductores habilitados', 'Observaciones']}
                  filas={() => todos.map((c) => [c.nombre, c.activa ? 'Sí' : 'No', c.activa ? textoEstadoCarro(c.estado) : 'Dado de baja', c.activa ? c.estado_motivo : c.baja_motivo, c.estado_desde?.slice(0, 10), c.tipo, c.descripcion, c.marca, c.modelo, c.anio, c.patente, c.km,
                    c.salidas?.anio, c.salidas?.mes, c.ultima_salida ? `${c.ultima_salida.codigo} (${c.ultima_salida.fecha})` : null, c.material?.total, c.material?.no_operativos, c.material?.cargas_vencidas, c.conductores?.length, c.observaciones])} />
              </div>
              {verBajas && (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {bajas.map((c) => <TarjetaCarro key={c.nombre} c={c} onAbrir={() => setAbierto(c.nombre)} />)}
                </div>
              )}
            </>
          );
        }}
      </Consulta>
      <FichaCarro nombre={abierto} onCerrar={() => setAbierto(null)} onEditar={(carro) => setEditor({ nuevo: false, carro })} />
      <EditorCarro objetivo={editor} carros={q.data ?? []} onCerrar={() => setEditor(null)} onCreado={(n) => setAbierto(n)} />
    </>
  );
}

function TarjetaCarro({ c, onAbrir }: { c: Carro; onAbrir: () => void }) {
  const { nombreDe } = useDirectorio();
  const m = c.material;
  return (
    <button type="button" onClick={onAbrir} aria-label={`Abrir la ficha de ${c.nombre}`}
      className={cn('flex flex-col overflow-hidden rounded-[14px] border border-linea bg-surf text-left transition-transform duration-150 hover:border-azul-300 active:scale-[0.99]', !c.activa && 'opacity-70')}>
      <span aria-hidden className="h-1.5 w-full" style={{ background: colorMaquina(c.nombre) }} />
      <span className="flex flex-col gap-2.5 p-3.5">
        <span className="flex items-start gap-3">
          {c.foto_url
            ? <img src={c.foto_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" loading="lazy" />
            : <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink"><Truck size={26} strokeWidth={1.6} /></span>}
          <span className="min-w-0 flex-1">
            <b className="titulo block text-[24px] leading-none">{c.nombre}</b>
            <span className="mt-1 block truncate text-[12.5px] text-tinta2">{[c.descripcion, modeloCarro(c)].filter(Boolean).join(' · ') || 'Sin datos del vehículo'}</span>
          </span>
          {c.activa ? <EstadoCarroBadge estado={c.estado} /> : <Badge tono="neutro">Dado de baja</Badge>}
        </span>
        {c.activa && c.estado !== 'en_servicio' && c.estado_motivo && <span className="rounded-[10px] bg-aviso-soft px-2.5 py-1.5 text-[12.5px] text-tinta">{c.estado_motivo}</span>}
        <span className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12.5px] text-tinta2">
          <span><b className="text-tinta">{fNum(m?.total ?? 0)}</b> {(m?.total ?? 0) === 1 ? 'ítem' : 'ítems'} de material</span>
          <span className={cn((m?.no_operativos ?? 0) > 0 && 'text-peligro')}><b>{fNum(m?.no_operativos ?? 0)}</b> no {(m?.no_operativos ?? 0) === 1 ? 'operativo' : 'operativos'}</span>
          <span className={cn((m?.cargas_vencidas ?? 0) > 0 && 'text-peligro')}><b>{fNum(m?.cargas_vencidas ?? 0)}</b> {(m?.cargas_vencidas ?? 0) === 1 ? 'carga vencida' : 'cargas vencidas'}</span>
          <span><b className="text-tinta">{fNum(c.conductores?.length ?? 0)}</b> {(c.conductores?.length ?? 0) === 1 ? 'conductor' : 'conductores'}</span>
          <span><b className="text-tinta">{fNum(c.salidas?.anio ?? 0)}</b> {(c.salidas?.anio ?? 0) === 1 ? 'salida' : 'salidas'} este año</span>
          <span>{fKm(c.km)}</span>
        </span>
        <span className="border-t border-linea pt-2 text-[12.5px] text-tinta2">
          {c.ultima_salida ? <>Última salida: <b className="text-tinta">{c.ultima_salida.codigo}</b> · {fFecha(c.ultima_salida.fecha)} · {c.ultima_salida.tipo_acto}{c.ultima_salida.conductor ? ` · ${nombreCorto(nombreDe(c.ultima_salida.conductor))}` : ''}</> : 'Sin salidas registradas'}
        </span>
      </span>
    </button>
  );
}

function Seccion({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2"><h3 className="eyebrow flex-1">{titulo}</h3>{accion}</div>
      {children}
    </section>
  );
}

/** Ficha del carro: estado, datos, material menor por compartimento, conductores, salidas e historial. */
function FichaCarro({ nombre, onCerrar, onEditar }: { nombre: string | null; onCerrar: () => void; onEditar: (c: Carro) => void }) {
  const { permisos, irA } = useInv();
  const { nombreDe } = useDirectorio();
  const nav = useNavigate();
  const toast = useToast();
  const refrescar = useRefrescarCarros();
  const archivo = useRef<HTMLInputElement>(null);
  const ultimo = useRef<string | null>(null);
  if (nombre) ultimo.current = nombre;
  const n = nombre ?? ultimo.current;
  const q = useQuery({ queryKey: ['carro', n], queryFn: () => api.pdCarroDetalle(n!), enabled: !!n });
  const [hoja, setHoja] = useState<null | 'estado' | 'baja'>(null);
  const puede = permisos.puede_gestionar_material_mayor === true;

  const foto = useMutation({
    mutationFn: async (f: File) => {
      const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
      const url = await api.subirFoto(`carro-${n!.replace(/[^A-Za-z0-9]/g, '')}-${Date.now()}.${ext}`, f);
      await api.pdCarroFoto(n!, url);
    },
    onSuccess: () => { toast.ok('Foto actualizada.'); void refrescar(); },
    onError: (e) => toast.error(msgError(e)),
  });
  const alElegir = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) foto.mutate(f); };
  const ir = (destino: 'mapa' | 'lista' | 'bitacora', cortina = '') => {
    onCerrar();
    if (destino === 'mapa') nav(`/inventario/mapa?maquina=${encodeURIComponent(n!)}`);
    else irA(destino, { maquina: n!, cortina });
  };

  return (
    <>
      <Sheet abierto={!!nombre} onCerrar={onCerrar} ancho="lg" titulo={n ? `Carro ${n}` : ''} descripcion={q.data ? [q.data.descripcion, modeloCarro(q.data)].filter(Boolean).join(' · ') || undefined : undefined}>
        {q.isPending ? <div className="grid place-items-center py-16 text-pri"><Spinner /></div>
          : q.isError ? <Aviso tono="peligro" titulo="No se pudo cargar la ficha">{msgError(q.error)}</Aviso>
          : q.data && <ContenidoFicha c={q.data} puede={puede} nombreDe={nombreDe} subiendo={foto.isPending}
              onFoto={() => archivo.current?.click()} onEstado={() => setHoja('estado')} onBaja={() => setHoja('baja')} onEditar={() => onEditar(q.data)} ir={ir}
              onConductores={() => { onCerrar(); nav('/inventario/conductores'); }} puedeConductores={permisos.puede_gestionar_conductores === true} />}
        <input ref={archivo} type="file" accept="image/*" className="hidden" aria-label="Elegir una foto del carro" onChange={alElegir} />
      </Sheet>
      {q.data && <HojaEstado c={q.data} abierto={hoja === 'estado'} onCerrar={() => setHoja(null)} />}
      {q.data && <HojaBaja c={q.data} abierto={hoja === 'baja'} onCerrar={() => setHoja(null)} />}
    </>
  );
}

function ContenidoFicha({ c, puede, puedeConductores, nombreDe, subiendo, onFoto, onEstado, onBaja, onEditar, ir, onConductores }: {
  c: CarroDetalle; puede: boolean; puedeConductores: boolean; nombreDe: (clave?: string | null) => string; subiendo: boolean;
  onFoto: () => void; onEstado: () => void; onBaja: () => void; onEditar: () => void; ir: (d: 'mapa' | 'lista' | 'bitacora', cortina?: string) => void; onConductores: () => void;
}) {
  const m = c.material;
  return (
    <div className="flex flex-col gap-5">
      <div className="relative grid h-[180px] shrink-0 place-items-center overflow-hidden rounded-[14px] text-white" style={{ background: colorMaquina(c.nombre) }}>
        {c.foto_url ? <img src={c.foto_url} alt={`Foto del carro ${c.nombre}`} className="size-full object-cover" /> : <span className="flex flex-col items-center gap-1"><Truck size={44} strokeWidth={1.4} /><b className="titulo text-[28px]">{c.nombre}</b></span>}
        {subiendo && <div className="absolute inset-0 grid place-items-center bg-black/45"><span className="flex items-center gap-2 font-medium"><Spinner />Subiendo foto…</span></div>}
        {puede && <Button variante="secundario" tam="sm" className="absolute right-2.5 bottom-2.5" icono={<Camera {...I} />} disabled={subiendo} onClick={onFoto}>{c.foto_url ? 'Cambiar foto' : 'Agregar foto'}</Button>}
      </div>

      <Card className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {c.activa ? <EstadoCarroBadge estado={c.estado} className="text-[13.5px]" /> : <Badge>Dado de baja{c.baja_fecha ? ` el ${fFecha(c.baja_fecha)}` : ''}</Badge>}
          <span className="flex-1 text-[12.5px] text-tinta2">{c.activa && c.estado_desde ? `Desde ${fFechaHora(c.estado_desde)}${c.estado_por ? ` · ${c.estado_por}` : ''}` : ''}</span>
          {puede && c.activa && <Button variante="secundario" tam="sm" icono={<Wrench {...I} />} onClick={onEstado}>Cambiar estado</Button>}
        </div>
        {(c.activa ? c.estado !== 'en_servicio' && c.estado_motivo : c.baja_motivo) && <p className="text-[13.5px]">{c.activa ? c.estado_motivo : c.baja_motivo}</p>}
        {c.activa && c.estado !== 'en_servicio' && <Aviso tono="info">Se avisa en el parte de emergencia al marcar este carro y en el mapa del material menor.</Aviso>}
      </Card>

      <Seccion titulo="Datos del vehículo" accion={puede ? <Button variante="fantasma" tam="sm" icono={<Pencil {...I} />} onClick={onEditar}>Editar</Button> : undefined}>
        <Kv filas={[
          ['Tipo', c.tipo || '—'], ['Especialidad', c.descripcion || '—'], ['Marca y modelo', [c.marca, c.modelo].filter(Boolean).join(' ') || '—'],
          ['Año', c.anio ? String(c.anio) : '—'], ['Patente', c.patente || '—'], ['Kilometraje', <span title="Según el último parte con kilometraje">{fKm(c.km)}</span>],
          ['Salidas', `${fNum(c.salidas?.anio ?? 0)} este año · ${fNum(c.salidas?.mes ?? 0)} este mes`],
          ...(c.observaciones ? [['Observaciones', c.observaciones] as [string, ReactNode]] : []),
        ]} />
      </Seccion>

      <Seccion titulo="Material menor">
        <Kpis>
          <KPI etiqueta="Ítems" valor={m.total} />
          <KPI etiqueta="No operativos" valor={m.no_operativos} />
          <KPI etiqueta="Cargas vencidas" valor={m.cargas_vencidas} detalle={m.cargas_por_vencer ? `${fNum(m.cargas_por_vencer)} por vencer en 15 días` : undefined} />
        </Kpis>
        {c.compartimentos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {c.compartimentos.map((x) => (
              <Chip key={x.cortina} contorno className="h-11 lg:h-9" onClick={() => ir('lista', x.cortina === 'Sin compartimento' ? '' : x.cortina)} aria-label={`Ver ${x.cortina}: ${x.total} ítems`}>
                {x.cortina} · {x.total}{x.no_operativos > 0 && <span className="text-peligro">({x.no_operativos} no op.)</span>}
              </Chip>
            ))}
          </div>
        )}
        {c.activa && (
          <div className="grid grid-cols-3 gap-2">
            <Button variante="secundario" tam="sm" className="h-11" icono={<MapIcon {...I} />} onClick={() => ir('mapa')}>Mapa</Button>
            <Button variante="secundario" tam="sm" className="h-11" icono={<List {...I} />} onClick={() => ir('lista')}>Lista</Button>
            <Button variante="secundario" tam="sm" className="h-11" icono={<ClipboardList {...I} />} onClick={() => ir('bitacora')}>Bitácora</Button>
          </div>
        )}
        {m.cargas_vencidas > 0 && <Aviso tono="peligro" icono="peligro">{plural(m.cargas_vencidas, 'equipo tiene', 'equipos tienen')} la carga o la intervención vencida.</Aviso>}
      </Seccion>

      <Seccion titulo={`Conductores habilitados (${c.habilitados.length})`} accion={puedeConductores ? <Button variante="fantasma" tam="sm" icono={<Users {...I} />} onClick={onConductores}>Gestionar</Button> : undefined}>
        {c.habilitados.length ? (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {c.habilitados.map((h) => (
              <div key={h.usuario} className="flex items-center gap-3 border-b border-linea px-3.5 py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1"><b className="block truncate font-medium">{h.nombre}</b><span className="text-[12.5px] text-tinta2">Clave {h.usuario}{h.desde ? ` · habilitado desde ${fFecha(h.desde)}` : ''}</span></span>
                <span className="text-right text-[12.5px] text-tinta2">{plural(h.conducciones_anio, 'salida', 'salidas')} este año<br />{h.ultima_conduccion ? `Última ${fFecha(h.ultima_conduccion)}` : 'Sin conducciones'}</span>
              </div>
            ))}
          </div>
        ) : <p className="text-[13.5px] text-tinta2">Nadie está habilitado para conducir este carro.</p>}
      </Seccion>

      <Seccion titulo="Últimas salidas">
        {c.ultimas_salidas.length ? (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {c.ultimas_salidas.map((s) => (
              <div key={s.parte_id} className="flex items-center gap-3 border-b border-linea px-3.5 py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1"><b className="font-medium">{s.codigo}</b> · {s.tipo_acto}<span className="block truncate text-[12.5px] text-tinta2">{fFecha(s.fecha)} · {s.direccion}{s.conductor ? ` · Conductor ${nombreCorto(nombreDe(s.conductor))}` : ''}</span></span>
                {(s.km_salida || s.km_regreso) && <span className="flex items-center gap-1 text-[12.5px] whitespace-nowrap text-tinta2 tabular-nums"><Gauge size={14} />{s.km_salida || '—'} → {s.km_regreso || '—'}</span>}
              </div>
            ))}
          </div>
        ) : <p className="text-[13.5px] text-tinta2">Sin salidas registradas en partes de emergencia.</p>}
      </Seccion>

      {c.historial.length > 0 && (
        <Seccion titulo="Historial de estado">
          <ol className="flex flex-col gap-2 border-l-2 border-linea pl-3.5">
            {c.historial.map((h) => (
              <li key={h.id} className="text-[13px]">
                <b>{textoEstadoCarro(h.estado)}</b>{h.motivo ? ` — ${h.motivo}` : ''}
                <span className="block text-[12px] text-tinta2">{fFechaHora(h.fecha)}{h.nombre ? ` · ${h.nombre}` : ''}{h.estado_anterior ? ` · antes: ${textoEstadoCarro(h.estado_anterior)}` : ''}</span>
              </li>
            ))}
          </ol>
        </Seccion>
      )}

      {puede && (
        <Button variante="fantasma" tam="sm" className={cn('h-11 self-center', c.activa && 'text-peligro hover:bg-peligro-soft')} icono={c.activa ? <Archive {...I} /> : <ArchiveRestore {...I} />} onClick={onBaja}>
          {c.activa ? 'Dar de baja este carro' : 'Reactivar este carro'}
        </Button>
      )}
    </div>
  );
}

function HojaEstado({ c, abierto, onCerrar }: { c: CarroDetalle; abierto: boolean; onCerrar: () => void }) {
  const toast = useToast();
  const refrescar = useRefrescarCarros();
  const id = useId();
  const [estado, setEstado] = useState<EstadoCarro>(c.estado);
  const [motivo, setMotivo] = useState('');
  useEffect(() => { if (abierto) { setEstado(c.estado === 'en_servicio' ? 'en_reparacion' : 'en_servicio'); setMotivo(''); } }, [abierto]); // eslint-disable-line
  const guardar = useMutation({
    mutationFn: () => api.pdCarroEstado(c.nombre, estado, motivo.trim()),
    onSuccess: async () => { toast.ok(`${c.nombre} quedó ${textoEstadoCarro(estado).toLowerCase()}.`); await refrescar(); onCerrar(); },
  });
  const falta = estado !== 'en_servicio' && !motivo.trim();
  return (
    <Sheet abierto={abierto} onCerrar={() => { if (!guardar.isPending) onCerrar(); }} titulo={`Estado de ${c.nombre}`} descripcion={`Ahora: ${textoEstadoCarro(c.estado)}`}>
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); if (!falta) guardar.mutate(); }}>
        <Segmented<EstadoCarro> etiqueta="Nuevo estado" valor={estado} onCambio={setEstado}
          opciones={(Object.keys(ESTADOS_CARRO) as EstadoCarro[]).map((k) => ({ valor: k, texto: ESTADOS_CARRO[k].texto }))} />
        <Field etiqueta="Motivo" htmlFor={`${id}-m`} opcional={estado === 'en_servicio'} ayuda={estado === 'en_servicio' ? 'Por ejemplo: «Vuelve del taller, bomba reparada».' : 'Qué le pasa y, si se sabe, cuándo vuelve.'}>
          <Textarea id={`${id}-m`} value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} />
        </Field>
        {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
        <PieHoja>
          <Button variante="secundario" onClick={onCerrar} disabled={guardar.isPending}>Cancelar</Button>
          <Button type="submit" cargando={guardar.isPending} disabled={falta || estado === c.estado}>Guardar</Button>
        </PieHoja>
      </form>
    </Sheet>
  );
}

function HojaBaja({ c, abierto, onCerrar }: { c: CarroDetalle; abierto: boolean; onCerrar: () => void }) {
  const toast = useToast();
  const refrescar = useRefrescarCarros();
  const confirmar = useConfirmar();
  const id = useId();
  const [motivo, setMotivo] = useState('');
  useEffect(() => { if (abierto) setMotivo(''); }, [abierto]);
  const baja = c.activa;
  const guardar = useMutation({
    mutationFn: () => api.pdCarroBaja(c.nombre, baja, motivo.trim()),
    onSuccess: async () => { toast.ok(baja ? `${c.nombre} quedó dado de baja.` : `${c.nombre} se reactivó como fuera de servicio.`); await refrescar(); onCerrar(); },
  });
  const pedir = async () => {
    if (baja && !(await confirmar({ titulo: `¿Dar de baja ${c.nombre}?`, texto: 'Dejará de aparecer en el inventario y se quitarán sus conductores habilitados. Su historial se conserva y se puede reactivar.', accion: 'Dar de baja', destructivo: true }))) return;
    guardar.mutate();
  };
  return (
    <Sheet abierto={abierto} onCerrar={() => { if (!guardar.isPending) onCerrar(); }} titulo={baja ? `Dar de baja ${c.nombre}` : `Reactivar ${c.nombre}`}>
      <div className="flex flex-col gap-3.5">
        {baja && c.material.total > 0 && <Aviso tono="peligro" titulo="Tiene material menor">Este carro lleva {plural(c.material.total, 'ítem', 'ítems')}. Muévelos a otro carro o elimínalos antes de darlo de baja.</Aviso>}
        {!baja && <Aviso tono="info">Vuelve como «Fuera de servicio» para revisarlo antes de ponerlo en servicio.</Aviso>}
        <Field etiqueta="Motivo" htmlFor={`${id}-m`} opcional={!baja}><Textarea id={`${id}-m`} value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} /></Field>
        {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
        <PieHoja>
          <Button variante="secundario" onClick={onCerrar} disabled={guardar.isPending}>Cancelar</Button>
          <Button variante={baja ? 'peligro' : 'primario'} cargando={guardar.isPending} disabled={baja && (!motivo.trim() || c.material.total > 0)} icono={baja ? <Archive {...I} /> : <RefreshCw {...I} />} onClick={() => void pedir()}>
            {baja ? 'Dar de baja' : 'Reactivar'}
          </Button>
        </PieHoja>
      </div>
    </Sheet>
  );
}

const VACIO: Required<DatosCarro> = { nombre: '', tipo: 'Carro bomba', descripcion: '', marca: '', modelo: '', anio: '', patente: '', observaciones: '', orden: '', copiarDe: '' };

function EditorCarro({ objetivo, carros, onCerrar, onCreado }: { objetivo: { nuevo: true } | { nuevo: false; carro: Carro } | null; carros: Carro[]; onCerrar: () => void; onCreado: (nombre: string) => void }) {
  const toast = useToast();
  const refrescar = useRefrescarCarros();
  const id = useId();
  const [f, setF] = useState<Required<DatosCarro>>(VACIO);
  const nuevo = objetivo?.nuevo === true;
  useEffect(() => {
    if (!objetivo) return;
    if (objetivo.nuevo) { setF({ ...VACIO, copiarDe: carros.find((c) => c.activa)?.nombre ?? '' }); return; }
    const c = objetivo.carro;
    setF({ nombre: c.nombre, tipo: c.tipo ?? '', descripcion: c.descripcion ?? '', marca: c.marca ?? '', modelo: c.modelo ?? '', anio: c.anio ? String(c.anio) : '', patente: c.patente ?? '', observaciones: c.observaciones ?? '', orden: String(c.orden ?? ''), copiarDe: '' });
  }, [objetivo]); // eslint-disable-line
  const set = (k: keyof DatosCarro) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const guardar = useMutation({
    mutationFn: () => api.pdGuardarCarro(nuevo, { ...f, nombre: f.nombre.trim().toUpperCase() }),
    onSuccess: async (r) => { toast.ok(nuevo ? `Carro ${r?.nombre ?? f.nombre} creado.` : 'Cambios guardados.'); await refrescar(); onCerrar(); if (nuevo && r?.nombre) onCreado(r.nombre); },
  });
  const campo = (k: keyof DatosCarro, etiqueta: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <Field etiqueta={etiqueta} htmlFor={`${id}-${k}`} opcional><Input id={`${id}-${k}`} value={f[k]} onChange={set(k)} autoComplete="off" {...extra} /></Field>
  );
  return (
    <Sheet abierto={!!objetivo} onCerrar={() => { if (!guardar.isPending) onCerrar(); }} ancho="lg" completa titulo={nuevo ? 'Nuevo carro' : `Editar ${f.nombre}`}
      descripcion={nuevo ? 'El nombre no se puede cambiar después: forma parte del código (UID) de su material menor.' : undefined}>
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        {nuevo && <Field etiqueta="Nombre" htmlFor={`${id}-nombre`} ayuda="Como en la radio: B-2, RX-2…"><Input id={`${id}-nombre`} value={f.nombre} onChange={set('nombre')} autoComplete="off" maxLength={10} className="uppercase" required /></Field>}
        <div className="grid gap-3 sm:grid-cols-2">
          {campo('tipo', 'Tipo')}
          {campo('descripcion', 'Especialidad')}
          {campo('marca', 'Marca')}
          {campo('modelo', 'Modelo')}
          {campo('anio', 'Año', { inputMode: 'numeric', maxLength: 4 })}
          {campo('patente', 'Patente', { className: 'uppercase', maxLength: 10 })}
          {campo('orden', 'Orden en las listas', { inputMode: 'numeric' })}
        </div>
        <Field etiqueta="Observaciones" htmlFor={`${id}-obs`} opcional><Textarea id={`${id}-obs`} value={f.observaciones} onChange={set('observaciones')} rows={3} /></Field>
        {nuevo && (
          <Field etiqueta="Copiar categorías y compartimentos de" htmlFor={`${id}-copiar`} ayuda="Sin categorías no se puede agregar material menor al carro.">
            <Select id={`${id}-copiar`} value={f.copiarDe} onChange={set('copiarDe')}>
              <option value="">No copiar</option>
              {carros.filter((c) => c.activa).map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
            </Select>
          </Field>
        )}
        {nuevo && <Aviso tono="info">El parte de emergencia sigue registrando B-2, HX-2 y H-2 (su formato oficial). Un carro nuevo sirve para el inventario, los conductores y el estado de la flota.</Aviso>}
        {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
        <PieHoja>
          <Button variante="secundario" onClick={onCerrar} disabled={guardar.isPending}>Cancelar</Button>
          <Button type="submit" cargando={guardar.isPending} disabled={nuevo && !f.nombre.trim()}>Guardar</Button>
        </PieHoja>
      </form>
    </Sheet>
  );
}

export { AvisoEstadoCarro } from './AvisoEstadoCarro';
