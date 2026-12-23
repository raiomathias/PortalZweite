import { useMemo } from 'react';
import type { DatosStats, Filtrado } from '@/lib/estadisticas';
import { etiquetaMes, horasDePersona } from '@/lib/estadisticasVistas';
import { plural } from '@/lib/formato';
import { txtHoras } from '@/lib/horasHombre';
import { GraficoConTabla } from './GraficoTiempo';
import { CifraMayor, Datos, RepartoHoras, Tramo } from './piezas';

/**
 * Horas hombre de una persona en el período: total, lugar entre sus compañeros y horas de cada mes.
 * Es la misma pieza en Estadísticas › Por persona y en la ficha de Personal.
 */
export function HorasPersona({ F, datos, clave }: { F: Filtrado; datos: DatosStats; clave: string }) {
  const h = useMemo(() => horasDePersona(F, datos, clave), [F, datos, clave]);
  const etiquetas = useMemo(() => h.meses.map((m, i) => etiquetaMes(m.mes, i === 0)), [h.meses]);
  const con = h.meses.filter((m) => m.total > 0).length;
  return (
    <>
      <Tramo>
        <div className="grid gap-x-12 gap-y-5 @[640px]:grid-cols-[1fr_minmax(260px,1fr)] @[640px]:items-end">
          <CifraMayor valor={txtHoras(h.total)} texto="Horas hombre en el período"
            detalle={h.puesto ? `${h.puesto}° de ${h.de} personas con horas · ${plural(h.partes, 'parte', 'partes')} con duración` : 'Sin partes con duración en este período'} />
          <RepartoHoras h={h} />
        </div>
      </Tramo>
      <Tramo titulo="Horas por mes">
        <GraficoConTabla etiquetas={etiquetas} aria="Horas hombre de la persona por mes" txt={(n) => txtHoras(n * 60)}
          series={[{ n: 'Al llamado', c: 'c1', v: h.meses.map((m) => m.llamado / 60) }, { n: 'Cubriendo cuartel', c: 'cuartel', v: h.meses.map((m) => m.cuartel / 60) }]}
          nota={(i) => plural(h.meses[i].partes, 'parte', 'partes')} extra={[{ t: 'Partes', v: (i) => h.meses[i].partes }]} />
        <Datos className="mt-3" filas={[
          ['Promedio en los meses que asistió', con ? txtHoras(h.total / con) : '—'],
          ['Mes con más horas', h.mejor ? txtHoras(h.mejor.total) : '—', h.mejor ? etiquetaMes(h.mejor.mes, true).larga : undefined],
          [`Promedio de ${h.categoria || 'su categoría'}`, txtHoras(h.promedioCat), 'por persona en el período'],
          ['Promedio de la Compañía', txtHoras(h.promedio), 'por persona en el período'],
        ]} />
      </Tramo>
    </>
  );
}
