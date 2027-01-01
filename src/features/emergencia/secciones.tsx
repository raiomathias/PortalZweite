/** Secciones del parte de emergencia (sin orden obligatorio). Cada una edita una parte del formulario. */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, CircleAlert, Pencil, Plus, TriangleAlert, X } from 'lucide-react';
import type { Directorio, Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Aviso, Badge, BotonCuartel, Button, Card, Chip, FechaInput, FilaAsistente, Field, HoraInput, Input, Kv, Marca, PersonaChip, PersonaPicker, PersonasMulti, Switch, TRAZO, Textarea } from '@/components/ui';
import { fFecha, horaActual, hoyISO, sumarDias } from '@/lib/fechas';
import { CATEGORIAS, cn, colorMaquina, plural, type Categoria } from '@/lib/formato';
import { nombreActo, sugerirActos } from './actos';
import { duracion, textoDuracion, type AvisoParte } from './avisos';
import { BloqueDeGuardia } from './DeGuardia';
import { BloquePreseleccionados, textoPreseleccionados, usePreseleccionados } from './Preseleccionados';
import {
  CAMPOS, CATS_UI, CON_BOMBA, DESCRIPCION_MAQUINA, MAQUINAS, SECCIONES, maquinasConcurrentes, textoMaterial, totalAsistentes, totalCuartel,
  type Campo, type Errores, type FormEmergencia, type Maquina, type MaterialMenor, type Seccion, type UnidadForm,
} from './modelo';

export interface PropsSeccion {
  f: FormEmergencia;
  cambiar: (p: Partial<FormEmergencia>) => void;
  /** Mensaje de error del campo, solo si ya corresponde mostrarlo. */
  error: (c: Campo) => string | undefined;
  tocar: (c: Campo) => void;
  dir: Directorio;
  /** Datos que parecen errados. No impiden enviar. */
  avisos: AvisoParte[];
}
const idDe = (c: string) => 'em-' + c;
function Avisos({ lista }: { lista: AvisoParte[] }) {
  return lista.length ? <div role="status" className="flex flex-col gap-1.5">{lista.map((a) => <p key={a.id} data-aviso={a.id} className="flex items-start gap-2 rounded-xl bg-aviso-soft px-3 py-2 text-[13px] font-medium text-aviso"><TriangleAlert size={17} strokeWidth={TRAZO} aria-hidden className="mt-px shrink-0" />{a.texto}</p>)}</div> : null;
}
const porNombre = (a: Persona, b: Persona) => a.nombre.localeCompare(b.nombre, 'es');

// ── 1. Cuándo y mando ──
export function SeccionCuando({ f, cambiar, error, tocar, dir, avisos }: PropsSeccion) {
  const hoy = hoyISO(), dura = duracion(f);
  // Todo el personal se puede elegir (como antes); los oficiales aparecen primero como sugerencia.
  // Primero las claves radiales de los cargos (ej. «Capitán · Nombre», clave 42), que es lo que se dice por radio.
  const { cargosPara } = useDirectorio();
  const mandos = useMemo(() => { const j = new Set(dir.jefes.map((p) => p.clave)); return [...cargosPara(f.fecha || hoy, f.horaInicio || (f.fecha && f.fecha !== hoy ? null : horaActual())), ...dir.jefes, ...dir.todos.filter((p) => !j.has(p.clave)).sort(porNombre)]; }, [dir, cargosPara, f.fecha, f.horaInicio, hoy]);
  return (
    <>
      <Field etiqueta="Fecha de inicio" htmlFor={idDe('fecha')} error={error('fecha')} ayuda="Día-mes-año. También puedes abrir el calendario.">
        <div onBlur={(e) => { const a = e.relatedTarget; if (!a?.closest('[data-globo]') && !e.currentTarget.contains(a)) tocar('fecha'); }}><FechaInput id={idDe('fecha')} value={f.fecha} onChange={(fecha) => cambiar({ fecha })} invalido={!!error('fecha')} /></div>
        <div className="flex gap-2">
          <Chip contorno={f.fecha !== hoy} activo={f.fecha === hoy} onClick={() => cambiar({ fecha: hoy })}>Hoy</Chip>
          <Chip contorno={f.fecha !== sumarDias(hoy, -1)} activo={f.fecha === sumarDias(hoy, -1)} onClick={() => cambiar({ fecha: sumarDias(hoy, -1) })}>Ayer</Chip>
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field etiqueta="Hora de inicio" htmlFor={idDe('horaInicio')} error={error('horaInicio')} ayuda="24 horas">
          <HoraInput id={idDe('horaInicio')} value={f.horaInicio} onChange={(horaInicio) => cambiar({ horaInicio })} onBlur={() => tocar('horaInicio')} invalido={!!error('horaInicio')} />
        </Field>
        <Field etiqueta="Hora de término" htmlFor={idDe('horaTermino')} error={error('horaTermino')} ayuda="24 horas">
          <HoraInput id={idDe('horaTermino')} value={f.horaTermino} onChange={(horaTermino) => cambiar({ horaTermino })} onBlur={() => tocar('horaTermino')} invalido={!!error('horaTermino')} />
        </Field>
      </div>
      {dura !== null && dura > 0 && !avisos.some((a) => a.id === 'duracion') && <p className="-mt-1.5 text-[13px] text-tinta2">Duró <b className="font-semibold tabular-nums text-tinta">{textoDuracion(dura)}</b>.</p>}
      <Avisos lista={avisos.filter((a) => a.seccion === 'cuando')} />
      <Field etiqueta="Mando CBPM" htmlFor={idDe('mandoCBPM')} error={error('mandoCBPM')}>
        <Input id={idDe('mandoCBPM')} value={f.mandoCBPM} placeholder="Clave radial" autoComplete="off" onChange={(e) => cambiar({ mandoCBPM: e.target.value })} onBlur={() => tocar('mandoCBPM')} invalido={!!error('mandoCBPM')} />
      </Field>
      <div id={idDe('mandoCompania')}>
        <PersonaPicker etiqueta="Mando de Compañía (OBAC)" personas={mandos} valor={f.mandoCompania} error={error('mandoCompania')} max={4}
          onCambio={(mandoCompania) => { cambiar({ mandoCompania }); tocar('mandoCompania'); }} />
      </div>
    </>
  );
}

// ── 2. Lugar y acto ──
function TipoActo({ f, cambiar, error, tocar }: Omit<PropsSeccion, 'dir'>) {
  const [abierto, setAbierto] = useState(false);
  const lista = useId();
  const sugerencias = useMemo(() => sugerirActos(f.tipoActo), [f.tipoActo]);
  const exacto = sugerencias.length === 1 && sugerencias[0][0] === f.tipoActo.trim();
  const nombre = nombreActo(f.tipoActo);
  const ver = abierto && sugerencias.length > 0 && !exacto;
  return (
    <Field etiqueta="Tipo de acto" htmlFor={idDe('tipoActo')} error={error('tipoActo')} ayuda={nombre ? `${f.tipoActo.trim()} · ${nombre}` : 'Escribe el código (por ejemplo 10-5-1) o elige una sugerencia.'}>
      <Input id={idDe('tipoActo')} value={f.tipoActo} placeholder="Ej.: 10-5-1" autoComplete="off" role="combobox" aria-expanded={ver} aria-controls={lista} aria-autocomplete="list"
        onChange={(e) => { cambiar({ tipoActo: e.target.value }); setAbierto(true); }} onFocus={() => setAbierto(true)}
        onBlur={() => { setAbierto(false); tocar('tipoActo'); }} onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false); }} invalido={!!error('tipoActo')} />
      <div id={lista} role="listbox" aria-label="Sugerencias de tipo de acto" className={cn('overflow-hidden rounded-[14px] border border-linea bg-surf', !ver && 'hidden')}>
        {ver && sugerencias.map(([codigo, n]) => (
          <button key={codigo} type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => { cambiar({ tipoActo: codigo }); setAbierto(false); }}
            className="flex min-h-11 w-full items-center gap-2.5 border-b border-linea px-3 py-2 text-left last:border-b-0 hover:bg-surf2">
            <b className="shrink-0 tabular-nums">{codigo}</b><span className="min-w-0 flex-1 truncate text-[13px] text-tinta2">{n}</span>
          </button>
        ))}
      </div>
    </Field>
  );
}
export function SeccionLugar(p: PropsSeccion) {
  const { f, cambiar, error, tocar } = p;
  const [afectado, setAfectado] = useState(() => !!(f.propietario || f.encargado || f.contacto).trim());
  return (
    <>
      <TipoActo {...p} />
      <Field etiqueta="Dirección" htmlFor={idDe('direccion')} error={error('direccion')}>
        <Input id={idDe('direccion')} value={f.direccion} autoComplete="off" onChange={(e) => cambiar({ direccion: e.target.value })} onBlur={() => tocar('direccion')} invalido={!!error('direccion')} />
      </Field>
      <Field etiqueta="Ciudad" htmlFor={idDe('ciudad')} error={error('ciudad')}>
        <Input id={idDe('ciudad')} value={f.ciudad} onChange={(e) => cambiar({ ciudad: e.target.value })} onBlur={() => tocar('ciudad')} invalido={!!error('ciudad')} />
      </Field>
      <div className="flex flex-col gap-3.5 rounded-[14px] border border-linea bg-surf px-3.5">
        <button type="button" aria-expanded={afectado} onClick={() => setAfectado(!afectado)} className="flex min-h-12 items-center gap-2 text-left"><span className="flex-1 text-[14px] font-semibold text-pri">Propietario, encargado y contacto <span className="font-normal text-tinta2">(opcional)</span></span><ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta2 transition-transform', afectado && 'rotate-180')} /></button>
        {afectado && <div className="-mt-2 flex flex-col gap-3.5 pb-3.5">
      <Field etiqueta="Propietario y RUT" htmlFor={idDe('propietario')} opcional>
        <Input id={idDe('propietario')} value={f.propietario} placeholder="Nombre y RUT" autoComplete="off" onChange={(e) => cambiar({ propietario: e.target.value })} />
      </Field>
      <Field etiqueta="Encargado y RUT" htmlFor={idDe('encargado')} opcional>
        <Input id={idDe('encargado')} value={f.encargado} placeholder="Nombre y RUT" autoComplete="off" onChange={(e) => cambiar({ encargado: e.target.value })} />
      </Field>
      <Field etiqueta="Número de contacto" htmlFor={idDe('contacto')} opcional>
        <Input id={idDe('contacto')} value={f.contacto} inputMode="tel" placeholder="+56 9 …" autoComplete="off" onChange={(e) => cambiar({ contacto: e.target.value })} />
      </Field>
        </div>}
      </div>
      <Field etiqueta="Observaciones y antecedentes" htmlFor={idDe('obsAntecedentes')} opcional>
        <Textarea id={idDe('obsAntecedentes')} value={f.obsAntecedentes} onChange={(e) => cambiar({ obsAntecedentes: e.target.value })} />
      </Field>
    </>
  );
}

// ── 3. Material mayor ──
function EtiquetaQuitable({ children, etiqueta, onQuitar }: { children: ReactNode; etiqueta: string; onQuitar: () => void }) {
  return <Chip onClick={onQuitar} aria-label={`Quitar ${etiqueta}`} title="Quitar">{children}<X size={15} strokeWidth={TRAZO} /></Chip>;
}
/** Etiquetas de texto libre: se agregan con coma o Enter (y al salir del campo). */
function EtiquetasTexto({ id, valores, pendiente, onCambio, placeholder }: { id: string; valores: string[]; pendiente: string; onCambio: (valores: string[], pendiente: string) => void; placeholder?: string }) {
  const confirmar = () => { const t = pendiente.trim(); if (t) onCambio([...valores, t], ''); };
  return (
    <>
      <div className="flex gap-2">
        <Input id={id} value={pendiente} className="min-w-0 flex-1" placeholder={placeholder} autoComplete="off" autoCapitalize="characters" enterKeyHint="done"
          onChange={(e) => {
            const v = e.target.value;
            if (!v.includes(',')) return onCambio(valores, v);
            const partes = v.split(','); const resto = partes.pop() ?? '';
            onCambio([...valores, ...partes.map((x) => x.trim()).filter(Boolean)], resto);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmar(); } }} onBlur={confirmar} />
        <Button variante="secundario" className="shrink-0 px-3.5" icono={<Plus size={18} strokeWidth={TRAZO} />} onClick={confirmar} disabled={!pendiente.trim()}>Agregar</Button>
      </div>
      {valores.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {valores.map((t, i) => <EtiquetaQuitable key={i + t} etiqueta={t} onQuitar={() => onCambio(valores.filter((_, j) => j !== i), pendiente)}>{t}</EtiquetaQuitable>)}
        </div>
      )}
    </>
  );
}
/** Material menor usado por una unidad: nombre + cantidad, como etiquetas. */
function MaterialMenorCampo({ maquina, valores, onCambio }: { maquina: Maquina; valores: MaterialMenor[]; onCambio: (v: MaterialMenor[]) => void }) {
  const [nombre, setNombre] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const agregar = () => {
    const n = nombre.trim(); if (!n) return;
    onCambio([...valores, { nombre: n, cantidad: Math.max(1, Number(cantidad) || 1) }]); setNombre(''); setCantidad('1');
  };
  return (
    <div className="flex flex-col gap-[5px]">
      <label htmlFor={idDe('mat-' + maquina)} className="text-[13px] font-semibold text-tinta2">Material menor utilizado <span className="font-normal text-tinta3">(opcional)</span></label>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1"><Input id={idDe('mat-' + maquina)} value={nombre} placeholder="Material" autoComplete="off" enterKeyHint="done"
          onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} /></div>
        <div className="w-[58px] shrink-0"><Input value={cantidad} aria-label={`Cantidad de material de ${maquina}`} title="Cantidad" inputMode="numeric" maxLength={3} className="px-1! text-center tabular-nums"
          onChange={(e) => setCantidad(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} /></div>
        <Button variante="secundario" className="shrink-0 px-3" icono={<Plus size={18} strokeWidth={TRAZO} />} onClick={agregar} disabled={!nombre.trim()} aria-label={`Agregar material a ${maquina}`}><span className="max-[400px]:hidden">Agregar</span></Button>
      </div>
      {valores.length > 0
        ? <div className="mt-1 flex flex-wrap gap-1.5">{valores.map((t, i) => <EtiquetaQuitable key={i + t.nombre} etiqueta={`${t.nombre} por ${t.cantidad}`} onQuitar={() => onCambio(valores.filter((_, j) => j !== i))}>{t.nombre} ×{t.cantidad}</EtiquetaQuitable>)}</div>
        : <p className="text-xs text-tinta3">Escribe el material y la cantidad, y toca «Agregar».</p>}
    </div>
  );
}
function TarjetaUnidad({ m, u, conductores, avisos, onCambio }: { m: Maquina; u: UnidadForm; conductores: Persona[]; avisos: AvisoParte[]; onCambio: (p: Partial<UnidadForm>) => void }) {
  return (
    <div className={cn('overflow-hidden rounded-[14px] border-[1.5px] bg-surf transition-colors duration-150', u.activa ? 'border-boton' : 'border-linea')}>
      <button type="button" aria-pressed={u.activa} aria-expanded={u.activa} onClick={() => onCambio({ activa: !u.activa })} className="flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="titulo grid h-10 w-[62px] shrink-0 place-items-center rounded-[9px] text-[20px] text-white" style={{ background: colorMaquina(m) }}>{m}</span>
        <span className="min-w-0 flex-1"><b className="block">{DESCRIPCION_MAQUINA[m]}</b><span className="text-[12.5px] text-tinta2">{u.activa ? 'Concurre a la emergencia' : 'Toca para marcar'}</span></span>
        <Marca activa={u.activa} />
      </button>
      <AnimatePresence initial={false}>
        {u.activa && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="overflow-hidden">
            <div className="flex flex-col gap-3 px-3.5 pt-1 pb-3.5">
              <PersonaPicker etiqueta={`Conductor de ${m}`} personas={conductores} valor={u.conductor} onCambio={(conductor) => onCambio({ conductor })} max={3} />
              <div className="grid grid-cols-2 gap-3">
                <Field etiqueta="Km de salida" htmlFor={idDe('kms-' + m)}><Input id={idDe('kms-' + m)} value={u.kmSalida} inputMode="numeric" autoComplete="off" className="tabular-nums" onChange={(e) => onCambio({ kmSalida: e.target.value })} /></Field>
                <Field etiqueta="Km de regreso" htmlFor={idDe('kmr-' + m)}><Input id={idDe('kmr-' + m)} value={u.kmRegreso} inputMode="numeric" autoComplete="off" className="tabular-nums" onChange={(e) => onCambio({ kmRegreso: e.target.value })} /></Field>
              </div>
              <Avisos lista={avisos} />
              {CON_BOMBA.includes(m) && (
                <div className="flex min-h-11 items-center gap-3"><span className="flex-1 text-[13px] font-semibold text-tinta2">Usó la bomba interna</span><Switch etiqueta={`${m} usó la bomba interna`} activo={u.bomba} onCambio={(bomba) => onCambio({ bomba })} /></div>
              )}
              <MaterialMenorCampo maquina={m} valores={u.material} onCambio={(material) => onCambio({ material })} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export function SeccionMaterial({ f, cambiar, dir, avisos }: PropsSeccion) {
  const { cargosPara } = useDirectorio();
  // Un cargo aparece como conductor si quien lo tiene es conductor: «Capitán · Nombre» (clave 42).
  const conductores = useMemo(() => { const l = dir.conductores.slice().sort(porNombre); return [...cargosPara(f.fecha, f.horaInicio, l), ...l]; }, [dir, cargosPara, f.fecha, f.horaInicio]);
  return (
    <>
      <p className="text-[13.5px] text-tinta2">Marca las máquinas de la Compañía que concurrieron para registrar su conductor, kilometraje y material menor.</p>
      {MAQUINAS.map((m) => (
        <TarjetaUnidad key={m} m={m} u={f.unidades[m]} conductores={conductores} avisos={avisos.filter((a) => a.maquina === m)} onCambio={(p) => cambiar({ unidades: { ...f.unidades, [m]: { ...f.unidades[m], ...p } } })} />
      ))}
      <Field etiqueta="Máquinas concurrentes de otras compañías" htmlFor={idDe('maquinas')} opcional ayuda="Escribe una máquina y presiona coma o Enter para agregarla. Ej.: B1, B3, R4.">
        <EtiquetasTexto id={idDe('maquinas')} valores={f.maquinas} pendiente={f.maquinaPendiente} placeholder="Ej.: B1" onCambio={(maquinas, maquinaPendiente) => cambiar({ maquinas, maquinaPendiente })} />
      </Field>
      <Field etiqueta="Observaciones del material mayor" htmlFor={idDe('obsMatMayor')} opcional>
        <Textarea id={idDe('obsMatMayor')} value={f.obsMatMayor} onChange={(e) => cambiar({ obsMatMayor: e.target.value })} />
      </Field>
    </>
  );
}

// ── 4. Asistencia ──
export function SeccionAsistencia({ f, cambiar, dir }: PropsSeccion) {
  const grupos = useMemo(() => CATS_UI.map((c) => ({ titulo: CATEGORIAS[c], personas: dir[c].slice().sort(porNombre) })), [dir]);
  const catDe = useMemo(() => { const m = new Map<string, Categoria>(); for (const c of CATS_UI) for (const p of dir[c]) if (!m.has(p.clave)) m.set(p.clave, c); return m; }, [dir]);
  const seleccion = useMemo(() => new Set(CATS_UI.flatMap((c) => f.asistentes[c].map((p) => p.clave))), [f.asistentes]);
  const total = totalAsistentes(f), enCuartel = totalCuartel(f);
  const { pendientes } = usePreseleccionados(f);
  const quitar = (c: Categoria, clave: string) => cambiar({ asistentes: { ...f.asistentes, [c]: f.asistentes[c].filter((x) => x.clave !== clave) }, cuartel: f.cuartel.filter((x) => x !== clave) });
  const marcarCuartel = (clave: string, v: boolean) => cambiar({ cuartel: v ? [...f.cuartel.filter((x) => x !== clave), clave] : f.cuartel.filter((x) => x !== clave) });
  const alternar = (p: Persona) => {
    const donde = CATS_UI.find((c) => f.asistentes[c].some((x) => x.clave === p.clave));
    if (donde) return quitar(donde, p.clave);
    const c = catDe.get(p.clave); if (!c) return;
    cambiar({ asistentes: { ...f.asistentes, [c]: [...f.asistentes[c], { clave: p.clave, nombre: p.nombre, foto_url: p.foto_url ?? null }] } });
  };
  const agregar = (ps: Persona[]) => {
    const asistentes = { ...f.asistentes };
    for (const p of ps) { const c = catDe.get(p.clave); if (c && !seleccion.has(p.clave)) asistentes[c] = [...asistentes[c], { clave: p.clave, nombre: p.nombre, foto_url: p.foto_url ?? null }]; }
    cambiar({ asistentes });
  };
  // Marcados que ya no están en el directorio (borrador antiguo): se muestran aparte para poder quitarlos.
  const fuera = CATS_UI.flatMap((c) => f.asistentes[c].filter((p) => !catDe.has(p.clave)).map((p) => ({ c, p })));
  return (
    <>
      <Card className="flex flex-col gap-2">
        <div className="flex items-center gap-2"><span className="flex-1 text-[14px] font-semibold">{total ? <span className="tabular-nums" aria-live="polite">{plural(total - enCuartel, 'al llamado', 'al llamado')} · {plural(enCuartel, 'en cuartel', 'en cuartel')}</span> : 'Aún no hay asistentes'}</span><Badge tono="pri" className="tabular-nums" aria-label={`${total} asistentes`}>{total}</Badge></div>
        <p className="text-[12.5px] text-tinta2">{total ? <>Marca <b className="font-semibold">Cuartel</b> a quien no fue al lugar pero dejó el cuartel operativo. Ambos cuentan como asistencia.</> : 'Márcalos en la lista de abajo.'}</p>
      </Card>
      <BloqueDeGuardia f={f} excluir={new Set([...seleccion, ...pendientes.map((p) => p.clave)])} conocidos={catDe} onAgregar={agregar} />
      <BloquePreseleccionados f={f} cambiar={cambiar} pendientes={pendientes} />
      {fuera.length > 0 && <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">{fuera.map(({ c, p }) => <FilaAsistente key={p.clave} persona={p} detalle="Ya no está en el directorio" cuartel={f.cuartel.includes(p.clave)} onCuartel={(v) => marcarCuartel(p.clave, v)} onQuitar={() => quitar(c, p.clave)} />)}</div>}
      <PersonasMulti grupos={grupos} seleccion={seleccion} onAlternar={alternar} porGrupo={8}
        extra={(p) => <BotonCuartel nombre={p.nombre} activo={f.cuartel.includes(p.clave)} onCambio={(v) => marcarCuartel(p.clave, v)} />} />
    </>
  );
}

// ── 5. Revisar y enviar ──
export interface Faltante { campo: Campo; mensaje: string }
function Resumen({ titulo, seccion, irA, children }: { titulo: string; seccion: Seccion; irA: (s: Seccion) => void; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2"><h3 className="titulo flex-1 text-[17px]">{titulo}</h3><Button variante="fantasma" tam="sm" className="-my-1 h-11" icono={<Pencil size={15} strokeWidth={TRAZO} />} onClick={() => irA(seccion)} aria-label={`Editar ${titulo}`}>Editar</Button></div>
      {children}
    </Card>
  );
}
export function SeccionRevisar({ f, errores, avisos, irA, children }: { f: FormEmergencia; errores: Errores; avisos: AvisoParte[]; irA: (s: Seccion, campo?: Campo) => void; children?: ReactNode }) {
  const faltantes = (Object.keys(CAMPOS) as Campo[]).filter((c) => errores[c]);
  const activas = MAQUINAS.filter((m) => f.unidades[m].activa);
  const concurrentes = maquinasConcurrentes(f);
  const total = totalAsistentes(f);
  const presel = usePreseleccionados(f).pendientes;
  const v = (s: string) => s.trim() || '—';
  return (
    <>
      {faltantes.length > 0 ? (
        <div id="em-faltantes" role="alert" tabIndex={-1} className="flex flex-col gap-2.5 rounded-[14px] border border-rojo-600/50 bg-peligro-soft p-3.5 outline-none">
          <div className="flex items-start gap-2.5 text-peligro"><CircleAlert size={20} strokeWidth={TRAZO} className="mt-px shrink-0" /><div><b className="block">{faltantes.length === 1 ? 'Falta 1 dato para enviar el parte' : `Faltan ${faltantes.length} datos para enviar el parte`}</b><span className="text-[13px]">Toca cada uno para ir a completarlo.</span></div></div>
          {SECCIONES.filter((s) => faltantes.some((c) => CAMPOS[c].seccion === s.id)).map((s) => (
            <div key={s.id} className="overflow-hidden rounded-xl border border-linea bg-surf">
              <div className="eyebrow border-b border-linea px-3 py-1.5">{s.titulo}</div>
              {faltantes.filter((c) => CAMPOS[c].seccion === s.id).map((c) => (
                <button key={c} type="button" onClick={() => irA(s.id, c)} className="flex min-h-11 w-full items-center gap-2 border-b border-linea px-3 py-2 text-left last:border-b-0 hover:bg-surf2">
                  <span className="min-w-0 flex-1"><b className="block text-[13.5px]">{CAMPOS[c].etiqueta}</b><span className="text-[12.5px] text-tinta2">{errores[c]}</span></span>
                  <span className="shrink-0 text-[13px] font-semibold text-pri">Completar</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : <Aviso tono="info" titulo="Todo listo para enviar">Revisa el resumen. Al enviar se guarda el parte y se genera el PDF oficial.</Aviso>}
      {avisos.length > 0 && (
        <section aria-label="Datos por revisar" className="overflow-hidden rounded-[14px] border border-aviso/40 bg-aviso-soft">
          <p className="px-3.5 pt-3 pb-2 text-[13.5px] text-aviso"><b className="block">{avisos.length === 1 ? 'Hay un dato que conviene revisar' : `Hay ${avisos.length} datos que conviene revisar`}</b>Si están bien, puedes enviar igual.</p>
          {avisos.map((a) => (
            <button key={a.id} type="button" data-aviso={a.id} onClick={() => irA(a.seccion, a.campo)} className="flex min-h-11 w-full items-center gap-2 border-t border-aviso/25 bg-surf px-3.5 py-2 text-left text-[13px]"><span className="min-w-0 flex-1">{a.texto}</span><span className="shrink-0 font-semibold text-pri">Revisar</span></button>
          ))}
        </section>
      )}
      {children}
      <Resumen titulo="Cuándo y mando" seccion="cuando" irA={irA}>
        <Kv filas={[
          ['Fecha', <span className="tabular-nums">{f.fecha ? fFecha(f.fecha) : '—'}</span>],
          ['Horario', <span className="tabular-nums">{v(f.horaInicio)} – {v(f.horaTermino)}</span>],
          ['Mando CBPM', v(f.mandoCBPM)],
          ['Mando de Compañía', f.mandoCompania ? `${f.mandoCompania.nombre} (${f.mandoCompania.clave})` : '—'],
        ]} />
      </Resumen>
      <Resumen titulo="Lugar y acto" seccion="lugar" irA={irA}>
        <Kv filas={[
          ['Tipo de acto', f.tipoActo.trim() ? <>{f.tipoActo.trim()}{nombreActo(f.tipoActo) && <span className="font-normal text-tinta2"> · {nombreActo(f.tipoActo)}</span>}</> : '—'],
          ['Dirección', [f.direccion.trim(), f.ciudad.trim()].filter(Boolean).join(', ') || '—'],
          ['Propietario y RUT', v(f.propietario)], ['Encargado y RUT', v(f.encargado)], ['Contacto', v(f.contacto)], ['Observaciones', v(f.obsAntecedentes)],
        ]} />
      </Resumen>
      <Resumen titulo="Material mayor" seccion="material" irA={irA}>
        {activas.length ? activas.map((m) => {
          const u = f.unidades[m];
          return (
            <div key={m} className="flex items-start gap-2.5">
              <span className="titulo grid h-[26px] w-[46px] shrink-0 place-items-center rounded-md text-[14px] text-white" style={{ background: colorMaquina(m) }}>{m}</span>
              <div className="min-w-0 flex-1 text-[13.5px]">
                <b className="block">{u.conductor ? `${u.conductor.nombre} (${u.conductor.clave})` : 'Sin conductor indicado'}</b>
                <span className="text-tinta2"><span className="tabular-nums">Km {v(u.kmSalida)} → {v(u.kmRegreso)}</span>{CON_BOMBA.includes(m) && (u.bomba ? ' · usó bomba interna' : ' · sin bomba interna')}</span>
                {u.material.length > 0 && <span className="block text-tinta2">Material menor: {textoMaterial(u.material)}</span>}
              </div>
            </div>
          );
        }) : <p className="text-[13.5px] text-tinta2">No se marcó material mayor de la Compañía.</p>}
        <Kv filas={[['Concurrentes', concurrentes.length ? concurrentes.join(', ') : '—'], ['Observaciones', v(f.obsMatMayor)]]} />
      </Resumen>
      <Resumen titulo={`Asistencia (${total})`} seccion="asistencia" irA={irA}>
        {total > 0 ? CATS_UI.filter((c) => f.asistentes[c].length).map((c) => (
          <div key={c}>
            <div className="eyebrow mb-1.5">{CATEGORIAS[c]} · {f.asistentes[c].length}</div>
            <div className="flex flex-wrap gap-1.5">{f.asistentes[c].map((p) => <PersonaChip key={p.clave} persona={p} cuartel={f.cuartel.includes(p.clave)} />)}</div>
          </div>
        )) : <p className="text-[13.5px] text-tinta2">Aún no hay asistentes marcados.</p>}
        {total > 0 && <p className="text-[12.5px] text-tinta3">{plural(total, 'persona', 'personas')} en total{totalCuartel(f) > 0 && ` · ${totalCuartel(f)} cubrieron cuartel`}.</p>}
        {presel.length > 0 && <p className="text-[12.5px] text-tinta3" data-resumen-preseleccion>{textoPreseleccionados(presel.length)}</p>}
      </Resumen>
    </>
  );
}
