import { useQueries } from '@tanstack/react-query';
import { BedDouble } from 'lucide-react';
import * as api from '@/api';
import type { Persona } from '@/api/types';
import { Button, Card, TRAZO } from '@/components/ui';
import { esHora, fFecha } from '@/lib/fechas';
import { nombreCorto, plural } from '@/lib/formato';
import { leerIntegrante } from '@/lib/guardiaEstado';
import { cubreMomento, guardiasPosibles } from '@/lib/guardiaHorario';
import type { FormEmergencia } from './modelo';

/** Agrega de una vez a quienes estaban de guardia a la hora de inicio. Siempre con un toque: no todos salen al llamado. */
export function BloqueDeGuardia({ f, excluir, conocidos, onAgregar }: { f: FormEmergencia; /** Ya marcados o en actividad. */ excluir: Set<string>; /** Claves del directorio. */ conocidos: { has: (clave: string) => boolean }; onAgregar: (p: Persona[]) => void }) {
  const listo = !!f.fecha && esHora(f.horaInicio);
  const qs = useQueries({ queries: (listo ? guardiasPosibles(f.fecha) : []).map((g) => ({ queryKey: ['guardia', g.fecha, g.tipo], queryFn: () => api.pdObtenerGuardia(g.fecha, g.tipo), staleTime: 60_000, retry: false })) });
  if (!listo) return <p className="text-[12.5px] text-tinta2">Con la fecha y la hora de inicio podrás agregar de una vez a quienes estaban de guardia.</p>;
  const guardias = qs.flatMap((q) => (q.data && cubreMomento(q.data, f.fecha, f.horaInicio) ? [q.data] : []));
  if (!guardias.length) return null;
  const gente = new Map<string, Persona>();
  for (const g of guardias) for (const i of g.integrantes) {
    const e = leerIntegrante(i.de_turno, i.observacion).estado;
    if ((e === 'presente' || e === 'apoyo') && conocidos.has(i.clave)) gente.set(i.clave, { clave: i.clave, nombre: i.nombre, foto_url: i.foto_url ?? null });
  }
  const faltan = [...gente.values()].filter((p) => !excluir.has(p.clave));
  if (!faltan.length) return null;
  return (
    <Card className="flex flex-col gap-2.5" data-de-guardia>
      <p className="text-[13px] text-tinta2"><b className="block text-[14px] text-tinta">De guardia a las {f.horaInicio}</b>{guardias.map((g) => `${g.tipo} del ${fFecha(g.fecha)}`).join(' y ')}: {faltan.map((p) => nombreCorto(p.nombre)).join(', ')}.</p>
      <Button variante="secundario" icono={<BedDouble size={17} strokeWidth={TRAZO} />} onClick={() => onAgregar(faltan)}>Agregar a {plural(faltan.length, 'persona', 'personas')} de guardia</Button>
      <p className="text-[12.5px] text-tinta2">Después desmarca a quien no asistió.</p>
    </Card>
  );
}
