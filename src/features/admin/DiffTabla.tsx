import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, TRAZO } from '@/components/ui';
import { cn } from '@/lib/formato';

type Datos = Record<string, unknown> | null | undefined;
const SIGLAS: Record<string, string> = { pdf: 'PDF', rut: 'RUT', cbpm: 'CBPM', id: 'ID', km: 'km', uid: 'UID', url: 'enlace' };
/** `mando_compania` → «Mando compania»; camelCase y guiones bajos a palabras. */
export function etiquetaCampo(k: string): string {
  const palabras = k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().split(' ').filter(Boolean).map((p) => SIGLAS[p] ?? p);
  const s = palabras.join(' ');
  return s ? s[0].toUpperCase() + s.slice(1) : k;
}
export function valorLegible(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (Array.isArray(v)) return v.length ? v.map((x) => (x !== null && typeof x === 'object' ? resumenObjeto(x as Record<string, unknown>) : valorLegible(x))).join(', ') : '(vacío)';
  if (typeof v === 'object') return resumenObjeto(v as Record<string, unknown>);
  return String(v);
}
function resumenObjeto(o: Record<string, unknown>): string {
  const e = Object.entries(o);
  return e.length ? e.map(([k, v]) => `${etiquetaCampo(k)}: ${valorLegible(v)}`).join(' · ') : '(vacío)';
}
const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Antes / después como tabla de campos (Campo · Antes · Después), con los cambios resaltados. Usa solo colores del tema. */
export function DiffTabla({ antes, despues }: { antes: Datos; despues: Datos }) {
  const [todo, setTodo] = useState(false);
  const a = esObjeto(antes) ? antes : {}, d = esObjeto(despues) ? despues : {};
  const claves = Array.from(new Set([...Object.keys(a), ...Object.keys(d)]));
  const filas = claves.map((k) => ({ k, a: a[k], d: d[k], cambio: JSON.stringify(a[k] ?? null) !== JSON.stringify(d[k] ?? null) }));
  const cambiados = filas.filter((f) => f.cambio), iguales = filas.filter((f) => !f.cambio);
  if (!filas.length) return <p className="text-[13px] text-tinta2">Este registro no guardó el detalle de los campos.</p>;
  const vis = todo ? [...cambiados, ...iguales] : cambiados;
  return (
    <div className="flex flex-col gap-2">
      {vis.length > 0 ? (
        <div className="overflow-x-auto rounded-[10px] border border-linea">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:bg-surf2 [&>th]:px-2.5 [&>th]:py-2 [&>th]:text-left [&>th]:text-xs [&>th]:font-semibold [&>th]:text-tinta2">
                <th scope="col" className="w-[30%]">Campo</th><th scope="col" className="w-[35%]">Antes</th><th scope="col">Después</th>
              </tr>
            </thead>
            <tbody>
              {vis.map((f) => (
                <tr key={f.k} className="border-b border-linea last:border-b-0 [&>*]:px-2.5 [&>*]:py-2 [&>*]:align-top [&>*]:[overflow-wrap:anywhere]">
                  <th scope="row" className="text-left font-medium text-tinta">{etiquetaCampo(f.k)}</th>
                  <td className={cn(f.cambio ? 'bg-peligro-soft text-peligro' : 'text-tinta2')}>{f.cambio && f.a != null && f.a !== '' ? <s className="decoration-1">{valorLegible(f.a)}</s> : valorLegible(f.a)}</td>
                  <td className={cn(f.cambio ? 'bg-exito-soft font-medium text-exito' : 'text-tinta2')}>
                    {f.cambio && <ArrowRight size={13} strokeWidth={TRAZO} className="mr-1 inline-block align-[-2px]" aria-label="cambió a" />}{valorLegible(f.d)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-[13px] text-tinta2">No hay campos con cambios.</p>}
      {iguales.length > 0 && <Button variante="fantasma" tam="sm" className="self-start" onClick={() => setTodo((t) => !t)}>{todo ? 'Ver solo los cambios' : `Ver también ${iguales.length === 1 ? 'el campo sin cambios' : `los ${iguales.length} campos sin cambios`}`}</Button>}
    </div>
  );
}
