import { Children, Fragment, isValidElement, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Popover } from 'radix-ui';
import { Check, ChevronDown, Search } from 'lucide-react';
import { coincide, plano } from '@/lib/buscar';
import { cn } from '@/lib/formato';
import { TRAZO } from './basicos';
import { Input } from './campos';

interface Opcion { valor: string; texto: string; grupo?: string; deshabilitada?: boolean }
const textoDe = (n: ReactNode): string => Children.toArray(n).map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : isValidElement<{ children?: ReactNode }>(x) ? textoDe(x.props.children) : '')).join('');
/** Lee los mismos `<option>` y `<optgroup>` que un selector del navegador. */
function leerOpciones(nodos: ReactNode, grupo?: string): Opcion[] {
  return Children.toArray(nodos).flatMap((n): Opcion[] => {
    if (!isValidElement<{ children?: ReactNode; value?: unknown; label?: string; disabled?: boolean }>(n)) return [];
    const p = n.props;
    if (n.type === Fragment) return leerOpciones(p.children, grupo);
    if (n.type === 'optgroup') return leerOpciones(p.children, p.label);
    const texto = textoDe(p.children);
    return [{ valor: p.value === undefined ? texto : String(p.value), texto, grupo, deshabilitada: p.disabled }];
  });
}
/** Desde esta cantidad de opciones la lista trae buscador. */
const CON_BUSCADOR = 10;
const tactil = () => window.matchMedia('(pointer: coarse)').matches;
const LISTA = 'rounded-[14px] border border-linea bg-surf text-tinta sombra outline-none';

/**
 * Selector del portal: misma forma de uso que `<select>` (`value`, `onChange` con `e.target.value`, `<option>`), pero la lista
 * es propia y se ve igual en todos los equipos. Teclado: flechas, Inicio, Fin, Enter, Escape y escribir para saltar.
 */
export function Select({ className, invalido, children, value, defaultValue, onChange, id, disabled, name, 'aria-label': etiqueta }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'multiple' | 'size'> & { invalido?: boolean }) {
  const ops = useMemo(() => leerOpciones(children), [children]);
  const [propio, setPropio] = useState(defaultValue === undefined ? undefined : String(defaultValue));
  const valor = value !== undefined ? String(value) : propio ?? ops[0]?.valor ?? '';
  const actual = ops.find((o) => o.valor === valor);
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [foco, setFoco] = useState(0);
  const lista = useRef<HTMLDivElement>(null), buscador = useRef<HTMLInputElement>(null);
  const teclas = useRef({ texto: '', hasta: 0 });
  const base = useId();
  const conBuscador = ops.length >= CON_BUSCADOR;
  const busca = plano(q);
  const vistas = useMemo(() => (busca ? ops.filter((o) => o.valor !== '' && coincide(busca, o.texto, o.grupo)) : ops), [ops, busca]);

  const abrir = (v: boolean) => { if (v) { setQ(''); setFoco(Math.max(0, ops.findIndex((o) => o.valor === valor))); } setAbierto(v); };
  const elegir = (o?: Opcion) => {
    if (!o || o.deshabilitada) return;
    setAbierto(false);
    if (o.valor === valor) return;
    setPropio(o.valor);
    onChange?.({ target: { value: o.valor, name }, currentTarget: { value: o.valor, name } } as ChangeEvent<HTMLSelectElement>);
  };
  useEffect(() => { if (abierto) lista.current?.querySelector(`[data-i="${foco}"]`)?.scrollIntoView({ block: 'nearest' }); }, [abierto, foco, busca]);
  const mover = (desde: number, paso: number) => { for (let i = desde; i >= 0 && i < vistas.length; i += paso) if (!vistas[i].deshabilitada) return setFoco(i); };
  const saltarA = (tecla: string, lista_: Opcion[]): number => {
    const t = teclas.current, ahora = Date.now();
    t.texto = ahora < t.hasta ? t.texto + tecla : tecla; t.hasta = ahora + 700;
    return lista_.findIndex((o) => !o.deshabilitada && plano(o.texto).startsWith(plano(t.texto)));
  };
  const alTeclear = (e: KeyboardEvent) => {
    const enBuscador = e.target === buscador.current;
    if (e.key === 'ArrowDown') { e.preventDefault(); mover(foco + 1, 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mover(foco - 1, -1); }
    else if (e.key === 'Home' && !enBuscador) { e.preventDefault(); mover(0, 1); }
    else if (e.key === 'End' && !enBuscador) { e.preventDefault(); mover(vistas.length - 1, -1); }
    else if (e.key === 'Enter' || (e.key === ' ' && !enBuscador)) { e.preventDefault(); elegir(vistas[foco]); }
    else if (e.key === 'Tab') setAbierto(false);
    else if (!enBuscador && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = saltarA(e.key, vistas); if (i >= 0) setFoco(i); }
  };
  const activa = vistas[foco] ? `${base}-${foco}` : undefined;
  return (
    <Popover.Root open={abierto} onOpenChange={abrir} modal>
      <Popover.Trigger asChild>
        <button type="button" id={id} role="combobox" aria-haspopup="listbox" aria-expanded={abierto} aria-controls={abierto ? `${base}-l` : undefined} aria-label={etiqueta} aria-invalid={invalido || undefined} disabled={disabled} data-valor={valor}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrir(true); } }}
          className={cn('flex h-[46px] w-full min-w-0 items-center gap-2 rounded-[10px] border bg-surf px-3 text-left text-tinta hover:border-tinta3/60 focus:border-transparent focus:outline-2 focus:outline-pri disabled:opacity-60', invalido ? 'border-rojo-600' : 'border-linea', className)}>
          <span className={cn('min-w-0 flex-1 truncate', valor === '' && 'text-tinta2')}>{actual?.texto ?? valor}</span>
          <ChevronDown size={17} strokeWidth={TRAZO} aria-hidden className={cn('shrink-0 text-tinta3 transition-transform duration-150', abierto && 'rotate-180')} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content data-globo align="start" sideOffset={6} collisionPadding={10} aria-label={etiqueta ?? 'Opciones'} onKeyDown={alTeclear}
          onOpenAutoFocus={(e) => { e.preventDefault(); (conBuscador && !tactil() ? buscador.current : lista.current)?.focus({ preventScroll: true }); }}
          style={{ maxHeight: 'min(360px, var(--radix-popover-content-available-height))' }}
          className={cn(LISTA, 'z-[58] flex w-max max-w-[calc(100vw-20px)] min-w-[max(var(--radix-popover-trigger-width),160px)] flex-col overflow-hidden lg:max-w-[480px]')}>
          {conBuscador && (
            <div className="relative shrink-0 border-b border-linea p-2">
              <Search size={16} strokeWidth={TRAZO} aria-hidden className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-tinta3" />
              <input ref={buscador} value={q} onChange={(e) => { setQ(e.target.value); setFoco(0); }} placeholder="Buscar" aria-label="Buscar opción" autoComplete="off" role="searchbox" aria-controls={`${base}-l`} aria-activedescendant={activa}
                className="h-10 w-full rounded-[10px] bg-surf2 pr-3 pl-9 text-tinta outline-none placeholder:text-tinta3" />
            </div>
          )}
          <div ref={lista} id={`${base}-l`} role="listbox" aria-label={etiqueta ?? 'Opciones'} tabIndex={-1} aria-activedescendant={activa} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 outline-none">
            {vistas.map((o, i) => (
              <Fragment key={`${o.grupo ?? ''}|${o.valor}|${i}`}>
                {o.grupo && o.grupo !== vistas[i - 1]?.grupo && <p aria-hidden className="px-2.5 pt-2.5 pb-1 text-[12px] font-semibold text-tinta3">{o.grupo}</p>}
                <div id={`${base}-${i}`} data-i={i} data-valor={o.valor} role="option" aria-selected={o.valor === valor} aria-disabled={o.deshabilitada || undefined} onPointerMove={() => { if (i !== foco && !o.deshabilitada) setFoco(i); }} onClick={() => elegir(o)}
                  className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 leading-tight select-none lg:min-h-10', i === foco && 'bg-surf2', o.valor === valor && 'font-semibold text-pri', o.deshabilitada && 'cursor-default opacity-45')}>
                  <span className="min-w-0 flex-1">{o.texto || '—'}</span>
                  <Check size={17} strokeWidth={2.25} aria-hidden className={cn('shrink-0', o.valor !== valor && 'invisible')} />
                </div>
              </Fragment>
            ))}
            {!vistas.length && <p className="px-2.5 py-4 text-center text-[13.5px] text-tinta2">Sin resultados</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Campo de texto libre con sugerencias propias debajo (reemplaza a `<datalist>`). */
export function InputSugerido({ value, onElegir, sugerencias, id, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onElegir: (v: string) => void; sugerencias: readonly string[] }) {
  const base = useId();
  const [abierto, setAbierto] = useState(false);
  const [foco, setFoco] = useState(-1);
  const q = plano(value);
  const vistas = sugerencias.filter((s) => coincide(q, s) && plano(s) !== q).slice(0, 8);
  const ver = abierto && vistas.length > 0;
  const elegir = (s: string) => { onElegir(s); setAbierto(false); setFoco(-1); };
  return (
    <div className="relative">
      <Input {...p} id={id} value={value} autoComplete="off" role="combobox" aria-expanded={ver} aria-controls={`${base}-l`} aria-autocomplete="list" aria-activedescendant={ver && foco >= 0 ? `${base}-${foco}` : undefined}
        onChange={(e) => { onElegir(e.target.value); setAbierto(true); setFoco(-1); }} onFocus={() => setAbierto(true)} onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (!ver) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setFoco((i) => Math.min(i + 1, vistas.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setFoco((i) => Math.max(i - 1, -1)); }
          else if (e.key === 'Enter' && foco >= 0) { e.preventDefault(); elegir(vistas[foco]); }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAbierto(false); }
        }} />
      <div id={`${base}-l`} role="listbox" aria-label="Sugerencias" className={cn(LISTA, 'absolute inset-x-0 top-full z-20 mt-1.5 max-h-[260px] overflow-y-auto p-1.5', !ver && 'hidden')}>
        {ver && vistas.map((s, i) => (
          <div key={s} id={`${base}-${i}`} role="option" aria-selected={i === foco} onPointerDown={(e) => e.preventDefault()} onClick={() => elegir(s)} className={cn('flex min-h-11 cursor-pointer items-center rounded-[10px] px-2.5 py-2 leading-tight hover:bg-surf2 lg:min-h-10', i === foco && 'bg-surf2')}>{s}</div>
        ))}
      </div>
    </div>
  );
}
