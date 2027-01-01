import { useEffect, useId, useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, BatteryCharging, Camera, ClipboardList, History, ImageUp, Move, Pencil, Trash2 } from 'lucide-react';
import * as api from '@/api';
import type { ItemInventario } from '@/api/types';
import { Aviso, Badge, Button, Field, Input, Kv, Select, Sheet, Spinner, Switch, useConfirmar, useToast } from '@/components/ui';
import { fFecha } from '@/lib/fechas';
import { nivelDe } from '@/lib/inventario';
import { EstadoOperativo, I, msgError, PieHoja, unicos, useCacheInventario, useInv, type Vista } from './comunes';
import CamaraFoto from './CamaraFoto';
import { FormBitacora, HistorialItem } from './BitacoraHojas';

export interface EstadoPanel { uid: string; pila: Vista[] }
type SetPanel = Dispatch<SetStateAction<EstadoPanel | null>>;
const TITULOS: Record<Vista, string> = { ficha: '', editar: 'Editar material', mover: 'Mover a otra máquina', bitacora: 'Registrar bitácora', historial: 'Historial de bitácora' };

/** Hoja del ítem: ficha, edición, mover, registro de bitácora e historial, con «Volver» entre vistas. */
export function PanelItem({ estado, setEstado }: { estado: EstadoPanel | null; setEstado: SetPanel }) {
  const { datos } = useInv();
  const item = estado ? datos.inventario.find((i) => i.uid_inventario === estado.uid) ?? null : null;
  // Se conserva el último ítem mientras la hoja se cierra, y se cierra sola si el ítem deja de existir.
  const ultimo = useRef<{ item: ItemInventario; vista: Vista } | null>(null);
  const vista = estado ? estado.pila[estado.pila.length - 1] : null;
  if (item && vista) ultimo.current = { item, vista };
  useEffect(() => { if (estado && !item) setEstado(null); }, [estado, item, setEstado]);

  const cerrar = () => setEstado(null);
  const volver = () => setEstado((p) => (p && p.pila.length > 1 ? { ...p, pila: p.pila.slice(0, -1) } : null));
  const ir = (v: Vista) => setEstado((p) => (p ? { ...p, pila: [...p.pila, v] } : p));
  const m = ultimo.current;
  const hayAtras = !!estado && estado.pila.length > 1;

  return (
    <Sheet abierto={!!estado && !!item} onCerrar={cerrar} ancho={m?.vista === 'historial' ? 'lg' : 'md'}
      titulo={m ? (m.vista === 'ficha' ? m.item.nombre : TITULOS[m.vista]) : ''}
      descripcion={m ? (m.vista === 'ficha' ? `${m.item.uid_inventario} · ${m.item.maquina}` : `${m.item.nombre} · ${m.item.uid_inventario} (${m.item.maquina})`) : undefined}>
      {m && (
        <div className="flex min-h-[70vh] flex-1 flex-col gap-3.5 lg:min-h-0">
          {hayAtras && <Button variante="fantasma" tam="sm" className="-mt-1 -ml-1.5 h-11 self-start lg:h-9" icono={<ArrowLeft {...I} />} onClick={volver}>Volver</Button>}
          {m.vista === 'ficha' && <VistaFicha item={m.item} ir={ir} cerrar={cerrar} />}
          {m.vista === 'editar' && <VistaEditar key={m.item.uid_inventario} item={m.item} volver={volver} />}
          {m.vista === 'mover' && <VistaMover item={m.item} volver={volver} cerrar={cerrar} alMover={(uid) => setEstado({ uid, pila: ['ficha'] })} />}
          {m.vista === 'bitacora' && <FormBitacora key={m.item.uid_inventario} item={m.item} volver={volver} verHistorial={() => ir('historial')} />}
          {m.vista === 'historial' && <HistorialItem item={m.item} />}
        </div>
      )}
    </Sheet>
  );
}

// ── Ficha ──
function VistaFicha({ item, ir, cerrar }: { item: ItemInventario; ir: (v: Vista) => void; cerrar: () => void }) {
  const { datos, permisos } = useInv();
  const cache = useCacheInventario();
  const toast = useToast();
  const confirmar = useConfirmar();
  const archivo = useRef<HTMLInputElement>(null);
  const [camara, setCamara] = useState(false);
  const uid = item.uid_inventario;
  // Igual que antes: todo lo que estaba dentro de «Editar material» exige poder editar.
  const puedeEditar = permisos.puede_editar_basico === true;
  const puedeMover = puedeEditar && !!permisos.puede_cambiar_uid_maquina && datos.maquinas.some((x) => x !== item.maquina);
  const puedeEliminar = puedeEditar && permisos.puede_agregar_eliminar_material === true;

  const foto = useMutation({
    mutationFn: async ({ nombre, blob }: { nombre: string; blob: Blob }) => {
      const url = await api.subirFoto(nombre, blob);
      await api.setFotoMaterial(uid, url);
      return url;
    },
    onSuccess: (url) => { cache.parchear(uid, { foto_url: url }); toast.ok('Foto actualizada.'); },
    onError: (e) => toast.error(msgError(e)),
  });
  const alElegirArchivo = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
    foto.mutate({ nombre: `${uid}-${Date.now()}.${ext}`, blob: f });
  };
  const eliminar = useMutation({
    mutationFn: () => api.eliminarMaterial(uid),
    onSuccess: () => { cerrar(); cache.quitar(uid); toast.ok('Material eliminado.'); },
    onError: (e) => toast.error(msgError(e)),
  });
  const pedirEliminar = async () => {
    if (await confirmar({ titulo: '¿Eliminar este material?', texto: <>Se quitará <b>{item.nombre}</b> ({uid}) del inventario definitivamente. Esta acción no se puede deshacer.</>, accion: 'Eliminar', destructivo: true })) eliminar.mutate();
  };

  const nivel = nivelDe(item);
  const filas: Array<[string, React.ReactNode]> = [
    ['UID', <span className="tabular-nums">{uid}</span>],
    ['Ubicación', [item.maquina, item.cortina, item.posicion].filter(Boolean).join(' · ') || '—'],
    ['Categoría', [item.categoria, item.subcategoria].filter(Boolean).join(' · ') || '—'],
    ['Marca y modelo', [item.marca, item.modelo].filter(Boolean).join(' ') || '—'],
    ['N.º de serie', item.numero_serie || '—'],
    // La columna se llama `anio_fabricacion` en la base.
    ['Año de fabricación', String(item.ano_fabricacion || item.anio_fabricacion || '—')],
    ['Fecha de adquisición', fFecha(item.fecha_adquirida)],
    ['Estado de asignación', item.estado_asignacion || '—'],
    ['Ubicación actual', item.ubicacion_actual || '—'],
  ];
  if (item.requiere_carga) {
    filas.push(['Nivel de carga', nivel == null ? 'Sin registro' : `${nivel} %${item.fecha_ultimo_nivel_carga ? ` (${fFecha(item.fecha_ultimo_nivel_carga)})` : ''}`]);
    if (item.proxima_intervencion) filas.push(['Próxima intervención', fFecha(item.proxima_intervencion)]);
  }

  const botonesFoto = puedeEditar && (
    <div className="grid grid-cols-2 gap-2">
      <Button variante="secundario" tam="sm" className="h-11" disabled={foto.isPending} icono={<Camera {...I} />} onClick={() => setCamara(true)}>{item.foto_url ? 'Tomar otra foto' : 'Tomar foto'}</Button>
      <Button variante="secundario" tam="sm" className="h-11" disabled={foto.isPending} icono={<ImageUp {...I} />} onClick={() => archivo.current?.click()}>Subir archivo</Button>
      <input ref={archivo} type="file" accept="image/*" className="hidden" aria-label="Elegir una foto guardada" onChange={alElegirArchivo} />
    </div>
  );
  const otras = [
    permisos.puede_ver && <Button key="h" variante="secundario" tam="sm" className="h-11" icono={<History {...I} />} onClick={() => ir('historial')}>Historial</Button>,
    puedeEditar && <Button key="e" variante="secundario" tam="sm" className="h-11" icono={<Pencil {...I} />} onClick={() => ir('editar')}>Editar</Button>,
    puedeMover && <Button key="m" variante="secundario" tam="sm" className="h-11" icono={<Move {...I} />} onClick={() => ir('mover')}>Mover</Button>,
  ].filter(Boolean);

  return (
    <>
      {(item.foto_url || foto.isPending) && (
        <div className="relative grid h-[170px] shrink-0 place-items-center overflow-hidden rounded-[14px] bg-gradient-to-br from-pri-soft to-surf2 text-pri-ink">
          {item.foto_url && <img src={item.foto_url} alt={`Foto de ${item.nombre}`} className="size-full object-cover" />}
          {foto.isPending && <div className="absolute inset-0 grid place-items-center bg-black/45 text-white"><span className="flex items-center gap-2 font-medium"><Spinner />Subiendo foto…</span></div>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <EstadoOperativo estado={item.estado_operativo} className="mr-auto text-[14px] font-semibold text-tinta" />
        {item.condicion && <Badge>{item.condicion}</Badge>}
        {item.requiere_carga && <Badge tono="pri"><BatteryCharging size={13} strokeWidth={2} />{nivel == null ? 'Sin registro' : `${nivel} %`}</Badge>}
      </div>
      <div className="flex flex-col gap-2">
        {permisos.puede_editar_bitacora && <Button icono={<ClipboardList {...I} />} onClick={() => ir('bitacora')}>Registrar bitácora</Button>}
        {otras.length > 0 && <div className="grid auto-cols-fr grid-flow-col gap-2">{otras}</div>}
      </div>
      <Kv filas={filas} />
      {botonesFoto && <div className="flex flex-col gap-1.5"><span className="eyebrow">{item.foto_url ? 'Cambiar la foto' : 'Aún no tiene foto'}</span>{botonesFoto}</div>}
      {puedeEliminar && <Button variante="fantasma" tam="sm" className="h-11 self-center text-peligro! hover:bg-peligro-soft" cargando={eliminar.isPending} icono={<Trash2 {...I} />} onClick={pedirEliminar}>Eliminar material</Button>}
      {camara && <CamaraFoto onCerrar={() => setCamara(false)} onCaptura={(blob) => { setCamara(false); foto.mutate({ nombre: `${uid}-${Date.now()}.jpg`, blob }); }} />}
    </>
  );
}

// ── Editar (mismos campos y misma forma de `p_cambios` que la app anterior) ──
/** Opciones de un selector; si el valor actual no está en el catálogo se conserva como opción para no perderlo. */
function Opciones({ lista, actual }: { lista: string[]; actual: string }) {
  const todas = lista.includes(actual) ? lista : [actual, ...lista];
  return <>{todas.map((o) => <option key={o} value={o}>{o || '—'}</option>)}</>;
}
export function opcionesEstado(estados: Array<{ tipo: string; opcion: string }>, tipo: string) { return estados.filter((e) => e.tipo === tipo).map((e) => e.opcion); }

function VistaEditar({ item, volver }: { item: ItemInventario; volver: () => void }) {
  const { datos } = useInv();
  const cache = useCacheInventario();
  const toast = useToast();
  const id = useId();
  const uid = item.uid_inventario;
  const [c, setC] = useState({
    categoria: item.categoria || '', subcategoria: item.subcategoria || '', marca: item.marca || '', modelo: item.modelo || '',
    cortina: item.cortina || '', posicion: item.posicion || '', estadoAsignacion: item.estado_asignacion || '', estadoOperativo: item.estado_operativo || '', condicion: item.condicion || '',
  });
  const [requiereCarga, setRequiereCarga] = useState(item.requiere_carga === true);
  const set = (k: keyof typeof c) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setC((v) => ({ ...v, [k]: e.target.value }));
  const sugeridas = unicos(datos.inventario.filter((i) => !c.categoria || i.categoria === c.categoria).map((i) => i.subcategoria)).sort();

  const guardar = useMutation({
    mutationFn: async () => {
      let final: unknown = await api.editarMaterialBasico(uid, c);
      if (requiereCarga !== (item.requiere_carga === true)) final = await api.cambiarRequiereCarga(uid, requiereCarga);
      return final;
    },
    onSuccess: (final) => { cache.reemplazar(uid, final); toast.ok('Cambios guardados.'); volver(); },
  });
  const sel = (k: keyof typeof c, etiqueta: string, lista: string[]) => (
    <Field etiqueta={etiqueta} htmlFor={`${id}-${k}`}><Select id={`${id}-${k}`} value={c[k]} onChange={set(k)}><Opciones lista={lista} actual={c[k]} /></Select></Field>
  );

  return (
    <form className="flex min-h-0 flex-1 flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
      {sel('categoria', 'Categoría', unicos(datos.categorias.filter((x) => x.maquina === item.maquina).map((x) => x.categoria)))}
      <Field etiqueta="Subcategoría" htmlFor={`${id}-sub`} ayuda="Escribe o elige una sugerida.">
        <Input id={`${id}-sub`} list={`${id}-subs`} value={c.subcategoria} onChange={set('subcategoria')} autoComplete="off" />
        <datalist id={`${id}-subs`}>{sugeridas.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field etiqueta="Marca" htmlFor={`${id}-marca`}><Input id={`${id}-marca`} value={c.marca} onChange={set('marca')} /></Field>
        <Field etiqueta="Modelo" htmlFor={`${id}-modelo`}><Input id={`${id}-modelo`} value={c.modelo} onChange={set('modelo')} /></Field>
        {sel('cortina', 'Cortina', unicos(datos.cortinas.filter((x) => x.maquina === item.maquina).map((x) => x.cortina)))}
        {sel('posicion', 'Posición', datos.posiciones)}
        {sel('estadoAsignacion', 'Estado de asignación', opcionesEstado(datos.estados, 'Estado Asignacion'))}
        {sel('estadoOperativo', 'Estado operativo', opcionesEstado(datos.estados, 'Estado Operativo'))}
      </div>
      {sel('condicion', 'Condición', opcionesEstado(datos.estados, 'Condicion'))}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-linea px-3.5 py-2.5">
        <span className="min-w-0 flex-1"><b className="block font-semibold">Requiere carga periódica</b><span className="text-[12.5px] text-tinta2">Aparece en «Cargas» y pide el nivel al registrar la bitácora.</span></span>
        <Switch activo={requiereCarga} onCambio={setRequiereCarga} etiqueta="Requiere carga periódica" />
      </label>
      {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
      <PieHoja>
        <Button variante="secundario" onClick={volver} disabled={guardar.isPending}>Cancelar</Button>
        <Button type="submit" cargando={guardar.isPending}>Guardar</Button>
      </PieHoja>
    </form>
  );
}

// ── Mover entre máquinas ──
function VistaMover({ item, volver, cerrar, alMover }: { item: ItemInventario; volver: () => void; cerrar: () => void; alMover: (uidNuevo: string) => void }) {
  const { datos } = useInv();
  const cache = useCacheInventario();
  const toast = useToast();
  const confirmar = useConfirmar();
  const id = useId();
  const otras = datos.maquinas.filter((m) => m !== item.maquina);
  const [destino, setDestino] = useState(otras[0] ?? '');
  const uid = item.uid_inventario;
  const mover = useMutation({
    mutationFn: () => api.moverMaterial(uid, destino),
    onSuccess: (nuevo) => {
      cache.reemplazar(uid, nuevo);
      toast.ok(nuevo?.uid_inventario ? `Material movido a ${destino}. Su nuevo UID es ${nuevo.uid_inventario}.` : `Material movido a ${destino}.`);
      if (nuevo?.uid_inventario) alMover(nuevo.uid_inventario); else cerrar();
    },
  });
  const pedir = async () => {
    if (!destino) return;
    if (await confirmar({ titulo: `¿Mover este material a ${destino}?`, texto: 'Su UID cambiará.', accion: 'Mover' })) mover.mutate();
  };
  return (
    <>
      <Aviso tono="info">Al mover el material a otra máquina se le asigna un UID nuevo. Si tiene un código QR impreso habrá que reemplazarlo.</Aviso>
      <Field etiqueta="Máquina de destino" htmlFor={`${id}-dest`}>
        <Select id={`${id}-dest`} value={destino} onChange={(e) => setDestino(e.target.value)}>{otras.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
      </Field>
      {mover.isError && <Aviso tono="peligro" titulo="No se pudo mover">{msgError(mover.error)}</Aviso>}
      <PieHoja>
        <Button variante="secundario" onClick={volver} disabled={mover.isPending}>Cancelar</Button>
        <Button cargando={mover.isPending} disabled={!destino} icono={<Move {...I} />} onClick={pedir}>Mover</Button>
      </PieHoja>
    </>
  );
}
