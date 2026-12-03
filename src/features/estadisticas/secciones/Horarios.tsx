import { useMemo } from 'react';
import { sHorarios } from '@/lib/estadisticas';
import { Bloques, Seccion } from '../Bloques';
import { useEstadisticas } from '../contexto';

/** Horarios de salida: horas del día con más emergencias, por hora, día, máquina y tipo de acto. */
export default function Horarios() {
  const { F } = useEstadisticas();
  const bloques = useMemo(() => sHorarios(F), [F]);
  return <Seccion><Bloques bloques={bloques} /></Seccion>;
}
