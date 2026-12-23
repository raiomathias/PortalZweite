import { useMemo } from 'react';
import { DIAS, sHorarios } from '@/lib/estadisticas';
import { etiquetasFijas, leerBloques, leerPuesto } from '@/lib/estadisticasVistas';
import { colorMaquina, fNum, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Calor } from '../graficos';
import { GraficoConTabla } from '../GraficoTiempo';
import { Cifra, CifraMayor, Hoja, ListaBarras, Pareja, TablaDetalle, Tramo } from '../piezas';

const hora = (h: number) => `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`;

/** Horarios de salida: a qué hora empiezan las emergencias, por día de la semana, máquina y tipo de acto. */
export default function Horarios() {
  const { F, hoy } = useEstadisticas();
  const esc = useEsEscritorio();
  const b = useMemo(() => leerBloques(sHorarios(F)), [F]);
  if (b.vacio) return <Vacio que="partes" texto={F.partes.length ? b.vacio.titulo : undefined} />;
  const mas = b.kpi('Hora más común'), franja = b.kpi('Franja más activa'), diurnas = b.kpi('Diurnas (08–20 h)'), con = b.kpi('Partes con hora');
  const [dia] = b.de('Salidas por hora del día', 'columnas'), [calor] = b.de('Hora × día de la semana', 'calor'), filasHora = b.de('Detalle por hora', 'tabla')[0].filas;
  const comunes = b.de('Horarios más comunes', 'barras')[0].items.map(leerPuesto), franjas = b.de('Salidas por franja del día', 'dona')[0].items;
  const totalFranjas = franjas.reduce((s, x) => s + x.v, 0);
  return (
    <Hoja>
      <Tramo>
        <div className="grid gap-x-12 gap-y-6 @[760px]:grid-cols-[auto_1fr] @[760px]:items-end">
          <CifraMayor valor={<span className="whitespace-nowrap max-sm:text-[44px]">{mas.texto}</span>} texto="Hora más común" detalle={mas.detalle} />
          <div className="grid grid-cols-3 gap-4 @[760px]:border-l @[760px]:border-linea @[760px]:pl-10">
            <Cifra valor={<span className="whitespace-nowrap">{franja.texto}</span>} texto="Franja más activa" detalle={franja.detalle} />
            <Cifra valor={diurnas.texto} texto="Diurnas (08–20 h)" detalle={diurnas.detalle} />
            <Cifra valor={con.texto} texto="Partes con hora" detalle={con.detalle} />
          </div>
        </div>
      </Tramo>
      <Tramo titulo="Salidas por hora del día" detalle="Según la hora de inicio de cada parte.">
        <GraficoConTabla alto={esc ? 230 : 190} etiquetas={etiquetasFijas(dia.labels, (_, h) => hora(h))} eje="Hora" aria="Partes por hora de inicio" csv={`estadisticas_horarios_${hoy}.csv`}
          series={[{ n: 'Partes', c: 'c1', v: dia.series[0].v.map((v) => v ?? 0) }]}
          extra={[{ t: '% del total', v: (i) => `${fNum(filasHora[i].pct as number, 1)} %` }, { t: 'Asist. prom.', v: (i) => filasHora[i].as as number }, { t: 'Duración prom. (min)', v: (i) => filasHora[i].dur as number }]} />
      </Tramo>
      <Pareja>
        <Tramo titulo="Horarios más comunes">
          <ol className="text-[13px]">
            {comunes.map((x) => {
              const lugar = 1 + comunes.filter((y) => y.v > x.v).length;
              return (
                <li key={x.nombre} className="grid grid-cols-[22px_auto_minmax(0,1fr)_28px_46px] items-center gap-3 border-t border-linea/70 py-2 first:border-t-0">
                  <span className="text-right font-semibold text-tinta2 tabular-nums">{lugar}</span><span className="whitespace-nowrap tabular-nums">{x.nombre}</span>
                  <span aria-hidden className="h-1.5"><i className="block h-full rounded-r-[3px] bg-c1" style={{ width: `${(x.v / comunes[0].v) * 100}%` }} /></span>
                  <b className="text-right font-semibold tabular-nums">{x.valor}</b><span className="text-right text-tinta2 tabular-nums">{x.extra}</span>
                </li>
              );
            })}
          </ol>
        </Tramo>
        <div className="divide-y divide-linea border-t border-linea">
          <Tramo titulo="Franja del día" className="border-t-0">
            <ListaBarras filas={franjas.map((x) => ({ t: x.label, v: x.v, txt: `${fNum((x.v / Math.max(totalFranjas, 1)) * 100)} %` }))} />
          </Tramo>
          <Tramo titulo="Hora más común por máquina" className="border-t-0">
            <dl className="text-[13px]">
              {b.de('Hora más común por máquina', 'mini')[0].items.map((m) => (
                <div key={m.q} className="flex items-baseline gap-3 border-t border-linea/70 py-2 first:border-t-0">
                  <dt className="flex w-14 shrink-0 items-center gap-1.5 font-semibold"><i aria-hidden className="size-2.5 rounded-[3px]" style={{ background: colorMaquina(m.q) }} />{m.q}</dt>
                  <dd className="min-w-0 flex-1">{m.lineas.map((l, i) => <span key={l} className={i ? 'block text-tinta2' : 'block'}>{l}</span>)}</dd>
                </div>
              ))}
            </dl>
          </Tramo>
        </div>
      </Pareja>
      <Tramo titulo="Hora × día de la semana" detalle={`Cantidad de partes${con.num != null && F.partes.length > con.num ? `; ${plural(F.partes.length - con.num, 'parte', 'partes')} sin hora no se cuentan` : ''}.`}>
        {esc ? <Calor filas={DIAS} cols={dia.labels} M={DIAS.map((_, d) => calor.M.map((r) => r[d]))} aria="Partes por día de la semana y hora" /> : <Calor filas={calor.filas} cols={DIAS} M={calor.M} aria="Partes por hora y día de la semana" />}
      </Tramo>
      <Tramo titulo="Hora más común por tipo de acto" detalle="Los 15 actos más frecuentes.">
        <TablaDetalle b={b.de('Hora más común por tipo de acto', 'tabla')[0]} detalle={(f) => `${f.hora}`} />
      </Tramo>
    </Hoja>
  );
}
