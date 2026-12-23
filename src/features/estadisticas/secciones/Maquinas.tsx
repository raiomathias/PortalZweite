import { useMemo } from 'react';
import { cubetas, DIAS, FRANJAS, sMaquinas } from '@/lib/estadisticas';
import { etiquetasDe, leerBloques, leerPuesto, TITULO_GRAN, txtPct } from '@/lib/estadisticasVistas';
import { colorMaquina } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Calor } from '../graficos';
import { GraficoConTabla } from '../GraficoTiempo';
import { CifraMayor, Hoja, ListaBarras, Pareja, TablaDetalle, Tramo } from '../piezas';

/** Máquinas: cuánto salió cada una, comparadas lado a lado, cuándo, en qué combinaciones y quién las condujo. */
export default function Maquinas() {
  const { F, ctx, hoy } = useEstadisticas();
  const esc = useEsEscritorio();
  const b = useMemo(() => leerBloques(sMaquinas(F, ctx)), [F, ctx]);
  const bk = useMemo(() => cubetas(F, ctx.f.gran), [F, ctx.f.gran]);
  if (b.vacio) return <Vacio que="partes" />;
  const total = b.kpi('Total de salidas'), uso = b.de('Participación de cada máquina', 'dona')[0].items, media = b.de('Asistentes y duración por máquina', 'mini')[0].items;
  const maqs = uso.map((u) => ({ q: u.label, n: u.v, partes: b.kpi(`${u.label} · salidas`).detalle, lineas: media.find((m) => m.q === u.label)?.lineas ?? [] }));
  const [md] = b.de('Máquina × día de la semana', 'calor'), [mh] = b.de('Máquina × franja horaria', 'calor'), [ma] = b.de('Máquina × tipo de acto (12 más frecuentes)', 'calor');
  const [evo] = b.de('Movimientos de máquinas en el tiempo', 'columnas'), nota = b.de('Salidas por conductor', 'nota')[0];
  const medidas: Array<[string, (m: (typeof maqs)[number]) => string]> = [
    ['Del total de salidas', (m) => txtPct(m.n, total.num ?? 0)], ['En los partes', (m) => (m.partes ?? '').replace(' de los partes', '')],
    ['Asistentes por parte', (m) => (m.lineas[0] ?? '—').replace(' asistentes por parte', '')], ['Duración media', (m) => (m.lineas[1] ?? '—').replace(' de duración media', '')],
  ];
  return (
    <Hoja>
      <Tramo>
        <div className="grid gap-x-12 gap-y-6 @[760px]:grid-cols-[auto_minmax(0,1fr)] @[760px]:items-end">
          <CifraMayor valor={total.texto} texto="Salidas de máquinas" detalle={total.detalle} />
          <table className="w-full table-fixed text-[13px]">
            <caption className="sr-only">Comparación entre máquinas</caption>
            <thead><tr><td className="w-[34%]" />{maqs.map((m) => <th key={m.q} scope="col" className="pb-1.5 text-right font-semibold"><i aria-hidden className="mr-1.5 inline-block size-2.5 rounded-[3px]" style={{ background: colorMaquina(m.q) }} />{m.q}</th>)}</tr></thead>
            <tbody>
              <tr className="border-t border-linea/70"><th scope="row" className="py-1 text-left font-normal text-tinta2">Salidas</th>{maqs.map((m) => <td key={m.q} className="titulo text-right text-[26px] leading-tight tabular-nums">{m.n.toLocaleString('es-CL')}</td>)}</tr>
              {medidas.map(([t, v]) => <tr key={t} className="border-t border-linea/70"><th scope="row" className="py-1.5 text-left font-normal text-tinta2">{t}</th>{maqs.map((m) => <td key={m.q} className="py-1.5 text-right font-semibold tabular-nums">{v(m)}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </Tramo>
      <Tramo titulo={`Salidas ${TITULO_GRAN[bk.gran]}`}>
        <GraficoConTabla alto={esc ? 250 : 200} etiquetas={etiquetasDe(bk)} aria={`Salidas de máquinas ${TITULO_GRAN[bk.gran]}`} csv={`estadisticas_maquinas_${hoy}.csv`} series={evo.series.map((s) => ({ n: s.n, c: s.c, v: s.v.map((v) => v ?? 0) }))} />
      </Tramo>
      <Pareja>
        <Tramo titulo="Por día de la semana"><Calor filas={md.filas} cols={DIAS} M={md.M} aria="Salidas por máquina y día de la semana" /></Tramo>
        <Tramo titulo="Por franja horaria"><Calor filas={mh.filas} cols={FRANJAS.map((x) => x[0] + ' h')} M={mh.M} aria="Salidas por máquina y franja horaria" /></Tramo>
      </Pareja>
      <Pareja>
        <Tramo titulo="Qué máquinas salen juntas" detalle="Combinaciones en un mismo parte.">
          <ListaBarras filas={b.de('Combinaciones de máquinas', 'barras')[0].items.map(leerPuesto).map((x) => ({ t: x.nombre, v: x.v, txt: x.extra }))} />
        </Tramo>
        <Tramo titulo="A qué actos va cada una" detalle="Los 12 actos más frecuentes."><Calor filas={ma.filas} cols={ma.cols} M={ma.M} aria="Salidas por tipo de acto y máquina" /></Tramo>
      </Pareja>
      <Tramo titulo="Salidas por conductor" detalle="Según los partes registrados en la app.">
        <TablaDetalle b={b.de('Salidas por conductor', 'tabla')[0]} />
        {nota && <p className="mt-3 text-[13px] text-tinta2">{nota.texto}</p>}
      </Tramo>
    </Hoja>
  );
}
