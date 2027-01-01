import { useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, TriangleAlert } from 'lucide-react';
import * as api from '@/api';
import type { ItemInventario, RegistroBitacora } from '@/api/types';
import { Aviso, Badge, Button, Chip, Consulta, EmptyState, FechaInput, Field, Input, Kv, ListaSkeleton, Textarea, useToast } from '@/components/ui';
import { fFecha, hoyISO } from '@/lib/fechas';
import { datosBitacora, estadoNoOperativo, revisarBitacora, SUCESOS, type CamposBitacora, type ErroresBitacora, type Suceso } from '@/lib/bitacora';
import { cn } from '@/lib/formato';
import { tonoOperativo } from '@/lib/inventario';
import { Entrada, I, msgError, PieHoja, ubicacionPorDefecto, useCacheInventario, useInv } from './comunes';

export const claveHistorial = (uid: string) => ['inv-historial', uid] as const;
export const CLAVE_BITACORAS = 'inv-bitacoras';

/** Un registro de bitácora: solo lo que se anotó. Con `conMaterial` muestra además el material y la máquina (historial general); `onMaterial` abre su ficha. */
export function TarjetaRegistro({ reg, conMaterial, onMaterial, className }: { reg: RegistroBitacora; conMaterial?: boolean; onMaterial?: () => void; className?: string }) {
  const nivel = reg.nivel_carga == null || reg.nivel_carga === '' ? null : String(reg.nivel_carga);
  const filas = ([
    ['Uso', reg.ultimo_uso && fFecha(reg.ultimo_uso)],
    ['Lavado', reg.ultimo_lavado && fFecha(reg.ultimo_lavado)],
    ['Nivel de carga', nivel && (/^\d+([.,]\d+)?$/.test(nivel) ? `${nivel} %` : nivel)],
    ['Mantención', reg.historial_calibracion || (reg.ultima_intervencion && fFecha(reg.ultima_intervencion))],
    ['Próxima mantención', reg.proxima_intervencion && fFecha(reg.proxima_intervencion)],
    ['Ubicación', reg.ubicacion_actual],
  ] as Array<[string, string | null]>).filter((x): x is [string, string] => !!x[1]);
  return (
    <article className={cn('flex min-w-0 flex-col gap-2 rounded-[14px] border border-linea bg-surf p-3.5', className)}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {conMaterial
            ? <>{onMaterial ? <button type="button" onClick={onMaterial} className="block text-left font-bold text-pri [overflow-wrap:anywhere] hover:underline">{reg.nombre_material || 'Material'}</button> : <b className="block [overflow-wrap:anywhere]">{reg.nombre_material || 'Material'}</b>}<span className="text-[12.5px] text-tinta2">{reg.uid_inventario} · {reg.maquina || 'Sin máquina'}</span></>
            : <b className="block">Registro del {fFecha(reg.fecha_registro)}</b>}
          <span className="block text-[12.5px] text-tinta2">Registró {reg.usuario_registro || 'Sistema'}</span>
        </div>
        {conMaterial && <span className="shrink-0 text-[12.5px] font-semibold text-tinta2 tabular-nums">{fFecha(reg.fecha_registro)}</span>}
      </header>
      {reg.historial_danos && <Badge tono="aviso" className="h-auto min-h-[22px] self-start py-0.5 whitespace-normal"><TriangleAlert size={13} strokeWidth={2} className="shrink-0" />{reg.historial_danos}</Badge>}
      {filas.length > 0 && <Kv className="text-[13px]" filas={filas} />}
      {reg.observaciones_adicionales && <p className="rounded-[10px] bg-surf2 px-3 py-2 text-[13px]"><b>Observaciones: </b>{reg.observaciones_adicionales}</p>}
    </article>
  );
}

/** Historial de bitácora de un material. */
export function HistorialItem({ item }: { item: ItemInventario }) {
  const q = useQuery({ queryKey: claveHistorial(item.uid_inventario), queryFn: () => api.obtenerHistorialBitacora(item.uid_inventario) });
  return (
    <Consulta q={q} cargando={<ListaSkeleton filas={3} />} esVacio={(d) => !d || !d.length}
      vacio={<EmptyState tipo="partes" titulo="Sin registros todavía" texto="Este material aún no tiene registros de bitácora." />}>
      {(lista) => <div className="flex flex-col gap-2.5">{lista.map((r, i) => <Entrada key={i} i={i}><TarjetaRegistro reg={r} /></Entrada>)}</div>}
    </Consulta>
  );
}

/** Registro de bitácora: se elige qué pasó y solo aparecen esos campos. Un daño puede dejar el material no operativo en el mismo paso. */
export function FormBitacora({ item, volver, verHistorial }: { item: ItemInventario; volver: () => void; verHistorial: () => void }) {
  const { datos: { estados }, permisos } = useInv();
  const cache = useCacheInventario();
  const qc = useQueryClient();
  const toast = useToast();
  const id = useId();
  const uid = item.uid_inventario;
  const pideNivel = item.requiere_carga === true;
  const preguntaOperativo = permisos.puede_editar_basico === true && tonoOperativo(item.estado_operativo) === 'exito';
  const noOperativo = estadoNoOperativo(estados.filter((e) => e.tipo === 'Estado Operativo').map((e) => e.opcion));
  const [c, setC] = useState<CamposBitacora>({
    sucesos: [], fecha: hoyISO(), nivel: '', dano: '', sigueOperativo: null, mantencion: '', proxima: '',
    ubicacion: item.ubicacion_actual || ubicacionPorDefecto(item.maquina, item.cortina), observaciones: '',
  });
  const [mas, setMas] = useState(false);
  const [intento, setIntento] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const set = (x: Partial<CamposBitacora>) => setC((v) => ({ ...v, ...x }));
  const hay = (s: Suceso) => c.sucesos.includes(s);
  const alternar = (s: Suceso) => set({ sucesos: hay(s) ? c.sucesos.filter((x) => x !== s) : [...c.sucesos, s] });
  const reglas = { pideNivel, preguntaOperativo, hoy: hoyISO() };
  const err: ErroresBitacora = intento ? revisarBitacora(c, reglas) : {};

  const guardar = useMutation({
    mutationFn: async () => {
      const r = await api.registrarBitacora(uid, datosBitacora(c, pideNivel));
      if (!(hay('dano') && preguntaOperativo && c.sigueOperativo === false)) return { item: r?.item, cambio: null };
      // El registro ya quedó guardado: si falla el cambio de estado se avisa, sin volver a registrar.
      try { return { item: await api.editarMaterialBasico(uid, { estadoOperativo: noOperativo }), cambio: 'ok' as const }; }
      catch (e) { return { item: r?.item, cambio: msgError(e) }; }
    },
    onSuccess: ({ item: nuevo, cambio }) => {
      if (nuevo) cache.reemplazar(uid, nuevo); else void cache.refrescar();
      void qc.invalidateQueries({ queryKey: claveHistorial(uid) });
      void qc.invalidateQueries({ queryKey: [CLAVE_BITACORAS] });
      if (cambio && cambio !== 'ok') toast.error(`El registro quedó guardado, pero no se pudo marcar como «${noOperativo}»: ${cambio} Cámbialo en «Editar».`);
      else toast.ok(cambio ? `Registro guardado. El material quedó «${noOperativo}».` : 'Registro de bitácora guardado.');
      volver();
    },
  });
  const enviar = () => {
    if (guardar.isPending) return;
    setIntento(true);
    if (Object.keys(revisarBitacora(c, reglas)).length) { requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return; }
    guardar.mutate();
  };
  // Si se cortó la conexión no se sabe si el registro quedó guardado: se avisa para evitar duplicados.
  const sinConfirmar = guardar.isError && (guardar.error as { code?: string } | null)?.code === 'RED';

  return (
    <form ref={form} noValidate className="flex min-h-0 flex-1 flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <div role="group" aria-labelledby={`${id}-que`} className="flex flex-col gap-1.5">
        <span id={`${id}-que`} className="text-[13px] font-semibold text-tinta2">¿Qué pasó? <span className="font-normal">Puedes elegir varias.</span></span>
        <div className="flex flex-wrap gap-2">
          {SUCESOS.filter(([s]) => !(pideNivel && s === 'carga')).map(([s, t]) => <Chip key={s} activo={hay(s)} contorno className="h-11 px-4 text-[14px]" onClick={() => alternar(s)}>{t}</Chip>)}
        </div>
        {err.sucesos && <p role="alert" className="text-[12.5px] font-medium text-peligro">{err.sucesos}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field etiqueta="Fecha" htmlFor={`${id}-fecha`} error={err.fecha}><FechaInput id={`${id}-fecha`} value={c.fecha} onChange={(fecha) => set({ fecha })} invalido={!!err.fecha} /></Field>
        {(pideNivel || hay('carga')) && (
          <Field etiqueta="Nivel de carga (%)" htmlFor={`${id}-nivel`} error={err.nivel}>
            <Input id={`${id}-nivel`} inputMode="numeric" autoComplete="off" className="tabular-nums" placeholder="0 a 100" value={c.nivel} invalido={!!err.nivel} onChange={(e) => set({ nivel: e.target.value })} />
          </Field>
        )}
      </div>
      {hay('dano') && (
        <div className="flex flex-col gap-3 rounded-[14px] border border-linea p-3.5">
          <Field etiqueta="¿Qué daño tiene?" htmlFor={`${id}-dan`} error={err.dano}><Input id={`${id}-dan`} value={c.dano} invalido={!!err.dano} placeholder="Ej.: mango trizado" onChange={(e) => set({ dano: e.target.value })} /></Field>
          {preguntaOperativo && (
            <div role="group" aria-labelledby={`${id}-op`} className="flex flex-col gap-1.5">
              <span id={`${id}-op`} className="text-[13px] font-semibold text-tinta2">¿Sigue operativo?</span>
              <div className="grid grid-cols-2 gap-2">
                {([[true, 'Sí'], [false, 'No']] as const).map(([v, t]) => (
                  <button key={t} type="button" aria-pressed={c.sigueOperativo === v} onClick={() => set({ sigueOperativo: v })}
                    className={cn('h-11 rounded-[11px] border font-semibold', c.sigueOperativo === v ? 'border-boton bg-boton text-white' : 'border-linea bg-surf text-tinta2')}>{t}</button>
                ))}
              </div>
              {err.operativo && <p role="alert" className="text-[12.5px] font-medium text-peligro">{err.operativo}</p>}
              {c.sigueOperativo === false && <p className="text-[12.5px] text-tinta2">Al guardar quedará «{noOperativo}» en el inventario.</p>}
            </div>
          )}
        </div>
      )}
      {hay('mantencion') && (
        <div className="flex flex-col gap-3 rounded-[14px] border border-linea p-3.5">
          <Field etiqueta="¿Qué se le hizo?" htmlFor={`${id}-man`} error={err.mantencion}><Input id={`${id}-man`} value={c.mantencion} invalido={!!err.mantencion} placeholder="Ej.: calibración, cambio de filtro" onChange={(e) => set({ mantencion: e.target.value })} /></Field>
          <Field etiqueta="Próxima mantención" htmlFor={`${id}-prox`} opcional error={err.proxima}><FechaInput id={`${id}-prox`} value={c.proxima} onChange={(proxima) => set({ proxima })} invalido={!!err.proxima} /></Field>
        </div>
      )}
      <Field etiqueta="Observaciones" htmlFor={`${id}-obs`} opcional><Textarea id={`${id}-obs`} rows={2} value={c.observaciones} onChange={(e) => set({ observaciones: e.target.value })} /></Field>
      {mas
        ? <Field etiqueta="Ubicación actual" htmlFor={`${id}-ubi`}><Input id={`${id}-ubi`} autoFocus value={c.ubicacion} onChange={(e) => set({ ubicacion: e.target.value })} /></Field>
        : <p className="text-[13px] text-tinta2">Ubicación: <b className="font-semibold text-tinta">{c.ubicacion || 'sin indicar'}</b> <button type="button" className="min-h-11 px-1.5 font-semibold text-pri" onClick={() => setMas(true)}>Cambiar</button></p>}
      <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<History {...I} />} onClick={verHistorial}>Ver historial</Button>
      {guardar.isError && (
        <Aviso tono="peligro" titulo={sinConfirmar ? 'No se pudo confirmar el resultado' : 'No se pudo guardar'}>
          {sinConfirmar ? 'Revisa el historial antes de volver a registrar, para evitar duplicados. ' : ''}{msgError(guardar.error)}
        </Aviso>
      )}
      <PieHoja>
        <Button variante="secundario" onClick={volver} disabled={guardar.isPending}>Cancelar</Button>
        <Button type="submit" cargando={guardar.isPending}>Guardar registro</Button>
      </PieHoja>
    </form>
  );
}
