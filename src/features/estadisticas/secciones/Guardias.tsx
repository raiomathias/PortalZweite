import { useMemo } from 'react';
import { sGuardias } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

/** Guardias: cumplimiento, dotación, rankings y noches sin guardia registrada. */
export default function Guardias() {
  const { F, ctx } = useEstadisticas();
  const bloques = useMemo(() => sGuardias(F, ctx), [F, ctx]);
  return <Seccion><Bloques bloques={bloques} /></Seccion>;
}
