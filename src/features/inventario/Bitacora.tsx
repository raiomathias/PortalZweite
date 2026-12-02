import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import * as api from '@/api';
import type { ItemInventario } from '@/api/types';
import { Titulo } from '@/components/layout/Pagina';
import { BotonExcel, Button, Card, EmptyState, ErrorState, FechaInput, Field, ListaSkeleton, Segmented, Select, usePaginado } from '@/components/ui';
import { hoyISO } from '@/lib/fechas';
import { plural } from '@/lib/formato';
import { CLAVE_BITACORAS, TarjetaRegistro } from './BitacoraHojas';
import { BarraFiltros, Entrada, filtrarItems, I, ListaAgrupada, ordenarItems, SinCoincidencias, ubicacionPorDefecto, useInv } from './comunes';

/** Detalle de la fila: la ubicación solo se muestra si difiere de «máquina + cortina». */
function detalleBitacora(it: ItemInventario): string {
  const u = (it.ubicacion_actual || '').trim();
  return [u && u !== ubicacionPorDefecto(it.maquina, it.cortina) ? u : null, it.uid_inventario, [it.maquina, it.cortina].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
}

type Modo = 'registrar' | 'general';
interface Consultado { desde: string | null; hasta: string | null; maquina: string | null }
// Se conserva al cambiar de pestaña.
let recordado: { modo: Modo; f: { desde: string; hasta: string; maquina: string }; consulta: Consultado | null } = { modo: 'registrar', f: { desde: '', hasta: '', maquina: '' }, consulta: null };

export default function Bitacora() {
  const { datos, permisos, filtros, abrir } = useInv();
  const [modo, setModo0] = useState<Modo>(recordado.modo);
  const setModo = (m: Modo) => { recordado = { ...recordado, modo: m }; setModo0(m); };
  const f = filtros.bitacora;
  const items = useMemo(() => ordenarItems(filtrarItems(datos.inventario, f)), [datos.inventario, f]);
  const puede = permisos.puede_editar_bitacora === true;
  return (
    <>
      <Segmented<Modo> etiqueta="Vista de la bitácora" valor={modo} onCambio={setModo} className="w-full max-w-[460px]"
        opciones={[{ valor: 'registrar', texto: 'Por material' }, { valor: 'general', texto: 'Historial general' }]} />
      {modo === 'registrar' ? (
        <>
          <Titulo detalle={puede ? 'Elige un material para registrar su bitácora o revisar su historial.' : 'Tu rol puede ver los materiales, pero no registrar en la bitácora.'}>Bitácora por material</Titulo>
          <BarraFiltros clave="bitacora" porMaquina />
          <ListaAgrupada items={items} reinicio={f} detalle={detalleBitacora} onItem={puede ? (it) => abrir(it.uid_inventario, 'bitacora') : undefined}
            vacio={<SinCoincidencias clave="bitacora" texto="No hay materiales que coincidan con los filtros." />} />
        </>
      ) : <HistorialGeneral />}
    </>
  );
}

/** Todos los registros de bitácora en un rango de fechas y por máquina. Ocupa todo el ancho (ya no queda en una columna angosta). */
function HistorialGeneral() {
  const { datos } = useInv();
  const id = useId();
  const [f, setF0] = useState(recordado.f);
  const [consulta, setConsulta0] = useState<Consultado | null>(recordado.consulta);
  const setF = (c: Partial<typeof f>) => setF0((v) => { const n = { ...v, ...c }; recordado = { ...recordado, f: n }; return n; });
  const q = useQuery({
    queryKey: [CLAVE_BITACORAS, consulta], enabled: !!consulta,
    queryFn: () => api.obtenerTodasLasBitacoras(consulta!.desde, consulta!.hasta, consulta!.maquina),
  });
  const consultar = () => {
    const c = { desde: f.desde || null, hasta: f.hasta || null, maquina: f.maquina || null };
    const igual = !!consulta && consulta.desde === c.desde && consulta.hasta === c.hasta && consulta.maquina === c.maquina;
    recordado = { ...recordado, consulta: c }; setConsulta0(c);
    if (igual) void q.refetch();
  };
  const lista = q.data ?? [];
  const { visibles, boton } = usePaginado(lista, 20, consulta);
  const rangoMalo = !!f.desde && !!f.hasta && f.desde > f.hasta;

  return (
    <>
      <Titulo detalle="Revisa todos los registros hechos en un rango de fechas.">Historial general de bitácoras</Titulo>
      <Card>
        <form className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (!rangoMalo) consultar(); }}>
          <Field etiqueta="Desde" htmlFor={`${id}-d`}><FechaInput id={`${id}-d`} value={f.desde} onChange={(desde) => setF({ desde })} /></Field>
          <Field etiqueta="Hasta" htmlFor={`${id}-h`}><FechaInput id={`${id}-h`} value={f.hasta} onChange={(hasta) => setF({ hasta })} invalido={rangoMalo} /></Field>
          <Field etiqueta="Máquina" htmlFor={`${id}-m`} className="col-span-2 lg:col-span-1">
            <Select id={`${id}-m`} value={f.maquina} onChange={(e) => setF({ maquina: e.target.value })}><option value="">Todas las máquinas</option>{datos.maquinas.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
          </Field>
          <Button type="submit" className="col-span-2 lg:col-span-1" disabled={rangoMalo} cargando={q.isFetching} icono={<Search {...I} />}>Consultar historial</Button>
          {rangoMalo && <p role="alert" className="col-span-full text-[12.5px] font-medium text-peligro">La fecha «Desde» no puede ser posterior a «Hasta».</p>}
        </form>
      </Card>
      {!consulta ? <EmptyState tipo="partes" titulo="Elige los filtros" texto="Selecciona el rango de fechas y la máquina, y toca «Consultar historial» para ver los registros." />
        : q.isPending ? <ListaSkeleton filas={4} />
          : q.isError ? <ErrorState error={q.error} onReintentar={() => void q.refetch()} />
            : !lista.length ? <EmptyState tipo="busqueda" titulo="Sin registros" texto="No se encontraron registros de bitácora para los filtros seleccionados." />
              : (
                <>
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-[12.5px] text-tinta2" role="status">{plural(lista.length, 'registro', 'registros')}</p>
                    <BotonExcel archivo={`bitacoras_${consulta.maquina || 'todas'}_${hoyISO()}`} hoja="Bitácoras"
                      columnas={['Fecha', 'UID', 'Material', 'Máquina', 'Ubicación', 'Nivel de carga', 'Calibración', 'Última intervención', 'Próxima intervención', 'Daños', 'Último uso', 'Último lavado', 'Observaciones', 'Registrado por']}
                      filas={() => lista.map((r) => [r.fecha_registro, r.uid_inventario, r.nombre_material, r.maquina, r.ubicacion_actual, r.nivel_carga == null ? null : Number(r.nivel_carga), r.historial_calibracion, r.ultima_intervencion, r.proxima_intervencion, r.historial_danos, r.ultimo_uso, r.ultimo_lavado, r.observaciones_adicionales, r.usuario_registro])} />
                  </div>
                  <div className="grid items-start gap-3 lg:grid-cols-2">
                    {visibles.map((r, i) => <Entrada key={`${r.uid_inventario}-${r.fecha_registro}-${i}`} i={i % 20}><TarjetaRegistro reg={r} conMaterial /></Entrada>)}
                  </div>
                  <div className="flex flex-col items-stretch">{boton}</div>
                </>
              )}
    </>
  );
}
