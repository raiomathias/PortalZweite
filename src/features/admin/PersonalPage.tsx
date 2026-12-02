import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil, UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { MenuAdmin, Usuario } from '@/api/types';
import { ROL_ADMIN } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Avatar, Badge, BotonExcel, Buscador, Button, EmptyState, ErrorState, ListaSkeleton, TRAZO, usePaginado } from '@/components/ui';
import { CATEGORIAS, plural, type Categoria } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { ETIQUETA_MENU } from '@/lib/permisos';
import { hoyISO } from '@/lib/fechas';
import { EditorPersona, type ObjetivoPersona } from './EditorPersona';

const nombreDe = (p: Usuario) => p.nombre_persona || p.nombre || p.usuario;
const categoriaDe = (p: Usuario) => CATEGORIAS[(p.categoria || 'activos') as Categoria] ?? String(p.categoria);

function Marcas({ p }: { p: Usuario }) {
  return <>{p.es_encargado && <Badge>Encargado</Badge>}{p.es_conductor && <Badge>Conductor</Badge>}{p.lista === false && <Badge tono="aviso">Fuera de las listas</Badge>}</>;
}

/** Personal y usuarios (solo Administrador de sistema). Las contraseñas no se muestran aquí, igual que antes. */
export default function PersonalPage() {
  const esc = useEsEscritorio();
  const [texto, setTexto] = useState('');
  const [objetivo, setObjetivo] = useState<ObjetivoPersona | null>(null);
  const q = useQuery({ queryKey: ['admin', 'personal'], queryFn: api.listarUsuarios });
  // Si falla la consulta de menús, la lista se muestra igual (sin accesos), como en la app anterior.
  const menus = useQuery({ queryKey: ['admin', 'menus-usuarios'], queryFn: async () => { try { return (await api.pdAdminMenusUsuarios()) ?? {}; } catch { return {} as Record<string, MenuAdmin[]>; } } });
  const menusDe = (u: string): MenuAdmin[] => menus.data?.[u] ?? [];
  const textoMenus = (u: string) => menusDe(u).map((m) => ETIQUETA_MENU[m] ?? m).join(', ');

  const todos = useMemo(() => (Array.isArray(q.data) ? q.data : []), [q.data]);
  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return t ? todos.filter((p) => nombreDe(p).toLowerCase().includes(t) || (p.usuario || '').toLowerCase().includes(t) || (p.permisos || '').toLowerCase().includes(t)) : todos;
  }, [todos, texto]);
  const { visibles, boton } = usePaginado(lista, 20, texto);
  const editar = (p: Usuario) => setObjetivo({ modo: 'editar', persona: p });
  const rol = (p: Usuario) => <Badge tono={p.permisos === ROL_ADMIN ? 'pri' : 'neutro'}>{p.permisos}</Badge>;

  return (
    <>
      <Titulo detalle={q.data ? `${plural(todos.length, 'persona registrada', 'personas registradas')}. Toca una para editarla.` : 'Personas y usuarios del sistema.'}
        accion={<Button tam="sm" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setObjetivo({ modo: 'nuevo' })}>Agregar persona</Button>}>
        Personal
      </Titulo>
      <div className="flex flex-wrap items-center gap-2">
        <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, clave o cargo" etiqueta="Buscar personal" className="min-w-[200px] flex-1" />
        {lista.length > 0 && <BotonExcel archivo={`personal_${hoyISO()}`} hoja="Personal" columnas={['Nombre', 'Clave', 'Cargo', 'Categoría', 'Encargado', 'Conductor', 'En las listas', 'Panel admin']}
          filas={() => lista.map((p) => [nombreDe(p), p.usuario, p.permisos, categoriaDe(p), p.es_encargado ? 'Sí' : 'No', p.es_conductor ? 'Sí' : 'No', p.lista === false ? 'No' : 'Sí', p.permisos === ROL_ADMIN ? 'Todo' : textoMenus(p.usuario)])} />}
      </div>
      {q.isPending ? <ListaSkeleton filas={6} />
        : q.isError ? <ErrorState titulo="No se pudo cargar el personal" error={q.error} onReintentar={() => void q.refetch()} />
        : !lista.length ? <EmptyState tipo="busqueda" titulo="No se encontró a nadie" texto={texto ? 'Revisa el nombre, la clave o el rol que escribiste.' : 'Todavía no hay personal registrado.'} accion={texto ? <Button variante="secundario" onClick={() => setTexto('')}>Limpiar búsqueda</Button> : undefined} />
        : esc ? (
          <div className="overflow-x-auto rounded-[14px] border border-linea bg-surf">
            <table className="w-full border-collapse text-[13.5px]">
              <thead>
                <tr className="[&>th]:border-b [&>th]:border-linea [&>th]:px-3 [&>th]:py-2.5 [&>th]:text-left [&>th]:text-xs [&>th]:font-semibold [&>th]:whitespace-nowrap [&>th]:text-tinta3">
                  <th scope="col">Nombre</th><th scope="col">Clave</th><th scope="col">Cargo</th><th scope="col">Categoría</th><th scope="col">Marcas</th><th scope="col">Acceso al panel</th><th scope="col"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.usuario} className="border-b border-linea last:border-b-0 [&>td]:px-3 [&>td]:py-2 [&>td]:align-middle">
                    <td><div className="flex items-center gap-2.5"><Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} tam="sm" /><b className="font-medium">{nombreDe(p)}</b></div></td>
                    <td className="whitespace-nowrap tabular-nums">{p.usuario}</td>
                    <td>{rol(p)}</td>
                    <td>{categoriaDe(p)}</td>
                    <td><div className="flex flex-wrap gap-1"><Marcas p={p} /></div></td>
                    <td className="text-tinta2">{p.permisos === ROL_ADMIN ? 'Todo' : textoMenus(p.usuario) || '—'}</td>
                    <td className="text-right"><Button variante="fantasma" tam="sm" icono={<Pencil size={16} strokeWidth={TRAZO} />} onClick={() => editar(p)} aria-label={`Editar a ${nombreDe(p)}`}>Editar</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {visibles.map((p) => (
              <button key={p.usuario} type="button" onClick={() => editar(p)} className="flex w-full items-start gap-3 border-b border-linea px-3.5 py-3 text-left last:border-b-0 hover:bg-surf2">
                <Avatar nombre={nombreDe(p)} clave={p.usuario} foto={p.foto_url} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <b>{nombreDe(p)}</b>
                  <span className="text-[12.5px] text-tinta2">Clave {p.usuario} · {categoriaDe(p)}</span>
                  <span className="flex flex-wrap gap-1">{rol(p)}<Marcas p={p} /></span>
                  {menusDe(p.usuario).length > 0 && <span className="text-[12.5px] text-tinta2">Panel admin: {textoMenus(p.usuario)}</span>}
                </span>
                <Pencil size={17} strokeWidth={TRAZO} className="mt-1 shrink-0 text-tinta3" />
              </button>
            ))}
          </div>
        )}
      {!q.isPending && !q.isError && lista.length > 0 && <div className="flex flex-col items-stretch lg:items-center">{boton}</div>}
      <EditorPersona objetivo={objetivo} menusActuales={objetivo?.modo === 'editar' ? menusDe(objetivo.persona.usuario) : []} onCerrar={() => setObjetivo(null)} />
    </>
  );
}
