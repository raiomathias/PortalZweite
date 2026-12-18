/** Turnos semanales de la Orden del Día en el calendario: franja siempre visible (oficial + responsable), ficha del grupo y editor. */
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import * as api from '@/api';
import type { TurnoPayload, TurnoSemanal } from '@/api/types';
import { Aviso, Button, EmptyState, FechaInput, Field, IconButton, Input, Select, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { diaSemana, OFICIALES, rangoTurno } from '@/lib/calendarioGuardias';
import { fFechaLarga, sumarDias } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';

/** Qué muestra la hoja de turnos: la ficha de uno, la lista para administrarlos o el formulario. */
export type HojaTurnos = null | { vista: 'ver'; id: number } | { vista: 'lista' } | { vista: 'editar'; id: number | null; volver: 'ver' | 'lista' };

export const Oficial = ({ oficial, className }: { oficial: string | null; className?: string }) =>
  oficial ? <span className={cn('inline-grid h-[22px] min-w-[38px] place-items-center rounded-md bg-azul-900 px-1.5 text-[12px] font-bold text-white tabular-nums dark:bg-pri dark:text-fondo', className)}>{oficial}</span>
    : <span className={cn('inline-grid h-[22px] place-items-center rounded-md border border-dashed border-tinta3/70 px-1.5 text-[11.5px] font-semibold whitespace-nowrap text-tinta2', className)}>Sin oficial</span>;

const etiquetaTurno = (t: TurnoSemanal) => `Turno del ${rangoTurno(t)}: ${t.oficial ? `oficial ${t.oficial}` : 'sin oficial'}, responsable ${t.responsable}. Ver grupo completo`;

/** Franja del turno: siempre visible sobre la semana. */
export function BandaTurno({ t, onAbrir, className }: { t: TurnoSemanal; onAbrir: (t: TurnoSemanal) => void; className?: string }) {
  return (
    <button type="button" onClick={() => onAbrir(t)} aria-label={etiquetaTurno(t)}
      className={cn('flex w-full min-w-0 cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[10px] bg-pri-soft px-2.5 py-1.5 text-left text-[12.5px] text-pri-ink transition-colors hover:bg-pri-soft/70 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pri', className)}>
      <Users size={15} strokeWidth={TRAZO} aria-hidden className="shrink-0" />
      <span className="inline-flex items-center gap-1.5"><span className="font-semibold">Oficial</span><Oficial oficial={t.oficial} /></span>
      <span className="inline-flex min-w-0 items-center gap-1.5"><span className="font-semibold">Responsable</span><b className="truncate text-[13.5px] text-resp">{t.responsable}</b></span>
      <span className="ml-auto inline-flex items-center gap-0.5 text-[11.5px] whitespace-nowrap text-tinta2">{rangoTurno(t)}<ChevronRight size={14} strokeWidth={TRAZO} aria-hidden /></span>
    </button>
  );
}

interface Form { desde: string; hasta: string; oficial: string; responsable: string; integrantes: string[]; refuerzo_viernes: string; refuerzo_sabado: string; orden: string }
const desdeTurno = (t: TurnoSemanal): Form => ({
  desde: t.desde, hasta: t.hasta, oficial: t.oficial ?? '', responsable: t.responsable, integrantes: t.integrantes.length ? [...t.integrantes] : [''],
  refuerzo_viernes: t.refuerzo_viernes ?? '', refuerzo_sabado: t.refuerzo_sabado ?? '', orden: t.orden ?? '',
});
/** Turno nuevo: la semana siguiente al último cargado (o la semana actual), con la misma orden. */
function turnoNuevo(turnos: TurnoSemanal[], hoy: string): Form {
  const ult = turnos.reduce<TurnoSemanal | null>((m, t) => (!m || t.hasta > m.hasta ? t : m), null);
  const desde = ult ? sumarDias(ult.hasta, 1) : sumarDias(hoy, -diaSemana(hoy));
  return { desde, hasta: sumarDias(desde, 6), oficial: '', responsable: '', integrantes: ['', '', '', ''], refuerzo_viernes: '', refuerzo_sabado: '', orden: ult?.orden ?? '' };
}

/** Hoja lateral de turnos: ficha del grupo completo, lista para administrar y formulario. */
export function PanelTurnos({ hoja, setHoja, turnos, hoy }: { hoja: HojaTurnos; setHoja: (h: HojaTurnos) => void; turnos: TurnoSemanal[]; hoy: string }) {
  const confirmar = useConfirmar();
  const toast = useToast();
  const qc = useQueryClient();
  const esc = useEsEscritorio();
  const [form, setForm0] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sucio = useRef(false);
  const setForm = (f: Form) => { sucio.current = true; setForm0(f); };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => form && setForm({ ...form, [k]: v });

  // La última hoja abierta se conserva para que la animación de cierre no quede en blanco.
  const [ultima, setUltima] = useState<HojaTurnos>(hoja);
  if (hoja && hoja !== ultima) setUltima(hoja);
  const h = hoja ?? ultima;
  const turno = h && h.vista !== 'lista' && h.id != null ? turnos.find((t) => t.id === h.id) ?? null : null;

  const editar = (t: TurnoSemanal | null, volver: 'ver' | 'lista') => {
    sucio.current = false; setError(null); setForm0(t ? desdeTurno(t) : turnoNuevo(turnos, hoy));
    setHoja({ vista: 'editar', id: t?.id ?? null, volver });
  };
  const salirEdicion = async (destino: HojaTurnos) => {
    if (sucio.current && !(await confirmar({ titulo: '¿Descartar los cambios?', texto: 'Hay cambios sin guardar en este turno.', accion: 'Descartar', cancelar: 'Seguir editando', destructivo: true }))) return;
    sucio.current = false; setHoja(destino);
  };
  const cerrar = () => (h?.vista === 'editar' ? void salirEdicion(null) : setHoja(null));

  const guardar = useMutation({
    mutationFn: (p: TurnoPayload) => api.pdAdminGuardarTurno(p),
    onSuccess: (t) => { sucio.current = false; void qc.invalidateQueries({ queryKey: ['admin', 'turnos'] }); toast.ok('Turno guardado.'); setHoja({ vista: 'ver', id: t.id }); },
    onError: (e: Error) => setError(e.message),
  });
  const eliminar = useMutation({
    mutationFn: (id: number) => api.pdAdminEliminarTurno(id),
    onSuccess: () => { sucio.current = false; void qc.invalidateQueries({ queryKey: ['admin', 'turnos'] }); toast.ok('Turno eliminado.'); setHoja({ vista: 'lista' }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const borrar = async (t: TurnoSemanal) => {
    if (await confirmar({ titulo: '¿Eliminar este turno?', texto: `Turno del ${rangoTurno(t)} (responsable ${t.responsable}). Dejará de verse en el calendario.`, accion: 'Eliminar', destructivo: true })) eliminar.mutate(t.id);
  };
  const enviar = () => {
    if (!form || !h || h.vista !== 'editar') return;
    if (!form.desde || !form.hasta || form.hasta < form.desde) return setError('Revisa las fechas del turno.');
    if (!form.responsable.trim()) return setError('Falta el responsable del turno.');
    setError(null);
    guardar.mutate({ ...(h.id != null ? { id: h.id } : {}), desde: form.desde, hasta: form.hasta, oficial: form.oficial || null, responsable: form.responsable.trim(),
      integrantes: form.integrantes.map((x) => x.trim()).filter(Boolean), refuerzo_viernes: form.refuerzo_viernes.trim() || null, refuerzo_sabado: form.refuerzo_sabado.trim() || null, orden: form.orden.trim() || null });
  };

  const titulo = !h ? 'Turnos semanales' : h.vista === 'lista' ? 'Turnos semanales' : h.vista === 'editar' ? (h.id == null ? 'Nuevo turno semanal' : 'Editar turno semanal') : turno ? `Turno del ${rangoTurno(turno)}` : 'Turno semanal';
  const descripcion = h?.vista === 'lista' ? 'Oficial y grupo de cada semana según la Orden del Día.' : h?.vista === 'ver' && turno ? `${fFechaLarga(turno.desde)} al ${fFechaLarga(turno.hasta).toLowerCase()}${turno.orden ? ' · ' + turno.orden : ''}` : undefined;
  const pie = h?.vista === 'ver' && turno ? (
    <div className="flex flex-wrap gap-2">
      <Button icono={<Pencil size={17} strokeWidth={TRAZO} />} onClick={() => editar(turno, 'ver')}>Editar turno</Button>
      <Button variante="secundario" onClick={() => setHoja({ vista: 'lista' })}>Todos los turnos</Button>
    </div>
  ) : h?.vista === 'lista' ? <Button icono={<Plus size={17} strokeWidth={TRAZO} />} onClick={() => editar(null, 'lista')}>Nuevo turno</Button>
    : h?.vista === 'editar' ? <Button cargando={guardar.isPending} onClick={enviar}>Guardar turno</Button> : undefined;

  const ordenados = [...turnos].sort((a, b) => b.desde.localeCompare(a.desde));
  return (
    <Sheet abierto={!!hoja} onCerrar={cerrar} lateral ancho="md" titulo={titulo} descripcion={descripcion} pie={pie}>
      {h?.vista === 'ver' && (turno ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1 rounded-xl bg-surf2 px-3 py-2.5"><span className="text-[12px] font-semibold text-tinta2">Oficial de turno</span><Oficial oficial={turno.oficial} className="self-start" /></div>
            <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-surf2 px-3 py-2.5"><span className="text-[12px] font-semibold text-tinta2">Responsable</span><b className="text-[15px] leading-tight text-resp">{turno.responsable}</b></div>
          </div>
          <section aria-label="Integrantes" className="flex flex-col gap-1.5">
            <h4 className="text-[12.5px] font-bold tracking-wide text-tinta2 uppercase">Integrantes</h4>
            <ul className="flex flex-col divide-y divide-linea rounded-xl border border-linea">
              <li className="flex items-center gap-2 px-3 py-2.5"><b className="flex-1 text-resp">{turno.responsable}</b><span className="text-[12px] text-tinta3">Responsable</span></li>
              {turno.integrantes.map((n, k) => <li key={k} className="px-3 py-2.5">{n}</li>)}
            </ul>
          </section>
          <section aria-label="Refuerzos" className="flex flex-col gap-1.5">
            <h4 className="text-[12.5px] font-bold tracking-wide text-tinta2 uppercase">Refuerzos</h4>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-linea px-3 py-2.5">
              <dt className="text-tinta2">Viernes</dt><dd className="font-semibold">{turno.refuerzo_viernes || '—'}</dd>
              <dt className="text-tinta2">Sábado</dt><dd className="font-semibold">{turno.refuerzo_sabado || '—'}</dd>
            </dl>
          </section>
        </div>
      ) : <EmptyState tipo="guardias" titulo="Este turno ya no existe" texto="Puede que alguien lo haya eliminado." accion={<Button variante="secundario" onClick={() => setHoja({ vista: 'lista' })}>Ver todos los turnos</Button>} />)}

      {h?.vista === 'lista' && (ordenados.length ? (
        <ul className="flex flex-col gap-2">
          {ordenados.map((t) => (
            <li key={t.id} className="flex items-center gap-2 rounded-xl border border-linea px-3 py-2">
              <button type="button" onClick={() => setHoja({ vista: 'ver', id: t.id })} aria-label={etiquetaTurno(t)} className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 text-left">
                <span className="text-[12.5px] font-semibold text-tinta2">{rangoTurno(t)} {t.desde.slice(0, 4)}</span>
                <span className="flex min-w-0 items-center gap-2"><Oficial oficial={t.oficial} /><b className="truncate text-resp">{t.responsable}</b></span>
              </button>
              <IconButton etiqueta={`Editar turno del ${rangoTurno(t)}`} onClick={() => editar(t, 'lista')}><Pencil size={17} strokeWidth={TRAZO} /></IconButton>
              <IconButton etiqueta={`Eliminar turno del ${rangoTurno(t)}`} onClick={() => void borrar(t)}><Trash2 size={17} strokeWidth={TRAZO} /></IconButton>
            </li>
          ))}
        </ul>
      ) : <EmptyState tipo="guardias" titulo="Aún no hay turnos cargados" texto="Carga los turnos de la Orden del Día para verlos en el calendario." />)}

      {h?.vista === 'editar' && form && (
        <div className="flex flex-col gap-3">
          <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<ArrowLeft size={16} strokeWidth={TRAZO} />}
            onClick={() => void salirEdicion(h.volver === 'ver' && h.id != null ? { vista: 'ver', id: h.id } : { vista: 'lista' })}>Volver</Button>
          <div className={cn('grid gap-3', esc ? 'grid-cols-2' : 'grid-cols-1')}>
            <Field etiqueta="Desde (domingo)" htmlFor="turno-desde"><FechaInput id="turno-desde" value={form.desde} onChange={(v) => { if (v && v !== form.desde) setForm({ ...form, desde: v, hasta: sumarDias(v, 6) }); }} /></Field>
            <Field etiqueta="Hasta (sábado)" htmlFor="turno-hasta"><FechaInput id="turno-hasta" value={form.hasta} min={form.desde || undefined} onChange={(v) => { if (v && v !== form.hasta) set('hasta', v); }} /></Field>
            <Field etiqueta="Oficial de turno" htmlFor="turno-oficial">
              <Select id="turno-oficial" value={form.oficial} onChange={(e) => set('oficial', e.target.value)}>
                <option value="">Sin oficial</option>{OFICIALES.map((o) => <option key={o} value={o}>{o}</option>)}
              </Select>
            </Field>
            <Field etiqueta="Responsable" htmlFor="turno-resp"><Input id="turno-resp" value={form.responsable} onChange={(e) => set('responsable', e.target.value)} autoComplete="off" /></Field>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold text-tinta2">Integrantes</legend>
            {form.integrantes.map((n, k) => (
              <div key={k} className="flex items-center gap-1.5">
                <Input aria-label={`Integrante ${k + 1}`} value={n} autoComplete="off" onChange={(e) => set('integrantes', form.integrantes.map((x, j) => (j === k ? e.target.value : x)))} />
                <IconButton etiqueta={`Quitar integrante ${k + 1}`} onClick={() => set('integrantes', form.integrantes.length > 1 ? form.integrantes.filter((_, j) => j !== k) : [''])}><X size={17} strokeWidth={TRAZO} /></IconButton>
              </div>
            ))}
            <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => set('integrantes', [...form.integrantes, ''])}>Agregar integrante</Button>
          </fieldset>
          <div className={cn('grid gap-3', esc ? 'grid-cols-2' : 'grid-cols-1')}>
            <Field etiqueta="Refuerzo viernes" htmlFor="turno-vie" opcional ayuda="Tal cual la Orden del Día (ej.: GUARDIA NAVIDAD)."><Input id="turno-vie" value={form.refuerzo_viernes} onChange={(e) => set('refuerzo_viernes', e.target.value)} autoComplete="off" /></Field>
            <Field etiqueta="Refuerzo sábado" htmlFor="turno-sab" opcional><Input id="turno-sab" value={form.refuerzo_sabado} onChange={(e) => set('refuerzo_sabado', e.target.value)} autoComplete="off" /></Field>
          </div>
          <Field etiqueta="Orden del Día" htmlFor="turno-orden" opcional><Input id="turno-orden" value={form.orden} onChange={(e) => set('orden', e.target.value)} placeholder="OD N°20 – 2026" autoComplete="off" /></Field>
          {error && <Aviso tono="peligro">{error}</Aviso>}
          {h.id != null && turno && <Button variante="fantasma" tam="sm" className="h-11 self-start !text-peligro" icono={<Trash2 size={16} strokeWidth={TRAZO} />} onClick={() => void borrar(turno)}>Eliminar turno</Button>}
        </div>
      )}
    </Sheet>
  );
}
