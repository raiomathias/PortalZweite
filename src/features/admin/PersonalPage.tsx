import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, IdCard, MailPlus, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import * as api from '@/api';
import type { EstadoInvitacion, InvitacionNueva, MenuAdmin, Usuario } from '@/api/types';
import { ROL_ADMIN, useCargos, useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Avatar, Badge, Buscador, Button, Chip, EmptyState, ErrorState, ListaSkeleton, TRAZO, useConfirmar, usePaginado, useToast } from '@/components/ui';
import { CATEGORIAS, plural, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { accesosDe, seccionesDe, type CargoVigente } from '@/lib/accesos';
import { permisosDelCargo, titularEn } from '@/lib/cargos';
import { msgError } from './comunes';
import { EditorPersona, type ObjetivoPersona } from './EditorPersona';
import { BadgeInvitacion, Invitaciones } from './Invitaciones';
import { categoriaDe, Marcas, nombreDe, PanelPersona } from './PanelPersona';
import { coincide, plano } from '@/lib/buscar';

/** Personal: el Administrador de sistema gestiona; quien tiene «Estadísticas» solo ve la lista y las fichas. */
export default function PersonalPage() {
  const { esAdminSistema } = useSesion();
  return esAdminSistema ? <PersonalAdmin /> : <PersonalLectura />;
}

type Filtro = 'todas' | 'panel' | 'fuera' | 'baja';
/** Personas del sistema (solo Administrador de sistema). Tocar una abre todo lo suyo: qué puede hacer, su cuenta y su actividad. */
function PersonalAdmin() {
  const esc = useEsEscritorio();
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { sesion } = useSesion();
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState<ObjetivoPersona | null>(null);
  const [invitar, setInvitar] = useState<{ listas: InvitacionNueva[] | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const q = useQuery({ queryKey: ['admin', 'personal'], queryFn: api.listarUsuarios });
  const menus = useQuery({ queryKey: ['admin', 'menus-usuarios'], queryFn: async (): Promise<Record<string, MenuAdmin[]>> => (await api.pdAdminMenusUsuarios()) ?? {} });
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: api.pdAdminRoles });
  const invit = useQuery({ queryKey: ['admin', 'invitaciones'], queryFn: async () => { try { return (await api.pdAdminInvitaciones()) ?? {}; } catch { return {} as Record<string, EstadoInvitacion>; } } });
  const { datos: cargos, tramos } = useCargos();
  const menusDe = (u: string): MenuAdmin[] => menus.data?.[u] ?? [];

  const todos = useMemo(() => (Array.isArray(q.data) ? q.data : []), [q.data]);
  const cargoDe = useMemo(() => {
    const m = new Map<string, { nombre: string; vigente: CargoVigente | null }>();
    cargos.cargos.forEach((c) => { const u = titularEn(tramos, c.clave), da = permisosDelCargo(c); if (u && (!m.has(u) || (da && !m.get(u)!.vigente))) m.set(u, { nombre: c.nombre, vigente: da && { clave: c.clave, nombre: c.nombre, da } }); });
    return m;
  }, [cargos, tramos]);
  // Sin los accesos o los grupos no se muestra un total a medias: se dice que falta.
  const accesos = useMemo(() => (menus.data && roles.data ? new Map(todos.map((p) => [p.usuario, accesosDe(p, menus.data[p.usuario] ?? [], roles.data.roles, cargoDe.get(p.usuario)?.vigente)])) : null), [todos, menus.data, roles.data, cargoDe]);
  const entraA = (p: Usuario) => (p.baja_en ? '' : accesos ? seccionesDe(accesos.get(p.usuario)!) : null);
  const deBaja = todos.filter((p) => p.baja_en).length;

  const lista = useMemo(() => {
    const t = plano(texto);
    return todos.filter((p) => {
      if (filtro === 'baja' ? !p.baja_en : p.baja_en && !(filtro === 'todas' && t)) return false;
      if (filtro === 'panel' && !(accesos && seccionesDe(accesos.get(p.usuario)!))) return false;
      if (filtro === 'fuera' && p.lista !== false) return false;
      return !t || coincide(t, nombreDe(p), p.usuario, p.permisos, cargoDe.get(p.usuario)?.nombre);
    });
  }, [todos, texto, filtro, accesos, cargoDe]);
  const { visibles, boton } = usePaginado(lista, 20, `${filtro}|${texto}`);
  const persona = todos.find((p) => p.usuario === abierta) ?? null;
  const refrescar = () => Promise.all([['admin'], ['directorio'], ['cargos'], ['stats-datos']].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const hacer = async (f: () => Promise<void>) => { setOcupado(true); try { await f(); } catch (e) { toast.error(msgError(e)); } finally { setOcupado(false); } };

  const invitarA = async (p: Usuario) => {
    if (!(await confirmar({ titulo: `¿Crear una invitación para ${nombreDe(p)}?`, texto: 'Es un enlace de un solo uso, válido por 7 días, para que cree su contraseña. Si tenía una invitación sin usar, se anula.', accion: 'Crear invitación' }))) return;
    await hacer(async () => { const listas = await api.pdAdminCrearInvitaciones([p.usuario], 7); void qc.invalidateQueries({ queryKey: ['admin', 'invitaciones'] }); setAbierta(null); setInvitar({ listas }); });
  };
  const baja = async (p: Usuario, dar: boolean) => {
    if (dar && !(await confirmar({ titulo: `¿Dar de baja a ${nombreDe(p)}?`, texto: 'No podrá ingresar y se cerrarán sus sesiones. Saldrá de las listas de asistencia, guardias y rankings. Su historial se conserva y la puedes reactivar cuando quieras.', accion: 'Dar de baja', destructivo: true }))) return;
    await hacer(async () => {
      const r = await api.pdAdminBaja(p.usuario, dar);
      await refrescar(); setAbierta(null);
      toast.ok(dar ? `${nombreDe(p)} quedó de baja.` : `${nombreDe(p)} puede volver a ingresar.`);
      if (dar && r?.turnos > 0) toast.error(`Sigue en ${plural(r.turnos, 'turno próximo', 'turnos próximos')}: cámbialo en Guardias › Turnos.`);
    });
  };
  const eliminar = async (p: Usuario) => {
    if (!(await confirmar({ titulo: `¿Eliminar definitivamente a ${nombreDe(p)}?`, texto: <>Se borran su cuenta, sus <b>cargos</b> (también los anteriores), sus <b>preselecciones</b>, sus habilitaciones de conductor y sus invitaciones. Sus partes y guardias quedan solo con la clave {p.usuario}, sin nombre. No se puede deshacer.{'baja_en' in p && !p.baja_en && ' Si solo se retiró, usa «Dar de baja».'}</>, accion: 'Eliminar', destructivo: true }))) return;
    await hacer(async () => { await api.eliminarUsuario(p.usuario); await refrescar(); setAbierta(null); toast.ok('Persona eliminada.'); });
  };

  const acciones = (
    <div className="flex flex-wrap gap-2 lg:justify-end">
      <Button tam="sm" variante="secundario" className="max-lg:h-11 max-lg:flex-1" icono={<MailPlus size={16} strokeWidth={TRAZO} />} onClick={() => setInvitar({ listas: null })}>Invitar a varios</Button>
      <Button tam="sm" className="max-lg:h-11 max-lg:flex-1" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setObjetivo({ modo: 'nuevo' })}>Agregar persona</Button>
    </div>
  );
  const tipo = (p: Usuario) => <>{cargoDe.has(p.usuario) && <Badge tono="pri">{cargoDe.get(p.usuario)!.nombre}</Badge>}<Badge tono={p.permisos === ROL_ADMIN ? 'pri' : 'neutro'}>{p.permisos}</Badge></>;
  const fallo = menus.error ?? roles.error;
  const textoAcceso = (p: Usuario) => { const e = entraA(p); return e === null ? (fallo ? 'No se pudo cargar' : '…') : e || '—'; };

  return (
    <>
      <Titulo detalle={q.data ? `${plural(todos.length - deBaja, 'persona', 'personas')}. Toca una para ver qué puede hacer, editarla o invitarla.` : 'Personas con cuenta en el portal.'} accion={esc ? acciones : undefined}>Personas</Titulo>
      {!esc && acciones}
      <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, clave, tipo o cargo" etiqueta="Buscar personal" />
      <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
        {([['todas', 'Todas'], ['panel', 'Con acceso al panel'], ['fuera', 'Fuera de las listas'], ...(deBaja ? [['baja', `De baja (${deBaja})`]] : [])] as Array<[Filtro, string]>).map(([v, t]) => <Chip key={v} activo={filtro === v} contorno className="h-11 lg:h-9" onClick={() => setFiltro(v)}>{t}</Chip>)}
      </div>
      {fallo && <Aviso tono="peligro" titulo="No se pudieron cargar los accesos">{msgError(fallo)} <button type="button" className="font-semibold underline" onClick={() => { void menus.refetch(); void roles.refetch(); }}>Reintentar</button></Aviso>}
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar el personal" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="No se encontró a nadie" texto="Nadie coincide con la búsqueda o el filtro." accion={<Button variante="secundario" onClick={() => { setTexto(''); setFiltro('todas'); }}>Ver todas</Button>} />
        : esc ? (
          <div className="overflow-x-auto rounded-[14px] border border-linea bg-surf">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:px-3 [&>th]:py-2.5 [&>th]:text-left [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-tinta3">
                  <th scope="col">Nombre</th><th scope="col">Cargo y tipo</th><th scope="col">Entra al panel a</th><th scope="col">Cuenta</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.usuario} onClick={() => setAbierta(p.usuario)} className="cursor-pointer border-b border-linea last:border-b-0 hover:bg-surf2 [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
                    <td><div className="flex items-center gap-2.5"><Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} tam="sm" />
                      <div className="min-w-0"><button type="button" aria-label={`Abrir a ${nombreDe(p)}`} className="text-left font-semibold" onClick={(e) => { e.stopPropagation(); setAbierta(p.usuario); }}>{nombreDe(p)}</button><span className="block text-[12.5px] text-tinta2">{p.usuario} · {categoriaDe(p)}</span></div></div></td>
                    <td><div className="flex flex-wrap gap-1">{tipo(p)}<Marcas p={p} /></div></td>
                    <td className="text-tinta2">{textoAcceso(p)}</td>
                    <td><BadgeInvitacion e={invit.data?.[p.usuario]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {visibles.map((p) => (
              <button key={p.usuario} type="button" aria-label={`Abrir a ${nombreDe(p)}`} onClick={() => setAbierta(p.usuario)} className="flex w-full items-center gap-3 border-b border-linea px-3.5 py-3 text-left last:border-b-0 hover:bg-surf2">
                <Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b>{nombreDe(p)}</b>
                  <span className="text-[12.5px] text-tinta2">Clave {p.usuario} · {categoriaDe(p)}</span>
                  <span className="flex flex-wrap gap-1">{tipo(p)}<Marcas p={p} /></span>
                  {entraA(p) && <span className="text-[12.5px] text-tinta2">Entra al panel a: {entraA(p)}</span>}
                </span>
                <ChevronRight size={18} strokeWidth={TRAZO} className="shrink-0 text-tinta3" />
              </button>
            ))}
          </div>
        )}
      {!q.isPending && !q.isError && lista.length > 0 && <div className="flex flex-col items-stretch lg:items-center">{boton}</div>}
      <PanelPersona persona={persona} accesos={persona ? accesos?.get(persona.usuario) : undefined} cargo={persona ? cargoDe.get(persona.usuario)?.vigente : null} invitacion={persona ? invit.data?.[persona.usuario] : undefined} ocupado={ocupado}
        esYo={persona?.usuario === sesion?.usuario} onCerrar={() => setAbierta(null)}
        acciones={{ editar: () => { if (persona) { setAbierta(null); setObjetivo({ modo: 'editar', persona }); } }, invitar: () => { if (persona) void invitarA(persona); }, baja: (d) => { if (persona) void baja(persona, d); }, eliminar: () => { if (persona) void eliminar(persona); } }} />
      <Invitaciones abierto={!!invitar} listas={invitar?.listas} onCerrar={() => setInvitar(null)} personas={todos.filter((p) => !p.baja_en)} estados={invit.data ?? {}} />
      <EditorPersona objetivo={objetivo} accesos={objetivo?.modo === 'editar' ? accesos?.get(objetivo.persona.usuario) : undefined} menusActuales={objetivo?.modo === 'editar' ? (menus.isSuccess ? menusDe(objetivo.persona.usuario) : undefined) : []} onCerrar={() => setObjetivo(null)} onInvitada={(listas) => setInvitar({ listas })} />
    </>
  );
}

/** Lista de solo lectura para quien tiene «Estadísticas»: sin agregar, editar, invitar ni eliminar. */
function PersonalLectura() {
  const { fotoDe } = useDirectorio();
  const [texto, setTexto] = useState('');
  const q = useQuery({ queryKey: ['stats-datos'], queryFn: api.pdAdminStatsDatos, staleTime: 5 * 60_000 });
  const todos = useMemo(() => (q.data?.personas ?? []).map(([usuario, nombre, categoria, lista, permisos]) => ({ usuario, nombre: nombre || usuario, categoria, lista, permisos })), [q.data]);
  const lista = useMemo(() => {
    const t = plano(texto);
    return t ? todos.filter((p) => coincide(t, p.nombre, p.usuario, p.permisos)) : todos;
  }, [todos, texto]);
  const { visibles, boton } = usePaginado(lista, 20, texto);
  return (
    <>
      <Titulo detalle={q.data ? `${plural(todos.length, 'persona registrada', 'personas registradas')}. Toca una para ver su ficha.` : 'Fichas del personal.'}>Personal</Titulo>
      <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, clave o rol" etiqueta="Buscar personal" />
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar el personal" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="No se encontró a nadie" texto={texto ? 'Revisa el nombre, la clave o el rol que escribiste.' : 'Todavía no hay personal registrado.'} accion={texto ? <Button variante="secundario" onClick={() => setTexto('')}>Limpiar búsqueda</Button> : undefined} />
        : (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {visibles.map((p) => (
              <Link key={p.usuario} to={`/admin/personal/${encodeURIComponent(p.usuario)}`} className="flex items-center gap-3 border-b border-linea px-3.5 py-3 text-tinta no-underline last:border-b-0 hover:bg-surf2">
                <Avatar nombre={p.nombre} clave={p.usuario} foto={fotoDe(p.usuario)} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b className="font-medium">{p.nombre}</b>
                  <span className="text-[12.5px] text-tinta2">Clave {p.usuario} · {CATEGORIAS[(p.categoria || 'activos') as Categoria] ?? p.categoria}</span>
                  <span className="flex flex-wrap gap-1"><Badge>{p.permisos}</Badge>{!p.lista && <Badge tono="aviso">Fuera de las listas</Badge>}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-pri"><IdCard size={18} strokeWidth={TRAZO} /><span className="max-sm:sr-only">Ver ficha</span><ChevronRight size={16} strokeWidth={TRAZO} /></span>
              </Link>
            ))}
          </div>
        )}
      {!q.isPending && !q.isError && lista.length > 0 && <div className="flex flex-col items-stretch lg:items-center">{boton}</div>}
    </>
  );
}
