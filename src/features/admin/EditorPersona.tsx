import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { MenuAdmin, Usuario } from '@/api/types';
import { ROL_ADMIN, useCargos, useDirectorio, useSesion } from '@/auth/sesion';
import { Aviso, Button, Field, Input, Marca, Select, Sheet, Switch, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { CATEGORIAS } from '@/lib/formato';
import { ETIQUETA_MENU, MENUS_DELEGABLES } from '@/lib/permisos';
import { msgError } from './comunes';

interface Form { usuario: string; nombre: string; contrasena: string; permisos: string; esEncargado: boolean; carros: string[]; lista: boolean; categoria: string; menus: MenuAdmin[] }
const VACIO: Form = { usuario: '', nombre: '', contrasena: '', permisos: 'Aspirante', esEncargado: false, carros: [], lista: true, categoria: 'activos', menus: [] };
export type ObjetivoPersona = { modo: 'nuevo' } | { modo: 'editar'; persona: Usuario };

/** Crear o editar una persona (mismos datos que la app anterior) y delegar menús del panel. */
export function EditorPersona({ objetivo, menusActuales, onCerrar }: { objetivo: ObjetivoPersona | null; menusActuales: MenuAdmin[]; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [f, setF] = useState<Form>(VACIO);
  const [err, setErr] = useState<Partial<Record<'usuario' | 'nombre' | 'contrasena', string>>>({});
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState<null | 'guardar' | 'eliminar'>(null);
  const editando = objetivo?.modo === 'editar' ? objetivo.persona : null;
  const { datos } = useSesion();
  const directorio = useDirectorio();
  const { dir } = directorio;
  const cargos = useCargos(!!objetivo);
  const carrosActivos = datos?.maquinas ?? [];
  // Si el servidor aún no informa habilitaciones por carro, «conductor» equivale a todos los carros (como antes).
  const conHabilitaciones = !!dir.habilitaciones;
  const habilitacionesDe = (p: Usuario) => (dir.habilitaciones ? dir.habilitaciones[p.usuario] ?? [] : p.es_conductor ? carrosActivos : []);
  const cargoActual = cargos.data?.find((c) => c.rol === f.permisos);
  // Las habilitaciones vienen del directorio: si llega después de abrir el editor, se cargan entonces (y no se guarda antes).
  useEffect(() => { if (objetivo?.modo === 'editar') setF((x) => ({ ...x, carros: habilitacionesDe(objetivo.persona) })); }, [dir.habilitaciones, objetivo]); // eslint-disable-line
  const esperandoDirectorio = directorio.isPending;

  useEffect(() => {
    if (!objetivo) return;
    setErr({}); setVer(false);
    if (objetivo.modo === 'nuevo') { setF(VACIO); return; }
    const p = objetivo.persona;
    setF({ usuario: p.usuario, nombre: p.nombre_persona || p.nombre || '', contrasena: '', permisos: p.permisos, esEncargado: p.es_encargado === true, carros: habilitacionesDe(p), lista: p.lista !== false, categoria: p.categoria || 'activos', menus: menusActuales.filter((m) => m !== 'personal') });
  }, [objetivo]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (c: Partial<Form>) => { setF((x) => ({ ...x, ...c })); setErr((e) => { const n = { ...e }; Object.keys(c).forEach((k) => delete n[k as keyof typeof n]); return n; }); };
  const refrescar = () => Promise.all(['admin', 'directorio', 'conductores', 'carros', 'carro', 'cargos'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  const guardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const usuario = editando ? editando.usuario : f.usuario.trim();
    const nombre = f.nombre.trim();
    const e: typeof err = {};
    if (!usuario) e.usuario = 'Escribe la clave o el usuario.';
    if (!nombre) e.nombre = 'Escribe el nombre completo.';
    if (!editando && !f.contrasena) e.contrasena = 'La contraseña es obligatoria para una persona nueva.';
    setErr(e);
    if (Object.keys(e).length) return;
    setOcupado('guardar');
    try {
      const d: api.DatosUsuario = { usuario, nombre, contrasena: f.contrasena ? f.contrasena : editando ? null : '', permisos: f.permisos, esEncargado: f.esEncargado, esConductor: f.carros.length > 0, lista: f.lista, categoria: f.categoria };
      if (editando) await api.editarUsuario(d); else await api.agregarUsuario(d);
      // Carros que puede conducir (solo si cambiaron).
      const previas = (editando ? habilitacionesDe(editando) : []).slice().sort().join(',');
      if (conHabilitaciones && f.carros.slice().sort().join(',') !== previas) {
        try { await api.pdSetHabilitaciones(usuario, f.carros); }
        catch (ex) { toast.error('Los datos se guardaron, pero no los carros que conduce: ' + msgError(ex)); await refrescar(); return; }
      }
      // Acceso por menú al panel administrador (solo si cambió).
      const nuevos = f.menus.slice().sort(), previos = (editando ? menusActuales : []).slice().sort();
      if (nuevos.join(',') !== previos.join(',')) {
        try { await api.pdAdminSetMenus(usuario, nuevos); }
        catch (ex) { toast.error('Los datos se guardaron, pero no se pudo guardar el acceso al panel: ' + msgError(ex)); await refrescar(); return; }
      }
      toast.ok(editando ? 'Cambios guardados.' : 'Persona agregada.');
      await refrescar();
      onCerrar();
    } catch (ex) { toast.error(msgError(ex)); } finally { setOcupado(null); }
  };
  const eliminar = async () => {
    if (!editando) return;
    if (!(await confirmar({ titulo: `¿Eliminar a ${editando.nombre_persona || editando.nombre}?`, texto: `Se eliminará del sistema el usuario «${editando.usuario}» y ya no podrá ingresar. Esta acción no se puede deshacer.`, accion: 'Eliminar', destructivo: true }))) return;
    setOcupado('eliminar');
    try { await api.eliminarUsuario(editando.usuario); toast.ok('Persona eliminada.'); await refrescar(); onCerrar(); }
    catch (ex) { toast.error(msgError(ex)); } finally { setOcupado(null); }
  };
  const alternarMenu = (m: MenuAdmin) => set({ menus: f.menus.includes(m) ? f.menus.filter((x) => x !== m) : [...f.menus, m] });

  return (
    <Sheet abierto={!!objetivo} onCerrar={() => { if (!ocupado) onCerrar(); }} ancho="lg" completa titulo={editando ? 'Editar persona' : 'Agregar persona'} descripcion={editando ? `Usuario ${editando.usuario}` : 'Quedará disponible para ingresar y en las listas de asistencia.'}
      pie={<>
        {editando && <Button variante="secundario" className="flex-none! text-peligro!" aria-label="Eliminar persona" title="Eliminar persona" cargando={ocupado === 'eliminar'} disabled={!!ocupado} onClick={() => void eliminar()} icono={<Trash2 size={18} strokeWidth={TRAZO} />}><span className="hidden sm:inline">Eliminar</span></Button>}
        <Button variante="secundario" onClick={onCerrar} disabled={!!ocupado}>Cancelar</Button>
        <Button type="submit" form="form-persona" cargando={ocupado === 'guardar'} disabled={!!ocupado || esperandoDirectorio}>Guardar</Button>
      </>}>
      <form id="form-persona" onSubmit={guardar} noValidate className="flex flex-col gap-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field etiqueta="Clave o usuario" htmlFor="ap-usuario" error={err.usuario} ayuda={editando ? 'La clave no se puede cambiar.' : undefined}><Input id="ap-usuario" value={f.usuario} disabled={!!editando} invalido={!!err.usuario} autoComplete="off" onChange={(e) => set({ usuario: e.target.value })} /></Field>
          <Field etiqueta="Nombre completo" htmlFor="ap-nombre" error={err.nombre}><Input id="ap-nombre" value={f.nombre} invalido={!!err.nombre} autoComplete="off" onChange={(e) => set({ nombre: e.target.value })} /></Field>
          <Field etiqueta="Cargo" htmlFor="ap-permisos" ayuda={cargoActual?.descripcion || 'Los permisos de cada cargo se definen en «Cargos».'}>
            <Select id="ap-permisos" value={f.permisos} onChange={(e) => set({ permisos: e.target.value })}>
              {(cargos.nombres.includes(f.permisos) ? cargos.nombres : [f.permisos, ...cargos.nombres]).map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field etiqueta="Categoría" htmlFor="ap-categoria">
            <Select id="ap-categoria" value={f.categoria} onChange={(e) => set({ categoria: e.target.value })}>
              {Object.entries(CATEGORIAS).map(([v, t]) => <option key={v} value={v}>{v === 'confederados' ? 'Confederados (canjes)' : t}</option>)}
            </Select>
          </Field>
        </div>
        <Field etiqueta={editando ? 'Contraseña nueva' : 'Contraseña'} htmlFor="ap-contrasena" error={err.contrasena} opcional={!!editando} ayuda={editando ? 'Déjala en blanco para mantener la contraseña actual.' : undefined}>
          <div className="relative">
            <Input id="ap-contrasena" type={ver ? 'text' : 'password'} value={f.contrasena} invalido={!!err.contrasena} autoComplete="new-password" className="pr-12" onChange={(e) => set({ contrasena: e.target.value })} />
            <button type="button" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer((v) => !v)} className="absolute top-px right-px grid size-11 place-items-center rounded-[10px] text-tinta3 hover:text-pri">{ver ? <EyeOff size={18} strokeWidth={TRAZO} /> : <Eye size={18} strokeWidth={TRAZO} />}</button>
          </div>
        </Field>
        <div className="flex flex-col rounded-[14px] border border-linea px-3.5">
          {([['esEncargado', 'Es encargado', 'Puede figurar como encargado de material.'], ['lista', 'Aparece en las listas', 'Se puede elegir en asistencia y guardias.']] as const).map(([k, t, d]) => (
            <div key={k} className="flex min-h-[52px] items-center gap-3 border-b border-linea py-2 last:border-b-0">
              <div className="min-w-0 flex-1"><b className="block font-medium">{t}</b><span className="text-[12.5px] text-tinta2">{d}</span></div>
              <Switch activo={f[k]} onCambio={(v) => set({ [k]: v })} etiqueta={t} />
            </div>
          ))}
        </div>
        <fieldset className="flex flex-col gap-2 rounded-[14px] border border-linea p-3.5">
          <legend className="px-1 text-[13px] font-semibold text-tinta2">Carros que puede conducir</legend>
          {carrosActivos.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {carrosActivos.map((m) => (
                <button key={m} type="button" role="checkbox" aria-checked={f.carros.includes(m)} onClick={() => set({ carros: f.carros.includes(m) ? f.carros.filter((x) => x !== m) : [...f.carros, m] })}
                  className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-linea px-3 text-left hover:bg-surf2">
                  <Marca activa={f.carros.includes(m)} /><span className="font-medium">{m}</span>
                </button>
              ))}
            </div>
          ) : <p className="text-[12.5px] text-tinta2">No hay carros activos.</p>}
          <p className="text-xs text-tinta3">{conHabilitaciones ? 'Solo aparecerá como conductor de esos carros en el parte de emergencia. Sin ninguno, no es conductor.' : 'Marca al menos uno para que sea conductor.'}</p>
        </fieldset>
        <fieldset className="flex flex-col gap-2 rounded-[14px] border border-linea p-3.5">
          <legend className="px-1 text-[13px] font-semibold text-tinta2">Acceso al Panel admin (solo lectura)</legend>
          {!!cargoActual?.admin_menus?.length && f.permisos !== ROL_ADMIN && <p className="text-[12.5px] text-tinta2">Por su cargo ya ve: {cargoActual.admin_menus.map((m) => ETIQUETA_MENU[m] ?? m).join(', ')}. Aquí puedes sumarle otros.</p>}
          <div className="grid grid-cols-2 gap-2">
            {MENUS_DELEGABLES.map(([m, t]) => (
              <button key={m} type="button" role="checkbox" aria-checked={f.menus.includes(m)} onClick={() => alternarMenu(m)} className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-linea px-3 text-left hover:bg-surf2">
                <Marca activa={f.menus.includes(m)} /><span>{t}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-tinta3">Solo pueden ver y generar informes; no editan ni eliminan. «Personal» y «Cargos» no se delegan.</p>
          {f.permisos === ROL_ADMIN && <Aviso tono="info">El Administrador de sistema ya tiene acceso a todo el panel.</Aviso>}
        </fieldset>
      </form>
    </Sheet>
  );
}
