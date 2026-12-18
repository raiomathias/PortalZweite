/** Turnos por día de la Orden del Día (diurnos de fin de semana, turnos especiales): recuadro en el día, ficha y editor. */
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Moon, Pencil, Plus, Sun, Trash2, X } from 'lucide-react';
import * as api from '@/api';
import type { TurnoDia, TurnoDiaPayload } from '@/api/types';
import { Aviso, Button, EmptyState, FechaInput, Field, IconButton, Input, Segmented, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { destacadoTurnoDia, type TipoGuardia } from '@/lib/calendarioGuardias';
import { fFecha, fFechaLarga } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';

export type HojaTurnosDia = null | { vista: 'ver'; id: number } | { vista: 'lista' } | { vista: 'editar'; id: number | null; volver: 'ver' | 'lista' };

const fechaDe = (t: Pick<TurnoDia, 'fecha'>) => String(t.fecha).slice(0, 10);
const etiqueta = (t: TurnoDia) => {
  const d = destacadoTurnoDia(t);
  return `${t.titulo}, ${t.tipo.toLowerCase()} del ${fFecha(fechaDe(t))}${d ? `, ${d.rol.toLowerCase()} ${d.nombre}` : ''}. Ver integrantes`;
};
const IconoTipo = ({ tipo, size = 13 }: { tipo: TipoGuardia; size?: number }) =>
  tipo === 'Nocturna' ? <Moon size={size} strokeWidth={TRAZO} aria-hidden className="shrink-0" /> : <Sun size={size} strokeWidth={TRAZO} aria-hidden className="shrink-0" />;

/** Recuadro del turno en el día: título y, sin hacer clic, el oficial a cargo o el conductor (o cuántos voluntarios). */
export function ChipTurnoDia({ t, onAbrir, grande }: { t: TurnoDia; onAbrir: (t: TurnoDia) => void; grande?: boolean }) {
  const d = destacadoTurnoDia(t);
  return (
    <button type="button" onClick={() => onAbrir(t)} aria-label={etiqueta(t)}
      className={cn('block w-full min-w-0 cursor-pointer rounded-lg border border-dashed border-resp/60 bg-surf text-left leading-[1.3] text-tinta transition-colors hover:bg-surf2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pri',
        grande ? 'px-3 py-2 text-[12.5px]' : 'px-[7px] py-[4px] text-[11.5px]')}>
      <span className="flex min-w-0 items-center gap-1 font-semibold text-tinta2"><CalendarClock size={grande ? 14 : 12} strokeWidth={TRAZO} aria-hidden className="shrink-0" /><span className={cn(!grande && 'truncate')}>{t.titulo}</span></span>
      <span className={cn('block', !grande && 'truncate')}>{d ? <><span className="text-tinta2">{d.rol} </span><b className="text-resp">{d.nombre}</b></> : <span className="text-tinta2">{plural(t.integrantes.length, 'voluntario', 'voluntarios')}</span>}</span>
    </button>
  );
}

interface Form { fecha: string; tipo: TipoGuardia; titulo: string; nota: string; conductor: string; a_cargo: string; integrantes: string[]; orden: string }
const desdeTurno = (t: TurnoDia): Form => ({
  fecha: fechaDe(t), tipo: t.tipo, titulo: t.titulo, nota: t.nota ?? '', conductor: t.conductor ?? '', a_cargo: t.a_cargo ?? '',
  integrantes: t.integrantes.length ? [...t.integrantes] : [''], orden: t.orden ?? '',
});
function turnoNuevo(turnos: TurnoDia[], hoy: string): Form {
  const ult = turnos.reduce<TurnoDia | null>((m, t) => (!m || t.id > m.id ? t : m), null);
  return { fecha: hoy, tipo: ult?.tipo ?? 'Diurna', titulo: ult?.titulo ?? '', nota: ult?.nota ?? '', conductor: '', a_cargo: '', integrantes: ['', '', ''], orden: ult?.orden ?? '' };
}

/** Hoja lateral de turnos por día: ficha, lista para administrar y formulario. */
export function PanelTurnosDia({ hoja, setHoja, turnos, hoy }: { hoja: HojaTurnosDia; setHoja: (h: HojaTurnosDia) => void; turnos: TurnoDia[]; hoy: string }) {
  const confirmar = useConfirmar();
  const toast = useToast();
  const qc = useQueryClient();
  const esc = useEsEscritorio();
  const [form, setForm0] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sucio = useRef(false);
  const setForm = (f: Form) => { sucio.current = true; setForm0(f); };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => form && setForm({ ...form, [k]: v });

  const [ultima, setUltima] = useState<HojaTurnosDia>(hoja);
  if (hoja && hoja !== ultima) setUltima(hoja);
  const h = hoja ?? ultima;
  const turno = h && h.vista !== 'lista' && h.id != null ? turnos.find((t) => t.id === h.id) ?? null : null;

  const editar = (t: TurnoDia | null, volver: 'ver' | 'lista') => {
    sucio.current = false; setError(null); setForm0(t ? desdeTurno(t) : turnoNuevo(turnos, hoy));
    setHoja({ vista: 'editar', id: t?.id ?? null, volver });
  };
  const salirEdicion = async (destino: HojaTurnosDia) => {
    if (sucio.current && !(await confirmar({ titulo: '¿Descartar los cambios?', texto: 'Hay cambios sin guardar en este turno.', accion: 'Descartar', cancelar: 'Seguir editando', destructivo: true }))) return;
    sucio.current = false; setHoja(destino);
  };
  const cerrar = () => (h?.vista === 'editar' ? void salirEdicion(null) : setHoja(null));

  const guardar = useMutation({
    mutationFn: (p: TurnoDiaPayload) => api.pdAdminGuardarTurnoDia(p),
    onSuccess: (t) => { sucio.current = false; void qc.invalidateQueries({ queryKey: ['admin', 'turnos-dia'] }); toast.ok('Turno guardado.'); setHoja({ vista: 'ver', id: t.id }); },
    onError: (e: Error) => setError(e.message),
  });
  const eliminar = useMutation({
    mutationFn: (id: number) => api.pdAdminEliminarTurnoDia(id),
    onSuccess: () => { sucio.current = false; void qc.invalidateQueries({ queryKey: ['admin', 'turnos-dia'] }); toast.ok('Turno eliminado.'); setHoja({ vista: 'lista' }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const borrar = async (t: TurnoDia) => {
    if (await confirmar({ titulo: '¿Eliminar este turno?', texto: `${t.titulo} · ${t.tipo.toLowerCase()} del ${fFecha(fechaDe(t))}. Dejará de verse en el calendario.`, accion: 'Eliminar', destructivo: true })) eliminar.mutate(t.id);
  };
  const enviar = () => {
    if (!form || !h || h.vista !== 'editar') return;
    if (!form.fecha) return setError('Falta la fecha del turno.');
    if (!form.titulo.trim()) return setError('Falta el nombre del turno.');
    setError(null);
    guardar.mutate({ ...(h.id != null ? { id: h.id } : {}), fecha: form.fecha, tipo: form.tipo, titulo: form.titulo.trim(), nota: form.nota.trim() || null,
      conductor: form.conductor.trim() || null, a_cargo: form.a_cargo.trim() || null, integrantes: form.integrantes.map((x) => x.trim()).filter(Boolean), orden: form.orden.trim() || null });
  };

  const titulo = !h || h.vista === 'lista' ? 'Turnos por día' : h.vista === 'editar' ? (h.id == null ? 'Nuevo turno por día' : 'Editar turno por día') : turno ? turno.titulo : 'Turno por día';
  const descripcion = h?.vista === 'lista' ? 'Diurnos de fin de semana y turnos especiales según la Orden del Día.'
    : h?.vista === 'ver' && turno ? `${turno.tipo} · ${fFechaLarga(fechaDe(turno))}${turno.orden ? ' · ' + turno.orden : ''}` : undefined;
  const pie = h?.vista === 'ver' && turno ? (
    <div className="flex flex-wrap gap-2">
      <Button icono={<Pencil size={17} strokeWidth={TRAZO} />} onClick={() => editar(turno, 'ver')}>Editar turno</Button>
      <Button variante="secundario" onClick={() => setHoja({ vista: 'lista' })}>Todos los turnos por día</Button>
    </div>
  ) : h?.vista === 'lista' ? <Button icono={<Plus size={17} strokeWidth={TRAZO} />} onClick={() => editar(null, 'lista')}>Nuevo turno por día</Button>
    : h?.vista === 'editar' ? <Button cargando={guardar.isPending} onClick={enviar}>Guardar turno</Button> : undefined;

  const ordenados = [...turnos].sort((a, b) => (fechaDe(b) + b.tipo).localeCompare(fechaDe(a) + a.tipo));
  return (
    <Sheet abierto={!!hoja} onCerrar={cerrar} lateral ancho="md" titulo={titulo} descripcion={descripcion} pie={pie}>
      {h?.vista === 'ver' && (turno ? (
        <div className="flex flex-col gap-3">
          {turno.nota && <p className="rounded-xl bg-surf2 px-3 py-2.5 text-[13px] text-tinta2">{turno.nota}</p>}
          {(turno.conductor || turno.a_cargo) && (
            <div className="grid grid-cols-2 gap-2.5">
              {turno.a_cargo && <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-surf2 px-3 py-2.5"><span className="text-[12px] font-semibold text-tinta2">Oficial a cargo</span><b className="text-[15px] leading-tight text-resp">{turno.a_cargo}</b></div>}
              {turno.conductor && <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-surf2 px-3 py-2.5"><span className="text-[12px] font-semibold text-tinta2">Conductor</span><b className={cn('text-[15px] leading-tight', !turno.a_cargo && 'text-resp')}>{turno.conductor}</b></div>}
            </div>
          )}
          <section aria-label="Voluntarios" className="flex flex-col gap-1.5">
            <h4 className="text-[12.5px] font-bold tracking-wide text-tinta2 uppercase">Voluntarios</h4>
            {turno.integrantes.length ? (
              <ul className="flex flex-col divide-y divide-linea rounded-xl border border-linea">{turno.integrantes.map((n, k) => <li key={k} className="px-3 py-2.5">{n}</li>)}</ul>
            ) : <p className="text-tinta2">Sin voluntarios cargados.</p>}
          </section>
        </div>
      ) : <EmptyState tipo="guardias" titulo="Este turno ya no existe" texto="Puede que alguien lo haya eliminado." accion={<Button variante="secundario" onClick={() => setHoja({ vista: 'lista' })}>Ver todos los turnos</Button>} />)}

      {h?.vista === 'lista' && (ordenados.length ? (
        <ul className="flex flex-col gap-2">
          {ordenados.map((t) => {
            const d = destacadoTurnoDia(t);
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-xl border border-linea px-3 py-2">
                <button type="button" onClick={() => setHoja({ vista: 'ver', id: t.id })} aria-label={etiqueta(t)} className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 text-left">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-tinta2"><IconoTipo tipo={t.tipo} />{fFecha(fechaDe(t))} · {t.tipo}</span>
                  <span className="max-w-full truncate font-semibold">{t.titulo}</span>
                  <span className="max-w-full truncate text-[12.5px]">{d ? <><span className="text-tinta2">{d.rol} </span><b className="text-resp">{d.nombre}</b></> : <span className="text-tinta2">{t.integrantes.join(', ')}</span>}</span>
                </button>
                <IconButton etiqueta={`Editar turno del ${fFecha(fechaDe(t))} (${t.tipo.toLowerCase()})`} onClick={() => editar(t, 'lista')}><Pencil size={17} strokeWidth={TRAZO} /></IconButton>
                <IconButton etiqueta={`Eliminar turno del ${fFecha(fechaDe(t))} (${t.tipo.toLowerCase()})`} onClick={() => void borrar(t)}><Trash2 size={17} strokeWidth={TRAZO} /></IconButton>
              </li>
            );
          })}
        </ul>
      ) : <EmptyState tipo="guardias" titulo="Aún no hay turnos por día" texto="Carga los turnos de fin de semana o especiales de la Orden del Día." />)}

      {h?.vista === 'editar' && form && (
        <div className="flex flex-col gap-3">
          <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<ArrowLeft size={16} strokeWidth={TRAZO} />}
            onClick={() => void salirEdicion(h.volver === 'ver' && h.id != null ? { vista: 'ver', id: h.id } : { vista: 'lista' })}>Volver</Button>
          <div className={cn('grid gap-3', esc ? 'grid-cols-2' : 'grid-cols-1')}>
            <Field etiqueta="Fecha" htmlFor="tdia-fecha"><FechaInput id="tdia-fecha" value={form.fecha} onChange={(v) => { if (v && v !== form.fecha) set('fecha', v); }} /></Field>
            <div className="flex flex-col gap-[5px]">
              <span className="text-[13px] font-semibold text-tinta2">Tipo</span>
              <Segmented etiqueta="Tipo de turno" valor={form.tipo} onCambio={(t) => set('tipo', t)} className="h-[46px]"
                opciones={[{ valor: 'Diurna', texto: 'Diurno', icono: <Sun size={16} strokeWidth={TRAZO} /> }, { valor: 'Nocturna', texto: 'Nocturno', icono: <Moon size={16} strokeWidth={TRAZO} /> }]} />
            </div>
          </div>
          <Field etiqueta="Nombre del turno" htmlFor="tdia-titulo"><Input id="tdia-titulo" value={form.titulo} onChange={(e) => set('titulo', e.target.value)} placeholder="Turno fin de semana" autoComplete="off" /></Field>
          <Field etiqueta="Horario o nota" htmlFor="tdia-nota" opcional><Input id="tdia-nota" value={form.nota} onChange={(e) => set('nota', e.target.value)} placeholder="Ingreso 12:00 hasta 20:00 hrs" autoComplete="off" /></Field>
          <div className={cn('grid gap-3', esc ? 'grid-cols-2' : 'grid-cols-1')}>
            <Field etiqueta="Conductor" htmlFor="tdia-cond" opcional><Input id="tdia-cond" value={form.conductor} onChange={(e) => set('conductor', e.target.value)} autoComplete="off" /></Field>
            <Field etiqueta="Oficial a cargo" htmlFor="tdia-cargo" opcional><Input id="tdia-cargo" value={form.a_cargo} onChange={(e) => set('a_cargo', e.target.value)} autoComplete="off" /></Field>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[13px] font-semibold text-tinta2">Voluntarios</legend>
            {form.integrantes.map((n, k) => (
              <div key={k} className="flex items-center gap-1.5">
                <Input aria-label={`Voluntario ${k + 1}`} value={n} autoComplete="off" onChange={(e) => set('integrantes', form.integrantes.map((x, j) => (j === k ? e.target.value : x)))} />
                <IconButton etiqueta={`Quitar voluntario ${k + 1}`} onClick={() => set('integrantes', form.integrantes.length > 1 ? form.integrantes.filter((_, j) => j !== k) : [''])}><X size={17} strokeWidth={TRAZO} /></IconButton>
              </div>
            ))}
            <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => set('integrantes', [...form.integrantes, ''])}>Agregar voluntario</Button>
          </fieldset>
          <Field etiqueta="Orden del Día" htmlFor="tdia-orden" opcional><Input id="tdia-orden" value={form.orden} onChange={(e) => set('orden', e.target.value)} placeholder="OD N°16 – 2026" autoComplete="off" /></Field>
          {error && <Aviso tono="peligro">{error}</Aviso>}
          {h.id != null && turno && <Button variante="fantasma" tam="sm" className="h-11 self-start !text-peligro" icono={<Trash2 size={16} strokeWidth={TRAZO} />} onClick={() => void borrar(turno)}>Eliminar turno</Button>}
        </div>
      )}
    </Sheet>
  );
}
