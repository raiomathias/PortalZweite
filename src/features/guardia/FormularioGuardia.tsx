import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Eraser, ListChecks, RefreshCw, Save, Shield, Truck, UserPlus, X } from 'lucide-react';
import * as api from '@/api';
import { ErrorApi } from '@/api';
import type { Guardia, GuardiaPayload, Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { BarraAcciones } from '@/components/layout/Pagina';
import {
  Aviso, Avatar, Badge, Button, Card, ErrorState, Field, HoraInput, IconButton, Input, ListaSkeleton, Marca, PersonaPicker, PersonasMulti, SelectorNumero,
  Sheet, Skeleton, Switch, TRAZO, Textarea, useToast, type GrupoPersonas,
} from '@/components/ui';
import { esHora, fFecha, fHora } from '@/lib/fechas';
import { diasDeGuardia, seleccionarEmergenciasGuardia, type EmergenciaGuardia } from '@/lib/guardiaEmergencias';
import { horarioHabitual, intervaloGuardia } from '@/lib/guardiaHorario';
import { CATEGORIAS, cn, plural, type Categoria } from '@/lib/formato';
import { escribirIntegrante, leerIntegrante } from '@/lib/guardiaEstado';

export type Tipo = 'Diurna' | 'Nocturna';
/** Integrante en el formulario. Inasistencia, motivo, atraso y comentario se guardan en «de turno» + «observación» (ver `guardiaEstado`). */
interface Integrante {
  clave: string; nombre: string; foto_url?: string | null; pieza: string; cama: string; deTurno: boolean;
  inasistencia: boolean; justificada: boolean; motivo: string; atraso: boolean; minutos: string; nota: string;
}
export interface FormGuardia { jefe: Integrante | null; conductor: Integrante | null; integrantes: Integrante[]; observaciones: string; partes: number[]; /** Horas propias; null = la habitual. */ ingreso: string | null; egreso: string | null }
export interface Base { version: number | null; uid: string | null; creadoPor: string | null; vinculadas: Guardia['emergencias'] }

const PIEZAS = ['1', '2', '3'], CAMAS = ['1', '2', '3', '4'];
const CATS: Categoria[] = ['activos', 'honorarios', 'confederados', 'aspirantes'];
const SIN_ESTADO = { inasistencia: false, justificada: false, motivo: '', atraso: false, minutos: '', nota: '' };
const nuevo = (p: Persona): Integrante => ({ clave: p.clave, nombre: p.nombre, foto_url: p.foto_url ?? null, pieza: '', cama: '', deTurno: true, ...SIN_ESTADO });
function desdeServidor(deTurno: boolean, observacion: string | null): Pick<Integrante, 'deTurno' | keyof typeof SIN_ESTADO> {
  const d = leerIntegrante(deTurno, observacion);
  const inas = d.estado === 'justificada' || d.estado === 'injustificada';
  return { deTurno, inasistencia: inas, justificada: d.estado === 'justificada', motivo: d.motivo, atraso: d.atraso != null, minutos: d.atraso != null ? String(d.atraso) : '', nota: d.nota };
}
const hacia = (i: Integrante) => escribirIntegrante({ deTurno: i.deTurno, inasistencia: i.inasistencia, justificada: i.justificada, motivo: i.motivo, atraso: i.atraso && i.minutos ? Number(i.minutos) : null, nota: i.nota });

/** Guardia del servidor → formulario (como `cargarGuardiaExistente`). Si el jefe también es conductor, queda en ambos roles. */
export function desdeGuardia(g: Guardia | null): { form: FormGuardia; base: Base } {
  const form: FormGuardia = { jefe: null, conductor: null, integrantes: [], observaciones: g?.observaciones || '', partes: (g?.emergencias ?? []).map((e) => e.parte_id), ingreso: g?.hora_ingreso?.slice(0, 5) || null, egreso: g?.hora_egreso?.slice(0, 5) || null };
  for (const i of g?.integrantes ?? []) {
    const d: Integrante = { clave: i.clave, nombre: i.nombre, foto_url: i.foto_url ?? null, pieza: i.pieza || '', cama: i.cama || '', ...desdeServidor(i.de_turno, i.observacion) };
    if (i.es_jefe) form.jefe = d;
    if (i.es_conductor) form.conductor = i.es_jefe ? { ...d } : d;
    if (!i.es_jefe && !i.es_conductor) form.integrantes.push(d);
  }
  return { form, base: { version: g ? g.version : null, uid: g?.uid ?? null, creadoPor: g?.creado_por ?? null, vinculadas: g?.emergencias ?? [] } };
}
/** Payload de `pd_guardar_guardia`, idéntico al de la app anterior (incluye `versionBase` y el caso jefe = conductor). */
function construirPayload(fecha: string, tipo: Tipo, f: FormGuardia, base: Base): GuardiaPayload {
  const jefe = f.jefe!, conductor = f.conductor!;
  const mismaClave = jefe.clave === conductor.clave;
  const final = [{ ...jefe, esJefe: true, esConductor: mismaClave }];
  if (!mismaClave) final.push({ ...conductor, esJefe: false, esConductor: true });
  f.integrantes.forEach((i) => final.push({ ...i, esJefe: false, esConductor: false }));
  return {
    fecha, tipo, observaciones: f.observaciones,
    versionBase: base.version === null ? null : String(base.version),
    integrantes: final.map((i) => { const g = hacia(i); return { clave: i.clave, esJefe: i.esJefe, esConductor: i.esConductor, pieza: i.pieza, cama: i.cama, observacion: g.observacion, deTurno: g.deTurno }; }),
    horaIngreso: f.ingreso, horaEgreso: f.egreso,
    parteIds: f.partes.map(String),
  };
}

/** Pieza, Cama, De turno, Inasistencia (justificada o no, con motivo), Atraso (minutos) y comentario de una persona. */
function CamposIntegrante({ i, onCambio }: { i: Integrante; onCambio: (p: Partial<Integrante>) => void }) {
  const con = (base: string[], v: string) => (v && !base.includes(v) ? [...base, v] : base);
  const id = `gi-${i.clave.replace(/[^\w-]/g, '_')}`;
  const apoyo = !i.deTurno && !i.inasistencia;
  const minErr = i.atraso && !(Number(i.minutos) > 0) ? 'Indica los minutos de atraso.' : null;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <SelectorNumero etiqueta="Pieza" valor={i.pieza || null} opciones={con(PIEZAS, i.pieza)} onCambio={(v) => onCambio({ pieza: v === i.pieza ? '' : v })} />
        <SelectorNumero etiqueta="Cama" valor={i.cama || null} opciones={con(CAMAS, i.cama)} onCambio={(v) => onCambio({ cama: v === i.cama ? '' : v })} />
        <div className="flex items-center gap-2.5"><span className="text-[13px] font-semibold text-tinta2">De turno</span>
          <Switch etiqueta={`${i.nombre}: de turno`} activo={i.deTurno} disabled={i.inasistencia} onCambio={(deTurno) => onCambio({ deTurno, ...(deTurno ? {} : { atraso: false, minutos: '' }) })} /></div>
        {apoyo && <Badge tono="pri" title="Está en la guardia sin estar de turno">Apoyo</Badge>}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <fieldset className={cn('flex min-w-0 flex-col gap-2 rounded-xl border p-2.5', i.inasistencia ? (i.justificada ? 'border-aviso/40 bg-aviso-soft' : 'border-rojo-600/40 bg-peligro-soft') : 'border-linea')}>
          <legend className="px-1 text-[12px] font-semibold tracking-wide text-tinta3 uppercase">Inasistencia</legend>
          <Casilla id={`${id}-inas`} marcada={i.inasistencia} onCambio={(v) => onCambio(v ? { inasistencia: true, deTurno: false, atraso: false, minutos: '' } : { inasistencia: false, justificada: false, motivo: '', deTurno: true })}>No asistió</Casilla>
          {i.inasistencia && (
            <>
              <Casilla id={`${id}-just`} marcada={i.justificada} onCambio={(v) => onCambio({ justificada: v })}>Justificado</Casilla>
              <p className={cn('text-[12.5px] font-semibold', i.justificada ? 'text-aviso' : 'text-peligro')} aria-live="polite">{i.justificada ? 'Inasistencia justificada' : 'Inasistencia injustificada'}</p>
              <Input value={i.motivo} aria-label={`Motivo de la inasistencia de ${i.nombre}`} placeholder="Motivo (opcional)" autoComplete="off" onChange={(e) => onCambio({ motivo: e.target.value })} />
            </>
          )}
        </fieldset>
        <fieldset disabled={!i.deTurno} className={cn('flex min-w-0 flex-col gap-2 rounded-xl border p-2.5 disabled:opacity-50', i.atraso ? 'border-aviso/40 bg-aviso-soft' : 'border-linea')}>
          <legend className="px-1 text-[12px] font-semibold tracking-wide text-tinta3 uppercase">Atraso</legend>
          <Casilla id={`${id}-atr`} marcada={i.atraso} onCambio={(v) => onCambio({ atraso: v, minutos: v ? i.minutos : '' })}>Llegó atrasado</Casilla>
          {i.atraso && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input type="number" inputMode="numeric" min={1} max={999} value={i.minutos} invalido={!!minErr} aria-label={`Minutos de atraso de ${i.nombre}`} placeholder="Minutos" className="w-28 tabular-nums" onChange={(e) => onCambio({ minutos: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                <span className="text-[13px] text-tinta2">minutos</span>
              </div>
              {minErr && <p role="alert" className="text-[12.5px] font-medium text-peligro">{minErr}</p>}
            </div>
          )}
          {!i.deTurno && <p className="text-[12px] text-tinta3">Solo para quien está de turno.</p>}
        </fieldset>
      </div>
      {!i.inasistencia && <Input value={i.nota} aria-label={`Observación de ${i.nombre}`} placeholder="Observación (opcional)" autoComplete="off" onChange={(e) => onCambio({ nota: e.target.value })} />}
    </>
  );
}

function Casilla({ id, marcada, onCambio, children }: { id: string; marcada: boolean; onCambio: (v: boolean) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] font-medium">
      <input id={id} type="checkbox" checked={marcada} onChange={(e) => onCambio(e.target.checked)} className="peer sr-only" />
      <Marca activa={marcada} className="peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pri" />{children}
    </label>
  );
}

function TarjetaRol({ id, titulo, icono, valor, personas, error, onElegir, onCambio, nota }: {
  id: string; titulo: string; icono: ReactNode; valor: Integrante | null; personas: Persona[]; error?: string | null;
  onElegir: (p: Persona | null) => void; onCambio: (p: Partial<Integrante>) => void; nota?: string | null;
}) {
  return (
    <Card id={id} className={cn('flex flex-col gap-3', error && 'border-rojo-600')}>
      <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink">{icono}</span><h3 className="titulo flex-1 text-[18px]">{titulo}</h3><Badge>Obligatorio</Badge></div>
      <PersonaPicker etiqueta={valor ? 'Persona asignada' : `Buscar al ${titulo.toLowerCase()}`} personas={personas} valor={valor} error={error} max={3} onCambio={onElegir} />
      {valor && (nota ? <p className="text-[13px] text-tinta2">{nota}</p> : <CamposIntegrante i={valor} onCambio={onCambio} />)}
    </Card>
  );
}

export type ResultadoGuardar = { id: number; uid: string; version: number };
/**
 * Formulario completo de una guardia (emergencias, jefe, conductor, integrantes y observaciones).
 * Por defecto guarda con `pd_guardar_guardia` (por fecha + tipo). `guardar` permite otra función (p. ej. la edición
 * por id del panel admin, que puede mover la guardia) y `enPanel` lo adapta a un panel angosto.
 */
export function FormularioGuardia({ fecha, tipo, inicial, base: baseInicial, alEnsuciar, onRecargar, guardar: guardarFn, onGuardado, enPanel }: {
  fecha: string; tipo: Tipo; inicial: FormGuardia; base: Base; alEnsuciar: () => void; onRecargar: () => void;
  guardar?: (p: GuardiaPayload) => Promise<ResultadoGuardar>; onGuardado?: (r: ResultadoGuardar) => void; enPanel?: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const { dir, nombreDe, ...directorio } = useDirectorio();
  const [f, setF0] = useState(inicial);
  const [base, setBase] = useState(baseInicial);
  const setF = (fn: (x: FormGuardia) => FormGuardia) => { setF0(fn); alEnsuciar(); };
  const [intentado, setIntentado] = useState(false);
  const [problema, setProblema] = useState<{ texto: string; recargar: boolean } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const ocupado = useRef(false);
  const [agregando, setAgregando] = useState(false);

  // Horario: se guarda solo si es distinto del habitual, así cambia solo al mover la guardia de día o de tipo.
  const habitual = horarioHabitual(tipo, fecha);
  const ingreso = f.ingreso ?? habitual.ingreso, egreso = f.egreso ?? habitual.egreso;
  const horasOk = esHora(ingreso) && esHora(egreso) && ingreso !== egreso;
  const especial = horasOk && (f.ingreso !== null || f.egreso !== null) ? { ingreso, egreso } : undefined;
  const cambiarHora = (k: 'ingreso' | 'egreso', v: string) => setF((x) => ({ ...x, [k]: v === habitual[k] ? null : v }));
  const intervalo = horasOk ? intervaloGuardia(tipo, fecha, { ingreso, egreso }) : null;
  const errHora = (h: string) => (intentado && !esHora(h) ? 'Escribe la hora como HH:MM.' : null);

  const emergencias = useQuery({
    queryKey: ['emergencias-guardia', fecha, tipo, especial ? `${ingreso}-${egreso}` : ''],
    queryFn: async () => {
      const lotes = await Promise.all(diasDeGuardia(tipo, fecha, especial).map(async (dia) =>
        (await api.pdEmergenciasDelDia(dia)).map((e) => ({ ...e, fecha: dia })),
      ));
      return seleccionarEmergenciasGuardia(tipo, fecha, lotes.flat(), especial);
    },
  });
  // Las que ya estaban en la guardia (o se marcaron) y no caen en el horario se siguen mostrando: nunca se quitan solas.
  const conocidas = useRef(new Map<number, { codigo: string; e?: EmergenciaGuardia }>());
  base.vinculadas.forEach((v) => { if (!conocidas.current.has(v.parte_id)) conocidas.current.set(v.parte_id, { codigo: v.codigo }); });
  emergencias.data?.forEach((e) => conocidas.current.set(e.parte_id, { codigo: e.codigo, e }));
  const enHorario = new Set((emergencias.data ?? []).map((e) => e.parte_id));
  const fuera = Array.from(new Set([...base.vinculadas.map((v) => v.parte_id), ...f.partes])).filter((id) => !enHorario.has(id));

  // Todo el personal se puede elegir en ambos roles (como antes); primero se sugieren oficiales o conductores.
  const primero = (lista: Persona[]) => { const s = new Set(lista.map((p) => p.clave)); return [...lista, ...dir.todos.filter((p) => !s.has(p.clave))]; };
  const paraJefe = useMemo(() => primero(dir.jefes), [dir]); // eslint-disable-line
  const paraConductor = useMemo(() => primero(dir.conductores), [dir]); // eslint-disable-line
  const disponibles = useMemo(() => { const ex = new Set([f.jefe?.clave, f.conductor?.clave]); return dir.todos.filter((p) => !ex.has(p.clave)); }, [dir, f.jefe?.clave, f.conductor?.clave]);
  const grupos = useMemo<GrupoPersonas[]>(() => {
    const ok = new Set(disponibles.map((p) => p.clave)), vistos = new Set<string>();
    const gs = CATS.map((c) => ({ titulo: CATEGORIAS[c], personas: dir[c].filter((p) => ok.has(p.clave) && !vistos.has(p.clave) && !!vistos.add(p.clave)) }));
    const otros = disponibles.filter((p) => !vistos.has(p.clave));
    return otros.length ? [...gs, { titulo: 'Otros', personas: otros }] : gs;
  }, [dir, disponibles]);

  const elegirRol = (rol: 'jefe' | 'conductor', p: Persona | null) => setF((x) => ({ ...x, [rol]: p ? nuevo(p) : null, integrantes: p ? x.integrantes.filter((i) => i.clave !== p.clave) : x.integrantes }));
  const cambiarRol = (rol: 'jefe' | 'conductor', p: Partial<Integrante>) => setF((x) => (x[rol] ? { ...x, [rol]: { ...x[rol]!, ...p } } : x));
  const cambiarIntegrante = (clave: string, p: Partial<Integrante>) => setF((x) => ({ ...x, integrantes: x.integrantes.map((i) => (i.clave === clave ? { ...i, ...p } : i)) }));
  const alternarIntegrante = (p: Persona) => setF((x) => ({ ...x, integrantes: x.integrantes.some((i) => i.clave === p.clave) ? x.integrantes.filter((i) => i.clave !== p.clave) : [...x.integrantes, nuevo(p)] }));
  const seleccionarTodos = () => { const n = disponibles.filter((p) => !f.integrantes.some((i) => i.clave === p.clave)); setF((x) => ({ ...x, integrantes: [...x.integrantes, ...n.map(nuevo)] })); if (n.length) toast.info(`${plural(n.length, 'persona agregada', 'personas agregadas')} a la guardia.`); };
  const alternarParte = (id: number) => setF((x) => ({ ...x, partes: x.partes.includes(id) ? x.partes.filter((y) => y !== id) : [...x.partes, id] }));

  const errJefe = intentado && !f.jefe ? 'Falta el jefe de guardia.' : null;
  const errConductor = intentado && !f.conductor ? 'Falta el conductor.' : null;
  const mismaPersona = !!f.jefe && f.jefe.clave === f.conductor?.clave;

  async function guardar() {
    if (ocupado.current) return;
    setIntentado(true); setProblema(null);
    if (!f.jefe || !f.conductor) {
      toast.error(!f.jefe ? 'Falta el jefe de guardia.' : 'Falta el conductor.');
      document.getElementById(!f.jefe ? 'gu-jefe' : 'gu-conductor')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (!horasOk) {
      toast.error(ingreso === egreso ? 'La hora de egreso debe ser distinta de la de ingreso.' : 'Revisa las horas de ingreso y egreso (HH:MM).');
      document.getElementById('gu-ingreso')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const sinMinutos = [f.jefe, f.conductor, ...f.integrantes].find((i) => i && i.atraso && !(Number(i.minutos) > 0));
    if (sinMinutos) { toast.error(`Indica los minutos de atraso de ${sinMinutos.nombre}.`); return; }
    ocupado.current = true; setGuardando(true);
    try {
      const r = await (guardarFn ?? api.pdGuardarGuardia)(construirPayload(fecha, tipo, f, base));
      setBase((b) => ({ ...b, version: r.version, uid: r.uid }));
      toast.ok(`Guardia ${r.uid} guardada (versión ${r.version}).`);
      void qc.invalidateQueries({ queryKey: ['guardia', fecha, tipo] });
      void qc.invalidateQueries({ queryKey: ['admin', 'guardias'] });
      onGuardado?.(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('CONFLICTO')) setProblema({ texto: 'Alguien más modificó esta guardia mientras la editabas. Vuelve a cargarla para ver los cambios antes de guardar.', recargar: true });
      else if (e instanceof ErrorApi && e.code !== 'RED') setProblema({ texto: msg, recargar: false });
      else setProblema({ texto: `No se pudo confirmar si la guardia quedó guardada. Vuelve a cargarla antes de enviarla otra vez. ${msg}`, recargar: true });
      toast.error('La guardia no se guardó.');
    } finally { ocupado.current = false; setGuardando(false); }
  }

  if (directorio.isPending) return <ListaSkeleton filas={4} />;
  if (directorio.isError) return <ErrorState titulo="No pudimos cargar la lista de personas" error={directorio.error} onReintentar={() => void directorio.refetch()} />;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="flex flex-col gap-4">
      {base.version !== null
        ? <Aviso tono="info" titulo={`Estás editando una guardia existente (versión ${base.version})`}>{base.creadoPor ? `La creó ${base.creadoPor}. ` : ''}Al guardar se registra una nueva versión.</Aviso>
        : <Aviso tono="info" titulo="Guardia nueva">No hay una guardia registrada para esta fecha y tipo. Se creará al guardar.</Aviso>}

      <section aria-labelledby="gu-t-ho" className="flex flex-col gap-2">
        <h3 id="gu-t-ho" className="eyebrow">Horario de la guardia</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Hora de ingreso" htmlFor="gu-ingreso" error={errHora(ingreso)}><HoraInput id="gu-ingreso" value={ingreso} invalido={!!errHora(ingreso)} onChange={(v) => cambiarHora('ingreso', v)} /></Field>
          <Field etiqueta="Hora de egreso" htmlFor="gu-egreso" error={errHora(egreso)}><HoraInput id="gu-egreso" value={egreso} invalido={!!errHora(egreso)} onChange={(v) => cambiarHora('egreso', v)} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-tinta2">
          <p className="min-w-0 flex-1 basis-[200px]">{f.ingreso === null && f.egreso === null ? 'Horario habitual. Cámbialo solo si esta guardia fue especial.' : 'Horario especial.'}{intervalo && intervalo.fin.slice(0, 10) !== fecha && ` Termina el ${fFecha(intervalo.fin)}.`}</p>
          {(f.ingreso !== null || f.egreso !== null) && <Button variante="fantasma" tam="sm" className="h-11" onClick={() => setF((x) => ({ ...x, ingreso: null, egreso: null }))}>Volver al habitual ({habitual.ingreso}–{habitual.egreso})</Button>}
        </div>
      </section>

      <section aria-labelledby="gu-t-em" className="flex flex-col gap-2">
        <h3 id="gu-t-em" className="eyebrow">Emergencias de la guardia</h3>
        {emergencias.isPending ? <Skeleton className="h-[62px] rounded-[14px]" />
          : emergencias.isError ? (
            <Card role="alert" className="flex items-center gap-3"><span className="min-w-0 flex-1 text-[13.5px] text-tinta2">No se pudieron cargar las emergencias de esta guardia.</span><Button variante="secundario" tam="sm" className="h-11" icono={<RefreshCw size={16} strokeWidth={TRAZO} />} onClick={() => void emergencias.refetch()}>Reintentar</Button></Card>
          ) : emergencias.data.length ? (
            <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
              {emergencias.data.map((e) => {
                const on = f.partes.includes(e.parte_id);
                return (
                  <button key={e.parte_id} type="button" role="checkbox" aria-checked={on} onClick={() => alternarParte(e.parte_id)} className="flex min-h-[56px] w-full items-center gap-3 border-b border-linea px-3 py-2.5 text-left last:border-b-0 hover:bg-surf2">
                    <Marca activa={on} />
                    <span className="min-w-0 flex-1"><b>{e.codigo}</b> · {e.tipo_acto}<span className="block truncate text-[12.5px] text-tinta2"><span className="tabular-nums">{e.fecha !== fecha ? `${fFecha(e.fecha)} · ` : ''}{fHora(e.hora_inicio)}</span> · Mando: {nombreDe(e.mando, e.fecha, e.hora_inicio)}{nombreDe(e.mando, e.fecha, e.hora_inicio) !== e.mando && ` (${e.mando})`}</span></span>
                  </button>
                );
              })}
            </div>
          ) : <Card className="text-[13.5px] text-tinta2">No hay emergencias registradas en el horario de esta guardia.</Card>}
        {!emergencias.isPending && fuera.length > 0 && (
          <div role="group" aria-label="Otras emergencias de esta guardia" className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {fuera.map((id) => {
              const on = f.partes.includes(id), c = conocidas.current.get(id);
              return (
                <button key={id} type="button" role="checkbox" aria-checked={on} onClick={() => alternarParte(id)} className="flex min-h-[56px] w-full items-center gap-3 border-b border-linea px-3 py-2.5 text-left last:border-b-0 hover:bg-surf2">
                  <Marca activa={on} />
                  <span className="min-w-0 flex-1"><b>{c?.codigo ?? `Parte ${id}`}</b>{c?.e && ` · ${c.e.tipo_acto}`}<span className="block text-[12.5px] text-tinta2">{emergencias.isSuccess ? 'Fuera del horario de esta guardia; se mantiene si no la desmarcas.' : 'Ya estaba en esta guardia.'}</span></span>
                </button>
              );
            })}
          </div>
        )}
        {emergencias.isSuccess && emergencias.data.length > 0 && <p className="text-xs text-tinta3">Marca las emergencias que ocurrieron durante esta guardia.</p>}
      </section>

      <div className={cn('grid items-start gap-3 [&>*]:min-w-0', !enPanel && 'lg:grid-cols-2')}>
        <TarjetaRol id="gu-jefe" titulo="Jefe de guardia" icono={<Shield size={19} strokeWidth={TRAZO} />} valor={f.jefe} personas={paraJefe} error={errJefe}
          onElegir={(p) => elegirRol('jefe', p)} onCambio={(p) => cambiarRol('jefe', p)} />
        <TarjetaRol id="gu-conductor" titulo="Conductor" icono={<Truck size={19} strokeWidth={TRAZO} />} valor={f.conductor} personas={paraConductor} error={errConductor}
          onElegir={(p) => elegirRol('conductor', p)} onCambio={(p) => cambiarRol('conductor', p)}
          nota={mismaPersona ? 'Es la misma persona que el jefe de guardia: se usan la pieza, cama y turno indicados en su tarjeta.' : null} />
      </div>
      <p className="-mt-2 text-xs text-tinta3">El jefe de guardia puede ser también el conductor.</p>

      <section aria-labelledby="gu-t-int" className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2"><h3 id="gu-t-int" className="eyebrow flex-1">Resto de integrantes</h3><Badge tono="pri" className="tabular-nums" aria-live="polite">{f.integrantes.length}</Badge></div>
        <div className="flex flex-wrap gap-2">
          <Button tam="sm" className="h-11" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setAgregando(true)}>Agregar</Button>
          <Button variante="secundario" tam="sm" className="h-11" icono={<ListChecks size={16} strokeWidth={TRAZO} />} onClick={seleccionarTodos} disabled={disponibles.every((p) => f.integrantes.some((i) => i.clave === p.clave))}>Seleccionar todos</Button>
          <Button variante="fantasma" tam="sm" className="h-11" icono={<Eraser size={16} strokeWidth={TRAZO} />} onClick={() => setF((x) => ({ ...x, integrantes: [] }))} disabled={!f.integrantes.length}>Limpiar</Button>
        </div>
        {f.integrantes.length ? f.integrantes.map((i) => (
          <Card key={i.clave} className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              <Avatar nombre={i.nombre} clave={i.clave} foto={i.foto_url} />
              <div className="min-w-0 flex-1"><b className="block truncate">{i.nombre}</b><span className="text-[12.5px] text-tinta2">Clave {i.clave}</span></div>
              <IconButton etiqueta={`Quitar a ${i.nombre}`} className="-mr-1.5" onClick={() => setF((x) => ({ ...x, integrantes: x.integrantes.filter((y) => y.clave !== i.clave) }))}><X size={19} strokeWidth={TRAZO} /></IconButton>
            </div>
            <CamposIntegrante i={i} onCambio={(p) => cambiarIntegrante(i.clave, p)} />
          </Card>
        )) : <Card className="text-[13.5px] text-tinta2">Aún no agregas integrantes. Usa «Agregar» o «Seleccionar todos».</Card>}
      </section>

      <Field etiqueta="Observaciones generales de la guardia" htmlFor="gu-obs" opcional>
        <Textarea id="gu-obs" value={f.observaciones} onChange={(e) => setF((x) => ({ ...x, observaciones: e.target.value }))} />
      </Field>

      {problema && (
        <Aviso tono="peligro" titulo="La guardia no se guardó">
          {problema.texto}
          {problema.recargar && <Button variante="secundario" tam="sm" className="mt-2 flex h-11" icono={<RefreshCw size={16} strokeWidth={TRAZO} />} onClick={onRecargar}>Volver a cargar la guardia</Button>}
        </Aviso>
      )}

      {enPanel ? (
        <div className="sticky bottom-[-18px] z-10 -mx-4 -mb-[18px] flex border-t border-linea bg-surf px-4 pt-2.5 pb-3 [&>button]:flex-1">
          <Button cargando={guardando} icono={<Save size={18} strokeWidth={TRAZO} />} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar cambios'}</Button>
        </div>
      ) : (
        <BarraAcciones>
          <Button cargando={guardando} icono={<Save size={18} strokeWidth={TRAZO} />} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar guardia'}</Button>
        </BarraAcciones>
      )}

      <Sheet abierto={agregando} onCerrar={() => setAgregando(false)} titulo="Agregar integrantes" descripcion={`${plural(f.integrantes.length, 'integrante', 'integrantes')} en la guardia, sin contar jefe ni conductor.`}
        pie={<Button onClick={() => setAgregando(false)}>Listo</Button>}>
        <PersonasMulti grupos={grupos} seleccion={f.integrantes.map((i) => i.clave)} onAlternar={alternarIntegrante} porGrupo={8} />
      </Sheet>
    </motion.div>
  );
}
