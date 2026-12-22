import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, IdCard, MailPlus, Pencil, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import * as api from '@/api';
import type { EstadoInvitacion, MenuAdmin, Usuario } from '@/api/types';
import { ROL_ADMIN, useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Avatar, Badge, Buscador, Button, EmptyState, ErrorState, IconButton, ListaSkeleton, TRAZO, usePaginado } from '@/components/ui';
import { CATEGORIAS, plural, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { EditorPersona, ETIQUETA_MENU, type ObjetivoPersona } from './EditorPersona';
import { BadgeInvitacion, Invitaciones } from './Invitaciones';

const NOMBRE_ROL: Record<string, string> = { ayudante: 'Ayudante', oficial: 'Oficial' };
const nombreDe = (p: Usuario) => p.nombre_persona || p.nombre || p.usuario;
const categoriaDe = (p: Usuario) => CATEGORIAS[(p.categoria || 'activos') as Categoria] ?? String(p.categoria);

function Marcas({ p }: { p: Usuario }) {
  return <>{p.es_encargado && <Badge>Encargado</Badge>}{p.conductor_rentado ? <Badge tono="pri">Conductor rentado</Badge> : p.es_conductor && <Badge>Conductor</Badge>}{p.lista === false && <Badge tono="aviso">Fuera de las listas</Badge>}</>;
}

/** Personal: el Administrador de sistema gestiona; quien tiene «Estadísticas» solo ve la lista y las fichas. */
export default function PersonalPage() {
  const { esAdminSistema } = useSesion();
  return esAdminSistema ? <PersonalAdmin /> : <PersonalLectura />;
}

/** Personal y usuarios (solo Administrador de sistema). Las contraseñas no se muestran aquí, igual que antes. */
function PersonalAdmin() {
  const esc = useEsEscritorio();
  const nav = useNavigate();
  const ficha = (p: Usuario) => nav(`/admin/personal/${encodeURIComponent(p.usuario)}`);
  const [texto, setTexto] = useState('');
  const [objetivo, setObjetivo] = useState<ObjetivoPersona | null>(null);
  const q = useQuery({ queryKey: ['admin', 'personal'], queryFn: api.listarUsuarios });
  // Si falla la consulta de menús, la lista se muestra igual (sin accesos), como en la app anterior.
  const menus = useQuery({ queryKey: ['admin', 'menus-usuarios'], queryFn: async () => { try { return (await api.pdAdminMenusUsuarios()) ?? {}; } catch { return {} as Record<string, MenuAdmin[]>; } } });
  const invit = useQuery({ queryKey: ['admin', 'invitaciones'], queryFn: async () => { try { return (await api.pdAdminInvitaciones()) ?? {}; } catch { return {} as Record<string, EstadoInvitacion>; } } });
  const [invitar, setInvitar] = useState<string[] | null>(null);
  const rolesQ = useQuery({ queryKey: ['admin', 'roles-usuarios'], queryFn: async () => { try { return (await api.pdAdminRolesUsuarios()) ?? {}; } catch { return {} as Record<string, string[]>; } } });
  const rolesDe = (u: string) => (rolesQ.data?.[u] ?? []).map((r) => NOMBRE_ROL[r] ?? r);
  const menusDe = (u: string): MenuAdmin[] => menus.data?.[u] ?? [];
  const textoMenus = (u: string) => menusDe(u).map((m) => ETIQUETA_MENU[m] ?? m).join(', ');

  const todos = useMemo(() => (Array.isArray(q.data) ? q.data : []), [q.data]);
  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return t ? todos.filter((p) => nombreDe(p).toLowerCase().includes(t) || (p.usuario || '').toLowerCase().includes(t) || (p.permisos || '').toLowerCase().includes(t)) : todos;
  }, [todos, texto]);
  const { visibles, boton } = usePaginado(lista, 20, texto);
  const editar = (p: Usuario) => setObjetivo({ modo: 'editar', persona: p });
  const acciones = (
    <div className="flex flex-wrap gap-2 lg:justify-end">
      <Button tam="sm" variante="secundario" className="max-lg:h-11 max-lg:flex-1" icono={<MailPlus size={16} strokeWidth={TRAZO} />} onClick={() => setInvitar([])}>Invitaciones</Button>
      <Button tam="sm" className="max-lg:h-11 max-lg:flex-1" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setObjetivo({ modo: 'nuevo' })}>Agregar persona</Button>
    </div>
  );
  const rol = (p: Usuario) => <>{<Badge tono={p.permisos === ROL_ADMIN ? 'pri' : 'neutro'}>{p.permisos}</Badge>}{rolesDe(p.usuario).map((r) => <Badge key={r} tono="pri">{r}</Badge>)}</>;

  return (
    <>
      <Titulo detalle={q.data ? `${plural(todos.length, 'persona registrada', 'personas registradas')}. Toca una para editarla o abre su ficha para ver su actividad.` : 'Personas y usuarios del sistema.'}
        accion={esc ? acciones : undefined}>
        Personal
      </Titulo>
      {!esc && acciones}
      <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, clave o rol" etiqueta="Buscar personal" />
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar el personal" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="No se encontró a nadie" texto={texto ? 'Revisa el nombre, la clave o el rol que escribiste.' : 'Todavía no hay personal registrado.'} accion={texto ? <Button variante="secundario" onClick={() => setTexto('')}>Limpiar búsqueda</Button> : undefined} />
        : esc ? (
          <div className="overflow-x-auto rounded-[14px] border border-linea bg-surf">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:px-3 [&>th]:py-2.5 [&>th]:text-left [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-tinta3">
                  <th scope="col">Nombre</th><th scope="col">Clave</th><th scope="col">Rol</th><th scope="col">Categoría</th><th scope="col">Marcas</th><th scope="col">Acceso al panel</th><th scope="col">Cuenta</th><th scope="col"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.usuario} className="border-b border-linea last:border-b-0 [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
                    <td><div className="flex items-center gap-2.5"><Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} tam="sm" /><b className="font-medium">{nombreDe(p)}</b></div></td>
                    <td className="whitespace-nowrap tabular-nums">{p.usuario}</td>
                    <td><div className="flex flex-wrap gap-1">{rol(p)}</div></td>
                    <td>{categoriaDe(p)}</td>
                    <td><div className="flex flex-wrap gap-1"><Marcas p={p} /></div></td>
                    <td className="text-tinta2">{p.permisos === ROL_ADMIN ? 'Todo' : textoMenus(p.usuario) || '—'}</td>
                    <td><BadgeInvitacion e={invit.data?.[p.usuario]} /></td>
                    <td><div className="flex justify-end">
                      <IconButton etiqueta={`Ver ficha de ${nombreDe(p)}`} className="text-pri" onClick={() => ficha(p)}><IdCard size={18} strokeWidth={TRAZO} /></IconButton>
                      <IconButton etiqueta={`Invitar a ${nombreDe(p)}`} className="text-pri" onClick={() => setInvitar([p.usuario])}><MailPlus size={18} strokeWidth={TRAZO} /></IconButton>
                      <IconButton etiqueta={`Editar a ${nombreDe(p)}`} className="text-pri" onClick={() => editar(p)}><Pencil size={18} strokeWidth={TRAZO} /></IconButton>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {visibles.map((p) => (
              <div key={p.usuario} className="flex items-stretch border-b border-linea last:border-b-0">
              <button type="button" onClick={() => editar(p)} className="flex min-w-0 flex-1 items-start gap-3 px-3.5 py-3 text-left hover:bg-surf2">
                <Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b>{nombreDe(p)}</b>
                  <span className="text-[12.5px] text-tinta2">Clave {p.usuario} · {categoriaDe(p)}</span>
                  <span className="flex flex-wrap gap-1">{rol(p)}<Marcas p={p} />{invit.data?.[p.usuario] && <BadgeInvitacion e={invit.data[p.usuario]} />}</span>
                  {menusDe(p.usuario).length > 0 && <span className="text-[12.5px] text-tinta2">Panel admin: {textoMenus(p.usuario)}</span>}
                </span>
                <Pencil size={17} strokeWidth={TRAZO} className="mt-1 shrink-0 text-tinta3" />
              </button>
              <button type="button" onClick={() => ficha(p)} aria-label={`Ver ficha de ${nombreDe(p)}`}
                className="flex w-[68px] shrink-0 flex-col items-center justify-center gap-0.5 border-l border-linea text-[11.5px] font-semibold text-pri hover:bg-surf2">
                <IdCard size={20} strokeWidth={TRAZO} />Ficha
              </button>
              </div>
            ))}
          </div>
        )}
      {!q.isPending && !q.isError && lista.length > 0 && <div className="flex flex-col items-stretch lg:items-center">{boton}</div>}
      <Invitaciones abierto={!!invitar} inicial={invitar ?? []} onCerrar={() => setInvitar(null)} personas={todos} estados={invit.data ?? {}} />
      <EditorPersona objetivo={objetivo} menusActuales={objetivo?.modo === 'editar' ? menusDe(objetivo.persona.usuario) : []} onCerrar={() => setObjetivo(null)} />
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
    const t = texto.trim().toLowerCase();
    return t ? todos.filter((p) => p.nombre.toLowerCase().includes(t) || p.usuario.toLowerCase().includes(t) || (p.permisos || '').toLowerCase().includes(t)) : todos;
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
