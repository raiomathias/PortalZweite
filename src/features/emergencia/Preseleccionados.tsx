import { useQuery } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react';
import * as api from '@/api';
import type { Persona, Preseleccionado } from '@/api/types';
import { Avatar, Card, Marca, MarcaCuartel, TRAZO } from '@/components/ui';
import { esHora } from '@/lib/fechas';
import { CATEGORIAS, nombreCorto, plural, type Categoria } from '@/lib/formato';
import { CATS_UI, type FormEmergencia } from './modelo';

const esCategoria = (c: string): c is Categoria => c in CATEGORIAS;

/**
 * Personas con lista por preselección (capacitación u otra actividad) en el horario del parte. El servidor las agrega solas
 * como «cubrió cuartel»; aquí solo se ven. Quien fue a la emergencia se marca y pasa a la asistencia normal («al llamado»).
 */
export function usePreseleccionados(f: FormEmergencia) {
  const listo = !!f.fecha && esHora(f.horaInicio);
  const ht = esHora(f.horaTermino) ? f.horaTermino : '';
  const q = useQuery({
    queryKey: ['preseleccionados', f.fecha, f.horaInicio, ht],
    queryFn: () => api.pdPreseleccionadosPara(f.fecha, f.horaInicio, ht),
    enabled: listo, staleTime: 60_000, retry: false,
  });
  const marcados = new Set(CATS_UI.flatMap((c) => f.asistentes[c].map((p) => p.clave)));
  const lista = listo && Array.isArray(q.data) ? q.data : [];
  /** Los que no figuran ya en la asistencia: quedarán cubriendo cuartel. */
  const pendientes = lista.filter((p) => !marcados.has(p.clave));
  return { lista, pendientes };
}

/** Pasa a un preseleccionado a la asistencia normal (fue a la emergencia). */
export function fueAlLlamado(f: FormEmergencia, p: Preseleccionado): Partial<FormEmergencia> {
  const c: Categoria = esCategoria(p.categoria) ? p.categoria : 'activos';
  const persona: Persona = { clave: p.clave, nombre: p.nombre, foto_url: null };
  return { asistentes: { ...f.asistentes, [c]: [...f.asistentes[c], persona] }, cuartel: f.cuartel.filter((x) => x !== p.clave) };
}

export function BloquePreseleccionados({ f, cambiar, pendientes }: { f: FormEmergencia; cambiar: (c: Partial<FormEmergencia>) => void; pendientes: Preseleccionado[] }) {
  if (!pendientes.length) return null;
  return (
    <Card className="flex flex-col gap-2.5" data-preseleccionados>
      <div className="flex items-center gap-2">
        <CalendarCheck size={18} strokeWidth={TRAZO} className="shrink-0 text-pri" />
        <span className="flex-1 text-[13px] font-semibold text-tinta2">En actividad institucional · {pendientes.length}</span>
      </div>
      <p className="text-[12.5px] text-tinta2">
        Tienen lista por preselección y quedan como <b className="font-semibold">cubrió cuartel</b>. No se pueden quitar desde aquí.
        Si alguien dejó la actividad y fue a la emergencia, márcalo.
      </p>
      <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
        {pendientes.map((p) => (
          <div key={p.clave} className="flex min-h-12 items-center gap-2 border-b border-linea py-1 pr-1 pl-2.5 last:border-b-0" data-preseleccionado={p.clave}>
            <Avatar nombre={p.nombre} clave={p.clave} tam="sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1.5"><span className="truncate text-[13.5px] font-medium" title={p.nombre}>{nombreCorto(p.nombre)}</span><MarcaCuartel /></span>
              <span className="block truncate text-[12px] text-tinta2">{p.clave} · {p.motivo}</span>
            </div>
            <button type="button" role="checkbox" aria-checked={false} aria-label={`${p.nombre}: fue a la emergencia`} onClick={() => cambiar(fueAlLlamado(f, p))}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[12.5px] font-semibold text-tinta2">
              <Marca activa={false} className="size-5 rounded-md" /><span className="sm:hidden">Fue</span><span className="hidden sm:inline">Fue a la emergencia</span>
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Línea para el resumen antes de enviar. */
export const textoPreseleccionados = (n: number) => `${plural(n, 'persona más', 'personas más')} por preselección (cubren cuartel).`;
