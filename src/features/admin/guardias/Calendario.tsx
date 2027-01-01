import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { DropdownMenu } from 'radix-ui';
import { ArrowLeft, CalendarClock, ChevronLeft, ChevronRight, ImageDown, ListChecks, Moon, Pencil, Plus, Printer, RefreshCw, SlidersHorizontal, Sun, Users } from 'lucide-react';
import * as api from '@/api';
import type { Guardia, TurnoDia, TurnoSemanal } from '@/api/types';
import {
  Aviso, Badge, Button, Card, EmptyState, ErrorState, FechaInput, Field, IconButton, Segmented, Select, Sheet, Skeleton, TRAZO, useConfirmar, useToast,
} from '@/components/ui';
import { useProteccionSalida } from '@/lib/useProteccionSalida';
import { DetalleGuardia } from '../DetalleGuardia';
import { desdeGuardia, FormularioGuardia, type Tipo } from '@/features/guardia/FormularioGuardia';
import {
  celdasMes, coincide, DIAS_CORTOS, dias, enSemanas, fechaDe, FILTROS_CAL, hayFiltros, moverCursor, nombreCorto, opcionesFiltros, periodo, porFecha, resumir, tituloPeriodo, turnoDe, turnosDiaPorFecha, turnosEn,
  type FiltrosCal, type TipoGuardia, type VistaCal,
} from '@/lib/calendarioGuardias';
import { fFecha, fFechaLarga, hoyISO } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { diaLibre, semanaLibre } from '@/lib/porRevisar';
import { descargarBlob } from '@/features/estadisticas/Informe';
import { MenuMas } from '../comunes';
import { BandaTurno, PanelTurnos, type HojaTurnos } from './TurnosSemanales';
import { ChipTurnoDia, PanelTurnosDia, type HojaTurnosDia } from './TurnosDia';
import { imagenCalendario, nombreImagen } from './imagenCalendario';

/** Mes, filtros y vista (mes o semana) sobreviven al cambiar de sección. */
const memoria: { vista: 'mes' | 'semana'; cursor: string | null; f: FiltrosCal } = { vista: 'mes', cursor: null, f: FILTROS_CAL };

const COLOR: Record<TipoGuardia, { caja: string; sub: string; icono: string }> = {
  Diurna: { caja: 'border-dia-borde bg-dia text-dia-ink', sub: 'text-dia-sub', icono: 'text-dia-icono' },
  Nocturna: { caja: 'border-noche-borde bg-noche text-noche-ink', sub: 'text-noche-sub', icono: 'text-noche-icono' },
};
const Icono = ({ tipo, size = 14, className }: { tipo: TipoGuardia; size?: number; className?: string }) =>
  tipo === 'Nocturna' ? <Moon size={size} strokeWidth={TRAZO} aria-hidden className={className} /> : <Sun size={size} strokeWidth={TRAZO} aria-hidden className={className} />;
const etiqueta = (g: Guardia, jefe: string | null) => `Guardia ${g.tipo.toLowerCase()} del ${fFecha(fechaDe(g))}, jefe ${jefe ?? 'sin asignar'}`;
const tarjeta = 'block w-full min-w-0 cursor-pointer border text-left transition-[transform,box-shadow] duration-100 hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(11,42,82,.18)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pri motion-reduce:transition-none motion-reduce:hover:translate-y-0';
const pastilla = 'inline-flex min-h-[20px] items-center rounded-full bg-white/50 px-2 text-[11.5px] font-semibold whitespace-nowrap dark:bg-white/15';

interface PropsTarjeta { g: Guardia; tenue: boolean; onAbrir: (g: Guardia) => void }

/** Tarjeta compacta del mes: jefe y «presentes/total · emergencias». */
function TarjetaMini({ g, tenue, onAbrir }: PropsTarjeta) {
  const r = resumir(g), c = COLOR[g.tipo];
  return (
    <button type="button" onClick={() => onAbrir(g)} aria-label={etiqueta(g, r.jefe)} className={cn(tarjeta, 'rounded-lg px-[7px] py-[5px] text-[12px] leading-[1.3]', c.caja, tenue && 'opacity-25 grayscale-[.6]')}>
      <span className="flex min-w-0 items-center gap-1.5"><Icono tipo={g.tipo} size={13} className={cn('shrink-0', c.icono)} /><b className="truncate">{nombreCorto(r.jefe)}</b></span>
      <span className={cn('block truncate', c.sub)}>{r.presentes}/{r.total} pres. · {r.emergencias} emerg.</span>
    </button>
  );
}

/** Tarjeta grande de la semana. */
function TarjetaGrande({ g, tenue, onAbrir }: PropsTarjeta) {
  const r = resumir(g), c = COLOR[g.tipo];
  return (
    <button type="button" onClick={() => onAbrir(g)} aria-label={etiqueta(g, r.jefe)} className={cn(tarjeta, 'flex h-full flex-col items-start gap-1 rounded-[14px] p-3', c.caja, tenue && 'opacity-25 grayscale-[.6]')}>
      <span className={cn('text-[11px] font-bold tracking-wide uppercase', c.icono)}>{g.tipo} · v{g.version}</span>
      <span className={cn('text-[11px] font-semibold', c.sub)}>Jefe de guardia</span>
      <b className="text-[14.5px] leading-tight">{r.jefe ?? 'Sin jefe'}</b>
      <span className={cn('w-full truncate text-[12px]', c.sub)}>Conductor: {r.conductor ?? '—'}</span>
      <span className="my-0.5 flex flex-wrap gap-1">
        <span className={pastilla}>{r.presentes}/{r.total} presentes</span>
        <span className={pastilla}>{r.emergencias ? plural(r.emergencias, 'emergencia', 'emergencias') : 'Sin emergencias'}</span>
      </span>
      {r.alerta && <Badge tono="peligro">{r.alerta}</Badge>}
      <span className={cn('w-full truncate text-[12px]', c.sub)}>Reportó {nombreCorto(g.creado_por)}</span>
    </button>
  );
}

/** Fila de la lista (y de los resultados de búsqueda). */
function TarjetaFila({ g, onAbrir }: Omit<PropsTarjeta, 'tenue'>) {
  const r = resumir(g), c = COLOR[g.tipo];
  return (
    <button type="button" onClick={() => onAbrir(g)} aria-label={etiqueta(g, r.jefe)} className={cn(tarjeta, 'flex items-start gap-3 rounded-[14px] px-3.5 py-3', c.caja)}>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/50 dark:bg-white/15"><Icono tipo={g.tipo} size={22} className={c.icono} /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="flex flex-wrap items-center gap-1.5"><b className="text-[14.5px]">{g.tipo} · {r.jefe ?? 'Sin jefe'}</b><span className={pastilla}>v{g.version}</span></span>
        <span className={cn('truncate text-[12px]', c.sub)}>Conductor {r.conductor ?? '—'}</span>
        <span className="flex flex-wrap gap-1">
          <span className={pastilla}>{r.presentes}/{r.total} presentes</span>
          <span className={pastilla}>{r.emergencias ? plural(r.emergencias, 'emergencia', 'emergencias') : 'Sin emergencias'}</span>
        </span>
        <span className={cn('truncate text-[12px]', c.sub)}>Reportó {g.creado_por || '—'}</span>
        {r.alerta && <Badge tono="peligro" className="self-start">{r.alerta}</Badge>}
      </span>
    </button>
  );
}

const Vacia = ({ grande }: { grande?: boolean }) => (
  <div className={cn('border-[1.5px] border-dashed border-tinta3/60 text-tinta3', grande ? 'h-full rounded-xl p-3 text-[12.5px]' : 'rounded-lg px-[7px] py-[5px] text-[11.5px]')}>
    {grande ? 'Sin guardia nocturna registrada' : 'Sin nocturna'}
  </div>
);

/** Panel de una guardia: ficha completa y, con «Editar», el formulario de siempre (permite cambiar fecha y tipo). */
function PanelGuardia({ g, onCerrar, onRecargar }: { g: Guardia | null; onCerrar: () => void; onRecargar: () => void }) {
  const confirmar = useConfirmar();
  const esc = useEsEscritorio();
  const [editando, setEditando] = useState(false);
  const [destino, setDestino] = useState<{ fecha: string; tipo: Tipo }>({ fecha: '', tipo: 'Diurna' });
  const [reinicio, setReinicio] = useState(0);
  const [sucio, setSucio] = useState(false);
  const [ultima, setUltima] = useState<Guardia | null>(g);
  if (g && g !== ultima) setUltima(g);
  const m = g ?? ultima;
  const inicial = useMemo(() => (m ? desdeGuardia(m) : null), [m?.id, m?.version, reinicio]); // eslint-disable-line react-hooks/exhaustive-deps

  const empezar = () => { if (!m) return; setSucio(false); setDestino({ fecha: fechaDe(m), tipo: m.tipo }); setReinicio((n) => n + 1); setEditando(true); };
  const descartar = () => confirmar({ titulo: '¿Descartar los cambios?', texto: 'Hay cambios sin guardar en esta guardia.', accion: 'Descartar', cancelar: 'Seguir editando', destructivo: true });
  useProteccionSalida(!!g && editando && sucio, descartar, () => { setSucio(false); setEditando(false); });
  const salir = async (cerrar: boolean) => {
    if (editando && sucio && !(await descartar())) return;
    setSucio(false); setEditando(false);
    if (cerrar) onCerrar();
  };
  const movida = !!m && (destino.fecha !== fechaDe(m) || destino.tipo !== m.tipo);

  return (
    <Sheet abierto={!!g} onCerrar={() => void salir(true)} lateral ancho="lg" completa={editando}
      titulo={m ? `Guardia ${m.tipo.toLowerCase()} · ${fFechaLarga(fechaDe(m))}` : 'Guardia'} descripcion={m ? `${m.uid} · v${m.version} · reportó ${m.creado_por || '—'}` : undefined}
      pie={!editando && m ? <Button icono={<Pencil size={17} strokeWidth={TRAZO} />} onClick={empezar}>Editar guardia</Button> : undefined}>
      {m && !editando && (
        <>
          <div className={cn('flex items-center gap-3 rounded-[14px] border px-3.5 py-3', COLOR[m.tipo].caja)}>
            <Icono tipo={m.tipo} size={22} className={COLOR[m.tipo].icono} />
            <span className="min-w-0 flex-1"><b className="block">{m.tipo === 'Nocturna' ? 'Guardia nocturna' : 'Guardia diurna'}</b>
              <span className={cn('text-[12.5px]', COLOR[m.tipo].sub)}>{(() => { const r = resumir(m); return `${r.presentes}/${r.total} presentes · ${plural(r.emergencias, 'emergencia', 'emergencias')}${r.alerta ? ' · ' + r.alerta : ''}`; })()}</span></span>
          </div>
          <DetalleGuardia g={m} />
        </>
      )}
      {m && editando && inicial && (
        <>
          <Button variante="fantasma" tam="sm" className="h-11 self-start" icono={<ArrowLeft size={16} strokeWidth={TRAZO} />} onClick={() => void salir(false)}>Volver al detalle</Button>
          <div className={cn('grid gap-3', esc ? 'grid-cols-2' : 'grid-cols-1')}>
            <Field etiqueta="Fecha" htmlFor="cal-fecha"><FechaInput id="cal-fecha" value={destino.fecha} onChange={(v) => { if (v && v !== destino.fecha) { setSucio(true); setDestino((d) => ({ ...d, fecha: v })); } }} /></Field>
            <div className="flex flex-col gap-[5px]">
              <span className="text-[13px] font-semibold text-tinta2">Tipo de guardia</span>
              <Segmented etiqueta="Tipo de guardia" valor={destino.tipo} onCambio={(t) => { setSucio(true); setDestino((d) => ({ ...d, tipo: t })); }} className="h-[46px]"
                opciones={[{ valor: 'Diurna', texto: 'Diurna', icono: <Sun size={16} strokeWidth={TRAZO} /> }, { valor: 'Nocturna', texto: 'Nocturna', icono: <Moon size={16} strokeWidth={TRAZO} /> }]} />
            </div>
          </div>
          {movida && <Aviso tono="info" titulo="Se moverá la guardia">Quedará como guardia {destino.tipo.toLowerCase()} del {fFecha(destino.fecha)}. Revisa las emergencias: las que ya estaban se mantienen aunque queden fuera de ese horario.</Aviso>}
          <FormularioGuardia key={`${m.id}|${reinicio}`} enPanel fecha={destino.fecha} tipo={destino.tipo} inicial={inicial.form} base={inicial.base}
            alEnsuciar={() => { setSucio(true); }} onRecargar={() => { onRecargar(); setEditando(false); }}
            guardar={(p) => api.pdAdminEditarGuardia(m.id, p)} onGuardado={() => { setSucio(false); setEditando(false); }} />
        </>
      )}
    </Sheet>
  );
}

/** Guardias del período en calendario (mes o semana) o, con `lista`, una bajo otra. Mismos filtros y acciones. */
export default function Calendario({ lista: enLista = false }: { lista?: boolean }) {
  const hoy = hoyISO();
  const nav = useNavigate();
  const [vistaCal, setVista0] = useState(memoria.vista);
  const vista: VistaCal = enLista ? 'lista' : vistaCal;
  const [cursor, setCursor0] = useState(memoria.cursor ?? hoy);
  const [fTodos, setF0] = useState<FiltrosCal>(memoria.f);
  // Las fechas solo filtran la lista: el calendario se recorre por mes o semana.
  const f = useMemo(() => (enLista ? fTodos : { ...fTodos, desde: '', hasta: '' }), [enLista, fTodos]);
  const [verFiltros, setVerFiltros] = useState(false);
  const setVista = (v: 'mes' | 'semana') => { memoria.vista = v; setVista0(v); };
  const setCursor = (c: string) => { memoria.cursor = c; setCursor0(c); };
  const setF = (n: FiltrosCal) => { memoria.f = n; setF0(n); };
  const set = <K extends keyof FiltrosCal>(k: K, v: FiltrosCal[K]) => setF({ ...fTodos, [k]: v });
  const [selId, setSelId] = useState<number | null>(null);

  const q = useQuery({ queryKey: ['admin', 'guardias', '', ''], queryFn: () => api.pdAdminGuardias(null, null), staleTime: 60_000 });
  const lista = useMemo(() => (Array.isArray(q.data) ? q.data : []), [q.data]);
  const indice = useMemo(() => porFecha(lista), [lista]);
  const opciones = useMemo(() => opcionesFiltros(lista), [lista]);
  const sel = selId == null ? null : lista.find((g) => g.id === selId) ?? null;
  const qt = useQuery({ queryKey: ['admin', 'turnos'], queryFn: () => api.pdAdminTurnos(null, null), staleTime: 60_000 });
  const turnos = useMemo(() => (Array.isArray(qt.data) ? qt.data : []), [qt.data]);
  const [hoja, setHoja] = useState<HojaTurnos>(null);
  const verTurno = (t: TurnoSemanal) => setHoja({ vista: 'ver', id: t.id });
  const qd = useQuery({ queryKey: ['admin', 'turnos-dia'], queryFn: () => api.pdAdminTurnosDia(null, null), staleTime: 60_000 });
  const turnosDia = useMemo(() => (Array.isArray(qd.data) ? qd.data : []), [qd.data]);
  const indiceDia = useMemo(() => turnosDiaPorFecha(turnosDia), [turnosDia]);
  const [hojaDia, setHojaDia] = useState<HojaTurnosDia>(null);
  const verTurnoDia = (t: TurnoDia) => setHojaDia({ vista: 'ver', id: t.id });

  const filtrando = hayFiltros(f), nFiltros = [f.jefe, f.rep, f.tipo, f.desde || f.hasta].filter(Boolean).length;
  const per = periodo(vista, cursor, f, hoy);
  const diasPer = dias(per.desde, per.hasta);
  const enPeriodo = diasPer.flatMap((d) => { const x = indice.get(d); return x ? [x.Diurna, x.Nocturna].filter((g): g is Guardia => !!g) : []; });
  const coinciden = enPeriodo.filter((g) => coincide(g, f));
  const sinNoche = diasPer.filter((d) => d <= hoy && !indice.get(d)?.Nocturna).length;
  const abrir = (g: Guardia) => setSelId(g.id);
  const tenue = (g: Guardia) => filtrando && !coincide(g, f);
  const conRango = vista === 'lista' && !!(f.desde || f.hasta);
  const toast = useToast();
  const lienzo = useRef<HTMLDivElement>(null);
  const [capturando, setCapturando] = useState(false);
  /** Descarga una imagen PNG de lo que se ve (mes, semana o lista), sin los botones de navegación. */
  const descargarImagen = async () => {
    if (!lienzo.current || capturando) return;
    setCapturando(true);
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      descargarBlob(await imagenCalendario(lienzo.current), nombreImagen(vista, per));
      toast.ok('Imagen descargada.');
    } catch {
      toast.error('No se pudo crear la imagen. Inténtalo de nuevo.');
    } finally { setCapturando(false); }
  };
  const actualizar = async () => {
    const r = await Promise.all([q.refetch(), qt.refetch(), qd.refetch()]);
    if (r.some((x) => x.isError)) toast.error('No se pudieron actualizar los datos.'); else toast.ok('Datos actualizados.');
  };
  // Se propone la semana que se está viendo; si es del pasado o ya tiene turno, la primera libre desde esta semana.
  const base = per.desde > hoy ? per.desde : hoy;
  const nuevoSemanal = (desde = semanaLibre(turnos, vista === 'semana' && per.hasta >= hoy ? per.desde : base)) => setHoja({ vista: 'editar', id: null, desde });
  /** Turno por día de esa fecha y tipo (respeta el filtro de tipo). */
  const turnoDia = (d: string, t: TipoGuardia) => (f.tipo && f.tipo !== t ? undefined : indiceDia.get(d)?.[t]);

  const diurnas = enPeriodo.filter((g) => g.tipo === 'Diurna').length;
  const resumen = filtrando ? `${coinciden.length} de ${plural(enPeriodo.length, 'guardia coincide', 'guardias coinciden')} con los filtros`
    : [plural(enPeriodo.length, 'guardia', 'guardias'), plural(diurnas, 'diurna', 'diurnas'), plural(enPeriodo.length - diurnas, 'nocturna', 'nocturnas'), ...(sinNoche ? [`${plural(sinNoche, 'noche', 'noches')} sin registro`] : [])].join(' · ');
  const op = 'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-[14px] font-medium outline-none data-[highlighted]:bg-surf2';

  return (
    <section aria-label={enLista ? 'Lista de guardias' : 'Calendario de guardias'} className="flex min-w-0 flex-col gap-3.5">
      {q.isPending ? <><Skeleton className="h-11 rounded-xl" /><Skeleton className="h-[520px] rounded-2xl" /></>
        : q.isError ? <Card><ErrorState titulo="No se pudieron cargar las guardias" error={q.error} onReintentar={() => void q.refetch()} /></Card>
        : (
          <>
            <div ref={lienzo} className={cn('flex min-w-0 flex-col gap-3', capturando && 'w-max min-w-full bg-fondo p-4 [&_.flex-wrap]:flex-nowrap [&_.overflow-x-auto]:overflow-visible')}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="titulo min-w-0 flex-1 basis-[180px] text-[24px] leading-tight" aria-live="polite">{tituloPeriodo(vista, per, conRango)}</h2>
              <div className="no-imprimir flex items-center gap-1" data-sin-imagen>
                <IconButton etiqueta={vista === 'semana' ? 'Semana anterior' : 'Mes anterior'} disabled={conRango} onClick={() => setCursor(moverCursor(vista, cursor, -1))}><ChevronLeft size={19} strokeWidth={TRAZO} /></IconButton>
                <Button variante="secundario" tam="sm" className="h-11 lg:h-9" disabled={conRango} onClick={() => setCursor(hoy)}>Hoy</Button>
                <IconButton etiqueta={vista === 'semana' ? 'Semana siguiente' : 'Mes siguiente'} disabled={conRango} onClick={() => setCursor(moverCursor(vista, cursor, 1))}><ChevronRight size={19} strokeWidth={TRAZO} /></IconButton>
              </div>
              {!enLista && <div className="no-imprimir" data-sin-imagen><Segmented etiqueta="Vista del calendario" valor={vistaCal} onCambio={setVista} className="w-[170px]" opciones={[{ valor: 'mes', texto: 'Mes' }, { valor: 'semana', texto: 'Semana' }]} /></div>}
              <div className="no-imprimir flex items-center gap-2 max-sm:w-full" data-sin-imagen>
                <Button variante="secundario" tam="sm" className="h-11 max-sm:flex-1 lg:h-9" aria-expanded={verFiltros} icono={<SlidersHorizontal size={16} strokeWidth={TRAZO} />} onClick={() => setVerFiltros((x) => !x)}>{nFiltros ? `Filtros (${nFiltros})` : 'Filtros'}</Button>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild><Button tam="sm" className="h-11 max-sm:flex-1 lg:h-9" disabled={!qt.isSuccess || !qd.isSuccess} icono={<Plus size={16} strokeWidth={TRAZO} />}>Asignar turno</Button></DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={10} className="z-50 min-w-[240px] rounded-[14px] border border-linea bg-surf p-1.5 sombra">
                      <DropdownMenu.Item className={op} onSelect={() => setTimeout(() => nuevoSemanal())}><Users size={18} strokeWidth={TRAZO} />Turno de la semana</DropdownMenu.Item>
                      <DropdownMenu.Item className={op} onSelect={() => setTimeout(() => setHojaDia({ vista: 'editar', id: null, fecha: diaLibre(turnosDia, base) }))}><CalendarClock size={18} strokeWidth={TRAZO} />Turno de un día</DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
                <MenuMas acciones={[
                  { texto: 'Todos los turnos', icono: <ListChecks size={18} strokeWidth={TRAZO} />, onSelect: () => nav('/admin/guardias/turnos') },
                  { texto: 'Descargar imagen', icono: <ImageDown size={18} strokeWidth={TRAZO} />, onSelect: () => void descargarImagen() },
                  { texto: 'Imprimir', icono: <Printer size={18} strokeWidth={TRAZO} />, onSelect: () => setTimeout(() => window.print(), 50) },
                  { texto: 'Actualizar', icono: <RefreshCw size={18} strokeWidth={TRAZO} />, onSelect: () => void actualizar() },
                ]} />
              </div>
            </div>
            {verFiltros && (
              <div data-sin-imagen className="no-imprimir">
                <Card className={cn('grid gap-3 sm:grid-cols-2 lg:items-end', enLista ? 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]' : 'lg:grid-cols-[repeat(2,minmax(0,1fr))_auto]')}>
                  <Field etiqueta="Jefe de guardia" htmlFor="cal-jefe">
                    <Select id="cal-jefe" value={f.jefe} onChange={(e) => set('jefe', e.target.value)}>
                      <option value="">Todos</option>{opciones.jefes.map((j) => <option key={j.clave} value={j.clave}>{j.nombre}</option>)}
                    </Select>
                  </Field>
                  <Field etiqueta="Reportante" htmlFor="cal-rep">
                    <Select id="cal-rep" value={f.rep} onChange={(e) => set('rep', e.target.value)}>
                      <option value="">Todos</option>{opciones.reportantes.map((r) => <option key={r} value={r}>{r}</option>)}
                    </Select>
                  </Field>
                  {enLista && <>
                    <Field etiqueta="Desde" htmlFor="cal-desde"><FechaInput id="cal-desde" value={f.desde} max={f.hasta || undefined} onChange={(v) => { if (v !== f.desde) set('desde', v); }} /></Field>
                    <Field etiqueta="Hasta" htmlFor="cal-hasta"><FechaInput id="cal-hasta" value={f.hasta} min={f.desde || undefined} onChange={(v) => { if (v !== f.hasta) set('hasta', v); }} /></Field>
                  </>}
                  <div className="flex flex-col gap-[5px] sm:col-span-2 lg:col-span-1">
                    <span className="text-[13px] font-semibold text-tinta2">Tipo</span>
                    <Segmented etiqueta="Tipo de guardia" valor={f.tipo || 'todas'} onCambio={(t) => set('tipo', t === 'todas' ? '' : t)}
                      opciones={[{ valor: 'todas', texto: 'Todas' }, { valor: 'Diurna', texto: 'Diurna', icono: <Sun size={15} strokeWidth={TRAZO} /> }, { valor: 'Nocturna', texto: 'Nocturna', icono: <Moon size={15} strokeWidth={TRAZO} /> }]} />
                  </div>
                  {filtrando && <Button variante="fantasma" tam="sm" className="h-11 justify-self-start sm:col-span-2 lg:col-span-full" onClick={() => setF(FILTROS_CAL)}>Limpiar filtros</Button>}
                </Card>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px] text-tinta2">
              <p className="min-w-0 flex-1 basis-[260px] text-[13px] tabular-nums" role="status">{resumen}</p>
              {!enLista && <div className="flex flex-wrap gap-3" aria-hidden>
                <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded border border-dia-borde bg-dia" />Diurna</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded border border-noche-borde bg-noche" />Nocturna</span>
                <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded border-[1.5px] border-dashed border-tinta3/60" />Noche sin registro</span>
              </div>}
            </div>
            {qt.isError && <Aviso tono="peligro" titulo="No se pudieron cargar los turnos semanales">{qt.error.message} <button type="button" className="font-semibold underline" onClick={() => void qt.refetch()}>Reintentar</button></Aviso>}
            {qd.isError && <Aviso tono="peligro" titulo="No se pudieron cargar los turnos por día">{qd.error.message} <button type="button" className="font-semibold underline" onClick={() => void qd.refetch()}>Reintentar</button></Aviso>}
            {conRango && <p className="-mt-2 text-[12.5px] text-tinta2">Mostrando el rango de fechas filtrado{per.hasta !== (f.hasta || hoy) && f.hasta ? ' (máximo un año)' : ''}. Limpia las fechas para volver a navegar por mes.</p>}

            {vista === 'mes' && (
              <div className="overflow-x-auto rounded-2xl border border-linea bg-surf">
                <div className="min-w-[820px]">
                  <div className="grid grid-cols-7 border-b border-linea bg-surf2">
                    {DIAS_CORTOS.map((d) => <div key={d} className="px-2.5 py-2 text-[12px] font-bold tracking-wide text-tinta2 uppercase">{d}</div>)}
                  </div>
                  {enSemanas(celdasMes(cursor)).map((sem) => {
                    const ts = turnosEn(turnos, sem[0].fecha, sem[6].fecha);
                    return (
                      <div key={sem[0].fecha} className="grid grid-cols-7">
                        {ts.length > 0 && <div className="col-span-7 flex flex-col gap-1 border-b border-linea bg-surf px-1.5 pt-1.5 pb-1">{ts.map((t) => <BandaTurno key={t.id} t={t} onAbrir={verTurno} />)}</div>}
                        {sem.map(({ fecha, dentro }, k) => {
                          const x = dentro ? indice.get(fecha) : undefined;
                          const esHoy = fecha === hoy;
                          return (
                            <div key={fecha} className={cn('flex min-h-[132px] min-w-0 flex-col gap-1 border-b border-linea p-1.5', k < 6 && 'border-r', !dentro ? 'bg-surf2/60' : fecha > hoy ? 'bg-fondo/50' : 'bg-surf')}>
                              <span className={cn('self-start text-[13px] font-semibold tabular-nums', esHoy ? 'grid h-[26px] min-w-[26px] place-items-center rounded-full bg-pri px-1 text-white dark:text-fondo' : 'px-1 py-0.5', !dentro && 'text-tinta3')}>{Number(fecha.slice(8))}</span>
                              {dentro && turnoDia(fecha, 'Diurna') && <ChipTurnoDia t={turnoDia(fecha, 'Diurna')!} onAbrir={verTurnoDia} />}
                              {x?.Diurna && <TarjetaMini g={x.Diurna} tenue={tenue(x.Diurna)} onAbrir={abrir} />}
                              {dentro && turnoDia(fecha, 'Nocturna') && <ChipTurnoDia t={turnoDia(fecha, 'Nocturna')!} onAbrir={verTurnoDia} />}
                              {x?.Nocturna ? <TarjetaMini g={x.Nocturna} tenue={tenue(x.Nocturna)} onAbrir={abrir} /> : dentro && fecha <= hoy && <Vacia />}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {vista === 'semana' && (() => {
              const ts = turnosEn(turnos, per.desde, per.hasta);
              return ts.length ? <div className="flex flex-col gap-1.5">{ts.map((t) => <BandaTurno key={t.id} t={t} onAbrir={verTurno} className="py-2.5 text-[13.5px]" />)}</div>
                : qt.isSuccess ? <p className="flex flex-wrap items-center gap-x-3 rounded-[10px] border border-dashed border-tinta3/60 px-3 py-1 text-[12.5px] text-tinta2">Sin turno asignado para esta semana.<button type="button" data-sin-imagen className="no-imprimir min-h-11 font-semibold text-pri hover:underline lg:min-h-8" onClick={() => nuevoSemanal(per.desde)}>Asignar</button></p> : null;
            })()}
            {vista === 'semana' && (
              <div className="overflow-x-auto rounded-2xl border border-linea bg-surf">
                <div className="grid min-w-[980px] grid-cols-[92px_repeat(7,minmax(0,1fr))]">
                  <div className="border-b border-linea bg-surf2" />
                  {diasPer.map((d, k) => (
                    <div key={d} className="border-b border-l border-linea bg-surf2 px-2.5 py-2">
                      <div className="text-[12px] font-bold tracking-wide text-tinta2 uppercase">{DIAS_CORTOS[k]}</div>
                      <div className={cn('titulo text-[22px] tabular-nums', d === hoy && 'text-pri')}>{Number(d.slice(8))}</div>
                    </div>
                  ))}
                  {(['Diurna', 'Nocturna'] as const).map((t) => (
                    <FilaSemana key={t} tipo={t} diasPer={diasPer} hoy={hoy} indice={indice} tenue={tenue} abrir={abrir} turnoDia={turnoDia} abrirTurno={verTurnoDia} />
                  ))}
                </div>
              </div>
            )}

            {vista === 'lista' && (() => {
              const grupos = diasPer.slice().reverse().map((d) => ({
                d, gs: [indice.get(d)?.Diurna, indice.get(d)?.Nocturna].filter((g): g is Guardia => !!g && coincide(g, f)),
                td: [turnoDia(d, 'Diurna'), turnoDia(d, 'Nocturna')].filter((t): t is TurnoDia => !!t),
              })).filter((x) => x.gs.length || x.td.length);
              return grupos.length ? (
                <div className="flex flex-col gap-4">
                  {grupos.map(({ d, gs, td }, k) => {
                    const t = turnoDe(turnos, d), antes = k ? turnoDe(turnos, grupos[k - 1].d) : null;
                    return (
                      <section key={d} aria-label={fFechaLarga(d)} className="flex flex-col gap-2">
                        {t && t.id !== antes?.id && <BandaTurno t={t} onAbrir={verTurno} className={cn('py-2', k > 0 && 'mt-2')} />}
                        <h4 className="text-[12.5px] font-bold tracking-wide text-tinta2 uppercase">{fFechaLarga(d).replace(/ de \d{4}$/, '')}</h4>
                        {td.length > 0 && <div className="grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">{td.map((t) => <ChipTurnoDia key={t.id} t={t} onAbrir={verTurnoDia} grande />)}</div>}
                        {gs.length > 0 && <div className="grid gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">{gs.map((g) => <TarjetaFila key={g.id} g={g} onAbrir={abrir} />)}</div>}
                      </section>
                    );
                  })}
                </div>
              ) : <Card><EmptyState tipo="guardias" titulo="No hay guardias que coincidan" texto="Prueba con otro período o limpia los filtros." accion={filtrando ? <Button variante="secundario" onClick={() => setF(FILTROS_CAL)}>Limpiar filtros</Button> : undefined} /></Card>;
            })()}
            </div>
          </>
        )}

      <PanelGuardia g={sel} onCerrar={() => setSelId(null)} onRecargar={() => void q.refetch()} />
      <PanelTurnos hoja={hoja} setHoja={setHoja} turnos={turnos} />
      <PanelTurnosDia hoja={hojaDia} setHoja={setHojaDia} turnos={turnosDia} />
    </section>
  );
}

function FilaSemana({ tipo, diasPer, hoy, indice, tenue, abrir, turnoDia, abrirTurno }: {
  tipo: TipoGuardia; diasPer: string[]; hoy: string; indice: ReturnType<typeof porFecha>; tenue: (g: Guardia) => boolean; abrir: (g: Guardia) => void;
  turnoDia: (d: string, t: TipoGuardia) => TurnoDia | undefined; abrirTurno: (t: TurnoDia) => void;
}) {
  const ultima = tipo === 'Nocturna';
  return (
    <>
      <div className={cn('flex flex-col items-center gap-1 px-2 py-3 text-[12px] font-bold', !ultima && 'border-b border-linea', tipo === 'Diurna' ? 'text-aviso' : 'text-pri-ink')}>
        <Icono tipo={tipo} size={22} />{tipo}
      </div>
      {diasPer.map((d) => {
        const g = indice.get(d)?.[tipo], t = turnoDia(d, tipo);
        return (
          <div key={d} className={cn('flex min-h-[210px] flex-col gap-1.5 border-l border-linea p-2', !ultima && 'border-b')}>
            {t && <ChipTurnoDia t={t} onAbrir={abrirTurno} grande />}
            {g ? <div className="flex-1"><TarjetaGrande g={g} tenue={tenue(g)} onAbrir={abrir} /></div> : ultima && d <= hoy ? <div className="flex-1"><Vacia grande /></div> : null}
          </div>
        );
      })}
    </>
  );
}
