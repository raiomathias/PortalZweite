import { useMemo } from 'react';
import { Segmented } from '@/components/ui';
import { cubetas, DIAS, FRANJAS, nf, sActos, type NivelActo } from '@/lib/estadisticas';
import { etiquetasDe, leerBloques, leerPuesto, TITULO_GRAN } from '@/lib/estadisticasVistas';
import { plural } from '@/lib/formato';
import { useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Calor } from '../graficos';
import { Multiples } from '../GraficoTiempo';
import { Cifra, CifraMayor, Hoja, ListaBarras, Pareja, TablaDetalle, Tramo } from '../piezas';

/** Actos de servicio: a qué se sale más, cómo cambia en el tiempo y en qué días y horas, por código completo o por familia. */
export default function Actos() {
  const { F, ctx, op, setOp } = useEstadisticas();
  const b = useMemo(() => leerBloques(sActos(F, ctx, op.actoNivel)), [F, ctx, op.actoNivel]);
  const bk = useMemo(() => cubetas(F, ctx.f.gran), [F, ctx.f.gran]);
  if (b.vacio) return <Vacio que="partes" />;
  const fam = op.actoNivel === 'familia', mas = b.kpi('Más frecuente'), tipos = b.kpi(fam ? 'Familias distintas' : 'Tipos de acto distintos'), cod = b.kpi('Con código radial');
  const lista = b.de('Ranking de actos', 'barras')[0].items.map(leerPuesto), resto = (tipos.num ?? 0) - lista.length, sumaResto = F.partes.length - lista.reduce((s, x) => s + x.v, 0);
  const [md] = b.de('Acto × día de la semana (top 10)', 'calor'), [mh] = b.de('Acto × franja horaria (top 10)', 'calor'), [evo] = b.de('Evolución de los actos principales', 'columnas');
  return (
    <Hoja>
      <Tramo>
        <Segmented<NivelActo> etiqueta="Nivel de detalle" valor={op.actoNivel} onCambio={(v) => setOp({ actoNivel: v })} className="no-imprimir mb-6 @[640px]:w-fit [&>button]:px-3.5 max-lg:[&>button]:h-11"
          opciones={[{ valor: 'detalle', texto: 'Código completo' }, { valor: 'familia', texto: 'Por familia' }]} />
        <div className="grid gap-x-12 gap-y-6 @[760px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <CifraMayor valor={mas.texto} texto={fam ? 'Familia más frecuente' : 'Acto más frecuente'} detalle={mas.detalle} />
            <div className="grid grid-cols-3 gap-4 @[760px]:grid-cols-1">
              <Cifra valor={tipos.texto} texto={tipos.etiqueta} />
              <Cifra valor={b.kpi('Concentración top 3').texto} texto={fam ? 'En las 3 familias principales' : 'En los 3 actos principales'} detalle="de todos los partes" />
              <Cifra valor={cod.texto} texto="Partes con código radial" detalle={cod.detalle} />
            </div>
          </div>
          <div>
            <ListaBarras compacta filas={lista.map((x) => ({ t: x.nombre + (x.clave ? ` (${x.clave})` : ''), v: x.v, txt: x.extra }))} />
            {resto > 0 && <p className="mt-3 text-[13px] text-tinta2">{plural(resto, 'tipo menos frecuente suma', 'tipos menos frecuentes suman')} {plural(sumaResto, 'parte', 'partes')} ({nf((sumaResto / F.partes.length) * 100)} %).</p>}
          </div>
        </div>
      </Tramo>
      <Tramo titulo={`Evolución ${TITULO_GRAN[bk.gran]}`} detalle={`${evo.series.some((s) => s.n === 'Otros') ? 'Los 6 más frecuentes y el resto' : 'Cada uno por separado'}, todos con la misma escala.`}>
        <Multiples etiquetas={etiquetasDe(bk)} unidad={['parte', 'partes']} aria="Evolución de los actos principales" series={evo.series.map((s) => ({ n: s.n, c: s.n === 'Otros' ? 'otros' : 'c1', v: s.v.map((v) => v ?? 0) }))} />
      </Tramo>
      <Pareja>
        <Tramo titulo="Por día de la semana" detalle="Los 10 más frecuentes."><Calor filas={md.filas} cols={DIAS} M={md.M} aria="Partes por acto y día de la semana" /></Tramo>
        <Tramo titulo="Por franja horaria" detalle="Según la hora de inicio."><Calor filas={mh.filas} cols={FRANJAS.map((x) => x[0] + ' h')} M={mh.M} aria="Partes por acto y franja horaria" /></Tramo>
      </Pareja>
      <Tramo titulo="Todos los tipos"><TablaDetalle key={op.actoNivel} b={b.de('Detalle por tipo de acto', 'tabla')[0]} detalle={(f) => (f.desc ? String(f.desc) : null)} /></Tramo>
    </Hoja>
  );
}
