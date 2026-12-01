import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, TriangleAlert } from 'lucide-react';
import * as api from '@/api';
import type { ItemInventario, RegistroBitacora } from '@/api/types';
import { Aviso, Badge, Button, Consulta, EmptyState, FechaInput, Field, Input, Kv, ListaSkeleton, Textarea, useToast } from '@/components/ui';
import { fFecha, hoyISO } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { Entrada, I, msgError, PieHoja, ubicacionPorDefecto, useCacheInventario } from './comunes';

export const claveHistorial = (uid: string) => ['inv-historial', uid] as const;
export const CLAVE_BITACORAS = 'inv-bitacoras';

/** Un registro de bitácora. Con `conMaterial` muestra además el material y la máquina (historial general). */
export function TarjetaRegistro({ reg, conMaterial, className }: { reg: RegistroBitacora; conMaterial?: boolean; className?: string }) {
  const nivel = reg.nivel_carga == null || reg.nivel_carga === '' ? null : String(reg.nivel_carga);
  return (
    <article className={cn('flex min-w-0 flex-col gap-2 rounded-[14px] border border-linea bg-surf p-3.5', className)}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {conMaterial
            ? <><b className="block [overflow-wrap:anywhere]">{reg.nombre_material || 'Material'}</b><span className="text-[12.5px] text-tinta2">{reg.uid_inventario} · {reg.maquina || 'Sin máquina'}</span></>
            : <b className="block">Registro del {fFecha(reg.fecha_registro)}</b>}
          <span className="block text-[12.5px] text-tinta2">Registró {reg.usuario_registro || 'Sistema'}</span>
        </div>
        {conMaterial && <span className="shrink-0 text-[12.5px] font-semibold text-tinta2 tabular-nums">{fFecha(reg.fecha_registro)}</span>}
      </header>
      {reg.historial_danos && <Badge tono="aviso" className="h-auto min-h-[22px] self-start py-0.5 whitespace-normal"><TriangleAlert size={13} strokeWidth={2} className="shrink-0" />{reg.historial_danos}</Badge>}
      <Kv className="text-[13px]" filas={[
        ['Ubicación', reg.ubicacion_actual || 'No especificada'],
        ['Nivel de carga', nivel == null ? '—' : /^\d+([.,]\d+)?$/.test(nivel) ? `${nivel} %` : nivel],
        ['Calibración', reg.historial_calibracion || '—'],
        ['Última intervención', fFecha(reg.ultima_intervencion)],
        ['Próxima intervención', fFecha(reg.proxima_intervencion)],
        ['Daños', reg.historial_danos || 'Ninguno'],
        ['Último uso', fFecha(reg.ultimo_uso)],
        ['Último lavado', fFecha(reg.ultimo_lavado)],
      ]} />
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

type Errores = Partial<Record<'fecha' | 'nivel', string>>;
/** Registro de bitácora: mismos campos y misma validación del nivel de carga que la app anterior. */
export function FormBitacora({ item, volver, verHistorial }: { item: ItemInventario; volver: () => void; verHistorial: () => void }) {
  const cache = useCacheInventario();
  const qc = useQueryClient();
  const toast = useToast();
  const id = useId();
  const uid = item.uid_inventario;
  const obligatorio = item.requiere_carga === true;
  const [d, setD] = useState({
    fechaRegistro: hoyISO(), ubicacionActual: item.ubicacion_actual || ubicacionPorDefecto(item.maquina, item.cortina), nivelCarga: '',
    historialCalibracion: '', ultimaIntervencion: '', proximaIntervencion: '', historialDanos: '', ultimoUso: '', ultimoLavado: '', observacionesAdicionales: '',
  });
  const [err, setErr] = useState<Errores>({});
  const set = <K extends keyof typeof d>(k: K, v: string) => { setD((x) => ({ ...x, [k]: v })); if (k === 'fechaRegistro') setErr((e) => ({ ...e, fecha: undefined })); if (k === 'nivelCarga') setErr((e) => ({ ...e, nivel: undefined })); };

  const guardar = useMutation({
    mutationFn: (datos: typeof d) => api.registrarBitacora(uid, datos),
    onSuccess: (r) => {
      if (r && r.item) cache.reemplazar(uid, r.item); else void cache.refrescar();
      void qc.invalidateQueries({ queryKey: claveHistorial(uid) });
      void qc.invalidateQueries({ queryKey: [CLAVE_BITACORAS] });
      toast.ok('Registro de bitácora guardado.');
      volver();
    },
  });
  const enviar = () => {
    if (guardar.isPending) return;
    const e: Errores = {};
    const nivel = d.nivelCarga.trim();
    if (!d.fechaRegistro) e.fecha = 'Elige la fecha del registro (dd-mm-aaaa).';
    if (nivel === '' && obligatorio) e.nivel = 'Este material requiere carga: ingresa el nivel (0 a 100).';
    else if (nivel !== '') { const n = Number(nivel); if (!Number.isInteger(n) || n < 0 || n > 100) e.nivel = 'Debe ser un número entero entre 0 y 100.'; }
    setErr(e);
    if (e.fecha || e.nivel) return;
    guardar.mutate({ ...d, nivelCarga: nivel });
  };
  const fecha = (k: 'ultimaIntervencion' | 'proximaIntervencion' | 'ultimoUso' | 'ultimoLavado', etiqueta: string) => (
    <Field etiqueta={etiqueta} htmlFor={`${id}-${k}`} opcional><FechaInput id={`${id}-${k}`} value={d[k]} onChange={(v) => set(k, v)} /></Field>
  );
  // Si se cortó la conexión no se sabe si el registro quedó guardado: se avisa para evitar duplicados.
  const sinConfirmar = guardar.isError && (guardar.error as { code?: string } | null)?.code === 'RED';

  return (
    <form noValidate className="flex min-h-0 flex-1 flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <div className="grid grid-cols-2 gap-3">
        <Field etiqueta="Fecha del registro" htmlFor={`${id}-fecha`} error={err.fecha}><FechaInput id={`${id}-fecha`} value={d.fechaRegistro} onChange={(v) => set('fechaRegistro', v)} invalido={!!err.fecha} /></Field>
        <Field etiqueta="Nivel de carga (%)" htmlFor={`${id}-nivel`} error={err.nivel} opcional={!obligatorio}>
          <Input id={`${id}-nivel`} inputMode="numeric" autoComplete="off" className="tabular-nums" placeholder={obligatorio ? 'Obligatorio (0 a 100)' : '0 a 100'} value={d.nivelCarga} invalido={!!err.nivel} onChange={(e) => set('nivelCarga', e.target.value)} />
        </Field>
      </div>
      <Field etiqueta="Ubicación actual" htmlFor={`${id}-ubi`}><Input id={`${id}-ubi`} value={d.ubicacionActual} onChange={(e) => set('ubicacionActual', e.target.value)} /></Field>
      <Field etiqueta="Historial de calibración" htmlFor={`${id}-cal`} opcional><Input id={`${id}-cal`} value={d.historialCalibracion} onChange={(e) => set('historialCalibracion', e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        {fecha('ultimaIntervencion', 'Última intervención')}
        {fecha('proximaIntervencion', 'Próxima intervención')}
      </div>
      <Field etiqueta="Historial de daños" htmlFor={`${id}-dan`} opcional><Input id={`${id}-dan`} value={d.historialDanos} onChange={(e) => set('historialDanos', e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        {fecha('ultimoUso', 'Último uso')}
        {fecha('ultimoLavado', 'Último lavado')}
      </div>
      <Field etiqueta="Observaciones adicionales" htmlFor={`${id}-obs`} opcional><Textarea id={`${id}-obs`} value={d.observacionesAdicionales} onChange={(e) => set('observacionesAdicionales', e.target.value)} /></Field>
      <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<History {...I} />} onClick={verHistorial}>Ver historial completo</Button>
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
