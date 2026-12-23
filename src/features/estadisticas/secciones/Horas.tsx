import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSesion } from '@/auth/sesion';
import { Card, DataTable, EmptyState, Select, Sheet, type Columna } from '@/components/ui';
import { CATS, fmtDur, lblActo, nf } from '@/lib/estadisticas';
import { concentracion, etiquetasDe, motivoSinHoras, TITULO_GRAN } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { fNum, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { enHoras, horasEnTiempo, horasPorParte, horasPorPersona, resumenHoras, txtHoras, type HorasParte, type HorasPersona } from '@/lib/horasHombre';
import { OPCIONES_CATEGORIA, useEstadisticas } from '../contexto';
import { GraficoConTabla } from '../GraficoTiempo';
import { BASE_ESTADISTICAS } from '../Navegacion';
import { BarraHoras, BotonParte, Cifra, CifraMayor, Hoja, RepartoHoras, Tramo, useVerParte } from '../piezas';

type FilaP = HorasParte & Record<string, unknown>;
type FilaV = HorasPersona & Record<string, unknown>;

/** Horas hombre: cuántas fueron, cuándo, en qué emergencias y de quiénes. */
export default function Horas() {
  const { F, datos, f, hoy, op, setOp } = useEstadisticas();
  const { puedeMenuAdmin } = useSesion();
  const esc = useEsEscritorio();
  const [verParte, partePanel] = useVerParte();
  const [faltan, setFaltan] = useState(false);
  const r = useMemo(() => resumenHoras(F.partes), [F]);
  const tiempo = useMemo(() => horasEnTiempo(F, f.gran), [F, f.gran]);
  const partes = useMemo(() => horasPorParte(F.partes), [F]);
  const conc = useMemo(() => concentracion(partes), [partes]);
  const personas = useMemo(() => horasPorPersona(F.partes, datos, op.horasCat === 'todas' ? null : op.horasCat), [F, datos, op.horasCat]);
  const sinHoras = useMemo(() => r.sinHoras.slice().sort((a, b) => b.f.localeCompare(a.f)), [r]);
  const maxP = partes[0]?.total || 1, maxV = personas[0]?.total || 1;

  const horas = <T extends HorasParte | HorasPersona>(k: 'total' | 'llamado' | 'cuartel', t: string, oculta = false): Columna<T & Record<string, unknown>> => ({ k, t, num: true, oculta, valor: (x) => enHoras(x[k]), render: (x) => txtHoras(x[k]) });
  const colPartes = useMemo((): Columna<FilaP>[] => [
    { k: 'c', t: 'Parte', render: (p) => (
      <><BotonParte onClick={() => verParte(p.id)}>{p.c || `#${p.id}`}</BotonParte>
        {!esc && <span className="block text-[12px] text-tinta2">{p.acto} · {fFecha(p.f)}<br />{fmtDur(p.dur)} × {p.na}</span>}</>) },
    { k: 'acto', t: 'Acto', oculta: !esc, render: (p) => lblActo(p.acto) },
    { k: 'f', t: 'Fecha', oculta: !esc, render: (p) => <span className="whitespace-nowrap">{fFecha(p.f)}</span> },
    { k: 'd', t: 'Dirección', oculta: true },
    { k: 'dur', t: esc ? 'Duración' : 'Duración (min)', num: true, oculta: !esc, render: (p) => <span className="whitespace-nowrap">{fmtDur(p.dur)}</span> },
    { k: 'na', t: 'Asistentes', num: true, oculta: !esc },
    horas<HorasParte>('llamado', 'Al llamado (h)', true), horas<HorasParte>('cuartel', 'En cuartel (h)', true),
    { k: 'total', t: 'Horas hombre', num: true, ancho: esc ? '34%' : '46%', valor: (p) => enHoras(p.total), render: (p) => <BarraHoras h={p} max={maxP} /> },
  ], [esc, maxP, verParte]);
  const colPersonas = useMemo((): Columna<FilaV>[] => [
    { k: 'n', t: 'Nombre', render: (p) => (
      <><Link to={`${BASE_ESTADISTICAS}/persona/${encodeURIComponent(p.c)}`} className="-my-1 inline-flex min-h-9 items-center font-semibold text-pri no-underline hover:underline lg:whitespace-nowrap">{p.n}</Link>
        {!esc && <span className="block text-[12px] text-tinta2">{p.c} · {plural(p.partes, 'parte', 'partes')}</span>}</>) },
    { k: 'c', t: 'Clave', oculta: !esc, render: (f) => <span className="whitespace-nowrap">{f.c}</span> },
    { k: 'cat', t: 'Categoría', oculta: !esc, valor: (p) => CATS[p.cat] || p.cat },
    { k: 'partes', t: 'Partes', num: true, oculta: !esc },
    horas<HorasPersona>('llamado', 'Al llamado', !esc), horas<HorasPersona>('cuartel', 'En cuartel', !esc),
    { k: 'total', t: 'Horas hombre', num: true, ancho: esc ? '28%' : '44%', valor: (p) => enHoras(p.total), render: (p) => <BarraHoras h={p} max={maxV} /> },
  ], [esc, maxV]);

  if (!F.partes.length) return <Card><EmptyState tipo="partes" titulo="No hay partes en este período" texto="Prueba otro período o limpia los filtros." /></Card>;
  const etiquetas = etiquetasDe(tiempo.bk);
  return (
    <>
      <Hoja>
        <Tramo>
          <div className="grid gap-x-12 gap-y-5 @[640px]:grid-cols-[1fr_minmax(260px,1fr)] @[640px]:items-end">
            <CifraMayor valor={txtHoras(r.total)} texto="Horas hombre en el período" detalle="Duración de cada parte (inicio a término) por la cantidad de asistentes." />
            <RepartoHoras h={r} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-4">
            <Cifra valor={txtHoras(r.conHoras ? r.total / r.conHoras : 0)} texto="Promedio por parte" detalle={`la mitad suma ${txtHoras(conc.mediana)} o menos`} />
            <Cifra valor={txtHoras(r.personas ? r.total / r.personas : 0)} texto="Promedio por persona" detalle={`${fNum(r.personas)} personas con horas`} />
            <div className="min-w-0">
              <Cifra valor={fNum(r.conHoras)} texto="Partes que suman" />
              {r.sinHoras.length > 0
                ? <button type="button" onClick={() => setFaltan(true)} className="relative text-left text-[12px] leading-snug after:absolute after:-inset-x-2 after:-top-2 after:-bottom-5 after:content-[''] text-tinta2 underline decoration-tinta3/60 underline-offset-2 hover:text-tinta">{plural(r.sinHoras.length, 'parte', 'partes')} sin duración</button>
                : <p className="text-[12px] text-tinta2">todos tienen duración</p>}
            </div>
          </div>
        </Tramo>

        <Tramo titulo={`Horas ${TITULO_GRAN[tiempo.bk.gran]}`}>
          <GraficoConTabla alto={esc ? 260 : 210} etiquetas={etiquetas} aria={`Horas hombre ${TITULO_GRAN[tiempo.bk.gran]}`} txt={(n) => txtHoras(n * 60)}
            series={[{ n: 'Al llamado', c: 'c1', v: tiempo.v.map((h) => h.llamado / 60) }, { n: 'Cubriendo cuartel', c: 'cuartel', v: tiempo.v.map((h) => h.cuartel / 60) }]} />
        </Tramo>

        <Tramo titulo="Por persona" accion={
          <label className="flex items-center gap-2 text-[13px] text-tinta2">Categoría
            <Select value={op.horasCat} onChange={(e) => setOp({ horasCat: e.target.value })} className="h-11! w-auto! text-[13px] lg:h-9!">{OPCIONES_CATEGORIA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
          </label>}
          detalle="Toca un nombre para ver sus horas mes a mes.">
          <DataTable key={'v' + esc} plana puesto={{ k: 'total' }} columnas={colPersonas} filas={personas as FilaV[]} orden="total" limite={10} csv={`horas_personas_${hoy}.csv`} vacio="Nadie sumó horas con estos filtros." />
        </Tramo>

        <Tramo titulo="Por parte de emergencia"
          detalle={partes.length > 10 ? `Los ${conc.top} partes con más horas concentran el ${nf(conc.pctTop, 0)} % del total.` : undefined}>
          <DataTable key={'p' + esc} plana puesto={{ k: 'total' }} columnas={colPartes} filas={partes as FilaP[]} orden="total" limite={10} csv={`horas_partes_${hoy}.csv`} vacio="Ningún parte tiene duración válida." />
        </Tramo>
      </Hoja>

      <Sheet abierto={faltan} onCerrar={() => setFaltan(false)} titulo={`${plural(r.sinHoras.length, 'parte', 'partes')} sin duración`} descripcion="No suman horas hombre porque falta una hora o la duración no es válida.">
        <ul>
          {sinHoras.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b border-linea py-2 last:border-b-0">
              <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => { setFaltan(false); verParte(p.id); }}>
                <span className="block font-semibold text-pri">{p.c || `#${p.id}`}</span>
                <span className="block text-[12.5px] text-tinta2">{fFecha(p.f)} · {p.acto} · {motivoSinHoras(p)}</span>
              </button>
              {puedeMenuAdmin('emergencias') && <Link to={`/admin/emergencias/${p.id}`} aria-label={`Corregir el parte ${p.c || p.id}`} className="grid min-h-11 place-items-center px-2 text-[13px] font-semibold text-pri no-underline hover:underline">Corregir</Link>}
            </li>
          ))}
        </ul>
      </Sheet>
      {partePanel}
    </>
  );
}
