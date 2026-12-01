import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import * as api from '@/api';
import type { DatosMaterial } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { Aviso, Button, Card, FechaInput, Field, Input, Select, Switch, useToast } from '@/components/ui';
import { I, msgError, ubicacionPorDefecto, unicos, useCacheInventario, useInv } from './comunes';
import { opcionesEstado } from './FichaItem';

type Errores = Partial<Record<'nombre' | 'categoria' | 'ano', string>>;
const TEXTO_VACIO = { nombre: '', subcategoria: '', marca: '', modelo: '', numeroSerie: '', anoFabricacion: '', fechaAdquirida: '', ubicacionActual: '' };

/** Agregar material: mismos campos que la app anterior; la ubicación por defecto es «máquina + cortina». */
export default function Agregar() {
  const { datos, abrir } = useInv();
  const cache = useCacheInventario();
  const toast = useToast();
  const id = useId();
  const catsDe = (m: string) => unicos(datos.categorias.filter((c) => c.maquina === m).map((c) => c.categoria));
  const cortsDe = (m: string) => unicos(datos.cortinas.filter((c) => c.maquina === m).map((c) => c.cortina));
  const asignacion = opcionesEstado(datos.estados, 'Estado Asignacion');
  const operativo = opcionesEstado(datos.estados, 'Estado Operativo');
  const condicion = opcionesEstado(datos.estados, 'Condicion');
  const selIniciales = (m: string) => ({
    maquina: m, categoria: catsDe(m)[0] ?? '', cortina: cortsDe(m)[0] ?? '', posicion: datos.posiciones[0] ?? '',
    estadoAsignacion: asignacion[0] ?? '', estadoOperativo: operativo[0] ?? '', condicion: condicion[0] ?? '',
  });
  const [s, setS] = useState(() => selIniciales(datos.maquinas[0] ?? ''));
  const [t, setT] = useState(TEXTO_VACIO);
  const [requiereCarga, setRequiereCarga] = useState(false);
  const [err, setErr] = useState<Errores>({});
  const [ultimo, setUltimo] = useState<{ uid: string | null; nombre: string } | null>(null);
  // Si los catálogos llegan o cambian después, se completan los selectores vacíos.
  useEffect(() => { setS((v) => (v.maquina && datos.maquinas.includes(v.maquina) ? v : selIniciales(datos.maquinas[0] ?? ''))); }, [datos.maquinas]); // eslint-disable-line

  const txt = (k: keyof typeof t) => (e: ChangeEvent<HTMLInputElement>) => { setT((v) => ({ ...v, [k]: e.target.value })); if (k === 'nombre') setErr((x) => ({ ...x, nombre: undefined })); if (k === 'anoFabricacion') setErr((x) => ({ ...x, ano: undefined })); };
  const sel = (k: keyof typeof s) => (e: ChangeEvent<HTMLSelectElement>) => { const v = e.target.value; setS((x) => ({ ...x, [k]: v })); if (k === 'categoria') setErr((x) => ({ ...x, categoria: undefined })); };
  // Al cambiar de máquina se recargan sus categorías y cortinas (y vuelven al primer valor).
  const cambiarMaquina = (m: string) => setS(selIniciales(m));
  const sugeridas = unicos(datos.inventario.filter((i) => (!s.maquina || i.maquina === s.maquina) && (!s.categoria || i.categoria === s.categoria)).map((i) => i.subcategoria)).sort();
  const porDefecto = ubicacionPorDefecto(s.maquina, s.cortina);

  const guardar = useMutation({
    mutationFn: (d: DatosMaterial) => api.agregarMaterial(d),
    onSuccess: (item, d) => {
      cache.reemplazar(null, item);
      const uid = item?.uid_inventario ?? null;
      toast.ok(uid ? `Material agregado: ${uid}` : 'Material agregado.');
      setUltimo({ uid, nombre: d.nombre });
      setT(TEXTO_VACIO); setRequiereCarga(false); setErr({}); setS(selIniciales(datos.maquinas[0] ?? ''));
    },
  });
  const enviar = () => {
    if (guardar.isPending) return;
    const e: Errores = {};
    if (!t.nombre.trim()) e.nombre = 'Escribe el nombre del material.';
    if (!s.categoria) e.categoria = 'Elige una categoría.';
    if (t.anoFabricacion.trim()) { const a = Number(t.anoFabricacion); if (!Number.isInteger(a) || a < 1950 || a > 2100) e.ano = 'Debe ser un año entre 1950 y 2100.'; }
    setErr(e);
    if (Object.values(e).some(Boolean)) { requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-form-agregar] [aria-invalid="true"]')?.focus()); return; }
    setUltimo(null);
    guardar.mutate({
      maquina: s.maquina, nombre: t.nombre, categoria: s.categoria, subcategoria: t.subcategoria, marca: t.marca, modelo: t.modelo,
      numeroSerie: t.numeroSerie, anoFabricacion: t.anoFabricacion.trim(), fechaAdquirida: t.fechaAdquirida, cortina: s.cortina, posicion: s.posicion,
      estadoAsignacion: s.estadoAsignacion, estadoOperativo: s.estadoOperativo, condicion: s.condicion,
      ubicacionActual: t.ubicacionActual.trim() !== '' ? t.ubicacionActual.trim() : porDefecto, requiereCarga,
    });
  };
  const selector = (k: keyof typeof s, etiqueta: string, lista: string[], error?: string) => (
    <Field etiqueta={etiqueta} htmlFor={`${id}-${k}`} error={error}>
      <Select id={`${id}-${k}`} value={s[k]} invalido={!!error} onChange={sel(k)}>{!lista.length && <option value="">Sin opciones</option>}{lista.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
    </Field>
  );

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <Titulo detalle="El UID se asigna automáticamente al guardar.">Agregar material</Titulo>
      {ultimo && (
        <Aviso tono="info" titulo={ultimo.uid ? `Material agregado: ${ultimo.uid}` : 'Material agregado'}>
          {ultimo.nombre} quedó en el inventario.{' '}
          {ultimo.uid && <button type="button" className="font-semibold underline" onClick={() => abrir(ultimo.uid!)}>Ver ficha</button>}
        </Aviso>
      )}
      <form noValidate data-form-agregar onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Card className="flex flex-col gap-3.5">
          <Field etiqueta="Máquina" htmlFor={`${id}-maquina`}>
            <Select id={`${id}-maquina`} value={s.maquina} onChange={(e) => cambiarMaquina(e.target.value)}>{datos.maquinas.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
          </Field>
          <Field etiqueta="Nombre" htmlFor={`${id}-nombre`} error={err.nombre}><Input id={`${id}-nombre`} value={t.nombre} invalido={!!err.nombre} onChange={txt('nombre')} autoComplete="off" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {selector('categoria', 'Categoría', catsDe(s.maquina), err.categoria)}
            <Field etiqueta="Subcategoría" htmlFor={`${id}-sub`} opcional ayuda="Escribe o elige una sugerida.">
              <Input id={`${id}-sub`} list={`${id}-subs`} value={t.subcategoria} onChange={txt('subcategoria')} autoComplete="off" />
              <datalist id={`${id}-subs`}>{sugeridas.map((x) => <option key={x} value={x} />)}</datalist>
            </Field>
            <Field etiqueta="Marca" htmlFor={`${id}-marca`} opcional><Input id={`${id}-marca`} value={t.marca} onChange={txt('marca')} /></Field>
            <Field etiqueta="Modelo" htmlFor={`${id}-modelo`} opcional><Input id={`${id}-modelo`} value={t.modelo} onChange={txt('modelo')} /></Field>
            <Field etiqueta="Número de serie" htmlFor={`${id}-serie`} opcional><Input id={`${id}-serie`} value={t.numeroSerie} onChange={txt('numeroSerie')} autoComplete="off" /></Field>
            <Field etiqueta="Año de fabricación" htmlFor={`${id}-ano`} opcional error={err.ano}><Input id={`${id}-ano`} inputMode="numeric" maxLength={4} className="tabular-nums" placeholder="aaaa" value={t.anoFabricacion} invalido={!!err.ano} onChange={txt('anoFabricacion')} /></Field>
            <Field etiqueta="Fecha de adquisición" htmlFor={`${id}-adq`} opcional><FechaInput id={`${id}-adq`} value={t.fechaAdquirida} onChange={(v) => setT((x) => ({ ...x, fechaAdquirida: v }))} /></Field>
            {selector('cortina', 'Cortina', cortsDe(s.maquina))}
            {selector('posicion', 'Posición', datos.posiciones)}
            {selector('estadoAsignacion', 'Estado de asignación', asignacion)}
            {selector('estadoOperativo', 'Estado operativo', operativo)}
            {selector('condicion', 'Condición', condicion)}
          </div>
          <Field etiqueta="Ubicación actual" htmlFor={`${id}-ubi`} opcional ayuda={`Si la dejas vacía se usa «${porDefecto}» (máquina + cortina).`}>
            <Input id={`${id}-ubi`} value={t.ubicacionActual} placeholder={porDefecto} onChange={txt('ubicacionActual')} />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-linea px-3.5 py-2.5">
            <span className="min-w-0 flex-1"><b className="block font-semibold">Requiere carga periódica</b><span className="text-[12.5px] text-tinta2">Aparecerá en «Niveles de carga».</span></span>
            <Switch activo={requiereCarga} onCambio={setRequiereCarga} etiqueta="Requiere carga periódica" />
          </label>
          {guardar.isError && <Aviso tono="peligro" titulo="No se pudo guardar">{msgError(guardar.error)}</Aviso>}
          <Button type="submit" cargando={guardar.isPending} icono={guardar.isSuccess && ultimo ? <Check {...I} /> : <Plus {...I} />}>Guardar material</Button>
        </Card>
      </form>
    </div>
  );
}
