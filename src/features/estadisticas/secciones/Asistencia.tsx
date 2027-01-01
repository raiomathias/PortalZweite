import { useMemo } from 'react';
import { CAT_ORD, CATS, cubetas, sAsistencia } from '@/lib/estadisticas';
import { etiquetasDe, etiquetasFijas, leerBloques, TITULO_GRAN } from '@/lib/estadisticasVistas';
import { COLOR_CATEGORIA, fNum, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { useEstadisticas } from '../contexto';
import { GraficoConTabla } from '../GraficoTiempo';
import { CifraMayor, Reparto, Tramo } from '../piezas';

/** «51 de 53». Quien cambió de categoría puede dejar más asistentes que miembros actuales («11 de 4»): ahí va solo la cantidad. */
function deTotal(t: string): string {
  const [n, m] = t.replace(' personas', '').split(' de ');
  return m && Number(n.replace(/\./g, '')) <= Number(m.replace(/\./g, '')) ? `${n} de ${m}` : n;
}

/** Cuánta asistencia hubo, de qué categorías y cómo cambia en el tiempo. */
export function AsistenciaPorCategoria() {
  const { F, ctx } = useEstadisticas();
  const esc = useEsEscritorio();
  const b = useMemo(() => leerBloques(sAsistencia(F, ctx, 'todas')), [F, ctx]);
  const bk = useMemo(() => cubetas(F, ctx.f.gran), [F, ctx.f.gran]);
  if (b.vacio) return null;
  const ll = b.kpi('Al llamado'), cu = b.kpi('Cubriendo cuartel'), total = (ll.num ?? 0) + (cu.num ?? 0);
  const [evo] = b.de('Asistencias por categoría en el tiempo', 'columnas');
  return (
    <>
      <Tramo>
        <div className="grid gap-x-12 gap-y-6 @[640px]:grid-cols-[1fr_minmax(260px,1fr)] @[640px]:items-end">
          <CifraMayor valor={fNum(total)} texto="Asistencias" detalle="Una por persona y parte." />
          <Reparto aria="Asistencias según dónde estuvieron" partes={[{ t: 'Al llamado', v: ll.num ?? 0, txt: ll.texto, color: 'var(--pz-c1)' }, { t: `Cubriendo cuartel${/en ([\d.]+ partes)/.test(cu.detalle ?? '') ? `, en ${/en ([\d.]+ partes)/.exec(cu.detalle!)![1]}` : ''}`, v: cu.num ?? 0, txt: cu.texto, color: 'var(--pz-c1b)' }]} />
        </div>
      </Tramo>
      <Tramo titulo="Por categoría" detalle="Personas: cuántas asistieron, del total actual de cada categoría.">
        <table className="w-full text-[13.5px]">
          <thead><tr className="text-[12px] text-tinta2"><th scope="col" className="pb-1.5 text-left font-normal">Categoría</th><th scope="col" className="pb-1.5 pl-3 text-right font-normal">Personas</th><th scope="col" className="pb-1.5 pl-3 text-right font-normal">Asistencias</th><th scope="col" className="pb-1.5 pl-3 text-right font-normal">Del total</th></tr></thead>
          <tbody>
            {CAT_ORD.map((c) => {
              const k = b.kpi(CATS[c]), [personas, parte] = (k.detalle ?? '').split(' · ');
              return (
                <tr key={c} className="border-t border-linea/70">
                  <th scope="row" className="py-2 text-left font-medium"><i aria-hidden className="mr-2 inline-block size-2.5 rounded-[3px]" style={{ background: COLOR_CATEGORIA[c as Categoria] }} />{CATS[c]}</th>
                  <td className="py-2 text-right text-tinta2 tabular-nums">{deTotal(personas)}</td><td className="py-2 text-right font-semibold tabular-nums">{k.texto}</td><td className="py-2 pl-3 text-right whitespace-nowrap text-tinta2 tabular-nums">{parte}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tramo>
      <Tramo titulo={`Asistencias ${TITULO_GRAN[bk.gran]}`}>
        <GraficoConTabla alto={esc ? 250 : 200} etiquetas={etiquetasDe(bk)} aria={`Asistencias por categoría ${TITULO_GRAN[bk.gran]}`} series={evo.series.map((s) => ({ n: s.n, c: s.c, v: s.v.map((v) => v ?? 0) }))} />
      </Tramo>
    </>
  );
}
/** Partes según cuántas personas asistieron. */
export function CuantosVan() {
  const { F, ctx } = useEstadisticas();
  const b = useMemo(() => leerBloques(sAsistencia(F, ctx, 'todas')), [F, ctx]);
  if (b.vacio) return null;
  const [hist] = b.de('Asistentes por parte (histograma)', 'columnas');
  return (
    <Tramo>
      <GraficoConTabla alto={190} eje="Asistentes" etiquetas={etiquetasFijas(hist.labels, (t) => `${t} asistentes`)} aria="Partes por cantidad de asistentes" series={[{ n: 'Partes', c: 'c1', v: hist.series[0].v.map((v) => v ?? 0) }]} />
    </Tramo>
  );
}
