import { useMemo } from 'react';
import { sAspirantes, sCanjes } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

function Grupo({ calcular }: { calcular: typeof sCanjes }) {
  const { F, ctx } = useEstadisticas();
  const bloques = useMemo(() => calcular(F, ctx), [calcular, F, ctx]);
  return <Seccion><Bloques bloques={bloques} /></Seccion>;
}
/** Canjes y participantes (confederados). */
export const Canjes = () => <Grupo calcular={sCanjes} />;
/** Aspirantes. */
export const Aspirantes = () => <Grupo calcular={sAspirantes} />;
