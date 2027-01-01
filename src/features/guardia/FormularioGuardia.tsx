import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { CalendarDays, ChevronDown, Copy, ListChecks, RefreshCw, Save, Shield, TriangleAlert, Truck, Undo2, UserPlus, X } from 'lucide-react';
import * as api from '@/api';
import { ErrorApi } from '@/api';
import type { Guardia, GuardiaPayload, Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { BarraAcciones } from '@/components/layout/Pagina';
import {
  Aviso, Avatar, Badge, Button, Card, ErrorState, Field, HoraInput, Input, ListaSkeleton, Marca, PersonaPicker, PersonasMulti, Segmented, SelectorNumero,
  Sheet, Skeleton, TRAZO, Textarea, useConfirmar, useToast, type GrupoPersonas,
} from '@/components/ui';
import { esHora, fFecha, fFechaDia, fHora } from '@/lib/fechas';
import { diasDeGuardia, seleccionarEmergenciasGuardia, type EmergenciaGuardia } from '@/lib/guardiaEmergencias';
import { horarioHabitual, intervaloGuardia } from '@/lib/guardiaHorario';
import { CATEGORIAS, cn, nombreCorto, plural, type Categoria } from '@/lib/formato';
import { escribirIntegrante, leerIntegrante, textoIntegrante } from '@/lib/guardiaEstado';
import { camasRepetidas, personaDeNombre, personasDelTurno } from '@/lib/sugerenciaGuardia';

import { camasDePieza, nombreApellido, piezaDeCama, prellenarGuardia, type DeLaPizarra } from '@/lib/pizarra';

export type Tipo = 'Diurna' | 'Nocturna';
/** Integrante en el formulario. Inasistencia, motivo, atraso y comentario se guardan en «de turno» + «observación» (ver `guardiaEstado`). */
interface Integrante {
  clave: string; nombre: string; foto_url?: string | null; pieza: string; cama: string; deTurno: boolean;
  inasistencia: boolean; justificada: boolean; motivo: string; atraso: boolean; minutos: string; nota: string;
}
export interface FormGuardia { jefe: Integrante | null; conductor: Integrante | null; integrantes: Integrante[]; observaciones: string; partes: number[]; /** Horas propias; null = la habitual. */ ingreso: string | null; egreso: string | null }
export interface Base { version: number | null; uid: string | null; creadoPor: string | null; vinculadas: Guardia['emergencias'] }

const PIEZAS = ['1', '2', '3'], CAMAS = ['1', '2', '3', '4'];
/** En la nocturna las camas van de 1 a 11, como en la pizarra; en la diurna, de 1 a 4 por pieza. */
const EsNocturna = createContext(false);
const CATS: Categoria[] = ['activos', 'honorarios', 'confederados', 'aspirantes'];
const SIN_ESTADO = { inasistencia: false, justificada: false, motivo: '', atraso: false, minutos: '', nota: '' };
const nuevo = (p: Persona): Integrante => ({ clave: p.clave, nombre: p.nombre, foto_url: p.foto_url ?? null, pieza: '', cama: '', deTurno: true, ...SIN_ESTADO });
const dePizarra = (d: DeLaPizarra): Integrante => ({ ...nuevo(d.persona), pieza: d.pieza, cama: d.cama, deTurno: d.deTurno, nota: d.nota });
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

/** ¿Dos formularios guardarían lo mismo? (sin mirar versión ni orden de integrantes). */
export function mismaGuardia(a: FormGuardia, b: FormGuardia): boolean {
  const texto = (f: FormGuardia) => {
    if (!f.jefe || !f.conductor) return null;
    const p = construirPayload('', 'Diurna', f, { version: null, uid: null, creadoPor: null, vinculadas: [] });
    return JSON.stringify({ ...p, integrantes: p.integrantes.map((i) => JSON.stringify(i)).sort(), parteIds: p.parteIds.slice().sort() });
  };
  const x = texto(a);
  return x !== null && x === texto(b);
}

type EstadoFila = 'presente' | 'apoyo' | 'ausente';
const estadoDe = (i: Integrante): EstadoFila => (i.inasistencia ? 'ausente' : i.deTurno ? 'presente' : 'apoyo');
const AL_ESTADO: Record<EstadoFila, Partial<Integrante>> = {
  presente: { inasistencia: false, justificada: false, motivo: '', deTurno: true },
  apoyo: { inasistencia: false, justificada: false, motivo: '', deTurno: false, atraso: false, minutos: '' },
  ausente: { inasistencia: true, deTurno: false, atraso: false, minutos: '' },
};
const faltanMinutos = (i: Integrante) => i.atraso && !(Number(i.minutos) > 0);

/** Lo que se cambia solo cuando hace falta: estado, atraso, pieza, cama y observación. */
function CamposIntegrante({ i, onCambio }: { i: Integrante; onCambio: (p: Partial<Integrante>) => void }) {
  const con = (base: string[], v: string) => (v && !base.includes(v) ? [...base, v] : base);
  const nocturna = useContext(EsNocturna);
  const camas = nocturna ? camasDePieza(i.pieza) : CAMAS;
  const elegirPieza = (v: string) => { const pieza = v === i.pieza ? '' : v; onCambio({ pieza, ...(nocturna && pieza && i.cama && !camasDePieza(pieza).includes(i.cama) ? { cama: '' } : {}) }); };
  const elegirCama = (v: string) => { const cama = v === i.cama ? '' : v; onCambio({ cama, ...(nocturna && cama && !i.pieza ? { pieza: piezaDeCama(cama) } : {}) }); };
  const id = `gi-${i.clave.replace(/[^\w-]/g, '_')}`;
  const estado = estadoDe(i);
  const minErr = faltanMinutos(i) ? 'Indica los minutos de atraso.' : null;
  return (
    <>
      <Segmented<EstadoFila> etiqueta={`Estado de ${i.nombre}`} valor={estado} onCambio={(e) => { if (e !== estado) onCambio(AL_ESTADO[e]); }} className="[&>button]:h-11"
        opciones={[{ valor: 'presente', texto: 'Presente' }, { valor: 'apoyo', texto: 'Apoyo' }, { valor: 'ausente', texto: 'No asistió' }]} />
      {estado === 'apoyo' && <p className="text-[12.5px] text-tinta2">Estuvo en la guardia sin estar de turno.</p>}
      {estado === 'presente' && (
        <div className="flex flex-wrap items-center gap-x-4">
          <Casilla id={`${id}-atr`} marcada={i.atraso} onCambio={(v) => onCambio({ atraso: v, minutos: v ? i.minutos : '' })}>Llegó atrasado</Casilla>
          {i.atraso && (
            <div className="flex items-center gap-2">
              <Input type="number" inputMode="numeric" min={1} max={999} value={i.minutos} invalido={!!minErr} aria-label={`Minutos de atraso de ${i.nombre}`} placeholder="Minutos" className="w-28 tabular-nums" onChange={(e) => onCambio({ minutos: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
              <span className="text-[13px] text-tinta2">minutos</span>
            </div>
          )}
          {minErr && <p role="alert" className="w-full text-[12.5px] font-medium text-peligro">{minErr}</p>}
        </div>
      )}
      {estado === 'ausente' ? (
        <div className="flex flex-col gap-1">
          <Casilla id={`${id}-just`} marcada={i.justificada} onCambio={(v) => onCambio({ justificada: v })}>Justificado</Casilla>
          <Input value={i.motivo} aria-label={`Motivo de la inasistencia de ${i.nombre}`} placeholder="Motivo (opcional)" autoComplete="off" onChange={(e) => onCambio({ motivo: e.target.value })} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <SelectorNumero etiqueta="Pieza" valor={i.pieza || null} opciones={con(PIEZAS, i.pieza)} onCambio={elegirPieza} />
            <SelectorNumero etiqueta="Cama" valor={i.cama || null} opciones={con(camas, i.cama)} onCambio={elegirCama} />
          </div>
          <Input value={i.nota} aria-label={`Observación de ${i.nombre}`} placeholder="Observación (opcional)" autoComplete="off" onChange={(e) => onCambio({ nota: e.target.value })} />
        </>
      )}
    </>
  );
}

/** Una persona en una línea. Al tocarla se abre lo que solo se usa en casos especiales. */
function FilaIntegrante({ i, onCambio, onQuitar, accion, repetida, mostrarError }: {
  i: Integrante; onCambio: (p: Partial<Integrante>) => void; onQuitar?: () => void; accion?: ReactNode; /** Con quién comparte la cama. */ repetida?: string[]; mostrarError?: boolean;
}) {
  const [abierta, setAbierta] = useState(false);
  const ver = abierta || (!!mostrarError && faltanMinutos(i));
  const g = hacia(i), d = leerIntegrante(g.deTurno, g.observacion);
  const lugar = [i.pieza && `Pieza ${i.pieza}`, i.cama && `cama ${i.cama}`].filter(Boolean).join(', ');
  return (
    <div className="border-b border-linea last:border-b-0" data-integrante={i.clave}>
      <div className="flex items-center pr-1">
        <button type="button" aria-expanded={ver} onClick={() => setAbierta(!ver)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-2.5 py-1.5 pr-1 pl-2.5 text-left">
          <Avatar nombre={i.nombre} clave={i.clave} foto={i.foto_url} tam="sm" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-medium">{i.nombre} <span className="text-[12.5px] font-normal text-tinta2">{i.clave}</span></span>
            <span className={cn('block truncate text-[12.5px]', i.inasistencia ? (i.justificada ? 'font-medium text-aviso' : 'font-medium text-peligro') : i.atraso ? 'font-medium text-aviso' : 'text-tinta2')}>
              {[textoIntegrante(d), !i.inasistencia && lugar, d.nota].filter(Boolean).join(' · ')}
            </span>
          </span>
          <ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta2 transition-transform', ver && 'rotate-180')} />
        </button>
        {accion}
      </div>
      {repetida && <p className="flex items-center gap-1.5 px-2.5 pb-2 text-[12.5px] font-medium text-aviso"><TriangleAlert size={15} strokeWidth={TRAZO} className="shrink-0" />Misma pieza y cama que {repetida.map(nombreCorto).join(' y ')}.</p>}
      {ver && (
        <div className="flex flex-col gap-2.5 border-t border-linea bg-surf2/40 p-2.5">
          <CamposIntegrante i={i} onCambio={onCambio} />
          {onQuitar && <Button variante="fantasma" tam="sm" className="h-11 self-start text-peligro!" icono={<X size={16} strokeWidth={TRAZO} />} onClick={onQuitar} aria-label={`Quitar a ${i.nombre}`}>Quitar de la guardia</Button>}
        </div>
      )}
    </div>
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

function TarjetaRol({ id, titulo, icono, valor, personas, error, onElegir, onCambio, nota, repetida, mostrarError, atajo }: {
  id: string; titulo: string; icono: ReactNode; valor: Integrante | null; personas: Persona[]; error?: string | null;
  onElegir: (p: Persona | null) => void; onCambio: (p: Partial<Integrante>) => void; nota?: string | null; repetida?: string[]; mostrarError?: boolean; /** Forma rápida de elegir, mientras no hay nadie. */ atajo?: ReactNode;
}) {
  const cambiar = <Button variante="fantasma" tam="sm" className="h-11 shrink-0" aria-label={`Cambiar ${titulo.toLowerCase()}`} onClick={() => onElegir(null)}>Cambiar</Button>;
  return (
    <Card id={id} className={cn('flex flex-col gap-2.5', error && 'border-rojo-600')}>
      <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink">{icono}</span><h3 className="titulo flex-1 text-[18px]">{titulo}</h3>{!valor && <Badge>Obligatorio</Badge>}</div>
      {!valor ? <>{atajo}<PersonaPicker etiqueta={`Buscar ${titulo.toLowerCase()}`} personas={personas} valor={null} error={error} max={3} onCambio={onElegir} /></>
        : nota ? <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><b className="block truncate">{valor.nombre}</b><p className="text-[12.5px] text-tinta2">{nota}</p></div>{cambiar}</div>
        : <div className="overflow-hidden rounded-[14px] border border-linea bg-surf"><FilaIntegrante key={valor.clave} i={valor} onCambio={onCambio} accion={cambiar} repetida={repetida} mostrarError={mostrarError} /></div>}
    </Card>
  );
}

function BotonSugerencia({ icono, titulo, detalle, onClick }: { icono: ReactNode; titulo: string; detalle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[60px] items-center gap-3 rounded-[14px] border border-linea bg-surf px-3 py-2 text-left hover:border-azul-300">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink">{icono}</span>
      <span className="min-w-0 flex-1 leading-tight"><b className="block text-pri">{titulo}</b><span className="block text-[12.5px] text-tinta2 first-letter:uppercase">{detalle}</span></span>
    </button>
  );
}

export type ResultadoGuardar = { id: number; uid: string; version: number };
/**
 * Formulario completo de una guardia (emergencias, jefe, conductor, integrantes y observaciones).
 * Por defecto guarda con `pd_guardar_guardia` (por fecha + tipo). `guardar` permite otra función (p. ej. la edición
 * por id del panel admin, que puede mover la guardia) y `enPanel` lo adapta a un panel angosto.
 */
export function FormularioGuardia({ fecha, tipo, inicial, base: baseInicial, alEnsuciar, alCambiar, pie, onRecargar, guardar: guardarFn, onGuardado, enPanel }: {
  fecha: string; tipo: Tipo; inicial: FormGuardia; base: Base; alEnsuciar: () => void; onRecargar: () => void;
  /** Con cada cambio, para el borrador. */ alCambiar?: (f: FormGuardia, base: Base) => void; /** Texto junto a «Guardar». */ pie?: ReactNode;
  guardar?: (p: GuardiaPayload) => Promise<ResultadoGuardar>; onGuardado?: (r: ResultadoGuardar) => void; enPanel?: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { dir, porClave, nombreDe, ...directorio } = useDirectorio();
  const [f, setF0] = useState(inicial);
  const [base, setBase] = useState(baseInicial);
  const tocado = useRef(false);
  const setF = (fn: (x: FormGuardia) => FormGuardia) => { tocado.current = true; setF0(fn); alEnsuciar(); };
  const avisarCambio = useRef(alCambiar); avisarCambio.current = alCambiar;
  useEffect(() => { if (tocado.current) avisarCambio.current?.(f, base); }, [f]); // eslint-disable-line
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
  const faltanPorMarcar = disponibles.filter((p) => !f.integrantes.some((i) => i.clave === p.clave));
  const seleccionarTodos = () => setF((x) => ({ ...x, integrantes: [...x.integrantes, ...faltanPorMarcar.map(nuevo)] }));
  const quitarTodos = async () => {
    if (await confirmar({ titulo: `¿Quitar a ${plural(f.integrantes.length, 'integrante', 'integrantes')}?`, texto: 'Se quitan de esta guardia con lo que hayas anotado de cada persona. Jefe y conductor no cambian.', accion: 'Quitar', destructivo: true })) setF((x) => ({ ...x, integrantes: [] }));
  };
  const repetidas = camasRepetidas([f.jefe, f.conductor, ...f.integrantes].filter((i) => i !== null));

  // Guardia nueva: se puede partir de la anterior o del turno cargado. Solo si se pide, y se puede deshacer.
  const esNueva = base.version === null && !enPanel;
  const sug = useQuery({ queryKey: ['sugerencia-guardia', fecha, tipo], queryFn: () => api.pdSugerenciaGuardia(fecha, tipo), enabled: esNueva, staleTime: 5 * 60_000, retry: false });
  const [traido, setTraido] = useState<{ antes: FormGuardia; texto: string; sinCalzar: string[] } | null>(null);
  const hayGente = !!f.jefe || !!f.conductor || f.integrantes.length > 0;
  const anterior = sug.data?.anterior ?? null, turno = sug.data?.turno ?? null;
  const delTurno = useMemo(() => (turno ? personasDelTurno(turno.personas, dir.todos) : null), [turno, dir]);
  const conductorTurno = useMemo(() => (turno?.conductor ? personaDeNombre(turno.conductor, [...porClave.values()]) : null), [turno, porClave]);
  // Nocturna nueva: parte con quienes se anotaron en la pizarra. No cuenta como cambio hasta que alguien la edite o guarde.
  const pizarra = useQuery({ queryKey: ['pizarra-noche', fecha], queryFn: () => api.pdPizarraDeNoche(fecha), enabled: !enPanel && tipo === 'Nocturna', staleTime: 0, retry: false });
  const prellenada = useRef(false);
  useEffect(() => {
    if (!esNueva || prellenada.current || tocado.current || hayGente || directorio.isPending || !pizarra.isSuccess || pizarra.isFetching) return;
    prellenada.current = true;
    if (!pizarra.data.personas.length) return;
    const r = prellenarGuardia(pizarra.data, porClave);
    setTraido({ antes: f, texto: `Se llenó con ${plural(pizarra.data.personas.length, 'persona anotada', 'personas anotadas')} en la pizarra. Corrige a quien no se quedó y elige quién conduce.`, sinCalzar: [] });
    setF0((x) => ({ ...x, jefe: r.jefe && dePizarra(r.jefe), integrantes: r.integrantes.map(dePizarra) }));
  }, [pizarra.isSuccess, pizarra.isFetching, pizarra.data, directorio.isPending]); // eslint-disable-line
  // Guardia ya guardada: quienes se anotaron después en la pizarra no se agregan solos, solo se avisa.
  const enForm = new Set([f.jefe?.clave, f.conductor?.clave, ...f.integrantes.map((i) => i.clave)]);
  const faltanDePizarra = base.version === null || !pizarra.data ? [] : prellenarGuardia({ ...pizarra.data, responsable_clave: null }, porClave).integrantes.filter((x) => !enForm.has(x.persona.clave));
  const copiarAnterior = () => {
    if (!anterior) return;
    const o = desdeGuardia(anterior).form, falta: string[] = [];
    // Estado limpio: ni atrasos, ni faltas, ni camas de la otra noche. Quien fue de apoyo sigue como apoyo.
    const limpio = (i: Integrante | null) => { if (!i) return null; const p = porClave.get(i.clave); if (!p) { falta.push(i.nombre); return null; } return { ...nuevo(p), deTurno: i.deTurno || i.inasistencia }; };
    const sig = { jefe: limpio(o.jefe), conductor: limpio(o.conductor), integrantes: o.integrantes.map(limpio).filter((i) => i !== null) };
    setTraido({ antes: f, texto: `Se copió la guardia del ${fFecha(anterior.fecha)}, sin atrasos, faltas ni camas.`, sinCalzar: [...new Set(falta)] });
    setF((x) => ({ ...x, ...sig }));
  };
  const traerTurno = () => {
    if (!turno || !delTurno) return;
    const enRol = new Set([f.jefe?.clave, f.conductor?.clave, ...f.integrantes.map((i) => i.clave)]);
    const conductor = f.conductor ?? (conductorTurno ? nuevo(conductorTurno) : null);
    const sig = delTurno.personas.filter((p) => !enRol.has(p.clave) && p.clave !== conductor?.clave).map(nuevo);
    setTraido({ antes: f, texto: `Se trajo: ${turno.titulo.toLowerCase()}.`, sinCalzar: [...delTurno.sinCalzar, ...(turno.conductor && !conductorTurno ? [turno.conductor] : [])] });
    setF((x) => ({ ...x, conductor, integrantes: [...x.integrantes, ...sig] }));
  };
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
    const sinMinutos = [f.jefe, f.conductor, ...f.integrantes].find((i) => i && faltanMinutos(i));
    if (sinMinutos) { toast.error(`Indica los minutos de atraso de ${sinMinutos.nombre}.`); document.querySelector(`[data-integrante="${CSS.escape(sinMinutos.clave)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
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
    <EsNocturna.Provider value={tipo === 'Nocturna'}><motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="flex flex-col gap-4">
      {base.version !== null
        ? <Aviso tono="info" titulo={`Estás editando una guardia existente (versión ${base.version})`}>{base.creadoPor ? `La creó ${base.creadoPor}. ` : ''}Al guardar se registra una nueva versión.</Aviso>
        : <Aviso tono="info" titulo="Guardia nueva">No hay una guardia registrada para esta fecha y tipo. Se creará al guardar.</Aviso>}

      {esNueva && !hayGente && !traido && (anterior || delTurno?.personas.length) && (
        <section aria-labelledby="gu-t-sug" className="flex flex-col gap-2">
          <h3 id="gu-t-sug" className="eyebrow">Para no marcar a todos</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {anterior && <BotonSugerencia icono={<Copy size={18} strokeWidth={TRAZO} />} titulo="Copiar la anterior" detalle={`${fFechaDia(anterior.fecha.slice(0, 10))} · ${plural(anterior.integrantes.length, 'persona', 'personas')}`} onClick={copiarAnterior} />}
            {turno && !!delTurno?.personas.length && <BotonSugerencia icono={<CalendarDays size={18} strokeWidth={TRAZO} />} titulo={`Traer ${turno.titulo.charAt(0).toLowerCase()}${turno.titulo.slice(1)}`} detalle={`${plural(delTurno.personas.length, 'persona', 'personas')}${conductorTurno ? ' y quien conduce' : ', sin jefe ni conductor'}`} onClick={traerTurno} />}
          </div>
        </section>
      )}
      {faltanDePizarra.length > 0 && (
        <Aviso tono="info" titulo="En la pizarra, pero no en esta guardia">
          {faltanDePizarra.map((x) => nombreApellido(x.persona.nombre)).join(', ')}.
          <div className="mt-2"><Button variante="secundario" tam="sm" className="h-11" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setF((x) => ({ ...x, integrantes: [...x.integrantes, ...faltanDePizarra.map(dePizarra)] }))}>Agregar</Button></div>
        </Aviso>
      )}
      {traido && (
        <Aviso tono="info" titulo="Revisa quiénes estuvieron">
          {traido.texto}{traido.sinCalzar.length > 0 && ` No están en el directorio: ${traido.sinCalzar.join(', ')}.`}
          <div className="mt-2"><Button variante="secundario" tam="sm" className="h-11" icono={<Undo2 size={16} strokeWidth={TRAZO} />} onClick={() => { const { antes } = traido; setTraido(null); setF((x) => ({ ...x, jefe: antes.jefe, conductor: antes.conductor, integrantes: antes.integrantes })); }}>Deshacer</Button></div>
        </Aviso>
      )}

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

      <div className={cn('grid items-start gap-3 [&>*]:min-w-0', !enPanel && 'lg:grid-cols-2')}>
        <TarjetaRol id="gu-jefe" titulo="Jefe de guardia" icono={<Shield size={19} strokeWidth={TRAZO} />} valor={f.jefe} personas={paraJefe} error={errJefe}
          onElegir={(p) => elegirRol('jefe', p)} onCambio={(p) => cambiarRol('jefe', p)} repetida={f.jefe ? repetidas.get(f.jefe.clave) : undefined} mostrarError={intentado} />
        <TarjetaRol id="gu-conductor" titulo="Conductor" icono={<Truck size={19} strokeWidth={TRAZO} />} valor={f.conductor} personas={paraConductor} error={errConductor}
          onElegir={(p) => elegirRol('conductor', p)} onCambio={(p) => cambiarRol('conductor', p)}
          repetida={f.conductor ? repetidas.get(f.conductor.clave) : undefined} mostrarError={intentado}
          atajo={f.jefe && <Button variante="secundario" className="self-start" icono={<Truck size={17} strokeWidth={TRAZO} />} onClick={() => setF((x) => ({ ...x, conductor: x.jefe ? { ...x.jefe } : null }))}>También conduce {nombreCorto(f.jefe.nombre)}</Button>}
          nota={mismaPersona ? 'También es jefe de guardia; sus datos están en esa tarjeta.' : null} />
      </div>

      <section aria-labelledby="gu-t-int" className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2"><h3 id="gu-t-int" className="eyebrow flex-1">Resto de integrantes</h3><Badge tono="pri" className="tabular-nums" aria-live="polite">{f.integrantes.length}</Badge></div>
        {f.integrantes.length > 0 && (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {f.integrantes.map((i) => (
              <FilaIntegrante key={i.clave} i={i} repetida={repetidas.get(i.clave)} mostrarError={intentado} onCambio={(p) => cambiarIntegrante(i.clave, p)} onQuitar={() => setF((x) => ({ ...x, integrantes: x.integrantes.filter((y) => y.clave !== i.clave) }))} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variante={f.integrantes.length ? 'secundario' : 'primario'} icono={<UserPlus size={17} strokeWidth={TRAZO} />} onClick={() => setAgregando(true)}>Agregar integrantes</Button>
          {f.integrantes.length > 1 && <Button variante="fantasma" className="text-peligro!" onClick={() => void quitarTodos()}>Quitar a todos</Button>}
        </div>
        {f.integrantes.length > 0 && <p className="text-xs text-tinta3">Toca a una persona para anotar atraso, inasistencia, apoyo, pieza y cama.</p>}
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

      <Field etiqueta="Observaciones generales de la guardia" htmlFor="gu-obs" opcional>
        <Textarea id="gu-obs" value={f.observaciones} onChange={(e) => setF((x) => ({ ...x, observaciones: e.target.value }))} />
      </Field>

      {problema && (
        <Aviso tono="peligro" titulo="La guardia no se guardó">
          {problema.texto}
          {problema.recargar && <Button variante="secundario" tam="sm" className="mt-2 flex h-11" icono={<RefreshCw size={16} strokeWidth={TRAZO} />} onClick={onRecargar}>Volver a cargar la guardia</Button>}
        </Aviso>
      )}

      {repetidas.size > 0 && <Aviso titulo="Hay camas repetidas">{[f.jefe, f.conductor, ...f.integrantes].filter((i, n, l) => i && repetidas.has(i.clave) && l.findIndex((y) => y?.clave === i.clave) === n).map((i) => `${nombreCorto(i!.nombre)} (pieza ${i!.pieza}, cama ${i!.cama})`).join(', ')}. Puedes guardar igual.</Aviso>}
      {pie}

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
        {faltanPorMarcar.length > 0 && <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<ListChecks size={16} strokeWidth={TRAZO} />} onClick={seleccionarTodos}>Marcar a todos ({faltanPorMarcar.length} más)</Button>}
        <PersonasMulti grupos={grupos} seleccion={f.integrantes.map((i) => i.clave)} onAlternar={alternarIntegrante} porGrupo={8} />
      </Sheet>
    </motion.div></EsNocturna.Provider>
  );
}
