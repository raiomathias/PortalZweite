import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { Persona, Preseleccion } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import {
  Aviso, Badge, Button, Card, EmptyState, ErrorState, FechaInput, Field, HoraInput, IconButton, Input, ListaSkeleton, PersonaChip, PersonasMulti,
  Segmented, Sheet, Switch, TRAZO, useConfirmar, useToast,
} from '@/components/ui';
import { useProteccionSalida } from '@/lib/useProteccionSalida';
import { fFecha, fFechaHora, hoyISO } from '@/lib/fechas';
import { nombreCorto, plural } from '@/lib/formato';
import { configVacia, resumenConfig, sincronizarDias, tramosDe, validarConfig, type ConfigPreseleccion, type ModoPreseleccion } from '@/lib/preseleccion';
import { msgError } from './comunes';

const DIA_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const diaSemana = (iso: string) => DIA_SEMANA[new Date(iso + 'T12:00:00Z').getUTCDay()];

/** Preselección de asistencia: quienes estaban en capacitación u otra actividad reciben lista (cubriendo cuartel) en los partes de ese horario. */
export default function PreseleccionesPage() {
  const [ver, setVer] = useState<'proximas' | 'todas'>('proximas');
  const hoy = hoyISO();
  const q = useQuery({ queryKey: ['preselecciones', ver], queryFn: () => api.pdPreseleccionesListar(ver === 'proximas' ? hoy : null, null) });
  const [editar, setEditar] = useState<Preseleccion | 'nueva' | null>(null);
  const lista = Array.isArray(q.data) ? q.data : [];
  const nueva = <Button tam="sm" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => setEditar('nueva')}>Nueva preselección</Button>;
  return (
    <>
      <Titulo accion={nueva} detalle="Las personas preseleccionadas reciben lista en todo parte cuyo horario se cruce con el de la actividad, marcadas como «cubrió cuartel». También en los partes ya creados.">
        Preselecciones
      </Titulo>
      <Segmented etiqueta="Qué mostrar" valor={ver} onCambio={setVer} opciones={[{ valor: 'proximas', texto: 'Vigentes y próximas' }, { valor: 'todas', texto: 'Todas' }]} className="self-start" />
      {q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar las preselecciones" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="No hay preselecciones" texto={ver === 'proximas' ? 'No hay actividades vigentes ni próximas. Revisa «Todas» para ver las anteriores.' : 'Crea una con «Nueva preselección».'} accion={nueva} />
        : <div className="grid gap-3 lg:grid-cols-2">{lista.map((p) => <TarjetaPreseleccion key={p.id} p={p} onEditar={() => setEditar(p)} />)}</div>}
      <EditorPreseleccion objetivo={editar} onCerrar={() => setEditar(null)} />
    </>
  );
}

function TarjetaPreseleccion({ p, onEditar }: { p: Preseleccion; onEditar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [borrando, setBorrando] = useState(false);
  const borrar = async () => {
    const ok = await confirmar({ titulo: 'Borrar preselección', destructivo: true, accion: 'Borrar',
      texto: `«${p.motivo}». ${p.partes ? `Las personas saldrán de ${plural(p.partes, 'parte', 'partes')} donde tienen lista por esta preselección.` : 'Todavía no hay partes afectados.'}` });
    if (!ok) return;
    setBorrando(true);
    try { await api.pdPreseleccionEliminar(p.id); toast.ok('Preselección borrada.'); await qc.invalidateQueries({ queryKey: ['preselecciones'] }); }
    catch (e) { toast.error('No se pudo borrar: ' + msgError(e)); }
    finally { setBorrando(false); }
  };
  const vis = p.personas.slice(0, 8);
  return (
    <Card className="flex flex-col gap-2.5" data-preseleccion={p.id}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <b className="block text-[15.5px]">{p.motivo}</b>
          <span className="flex items-center gap-1.5 text-[12.5px] text-tinta2"><CalendarClock size={14} strokeWidth={TRAZO} />{resumenConfig(p.config as Partial<ConfigPreseleccion>, p.tramos)}</span>
        </div>
        {p.puede_editar && <>
          <IconButton etiqueta={`Editar ${p.motivo}`} className="text-pri" onClick={onEditar}><Pencil size={18} strokeWidth={TRAZO} /></IconButton>
          <IconButton etiqueta={`Borrar ${p.motivo}`} className="text-peligro" disabled={borrando} onClick={() => void borrar()}><Trash2 size={18} strokeWidth={TRAZO} /></IconButton>
        </>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {vis.map((x) => <PersonaChip key={x.clave} persona={x} />)}
        {p.personas.length > vis.length && <Badge>y {p.personas.length - vis.length} más</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-tinta3">
        <span>{plural(p.personas.length, 'persona', 'personas')}</span>
        <span>{p.partes ? `Lista en ${plural(p.partes, 'parte', 'partes')}` : 'Sin partes todavía'}</span>
        <span>Creada por {p.creado_nombre ? nombreCorto(p.creado_nombre) : p.creado_por} · {fFechaHora(p.creado_en)}</span>
      </div>
    </Card>
  );
}

interface Form { motivo: string; personas: string[]; c: ConfigPreseleccion }

function EditorPreseleccion({ objetivo, onCerrar }: { objetivo: Preseleccion | 'nueva' | null; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { dir, porClave } = useDirectorio();
  const [f, setF] = useState<Form>({ motivo: '', personas: [], c: configVacia(hoyISO()) });
  const [elegir, setElegir] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const editando = objetivo && objetivo !== 'nueva' ? objetivo : null;
  const confirmar = useConfirmar();
  const inicial = useRef('');
  const abrir = (x: Form) => { inicial.current = JSON.stringify(x); setF(x); };
  const sucio = !!objetivo && !!inicial.current && JSON.stringify(f) !== inicial.current;
  const descartar = () => confirmar({ titulo: '¿Salir sin guardar?', texto: 'Los cambios que hiciste en esta preselección se perderán.', accion: 'Salir sin guardar', cancelar: 'Seguir editando', destructivo: true });
  useProteccionSalida(sucio && !guardando, descartar, onCerrar);
  const cerrar = async () => { if (!guardando && (!sucio || (await descartar()))) onCerrar(); };

  useEffect(() => {
    if (!objetivo) { inicial.current = ''; return; }
    setErr(null);
    if (objetivo === 'nueva') { abrir({ motivo: '', personas: [], c: configVacia(hoyISO()) }); return; }
    const c = { ...configVacia(hoyISO()), ...(objetivo.config as Partial<ConfigPreseleccion>) };
    // Sin configuración guardada (no debería pasar): se abre como bloque continuo con su primer y último tramo.
    if (!(objetivo.config as Partial<ConfigPreseleccion>)?.modo && objetivo.tramos.length) {
      const a = objetivo.tramos[0].inicio, b = objetivo.tramos[objetivo.tramos.length - 1].fin;
      Object.assign(c, { modo: 'bloque', desde: a.slice(0, 10), hi: a.slice(11), hasta: b.slice(0, 10), ht: b.slice(11) });
    }
    abrir({ motivo: objetivo.motivo, personas: objetivo.personas.map((p) => p.clave), c });
  }, [objetivo]); // eslint-disable-line react-hooks/exhaustive-deps

  const setC = (cambio: Partial<ConfigPreseleccion>) => setF((x) => {
    const c = { ...x.c, ...cambio };
    // El horario común se copia a los días que no se editaron por separado.
    if ('hi' in cambio) c.dias = c.dias.map((d) => (d.hi === x.c.hi ? { ...d, hi: c.hi } : d));
    if ('ht' in cambio) c.dias = c.dias.map((d) => (d.ht === x.c.ht ? { ...d, ht: c.ht } : d));
    if (c.modo === 'franja' && ('desde' in cambio || 'hasta' in cambio || 'modo' in cambio)) c.dias = sincronizarDias(c);
    return { ...x, c };
  });
  const setDia = (fecha: string, cambio: Partial<ConfigPreseleccion['dias'][number]>) =>
    setF((x) => ({ ...x, c: { ...x.c, dias: x.c.dias.map((d) => (d.fecha === fecha ? { ...d, ...cambio } : d)) } }));
  const aplicarATodos = () => setF((x) => ({ ...x, c: { ...x.c, dias: x.c.dias.map((d) => ({ ...d, hi: x.c.hi, ht: x.c.ht })) } }));

  const persona = (c: string): Persona => porClave.get(c) ?? { clave: c, nombre: c };
  const ordenadas = useMemo(() => f.personas.slice().sort((a, b) => persona(a).nombre.localeCompare(persona(b).nombre, 'es')), [f.personas, porClave]); // eslint-disable-line react-hooks/exhaustive-deps
  const directorio = useMemo(() => dir.todos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [dir]);

  const guardar = async () => {
    const e = !f.motivo.trim() ? 'Escribe el motivo (por ejemplo, la capacitación).' : !f.personas.length ? 'Elige al menos una persona.' : validarConfig(f.c);
    setErr(e);
    if (e) return;
    setGuardando(true);
    try {
      const r = await api.pdPreseleccionGuardar({ id: editando?.id, motivo: f.motivo.trim(), config: { ...f.c }, personas: f.personas, tramos: tramosDe(f.c) });
      toast.ok(r?.partes ? `Preselección guardada. Lista en ${plural(r.partes, 'parte', 'partes')}.` : 'Preselección guardada.');
      await qc.invalidateQueries({ queryKey: ['preselecciones'] });
      onCerrar();
    } catch (ex) { setErr('No se pudo guardar: ' + msgError(ex)); }
    finally { setGuardando(false); }
  };

  const c = f.c;
  return (
    <Sheet abierto={!!objetivo} onCerrar={() => void cerrar()} ancho="lg" titulo={editando ? 'Editar preselección' : 'Nueva preselección'}
      descripcion="Las personas elegidas recibirán lista, cubriendo cuartel, en todo parte cuyo horario se cruce con este."
      pie={<div className="flex gap-2"><Button variante="secundario" className="flex-1" onClick={() => void cerrar()}>Cancelar</Button><Button className="flex-1" cargando={guardando} onClick={() => void guardar()}>Guardar</Button></div>}>
      <div className="flex flex-col gap-4">
        <Field etiqueta="Motivo" htmlFor="ps-motivo"><Input id="ps-motivo" value={f.motivo} maxLength={160} placeholder="Ej.: Capacitación de rescate vehicular" onChange={(e) => setF((x) => ({ ...x, motivo: e.target.value }))} /></Field>

        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-tinta2">Personas · {f.personas.length}</div>
          <div className="flex flex-wrap gap-1.5">
            {ordenadas.map((k) => <PersonaChip key={k} persona={persona(k)} onQuitar={() => setF((x) => ({ ...x, personas: x.personas.filter((y) => y !== k) }))} />)}
          </div>
          <Button tam="sm" variante="secundario" className="mt-2" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setElegir(true)}>Elegir personas</Button>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[13px] font-semibold text-tinta2">Cuándo</span>
          <Segmented<ModoPreseleccion> etiqueta="Tipo de horario" valor={c.modo} onCambio={(modo) => setC({ modo })} opciones={[
            { valor: 'dias', texto: 'Días completos' }, { valor: 'bloque', texto: 'Bloque continuo' }, { valor: 'franja', texto: 'Horario por día' }]} />
          <p className="text-[12.5px] text-tinta2">
            {c.modo === 'dias' ? 'Todo el día, desde la fecha de inicio hasta la de término (pueden ser la misma).'
              : c.modo === 'bloque' ? 'Un solo tramo sin cortes, por ejemplo del lunes 19:00 al miércoles 22:00.'
              : 'Un horario que se repite cada día del rango. Puedes cambiar el horario de un día o quitarlo.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field etiqueta={c.modo === 'bloque' ? 'Fecha de inicio' : 'Desde'} htmlFor="ps-desde"><FechaInput id="ps-desde" value={c.desde} onChange={(v) => setC({ desde: v, ...(c.hasta && v > c.hasta ? { hasta: v } : {}) })} /></Field>
            <Field etiqueta={c.modo === 'bloque' ? 'Fecha de término' : 'Hasta'} htmlFor="ps-hasta"><FechaInput id="ps-hasta" value={c.hasta} min={c.desde} onChange={(v) => setC({ hasta: v })} /></Field>
            {c.modo !== 'dias' && <>
              <Field etiqueta="Hora de inicio" htmlFor="ps-hi"><HoraInput id="ps-hi" value={c.hi} onChange={(v) => setC({ hi: v })} /></Field>
              <Field etiqueta="Hora de término" htmlFor="ps-ht" ayuda={c.modo === 'franja' ? 'Si es menor que la de inicio, termina al día siguiente.' : undefined}><HoraInput id="ps-ht" value={c.ht} onChange={(v) => setC({ ht: v })} /></Field>
            </>}
          </div>
          {c.modo === 'franja' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="eyebrow">Cada día · {c.dias.filter((d) => d.activo).length} de {c.dias.length}</span>
                <Button tam="sm" variante="fantasma" onClick={aplicarATodos}>Usar el horario de arriba en todos</Button>
              </div>
              {!c.dias.length ? <p className="text-[12.5px] text-tinta2">Elige un rango de fechas válido.</p> : (
                <div className="overflow-hidden rounded-[14px] border border-linea">
                  {c.dias.map((d) => (
                    <div key={d.fecha} className="flex items-center gap-2 border-b border-linea px-3 py-2 last:border-b-0" data-dia={d.fecha}>
                      <Switch activo={d.activo} onCambio={(v) => setDia(d.fecha, { activo: v })} etiqueta={`Incluir el ${fFecha(d.fecha)}`} />
                      <span className="w-[92px] shrink-0 text-[13px] tabular-nums"><span className="text-tinta3">{diaSemana(d.fecha)}</span> {fFecha(d.fecha).slice(0, 5)}</span>
                      <HoraInput aria-label={`Inicio del ${fFecha(d.fecha)}`} value={d.hi} disabled={!d.activo} className="h-10 w-[84px]" onChange={(v) => setDia(d.fecha, { hi: v })} />
                      <span className="text-tinta3">a</span>
                      <HoraInput aria-label={`Término del ${fFecha(d.fecha)}`} value={d.ht} disabled={!d.activo} className="h-10 w-[84px]" onChange={(v) => setDia(d.fecha, { ht: v })} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {err && <Aviso tono="peligro">{err}</Aviso>}
      </div>
      <Sheet abierto={elegir} onCerrar={() => setElegir(false)} titulo="Elegir personas" descripcion="Marca a todas las personas que participan."
        pie={<Button className="w-full" onClick={() => setElegir(false)}>Listo · {plural(f.personas.length, 'persona', 'personas')}</Button>}>
        <PersonasMulti grupos={[{ titulo: 'Directorio', personas: directorio }]} seleccion={f.personas} porGrupo={400}
          onAlternar={(p) => setF((x) => ({ ...x, personas: x.personas.includes(p.clave) ? x.personas.filter((y) => y !== p.clave) : [...x.personas, p.clave] }))} />
      </Sheet>
    </Sheet>
  );
}
