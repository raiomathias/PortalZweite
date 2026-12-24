import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { PlantillaInforme } from '@/api/types';
import { Aviso, Button, Field, IconButton, Input, Sheet, Spinner, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { leerDefinicion, paraPlantilla, PUNTOS_PARTIDA, type DefInforme } from '@/lib/informe/definicion';
import { useEstadisticas } from '../contexto';
import type { InformeEnCurso } from './estado';

const CLAVE = ['informe-plantillas'];
const usePlantillas = (activa = true) => useQuery({ queryKey: CLAVE, queryFn: async () => (await api.pdInformePlantillas()) ?? [], staleTime: 60_000, retry: false, enabled: activa });
const sinConexion = (e: unknown) => (e as { code?: string } | null)?.code === 'RED';

/** Abre una plantilla o un punto de partida; si se perdería trabajo, pregunta antes. */
export function useAbrir(i: InformeEnCurso) {
  const { datos } = useEstadisticas(), confirmar = useConfirmar(), toast = useToast();
  const seguro = async () => !i.sucio || confirmar({ titulo: '¿Reemplazar lo que llevas armado?', texto: 'El informe actual tiene cambios que no están guardados en una plantilla.', accion: 'Reemplazar' });
  return {
    inicio: async (d: DefInforme) => { if (!(await seguro())) return false; i.abrir(d, null); return true; },
    plantilla: async (p: PlantillaInforme) => {
      const l = leerDefinicion(p.config, datos);
      if (!l) { toast.error('Esta plantilla no se puede leer.'); return false; }
      if (!(await seguro())) return false;
      i.abrir(l.def, { id: p.id, nombre: p.nombre }, l.avisos); return true;
    },
  };
}
export function ListaInicio({ i, onListo }: { i: InformeEnCurso; onListo?: () => void }) {
  const abrir = useAbrir(i);
  return (
    <ul className="border-y border-linea/70">
      {PUNTOS_PARTIDA.map((p) => (
        <li key={p.id} className="border-t border-linea/70 first:border-t-0">
          <button type="button" onClick={async () => { if (await abrir.inicio(p.crear())) onListo?.(); }} className="flex min-h-11 w-full flex-col py-2.5 text-left hover:text-pri"><span className="text-[14px] font-semibold">{p.nombre}</span><span className="text-[13px] text-tinta2">{p.texto}</span></button>
        </li>
      ))}
    </ul>
  );
}
export function ListaPlantillas({ i, onListo, breve }: { i: InformeEnCurso; onListo?: () => void; /** En el estado inicial: sin mensajes si no hay ninguna. */ breve?: boolean }) {
  const q = usePlantillas(), abrir = useAbrir(i), confirmar = useConfirmar(), toast = useToast(), qc = useQueryClient();
  const borrar = useMutation({ mutationFn: (p: PlantillaInforme) => api.pdInformePlantillaEliminar(p.id), onSuccess: (_, p) => { toast.ok(`Plantilla «${p.nombre}» eliminada.`); if (i.plantilla?.id === p.id) i.guardada(null); void qc.invalidateQueries({ queryKey: CLAVE }); }, onError: (e) => toast.error(e instanceof Error ? e.message : 'No se pudo eliminar.') });
  if (q.isPending) return breve ? null : <p className="flex items-center gap-2 text-[13px] text-tinta2"><Spinner />Cargando plantillas</p>;
  if (q.isError) return breve ? null : (
    <Aviso tono="aviso" titulo={sinConexion(q.error) ? 'Sin conexión' : 'Las plantillas no están disponibles'}>
      {sinConexion(q.error) ? 'No se pudieron cargar las plantillas.' : 'El servidor todavía no las tiene activadas.'} Igual puedes armar, ver y descargar el informe; lo que llevas queda guardado en este equipo.
      <Button variante="fantasma" tam="sm" className="mt-1 -ml-2.5 max-lg:h-11" onClick={() => void q.refetch()} cargando={q.isFetching}>Reintentar</Button>
    </Aviso>
  );
  if (!q.data.length) return breve ? null : <p className="text-[13px] text-tinta2">Aún no hay plantillas guardadas.</p>;
  const lista = (
    <ul className="border-y border-linea/70" aria-label="Plantillas guardadas">
      {q.data.map((p) => (
        <li key={p.id} className="flex items-center gap-1 border-t border-linea/70 first:border-t-0">
          <button type="button" onClick={async () => { if (await abrir.plantilla(p)) onListo?.(); }} aria-label={`Abrir la plantilla ${p.nombre}`} className="flex min-h-11 min-w-0 flex-1 flex-col py-2.5 text-left hover:text-pri"><span className="text-[14px] font-semibold [overflow-wrap:anywhere]">{p.nombre}{i.plantilla?.id === p.id && <span className="font-normal text-tinta2"> (abierta)</span>}</span><span className="text-[12.5px] text-tinta2">{p.autor_nombre} · {fFecha(p.actualizado_en)}</span></button>
          {!breve && p.editable && <IconButton etiqueta={`Eliminar la plantilla ${p.nombre}`} disabled={borrar.isPending} onClick={async () => { if (await confirmar({ titulo: `¿Eliminar «${p.nombre}»?`, texto: 'Dejará de estar disponible para todos.', accion: 'Eliminar', destructivo: true })) borrar.mutate(p); }}><Trash2 size={17} strokeWidth={TRAZO} aria-hidden /></IconButton>}
        </li>
      ))}
    </ul>
  );
  return breve ? <div><h4 className="mb-1.5 text-[13px] font-semibold text-tinta2">Plantillas guardadas</h4>{lista}</div> : lista;
}

function Guardar({ i, onListo }: { i: InformeEnCurso; onListo: () => void }) {
  const q = usePlantillas(), qc = useQueryClient(), toast = useToast(), id = useId();
  const actual = i.plantilla ? q.data?.find((p) => p.id === i.plantilla!.id) : undefined;
  const [nombre, setNombre] = useState(i.plantilla?.nombre ?? i.def.titulo);
  useEffect(() => { setNombre(i.plantilla?.nombre ?? i.def.titulo); }, [i.plantilla?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMutation({
    mutationFn: (como: number | null) => api.pdInformePlantillaGuardar(como, nombre.trim(), paraPlantilla(i.def)),
    onSuccess: (r) => { i.guardada({ id: r.id, nombre: nombre.trim() }); toast.ok(`Plantilla «${nombre.trim()}» guardada.`); void qc.invalidateQueries({ queryKey: CLAVE }); onListo(); },
  });
  if (q.isError || !i.def.bloques.length) return null;
  const n = nombre.trim(), igual = !!actual && n.toLowerCase() === actual.nombre.toLowerCase(), error = m.error ? (m.error instanceof Error ? m.error.message : String(m.error)) : null;
  return (
    <form className="flex flex-col gap-2.5" onSubmit={(e) => { e.preventDefault(); if (n && !(actual && !actual.editable && igual)) m.mutate(actual?.editable ? actual.id : null); }}>
      <h3 className="text-[15px] font-semibold">Guardar este informe</h3>
      <Field etiqueta="Nombre de la plantilla" htmlFor={id} error={error} ayuda="La podrán usar todos quienes tienen acceso a Estadísticas. Guarda lo que elegiste, no los resultados."><Input id={id} value={nombre} maxLength={80} invalido={!!error} onChange={(e) => { setNombre(e.target.value); m.reset(); }} /></Field>
      <div className="flex flex-wrap gap-2">
        {actual?.editable && <Button type="submit" tam="sm" className="max-lg:h-11" disabled={!n} cargando={m.isPending && m.variables != null}>Guardar cambios</Button>}
        {actual ? <Button variante={actual.editable ? 'secundario' : 'primario'} tam="sm" className="max-lg:h-11" disabled={!n || igual} cargando={m.isPending && m.variables == null} onClick={() => m.mutate(null)}>Guardar como copia</Button>
          : <Button type="submit" tam="sm" className="max-lg:h-11" disabled={!n || q.isPending} cargando={m.isPending}>Guardar plantilla</Button>}
      </div>
      {actual && igual && <p className="text-[12.5px] text-tinta2">{actual.editable ? 'Para guardar una copia, cambia el nombre.' : `La creó ${actual.autor_nombre}: solo puedes guardar una copia con otro nombre.`}</p>}
    </form>
  );
}
export function HojaPlantillas({ i, abierta, onCerrar }: { i: InformeEnCurso; abierta: boolean; onCerrar: () => void }) {
  return (
    <Sheet abierto={abierta} onCerrar={onCerrar} titulo="Plantillas" descripcion="Para repetir un informe otro mes sin volver a elegir todo.">
      <Guardar i={i} onListo={onCerrar} />
      <section className="flex flex-col gap-2"><h3 className="text-[15px] font-semibold">Guardadas</h3><ListaPlantillas i={i} onListo={onCerrar} /></section>
      <section className="flex flex-col gap-2"><h3 className="text-[15px] font-semibold">Puntos de partida</h3><ListaInicio i={i} onListo={onCerrar} /></section>
    </Sheet>
  );
}
