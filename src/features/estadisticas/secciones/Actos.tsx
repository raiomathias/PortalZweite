import { useMemo } from 'react';
import { sActos, type NivelActo } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { Opciones, useEstadisticas } from '../contexto';

const NIVELES: Array<[NivelActo, string]> = [['detalle', 'Por código completo'], ['familia', 'Por familia (ej. 10-6)']];

/** Actos de servicio: ranking, composición y evolución, por código completo o por familia. */
export default function Actos() {
  const { F, ctx, op, setOp } = useEstadisticas();
  const bloques = useMemo(() => sActos(F, ctx, op.actoNivel), [F, ctx, op.actoNivel]);
  return (
    <Seccion>
      {F.partes.length > 0 && <Opciones etiqueta="Nivel de detalle" valor={op.actoNivel} opciones={NIVELES} onCambio={(v) => setOp({ actoNivel: v })} />}
      <Bloques bloques={bloques} />
    </Seccion>
  );
}
