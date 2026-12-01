import { useMemo } from 'react';
import { sResumen } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

/** Resumen: indicadores generales, partes en el tiempo, categorías, cuándo ocurren, actos, máquinas y calidad de los datos. */
export default function Resumen() {
  const { F, ctx } = useEstadisticas();
  const bloques = useMemo(() => sResumen(F, ctx), [F, ctx]);
  return <Seccion conTotales={false}><Bloques bloques={bloques} /></Seccion>;
}
