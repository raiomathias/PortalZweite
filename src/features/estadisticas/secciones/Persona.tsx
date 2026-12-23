import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, UserRoundSearch } from 'lucide-react';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Avatar, Buscador, Button, Card, DataTable, EmptyState, Segmented, TRAZO, usePaginado, type Columna } from '@/components/ui';
import { CATS, DIAS, inc, lblActo, MAQS, nf, nombre, personasGuardias, topN, type ParteStats } from '@/lib/estadisticas';
import { txtPct } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { comparar, guardiasPersona, partesAsistidos, type FilaGuardia, type FilaParte } from '@/lib/fichaPersona';
import { colorMaquina, fNum, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { enHoras, horasPorPersona, txtHoras } from '@/lib/horasHombre';
import { useEstadisticas } from '../contexto';
import { HorasPersona } from '../HorasPersona';
import { BASE_ESTADISTICAS as B } from '../Navegacion';
import { BotonParte, Datos, Hoja, ListaBarras, Tramo, useVerParte } from '../piezas';

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Elegir a quién ver: buscador y lista de todo el personal con sus horas del período. */
function Elegir() {
  const { F, datos } = useEstadisticas();
  const { fotoDe } = useDirectorio();
  const [q, setQ] = useState('');
  const gente = useMemo(() => {
    const h = new Map(horasPorPersona(F.partes, datos).map((x) => [x.c, x.total]));
    return Object.keys(datos.P).map((c) => ({ c, n: nombre(datos, c), cat: datos.P[c].cat, h: h.get(c) ?? 0 })).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  }, [F, datos]);
  const t = sinTildes(q.trim()), lista = useMemo(() => (t ? gente.filter((p) => sinTildes(p.n + ' ' + p.c).includes(t)) : gente), [gente, t]);
  const { visibles, boton } = usePaginado(lista, 20, t);
  return (
    <Hoja>
      <Tramo titulo="Elige una persona" detalle="Verás sus horas hombre, partes y guardias del período.">
        <Buscador value={q} onChange={setQ} placeholder="Buscar por nombre o clave" etiqueta="Buscar persona" className="mb-2 max-w-[460px]" />
        <ul className="@[760px]:columns-2 @[760px]:gap-x-12">
          {visibles.map((p) => (
            <li key={p.c} className="break-inside-avoid">
              <Link to={`${B}/persona/${encodeURIComponent(p.c)}`} className="flex min-h-14 items-center gap-3 border-b border-linea/70 py-2 no-underline hover:bg-surf2">
                <Avatar nombre={p.n} clave={p.c} foto={fotoDe(p.c)} tam="sm" />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.n}</span><span className="block text-[12px] text-tinta2">{p.c} · {CATS[p.cat] || p.cat}</span></span>
                <span className={p.h ? 'font-semibold tabular-nums' : 'text-tinta3'}>{p.h ? txtHoras(p.h) : 'Sin horas'}</span>
                <ChevronRight size={16} strokeWidth={TRAZO} aria-hidden className="text-tinta3" />
              </Link>
            </li>
          ))}
        </ul>
        {!lista.length ? <p className="py-6 text-center text-tinta2">Nadie coincide con esa búsqueda.</p> : <div className="mt-4 text-center">{boton}</div>}
      </Tramo>
    </Hoja>
  );
}

function Detalle({ clave }: { clave: string }) {
  const { F, datos, hoy, setOp } = useEstadisticas();
  useEffect(() => setOp({ persona: clave }), [clave, setOp]);
  const { fotoDe } = useDirectorio();
  const { puedeMenuAdmin } = useSesion();
  const nav = useNavigate();
  const esc = useEsEscritorio();
  const [verParte, partePanel] = useVerParte();
  const [lista, setLista] = useState<'partes' | 'guardias'>('partes');
  const info = datos.P[clave];
  const d = useMemo(() => {
    const ps = F.partes.filter((p) => p.as.some((a) => a[0] === clave)), porId = new Map<number, ParteStats>(ps.map((p) => [p.id, p]));
    const actos = new Map<string, number>(), maq = new Map<string, number>(), dow = DIAS.map(() => 0);
    ps.forEach((p) => { inc(actos, p.acto); p.mq.forEach((q) => inc(maq, q)); if (p.dow != null) dow[p.dow]++; });
    const g = personasGuardias(F).get(clave) ?? { c: clave, gd: 0, gn: 0, just: 0, falla: 0, apoyo: 0, jefe: 0, cond: 0, atr: 0, atrMin: 0 }, fs = ps.map((p) => p.f).sort();
    return { n: ps.length, actos: topN(actos, 6), maq, dow, g, cu: ps.filter((p) => p.cu.includes(clave)).length, k: comparar(F, datos, clave), pri: fs[0], ult: fs[fs.length - 1],
      partes: partesAsistidos(F, datos, clave).map((x): FilaParte & { min: number | null } => ({ ...x, min: porId.get(x.id)?.dur ?? null })), guardias: guardiasPersona(F, clave) };
  }, [F, datos, clave]);
  const colPartes = useMemo((): Columna<FilaParte & { min: number | null }>[] => [
    { k: 'f', t: 'Fecha', oculta: !esc, render: (p) => <span className="whitespace-nowrap">{fFecha(p.f)}</span> },
    { k: 'c', t: 'Parte', render: (p) => <><BotonParte onClick={() => verParte(p.id)}>{p.c}</BotonParte>{!esc && <span className="block text-[12px] text-tinta2">{fFecha(p.f)} · {p.acto}{p.modo === 'Cuartel' && ' · Cubrió cuartel'}{p.d && <><br />{p.d}</>}</span>}</> },
    { k: 'acto', t: 'Acto', oculta: !esc }, { k: 'd', t: 'Dirección', oculta: !esc },
    { k: 'cat', t: 'Categoría', oculta: true, valor: (p) => CATS[p.cat] || p.cat },
    { k: 'modo', t: 'Asistió', oculta: !esc, valor: (p) => (p.modo === 'Cuartel' ? 'En cuartel' : 'Al llamado') },
    { k: 'min', t: 'Horas', num: true, valor: (p) => (p.min == null ? null : enHoras(p.min)), render: (p) => (p.min == null ? <span className="text-tinta3">Sin duración</span> : <b className="font-semibold whitespace-nowrap">{txtHoras(p.min)}</b>) },
  ], [esc, verParte]);
  const colGuardias = useMemo((): Columna<FilaGuardia>[] => [
    { k: 'f', t: 'Fecha', render: (g) => <span className="whitespace-nowrap">{fFecha(g.f)}</span> }, { k: 't', t: 'Tipo' }, { k: 'est', t: 'Estado' },
    { k: 'rol', t: 'Rol', oculta: !esc }, { k: 'obs', t: 'Observación', oculta: !esc },
  ], [esc]);
  if (!info) return <Card><EmptyState tipo="busqueda" titulo="No se encontró a esta persona" texto={`No hay nadie registrado con la clave ${clave}.`} accion={<Button onClick={() => nav(`${B}/persona`)}>Elegir otra persona</Button>} /></Card>;

  const { g, k } = d, cumplidas = g.gd + g.gn, asig = cumplidas + g.just + g.falla;
  return (
    <>
      <Hoja>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 lg:py-5">
          <Avatar nombre={info.n || clave} clave={clave} foto={fotoDe(clave)} tam="lg" />
          <div className="min-w-0 flex-1 basis-[180px]">
            <h3 className="titulo text-[24px] leading-[1.1] text-balance">{info.n || clave}</h3>
            <p className="mt-0.5 text-[13px] text-tinta2">Clave {clave} · {[CATS[info.cat] || info.cat, info.perm].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="no-imprimir flex w-full flex-wrap items-center gap-x-4 gap-y-1 @[640px]:w-auto">
            <Button variante="secundario" tam="sm" className="max-lg:h-11" onClick={() => nav(`${B}/persona`)} icono={<UserRoundSearch size={16} strokeWidth={TRAZO} />}>Cambiar persona</Button>
            {puedeMenuAdmin('personal') && <Link to={`/admin/personal/${encodeURIComponent(clave)}`} className="inline-flex min-h-11 items-center gap-0.5 text-[13px] font-semibold text-pri no-underline hover:underline">Ficha en Personal<ChevronRight size={15} strokeWidth={TRAZO} aria-hidden /></Link>}
          </div>
        </div>
        <HorasPersona F={F} datos={datos} clave={clave} />
        <Tramo titulo="Asistencia y guardias">
          <Datos filas={[
            ['Partes asistidos', `${fNum(d.n)} (${txtPct(d.n, F.partes.length)})`, `${fNum(d.n - d.cu)} al llamado · ${fNum(d.cu)} en cuartel`],
            ['Puesto por partes', k.n ? `${k.puesto}° de ${k.de}` : '—', k.n ? `${k.puestoCat}° de ${k.deCat} en ${CATS[k.cat] || k.cat}` : undefined],
            ['Guardias cumplidas', fNum(cumplidas), `${fNum(g.gn)} nocturnas · ${fNum(g.gd)} diurnas`],
            ['Cumplimiento de guardias', asig ? txtPct(cumplidas, asig) : '—', `${fNum(g.just)} justificadas · ${fNum(g.falla)} injustificadas`],
            ['Atrasos', fNum(g.atr), g.atr ? `${nf(g.atrMin)} min en total` : undefined],
            ['Primera asistencia', d.pri ? fFecha(d.pri) : '—', d.ult ? `última: ${fFecha(d.ult)}` : undefined],
          ]} />
        </Tramo>
        {d.n > 0 && (
          <div className="grid gap-x-12 border-t border-linea @[760px]:grid-cols-3">
            <Tramo titulo="Actos" className="border-t-0"><ListaBarras filas={d.actos.map(([a, n]) => ({ t: lblActo(a), v: n, txt: txtPct(n, d.n) }))} /></Tramo>
            <Tramo titulo="Días de la semana" className="@[760px]:border-t-0"><ListaBarras filas={DIAS.map((t, i) => ({ t, v: d.dow[i], txt: txtPct(d.dow[i], d.n) }))} /></Tramo>
            <Tramo titulo="Máquinas" className="@[760px]:border-t-0"><ListaBarras filas={MAQS.map((q) => ({ t: q, v: d.maq.get(q) || 0, txt: txtPct(d.maq.get(q) || 0, d.n), color: colorMaquina(q) }))} /></Tramo>
          </div>
        )}
        <Tramo titulo="Detalle">
          <Segmented<'partes' | 'guardias'> etiqueta="Detalle" valor={lista} onCambio={setLista} className="no-imprimir mb-3 @[640px]:w-fit [&>button]:px-3.5 [&>button]:max-lg:h-11"
            opciones={[{ valor: 'partes', texto: plural(d.partes.length, 'parte', 'partes') }, { valor: 'guardias', texto: plural(d.guardias.length, 'guardia', 'guardias') }]} />
          {lista === 'partes'
            ? <DataTable key={'p' + esc} plana columnas={colPartes} filas={d.partes} limite={10} csv={`partes_${clave}_${hoy}.csv`} vacio="Sin partes en este período." />
            : <DataTable key={'g' + esc} plana columnas={colGuardias} filas={d.guardias} limite={10} csv={`guardias_${clave}_${hoy}.csv`} vacio="Sin guardias en este período." />}
        </Tramo>
      </Hoja>
      {partePanel}
    </>
  );
}

/** Una persona dentro del período: horas hombre por mes, asistencia, guardias y detalle. La ruta incluye la clave. */
export default function Persona() {
  const { clave } = useParams();
  return clave ? <Detalle key={clave} clave={clave} /> : <Elegir />;
}
