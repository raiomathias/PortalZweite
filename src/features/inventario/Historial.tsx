import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, X } from 'lucide-react';
import * as api from '@/api';
import { Buscador, Button, Chip, EmptyState, ErrorState, FechaInput, Field, ListaSkeleton, TRAZO, usePaginado } from '@/components/ui';
import { coincide, plano } from '@/lib/buscar';
import { plural } from '@/lib/formato';
import { CLAVE_BITACORAS, TarjetaRegistro } from './BitacoraHojas';
import { Entrada, FiltroChip, useInv } from './comunes';

const VACIO = { texto: '', maquina: '', desde: '', hasta: '', fechas: false };
// Se conserva al cambiar de pestaña.
let recordado = VACIO;
/** El servidor entrega como máximo esta cantidad de registros. */
const TOPE = 300;

/** Todos los registros de bitácora, del más reciente al más antiguo. Los filtros se aplican solos. */
export default function Historial() {
  const { datos, abrir } = useInv();
  const id = useId();
  const [f, setF0] = useState(recordado);
  const setF = (c: Partial<typeof f>) => setF0((v) => (recordado = { ...v, ...c }));
  const rangoMalo = !!f.desde && !!f.hasta && f.desde > f.hasta;
  const filtro = { desde: f.desde || null, hasta: f.hasta || null, maquina: f.maquina || null };
  const q = useQuery({ queryKey: [CLAVE_BITACORAS, filtro], enabled: !rangoMalo, queryFn: () => api.obtenerTodasLasBitacoras(filtro.desde, filtro.hasta, filtro.maquina) });
  const todos = useMemo(() => q.data ?? [], [q.data]);
  const lista = useMemo(() => { const t = plano(f.texto); return t ? todos.filter((r) => coincide(t, r.nombre_material, r.uid_inventario, r.usuario_registro)) : todos; }, [todos, f.texto]);
  const { visibles, boton } = usePaginado(lista, 20, f);
  const hay = !!(f.texto || f.maquina || f.desde || f.hasta);
  const existe = useMemo(() => new Set(datos.inventario.map((i) => i.uid_inventario)), [datos.inventario]);

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <Buscador value={f.texto} onChange={(texto) => setF({ texto })} placeholder="Buscar por material, UID o quién registró" etiqueta="Buscar en el historial" />
        <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
          <FiltroChip etiqueta="Máquina" todas="Todas las máquinas" valor={f.maquina} opciones={datos.maquinas.map((m) => ({ valor: m, texto: m }))} onCambio={(maquina) => setF({ maquina })} />
          <Chip activo={!!(f.desde || f.hasta)} contorno className="h-11 lg:h-9" aria-expanded={f.fechas} onClick={() => setF({ fechas: !f.fechas })}><CalendarDays size={15} strokeWidth={TRAZO} />Fechas</Chip>
          {hay && <Button variante="fantasma" tam="sm" className="h-11 lg:h-9" icono={<X size={15} strokeWidth={TRAZO} />} onClick={() => setF(VACIO)}>Quitar filtros</Button>}
        </div>
        {f.fechas && (
          <div className="grid max-w-[460px] grid-cols-2 gap-3">
            <Field etiqueta="Desde" htmlFor={`${id}-d`}><FechaInput id={`${id}-d`} value={f.desde} onChange={(desde) => setF({ desde })} /></Field>
            <Field etiqueta="Hasta" htmlFor={`${id}-h`}><FechaInput id={`${id}-h`} value={f.hasta} onChange={(hasta) => setF({ hasta })} invalido={rangoMalo} /></Field>
          </div>
        )}
        {rangoMalo && <p role="alert" className="text-[12.5px] font-medium text-peligro">La fecha «Desde» no puede ser posterior a «Hasta».</p>}
      </div>
      {rangoMalo ? null : q.isPending ? <ListaSkeleton filas={4} />
        : q.isError ? <ErrorState error={q.error} onReintentar={() => void q.refetch()} />
          : !lista.length ? <EmptyState tipo={hay ? 'busqueda' : 'partes'} titulo={hay ? 'Sin resultados' : 'Sin registros todavía'} texto={hay ? 'Ningún registro coincide con los filtros.' : 'Los registros aparecerán aquí. Para hacer uno, toca un material y elige «Registrar bitácora».'} />
            : (
              <>
                <p className="text-[12.5px] text-tinta2" role="status">{todos.length >= TOPE ? `Los ${TOPE} registros más recientes. Usa las fechas para ver anteriores.` : plural(lista.length, 'registro', 'registros')}</p>
                <div className="grid items-start gap-3 lg:grid-cols-2">
                  {visibles.map((r, i) => <Entrada key={`${r.uid_inventario}-${r.fecha_registro}-${i}`} i={i % 20}><TarjetaRegistro reg={r} conMaterial onMaterial={existe.has(r.uid_inventario) ? () => abrir(r.uid_inventario) : undefined} /></Entrada>)}
                </div>
                <div className="flex flex-col items-stretch">{boton}</div>
              </>
            )}
    </>
  );
}
