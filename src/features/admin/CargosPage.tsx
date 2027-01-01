import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { AsignacionCargo, Cargo, CategoriaCargo, Persona, RolCargo } from '@/api/types';
import { useCargos, useDirectorio } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Badge, Button, Card, EmptyState, ErrorState, FechaInput, Field, HoraInput, IconButton, Input, ListaSkeleton, PersonaPicker, Select, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { estadoTramo, fFechaCargo, inicioTramo, permisosDelCargo, titularEn } from '@/lib/cargos';
import { esHora, fFecha, hoyISO, sumarDias } from '@/lib/fechas';
import { msgError } from './comunes';
import { HojaPeriodo, IconoPeriodo, LineaTiempo } from './PeriodoCargos';

const I = { size: 18, strokeWidth: TRAZO };
type EditCargo = { original: string | null; clave: string; nombre: string; orden: string; categoria: CategoriaCargo; rol: RolCargo };
const CATEGORIAS: Array<{ id: CategoriaCargo; titulo: string; singular: string }> = [
  { id: 'operativo', titulo: 'Operativos', singular: 'Operativo' },
  { id: 'administrativo', titulo: 'Administrativos', singular: 'Administrativo' },
];
type EditAsig = { id: number | null; cargo: Cargo; persona: Persona | null; desde: string; hasta: string; desdeHora: string; hastaHora: string };
/** Datos de la asignación con los nombres que usa `lib/cargos`. */
const tramo = (a: AsignacionCargo) => ({ desde: a.desde, hasta: a.hasta, desdeHora: a.desde_hora, hastaHora: a.hasta_hora });

/** Claves radiales de los cargos (Capitán 42, Teniente 4° 204…) y quién los tiene en cada período. Solo Administrador de sistema. */
export default function CargosPage() {
  const q = useCargos();
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { dir, porClave } = useDirectorio();
  const todos = [...dir.todos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const [cargo, setCargo] = useState<EditCargo | null>(null);
  const [asig, setAsig] = useState<EditAsig | null>(null);
  const [periodo, setPeriodo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const hoy = hoyISO();
  const refrescar = () => Promise.all([qc.invalidateQueries({ queryKey: ['cargos'] }), qc.invalidateQueries({ queryKey: ['stats-datos'] }), qc.invalidateQueries({ queryKey: ['admin', 'personal'] }), qc.invalidateQueries({ queryKey: ['admin', 'roles'] }), qc.invalidateQueries({ queryKey: ['admin', 'roles-usuarios'] })]);
  const nombreDe = (u: string, n?: string | null) => porClave.get(u)?.nombre ?? n ?? u;

  const guardarCargo = async () => {
    if (!cargo) return;
    const clave = cargo.clave.trim(), nombre = cargo.nombre.trim();
    if (!clave || !nombre) { toast.error(!clave ? 'Escribe la clave radial.' : 'Escribe el nombre del cargo.'); return; }
    setOcupado(true);
    try { await api.pdAdminCargoGuardar(cargo.original, clave, nombre, Number(cargo.orden) || 0, cargo.categoria, cargo.categoria === 'operativo' ? cargo.rol : null); toast.ok('Cargo guardado.'); await refrescar(); setCargo(null); }
    catch (e) { toast.error(msgError(e)); } finally { setOcupado(false); }
  };
  const eliminarCargo = async (c: Cargo) => {
    if (!(await confirmar({ titulo: `¿Eliminar el cargo ${c.nombre} (${c.clave})?`, texto: 'Se borran también sus asignaciones. Los partes que usaron la clave la conservan, pero ya no se sumarán a ninguna persona.', accion: 'Eliminar', destructivo: true }))) return;
    try { await api.pdAdminCargoEliminar(c.clave); toast.ok('Cargo eliminado.'); await refrescar(); } catch (e) { toast.error(msgError(e)); }
  };
  const guardarAsig = async () => {
    if (!asig) return;
    if (!asig.persona) { toast.error('Elige a la persona.'); return; }
    if (!asig.desde) { toast.error('Indica desde qué fecha tiene el cargo.'); return; }
    if ((asig.desdeHora && !esHora(asig.desdeHora)) || (asig.hasta && asig.hastaHora && !esHora(asig.hastaHora))) { toast.error('Escribe la hora como HH:MM (24 horas).'); return; }
    if (asig.hasta && (asig.hasta < asig.desde || (asig.hasta === asig.desde && asig.hastaHora && asig.hastaHora <= (asig.desdeHora || '00:00')))) { toast.error('«Hasta» debe ser posterior a «Desde».'); return; }
    setOcupado(true);
    try {
      // Al asignar un titular nuevo sin «hasta», la base cierra el período abierto anterior justo cuando asume el nuevo (todo o nada).
      await api.pdAdminAsignacionGuardar(asig.id, asig.cargo.clave, asig.persona.clave, asig.desde, asig.hasta || null, asig.desdeHora, asig.hasta ? asig.hastaHora : '');
      toast.ok('Asignación guardada.'); await refrescar(); setAsig(null);
    } catch (e) { toast.error(msgError(e)); await refrescar(); } finally { setOcupado(false); }
  };
  const quitarAsig = async (a: AsignacionCargo, c: Cargo) => {
    if (!(await confirmar({ titulo: `¿Quitar a ${nombreDe(a.usuario, a.nombre)} de ${c.nombre}?`, texto: 'Lo registrado con la clave del cargo en ese período ya no se sumará a esta persona. Para indicar que dejó el cargo, mejor edita la fecha «hasta».', accion: 'Quitar', destructivo: true }))) return;
    try { await api.pdAdminAsignacionEliminar(a.id); toast.ok('Asignación quitada.'); await refrescar(); } catch (e) { toast.error(msgError(e)); }
  };

  return (
    <>
      <Titulo detalle="Cada cargo tiene su clave radial. Asigna quién lo tiene y desde cuándo: en estadísticas y PDF, lo registrado con la clave del cargo (mando, conductor) se suma a la clave de voluntario de quien lo tenía en esa fecha y hora. Los cargos operativos dan permisos de «Oficial» o «Ayudante» mientras duran; los administrativos no dan permisos."
        accion={<Button tam="sm" icono={<Plus size={16} strokeWidth={TRAZO} />} onClick={() => setCargo({ original: null, clave: '', nombre: '', orden: String((q.datos.cargos.at(-1)?.orden ?? 0) + 1), categoria: 'operativo', rol: 'oficial' })}>Nuevo cargo</Button>}>Claves radiales</Titulo>
      {q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar los cargos" error={q.error} onReintentar={() => void q.refetch()} />
        : !q.datos.cargos.length ? <EmptyState tipo="busqueda" titulo="Todavía no hay cargos" texto="Agrega los cargos de la oficialidad y el directorio con su clave radial (ej. 42 · Capitán, 204 · Teniente 4°)." />
        : <>
        <div className="flex flex-wrap items-center gap-2.5 rounded-[14px] border border-linea bg-surf p-3.5">
          <p className="min-w-0 flex-1 basis-[220px] text-[13.5px]">{(() => {
            const f = q.datos.asignaciones.filter((a) => estadoTramo(tramo(a)) === 'proximo').sort((a, b) => inicioTramo(tramo(a)).localeCompare(inicioTramo(tramo(b))));
            return f.length ? <><b>Próximo período preparado:</b> {f.length === 1 ? '1 cargo' : `${f.length} cargos`} desde el {fFecha(f[0].desde)} a las {f[0].desde_hora || '00:00'}.</> : <>Deja lista la próxima oficialidad: entra en vigencia sola en la fecha y hora que indiques.</>;
          })()}</p>
          <Button tam="sm" variante="secundario" icono={IconoPeriodo} onClick={() => setPeriodo(true)}>{q.datos.asignaciones.some((a) => estadoTramo(tramo(a)) === 'proximo') ? 'Editar próximo período' : 'Preparar próximo período'}</Button>
        </div>
        <LineaTiempo datos={q.datos} hoy={hoy} nombreDe={nombreDe} />
        {CATEGORIAS.map((cat) => {
          const cargos = q.datos.cargos.filter((c) => (c.categoria ?? 'operativo') === cat.id);
          return (
          <section key={cat.id} aria-label={cat.titulo} className="flex flex-col gap-2.5">
          <h3 className="eyebrow">{cat.titulo}</h3>
          {!cargos.length && <p className="text-[13px] text-tinta2">No hay cargos en esta categoría.</p>}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {cargos.map((c) => {
              const lista = q.datos.asignaciones.filter((a) => a.cargo === c.clave).sort((a, b) => inicioTramo(tramo(b)).localeCompare(inicioTramo(tramo(a))));
              const titular = titularEn(q.tramos, c.clave);
              return (
                <Card key={c.clave} className="flex min-w-0 flex-col gap-3" data-cargo={c.clave}>
                  <div className="flex items-start gap-2">
                    <span className="titulo grid h-10 min-w-[52px] place-items-center rounded-[9px] bg-pri px-2 text-[18px] text-white">{c.clave}</span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-[17px] font-semibold">{c.nombre}</h4>
                      {permisosDelCargo(c) && <span className="block text-[12.5px] text-tinta2">Da permisos de {permisosDelCargo(c)}</span>}
                      <span className="text-[12.5px] text-tinta2">{titular ? `Hoy: ${nombreDe(titular)} (${titular})` : 'Sin titular vigente'}</span>
                    </div>
                    <IconButton etiqueta={`Editar el cargo ${c.nombre}`} onClick={() => setCargo({ original: c.clave, clave: c.clave, nombre: c.nombre, orden: String(c.orden), categoria: c.categoria ?? 'operativo', rol: c.rol ?? 'oficial' })}><Pencil {...I} /></IconButton>
                    <IconButton etiqueta={`Eliminar el cargo ${c.nombre}`} className="text-peligro" onClick={() => void eliminarCargo(c)}><Trash2 {...I} /></IconButton>
                  </div>
                  <div className="overflow-hidden rounded-[14px] border border-linea">
                    {lista.map((a) => (
                      <div key={a.id} className="flex items-center gap-2 border-b border-linea px-3 py-2 last:border-b-0">
                        <div className="min-w-0 flex-1">
                          <b className="block truncate font-medium">{nombreDe(a.usuario, a.nombre)} <span className="font-normal text-tinta2">({a.usuario})</span></b>
                          <span className="text-[12.5px] text-tinta2">Desde {fFechaCargo(a.desde, a.desde_hora)}{a.hasta ? ` hasta ${fFechaCargo(a.hasta, a.hasta_hora)}` : ''}</span>
                        </div>
                        {{ vigente: <Badge tono="pri">Vigente</Badge>, proximo: <Badge>Próximo</Badge>, anterior: null }[estadoTramo(tramo(a))]}
                        <IconButton etiqueta={`Editar la asignación de ${nombreDe(a.usuario, a.nombre)} en ${c.nombre}`} onClick={() => setAsig({ id: a.id, cargo: c, persona: porClave.get(a.usuario) ?? { clave: a.usuario, nombre: a.nombre ?? a.usuario }, desde: a.desde, hasta: a.hasta ?? '', desdeHora: a.desde_hora ?? '00:00', hastaHora: a.hasta_hora ?? '' })}><Pencil {...I} /></IconButton>
                        <IconButton etiqueta={`Quitar a ${nombreDe(a.usuario, a.nombre)} de ${c.nombre}`} className="text-peligro" onClick={() => void quitarAsig(a, c)}><Trash2 {...I} /></IconButton>
                      </div>
                    ))}
                    {!lista.length && <p className="px-3 py-3 text-[13px] text-tinta2">Nadie asignado todavía.</p>}
                  </div>
                  <Button tam="sm" variante="secundario" className="self-start" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setAsig({ id: null, cargo: c, persona: null, desde: hoy, hasta: '', desdeHora: '00:00', hastaHora: '' })}>Asignar persona</Button>
                </Card>
              );
            })}
          </div>
          </section>
          );
        })}
        <HojaPeriodo abierto={periodo} onCerrar={() => setPeriodo(false)} onGuardado={refrescar} datos={q.datos} tramos={q.tramos} hoy={hoy} nombreDe={nombreDe} personas={todos} />
        </>}

      <Sheet abierto={!!cargo} onCerrar={() => { if (!ocupado) setCargo(null); }} titulo={cargo?.original ? 'Editar cargo' : 'Nuevo cargo'} descripcion="La clave radial no puede ser la clave de voluntario de alguien."
        pie={<><Button variante="secundario" disabled={ocupado} onClick={() => setCargo(null)}>Cancelar</Button><Button cargando={ocupado} onClick={() => void guardarCargo()}>Guardar</Button></>}>
        {cargo && (
          <div className="flex flex-col gap-3">
            <Field etiqueta="Clave radial" htmlFor="cg-clave" ayuda={cargo.original && cargo.original !== cargo.clave.trim() ? 'Al cambiarla, los partes ya registrados con la clave anterior dejan de sumarse a la persona.' : 'Ej.: 42, 204, 206-A.'}>
              <Input id="cg-clave" value={cargo.clave} autoComplete="off" onChange={(e) => setCargo({ ...cargo, clave: e.target.value })} />
            </Field>
            <Field etiqueta="Nombre del cargo" htmlFor="cg-nombre"><Input id="cg-nombre" value={cargo.nombre} placeholder="Ej.: Capitán" onChange={(e) => setCargo({ ...cargo, nombre: e.target.value })} /></Field>
            <Field etiqueta="Categoría" htmlFor="cg-categoria">
              <Select id="cg-categoria" value={cargo.categoria} onChange={(e) => setCargo({ ...cargo, categoria: e.target.value as CategoriaCargo })}>{CATEGORIAS.map((x) => <option key={x.id} value={x.id}>{x.singular}</option>)}</Select>
            </Field>
            {cargo.categoria === 'operativo'
              ? <Field etiqueta="Permisos que da" htmlFor="cg-rol" ayuda="Su titular los recibe al empezar el cargo y los pierde al terminar.">
                <Select id="cg-rol" value={cargo.rol} onChange={(e) => setCargo({ ...cargo, rol: e.target.value as RolCargo })}><option value="oficial">Oficial</option><option value="ayudante">Ayudante</option></Select>
              </Field>
              : <p className="text-[12.5px] text-tinta2">Los cargos administrativos no dan permisos extra.</p>}
            <Field etiqueta="Orden" htmlFor="cg-orden" opcional ayuda="Para ordenar la lista (y las sugerencias al elegir mando o conductor)."><Input id="cg-orden" inputMode="numeric" value={cargo.orden} onChange={(e) => setCargo({ ...cargo, orden: e.target.value.replace(/\D/g, '') })} /></Field>
          </div>
        )}
      </Sheet>

      <Sheet abierto={!!asig} onCerrar={() => { if (!ocupado) setAsig(null); }} titulo={asig ? `${asig.cargo.nombre} (${asig.cargo.clave})` : ''} descripcion={asig?.id ? 'Editar el período.' : 'Asignar una persona al cargo.'}
        pie={<><Button variante="secundario" disabled={ocupado} onClick={() => setAsig(null)}>Cancelar</Button><Button cargando={ocupado} onClick={() => void guardarAsig()}>Guardar</Button></>}>
        {asig && (
          <div className="flex flex-col gap-3">
            <PersonaPicker etiqueta="Persona" valor={asig.persona} onCambio={(persona) => setAsig({ ...asig, persona })} personas={todos} max={4} />
            <div className="grid grid-cols-2 gap-3">
              <Field etiqueta="Desde" htmlFor="as-desde"><FechaInput id="as-desde" value={asig.desde} onChange={(desde) => setAsig({ ...asig, desde })} /></Field>
              <Field etiqueta="Hora de inicio" htmlFor="as-desde-hora"><HoraInput id="as-desde-hora" value={asig.desdeHora} onChange={(desdeHora) => setAsig({ ...asig, desdeHora })} /></Field>
              <Field etiqueta="Hasta" htmlFor="as-hasta" opcional><FechaInput id="as-hasta" value={asig.hasta} onChange={(hasta) => setAsig({ ...asig, hasta })} /></Field>
              <Field etiqueta="Hora de término" htmlFor="as-hasta-hora" opcional><HoraInput id="as-hasta-hora" value={asig.hastaHora} disabled={!asig.hasta} onChange={(hastaHora) => setAsig({ ...asig, hastaHora })} /></Field>
            </div>
            <p className="text-xs text-tinta3">Deja «Hasta» vacío si sigue en el cargo. Sin hora de término, el último día va completo.</p>
            {asig.id == null && !asig.hasta && q.datos.asignaciones.some((a) => a.cargo === asig.cargo.clave && !a.hasta && inicioTramo(tramo(a)) < inicioTramo(asig)) && (
              <Aviso tono="info">El período vigente de {nombreDe(q.datos.asignaciones.find((a) => a.cargo === asig.cargo.clave && !a.hasta)!.usuario)} se cerrará el {asig.desdeHora && asig.desdeHora !== '00:00' ? fFechaCargo(asig.desde, asig.desdeHora) : fFecha(sumarDias(asig.desde, -1))}.</Aviso>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
