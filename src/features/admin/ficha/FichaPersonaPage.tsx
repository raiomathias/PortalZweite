import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChartColumn, ClipboardList, Download, FilePen, Pencil, Siren } from 'lucide-react';
import * as api from '@/api';
import type { MenuAdmin, Usuario } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Aviso, Avatar, Badge, Button, Card, Chip, EmptyState, ErrorState, FechaInput, Field, KpisSkeleton, Segmented, Skeleton, TRAZO, type Columna } from '@/components/ui';
import { Bloques } from '@/features/estadisticas/Bloques';
import { OPCIONES_INICIALES, ProveedorEstadisticas, type ValorEstadisticas } from '@/features/estadisticas/contexto';
import { HorasPersona } from '@/features/estadisticas/HorasPersona';
import { Hoja } from '@/features/estadisticas/piezas';
import { VisorParte } from '@/features/estadisticas/VisorParte';
import { CATS, nf, prep, type Ctx } from '@/lib/estadisticas';
import { fFecha, hoyISO } from '@/lib/fechas';
import {
  ATAJOS, bloquesResumen, filtrarFicha, filtrosFicha, guardiasPersona, guardiasRegistradas, hayRegistros, partesAsistidos, partesRegistrados,
  periodoInicial, rangoAtajo, rangoEfectivo, type FilaGuardia, type FilaParte, type Periodo,
} from '@/lib/fichaPersona';
import { EditorPersona } from '../EditorPersona';
import { DialogoPdfFicha } from './DialogoPdfFicha';
import { TablaFicha } from './TablaFicha';

type Vista = 'resumen' | 'partes' | 'guardias' | 'registros';
const I = { size: 16, strokeWidth: TRAZO };
/** El período elegido se recuerda al pasar de una ficha a otra durante la sesión. */
let periodoMemoria: Periodo | null = null;

const colPartes = (conCat: boolean): Columna<FilaParte>[] => [
  { k: 'c', t: 'Parte' },
  { k: 'f', t: 'Fecha', render: (f) => fFecha(f.f) },
  { k: 'hi', t: 'Hora' },
  { k: 'acto', t: 'Acto' },
  { k: 'd', t: 'Dirección' },
  { k: 'modo', t: 'Asistió' },
  conCat ? { k: 'cat', t: 'Categoría', render: (f) => CATS[f.cat] || f.cat || '—', valor: (f) => CATS[f.cat] || f.cat } : { k: 'na', t: 'Asistentes', num: true },
  { k: 'mq', t: 'Máquinas', render: (f) => f.mq || '—' },
];
const movilParte = (f: FilaParte) => ({ titulo: <>{f.c} · {f.acto}</>, detalle: <>{fFecha(f.f)} {f.hi} · {f.d || 'Sin dirección'}{f.modo === 'Cuartel' ? ' · Cubrió cuartel' : ''}</>, extra: f.mq ? <span className="text-[12px] text-tinta3">{f.mq}</span> : undefined });
const movilGuardia = (f: FilaGuardia) => ({ titulo: <>{fFecha(f.f)} · {f.t}</>, detalle: [f.est, f.rol, f.obs].filter(Boolean).join(' · ') });
const COL_GUARDIAS: Columna<FilaGuardia>[] = [
  { k: 'f', t: 'Fecha', render: (f) => fFecha(f.f) },
  { k: 't', t: 'Turno' },
  { k: 'est', t: 'Estado' },
  { k: 'rol', t: 'Rol', render: (f) => f.rol || '—' },
  { k: 'obs', t: 'Observación', render: (f) => f.obs || '—' },
];
const COL_GUARDIAS_REG: Columna<FilaGuardia>[] = [
  { k: 'f', t: 'Fecha', render: (f) => fFecha(f.f) },
  { k: 't', t: 'Turno' },
  { k: 'est', t: 'Personal' },
  { k: 'n', t: 'Integrantes', num: true },
];

/**
 * Ficha individual: actividad de una persona en el período (partes, guardias, lo que registró y su comparación con la
 * Compañía) y descarga en PDF. La ven el Administrador de sistema y quien tiene el menú «Estadísticas»; editar es solo del primero.
 */
export default function FichaPersonaPage() {
  const { clave = '' } = useParams();
  const { esAdminSistema } = useSesion();
  const { fotoDe } = useDirectorio();
  const hoy = hoyISO();
  const q = useQuery({ queryKey: ['stats-datos'], queryFn: api.pdAdminStatsDatos, staleTime: 5 * 60_000 });
  const datos = useMemo(() => (q.data ? prep(q.data) : null), [q.data]);
  const [periodo, setPeriodoEstado] = useState<Periodo>(() => periodoMemoria ?? periodoInicial(hoy));
  const setPeriodo = (p: Periodo) => { periodoMemoria = p; setPeriodoEstado(p); };
  const [vista, setVista] = useState<Vista>('resumen');
  const [pdfParte, setPdfParte] = useState<number | null>(null);
  const [pdf, setPdf] = useState(false);
  const [editar, setEditar] = useState(false);

  // Solo el administrador puede editar: necesita la ficha completa del usuario y sus menús.
  const usuarios = useQuery({ queryKey: ['admin', 'personal'], queryFn: api.listarUsuarios, enabled: esAdminSistema });
  const menus = useQuery({ queryKey: ['admin', 'menus-usuarios'], enabled: esAdminSistema, queryFn: async () => { try { return (await api.pdAdminMenusUsuarios()) ?? {}; } catch { return {} as Record<string, MenuAdmin[]>; } } });
  const usuario: Usuario | undefined = (Array.isArray(usuarios.data) ? usuarios.data : []).find((u) => u.usuario === clave);

  const calc = useMemo(() => {
    if (!datos) return null;
    const F = filtrarFicha(datos, periodo);
    return {
      F, partes: partesAsistidos(F, datos, clave), guardias: guardiasPersona(F, clave),
      regP: partesRegistrados(F, datos, clave), regG: guardiasRegistradas(F, datos, clave),
      bloques: bloquesResumen(F, datos, clave), rango: rangoEfectivo(F, periodo, hoy),
    };
  }, [datos, periodo, clave, hoy]);
  const valor = useMemo((): ValorEstadisticas | null => {
    if (!datos || !calc) return null;
    const f = filtrosFicha(periodo), ctx: Ctx = { datos, f, hoy };
    return { datos, f, F: calc.F, ctx, hoy, op: OPCIONES_INICIALES, setOp: () => undefined };
  }, [datos, calc, periodo, hoy]);

  const volver = <Link to="/admin/personal" className="no-imprimir inline-flex min-h-11 items-center gap-1.5 self-start text-[13.5px] font-semibold text-pri no-underline lg:min-h-9"><ArrowLeft {...I} />Personal</Link>;
  if (q.isPending) return <div aria-busy className="flex flex-col gap-3">{volver}<span className="sr-only">Cargando ficha…</span><Skeleton className="h-[96px] rounded-[14px]" /><KpisSkeleton n={6} /></div>;
  if (q.isError || !datos || !calc || !valor) return <div className="flex flex-col gap-3">{volver}<Card><ErrorState titulo="No se pudo cargar la ficha" error={q.error} onReintentar={() => void q.refetch()} /></Card></div>;
  const info = datos.P[clave];
  if (!info) return <div className="flex flex-col gap-3">{volver}<Card><EmptyState tipo="busqueda" titulo="No se encontró a esta persona" texto={`No hay nadie registrado con la clave ${clave}.`} /></Card></div>;

  const conRegistros = hayRegistros(datos);
  const elegirAtajo = (a: Periodo['atajo']) => setPeriodo({ atajo: a, ...rangoAtajo(a, hoy) });
  const cambiarFecha = (k: 'desde' | 'hasta', v: string) => setPeriodo({ ...periodo, atajo: 'libre', [k]: v });

  return (
    <ProveedorEstadisticas value={valor}>
      <div className="flex min-w-0 flex-col gap-3.5">
        {volver}
        <Card className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Avatar nombre={info.n || clave} clave={clave} foto={fotoDe(clave)} tam="lg" />
          <div className="min-w-0 flex-1 basis-[200px]">
            <h2 className="titulo text-[22px] leading-[1.15] text-balance">{info.n || clave}</h2>
            <p className="mt-0.5 text-[13px] text-tinta2">Clave {clave} · {CATS[info.cat] || info.cat || 'Sin categoría'}</p>
            <div className="mt-1.5 flex flex-wrap gap-1"><Badge>{info.perm || 'Sin rol'}</Badge>{!info.lista && <Badge tono="aviso">Fuera de las listas</Badge>}</div>
          </div>
          <div className="flex w-full flex-wrap gap-2 lg:w-auto">
            <Button className="max-lg:h-11 max-lg:flex-1" icono={<Download size={18} strokeWidth={TRAZO} />} onClick={() => setPdf(true)}>Descargar PDF</Button>
            {esAdminSistema && <Button variante="secundario" className="max-lg:h-11 max-lg:flex-1" icono={<Pencil size={18} strokeWidth={TRAZO} />} disabled={!usuario} onClick={() => setEditar(true)}>Editar</Button>}
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <div role="group" aria-label="Período" className="flex flex-wrap gap-1.5">
            {ATAJOS.map(([a, t]) => <Chip key={a} contorno className="max-lg:h-11" activo={periodo.atajo === a} onClick={() => elegirAtajo(a)}>{t}</Chip>)}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:max-w-[420px]">
            <Field etiqueta="Desde" htmlFor="fp-desde"><FechaInput id="fp-desde" value={periodo.desde} onChange={(v) => cambiarFecha('desde', v)} max={periodo.hasta || undefined} /></Field>
            <Field etiqueta="Hasta" htmlFor="fp-hasta"><FechaInput id="fp-hasta" value={periodo.hasta} onChange={(v) => cambiarFecha('hasta', v)} min={periodo.desde || undefined} /></Field>
          </div>
          <p className="text-[12.5px] text-tinta2">
            {periodo.desde || periodo.hasta ? `Del ${fFecha(calc.rango.desde)} al ${fFecha(calc.rango.hasta)}` : 'Todo el historial'} · {nf(calc.F.partes.length)} partes y {nf(calc.F.guardias.length)} guardias de la Compañía. Solo partes reales (sin pruebas).
          </p>
        </Card>

        <Segmented<Vista> etiqueta="Secciones de la ficha" valor={vista} onCambio={setVista} className="no-imprimir"
          opciones={[
            { valor: 'resumen', texto: 'Resumen', icono: <ChartColumn {...I} className="max-sm:hidden" /> },
            { valor: 'partes', texto: <>Partes <span className="tabular-nums opacity-70">{calc.partes.length}</span></>, icono: <Siren {...I} className="max-sm:hidden" /> },
            { valor: 'guardias', texto: <>Guardias <span className="tabular-nums opacity-70">{calc.guardias.length}</span></>, icono: <ClipboardList {...I} className="max-sm:hidden" /> },
            { valor: 'registros', texto: 'Registros', icono: <FilePen {...I} className="max-sm:hidden" /> },
          ]} />

        {vista === 'resumen' && <><Hoja><HorasPersona F={calc.F} datos={datos} clave={clave} /></Hoja><Bloques bloques={calc.bloques} /></>}
        {vista === 'partes' && (
          <Card className="flex flex-col gap-2.5">
            <div><h3 className="titulo text-[17px]">Partes asistidos</h3><p className="text-[12.5px] text-tinta2">Busca por código, fecha, acto o dirección. Toca un parte para ver su PDF.</p></div>
            <TablaFicha columnas={colPartes(true)} filas={calc.partes} movil={movilParte} onFila={(f) => setPdfParte(f.id)} csv={`partes_${clave}_${hoy}.csv`} vacio="Sin partes asistidos en este período." />
          </Card>
        )}
        {vista === 'guardias' && (
          <Card className="flex flex-col gap-2.5">
            <div><h3 className="titulo text-[17px]">Guardias</h3><p className="text-[12.5px] text-tinta2">Estado de la persona en cada guardia del período: presente, atraso, apoyo o inasistencia.</p></div>
            <TablaFicha columnas={COL_GUARDIAS} filas={calc.guardias} movil={movilGuardia} csv={`guardias_${clave}_${hoy}.csv`} vacio="Sin guardias en este período." />
          </Card>
        )}
        {vista === 'registros' && (
          <>
            {!conRegistros && <Aviso tono="info" titulo="Falta actualizar la base de datos">Para ver quién registró cada parte y guardia hay que aplicar <b>sql/ficha_persona.sql</b> en Supabase.</Aviso>}
            <Card className="flex flex-col gap-2.5">
              <div><h3 className="titulo text-[17px]">Partes que reportó</h3><p className="text-[12.5px] text-tinta2">Partes que la persona llenó en el sistema. Toca uno para ver su PDF.</p></div>
              <TablaFicha columnas={colPartes(false)} filas={calc.regP} movil={movilParte} onFila={(f) => setPdfParte(f.id)} csv={`partes_registrados_${clave}_${hoy}.csv`} vacio="No reportó partes en este período." />
            </Card>
            <Card className="flex flex-col gap-2.5">
              <div><h3 className="titulo text-[17px]">Guardias que creó</h3><p className="text-[12.5px] text-tinta2">Las guardias importadas desde Excel no tienen autor.</p></div>
              <TablaFicha columnas={COL_GUARDIAS_REG} filas={calc.regG} movil={movilGuardia} csv={`guardias_registradas_${clave}_${hoy}.csv`} vacio="No creó guardias en este período." />
            </Card>
          </>
        )}
      </div>
      <VisorParte id={pdfParte} onCerrar={() => setPdfParte(null)} />
      <DialogoPdfFicha abierto={pdf} onCerrar={() => setPdf(false)} datos={datos} F={calc.F} clave={clave} rango={calc.rango} conRegistros={conRegistros} />
      {esAdminSistema && <EditorPersona objetivo={editar && usuario ? { modo: 'editar', persona: usuario } : null} menusActuales={menus.data?.[clave] ?? []} onCerrar={() => setEditar(false)} />}
    </ProveedorEstadisticas>
  );
}
