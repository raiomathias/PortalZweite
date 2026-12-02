import { useEffect, useId, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { Conductor, Persona } from '@/api/types';
import { useDirectorio } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Avatar, BotonExcel, Buscador, Button, Chip, Consulta, EmptyState, FechaInput, Field, ListaSkeleton, Marca, PersonaPicker, Sheet, useConfirmar, useToast } from '@/components/ui';
import { fFecha, hoyISO } from '@/lib/fechas';
import { cn, colorMaquina, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { I, msgError, PieHoja, useInv } from './comunes';
import { useRefrescarCarros } from './Carros';

/** Conductores habilitados por carro: matriz persona × carro. Quien tiene el permiso marca o quita la habilitación. */
export default function Conductores() {
  const { datos, permisos } = useInv();
  const esc = useEsEscritorio();
  const q = useQuery({ queryKey: ['conductores'], queryFn: api.pdConductores });
  const puede = permisos.puede_gestionar_conductores === true;
  const carros = datos.maquinas;
  const [texto, setTexto] = useState('');
  const [carro, setCarro] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const toast = useToast();
  const confirmar = useConfirmar();
  const refrescar = useRefrescarCarros();
  const [ocupado, setOcupado] = useState<string | null>(null);

  const alternar = async (c: Conductor, maquina: string, tiene: boolean) => {
    if (tiene && !(await confirmar({ titulo: `¿Quitar a ${c.nombre} de ${maquina}?`, texto: 'Ya no aparecerá como conductor de este carro en el parte de emergencia.', accion: 'Quitar', destructivo: true }))) return;
    setOcupado(`${c.usuario}|${maquina}`);
    try { await api.pdHabilitarConductor(c.usuario, maquina, !tiene); await refrescar(); toast.ok(tiene ? `${c.nombre} ya no conduce ${maquina}.` : `${c.nombre} quedó habilitado para ${maquina}.`); }
    catch (e) { toast.error(msgError(e)); } finally { setOcupado(null); }
  };

  return (
    <>
      <Titulo detalle="Quién puede conducir cada carro. El parte de emergencia sugiere solo a los habilitados para cada máquina."
        accion={puede ? <Button tam="sm" className="h-11 lg:h-9" icono={<UserPlus {...I} />} onClick={() => setNuevo(true)}>Habilitar conductor</Button> : undefined}>
        Conductores
      </Titulo>
      <Consulta q={q} cargando={<ListaSkeleton filas={5} />} esVacio={(d) => !d?.length}
        vacio={<EmptyState tipo="busqueda" titulo="Aún no hay conductores habilitados" texto={puede ? 'Habilita al primero con «Habilitar conductor».' : undefined} />}>
        {(lista) => {
          const t = texto.trim().toLowerCase();
          const fil = lista.filter((c) => (!t || `${c.nombre} ${c.usuario}`.toLowerCase().includes(t)) && (!carro || c.habilitaciones?.some((h) => h.maquina === carro)));
          const tiene = (c: Conductor, m: string) => !!c.habilitaciones?.some((h) => h.maquina === m);
          const celda = (c: Conductor, m: string) => {
            const si = tiene(c, m);
            const cargando = ocupado === `${c.usuario}|${m}`;
            if (!puede) return <span className={cn('font-semibold', si ? 'text-exito' : 'text-tinta3')} aria-label={si ? 'Habilitado' : 'No habilitado'}>{si ? '✓' : '—'}</span>;
            return (
              <button type="button" role="checkbox" aria-checked={si} disabled={!!ocupado} aria-label={`${c.nombre} puede conducir ${m}`} onClick={() => void alternar(c, m, si)}
                className={cn('inline-grid size-11 place-items-center rounded-[10px] hover:bg-surf2 disabled:opacity-50 lg:size-9', cargando && 'animate-pulse')}>
                <Marca activa={si} />
              </button>
            );
          };
          return (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre o clave" etiqueta="Buscar conductor" className="min-w-[200px] flex-1" />
                <BotonExcel archivo={`conductores_${hoyISO()}`} hoja="Conductores"
                  columnas={['Nombre', 'Clave', ...carros, 'Conducciones del año', 'Última conducción']}
                  filas={() => fil.map((c) => [c.nombre, c.usuario, ...carros.map((m) => { const h = c.habilitaciones?.find((x) => x.maquina === m); return h ? (h.desde ? `Sí (desde ${h.desde})` : 'Sí') : ''; }), c.conducciones_anio, c.ultima_conduccion])} />
              </div>
              <div role="group" aria-label="Filtrar por carro" className="flex flex-wrap gap-2">
                <Chip activo={!carro} contorno className="h-11 px-4 lg:h-9" onClick={() => setCarro('')}>Todos · {lista.length}</Chip>
                {carros.map((m) => <Chip key={m} activo={carro === m} contorno className="h-11 px-4 lg:h-9" onClick={() => setCarro(m)}>{m} · {lista.filter((c) => tiene(c, m)).length}</Chip>)}
              </div>
              {!fil.length ? <EmptyState tipo="busqueda" titulo="Nadie coincide" texto="Prueba con otro nombre o carro." />
                : esc ? (
                  <div className="overflow-x-auto rounded-[14px] border border-linea bg-surf">
                    <table className="w-full border-collapse text-[13.5px]">
                      <thead>
                        <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:px-3 [&>th]:py-2.5 [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-tinta3">
                          <th scope="col" className="text-left">Conductor</th>
                          {carros.map((m) => <th key={m} scope="col" className="text-center"><span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full" style={{ background: colorMaquina(m) }} />{m}</span></th>)}
                          <th scope="col" className="text-right">Conducciones del año</th><th scope="col" className="text-right">Última</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fil.map((c) => (
                          <tr key={c.usuario} className="border-b border-linea last:border-b-0 [&>td]:px-3 [&>td]:py-1.5 [&>td]:align-middle">
                            <td><div className="flex items-center gap-2.5"><Avatar nombre={c.nombre} clave={c.usuario} foto={c.foto_url} tam="sm" /><span><b className="font-medium">{c.nombre}</b><span className="block text-[12px] text-tinta2">Clave {c.usuario}</span></span></div></td>
                            {carros.map((m) => <td key={m} className="text-center">{celda(c, m)}</td>)}
                            <td className="text-right tabular-nums">{c.conducciones_anio}</td>
                            <td className="text-right whitespace-nowrap text-tinta2">{c.ultima_conduccion ? fFecha(c.ultima_conduccion) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
                    {fil.map((c) => (
                      <div key={c.usuario} className="flex flex-col gap-2 border-b border-linea px-3.5 py-3 last:border-b-0">
                        <div className="flex items-center gap-2.5">
                          <Avatar nombre={c.nombre} clave={c.usuario} foto={c.foto_url} />
                          <span className="min-w-0 flex-1"><b className="block truncate">{c.nombre}</b><span className="text-[12.5px] text-tinta2">Clave {c.usuario} · {plural(c.conducciones_anio, 'salida', 'salidas')} este año</span></span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {carros.map((m) => {
                            const si = tiene(c, m);
                            return puede
                              ? <Chip key={m} activo={si} contorno className="h-11 px-4" disabled={!!ocupado} aria-pressed={si} onClick={() => void alternar(c, m, si)}>{m}</Chip>
                              : si ? <Chip key={m} como="span" activo>{m}</Chip> : null;
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </>
          );
        }}
      </Consulta>
      <HojaHabilitar abierto={nuevo} onCerrar={() => setNuevo(false)} carros={carros} yaHabilitados={new Map((q.data ?? []).map((c) => [c.usuario, c.habilitaciones?.map((h) => h.maquina) ?? []]))} />
    </>
  );
}

function HojaHabilitar({ abierto, onCerrar, carros, yaHabilitados }: { abierto: boolean; onCerrar: () => void; carros: string[]; yaHabilitados: Map<string, string[]> }) {
  const { dir } = useDirectorio();
  const toast = useToast();
  const refrescar = useRefrescarCarros();
  const id = useId();
  const [persona, setPersona] = useState<Persona | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [desde, setDesde] = useState(hoyISO());
  useEffect(() => { if (abierto) { setPersona(null); setSel([]); setDesde(hoyISO()); } }, [abierto]);
  useEffect(() => { setSel(persona ? yaHabilitados.get(persona.clave) ?? [] : []); }, [persona]); // eslint-disable-line
  const previas = persona ? yaHabilitados.get(persona.clave) ?? [] : [];
  const nuevas = sel.filter((m) => !previas.includes(m));
  const quitadas = previas.filter((m) => !sel.includes(m));
  const personas = useMemo(() => dir.todos, [dir]);
  const guardar = useMutation({
    mutationFn: async () => {
      for (const m of nuevas) await api.pdHabilitarConductor(persona!.clave, m, true, desde || null);
      for (const m of quitadas) await api.pdHabilitarConductor(persona!.clave, m, false);
    },
    onSuccess: async () => { toast.ok(`Habilitaciones de ${persona!.nombre} guardadas.`); await refrescar(); onCerrar(); },
    onError: async () => { await refrescar(); },
  });
  return (
    <Sheet abierto={abierto} onCerrar={() => { if (!guardar.isPending) onCerrar(); }} ancho="md" titulo="Habilitar conductor" descripcion="Elige a la persona y los carros que puede conducir.">
      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        <PersonaPicker etiqueta="Persona" personas={personas} valor={persona} onCambio={setPersona} />
        {persona && (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-[13px] font-semibold text-tinta2">Carros que puede conducir</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {carros.map((m) => (
                  <button key={m} type="button" role="checkbox" aria-checked={sel.includes(m)} onClick={() => setSel((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))}
                    className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-linea px-3 text-left hover:bg-surf2">
                    <Marca activa={sel.includes(m)} /><span className="font-medium">{m}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            {nuevas.length > 0 && <Field etiqueta="Habilitado desde" htmlFor={`${id}-desde`}><FechaInput id={`${id}-desde`} value={desde} onChange={setDesde} max={hoyISO()} /></Field>}
            {quitadas.length > 0 && <Aviso tono="aviso">Se quitará la habilitación de {quitadas.join(', ')}.</Aviso>}
          </>
        )}
        {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar todo">{msgError(guardar.error)}</Aviso>}
        <PieHoja>
          <Button variante="secundario" onClick={onCerrar} disabled={guardar.isPending}>Cancelar</Button>
          <Button type="submit" cargando={guardar.isPending} disabled={!persona || (!nuevas.length && !quitadas.length)}>Guardar</Button>
        </PieHoja>
      </form>
    </Sheet>
  );
}
