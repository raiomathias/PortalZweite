import { useId, useMemo, useState, type ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { Usuario } from '@/api/types';
import { ROL_ADMIN, useCargos, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { hoyISO } from '@/lib/fechas';
import { Avatar, Aviso, Badge, Buscador, Button, Consulta, DataTable, EmptyState, Field, Input, Select, Sheet, TRAZO, useToast, type Columna } from '@/components/ui';
import { plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { Entrada, I, msgError, PieHoja, useInv } from './comunes';

const CLAVE = ['inv-usuarios'] as const;

/** Contraseña oculta por defecto, con botón para verla. Solo se muestra si el rol tiene permiso y el servidor la envía. */
function Contrasena({ u, visible, alternar }: { u: Usuario; visible: boolean; alternar: () => void }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="min-w-[84px] font-medium tabular-nums [overflow-wrap:anywhere]">{visible ? u.contrasena : '••••••••'}</span>
      <button type="button" onClick={alternar} aria-pressed={visible} aria-label={`${visible ? 'Ocultar' : 'Ver'} la contraseña de ${u.nombre}`}
        className="inline-flex h-11 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-semibold text-pri hover:bg-pri-soft lg:h-9">
        {visible ? <EyeOff size={16} strokeWidth={TRAZO} /> : <Eye size={16} strokeWidth={TRAZO} />}{visible ? 'Ocultar' : 'Ver'}
      </button>
    </span>
  );
}

export default function Usuarios() {
  const { permisos } = useInv();
  const esc = useEsEscritorio();
  const q = useQuery({ queryKey: CLAVE, queryFn: api.listarUsuarios });
  const [visibles, setVisibles] = useState<Set<string>>(new Set());
  const [texto, setTexto] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const alternar = (usuario: string) => setVisibles((s) => { const n = new Set(s); if (n.has(usuario)) n.delete(usuario); else n.add(usuario); return n; });
  const verClaves = (u: Usuario) => permisos.puede_ver_contrasenas === true && u.contrasena != null;

  const columnas = useMemo<Columna<Usuario>[]>(() => [
    { k: 'nombre', t: 'Nombre', render: (u) => <span className="flex items-center gap-2.5"><Avatar nombre={u.nombre} clave={u.usuario} foto={u.foto_url} tam="sm" /><b className="font-semibold">{u.nombre}</b></span> },
    { k: 'usuario', t: 'Usuario' },
    { k: 'permisos', t: 'Permisos', render: (u) => <Badge tono={u.permisos === 'Administrador de sistema' ? 'pri' : 'neutro'}>{u.permisos}</Badge> },
    ...(permisos.puede_ver_contrasenas ? [{ k: 'contrasena', t: 'Contraseña', sinOrden: true, valor: () => '', render: (u: Usuario) => (verClaves(u) ? <Contrasena u={u} visible={visibles.has(u.usuario)} alternar={() => alternar(u.usuario)} /> : <span className="text-tinta3">—</span>) }] : []),
  ], [permisos.puede_ver_contrasenas, visibles]); // eslint-disable-line

  return (
    <>
      <Titulo detalle="Personas que pueden ingresar al portal y su rol." accion={<Button tam="sm" className="h-11 lg:h-9" icono={<UserPlus {...I} />} onClick={() => setNuevo(true)}>Nuevo usuario</Button>}>Usuarios</Titulo>
      <Consulta q={q} esVacio={(d) => !d || !d.length} vacio={<EmptyState tipo="busqueda" titulo="Aún no hay usuarios" texto="Crea el primero con «Nuevo usuario»." />}>
        {(lista) => {
          if (esc) return <DataTable columnas={columnas} filas={lista} orden="nombre" dir={1} limite={25} csv={`usuarios_${hoyISO()}.csv`} vacio="Nadie coincide con la búsqueda." />;
          const t = texto.trim().toLowerCase();
          const fil = t ? lista.filter((u) => `${u.nombre} ${u.usuario} ${u.permisos}`.toLowerCase().includes(t)) : lista;
          return (
            <>
              <Buscador value={texto} onChange={setTexto} placeholder="Buscar por nombre, usuario o rol" />
              {fil.length ? (
                <div className="flex flex-col gap-2.5">
                  {fil.map((u, i) => (
                    <Entrada key={u.usuario} i={i}>
                      <article className="flex flex-col gap-1.5 rounded-[14px] border border-linea bg-surf p-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar nombre={u.nombre} clave={u.usuario} foto={u.foto_url} />
                          <div className="min-w-0 flex-1"><b className="block [overflow-wrap:anywhere]">{u.nombre}</b><span className="text-[12.5px] text-tinta2">Usuario {u.usuario}</span></div>
                        </div>
                        <Badge className="self-start" tono={u.permisos === 'Administrador de sistema' ? 'pri' : 'neutro'}>{u.permisos}</Badge>
                        {verClaves(u) && <div className="flex items-center gap-2 text-[13px] text-tinta2">Contraseña: <Contrasena u={u} visible={visibles.has(u.usuario)} alternar={() => alternar(u.usuario)} /></div>}
                      </article>
                    </Entrada>
                  ))}
                  <p className="text-center text-[12.5px] text-tinta2">{plural(fil.length, 'usuario', 'usuarios')}</p>
                </div>
              ) : <EmptyState tipo="busqueda" titulo="Sin resultados" texto="Nadie coincide con la búsqueda." />}
            </>
          );
        }}
      </Consulta>
      <NuevoUsuario abierto={nuevo} onCerrar={() => setNuevo(false)} />
    </>
  );
}

/** Alta simple, con los mismos cuatro datos que pedía la app anterior. */
function NuevoUsuario({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const id = useId();
  const { esAdminSistema } = useSesion();
  const { nombres } = useCargos(abierto);
  // Solo un Administrador de sistema puede crear otro administrador (el servidor también lo exige).
  const roles = esAdminSistema ? nombres : nombres.filter((r) => r !== ROL_ADMIN);
  const VACIO = { usuario: '', nombre: '', contrasena: '', permisos: roles.includes('Aspirante') ? 'Aspirante' : roles[0] };
  const [d, setD] = useState(VACIO);
  const [err, setErr] = useState<Partial<Record<'usuario' | 'nombre' | 'contrasena', string>>>({});
  const set = (k: keyof typeof d) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setD((v) => ({ ...v, [k]: e.target.value })); setErr((x) => ({ ...x, [k]: undefined })); };
  const crear = useMutation({
    mutationFn: () => api.agregarUsuario({ usuario: d.usuario, nombre: d.nombre, contrasena: d.contrasena, permisos: d.permisos }, false),
    onSuccess: () => { toast.ok(`Usuario ${d.usuario} creado.`); setD(VACIO); onCerrar(); void qc.invalidateQueries({ queryKey: CLAVE }); },
  });
  const cerrar = () => { if (crear.isPending) return; crear.reset(); setErr({}); onCerrar(); };
  const enviar = () => {
    const e: typeof err = {};
    if (!d.usuario.trim()) e.usuario = 'Escribe el usuario o clave.';
    if (!d.nombre.trim()) e.nombre = 'Escribe el nombre completo.';
    if (!d.contrasena) e.contrasena = 'Escribe una contraseña inicial.';
    setErr(e);
    if (!Object.values(e).some(Boolean)) crear.mutate();
  };
  return (
    <Sheet abierto={abierto} onCerrar={cerrar} titulo="Nuevo usuario" descripcion="Podrá ingresar al portal con este usuario y contraseña.">
      <form noValidate className="flex min-h-0 flex-1 flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Field etiqueta="Usuario" htmlFor={`${id}-u`} error={err.usuario} ayuda="Normalmente es la clave de la persona, por ejemplo 225."><Input id={`${id}-u`} value={d.usuario} invalido={!!err.usuario} onChange={set('usuario')} autoComplete="off" autoCapitalize="none" /></Field>
        <Field etiqueta="Nombre" htmlFor={`${id}-n`} error={err.nombre}><Input id={`${id}-n`} value={d.nombre} invalido={!!err.nombre} onChange={set('nombre')} autoComplete="off" /></Field>
        <Field etiqueta="Contraseña" htmlFor={`${id}-c`} error={err.contrasena}><Input id={`${id}-c`} value={d.contrasena} invalido={!!err.contrasena} onChange={set('contrasena')} autoComplete="off" autoCapitalize="none" spellCheck={false} /></Field>
        <Field etiqueta="Permisos" htmlFor={`${id}-p`}><Select id={`${id}-p`} value={d.permisos} onChange={set('permisos')}>{(roles.includes(d.permisos) ? roles : [d.permisos, ...roles]).map((r) => <option key={r}>{r}</option>)}</Select></Field>
        {crear.isError && <Aviso tono="peligro" titulo="No se pudo crear el usuario">{msgError(crear.error)}</Aviso>}
        <PieHoja>
          <Button variante="secundario" onClick={cerrar} disabled={crear.isPending}>Cancelar</Button>
          <Button type="submit" cargando={crear.isPending}>Crear</Button>
        </PieHoja>
      </form>
    </Sheet>
  );
}
