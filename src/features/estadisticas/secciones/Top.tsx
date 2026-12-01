import { useMemo } from 'react';
import { sTop, type MetricaTop } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { Opciones, OPCIONES_CATEGORIA, useEstadisticas } from '../contexto';

const METRICAS: Array<[MetricaTop, string]> = [['partes', 'Partes'], ['guardias', 'Guardias'], ['combinado', 'Combinado']];

/** Mejores asistencias: los 10 primeros por partes, guardias o ambos, y el ranking completo. */
export default function Top() {
  const { F, ctx, op, setOp } = useEstadisticas();
  const bloques = useMemo(() => sTop(F, ctx, op.topMetrica, op.topCat), [F, ctx, op.topMetrica, op.topCat]);
  const hayDatos = F.partes.length > 0 || F.guardias.length > 0;
  return (
    <Seccion>
      {hayDatos && (
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Opciones etiqueta="Ordenar por" valor={op.topMetrica} opciones={METRICAS} onCambio={(v) => setOp({ topMetrica: v })} />
          <Opciones etiqueta="Categoría" valor={op.topCat} opciones={OPCIONES_CATEGORIA} onCambio={(v) => setOp({ topCat: v })} />
        </div>
      )}
      <Bloques bloques={bloques} />
    </Seccion>
  );
}
