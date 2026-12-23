import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Pencil } from 'lucide-react';
import * as api from '@/api';
import type { MenuAdmin, Usuario } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Aviso, Avatar, Button, DataTable, Segmented, TRAZO, type Columna } from '@/components/ui';
import { useEstadisticas } from '@/features/estadisticas/contexto';
import { Vacio } from '@/features/estadisticas/Filtros';
import { GraficoConTabla } from '@/features/estadisticas/GraficoTiempo';
import { BotonParte, CifraMayor, Datos, Hoja, ListaBarras, RepartoHoras, Tramo, useVerParte } from '@/features/estadisticas/piezas';
import { CATS, DIAS, lblActo, nf } from '@/lib/estadisticas';
import { etiquetaMes, horasDePersona, txtPct } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { comparar, filtrarFicha, guardiasPersona, guardiasRegistradas, hayRegistros, partesAsistidos, partesRegistrados, rangoEfectivo, resumenPersona, type FilaGuardia, type FilaParte } from '@/lib/fichaPersona';
import { colorMaquina, fNum, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { enHoras, txtHoras } from '@/lib/horasHombre';
import { EditorPersona } from '../EditorPersona';
import { DialogoPdfFicha } from './DialogoPdfFicha';

type Vista = 'resumen' | 'partes' | 'guardias' | 'registros';
type Medida = 'horas' | 'partes' | 'guardias';
type FilaP = FilaParte & { min: number | null };

function Resumen({ clave }: { clave: string }) {
  const { F, datos } = useEstadisticas();
  const [medida, setMedida] = useState<Medida>('horas');
  const h = useMemo(() => horasDePersona(F, datos, clave), [F, datos, clave]);
  const r = useMemo(() => resumenPersona(F, datos, clave), [F, datos, clave]);
  const k = useMemo(() => comparar(F, datos, clave), [F, datos, clave]);
  const meses = useMemo(() => { const hs = new Map(h.meses.map((m) => [m.mes, m])); return r.meses.map((m) => ({ ...m, h: hs.get(m.mes) })); }, [h, r]);
  if (!F.partes.length && !F.guardias.length) return <Tramo><Vacio que="registros" /></Tramo>;

  const g = r.guardias, cumplidas = g.gd + g.gn, conHoras = h.meses.filter((m) => m.total > 0).length, cat = CATS[k.cat] || k.cat;
  const etiquetas = meses.map((m, i) => etiquetaMes(m.mes, i === 0)), pc = (n: number | null) => (n == null ? '—' : nf(n, 0) + ' %');
  const control = (
    <Segmented<Medida> etiqueta="Dato del gráfico" valor={medida} onCambio={setMedida} className="no-imprimir max-sm:w-full [&>button]:px-3.5 max-sm:[&>button]:px-1 max-lg:[&>button]:h-11 sm:[&>button]:flex-none"
      opciones={[{ valor: 'horas', texto: 'Horas hombre' }, { valor: 'partes', texto: 'Partes' }, { valor: 'guardias', texto: 'Guardias' }]} />
  );
  const comparacion: Array<[string, string, string, string]> = [
    ['Horas hombre', txtHoras(h.total), txtHoras(h.promedioCat), txtHoras(h.promedio)], ['Partes asistidos', fNum(k.n), nf(k.promCat), nf(k.promCia)],
    ['Guardias cumplidas', fNum(k.guardias), nf(k.promGuardiasCat), nf(k.promGuardias)], ['Cumplimiento de guardias', pc(k.cumpl), pc(k.cumplCat), pc(k.cumplCia)],
  ];
  return (
    <>
      <Tramo>
        <div className="grid gap-x-12 gap-y-5 @[640px]:grid-cols-[1fr_minmax(260px,1fr)] @[640px]:items-end">
          <CifraMayor valor={txtHoras(h.total)} texto="Horas hombre en el período"
            detalle={h.puesto ? `${h.puesto}° de ${h.de} personas con horas · ${plural(h.partes, 'parte', 'partes')} con duración` : 'Sin partes con duración en este período'} />
          <RepartoHoras h={h} />
        </div>
      </Tramo>
      <Tramo titulo={medida === 'horas' ? 'Horas por mes' : medida === 'partes' ? 'Partes por mes' : 'Guardias cumplidas por mes'}>
        {medida === 'horas' && <GraficoConTabla control={control} etiquetas={etiquetas} eje="Mes" aria="Horas hombre de la persona por mes" txt={(n) => txtHoras(n * 60)}
          series={[{ n: 'Al llamado', c: 'c1', v: meses.map((m) => (m.h?.llamado ?? 0) / 60) }, { n: 'Cubriendo cuartel', c: 'cuartel', v: meses.map((m) => (m.h?.cuartel ?? 0) / 60) }]}
          nota={(i) => plural(meses[i].h?.partes ?? 0, 'parte', 'partes')} extra={[{ t: 'Partes', v: (i) => meses[i].h?.partes ?? 0 }]} />}
        {medida === 'partes' && <GraficoConTabla control={control} etiquetas={etiquetas} eje="Mes" aria="Partes asistidos por mes" series={[{ n: 'Al llamado', c: 'c1', v: meses.map((m) => m.llamado) }, { n: 'Cubriendo cuartel', c: 'cuartel', v: meses.map((m) => m.cuartel) }]} />}
        {medida === 'guardias' && <GraficoConTabla control={control} etiquetas={etiquetas} eje="Mes" aria="Guardias cumplidas por mes" series={[{ n: 'Nocturnas', c: 'gt:Nocturna', v: meses.map((m) => m.nocturnas) }, { n: 'Diurnas', c: 'gt:Diurna', v: meses.map((m) => m.diurnas) }]} />}
        {medida === 'horas' && h.mejor && <p className="mt-3 text-[13px] text-tinta2">Promedio de <b className="font-semibold text-tinta">{txtHoras(h.total / conHoras)}</b> en los meses con horas. El mayor fue {etiquetaMes(h.mejor.mes, true).larga.toLowerCase()}, con <b className="font-semibold text-tinta">{txtHoras(h.mejor.total)}</b>.</p>}
      </Tramo>
      <Tramo titulo="Asistencia y guardias">
        <Datos filas={[
          ['Partes asistidos', `${fNum(r.partes)} (${txtPct(r.partes, F.partes.length)})`, `${fNum(r.partes - r.cuartel)} al llamado · ${fNum(r.cuartel)} en cuartel`],
          ['Puesto por partes', k.n ? `${k.puesto}° de ${k.de}` : '—', k.n ? `${k.puestoCat}° de ${k.deCat} en ${cat}` : undefined],
          ['Guardias cumplidas', fNum(cumplidas), `${fNum(g.gn)} nocturnas · ${fNum(g.gd)} diurnas`],
          ['De esas guardias', `${fNum(g.jefe)} como jefe`, `${fNum(g.cond)} como conductor`],
          ['Cumplimiento de guardias', r.asignadas ? txtPct(cumplidas, r.asignadas) : '—', `${fNum(g.just)} justif. · ${fNum(g.falla)} injustif.`],
          ['Atrasos', fNum(g.atr), g.atr ? `${nf(g.atrMin)} min en total` : undefined],
          ['Apoyos', fNum(g.apoyo), 'en la guardia sin estar de turno'],
          ['Primera asistencia', r.primera ? fFecha(r.primera) : '—', r.ultima ? `última: ${fFecha(r.ultima)}` : undefined],
          ...(hayRegistros(datos) ? [['Registró en el sistema', plural(r.regPartes, 'parte', 'partes'), plural(r.regGuardias, 'guardia', 'guardias')] as [string, ReactNode, ReactNode]] : []),
        ]} />
      </Tramo>
      <Tramo titulo="Comparación con la Compañía">
        <table className="w-full text-[13.5px]">
          <thead><tr className="align-bottom text-[12px] text-tinta2"><td /><th scope="col" className="pb-1.5 text-right font-semibold text-tinta">Esta persona</th><th scope="col" className="pb-1.5 pl-3 text-right font-normal">Promedio {cat.toLowerCase()}</th><th scope="col" className="pb-1.5 pl-3 text-right font-normal">Promedio Compañía</th></tr></thead>
          <tbody>{comparacion.map(([t, a, b, c]) => <tr key={t} className="border-t border-linea/70"><th scope="row" className="py-2 text-left font-normal text-tinta2">{t}</th><td className="py-2 text-right font-semibold tabular-nums">{a}</td><td className="py-2 pl-3 text-right tabular-nums">{b}</td><td className="py-2 pl-3 text-right tabular-nums">{c}</td></tr>)}</tbody>
        </table>
        <p className="mt-2.5 text-[12px] text-tinta2">Horas: entre quienes sumaron horas. Partes y guardias: entre las {fNum(k.de)} personas de las listas o que participaron.{k.max > 0 && ` Quien más asistió fue ${k.maxNombre}, con ${plural(k.max, 'parte', 'partes')}.`}</p>
      </Tramo>
      {r.partes > 0 && (
        <div className="grid gap-x-12 border-t border-linea @[760px]:grid-cols-3">
          <Tramo titulo="Actos" className="border-t-0"><ListaBarras filas={r.actos.map(([a, n]) => ({ t: lblActo(a), v: n, txt: txtPct(n, r.partes) }))} /></Tramo>
          <Tramo titulo="Días de la semana" className="@[760px]:border-t-0"><ListaBarras filas={DIAS.map((t, i) => ({ t, v: r.dias[i], txt: txtPct(r.dias[i], r.partes) }))} /></Tramo>
          <Tramo titulo="Máquinas" className="@[760px]:border-t-0"><ListaBarras filas={r.maquinas.map(([q, n]) => ({ t: q, v: n, txt: txtPct(n, r.partes), color: colorMaquina(q) }))} /></Tramo>
        </div>
      )}
    </>
  );
}

const texto = (v: unknown) => (v ? String(v) : '—');
function columnasPartes(esc: boolean, asistidos: boolean, ver: (id: number) => void): Columna<FilaP>[] {
  return [
    { k: 'f', t: 'Fecha', oculta: !esc, render: (p) => <span className="whitespace-nowrap">{fFecha(p.f)}</span> },
    { k: 'hi', t: 'Hora', oculta: !esc, render: (p) => texto(p.hi) },
    { k: 'c', t: 'Parte', render: (p) => <><BotonParte onClick={() => ver(p.id)}><span className="whitespace-nowrap">{p.c || `#${p.id}`}</span></BotonParte>{!esc && <span className="block text-[12px] [overflow-wrap:anywhere] text-tinta2">{fFecha(p.f)} {p.hi} · {p.acto}{p.modo === 'Cuartel' && ' · Cubrió cuartel'}<br />{[p.d || 'Sin dirección', p.mq].filter(Boolean).join(' · ')}</span>}</> },
    { k: 'acto', t: 'Acto', oculta: !esc }, { k: 'd', t: 'Dirección', oculta: !esc, render: (p) => texto(p.d) }, { k: 'mq', t: 'Máquinas', oculta: !esc, render: (p) => texto(p.mq) },
    { k: 'cat', t: 'Categoría', oculta: true, valor: (p) => CATS[p.cat] || p.cat },
    { k: 'modo', t: 'Asistió', oculta: !esc || !asistidos, valor: (p) => (p.modo === 'Cuartel' ? 'En cuartel' : p.modo === 'Llamado' ? 'Al llamado' : 'No') },
    { k: 'na', t: 'Asistentes', num: true, oculta: asistidos },
    ...(asistidos ? [{ k: 'min', t: 'Horas', num: true, valor: (p: FilaP) => (p.min == null ? null : enHoras(p.min)), render: (p: FilaP) => (p.min == null ? <span className="text-tinta2">Sin duración</span> : <b className="font-semibold whitespace-nowrap">{txtHoras(p.min)}</b>) }] : []),
  ];
}
const columnasGuardias = (esc: boolean): Columna<FilaGuardia>[] => [
  { k: 'f', t: 'Fecha', render: (g) => <><span className="whitespace-nowrap">{fFecha(g.f)}</span>{!esc && (g.rol || g.obs) && <span className="block text-[12px] text-tinta2">{[g.rol, g.obs].filter(Boolean).join(' · ')}</span>}</> },
  { k: 't', t: 'Turno' }, { k: 'est', t: 'Estado' }, { k: 'rol', t: 'Rol', oculta: !esc, render: (g) => texto(g.rol) }, { k: 'obs', t: 'Observación', oculta: !esc, render: (g) => texto(g.obs) },
];
const COL_GUARDIAS_REG: Columna<FilaGuardia>[] = [{ k: 'f', t: 'Fecha', render: (g) => <span className="whitespace-nowrap">{fFecha(g.f)}</span> }, { k: 't', t: 'Turno' }, { k: 'est', t: 'Personal' }, { k: 'n', t: 'Integrantes', num: true }];

/**
 * Ficha de una persona en el período elegido: horas, asistencia, guardias y lo que registró en el sistema. Es la misma en
 * Estadísticas › Por persona y en Personal; cada entrada pone su propio retorno (`accion`) y el permiso lo da la ruta.
 * Editar es solo del Administrador de sistema.
 */
export function FichaPersona({ clave, nivel, accion }: { clave: string; /** Nivel del encabezado con el nombre. */ nivel: 2 | 3; accion?: ReactNode }) {
  const { F, f, datos, hoy } = useEstadisticas();
  const { esAdminSistema } = useSesion();
  const { fotoDe } = useDirectorio();
  const esc = useEsEscritorio();
  const [verParte, partePanel] = useVerParte();
  const [vista, setVista] = useState<Vista>('resumen');
  const [pdf, setPdf] = useState(false);
  const [editar, setEditar] = useState(false);

  // Solo el administrador puede editar: necesita la ficha completa del usuario y sus menús.
  const usuarios = useQuery({ queryKey: ['admin', 'personal'], queryFn: api.listarUsuarios, enabled: esAdminSistema });
  const menus = useQuery({ queryKey: ['admin', 'menus-usuarios'], enabled: esAdminSistema, queryFn: async () => { try { return (await api.pdAdminMenusUsuarios()) ?? {}; } catch { return {} as Record<string, MenuAdmin[]>; } } });
  const usuario: Usuario | undefined = (Array.isArray(usuarios.data) ? usuarios.data : []).find((u) => u.usuario === clave);

  const l = useMemo(() => {
    const dur = new Map(F.partes.map((p) => [p.id, p.dur])), con = (x: FilaParte): FilaP => ({ ...x, min: dur.get(x.id) ?? null });
    return { partes: partesAsistidos(F, datos, clave).map(con), guardias: guardiasPersona(F, clave), regP: partesRegistrados(F, datos, clave).map(con), regG: guardiasRegistradas(F, datos, clave) };
  }, [F, datos, clave]);
  // El PDF es un documento oficial: usa el período, pero siempre todos los partes reales.
  const oficial = useMemo(() => { const p = { desde: f.desde, hasta: f.hasta }, x = filtrarFicha(datos, p); return { F: x, rango: rangoEfectivo(x, p, hoy) }; }, [datos, f.desde, f.hasta, hoy]);
  const cols = useMemo(() => ({ partes: columnasPartes(esc, true, verParte), regP: columnasPartes(esc, false, verParte), guardias: columnasGuardias(esc) }), [esc, verParte]);

  const info = datos.P[clave], conRegistros = hayRegistros(datos), Nombre = nivel === 2 ? 'h2' : 'h3';
  const lim = esc ? 20 : 10, n = (t: string, c: number) => <>{t} <span className="tabular-nums opacity-70">{fNum(c)}</span></>;
  return (
    <>
      <Hoja>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 lg:py-5">
          <Avatar nombre={info.n || clave} clave={clave} foto={fotoDe(clave)} tam="lg" />
          <div className="min-w-0 flex-1 basis-[200px]">
            <Nombre className="titulo text-[24px] leading-[1.1] text-balance">{info.n || clave}</Nombre>
            <p className="mt-0.5 text-[13px] text-tinta2">Clave {clave} · {[CATS[info.cat] || info.cat || 'Sin categoría', info.perm || 'Sin rol'].join(' · ')}{!info.lista && ' · Fuera de las listas'}</p>
          </div>
          <div className="no-imprimir flex w-full flex-wrap items-center gap-2 @[760px]:w-auto">
            <Button tam="sm" className="max-lg:h-11" icono={<Download size={16} strokeWidth={TRAZO} />} onClick={() => setPdf(true)}>Descargar PDF</Button>
            {esAdminSistema && <Button variante="secundario" tam="sm" className="max-lg:h-11" icono={<Pencil size={16} strokeWidth={TRAZO} />} disabled={!usuario} onClick={() => setEditar(true)}>Editar</Button>}
            {accion}
          </div>
        </div>
        <Segmented<Vista> etiqueta="Secciones de la ficha" valor={vista} onCambio={setVista} className="no-imprimir mb-4 @[640px]:w-fit [&>button]:px-4 max-sm:[&>button]:px-1 max-sm:[&>button]:text-[12.5px] max-lg:[&>button]:h-11"
          opciones={[{ valor: 'resumen', texto: 'Resumen' }, { valor: 'partes', texto: n('Partes', l.partes.length) }, { valor: 'guardias', texto: n('Guardias', l.guardias.length) }, { valor: 'registros', texto: 'Registros' }]} />
        <div className="border-t border-linea">
          {vista === 'resumen' && <Resumen clave={clave} />}
          {vista === 'partes' && <Tramo titulo="Partes asistidos" detalle="Toca un parte para ver su detalle y su PDF."><DataTable key={'p' + esc} plana columnas={cols.partes} filas={l.partes} limite={lim} csv={`partes_${clave}_${hoy}.csv`} vacio="Sin partes asistidos en este período." /></Tramo>}
          {vista === 'guardias' && <Tramo titulo="Guardias" detalle="Presente, con atraso, de apoyo o inasistencia en cada guardia."><DataTable key={'g' + esc} plana columnas={cols.guardias} filas={l.guardias} limite={lim} csv={`guardias_${clave}_${hoy}.csv`} vacio="Sin guardias en este período." /></Tramo>}
          {vista === 'registros' && (
            <>
              {!conRegistros && <div className="pt-5"><Aviso tono="info" titulo="Falta actualizar la base de datos">Para ver quién registró cada parte y guardia hay que aplicar <b>sql/ficha_persona.sql</b> en Supabase.</Aviso></div>}
              <Tramo titulo="Partes que reportó" detalle="Partes que la persona llenó en el sistema."><DataTable key={'rp' + esc} plana columnas={cols.regP} filas={l.regP} limite={lim} csv={`partes_registrados_${clave}_${hoy}.csv`} vacio="No reportó partes en este período." /></Tramo>
              <Tramo titulo="Guardias que creó" detalle="Las guardias importadas desde Excel no tienen autor."><DataTable plana columnas={COL_GUARDIAS_REG} filas={l.regG} limite={lim} csv={`guardias_registradas_${clave}_${hoy}.csv`} vacio="No creó guardias en este período." /></Tramo>
            </>
          )}
        </div>
      </Hoja>
      {partePanel}
      <DialogoPdfFicha abierto={pdf} onCerrar={() => setPdf(false)} datos={datos} F={oficial.F} clave={clave} rango={oficial.rango} conRegistros={conRegistros} />
      {esAdminSistema && <EditorPersona objetivo={editar && usuario ? { modo: 'editar', persona: usuario } : null} menusActuales={menus.data?.[clave] ?? []} onCerrar={() => setEditar(false)} />}
    </>
  );
}
