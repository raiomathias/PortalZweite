import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, ChevronDown, ChevronRight, CircleCheck, Clock, FlaskConical, History, Moon, RadioTower } from 'lucide-react';
import * as api from '@/api';
import { useCargos, useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Badge, Button, Card, ListaSkeleton, TRAZO } from '@/components/ui';
import { rangoTurno } from '@/lib/calendarioGuardias';
import { ahoraLocal, titularEn } from '@/lib/cargos';
import { fFecha, fFechaDia, horaActual, hoyISO, sumarDias } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { avisosCargos, DIAS_REVISAR, nochesSinGuardia, problemaHoras, semanasSinTurno, turnoDeNoche } from '@/lib/porRevisar';
import type { SeccionPanel } from './secciones';

const I = { size: 19, strokeWidth: TRAZO };
interface Item { k: string; texto: ReactNode; detalle: ReactNode; a: string; accion: string; state?: unknown }
const VISIBLES = 4;

/** Un tipo de pendiente con sus casos: cada uno abre directamente donde se resuelve. En celular parte cerrado, para no alejar el menú. */
function Grupo({ titulo, icono, items }: { titulo: string; icono: ReactNode; items: Item[] }) {
  const esc = useEsEscritorio();
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [todos, setTodos] = useState(false);
  if (!items.length) return null;
  const ver = esc || abierto, vis = todos || !esc ? items : items.slice(0, VISIBLES);
  const cabeza = <><span className="text-pri">{icono}</span><span className="flex-1">{titulo}</span><Badge tono="aviso">{items.length}</Badge></>;
  return (
    <Card className={cn('flex flex-col gap-1 self-start', ver ? 'pb-2' : 'py-1.5')} role="region" aria-label={titulo}>
      <h3 className="text-[15px] font-semibold">{esc ? <span className="flex items-center gap-2">{cabeza}</span>
        : <button type="button" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto((x) => !x)} className="flex min-h-11 w-full items-center gap-2 text-left">{cabeza}<ChevronDown size={18} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta3 transition-transform', abierto && 'rotate-180')} /></button>}</h3>
      {ver && (
        <ul id={id}>
          {vis.map((x) => (
            <li key={x.k} className="border-b border-linea last:border-b-0">
              <Link to={x.a} state={x.state} className="flex min-h-[52px] items-center gap-3 py-2 text-inherit no-underline">
                <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{x.texto}</b><span className="block text-[12.5px] text-tinta2">{x.detalle}</span></span>
                <span className="inline-flex shrink-0 items-center text-[13px] font-semibold text-pri">{x.accion}<ChevronRight size={16} strokeWidth={TRAZO} aria-hidden /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {esc && items.length > VISIBLES && <Button variante="fantasma" tam="sm" className="self-start" onClick={() => setTodos((t) => !t)}>{todos ? 'Ver menos' : `Ver ${items.length - VISIBLES} más`}</Button>}
    </Card>
  );
}

/** Quiénes debían registrar esa noche. */
const DeTurno = ({ teniente, encargado }: { teniente: string | null; encargado: string | null }) => (!teniente && !encargado ? <>Sin turno asignado</> : <>
  <span className="block">Teniente: <b className="font-medium text-tinta">{teniente ?? 'sin asignar'}</b></span>
  <span className="block">Encargado: <b className="font-medium text-tinta">{encargado ?? 'sin asignar'}</b></span>
</>);

/** Inicio del Panel admin: lo que falta corregir y la persona puede resolver. En celular es además el menú (`secciones`). */
export default function PorRevisar({ secciones, revisa }: { secciones: SeccionPanel[]; revisa: boolean }) {
  const { esAdminSistema, puedeMenuAdmin, tienePermiso } = useSesion();
  const hoy = hoyISO(), desde = sumarDias(hoy, -DIAS_REVISAR);
  const editaPartes = tienePermiso('emergencias_editar'), guardias = puedeMenuAdmin('guardias'), preselecciona = puedeMenuAdmin('preselecciones');
  const qp = useQuery({ queryKey: ['admin', 'emergencias', 'revisar', desde], queryFn: () => api.pdAdminEmergencias({ desde, pruebas: 'reales' }), enabled: editaPartes });
  const qx = useQuery({ queryKey: ['admin', 'emergencias', 'pruebas'], queryFn: () => api.pdAdminEmergencias({ pruebas: 'pruebas' }), enabled: esAdminSistema });
  const qg = useQuery({ queryKey: ['admin', 'guardias', desde, ''], queryFn: () => api.pdAdminGuardias(desde, null), enabled: guardias });
  const qt = useQuery({ queryKey: ['admin', 'turnos'], queryFn: () => api.pdAdminTurnos(null, null), enabled: guardias });
  const qd = useQuery({ queryKey: ['admin', 'turnos-dia'], queryFn: () => api.pdAdminTurnosDia(null, null), enabled: guardias });
  const qs = useQuery({ queryKey: ['preselecciones', 'proximas'], queryFn: () => api.pdPreseleccionesListar(hoy, null), enabled: preselecciona });
  const cargos = useCargos(), { nombreDe, isLoading: cargaNombres } = useDirectorio();

  /** Solo quien tenía el cargo en ese momento: nunca el titular actual. */
  const titular = (cargo: string, fecha: string, hora: string) => { const u = titularEn(cargos.tramos, cargo, fecha, hora); return u && nombreDe(u); };
  const consultas = [qp, qx, qg, qt, qd, ...(esAdminSistema ? [cargos] : [])];
  const cargando = consultas.some((q) => q.isLoading) || (guardias && (cargaNombres || cargos.isLoading)), fallo = consultas.filter((q) => q.isError);
  const ficha = (p: { id: number; codigo: string; fecha_inicio: string; tipo_acto?: string | null }, detalle: string, accion: string): Item =>
    ({ k: 'p' + p.id, texto: `${p.codigo || '#' + p.id}${p.tipo_acto ? ' · ' + p.tipo_acto : ''}`, detalle: `${fFecha(p.fecha_inicio)} · ${detalle}`, a: `/admin/emergencias/${p.id}`, accion, state: { desdeLista: true } });
  const grupos = [
    { titulo: 'Partes con horas por corregir', icono: <Clock {...I} />, items: (qp.data ?? []).flatMap((p) => { const m = problemaHoras(p, hoy); return m ? [ficha(p, m, 'Corregir')] : []; }) },
    { titulo: 'Noches sin guardia registrada', icono: <Moon {...I} />, items: (qg.data ? nochesSinGuardia(qg.data, hoy, horaActual()) : []).map((d): Item => ({ k: d, texto: fFechaDia(d), detalle: <DeTurno {...turnoDeNoche(d, qt.data ?? [], qd.data ?? [], titular)} />, a: `/guardia?fecha=${d}&tipo=Nocturna`, accion: 'Registrar' })) },
    { titulo: 'Semanas sin turno asignado', icono: <CalendarClock {...I} />, items: (qt.data ? semanasSinTurno(qt.data, hoy) : []).map((s): Item => ({ k: s.desde, texto: s.actual ? 'Esta semana' : 'Próxima semana', detalle: `Del ${rangoTurno(s)}`, a: '/admin/guardias/turnos', accion: 'Asignar', state: { nuevo: s.desde } })) },
    { titulo: 'Cargos sin titular', icono: <RadioTower {...I} />, items: (esAdminSistema && cargos.isSuccess ? avisosCargos(cargos.datos.cargos, cargos.datos.asignaciones, ahoraLocal()) : []).map((x): Item => ({ k: x.cargo.clave, texto: `${x.cargo.nombre} (${x.cargo.clave})`, detalle: x.tipo === 'termina' ? `Termina el ${fFecha(x.hasta)} y no hay nadie asignado después` : 'Nadie lo tiene hoy', a: '/admin/cargos', accion: 'Asignar' })) },
    { titulo: 'Partes de prueba', icono: <FlaskConical {...I} />, items: (qx.data ?? []).map((p) => ficha(p, 'No cuenta en las estadísticas', 'Ver')) },
  ];
  const total = grupos.reduce((s, g) => s + g.items.length, 0);
  const vigentes = (qs.data ?? []).filter((p) => p.tramos.some((t) => t.inicio.slice(0, 10) <= hoy && t.fin.slice(0, 10) >= hoy));

  return (
    <>
      {revisa && <>
        <Titulo detalle={`Lo que puedes resolver, de los últimos ${DIAS_REVISAR} días.`}>Por revisar</Titulo>
        {fallo.length > 0 && <Aviso tono="peligro" titulo="No se pudo revisar todo">{fallo[0].error?.message} <button type="button" className="font-semibold underline" onClick={() => fallo.forEach((q) => void q.refetch())}>Reintentar</button></Aviso>}
        {cargando ? <ListaSkeleton filas={3} />
          : total ? <div className="grid gap-3 lg:grid-cols-2">{grupos.map((g) => <Grupo key={g.titulo} {...g} />)}</div>
          : !fallo.length && <p className="flex items-center gap-2.5 rounded-[14px] border border-linea bg-surf px-3.5 py-4"><CircleCheck size={22} strokeWidth={TRAZO} className="shrink-0 text-exito" /><span><b>Todo al día.</b> No hay nada pendiente.</span></p>}
      </>}
      {vigentes.length > 0 && (
        <Link to="/admin/preselecciones" className="flex min-h-11 items-center gap-2.5 rounded-[14px] bg-pri-soft px-3.5 py-2.5 text-pri-ink no-underline">
          <CalendarCheck {...I} className="shrink-0" /><span className="min-w-0 flex-1"><b>{plural(vigentes.length, 'preselección rige hoy', 'preselecciones rigen hoy')}</b><span className="block truncate text-[12.5px]">{vigentes.map((p) => p.motivo).join(', ')}</span></span><ChevronRight size={17} strokeWidth={TRAZO} aria-hidden />
        </Link>
      )}
      {secciones.length > 0 && (
        <nav aria-label="Secciones del panel" className="flex flex-col gap-2">
          <p className="eyebrow">Ir a</p>
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {secciones.map((s) => <Fila key={s.id} a={s.id === 'guardias' ? '/admin/guardias/lista' : s.vistas[0].a} icono={s.icono} texto={s.texto} detalle={s.detalle} />)}
            {puedeMenuAdmin('auditoria') && <Fila a="/admin/auditoria" icono={<History size={16} strokeWidth={TRAZO} />} texto="Historial de cambios" detalle="Quién creó, editó o eliminó algo" />}
          </div>
        </nav>
      )}
      {!secciones.length && puedeMenuAdmin('auditoria') && <Link to="/admin/auditoria" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[13.5px] font-semibold text-pri no-underline hover:underline"><History size={17} strokeWidth={TRAZO} aria-hidden />Historial de cambios</Link>}
    </>
  );
}

function Fila({ a, icono, texto, detalle }: { a: string; icono: ReactNode; texto: string; detalle: string }) {
  return (
    <Link to={a} aria-label={texto} className="flex min-h-[60px] items-center gap-3 border-b border-linea px-3.5 py-2.5 text-inherit no-underline last:border-b-0 hover:bg-surf2">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-pri-soft text-pri-ink">{icono}</span>
      <span className="min-w-0 flex-1"><b className="block font-semibold">{texto}</b><span className="block text-[12.5px] text-tinta2">{detalle}</span></span>
      <ChevronRight size={18} strokeWidth={TRAZO} aria-hidden className="shrink-0 text-tinta3" />
    </Link>
  );
}
