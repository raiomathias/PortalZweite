import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus, Trash2, TriangleAlert } from 'lucide-react';
import * as api from '@/api';
import type { Cargo, MenuAdmin, PermisoCargo } from '@/api/types';
import { ROL_ADMIN } from '@/auth/sesion';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Badge, BotonExcel, Button, Consulta, EmptyState, Field, Input, ListaSkeleton, Marca, Select, Sheet, Textarea, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { hoyISO } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { ETIQUETA_MENU, GRUPOS_PERMISOS, MENUS_DELEGABLES, TODOS_PERMISOS } from '@/lib/permisos';
import { msgError } from './comunes';

const I = { size: 16, strokeWidth: TRAZO };
type Objetivo = { nuevo: true } | { nuevo: false; cargo: Cargo };

/** Cargos y permisos (solo Administrador de sistema): qué puede hacer cada cargo y qué menús del panel ve. */
export default function CargosPage() {
  const q = useQuery({ queryKey: ['cargos'], queryFn: api.pdCargos });
  const [objetivo, setObjetivo] = useState<Objetivo | null>(null);
  return (
    <>
      <Titulo detalle="Cada persona tiene un cargo. Aquí se define qué puede hacer cada uno; los cambios rigen de inmediato."
        accion={<Button tam="sm" icono={<Plus {...I} />} onClick={() => setObjetivo({ nuevo: true })}>Nuevo cargo</Button>}>
        Cargos y permisos
      </Titulo>
      <Consulta q={q} cargando={<ListaSkeleton filas={5} />} esVacio={(d) => !d?.length} vacio={<EmptyState tipo="busqueda" titulo="No hay cargos" />}>
        {(cargos) => (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {cargos.map((c) => <TarjetaCargo key={c.rol} c={c} onClick={() => setObjetivo({ nuevo: false, cargo: c })} />)}
            </div>
            <div className="flex justify-end">
              <BotonExcel archivo={`cargos_y_permisos_${hoyISO()}`} hoja="Cargos y permisos"
                columnas={['Cargo', 'Descripción', 'Personas', ...TODOS_PERMISOS.map((p) => p.texto), ...MENUS_DELEGABLES.map(([, t]) => `Panel: ${t}`)]}
                filas={() => cargos.map((c) => [c.rol, c.descripcion, c.personas, ...TODOS_PERMISOS.map((p) => (c.sistema || c.permisos[p.k] ? 'Sí' : 'No')), ...MENUS_DELEGABLES.map(([m]) => (c.sistema || c.admin_menus.includes(m) ? 'Sí' : 'No'))])} />
            </div>
          </>
        )}
      </Consulta>
      <EditorCargo objetivo={objetivo} cargos={q.data ?? []} onCerrar={() => setObjetivo(null)} />
    </>
  );
}

function TarjetaCargo({ c, onClick }: { c: Cargo; onClick: () => void }) {
  const activos = TODOS_PERMISOS.filter((p) => c.sistema || c.permisos[p.k]);
  return (
    <button type="button" onClick={onClick} className="flex flex-col gap-2 rounded-[14px] border border-linea bg-surf p-3.5 text-left hover:border-azul-300" aria-label={`Editar el cargo ${c.rol}`}>
      <span className="flex items-start gap-2">
        <b className="titulo flex-1 text-[19px] leading-tight">{c.rol}</b>
        {c.sistema && <Badge tono="pri"><Lock size={12} strokeWidth={2} />Todo</Badge>}
        <Badge>{plural(c.personas, 'persona', 'personas')}</Badge>
      </span>
      {c.descripcion && <span className="text-[12.5px] text-tinta2">{c.descripcion}</span>}
      <span className="flex flex-wrap gap-1">
        {c.sistema ? <span className="text-[12.5px] text-tinta2">Todos los permisos y todo el Panel admin.</span>
          : activos.length ? activos.map((p) => <Badge key={p.k} tono={p.delicado ? 'aviso' : 'neutro'}>{p.texto}</Badge>)
          : <span className="text-[12.5px] text-tinta2">Solo consulta (inventario, partes, guardias y su perfil).</span>}
        {!c.sistema && c.admin_menus.map((m) => <Badge key={m} tono="pri">Panel: {ETIQUETA_MENU[m] ?? m}</Badge>)}
      </span>
    </button>
  );
}

interface Form { rol: string; descripcion: string; orden: string; permisos: Partial<Record<PermisoCargo, boolean>>; menus: MenuAdmin[] }

function EditorCargo({ objetivo, cargos, onCerrar }: { objetivo: Objetivo | null; cargos: Cargo[]; onCerrar: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const id = useId();
  const [f, setF] = useState<Form>({ rol: '', descripcion: '', orden: '', permisos: {}, menus: [] });
  const [reasignar, setReasignar] = useState('');
  const original = objetivo && !objetivo.nuevo ? objetivo.cargo : null;
  const sistema = original?.sistema === true;

  const desde = (c: Cargo | null): Form => ({ rol: c?.rol ?? '', descripcion: c?.descripcion ?? '', orden: c ? String(c.orden) : '', permisos: { ...(c?.permisos ?? {}) }, menus: [...(c?.admin_menus ?? [])] });
  useEffect(() => {
    if (!objetivo) return;
    setF(desde(original));
    setReasignar(cargos.find((c) => !c.sistema && c.rol !== original?.rol)?.rol ?? '');
  }, [objetivo]); // eslint-disable-line

  const refrescar = () => Promise.all([qc.invalidateQueries({ queryKey: ['cargos'] }), qc.invalidateQueries({ queryKey: ['admin', 'personal'] }), qc.invalidateQueries({ queryKey: ['datos-iniciales'] })]);
  const guardar = useMutation({
    mutationFn: () => api.pdAdminGuardarCargo(original?.rol ?? null, {
      rol: f.rol.trim(), descripcion: f.descripcion.trim(), orden: f.orden.trim() ? Number(f.orden) : undefined,
      permisos: { ...f.permisos, puede_ver: true }, admin_menus: f.menus,
    }),
    onSuccess: async (r) => { toast.ok(original ? 'Cargo guardado.' : `Cargo «${r?.rol ?? f.rol}» creado.`); await refrescar(); onCerrar(); },
  });
  const eliminar = useMutation({
    mutationFn: () => api.pdAdminEliminarCargo(original!.rol, original!.personas ? reasignar : null),
    onSuccess: async () => { toast.ok('Cargo eliminado.'); await refrescar(); onCerrar(); },
    onError: (e) => toast.error(msgError(e)),
  });
  const pedirEliminar = async () => {
    if (!original) return;
    const texto = original.personas ? `Las ${original.personas} personas con este cargo pasarán a «${reasignar}».` : 'Nadie tiene este cargo.';
    if (await confirmar({ titulo: `¿Eliminar el cargo «${original.rol}»?`, texto, accion: 'Eliminar', destructivo: true })) eliminar.mutate();
  };
  const alternar = (k: PermisoCargo) => setF((x) => ({ ...x, permisos: { ...x.permisos, [k]: !x.permisos[k] } }));
  const alternarMenu = (m: MenuAdmin) => setF((x) => ({ ...x, menus: x.menus.includes(m) ? x.menus.filter((y) => y !== m) : [...x.menus, m] }));
  const delicados = TODOS_PERMISOS.filter((p) => p.delicado && f.permisos[p.k] && !sistema);
  const ocupado = guardar.isPending || eliminar.isPending;

  return (
    <Sheet abierto={!!objetivo} onCerrar={() => { if (!ocupado) onCerrar(); }} ancho="lg" completa titulo={original ? `Cargo: ${original.rol}` : 'Nuevo cargo'}
      descripcion={original ? plural(original.personas, 'persona tiene este cargo', 'personas tienen este cargo') : 'Luego asígnalo a las personas en Personal.'}
      pie={<>
        {original && !sistema && <Button variante="secundario" className="flex-none! text-peligro!" aria-label="Eliminar cargo" cargando={eliminar.isPending} disabled={ocupado || (original.personas > 0 && !reasignar)} onClick={() => void pedirEliminar()} icono={<Trash2 size={18} strokeWidth={TRAZO} />}><span className="hidden sm:inline">Eliminar</span></Button>}
        <Button variante="secundario" onClick={onCerrar} disabled={ocupado}>Cancelar</Button>
        <Button type="submit" form="form-cargo" cargando={guardar.isPending} disabled={ocupado || !f.rol.trim()}>Guardar</Button>
      </>}>
      <form id="form-cargo" className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <Field etiqueta="Nombre del cargo" htmlFor={`${id}-rol`} ayuda={sistema ? 'Este cargo no se puede renombrar.' : original ? 'Si lo cambias, las personas con este cargo lo conservan con el nuevo nombre.' : 'Ej.: Capitán, Teniente 1.º, Maquinista.'}>
            <Input id={`${id}-rol`} value={f.rol} disabled={sistema} maxLength={60} onChange={(e) => setF((x) => ({ ...x, rol: e.target.value }))} autoComplete="off" />
          </Field>
          <Field etiqueta="Orden" htmlFor={`${id}-orden`} opcional><Input id={`${id}-orden`} inputMode="numeric" value={f.orden} onChange={(e) => setF((x) => ({ ...x, orden: e.target.value.replace(/\D/g, '') }))} /></Field>
        </div>
        <Field etiqueta="Descripción" htmlFor={`${id}-desc`} opcional><Textarea id={`${id}-desc`} rows={2} value={f.descripcion} onChange={(e) => setF((x) => ({ ...x, descripcion: e.target.value }))} /></Field>
        {!original && cargos.length > 0 && (
          <Field etiqueta="Partir con los permisos de" htmlFor={`${id}-copiar`} opcional>
            <Select id={`${id}-copiar`} defaultValue="" onChange={(e) => { const c = cargos.find((x) => x.rol === e.target.value); if (c && !c.sistema) setF((x) => ({ ...x, permisos: { ...c.permisos }, menus: [...c.admin_menus] })); }}>
              <option value="">Ninguno (sin permisos)</option>
              {cargos.filter((c) => !c.sistema).map((c) => <option key={c.rol} value={c.rol}>{c.rol}</option>)}
            </Select>
          </Field>
        )}

        {sistema ? <Aviso tono="info" icono="candado">El Administrador de sistema siempre tiene todos los permisos y todo el Panel admin.</Aviso> : (
          <>
            <p className="text-[13px] text-tinta2">Todos los cargos pueden entrar al portal, ver el inventario, registrar partes y guardias, y ver su perfil.</p>
            {GRUPOS_PERMISOS.map((g) => (
              <fieldset key={g.titulo} className="flex flex-col gap-2">
                <legend className="mb-1.5 text-[13px] font-semibold text-tinta2">{g.titulo}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.permisos.map((p) => (
                    <button key={p.k} type="button" role="checkbox" aria-checked={!!f.permisos[p.k]} onClick={() => alternar(p.k)}
                      className={cn('flex min-h-[56px] items-start gap-2.5 rounded-[12px] border px-3 py-2.5 text-left hover:bg-surf2', f.permisos[p.k] ? 'border-pri' : 'border-linea')}>
                      <Marca activa={!!f.permisos[p.k]} className="mt-0.5" />
                      <span className="min-w-0 flex-1"><b className="block font-medium">{p.texto}{p.delicado && <TriangleAlert size={13} strokeWidth={2} className="ml-1 inline text-aviso" aria-label="Permiso delicado" />}</b><span className="text-[12.5px] text-tinta2">{p.detalle}</span></span>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-[13px] font-semibold text-tinta2">Panel admin (solo lectura)</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MENUS_DELEGABLES.map(([m, t]) => (
                  <button key={m} type="button" role="checkbox" aria-checked={f.menus.includes(m)} onClick={() => alternarMenu(m)} className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-linea px-3 text-left hover:bg-surf2">
                    <Marca activa={f.menus.includes(m)} /><span>{t}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-tinta3">Pueden ver y generar informes; no editan ni eliminan. Personal y Cargos son solo del Administrador de sistema. A una persona puntual también se le pueden dar menús desde Personal.</p>
            </fieldset>
            {delicados.length > 0 && <Aviso tono="aviso" titulo="Permisos delicados">{delicados.map((p) => p.texto).join(' y ')}: dan acceso a datos personales. Dalos solo a cargos de confianza.</Aviso>}
          </>
        )}
        {original && original.personas > 0 && !sistema && (
          <Field etiqueta="Si eliminas este cargo, sus personas pasan a" htmlFor={`${id}-reasignar`}>
            <Select id={`${id}-reasignar`} value={reasignar} onChange={(e) => setReasignar(e.target.value)}>
              {cargos.filter((c) => c.rol !== original.rol && c.rol !== ROL_ADMIN).map((c) => <option key={c.rol} value={c.rol}>{c.rol}</option>)}
            </Select>
          </Field>
        )}
        {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
      </form>
    </Sheet>
  );
}
