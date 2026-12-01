import { useMemo } from 'react';
import { sAsistencia } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { Opciones, OPCIONES_CATEGORIA, useEstadisticas } from '../contexto';

/** Asistencia general: participación por categoría, histograma, partes más concurridos y detalle por persona. */
export default function Asistencia() {
  const { F, ctx, op, setOp } = useEstadisticas();
  const bloques = useMemo(() => sAsistencia(F, ctx, op.genCat), [F, ctx, op.genCat]);
  return (
    <Seccion>
      <Bloques bloques={bloques} ranuras={{ genCat: <Opciones etiqueta="Categoría" valor={op.genCat} opciones={OPCIONES_CATEGORIA} onCambio={(v) => setOp({ genCat: v })} /> }} />
    </Seccion>
  );
}
