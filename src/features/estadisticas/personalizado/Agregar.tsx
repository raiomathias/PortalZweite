import { useEffect, useState } from 'react';
import { ChartColumn, Hash, Table2, Type } from 'lucide-react';
import { Buscador, Button, Marca, Select, Sheet, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { CATALOGO } from '@/lib/informe/catalogo';
import type { Estadistica } from '@/lib/informe/tipos';
import { INDICE } from '@/lib/seccionesEstadisticas';
import type { InformeEnCurso } from './estado';

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VISTAS = INDICE.flatMap((g) => g.vistas.map((v) => ({ ...v, items: CATALOGO.filter((e) => e.vista === v.id) })));
const TEXTO = new Map(CATALOGO.map((e) => [e.id, plano(`${e.nombre} ${e.detalle} ${VISTAS.find((v) => v.id === e.vista)?.texto} ${e.titulo?.({}) ?? ''}`)]));
const icono = (e: Estadistica) => (e.formas.includes('cifras') ? Hash : e.formas.includes('grafico') ? ChartColumn : Table2);
const formas = (e: Estadistica) => (e.formas.includes('cifras') ? 'Cifras' : e.formas.includes('ambos') ? 'Gráfico o tabla' : e.formas.includes('grafico') ? 'Gráfico' : 'Tabla');

/** Ventana para elegir qué agregar: se marcan una o varias estadísticas y se agregan juntas en el lugar indicado. */
export function Agregar({ i, pos, onCerrar }: { i: InformeEnCurso; /** Posición donde quedarán; null: cerrada. */ pos: number | null; onCerrar: () => void }) {
  const [q, setQ] = useState(''), [sec, setSec] = useState(''), [elegidas, setElegidas] = useState<string[]>([]);
  const abierta = pos != null;
  useEffect(() => { if (abierta) { setQ(''); setElegidas([]); } }, [abierta]);
  const pal = plano(q).split(/\s+/).filter(Boolean);
  // Al buscar se mira en todas las secciones.
  const vistas = VISTAS.filter((v) => pal.length || !sec || v.id === sec).map((v) => ({ ...v, items: v.items.filter((e) => pal.every((p) => TEXTO.get(e.id)!.includes(p))) })).filter((v) => v.items.length);
  const alternar = (id: string) => setElegidas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const n = elegidas.length, ir = (v: string) => { setSec(v); setQ(''); };
  const lado = (id: string, t: string) => <button key={id} type="button" aria-current={!pal.length && sec === id ? 'true' : undefined} onClick={() => ir(id)} className={cn('flex min-h-9 w-full items-center rounded-[8px] px-2.5 text-left text-[13.5px]', !pal.length && sec === id ? 'bg-pri-soft font-semibold text-pri-ink' : 'text-tinta2 hover:bg-surf2 hover:text-tinta')}>{t}</button>;
  return (
    <Sheet abierto={abierta} onCerrar={onCerrar} ancho="lg" completa titulo="Agregar al informe" descripcion="Marca una o varias estadísticas."
      pie={<Button disabled={!n} onClick={() => { i.agregar(elegidas, pos ?? undefined); onCerrar(); }}>{n ? `Agregar ${n} ${n === 1 ? 'estadística' : 'estadísticas'}` : 'Agregar'}</Button>}>
      <div className="flex flex-wrap gap-2 [&>*:first-child]:min-w-[200px] [&>*:first-child]:flex-1">
        <Buscador value={q} onChange={setQ} placeholder="Buscar estadística" />
        <Button variante="secundario" tam="sm" className="h-[46px]!" icono={<Type size={16} strokeWidth={TRAZO} aria-hidden />} onClick={() => { i.agregarTexto(pos ?? undefined); onCerrar(); }}>Texto propio</Button>
      </div>
      <Select aria-label="Sección" className="shrink-0 lg:hidden" value={pal.length ? '' : sec} onChange={(e) => ir(e.target.value)}><option value="">Todas las secciones</option>{INDICE.map((g) => <optgroup key={g.texto} label={g.texto}>{g.vistas.map((v) => <option key={v.id} value={v.id}>{v.texto}</option>)}</optgroup>)}</Select>
      <div className="flex min-h-0 gap-6 lg:h-[52vh]">
        <nav aria-label="Secciones" className="hidden w-[190px] shrink-0 flex-col gap-3 overflow-y-auto lg:flex">
          {lado('', 'Todas')}
          {INDICE.map((g) => <div key={g.texto}><p className="mb-0.5 px-2.5 text-[12px] font-semibold text-tinta3">{g.texto}</p>{g.vistas.map((v) => lado(v.id, v.texto))}</div>)}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col gap-5 lg:overflow-y-auto lg:pr-1">
          {vistas.map((v) => (
            <section key={v.id} aria-label={v.texto}>
              <h3 className="titulo mb-1 text-[17px]">{v.texto}</h3>
              <ul>
                {v.items.map((e) => {
                  const on = elegidas.includes(e.id), I = icono(e), ya = i.usadas.get(e.id);
                  return (
                    <li key={e.id} className="border-t border-linea/70">
                      <button type="button" role="checkbox" aria-checked={on} aria-label={`${e.nombre} (${v.texto})`} onClick={() => alternar(e.id)} className={cn('flex min-h-14 w-full items-center gap-3 rounded-[8px] px-2 py-2 text-left', on ? 'bg-pri-soft/60' : 'hover:bg-surf2')}>
                        <Marca activa={on} className="size-5 rounded-md" />
                        <span className="min-w-0 flex-1"><span className="block text-[14px] leading-snug font-semibold">{e.nombre}</span><span className="block text-[12.5px] leading-snug text-tinta2">{e.detalle}{ya ? ' Ya está en el informe.' : ''}</span></span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-tinta3"><I size={16} strokeWidth={TRAZO} aria-hidden /><span className="max-sm:hidden">{formas(e)}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {!vistas.length && <p className="text-[13.5px] text-tinta2">Ninguna estadística coincide. Prueba con otra palabra, como «horas» o «máquinas».</p>}
        </div>
      </div>
    </Sheet>
  );
}
