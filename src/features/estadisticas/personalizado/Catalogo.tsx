import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { Buscador, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { CATALOGO } from '@/lib/informe/catalogo';
import type { Estadistica } from '@/lib/informe/tipos';
import { INDICE } from '@/lib/seccionesEstadisticas';
import type { InformeEnCurso } from './estado';

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VISTAS = INDICE.flatMap((g) => g.vistas.map((v) => ({ ...v, grupo: g.texto, items: CATALOGO.filter((e) => e.vista === v.id) })));
const TEXTO = new Map(CATALOGO.map((e) => [e.id, plano(`${e.nombre} ${e.detalle} ${VISTAS.find((v) => v.id === e.vista)?.texto} ${e.titulo?.({}) ?? ''}`)]));

/** Todas las estadísticas, en el mismo orden que el índice lateral. */
export function Catalogo({ i }: { i: InformeEnCurso }) {
  const [q, setQ] = useState('');
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set(['resumen']));
  const pal = plano(q).split(/\s+/).filter(Boolean), pasa = (e: Estadistica) => pal.every((p) => TEXTO.get(e.id)!.includes(p));
  const alternar = (id: string) => setAbiertas((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const hay = !pal.length || CATALOGO.some(pasa);
  return (
    <div className="flex flex-col gap-4">
      <Buscador value={q} onChange={setQ} placeholder="Buscar estadística" />
      {INDICE.map((g) => {
        const vistas = VISTAS.filter((v) => v.grupo === g.texto).map((v) => ({ ...v, items: v.items.filter(pasa) })).filter((v) => v.items.length);
        if (!vistas.length) return null;
        return (
          <div key={g.texto} role="group" aria-label={g.texto}>
            <p className="mb-0.5 text-[12px] font-semibold text-tinta3">{g.texto}</p>
            {vistas.map((v) => {
              const abierta = pal.length > 0 || abiertas.has(v.id), n = v.items.reduce((s, e) => s + (i.usadas.get(e.id) ?? 0), 0);
              return (
                <div key={v.id} className="border-b border-linea/70 last:border-b-0">
                  <h4><button type="button" aria-expanded={abierta} onClick={() => alternar(v.id)} disabled={pal.length > 0} className="flex min-h-11 w-full items-center gap-1.5 text-left text-[14px] font-semibold hover:text-pri lg:min-h-10">
                    <ChevronRight size={15} strokeWidth={2} aria-hidden className={cn('shrink-0 text-tinta3 transition-transform', abierta && 'rotate-90')} /><span className="flex-1">{v.texto}</span>
                    {n > 0 && <span className="text-[12px] font-medium text-pri">{n}<span className="sr-only"> en el informe</span></span>}
                  </button></h4>
                  {abierta && (
                    <ul className="pb-2">
                      {v.items.map((e) => {
                        const k = i.usadas.get(e.id) ?? 0;
                        return (
                          <li key={e.id}>
                            <button type="button" onClick={() => i.agregar(e.id)} disabled={i.lleno} aria-label={`Agregar ${e.nombre} (${v.texto})${k ? `, ya está ${k === 1 ? 'una vez' : k + ' veces'}` : ''}`}
                              className="group flex min-h-11 w-full items-start gap-2 rounded-[8px] py-1.5 pr-1.5 pl-[21px] text-left hover:bg-surf2 disabled:opacity-50">
                              <span className="min-w-0 flex-1"><span className="block text-[13.5px] leading-snug font-medium">{e.nombre}{k > 0 && <span className="ml-1.5 text-[12px] font-semibold text-pri">×{k}</span>}</span><span className="block text-[12px] leading-snug text-tinta2">{e.detalle}</span></span>
                              <Plus size={17} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-pri" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      {!hay && <p className="text-[13px] text-tinta2">Ninguna estadística coincide. Prueba con otra palabra, como «horas» o «máquinas».</p>}
    </div>
  );
}
