import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import * as api from '@/api';
import type { PermisoRol, Persona, Rol } from '@/api/types';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Button, Card, ErrorState, ListaSkeleton, PersonaChip, PersonasMulti, Sheet, Switch, TRAZO, useToast } from '@/components/ui';
import { plural } from '@/lib/formato';
import { msgError } from './comunes';

/** Texto de cada permiso, en el orden en que se muestran. */
export const PERMISOS_ROL: Array<{ p: PermisoRol; titulo: string; detalle: string }> = [
  { p: 'preselecciones', titulo: 'Preseleccionar asistencia', detalle: 'Crear preselecciones (capacitaciones y otras actividades) y editar o borrar las propias.' },
  { p: 'preselecciones_todas', titulo: 'Gestionar todas las preselecciones', detalle: 'Editar o borrar también las que crearon otras personas.' },
  { p: 'emergencias', titulo: 'Ver Emergencias', detalle: 'Menú Emergencias del panel, solo lectura.' },
  { p: 'emergencias_editar', titulo: 'Editar partes', detalle: 'Corregir partes y quitar a un preseleccionado de un parte. Incluye ver Emergencias.' },
  { p: 'guardias', titulo: 'Guardias', detalle: 'Menú Guardias del panel: ver y editar guardias y turnos.' },
  { p: 'estadisticas', titulo: 'Ver Estadísticas', detalle: 'Menú Estadísticas del panel.' },
  { p: 'auditoria', titulo: 'Ver Auditoría', detalle: 'Registro de cambios del panel.' },
  { p: 'tarjeta_cia', titulo: 'Tarjeta «La Segunda en el año»', detalle: 'Resumen anual de la compañía en Inicio (diciembre y enero).' },
];
export const ETIQUETA_PERMISO = Object.fromEntries(PERMISOS_ROL.map((x) => [x.p, x.titulo])) as Record<PermisoRol, string>;

/** Roles acumulables (Ayudante, Oficial): permisos editables y personas asignadas. Solo Administrador de sistema. */
export default function RolesPage() {
  const q = useQuery({ queryKey: ['admin', 'roles'], queryFn: api.pdAdminRoles });
  return (
    <>
      <Titulo detalle="Cada rol es una lista de permisos. Una persona puede tener varios roles; se suman a los menús que le diste en Personal.">Roles</Titulo>
      {q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState titulo="No se pudieron cargar los roles" error={q.error} onReintentar={() => void q.refetch()} />
        : <div className="grid gap-4 lg:grid-cols-2">{q.data.roles.map((r) => <TarjetaRol key={r.rol} rol={r} />)}</div>}
    </>
  );
}

function TarjetaRol({ rol }: { rol: Rol }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { refrescarMenus } = useSesion();
  const { dir, porClave } = useDirectorio();
  const [permisos, setPermisos] = useState<PermisoRol[]>(rol.permisos);
  const [personas, setPersonas] = useState<string[]>(rol.personas);
  const [elegir, setElegir] = useState(false);
  // El de Ayudante ya no se asigna a mano: viene con el cargo.
  const porCargo = rol.rol === 'ayudante';
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { setPermisos(rol.permisos); setPersonas(rol.personas); }, [rol]);

  const cambiado = permisos.slice().sort().join() !== rol.permisos.slice().sort().join() || personas.slice().sort().join() !== rol.personas.slice().sort().join();
  const alternar = (p: PermisoRol, v: boolean) => setPermisos((l) => (v ? [...l, p] : l.filter((x) => x !== p)));
  const persona = (c: string): Persona => porClave.get(c) ?? { clave: c, nombre: c };
  const orden = useMemo(() => personas.slice().sort((a, b) => persona(a).nombre.localeCompare(persona(b).nombre, 'es')), [personas, porClave]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = async () => {
    setGuardando(true);
    try {
      await api.pdAdminGuardarRol(rol.rol, permisos, personas);
      toast.ok(`Rol ${rol.nombre} guardado.`);
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'roles'] }), qc.invalidateQueries({ queryKey: ['admin', 'roles-usuarios'] }), refrescarMenus()]);
    } catch (e) { toast.error('No se pudo guardar: ' + msgError(e)); }
    finally { setGuardando(false); }
  };

  return (
    <Card className="flex flex-col gap-4" data-rol={rol.rol}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] font-semibold">{rol.nombre}</h3>
        <span className="text-[12.5px] text-tinta2">{plural(new Set([...personas, ...(rol.por_cargo ?? [])]).size, 'persona', 'personas')}</span>
      </div>
      <div>
        <div className="eyebrow mb-1.5">Permisos</div>
        <div className="overflow-hidden rounded-[14px] border border-linea">
          {PERMISOS_ROL.map((x) => (
            <div key={x.p} className="flex items-center gap-3 border-b border-linea px-3 py-2.5 last:border-b-0">
              <div className="min-w-0 flex-1"><b className="block text-[13.5px] font-medium">{x.titulo}</b><span className="text-[12.5px] text-tinta2">{x.detalle}</span></div>
              <Switch activo={permisos.includes(x.p)} onCambio={(v) => alternar(x.p, v)} etiqueta={`${x.titulo} (${rol.nombre})`} />
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-1.5">Personas con este rol</div>
        <div className="flex flex-wrap gap-1.5">
          {orden.map((c) => <PersonaChip key={c} persona={persona(c)} onQuitar={() => setPersonas((l) => l.filter((x) => x !== c))} />)}
          {!personas.length && !rol.por_cargo?.length && <p className="text-[13px] text-tinta2">Nadie tiene este rol todavía.</p>}
        </div>
        {porCargo && <p className="mt-2 text-[12.5px] text-tinta2">Este rol lo da el cargo de Ayudante Primero o Segundo: se asigna en «Claves radiales».{personas.length > 0 && ' Lo asignado a mano sigue hasta que lo quites aquí o esa persona asuma el cargo.'}</p>}
        {!!rol.por_cargo?.length && <p className="mt-2 text-[12.5px] text-tinta2">Hoy también lo {rol.por_cargo.length === 1 ? 'tiene' : 'tienen'} por su cargo (Claves radiales): {rol.por_cargo.map((c) => persona(c).nombre).join(', ')}.</p>}
        {!porCargo && <Button tam="sm" variante="secundario" className="mt-2" icono={<UserPlus size={16} strokeWidth={TRAZO} />} onClick={() => setElegir(true)}>Asignar personas</Button>}
      </div>
      <div className="flex justify-end gap-2 border-t border-linea pt-3">
        {cambiado && <Button variante="fantasma" disabled={guardando} onClick={() => { setPermisos(rol.permisos); setPersonas(rol.personas); }}>Descartar</Button>}
        <Button disabled={!cambiado} cargando={guardando} onClick={() => void guardar()}>Guardar {rol.nombre}</Button>
      </div>
      <Sheet abierto={elegir} onCerrar={() => setElegir(false)} titulo={`Asignar rol ${rol.nombre}`} descripcion="Marca a las personas que tendrán este rol."
        pie={<Button className="w-full" onClick={() => setElegir(false)}>Listo · {plural(personas.length, 'persona', 'personas')}</Button>}>
        <PersonasMulti grupos={[{ titulo: 'Directorio', personas: dir.todos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }]} seleccion={personas} porGrupo={400}
          onAlternar={(p) => setPersonas((l) => (l.includes(p.clave) ? l.filter((x) => x !== p.clave) : [...l, p.clave]))} />
      </Sheet>
    </Card>
  );
}
