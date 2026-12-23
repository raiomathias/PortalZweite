import { useMemo } from 'react';
import { Segmented } from '@/components/ui';
import { sTop, type Bloque, type MetricaTop } from '@/lib/estadisticas';
import { leerBloques } from '@/lib/estadisticasVistas';
import { OPCIONES_CATEGORIA, useEstadisticas } from '../contexto';
import { Vacio } from '../Filtros';
import { Hoja, ListaPuestos, Selector, TablaDetalle, Tramo } from '../piezas';

const LISTA: Record<MetricaTop, string> = { partes: 'asistencias a emergencias', guardias: 'guardias cumplidas', combinado: 'asistencias + guardias' };
const TITULO: Record<MetricaTop, string> = { partes: 'Quiénes más asisten a emergencias', guardias: 'Quiénes más guardias cumplen', combinado: 'Más asistencias y guardias sumadas' };

/** Ranking de asistencia: los 10 primeros por partes, guardias o ambos, y la lista completa. */
export default function Top() {
  const { F, ctx, op, setOp } = useEstadisticas();
  const bloques = useMemo(() => sTop(F, ctx, op.topMetrica, op.topCat), [F, ctx, op.topMetrica, op.topCat]);
  const b = useMemo(() => leerBloques(bloques), [bloques]);
  if (b.vacio) return <Vacio que="registros" />;
  const t = `Top 10 · ${LISTA[op.topMetrica]}`, nota = b.de(t, 'nota')[0], lista = b.de(t, 'barras')[0]?.items ?? [];
  const base = (bloques.find((x) => x.tipo === 'tarjeta' && x.titulo === t) as Extract<Bloque, { tipo: 'tarjeta' }>).sub;
  return (
    <Hoja>
      <Tramo>
        <div className="no-imprimir mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented<MetricaTop> etiqueta="Ordenar por" valor={op.topMetrica} onCambio={(v) => setOp({ topMetrica: v })} className="max-sm:w-full [&>button]:px-4 max-lg:[&>button]:h-11"
            opciones={[{ valor: 'partes', texto: 'Partes' }, { valor: 'guardias', texto: 'Guardias' }, { valor: 'combinado', texto: 'Ambos' }]} />
          <Selector etiqueta="Categoría" valor={op.topCat} opciones={OPCIONES_CATEGORIA} onCambio={(v) => setOp({ topCat: v })} />
        </div>
        <h3 className="titulo text-[20px] leading-tight">{TITULO[op.topMetrica]}</h3>
        <p className="mb-3 text-[13px] text-tinta2">{base}</p>
        <ListaPuestos items={lista} vacio={nota?.texto ?? 'Nadie con registros en este filtro.'} />
        {lista.length > 0 && nota && <p className="mt-3 text-[13px] text-tinta2">{nota.texto}</p>}
      </Tramo>
      <Tramo titulo="Ranking completo"><TablaDetalle key={op.topMetrica + op.topCat} b={b.de('Ranking completo', 'tabla')[0]} /></Tramo>
    </Hoja>
  );
}
