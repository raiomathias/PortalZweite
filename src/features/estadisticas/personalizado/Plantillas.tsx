import { useDeferredValue, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, FilePlus2, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { PlantillaInforme } from '@/api/types';
import { Aviso, Buscador, Button, Field, IconButton, Input, Sheet, Spinner, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { useSesion } from '@/auth/sesion';
import { fFecha } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { opcionesPersona } from '@/lib/estadisticas';
import { esRelativo, leerDefinicion, paraPlantilla, textoPeriodo, type DefInforme, type Periodo } from '@/lib/informe/definicion';
import { PUNTOS_PARTIDA, SECCIONES_PLANTILLA, type PuntoPartida, type SeccionPlantilla } from '@/lib/informe/plantillas';
import { useEstadisticas } from '../contexto';
import { PeriodoInput } from '../Periodo';
import { ListaBuscable } from './Campos';
import type { InformeEnCurso } from './estado';
import { Miniatura } from './Vista';

const CLAVE = ['informe-plantillas'];
const usePlantillas = (activa = true) => useQuery({ queryKey: CLAVE, queryFn: async () => (await api.pdInformePlantillas()) ?? [], staleTime: 60_000, retry: false, enabled: activa });
const sinConexion = (e: unknown) => (e as { code?: string } | null)?.code === 'RED';

/** Abre una plantilla o un punto de partida; si se perdería trabajo, pregunta antes. */
export function useAbrir(i: InformeEnCurso) {
  const { datos } = useEstadisticas(), confirmar = useConfirmar(), toast = useToast();
  const seguro = async () => !i.sucio || confirmar({ titulo: '¿Reemplazar lo que llevas armado?', texto: 'El informe actual tiene cambios que no están guardados en una plantilla.', accion: 'Reemplazar' });
  return {
    blanco: async () => { if (!(await seguro())) return false; i.descartar(); return true; },
    listo: async (d: DefInforme) => { if (!(await seguro())) return false; i.abrir(d, null); return true; },
    /** Con `periodo`, se abre con esas fechas en vez de las que tiene guardadas. */
    plantilla: async (p: PlantillaInforme, periodo: Periodo | null) => {
      const l = leerDefinicion(p.config, datos);
      if (!l) { toast.error('Esta plantilla no se puede leer.'); return false; }
      if (!(await seguro())) return false;
      i.abrir(periodo ? { ...l.def, periodo } : l.def, { id: p.id, nombre: p.nombre }, l.avisos); return true;
    },
  };
}
function SinPlantillas({ error, reintentar, cargando }: { error: unknown; reintentar: () => void; cargando: boolean }) {
  return (
    <Aviso tono="aviso" titulo={sinConexion(error) ? 'Sin conexión' : 'Las plantillas guardadas no están disponibles'}>
      {sinConexion(error) ? 'No se pudieron cargar.' : 'El servidor todavía no las tiene activadas.'} Igual puedes armar, ver y descargar informes; lo que llevas queda guardado en este equipo.
      <Button variante="fantasma" tam="sm" className="mt-1 -ml-2.5 max-lg:h-11" onClick={reintentar} cargando={cargando}>Reintentar</Button>
    </Aviso>
  );
}

function Guardar({ i, onListo }: { i: InformeEnCurso; onListo: () => void }) {
  const q = usePlantillas(), qc = useQueryClient(), toast = useToast(), id = useId();
  const actual = i.plantilla ? q.data?.find((p) => p.id === i.plantilla!.id) : undefined;
  const [nombre, setNombre] = useState(i.plantilla?.nombre ?? i.def.titulo);
  useEffect(() => { setNombre(i.plantilla?.nombre ?? i.def.titulo); }, [i.plantilla?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMutation({
    mutationFn: (como: number | null) => api.pdInformePlantillaGuardar(como, nombre.trim(), paraPlantilla(i.def)),
    onSuccess: (r) => { i.guardada({ id: r.id, nombre: nombre.trim() }); toast.ok(`Plantilla «${nombre.trim()}» guardada.`); void qc.invalidateQueries({ queryKey: CLAVE }); onListo(); },
  });
  if (q.isPending) return <p className="flex items-center gap-2 text-[13px] text-tinta2"><Spinner />Cargando plantillas</p>;
  if (q.isError) return <SinPlantillas error={q.error} reintentar={() => void q.refetch()} cargando={q.isFetching} />;
  const n = nombre.trim(), igual = !!actual && n.toLowerCase() === actual.nombre.toLowerCase(), error = m.error ? (m.error instanceof Error ? m.error.message : String(m.error)) : null;
  return (
    <form className="flex flex-col gap-2.5" onSubmit={(e) => { e.preventDefault(); if (n && !(actual && !actual.editable && igual)) m.mutate(actual?.editable ? actual.id : null); }}>
      <Field etiqueta="Nombre de la plantilla" htmlFor={id} error={error} ayuda="La podrán usar todos quienes tienen acceso a Estadísticas. Guarda lo que elegiste, no los resultados."><Input id={id} value={nombre} maxLength={80} invalido={!!error} onChange={(e) => { setNombre(e.target.value); m.reset(); }} /></Field>
      <p className="text-[13px]"><span className="text-tinta2">Período: </span>{textoPeriodo(i.def.periodo)}<span className="text-tinta2">{esRelativo(i.def.periodo) ? ', se actualiza solo cada vez.' : '. Al abrirla se pueden elegir otras fechas.'}</span></p>
      <div className="flex flex-wrap gap-2">
        {actual?.editable && <Button type="submit" tam="sm" className="max-lg:h-11" disabled={!n} cargando={m.isPending && m.variables != null}>Guardar cambios</Button>}
        {actual ? <Button variante={actual.editable ? 'secundario' : 'primario'} tam="sm" className="max-lg:h-11" disabled={!n || igual} cargando={m.isPending && m.variables == null} onClick={() => m.mutate(null)}>Guardar como copia</Button>
          : <Button type="submit" tam="sm" className="max-lg:h-11" disabled={!n} cargando={m.isPending}>Guardar plantilla</Button>}
      </div>
      {actual && igual && <p className="text-[12.5px] text-tinta2">{actual.editable ? 'Para guardar una copia, cambia el nombre.' : `La creó ${actual.autor_nombre}: solo puedes guardar una copia con otro nombre.`}</p>}
    </form>
  );
}
export function HojaGuardar({ i, abierta, onCerrar }: { i: InformeEnCurso; abierta: boolean; onCerrar: () => void }) {
  return <Sheet abierto={abierta} onCerrar={onCerrar} titulo="Guardar como plantilla" descripcion="Para repetir este informe otro mes sin volver a elegir todo."><Guardar i={i} onListo={onCerrar} /></Sheet>;
}

// ───────── Galería ─────────
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
type Filtro = 'todas' | 'guardadas' | SeccionPlantilla;
const REJILLA = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-3';

function Tarjeta({ nombre, texto, pie, etiqueta, def, onAbrir, accion }: { nombre: string; texto: string; pie: string; etiqueta?: string; def: DefInforme | null; onAbrir: () => void; accion?: ReactNode }) {
  return (
    <li className="relative">
      <button type="button" aria-label={etiqueta} onClick={onAbrir} className="group flex h-full w-full items-center gap-3.5 rounded-[14px] border border-linea bg-surf p-3 text-left transition-colors hover:border-pri sm:flex-col sm:items-stretch sm:gap-2.5">
        {def ? <Miniatura def={def} /> : <span aria-hidden className="h-[92px] w-[92px] shrink-0 rounded-[8px] border border-linea bg-surf2 sm:h-[170px] sm:w-full" />}
        <span className={cn('flex min-w-0 flex-1 flex-col', !!accion && 'max-sm:pr-9')}>
          <span className={cn('text-[15px] leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-pri', !!accion && 'sm:pr-9')}>{nombre}</span>
          <span className="text-[13px] leading-snug text-tinta2">{texto}</span>
          <span className="mt-auto pt-1.5 text-[12.5px] font-medium text-pri-ink">{pie}</span>
        </span>
      </button>
      {accion && <div className="absolute right-1.5 max-sm:top-1.5 sm:top-[184px]">{accion}</div>}
    </li>
  );
}

/** Primera pantalla: las plantillas por sección, con las fechas que se elijan arriba y los datos reales en cada miniatura. */
export function Galeria({ i, fecha, setFecha, onAbierta, volver }: { i: InformeEnCurso; fecha: Periodo | null; setFecha: (p: Periodo | null) => void; onAbierta: () => void; /** Hay un informe a medio armar. */ volver?: () => void }) {
  const { datos, op } = useEstadisticas(), { datos: sesion } = useSesion(), q = usePlantillas(), abrir = useAbrir(i), confirmar = useConfirmar(), toast = useToast(), qc = useQueryClient(), idFecha = useId();
  const [busca, setBusca] = useState(''), [filtro, setFiltro] = useState<Filtro>('todas'), [pide, setPide] = useState<PuntoPartida | null>(null), [quienes, setQuienes] = useState<string[]>([]);
  const f = useDeferredValue(fecha), yo = sesion?.sesion.usuario ?? '';
  // Las que piden personas se muestran con la última consultada o con quien está usando el portal.
  const muestra = useMemo(() => [op.persona, yo, ...Object.keys(datos.P)].filter((c, k, l) => c && datos.P[c] && l.indexOf(c) === k).slice(0, 3), [datos, op.persona, yo]);
  const listas = useMemo(() => PUNTOS_PARTIDA.map((p) => ({ p, def: p.crear(f, p.pide === 'una' ? muestra.slice(0, 1) : muestra) })), [f, muestra]);
  const guardadas = useMemo(() => (q.data ?? []).map((p) => { const d = leerDefinicion(p.config, datos)?.def ?? null; return { p, def: d && f ? { ...d, periodo: f } : d }; }), [q.data, datos, f]);
  const borrar = useMutation({ mutationFn: (p: PlantillaInforme) => api.pdInformePlantillaEliminar(p.id), onSuccess: (_, p) => { toast.ok(`Plantilla «${p.nombre}» eliminada.`); if (i.plantilla?.id === p.id) i.guardada(null); void qc.invalidateQueries({ queryKey: CLAVE }); }, onError: (e) => toast.error(e instanceof Error ? e.message : 'No se pudo eliminar.') });

  const t = norm(busca.trim()), va = (...x: string[]) => !t || t.split(/\s+/).every((w) => norm(x.join(' ')).includes(w)), ve = (x: Filtro) => filtro === 'todas' || filtro === x;
  const vg = ve('guardadas') ? guardadas.filter(({ p }) => va(p.nombre, p.autor_nombre)) : [];
  const vs = SECCIONES_PLANTILLA.map((s) => ({ ...s, l: ve(s.id) ? listas.filter(({ p }) => p.seccion === s.id && va(p.nombre, p.texto, s.texto)) : [] })).filter((s) => s.l.length);
  const listo = async (d: DefInforme) => { if (await abrir.listo(d)) onAbierta(); };
  const chip = (id: Filtro, texto: string, n: number) => <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-[13.5px] lg:min-h-9', filtro === id ? 'border-boton bg-boton font-semibold text-white' : 'border-linea bg-surf hover:border-pri hover:text-pri')}>{texto}<span className={cn('text-[12px] tabular-nums', filtro === id ? 'text-white/85' : 'text-tinta2')}>{n}</span></button>;
  const titulo = 'titulo text-[20px] leading-tight';
  // Si aún no hay guardadas, la explicación va al final para no tapar las listas.
  const vacias = q.isSuccess && !guardadas.length, seccionGuardadas = ve('guardadas') && (vg.length > 0 || !t) && (
        <section aria-label="Guardadas" className="flex flex-col gap-3">
          <h3 className={titulo}>Guardadas por la Compañía</h3>
          {q.isPending ? <p className="flex items-center gap-2 text-[13px] text-tinta2"><Spinner />Cargando plantillas</p>
            : q.isError ? <SinPlantillas error={q.error} reintentar={() => void q.refetch()} cargando={q.isFetching} />
            : !vg.length ? <p className="text-[13.5px] text-tinta2">Aún no hay. Abre cualquiera, cámbiala a tu gusto y toca «Guardar plantilla».</p>
            : <ul className={REJILLA} aria-label="Plantillas guardadas">{vg.map(({ p, def }) => (
              <Tarjeta key={p.id} nombre={p.nombre} texto={`${p.autor_nombre} · ${fFecha(p.actualizado_en)}`} pie={def ? textoPeriodo(def.periodo) : ''} etiqueta={`Abrir la plantilla ${p.nombre}`} def={def} onAbrir={async () => { if (await abrir.plantilla(p, fecha)) onAbierta(); }}
                accion={p.editable ? <IconButton etiqueta={`Eliminar la plantilla ${p.nombre}`} disabled={borrar.isPending} onClick={async () => { if (await confirmar({ titulo: `¿Eliminar «${p.nombre}»?`, texto: 'Dejará de estar disponible para todos.', accion: 'Eliminar', destructivo: true })) borrar.mutate(p); }}><Trash2 size={17} strokeWidth={TRAZO} aria-hidden /></IconButton> : undefined} />))}</ul>}
        </section>
      );
  return (
    <div className="flex flex-col gap-5">
      {volver && <button type="button" onClick={volver} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-pri bg-pri-soft px-4 py-2 text-left text-pri-ink"><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">Seguir con el informe que estás armando</span><span className="block truncate text-[13px]">{i.plantilla?.nombre ?? (i.def.titulo.trim() || 'Informe sin título')}</span></span><ArrowRight size={18} strokeWidth={TRAZO} aria-hidden /></button>}
      <div className="grid items-end gap-3 rounded-[14px] border border-linea bg-surf p-3.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Field etiqueta="Fechas del informe" htmlFor={idFecha}><PeriodoInput id={idFecha} etiqueta="Fechas del informe" valor={fecha} onCambio={setFecha} textoNulo="Las de cada plantilla" extras={[{ valor: null, texto: 'Las de cada plantilla', detalle: 'El período que se ve en cada tarjeta' }]} /></Field>
        <Field etiqueta="Buscar" htmlFor={idFecha + 'q'}><Buscador id={idFecha + 'q'} value={busca} onChange={setBusca} etiqueta="Buscar plantilla" placeholder="Guardias, conductores, horas…" /></Field>
        <Button variante="secundario" className="sm:max-lg:col-span-2" icono={<FilePlus2 size={18} strokeWidth={TRAZO} />} onClick={async () => { if (await abrir.blanco()) { if (fecha) i.cambiar({ periodo: fecha }); onAbierta(); } }}>Hoja en blanco</Button>
      </div>
      <div role="group" aria-label="Sección" className="flex flex-wrap gap-1.5">{chip('todas', 'Todas', listas.length + guardadas.length)}{chip('guardadas', 'Guardadas', guardadas.length)}{SECCIONES_PLANTILLA.map((s) => chip(s.id, s.corto, listas.filter((x) => x.p.seccion === s.id).length))}</div>

      {vacias ? null : seccionGuardadas}
      {vs.map((s) => (
        <section key={s.id} aria-label={s.texto} className="flex flex-col gap-3">
          <h3 className={titulo}>{s.texto}</h3>
          <ul className={REJILLA}>{s.l.map(({ p, def }) => <Tarjeta key={p.id} nombre={p.nombre} texto={p.texto} pie={textoPeriodo(def.periodo)} def={def} onAbrir={() => { if (p.pide) { setQuienes(op.persona && datos.P[op.persona] ? [op.persona] : []); setPide(p); } else void listo(p.crear(fecha)); }} />)}</ul>
        </section>
      ))}
      {vacias ? seccionGuardadas : null}
      {t && !vg.length && !vs.length && <p className="text-[14px] text-tinta2">Ninguna plantilla coincide con «{busca.trim()}».</p>}

      <Sheet abierto={!!pide} onCerrar={() => setPide(null)} titulo={pide?.nombre ?? ''} descripcion={pide?.pide === 'varias' ? 'Elige dos o más personas.' : 'Elige a la persona.'}
        pie={<Button disabled={quienes.length < (pide?.pide === 'varias' ? 2 : 1)} onClick={async () => { const p = pide!; setPide(null); await listo(p.crear(fecha, quienes)); }}>Abrir informe</Button>}>
        <ListaBuscable etiqueta={pide?.pide === 'varias' ? 'Personas' : 'Persona'} items={opcionesPersona(datos)} valor={quienes} onCambio={setQuienes} buscar="Buscar por nombre o clave" una={pide?.pide === 'una'} />
      </Sheet>
    </div>
  );
}
