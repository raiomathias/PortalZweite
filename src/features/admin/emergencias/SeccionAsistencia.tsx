import { useMemo, useState } from 'react';
import { CalendarCheck, Check, UserPlus, X } from 'lucide-react';
import type { Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Avatar, Buscador, Field, FilaAsistente, Marca, MarcaCuartel, Select, TRAZO, useToast } from '@/components/ui';
import { nombreCorto } from '@/lib/formato';
import { CATEGORIAS, type Categoria } from '@/lib/formato';
import { ORDEN_CATEGORIAS, type AsistenteForm, type ParteForm } from './modelo';

type Destino = 'auto' | Categoria;

/** Asistencia: chips por categoría y buscador sobre el directorio completo (sin texto separado por «|»). */
export function SeccionAsistencia({ form, set }: { form: ParteForm; set: (c: Partial<ParteForm>) => void }) {
  const { dir, isError } = useDirectorio();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [destino, setDestino] = useState<Destino>('auto');

  const categoriaHabitual = useMemo(() => {
    const m = new Map<string, Categoria>();
    for (const c of ORDEN_CATEGORIAS) for (const p of dir[c]) if (!m.has(p.clave)) m.set(p.clave, c);
    return m;
  }, [dir]);
  const ordenados = useMemo(() => dir.todos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [dir]);
  const t = q.trim().toLocaleLowerCase('es');
  const res = t ? ordenados.filter((p) => p.clave.toLocaleLowerCase('es').includes(t) || p.nombre.toLocaleLowerCase('es').includes(t)).slice(0, 40) : [];

  const catDe = (p: Persona): Categoria => (destino === 'auto' ? categoriaHabitual.get(p.clave) ?? 'activos' : destino);
  const esta = (clave: string | null, nombre: string, cat: Categoria) => form.asistencia.some((a) => a.categoria === cat && (clave ? a.clave === clave : !a.clave && a.nombre === nombre));
  const agregar = (clave: string | null, nombre: string, cat: Categoria) => {
    // Igual que antes: no se duplica la misma clave dentro de la misma categoría.
    if (esta(clave, nombre, cat)) { toast.info('Esa persona ya está agregada en esa categoría.'); return; }
    set({ asistencia: [...form.asistencia, { clave, nombre: nombre.replace(/[|\r\n]/g, ' ').trim(), categoria: cat, cuartel: false }] });
  };
  const quitar = (a: AsistenteForm) => set({ asistencia: form.asistencia.filter((x) => x !== a) });
  // Preseleccionados: «fue a la emergencia» lo deja como asistente normal; «quitar» lo excluye solo de este parte.
  const fue = (a: AsistenteForm) => set({ asistencia: form.asistencia.map((x) => (x === a ? { ...x, preseleccion: false, cuartel: false } : x)) });
  const excluir = (a: AsistenteForm) => set({ asistencia: form.asistencia.filter((x) => x !== a), excluidos: a.clave ? [...form.excluidos, a.clave] : form.excluidos });
  const presel = form.asistencia.filter((a) => a.preseleccion);
  const normales = form.asistencia.filter((a) => !a.preseleccion);
  const marcarCuartel = (a: AsistenteForm, cuartel: boolean) => set({ asistencia: form.asistencia.map((x) => (x === a ? { ...x, cuartel } : x)) });
  const enCuartel = form.asistencia.filter((a) => a.cuartel).length;
  const manual = q.trim();

  return (
    <>
      {form.asistencia.length === 0
        ? <p className="text-tinta2">Nadie registrado todavía. Busca abajo para agregar personas.</p>
        : <p className="text-[12.5px] text-tinta2 tabular-nums">{form.asistencia.length - enCuartel} al llamado · {enCuartel} en cuartel. Marca <b className="font-semibold">Cuartel</b> a quien no fue al lugar pero dejó el cuartel operativo; ambos cuentan como asistencia.</p>}
      {ORDEN_CATEGORIAS.map((c) => {
        const lista = normales.filter((a) => a.categoria === c);
        if (!lista.length) return null;
        return (
          <div key={c}>
            <div className="eyebrow mb-1.5">{CATEGORIAS[c]} · {lista.length}</div>
            <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
              {lista.map((a, i) => (
                <FilaAsistente key={(a.clave ?? a.nombre) + i} persona={{ clave: a.clave, nombre: a.nombre, foto_url: a.clave ? dir.todos.find((p) => p.clave === a.clave)?.foto_url : null }}
                  cuartel={a.cuartel} onCuartel={(v) => marcarCuartel(a, v)} onQuitar={() => quitar(a)} />
              ))}
            </div>
          </div>
        );
      })}
      {presel.length > 0 && (
        <div data-preseleccionados>
          <div className="eyebrow mb-1.5 flex items-center gap-1.5"><CalendarCheck size={14} strokeWidth={TRAZO} />Por preselección · {presel.length}</div>
          <p className="mb-1.5 text-[12.5px] text-tinta2">Estaban en una actividad institucional y cubren cuartel. Si alguien fue a la emergencia, márcalo. Quitar a alguien lo saca solo de este parte.</p>
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {presel.map((a) => (
              <div key={a.clave ?? a.nombre} className="flex min-h-12 items-center gap-2 border-b border-linea py-1 pr-1 pl-2.5 last:border-b-0" data-preseleccionado={a.clave}>
                <Avatar nombre={a.nombre} clave={a.clave ?? ''} tam="sm" />
                <div className="min-w-0 flex-1 leading-tight">
                  <span className="flex items-center gap-1.5"><span className="truncate text-[13.5px] font-medium" title={a.nombre}>{nombreCorto(a.nombre)}</span><MarcaCuartel /></span>
                  <span className="text-[12px] text-tinta2">{a.clave} · {CATEGORIAS[a.categoria]}</span>
                </div>
                <button type="button" role="checkbox" aria-checked={false} aria-label={`${a.nombre}: fue a la emergencia`} onClick={() => fue(a)}
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[12.5px] font-semibold text-tinta2">
                  <Marca activa={false} className="size-5 rounded-md" /><span className="sm:hidden">Fue</span><span className="hidden sm:inline">Fue a la emergencia</span>
                </button>
                <button type="button" onClick={() => excluir(a)} aria-label={`Quitar a ${a.nombre} de este parte`} className="grid size-11 shrink-0 place-items-center rounded-xl text-tinta2 hover:bg-surf2"><X size={17} strokeWidth={TRAZO} /></button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3 border-t border-linea pt-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div className="flex flex-col gap-[5px]">
          <label htmlFor="ed-asq" className="text-[13px] font-semibold text-tinta2">Agregar persona</label>
          <Buscador id="ed-asq" value={q} onChange={setQ} placeholder="Buscar por nombre o clave" etiqueta="Agregar persona por nombre o clave" />
        </div>
        <Field etiqueta="Agregar como" htmlFor="ed-ascat">
          <Select id="ed-ascat" value={destino} onChange={(e) => setDestino(e.target.value as Destino)}>
            <option value="auto">Su categoría habitual</option>
            {ORDEN_CATEGORIAS.map((c) => <option key={c} value={c}>{CATEGORIAS[c]}</option>)}
          </Select>
        </Field>
      </div>
      {t && (
        <div className="max-h-64 overflow-y-auto rounded-[14px] border border-linea bg-surf">
          {res.map((p) => {
            const cat = catDe(p), ya = esta(p.clave, p.nombre, cat);
            return (
              <button key={p.clave} type="button" onClick={() => agregar(p.clave, p.nombre, cat)} className="flex min-h-11 w-full items-center gap-2.5 border-b border-linea px-3 py-2 text-left last:border-b-0 hover:bg-surf2">
                <Avatar nombre={p.nombre} clave={p.clave} foto={p.foto_url} tam="sm" />
                <span className="min-w-0 flex-1 truncate">{p.nombre}</span>
                <span className="text-[12.5px] text-tinta2">{p.clave} · {CATEGORIAS[cat]}</span>
                {ya && <Check size={17} strokeWidth={2.2} className="shrink-0 text-exito" aria-label="Ya agregada" />}
              </button>
            );
          })}
          {!res.length && <p className="px-3 py-3 text-[12.5px] text-tinta2">{isError || !dir.todos.length ? 'No se pudo cargar el directorio de personas.' : 'Nadie del directorio coincide.'}</p>}
          {manual.length > 2 && !/^\d+$/.test(manual) && (
            <button type="button" onClick={() => { agregar(null, manual, destino === 'auto' ? 'activos' : destino); setQ(''); }} className="flex min-h-11 w-full items-center gap-2.5 border-t border-linea px-3 py-2 text-left text-[13px] font-semibold text-pri hover:bg-surf2">
              <UserPlus size={17} strokeWidth={TRAZO} />Agregar «{manual}» sin clave
            </button>
          )}
        </div>
      )}
    </>
  );
}
