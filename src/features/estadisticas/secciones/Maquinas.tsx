import { useMemo } from 'react';
import { sMaquinas } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

/** Movimientos de máquinas: salidas por carro, combinaciones y cruces por día, franja y tipo de acto. */
export default function Maquinas() {
  const { F, ctx } = useEstadisticas();
  const bloques = useMemo(() => sMaquinas(F, ctx), [F, ctx]);
  return <Seccion><Bloques bloques={bloques} /></Seccion>;
}
