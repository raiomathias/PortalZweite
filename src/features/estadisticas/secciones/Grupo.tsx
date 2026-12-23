import { useMemo } from 'react';
import { cubetas, DIAS, sAspirantes, sCanjes } from '@/lib/estadisticas';
import { etiquetasDe, etiquetasFijas, leerBloques, TITULO_GRAN, txtPct } from '@/lib/estadisticasVistas';
import { colorMaquina, COLOR_CATEGORIA, fNum, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { GraficoConTabla, Multiples } from '../GraficoTiempo';
import { Cifra, CifraMayor, Hoja, ListaBarras, ListaPuestos, Pareja, TablaDetalle, Tramo } from '../piezas';

function Grupo({ calcular, cat, singular, titulo, quienes }: { calcular: typeof sCanjes; cat: Categoria; singular: string; titulo: string; quienes: string }) {
  const { F, ctx } = useEstadisticas();
  const esc = useEsEscritorio();
  const b = useMemo(() => leerBloques(calcular(F, ctx)), [calcular, F, ctx]);
  const bk = useMemo(() => cubetas(F, ctx.f.gran), [F, ctx.f.gran]);
  if (b.vacio) return <Vacio que="partes" />;
  const as = b.kpi('Asistencias (persona-parte)'), con = b.kpi(`${singular} con asistencia`), partes = b.kpi('Partes con al menos 1'), prom = b.kpi('Promedio por parte (donde asisten)'), g = b.kpi('Guardias cumplidas');
  const actos = b.de('Actos a los que asisten', 'barras')[0].items, [dias] = b.de('Día de la semana', 'columnas'), maqs = b.de('Máquinas en las que participan', 'barras')[0].items, total = as.num ?? 0;
  const color = COLOR_CATEGORIA[cat], cinco = 'Evolución por persona (top 5)', tabla = b.de('Detalle por persona', 'tabla')[0], nums = (s: { v: Array<number | null> }) => s.v.map((v) => v ?? 0);
  return (
    <Hoja>
      <Tramo>
        <div className="grid gap-x-12 gap-y-6 @[760px]:grid-cols-[auto_1fr] @[760px]:items-end">
          <CifraMayor valor={as.texto} texto={`Asistencias de ${quienes}`} detalle={as.detalle} />
          <div className="grid grid-cols-2 gap-4 @[520px]:grid-cols-4 @[760px]:border-l @[760px]:border-linea @[760px]:pl-10">
            <Cifra valor={con.texto} texto="Asistieron alguna vez" detalle={con.detalle?.replace(' en la categoría', '')} />
            <Cifra valor={partes.texto} texto="Partes con al menos uno" detalle={partes.detalle} />
            <Cifra valor={prom.texto} texto="Por parte, cuando asisten" />
            <Cifra valor={g.texto} texto="Guardias cumplidas" detalle={g.detalle} />
          </div>
        </div>
      </Tramo>
      {total > 0 && (
        <>
          <Tramo titulo={`Asistencias ${TITULO_GRAN[bk.gran]}`}>
            <GraficoConTabla alto={esc ? 230 : 190} etiquetas={etiquetasDe(bk)} aria={`Asistencias de ${quienes} ${TITULO_GRAN[bk.gran]}`} series={b.de(`${titulo} en el tiempo`, 'columnas')[0].series.map((s) => ({ n: s.n, c: s.c, v: nums(s) }))} />
          </Tramo>
          <Tramo titulo="Quiénes asisten más" detalle="Porcentaje sobre todos los partes del período.">
            <ListaPuestos items={b.de('Ranking por persona', 'barras')[0].items} color={color} vacio="Nadie asistió en este período." />
          </Tramo>
          {b.hay(cinco) && (
            <Tramo titulo="Los 5 primeros en el tiempo" detalle={`Partes de cada persona ${TITULO_GRAN[bk.gran]}, con la misma escala.`}>
              <Multiples etiquetas={etiquetasDe(bk)} unidad={['parte', 'partes']} aria="Partes asistidos por persona" series={b.de(cinco, 'columnas')[0].series.map((s) => ({ n: s.n, c: `cat:${cat}`, v: nums(s) }))} />
            </Tramo>
          )}
          <Pareja>
            <Tramo titulo="Actos a los que asisten"><ListaBarras filas={actos.map((x) => ({ t: x.label, v: x.v, txt: txtPct(x.v, total), color }))} /></Tramo>
            <div className="divide-y divide-linea border-t border-linea">
              <Tramo titulo="Día de la semana" className="border-t-0"><GraficoConTabla alto={130} eje="Día" etiquetas={etiquetasFijas(DIAS)} aria="Asistencias por día de la semana" series={dias.series.map((s) => ({ n: s.n, c: s.c, v: nums(s) }))} /></Tramo>
              <Tramo titulo="Con qué máquinas" detalle="Asistencias en partes donde salió cada una." className="border-t-0"><ListaBarras filas={maqs.map((x) => ({ t: x.label, v: x.v, txt: txtPct(x.v, total), color: colorMaquina(x.label) }))} /></Tramo>
            </div>
          </Pareja>
        </>
      )}
      <Tramo titulo="Todas las personas" detalle={total > 0 ? undefined : 'Nadie de esta categoría asistió a partes en este período.'}>
        <TablaDetalle b={tabla} detalle={(f) => `${f.c} · ${f.dias == null ? 'sin asistencias' : f.dias === 0 ? 'asistió hoy' : `última hace ${fNum(f.dias as number)} ${f.dias === 1 ? 'día' : 'días'}`}`} />
      </Tramo>
    </Hoja>
  );
}
/** Canjes y participantes (confederados). */
export const Canjes = () => <Grupo calcular={sCanjes} cat="confederados" singular="Confederados" titulo="Asistencia de canjes y participantes" quienes="canjes" />;
/** Aspirantes. */
export const Aspirantes = () => <Grupo calcular={sAspirantes} cat="aspirantes" singular="Aspirantes" titulo="Asistencia de aspirantes" quienes="aspirantes" />;
