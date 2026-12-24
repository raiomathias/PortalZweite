import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';
import { useEstadisticas } from '../contexto';
import { nombreBloque, type InformeEnCurso } from './estado';
import { armar } from './generar';
import { CuerpoSeccion, CuerpoTexto, Firmas, Membrete, Portada, useAncho } from './Vista';

const alVer = (id: string) => document.getElementById('pz-inf-' + id)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
export { alVer };

/** «+» entre dos partes de la hoja: agrega justo ahí. */
function Entre({ nombre, disabled, onClick }: { nombre: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={nombre} title={nombre} disabled={disabled} onClick={onClick} className="group/mas relative grid h-11 w-full place-items-center disabled:opacity-40 lg:h-9">
      <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#c5d3e6] transition-colors group-hover/mas:border-[#1a64b4]" />
      <span aria-hidden className="relative grid size-7 place-items-center rounded-full border border-[#c5d3e6] bg-white text-[#1a64b4] transition-colors group-hover/mas:border-[#1a64b4] group-hover/mas:bg-[#1a64b4] group-hover/mas:text-white"><Plus size={16} strokeWidth={2} /></span>
    </button>
  );
}

/** El informe tal como quedará, y a la vez el editor: se toca una parte para cambiarla y «+» para agregar ahí. */
export function Hoja({ i, elegido, onElegir, onAgregar }: { i: InformeEnCurso; elegido: string | null; onElegir: (id: string | null) => void; onAgregar: (pos: number) => void }) {
  const { datos, hoy } = useEstadisticas(), def = useDeferredValue(i.def), caja = useRef<HTMLDivElement>(null), ancho = useAncho(caja);
  const inf = useMemo(() => armar(def, datos, hoy), [def, datos, hoy]), secs = new Map(inf.secciones.map((s) => [s.id, s]));
  useEffect(() => { if (i.nuevo) { const t = setTimeout(() => { alVer(i.nuevo!); i.setNuevo(null); }, 60); return () => clearTimeout(t); } }, [i.nuevo]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tras quitar, el foco pasa a «Deshacer» en vez de perderse.
  useEffect(() => { if (i.quitado) caja.current?.querySelector<HTMLElement>('[data-deshacer]')?.focus({ preventScroll: true }); }, [i.quitado]);
  const marco = (on: boolean) => cn('relative scroll-mt-52 rounded-[6px] outline-2 outline-offset-[10px] transition-[outline-color]', on ? 'outline-[#1a64b4]' : 'outline-transparent hover:outline-[#c5d3e6]');
  const quitado = i.quitado && <div key="quitado" className="flex min-h-11 items-center gap-2 rounded-[8px] bg-[#eaf1fa] px-3 text-[13px] text-[#465365]"><span className="min-w-0 flex-1 truncate">Quitaste «{nombreBloque(i.quitado.b)}».</span><button type="button" data-deshacer onClick={i.deshacer} className="min-h-11 px-2 font-semibold text-[#1a64b4] hover:underline">Deshacer</button></div>;
  return (
    <div role="document" aria-label="Informe" className="mx-auto w-full max-w-[760px] bg-white px-5 py-6 text-[#111418] shadow-[0_1px_3px_rgba(11,42,82,.2),0_10px_30px_rgba(11,42,82,.12)] sm:px-12 sm:py-9">
      <div ref={caja}>
        <Membrete />
        <div className={marco(false)}><button type="button" aria-label="Cambiar título, período y firmas" onClick={() => onElegir(null)} className="absolute inset-0 z-[1] cursor-pointer" /><Portada inf={inf} /></div>
        <div className="mt-3"><Entre nombre="Agregar al principio" disabled={i.lleno} onClick={() => onAgregar(0)} /></div>
        {i.def.bloques.map((b, k) => {
          const s = secs.get(b.id), nom = nombreBloque(b), on = elegido === b.id;
          return (
            <div key={b.id}>
              {i.quitado?.pos === k && quitado}
              <section id={'pz-inf-' + b.id} aria-label={nom} className={cn(marco(on), 'my-2 cursor-pointer')} onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) onElegir(b.id); }}>
                <button type="button" aria-label={`Cambiar ${nom}`} aria-pressed={on} onClick={() => onElegir(b.id)}
                  className={cn('absolute top-0 right-0 z-[1] inline-flex h-11 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-semibold lg:h-8', on ? 'bg-[#1a64b4] text-white' : 'bg-[#e4effc] text-[#14508f] hover:bg-[#d3e4f8]')}><SlidersHorizontal size={14} strokeWidth={TRAZO} aria-hidden />Cambiar</button>
                {s?.tipo === 'dato' ? <CuerpoSeccion s={s} ancho={ancho} editable /> : s ? <div className="min-h-11 pr-28"><CuerpoTexto s={s} /></div> : <p className="py-3 font-serif text-[14px] text-[#5e6b7c] italic">{b.tipo === 'texto' ? 'Texto vacío: escríbelo en las opciones.' : 'Calculando…'}</p>}
              </section>
              <Entre nombre={`Agregar después de ${nom}`} disabled={i.lleno} onClick={() => onAgregar(k + 1)} />
            </div>
          );
        })}
        {i.quitado && i.quitado.pos >= i.def.bloques.length && quitado}
        {!i.def.bloques.length && <div className="flex flex-col items-center gap-3 rounded-[10px] border border-dashed border-[#c5d3e6] px-4 py-12 text-center"><p className="text-[14px] text-[#465365]">La hoja está en blanco. Agrega la primera estadística.</p><Button icono={<Plus size={17} strokeWidth={2} aria-hidden />} onClick={() => onAgregar(0)}>Agregar estadísticas</Button></div>}
        <Firmas inf={inf} />
      </div>
    </div>
  );
}
