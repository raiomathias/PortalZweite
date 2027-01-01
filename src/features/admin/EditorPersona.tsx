import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { MenuAdmin, Usuario } from '@/api/types';
import { ROL_ADMIN, useCargos } from '@/auth/sesion';
import { permisosDelCargo, titularEn } from '@/lib/cargos';
import { Aviso, Button, Field, Input, Marca, Select, Sheet, Switch, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { CATEGORIAS } from '@/lib/formato';
import { msgError } from './comunes';

export const ROLES = ['Aspirante', 'Voluntario', 'Encargado de material menor', 'Oficial', ROL_ADMIN];
/** Menús que se pueden delegar («Personal» no se delega). */
export const MENUS_DELEGABLES: Array<[MenuAdmin, string]> = [['estadisticas', 'Estadísticas'], ['emergencias', 'Partes'], ['guardias', 'Guardias'], ['auditoria', 'Historial de cambios']];
export const ETIQUETA_MENU: Record<string, string> = Object.fromEntries(MENUS_DELEGABLES);

interface Form { usuario: string; nombre: string; contrasena: string; permisos: string; esEncargado: boolean; esConductor: boolean; lista: boolean; rentado: boolean; categoria: string; /** null mientras no se toque: así nunca se guarda un acceso que no se alcanzó a cargar. */ menus: MenuAdmin[] | null }
const VACIO: Form = { usuario: '', nombre: '', contrasena: '', permisos: 'Aspirante', esEncargado: false, esConductor: false, lista: true, rentado: false, categoria: 'activos', menus: null };
export type ObjetivoPersona = { modo: 'nuevo' } | { modo: 'editar'; persona: Usuario };

/** Crear o editar una persona (mismos datos que la app anterior) y delegar menús del panel. */
export function EditorPersona({ objetivo, menusActuales, onCerrar }: { objetivo: ObjetivoPersona | null; /** undefined mientras cargan (o si fallan). */ menusActuales: MenuAdmin[] | undefined; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [f, setF] = useState<Form>(VACIO);
  const [err, setErr] = useState<Partial<Record<'usuario' | 'nombre' | 'contrasena', string>>>({});
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState<null | 'guardar' | 'eliminar'>(null);
  const editando = objetivo?.modo === 'editar' ? objetivo.persona : null;
  const { datos: cargos, tramos } = useCargos();
  // Permisos por el cargo: lo da la base mientras dura el período; la ficha guarda el permiso de siempre.
  const cargo = editando ? cargos.cargos.find((c) => permisosDelCargo(c) && titularEn(tramos, c.clave) === editando.usuario) : undefined;

  useEffect(() => {
    if (!objetivo) return;
    setErr({}); setVer(false);
    if (objetivo.modo === 'nuevo') { setF(VACIO); return; }
    const p = objetivo.persona;
    setF({ usuario: p.usuario, nombre: p.nombre_persona || p.nombre || '', contrasena: '', permisos: p.permisos, esEncargado: p.es_encargado === true, esConductor: p.es_conductor === true, lista: p.lista !== false, rentado: p.conductor_rentado === true, categoria: p.categoria || 'activos', menus: null });
  }, [objetivo]);
  const previos = editando ? menusActuales?.filter((m) => m !== 'personal') : [];
  const menus = f.menus ?? previos ?? [];

  const set = (c: Partial<Form>) => { setF((x) => ({ ...x, ...c })); setErr((e) => { const n = { ...e }; Object.keys(c).forEach((k) => delete n[k as keyof typeof n]); return n; }); };
  const refrescar = () => Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'personal'] }), qc.invalidateQueries({ queryKey: ['admin', 'menus-usuarios'] }), qc.invalidateQueries({ queryKey: ['directorio'] })]);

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
      const d: api.DatosUsuario = { usuario, nombre, contrasena: f.contrasena ? f.contrasena : editando ? null : '', permisos: f.permisos, esEncargado: f.esEncargado, esConductor: f.esConductor, lista: f.lista, categoria: f.categoria };
      if (editando) await api.editarUsuario(d); else await api.agregarUsuario(d);
      // Conductor rentado (solo si cambió).
      if (f.rentado !== (editando?.conductor_rentado === true)) {
        try { await api.pdSetConductorRentado(usuario, f.rentado); }
        catch (ex) { toast.error('Los datos se guardaron, pero no se pudo guardar «Conductor rentado»: ' + msgError(ex)); await refrescar(); return; }
      }
      // Acceso por menú al panel administrador (solo si cambió).
      const nuevos = f.menus?.slice().sort();
      if (nuevos && nuevos.join(',') !== (previos ?? []).slice().sort().join(',')) {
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
  const alternarMenu = (m: MenuAdmin) => set({ menus: menus.includes(m) ? menus.filter((x) => x !== m) : [...menus, m] });

  return (
    <Sheet abierto={!!objetivo} onCerrar={() => { if (!ocupado) onCerrar(); }} ancho="lg" completa titulo={editando ? 'Editar persona' : 'Agregar persona'} descripcion={editando ? `Usuario ${editando.usuario}` : 'Quedará disponible para ingresar y en las listas de asistencia.'}
      pie={<>
        {editando && <Button variante="secundario" className="flex-none! text-peligro!" aria-label="Eliminar persona" title="Eliminar persona" cargando={ocupado === 'eliminar'} disabled={!!ocupado} onClick={() => void eliminar()} icono={<Trash2 size={18} strokeWidth={TRAZO} />}><span className="hidden sm:inline">Eliminar</span></Button>}
        <Button variante="secundario" onClick={onCerrar} disabled={!!ocupado}>Cancelar</Button>
        <Button type="submit" form="form-persona" cargando={ocupado === 'guardar'} disabled={!!ocupado}>Guardar</Button>
      </>}>
      <form id="form-persona" onSubmit={guardar} noValidate className="flex flex-col gap-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field etiqueta="Clave o usuario" htmlFor="ap-usuario" error={err.usuario} ayuda={editando ? 'La clave no se puede cambiar.' : undefined}><Input id="ap-usuario" value={f.usuario} disabled={!!editando} invalido={!!err.usuario} autoComplete="off" onChange={(e) => set({ usuario: e.target.value })} /></Field>
          <Field etiqueta="Nombre completo" htmlFor="ap-nombre" error={err.nombre}><Input id="ap-nombre" value={f.nombre} invalido={!!err.nombre} autoComplete="off" onChange={(e) => set({ nombre: e.target.value })} /></Field>
          <Field etiqueta="Rol" htmlFor="ap-permisos" ayuda={cargo ? `Hoy tiene además los permisos de «${permisosDelCargo(cargo)}» por ser ${cargo.nombre} (${cargo.clave}). Al dejar el cargo vuelve a este rol.` : undefined}>
            <Select id="ap-permisos" value={f.permisos} onChange={(e) => set({ permisos: e.target.value })}>
              {(ROLES.includes(f.permisos) ? ROLES : [f.permisos, ...ROLES]).map((r) => <option key={r}>{r}</option>)}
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
          {([['esEncargado', 'Es encargado', 'Puede figurar como encargado de material.'], ['esConductor', 'Es conductor', 'Aparece en la lista de conductores de las máquinas.'], ['lista', 'Aparece en las listas', 'Se puede elegir en asistencia y guardias.'], ['rentado', 'Conductor rentado', 'No es voluntario: solo se elige como conductor en partes y guardias. En estadísticas se puede mostrar u ocultar.']] as const).map(([k, t, d]) => (
            <div key={k} className="flex min-h-[52px] items-center gap-3 border-b border-linea py-2 last:border-b-0">
              <div className="min-w-0 flex-1"><b className="block font-medium">{t}</b><span className="text-[12.5px] text-tinta2">{d}</span></div>
              <Switch activo={f[k]} onCambio={(v) => set({ [k]: v })} etiqueta={t} />
            </div>
          ))}
        </div>
        {f.rentado && f.lista && <Aviso tono="info">Un conductor rentado normalmente va sin lista: así no aparece en asistencia, guardias como integrante ni rankings.</Aviso>}
        <fieldset className="flex flex-col gap-2 rounded-[14px] border border-linea p-3.5">
          <legend className="px-1 text-[13px] font-semibold text-tinta2">Acceso al Panel admin</legend>
          <div className="grid grid-cols-2 gap-2">
            {MENUS_DELEGABLES.map(([m, t]) => (
              <button key={m} type="button" role="checkbox" aria-checked={menus.includes(m)} disabled={!previos} onClick={() => alternarMenu(m)} className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-linea px-3 text-left hover:bg-surf2 disabled:opacity-60">
                <Marca activa={menus.includes(m)} /><span>{t}</span>
              </button>
            ))}
          </div>
          {!previos && <p role="status" className="text-xs text-tinta2">Aún no se carga el acceso actual. Puedes guardar lo demás: el acceso no cambiará.</p>}
          <p className="text-xs text-tinta3">«Guardias» permite editar guardias y turnos. Los demás son solo para ver y generar informes. «Personal» no se puede delegar.</p>
          {f.permisos === ROL_ADMIN && <Aviso tono="info">El Administrador de sistema ya tiene acceso a todo el panel.</Aviso>}
        </fieldset>
      </form>
    </Sheet>
  );
}
