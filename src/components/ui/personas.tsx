import { useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Persona } from '@/api/types';
import { cn, nombreCorto } from '@/lib/formato';
import { Avatar, Button, Marca, TRAZO } from './basicos';
import { Buscador } from './campos';
import { coincide, plano } from '@/lib/buscar';

const esPersona = (p: Persona, q: string) => coincide(q, p.nombre + ' ' + p.clave);

/** Elegir UNA persona: muestra buscador y resultados; al elegir, queda una tarjeta con avatar y «Cambiar» (el buscador se oculta). */
export function PersonaPicker({ valor, onCambio, personas, etiqueta, error, placeholder = 'Buscar por nombre o clave', max = 5 }: {
  valor: Persona | null; onCambio: (p: Persona | null) => void; personas: Persona[]; etiqueta: string; error?: string | null; placeholder?: string; max?: number;
}) {
  const [q, setQ] = useState('');
  const res = useMemo(() => { const t = plano(q); return personas.filter((p) => esPersona(p, t)).slice(0, t ? 30 : max); }, [q, personas, max]);
  return (
    <div className="flex min-w-0 flex-col gap-[5px]" data-error={error ? '' : undefined}>
      <span className="text-[13px] font-semibold text-tinta2">{etiqueta}</span>
      {valor ? (
        <div className="flex items-center gap-2.5 rounded-[14px] border border-linea bg-surf px-2.5 py-2">
          <Avatar nombre={valor.nombre} clave={valor.clave} foto={valor.foto_url} />
          <div className="min-w-0 flex-1"><b className="block truncate">{valor.nombre}</b><span className="text-[12.5px] text-tinta2">Clave {valor.clave}</span></div>
          <Button variante="fantasma" tam="sm" onClick={() => { onCambio(null); setQ(''); }}>Cambiar</Button>
        </div>
      ) : (
        <>
          <Buscador value={q} onChange={setQ} placeholder={placeholder} etiqueta={etiqueta} />
          <div className={cn('overflow-hidden rounded-[14px] border bg-surf', error ? 'border-rojo-600' : 'border-linea', q && 'max-h-64 overflow-y-auto')}>
            {res.map((p) => (
              <button key={p.clave} type="button" onClick={() => onCambio(p)} className="flex w-full items-center gap-2.5 border-b border-linea px-3 py-2.5 text-left last:border-b-0 hover:bg-surf2">
                <Avatar nombre={p.nombre} clave={p.clave} foto={p.foto_url} tam="sm" /><span className="min-w-0 flex-1 truncate">{p.nombre}</span><span className="text-[12.5px] text-tinta2">{p.clave}</span>
              </button>
            ))}
            {!res.length && <p className="px-3 py-3 text-[12.5px] text-tinta2">Nadie coincide con la búsqueda.</p>}
          </div>
          {!q && personas.length > max && <p className="text-xs text-tinta3">Escribe para buscar entre {personas.length} personas.</p>}
        </>
      )}
      {error && <p role="alert" className="text-[12.5px] font-medium text-peligro">{error}</p>}
    </div>
  );
}

/** Chip de persona con avatar; con `onQuitar` muestra la X. */
export function PersonaChip({ persona, onQuitar, className, cuartel }: { persona: Persona; onQuitar?: () => void; className?: string; /** Asistente que cubrió cuartel: agrega la marca «O · Cuartel». */ cuartel?: boolean }) {
  const cls = cn('inline-flex h-9 items-center gap-1.5 rounded-full bg-pri-soft pr-3 pl-[3px] text-[13px] font-medium whitespace-nowrap text-pri-ink', className);
  const cuerpo = <><Avatar nombre={persona.nombre} clave={persona.clave} foto={persona.foto_url} tam="sm" />{nombreCorto(persona.nombre)}<span className="opacity-70">{persona.clave}</span>{cuartel && <MarcaCuartel />}</>;
  return onQuitar
    ? <button type="button" className={cls} onClick={onQuitar} aria-label={`Quitar a ${persona.nombre}`}>{cuerpo}<X size={15} strokeWidth={TRAZO} /></button>
    : <span className={cls}>{cuerpo}</span>;
}

/** Distintivo «O · Cuartel» para un asistente que cubrió cuartel (en el PDF se marca con O en vez de X). */
export function MarcaCuartel({ className }: { className?: string }) {
  return <span className={cn('inline-flex h-5 items-center gap-1 rounded-full bg-surf px-1.5 text-[11px] font-semibold text-tinta2 ring-1 ring-linea', className)}><span aria-hidden className="grid size-3.5 place-items-center rounded-full ring-[1.5px] ring-current" />Cuartel</span>;
}

/** «Cubrió cuartel» de un asistente: sin marcar, fue al llamado. */
export function BotonCuartel({ nombre, activo, onCambio }: { nombre: string; activo: boolean; onCambio: (v: boolean) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={activo} aria-label={`${nombre}: cubrió cuartel`} onClick={() => onCambio(!activo)}
      className={cn('flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[12.5px] font-semibold', activo ? 'text-pri' : 'text-tinta2')}>
      <Marca activa={activo} className="size-5 rounded-md" /><span className="sm:hidden">Cuartel</span><span className="hidden sm:inline">Cubrió cuartel</span>
    </button>
  );
}
/**
 * Fila de un asistente ya marcado: «Cubrió cuartel» (no fue al lugar, dejó el cuartel operativo) y quitar.
 * Sin marcar, la persona fue al llamado. Ambas cuentan como asistencia.
 */
export function FilaAsistente({ persona, detalle, cuartel, onCuartel, onQuitar }: {
  persona: { clave: string | null; nombre: string; foto_url?: string | null }; detalle?: string; cuartel: boolean; onCuartel: (v: boolean) => void; onQuitar: () => void;
}) {
  return (
    <div className="flex min-h-12 items-center gap-2 border-b border-linea py-1 pr-1 pl-2.5 last:border-b-0">
      <Avatar nombre={persona.nombre} clave={persona.clave ?? ''} foto={persona.foto_url} tam="sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[13.5px] font-medium" title={persona.nombre}>{nombreCorto(persona.nombre)}</span>
        <span className="text-[12px] text-tinta2">{[persona.clave || 'Sin clave', detalle].filter(Boolean).join(' · ')}</span>
      </div>
      <BotonCuartel nombre={persona.nombre} activo={cuartel} onCambio={onCuartel} />
      <button type="button" onClick={onQuitar} aria-label={`Quitar a ${persona.nombre}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-tinta2 hover:bg-surf2"><X size={17} strokeWidth={TRAZO} /></button>
    </div>
  );
}

export interface GrupoPersonas { titulo: string; personas: Persona[] }
/** Elegir VARIAS personas: buscador + lista por grupo con marcas. `seleccion` son claves. `extra`: control junto a cada persona marcada, que así queda siempre a la vista. */
export function PersonasMulti({ grupos, seleccion, onAlternar, porGrupo = 6, extra }: { extra?: (p: Persona) => ReactNode; grupos: GrupoPersonas[]; seleccion: Set<string> | string[]; onAlternar: (p: Persona) => void; porGrupo?: number }) {
  const [q, setQ] = useState('');
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const sel = seleccion instanceof Set ? seleccion : new Set(seleccion);
  const t = plano(q);
  const vis = grupos.map((g) => ({ ...g, lista: g.personas.filter((p) => esPersona(p, t)) })).filter((g) => g.lista.length);
  return (
    <div className="flex flex-col gap-3">
      <Buscador value={q} onChange={setQ} placeholder="Buscar por nombre o clave" etiqueta="Buscar personas" />
      {vis.map((g) => {
        const todo = !!t || abiertos[g.titulo]; const lista = todo ? g.lista : g.lista.filter((p, i) => i < porGrupo || (!!extra && sel.has(p.clave)));
        return (
          <div key={g.titulo}>
            <div className="eyebrow mx-0.5 mb-1.5">{g.titulo} · {g.lista.length}</div>
            <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
              {lista.map((p) => (
                <div key={p.clave} className="flex items-center border-b border-linea last:border-b-0 hover:bg-surf2">
                  <button type="button" role="checkbox" aria-checked={sel.has(p.clave)} onClick={() => onAlternar(p)} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left">
                    {extra && <Marca activa={sel.has(p.clave)} />}<Avatar nombre={p.nombre} clave={p.clave} foto={p.foto_url} tam="sm" /><span className="min-w-0 flex-1 truncate">{p.nombre}</span><span className="text-[12.5px] text-tinta2">{p.clave}</span>{!extra && <Marca activa={sel.has(p.clave)} />}
                  </button>
                  {extra && sel.has(p.clave) && extra(p)}
                </div>
              ))}
              {!todo && g.lista.length > lista.length && <button type="button" className="w-full px-3 py-2.5 text-left text-[13px] font-semibold text-pri hover:bg-surf2" onClick={() => setAbiertos((a) => ({ ...a, [g.titulo]: true }))}>Ver los {g.lista.length}</button>}
            </div>
          </div>
        );
      })}
      {!vis.length && <p className="rounded-[14px] border border-linea bg-surf px-3 py-4 text-center text-tinta2">Nadie coincide con esa búsqueda. Revisa el nombre o la clave.</p>}
    </div>
  );
}
