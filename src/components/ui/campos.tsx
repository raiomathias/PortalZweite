import { forwardRef, useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Calendar, CircleAlert, Search, X } from 'lucide-react';
import { cn } from '@/lib/formato';
import { fFecha, hoyISO, parseFecha } from '@/lib/fechas';
import { TRAZO } from './basicos';
import { ElegirDia, Globo } from './calendario';

const BASE = 'h-[46px] w-full min-w-0 rounded-[10px] border border-linea bg-surf px-3 text-tinta placeholder:text-tinta3 focus:outline-2 focus:outline-pri focus:border-transparent disabled:opacity-60';

/** Campo con etiqueta visible, ayuda y error bajo el control (aria-live). Pasa `id` igual al del control. */
export function Field({ etiqueta, htmlFor, error, ayuda, opcional, children, className }: { etiqueta: string; htmlFor?: string; error?: string | null; ayuda?: string; opcional?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-[5px]', className)} data-error={error ? '' : undefined}>
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-tinta2">{etiqueta}{opcional && <span className="font-normal text-tinta3"> (opcional)</span>}</label>
      {children}
      {error ? <p role="alert" className="flex items-center gap-1.5 text-[12.5px] font-medium text-peligro"><CircleAlert size={15} strokeWidth={TRAZO} className="shrink-0" />{error}</p>
        : ayuda ? <p className="text-xs text-tinta3">{ayuda}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalido?: boolean }>(function Input({ className, invalido, ...p }, ref) {
  return <input ref={ref} aria-invalid={invalido || undefined} className={cn(BASE, invalido && 'border-rojo-600', className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalido?: boolean }>(function Textarea({ className, invalido, rows = 3, ...p }, ref) {
  return <textarea ref={ref} rows={rows} aria-invalid={invalido || undefined} className={cn(BASE, 'h-auto resize-y py-2.5', invalido && 'border-rojo-600', className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalido?: boolean }>(function Select({ className, invalido, children, ...p }, ref) {
  return <select ref={ref} aria-invalid={invalido || undefined} className={cn(BASE, 'pr-8', invalido && 'border-rojo-600', className)} {...p}>{children}</select>;
});

/** Hora en 24 h (HH:MM), sin AM/PM: campo de texto numérico que inserta los dos puntos. */
export const HoraInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void; invalido?: boolean }>(
  function HoraInput({ value, onChange, className, ...p }, ref) {
    return <Input ref={ref} inputMode="numeric" placeholder="HH:MM" maxLength={5} autoComplete="off" value={value} className={cn('tabular-nums', className)}
      onChange={(e) => { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + ':' + v.slice(2); onChange(v); }} {...p} />;
  });

/** Fecha chilena dd-mm-aaaa. `value`/`onChange` usan ISO (aaaa-mm-dd); '' si está vacía o incompleta. El botón abre el calendario del portal. */
export function FechaInput({ value, onChange, id, invalido, max, min, disabled, className, sinCalendario, ...aria }: { value: string; onChange: (iso: string) => void; /** Solo para escribir (el calendario está al lado). */ sinCalendario?: boolean; id?: string; invalido?: boolean; max?: string; min?: string; disabled?: boolean; className?: string; 'aria-label'?: string }) {
  const [txt, setTxt] = useState(value ? fFecha(value) : '');
  const [abierto, setAbierto] = useState(false), hoy = hoyISO();
  const elegir = (d: string) => { setTxt(fFecha(d)); onChange(d); setAbierto(false); };
  useEffect(() => { setTxt((t) => (parseFecha(t) === (value || null) ? t : value ? fFecha(value) : '')); }, [value]);
  return (
    <div className={cn('relative', className)}>
      <Input id={id} inputMode="numeric" placeholder="dd-mm-aaaa" maxLength={10} autoComplete="off" value={txt} invalido={invalido} disabled={disabled} className={cn('tabular-nums', !sinCalendario && 'pr-11')} {...aria}
        onChange={(e) => {
          let d = e.target.value.replace(/[^\d]/g, '').slice(0, 8);
          if (d.length > 4) d = d.slice(0, 2) + '-' + d.slice(2, 4) + '-' + d.slice(4); else if (d.length > 2) d = d.slice(0, 2) + '-' + d.slice(2);
          setTxt(d); onChange(parseFecha(d) ?? '');
        }} />
      {!sinCalendario && (
        <Globo abierto={abierto} onAbierto={setAbierto} etiqueta="Calendario" alinear="end" control={<button type="button" aria-label="Abrir calendario" disabled={disabled} className="absolute top-px right-px grid size-11 place-items-center rounded-[10px] text-tinta3 hover:text-pri"><Calendar size={18} strokeWidth={TRAZO} /></button>}>
          <ElegirDia valor={value} min={min} max={max} onElegir={elegir} />
          {(!min || hoy >= min) && (!max || hoy <= max) && <button type="button" onClick={() => elegir(hoy)} className="mt-1 h-11 w-full rounded-[10px] text-[13.5px] font-semibold text-pri hover:bg-surf2 lg:h-9">Hoy</button>}
        </Globo>
      )}
    </div>
  );
}

/** Buscador con ícono y botón para limpiar. */
export function Buscador({ value, onChange, placeholder = 'Buscar', etiqueta, id, className, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; etiqueta?: string; id?: string; className?: string; autoFocus?: boolean }) {
  const auto = useId();
  return (
    <div className={cn('relative', className)}>
      <Search size={18} strokeWidth={TRAZO} className="pointer-events-none absolute top-[14px] left-3 text-tinta3" />
      <Input id={id ?? auto} type="search" autoFocus={autoFocus} aria-label={etiqueta ?? placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="px-10 [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" aria-label="Limpiar búsqueda" onClick={() => onChange('')} className="absolute top-px right-px grid size-11 place-items-center text-tinta3"><X size={17} strokeWidth={TRAZO} /></button>}
    </div>
  );
}
