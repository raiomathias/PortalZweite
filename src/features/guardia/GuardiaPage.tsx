import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import * as api from '@/api';
import { Pagina, Titulo } from '@/components/layout/Pagina';
import { ErrorState, FechaInput, Field, ListaSkeleton, Segmented, Skeleton, TRAZO, useConfirmar } from '@/components/ui';
import { fFecha, horaActual, hoyISO } from '@/lib/fechas';
import { guardiaDelMomento } from '@/lib/guardiaHorario';
import { useProteccionSalida } from '@/lib/useProteccionSalida';
import { desdeGuardia, FormularioGuardia, type Base, type FormGuardia, type Tipo } from './FormularioGuardia';

export default function GuardiaPage() {
  const confirmar = useConfirmar();
  // De madrugada se propone la nocturna que empezó ayer: su fecha es la del día en que empieza.
  // Con ?fecha=…&tipo=… (desde «Por revisar») se abre esa guardia.
  const [params] = useSearchParams();
  const [momento] = useState((): { fecha: string; tipo: Tipo } => {
    const f = params.get('fecha'), t = params.get('tipo');
    return f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? { fecha: f, tipo: t === 'Nocturna' ? 'Nocturna' : 'Diurna' } : guardiaDelMomento(hoyISO(), horaActual());
  });
  const [fecha, setFecha] = useState(momento.fecha);
  const [tipo, setTipo] = useState<Tipo>(momento.tipo);
  const [reinicioFecha, setReinicioFecha] = useState(0);
  const [sucio, setSucio] = useState(false);
  useProteccionSalida(sucio, () => confirmar({ titulo: '¿Salir sin guardar?', texto: 'Hay cambios sin guardar en esta guardia. Si sales se perderán.', accion: 'Salir sin guardar', cancelar: 'Seguir editando', destructivo: true }));

  // Siempre se pide la versión más reciente al entrar; no se refresca sola para no pisar lo que se está editando.
  const q = useQuery({ queryKey: ['guardia', fecha, tipo], queryFn: () => api.pdObtenerGuardia(fecha, tipo), staleTime: 0, refetchOnReconnect: false, refetchOnWindowFocus: false });
  const clave = `${fecha}|${tipo}|${q.dataUpdatedAt}`;
  const [cargada, setCargada] = useState<{ clave: string; form: FormGuardia; base: Base } | null>(null);
  useEffect(() => {
    if (q.isSuccess && !q.isFetching && cargada?.clave !== clave) { setSucio(false); setCargada({ clave, ...desdeGuardia(q.data) }); }
  }, [q.isSuccess, q.isFetching, q.data, clave, cargada?.clave]);
  const lista = !q.isFetching && !q.isError && cargada?.clave === clave;

  const cambiar = async (f: string, t: Tipo) => {
    if (f === fecha && t === tipo) return;
    if (sucio && !(await confirmar({ titulo: '¿Cambiar de guardia?', texto: 'Hay cambios sin guardar en esta guardia. Si cambias la fecha o el tipo se perderán.', accion: 'Cambiar sin guardar', cancelar: 'Seguir editando', destructivo: true }))) { setReinicioFecha((n) => n + 1); return; }
    setSucio(false); setFecha(f); setTipo(t);
  };

  return (
    <Pagina titulo="Registrar guardia" formulario>
      <Titulo detalle={lista ? (cargada.base.uid ?? 'Aún no registrada') : 'Cargando…'}>Guardia del <span className="tabular-nums">{fFecha(fecha)}</span></Titulo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field etiqueta="Fecha" htmlFor="gu-fecha"><FechaInput key={reinicioFecha} id="gu-fecha" value={fecha} onChange={(iso) => { if (iso) void cambiar(iso, tipo); }} /></Field>
        <div className="flex flex-col gap-[5px]">
          <span className="text-[13px] font-semibold text-tinta2">Tipo de guardia</span>
          <Segmented etiqueta="Tipo de guardia" valor={tipo} onCambio={(t) => void cambiar(fecha, t)} className="h-[46px]"
            opciones={[{ valor: 'Diurna', texto: 'Diurna', icono: <Sun size={16} strokeWidth={TRAZO} /> }, { valor: 'Nocturna', texto: 'Nocturna', icono: <Moon size={16} strokeWidth={TRAZO} /> }]} />
        </div>
      </div>
      {lista ? <FormularioGuardia key={cargada.clave} fecha={fecha} tipo={tipo} inicial={cargada.form} base={cargada.base} alEnsuciar={() => setSucio(true)} onGuardado={() => setSucio(false)} onRecargar={() => void q.refetch()} />
        : q.isError && !q.isFetching ? <ErrorState titulo="No pudimos cargar la guardia" error={q.error} onReintentar={() => void q.refetch()} />
        : <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Cargando la guardia…</span><Skeleton className="h-[64px] rounded-xl" /><Skeleton className="h-[62px] rounded-[14px]" /><ListaSkeleton filas={3} /></div>}
    </Pagina>
  );
}
