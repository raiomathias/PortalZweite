import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSesion } from '@/auth/sesion';
import { cubetas, DIAS, sGuardias } from '@/lib/estadisticas';
import { etiquetasDe, etiquetasFijas, leerBloques, TITULO_GRAN } from '@/lib/estadisticasVistas';
import { fFecha } from '@/lib/fechas';
import { useEsEscritorio } from '@/lib/hooks';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Lineas } from '../graficos';
import { ConTabla, GraficoConTabla } from '../GraficoTiempo';
import { Cifra, CifraMayor, Datos, Desplegable, Hoja, ListaPuestos, Pareja, Reparto, Selector, TablaDetalle, Tramo } from '../piezas';

/** Rankings disponibles: opción, tarjeta de `sGuardias`, qué lista dentro de ella y qué decir si no hay nadie. */
const RANKINGS = {
  g: ['Guardias cumplidas', 'Más guardias cumplidas (top 10)', 0, 'Nadie cumplió guardias en el período.'],
  jefe: ['Veces como jefe de guardia', 'Jefes de guardia y conductores', 0, 'Sin jefes de guardia registrados.'],
  cond: ['Veces como conductor', 'Jefes de guardia y conductores', 1, 'Sin conductores registrados.'],
  apoyo: ['Apoyos', 'Más apoyos (top 10)', 0, 'Sin apoyos en el período.'],
  just: ['Inasistencias justificadas', 'Más inasistencias justificadas (top 10)', 0, 'Sin inasistencias justificadas en el período.'],
  falla: ['Inasistencias injustificadas', 'Más inasistencias injustificadas (top 10)', 0, 'Sin inasistencias injustificadas en el período.'],
  atrMin: ['Minutos de atraso', 'Más minutos de atraso (top 10)', 0, 'Sin atrasos registrados en el período.'],
  atr: ['Cantidad de atrasos', 'Más atrasos (top 10)', 0, 'Sin atrasos registrados en el período.'],
} as const;
type Ranking = keyof typeof RANKINGS;

/** Indicadores de guardias: si se cubren, con cuánta gente, quiénes las cumplen y qué noches faltan. */
export default function Guardias() {
  const { F, ctx } = useEstadisticas();
  const esc = useEsEscritorio();
  const { puedeMenuAdmin } = useSesion();
  const [rk, setRk] = useState<Ranking>('g');
  const b = useMemo(() => leerBloques(sGuardias(F, ctx)), [F, ctx]);
  const bk = useMemo(() => cubetas({ partes: [], guardias: F.guardias }, ctx.f.gran), [F, ctx.f.gran]);
  if (b.vacio) return <Vacio que="guardias" />;
  const k = b.kpi, reg = k('Guardias registradas'), pres = k('Presencias (de turno)'), jus = k('Inasistencias justificadas'), fal = k('Inasistencias injustificadas'), noches = k('Noches con guardia registrada'), atr = k('Atrasos');
  const nums = (v: Array<number | null>) => v.map((x) => x ?? 0), por = TITULO_GRAN[bk.gran], etiquetas = etiquetasDe(bk);
  const [evo] = b.de('Guardias en el tiempo', 'columnas'), [dot] = b.de('Integrantes presentes por guardia', 'lineas'), [dias] = b.de('Guardias por día de la semana', 'columnas');
  const [, titulo, n, nadie] = RANKINGS[rk], falta = b.de('Noches sin guardia registrada', 'texto')[0], fechas = b.de('Noches sin guardia registrada', 'detalle')[0];
  const desde = ctx.f.desde || F.guardias.reduce((m, g) => (g.f < m ? g.f : m), F.guardias[0].f), hasta = ctx.f.hasta || F.guardias.reduce((m, g) => (g.f > m ? g.f : m), '');
  return (
    <Hoja>
      <Tramo>
        {puedeMenuAdmin('guardias') && <Link to="/admin/guardias" className="no-imprimir -mt-1 mb-3 inline-flex min-h-11 items-center text-[13px] font-semibold text-pri no-underline hover:underline lg:min-h-8">Ver el calendario de guardias</Link>}
        <div className="grid gap-x-12 gap-y-6 @[640px]:grid-cols-[auto_1fr] @[640px]:items-end">
          <CifraMayor valor={reg.texto} texto="Guardias registradas" detalle={reg.detalle} />
          <div className="grid grid-cols-3 gap-4 @[640px]:border-l @[640px]:border-linea @[640px]:pl-10">
            <Cifra valor={k('Cumplimiento').texto} texto="Cumplimiento" detalle="turnos asignados con la persona presente" />
            <Cifra valor={noches.detalle?.replace(' del período', '') ?? '—'} texto="Noches con guardia" detalle={noches.texto} />
            <Cifra valor={(pres.detalle ?? '').replace(' por guardia', '')} texto="Presentes por guardia" detalle={`${k('Personas distintas').texto} personas distintas`} />
          </div>
        </div>
      </Tramo>
      <Tramo titulo={`Guardias ${por}`}>
        <GraficoConTabla alto={esc ? 230 : 190} etiquetas={etiquetas} aria={`Guardias ${por}`} series={evo.series.map((s) => ({ n: s.n, c: s.c, v: nums(s.v) }))} />
      </Tramo>
      <Pareja>
        <Tramo titulo="Presentes por guardia" detalle={`Promedio ${por}.`}>
          <ConTabla leyenda={dot.series} cols={['Período', ...dot.series.map((s) => s.n)]} filas={etiquetas.map((e, i) => [e.larga, ...dot.series.map((s) => s.v[i] ?? '—')])}>
            <Lineas labels={dot.labels} series={dot.series} aria={`Promedio de presentes por guardia ${por}`} />
          </ConTabla>
        </Tramo>
        <Tramo titulo="Día de la semana">
          <GraficoConTabla alto={180} eje="Día" etiquetas={etiquetasFijas(DIAS)} aria="Guardias por día de la semana" series={dias.series.map((s) => ({ n: s.n, c: s.c, v: nums(s.v) }))} />
        </Tramo>
      </Pareja>
      <Tramo titulo="Turnos asignados">
        <div className="grid gap-x-12 gap-y-4 @[760px]:grid-cols-2 @[760px]:items-start">
          <Reparto aria="Turnos asignados" partes={[
            { t: 'Presentes', v: pres.num ?? 0, txt: pres.texto, color: 'var(--pz-c1)' }, { t: 'Inasistencias justificadas', v: jus.num ?? 0, txt: jus.texto, color: 'var(--pz-c1b)' }, { t: 'Inasistencias injustificadas', v: fal.num ?? 0, txt: fal.texto, color: 'var(--pz-c4)' },
          ]} />
          <Datos columnas={1} filas={[['Atrasos', atr.texto, atr.detalle], ['Apoyos', k('Apoyos').texto, k('Apoyos').detalle]]} />
        </div>
      </Tramo>
      <Tramo titulo="Los 10 primeros" accion={<Selector etiqueta="Por" valor={rk} opciones={(Object.keys(RANKINGS) as Ranking[]).map((x) => [x, RANKINGS[x][0]])} onCambio={setRk} />}>
        <ListaPuestos items={b.de(titulo, 'barras')[n]?.items ?? []} vacio={nadie} />
      </Tramo>
      <Tramo titulo="Todas las personas"><TablaDetalle b={b.de('Detalle por persona', 'tabla')[0]} /></Tramo>
      <Tramo titulo="Noches sin guardia registrada" detalle={`Del ${fFecha(desde)} al ${fFecha(hasta)}. Sirve para detectar guardias que faltan por cargar.`}>
        <p className="text-[14px]">{fechas ? falta.texto.replace('noche(s)', parseInt(falta.texto, 10) === 1 ? 'noche' : 'noches').replace('tienen', falta.texto.startsWith('1 ') ? 'tiene' : 'tienen') : 'Todas las noches del período tienen guardia registrada.'}</p>
        {fechas && <Desplegable resumen="Ver fechas">{fechas.texto}</Desplegable>}
      </Tramo>
    </Hoja>
  );
}
