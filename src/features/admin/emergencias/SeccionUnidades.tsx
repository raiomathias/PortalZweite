import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Button, Field, Input, Marca, PersonaPicker, Switch, Textarea, TRAZO } from '@/components/ui';
import { cn, colorMaquina } from '@/lib/formato';
import { MAQUINAS, type Maquina, type ParteForm, type UnidadForm } from './modelo';

function TarjetaMaquina({ m, u, onCambio, conductores, personaDe }: { m: Maquina; u: UnidadForm; onCambio: (c: Partial<UnidadForm>) => void; conductores: Persona[]; personaDe: (clave: string) => Persona | null }) {
  const id = `ed-${m}`;
  return (
    <div className={cn('overflow-hidden rounded-[14px] border', u.activa ? 'border-pri' : 'border-linea')}>
      <button type="button" role="checkbox" aria-checked={u.activa} onClick={() => onCambio({ activa: !u.activa })} className="flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-surf2">
        <span className="titulo grid h-8 min-w-[52px] place-items-center rounded-lg px-2 text-[15px] text-white" style={{ background: colorMaquina(m) }}>{m}</span>
        <span className="min-w-0 flex-1 text-[13.5px]">{u.activa ? <b>Concurrió</b> : <span className="text-tinta2">No concurrió</span>}</span>
        <Marca activa={u.activa} />
      </button>
      {u.activa && (
        <div className="flex flex-col gap-3 border-t border-linea p-3">
          <PersonaPicker etiqueta="Conductor" valor={u.conductor ? personaDe(u.conductor) : null} onCambio={(p) => onCambio({ conductor: p?.clave ?? '' })} personas={conductores} max={3} />
          <div className="grid grid-cols-2 gap-3">
            <Field etiqueta="Km de salida" htmlFor={`${id}-ks`}><Input id={`${id}-ks`} inputMode="numeric" className="tabular-nums" value={u.kmSalida} onChange={(e) => onCambio({ kmSalida: e.target.value })} /></Field>
            <Field etiqueta="Km de regreso" htmlFor={`${id}-kr`}><Input id={`${id}-kr`} inputMode="numeric" className="tabular-nums" value={u.kmRegreso} onChange={(e) => onCambio({ kmRegreso: e.target.value })} /></Field>
          </div>
          <div className="flex min-h-11 items-center gap-3"><Switch activo={u.bomba} onCambio={(v) => onCambio({ bomba: v })} etiqueta={`Bomba interna de ${m}`} /><span>Usó bomba interna</span></div>
          <Field etiqueta="Material menor usado" htmlFor={`${id}-mm`} opcional ayuda="Separa los materiales con comas.">
            <Textarea id={`${id}-mm`} rows={2} value={u.materialMenor} onChange={(e) => onCambio({ materialMenor: e.target.value.replace(/[|\r\n]/g, ' ') })} />
          </Field>
        </div>
      )}
    </div>
  );
}

/** Material mayor: una tarjeta por máquina (se marca y despliega sus datos) y las máquinas concurrentes como chips. */
export function SeccionUnidades({ form, set }: { form: ParteForm; set: (c: Partial<ParteForm>) => void }) {
  const { dir, porClave, cargosPara } = useDirectorio();
  const [nueva, setNueva] = useState('');
  const base = dir.conductores.length ? dir.conductores : dir.todos;
  // Claves radiales de los cargos (si quien lo tenía en la fecha del parte es conductor).
  const cargos = cargosPara(form.fecha_inicio, form.hora_inicio, base);
  const conductores = [...cargos, ...base];
  const personaDe = (clave: string): Persona => cargos.find((p) => p.clave === clave) ?? porClave.get(clave) ?? { clave, nombre: clave };
  const agregar = () => {
    const nuevas = nueva.split(',').map((s) => s.trim()).filter((s) => s && !form.concurrentes.includes(s));
    if (nuevas.length) set({ concurrentes: [...form.concurrentes, ...nuevas] });
    setNueva('');
  };
  return (
    <>
      {MAQUINAS.map((m) => (
        <TarjetaMaquina key={m} m={m} u={form.unidades[m]} conductores={conductores} personaDe={personaDe}
          onCambio={(c) => set({ unidades: { ...form.unidades, [m]: { ...form.unidades[m], ...c } } })} />
      ))}
      {form.otrosMayor.length > 0 && <p className="text-[12.5px] text-tinta2">Otro material mayor registrado (se conserva): {form.otrosMayor.join(', ')}</p>}
      <div className="flex flex-col gap-[5px]">
        <label htmlFor="ed-conc" className="text-[13px] font-semibold text-tinta2">Máquinas concurrentes <span className="font-normal text-tinta3">(opcional)</span></label>
        {form.concurrentes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {form.concurrentes.map((c) => (
              <button key={c} type="button" aria-label={`Quitar ${c}`} onClick={() => set({ concurrentes: form.concurrentes.filter((x) => x !== c) })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-pri-soft px-3 text-[13px] font-medium text-pri-ink">{c}<X size={15} strokeWidth={TRAZO} /></button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input id="ed-conc" placeholder="Ej.: B1, HX2, R4" value={nueva} onChange={(e) => setNueva(e.target.value)} onBlur={agregar}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); agregar(); } }} />
          <Button variante="secundario" className="shrink-0" icono={<Plus size={18} strokeWidth={TRAZO} />} onClick={agregar}>Agregar</Button>
        </div>
      </div>
      <Field etiqueta="Observaciones de material mayor" htmlFor="ed-omm" opcional>
        <Textarea id="ed-omm" value={form.observaciones_material_mayor} onChange={(e) => set({ observaciones_material_mayor: e.target.value })} />
      </Field>
    </>
  );
}
