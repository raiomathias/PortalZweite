import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CalendarSearch, Moon, Sun } from 'lucide-react';
import * as api from '@/api';
import { useSesion } from '@/auth/sesion';
import { Pagina, Titulo } from '@/components/layout/Pagina';
import { Aviso, Button, ErrorState, FechaInput, Field, ListaSkeleton, Segmented, Skeleton, Tabs, TRAZO, useConfirmar } from '@/components/ui';
import { borrarBorradorGuardia, guardarBorradorGuardia, leerBorradorGuardia } from '@/lib/borradorGuardia';
import { fFecha, fFechaDia, fFechaHora, horaActual, hoyISO, sumarDias } from '@/lib/fechas';
import { cn } from '@/lib/formato';
import { guardiaDelMomento } from '@/lib/guardiaHorario';
import { useProteccionSalida } from '@/lib/useProteccionSalida';
import { desdeGuardia, FormularioGuardia, mismaGuardia, type Base, type FormGuardia, type Tipo } from './FormularioGuardia';
import { useGuardiaPropuesta } from './usePropuesta';

/** Registrar la guardia o ver la pizarra de camas. */
export const PestanasGuardia = () => <Tabs etiqueta="Guardia" tabs={[{ a: '/guardia', texto: 'Registrar', fin: true }, { a: '/guardia/pizarra', texto: 'Pizarra' }]} />;

interface Momento { fecha: string; tipo: Tipo }
interface Cargada {
  clave: string; form: FormGuardia; base: Base;
  /** Borrador de este equipo. «recuperado»: ya está en pantalla. «choque»: la guardia cambió después y se muestra la guardada. */
  borrador: { modo: 'recuperado' | 'choque'; guardado: string; form: FormGuardia } | null;
}

export default function GuardiaPage() {
  // Con ?fecha=…&tipo=… (desde «Por revisar» o una guardia sin terminar) se abre esa guardia.
  const [params] = useSearchParams();
  const [pedida] = useState((): Momento | null => {
    const f = params.get('fecha'), t = params.get('tipo');
    return f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? { fecha: f, tipo: t === 'Nocturna' ? 'Nocturna' : 'Diurna' } : null;
  });
  // La propuesta se fija al entrar: registrar la noche anterior no cambia de guardia a mitad de camino.
  const propuesta = useGuardiaPropuesta(!pedida);
  const [inicial, setInicial] = useState<Momento | null>(pedida);
  useEffect(() => { if (!inicial && propuesta) setInicial(propuesta); }, [inicial, propuesta]);
  return inicial ? <Guardia inicial={inicial} />
    : <Pagina titulo="Registrar guardia" atras="/" sinNav formulario><Cargando /></Pagina>;
}
const Cargando = () => <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Cargando la guardia…</span><Skeleton className="h-[64px] rounded-xl" /><Skeleton className="h-[62px] rounded-[14px]" /><ListaSkeleton filas={3} /></div>;

/** Anoche, la diurna de hoy y esta noche: un toque cada una. «Otra» muestra fecha y tipo. */
function Accesos({ actual, otra, onElegir, onOtra }: { actual: Momento; otra: boolean; onElegir: (m: Momento) => void; onOtra: () => void }) {
  const hoy = hoyISO(), anoche = sumarDias(hoy, -1);
  const enCurso = guardiaDelMomento(hoy, horaActual()).fecha === anoche;
  const ops: { m: Momento; t: string }[] = [{ m: { fecha: anoche, tipo: 'Nocturna' }, t: enCurso ? 'En curso' : 'Anoche' }, { m: { fecha: hoy, tipo: 'Diurna' }, t: 'Hoy, día' }, { m: { fecha: hoy, tipo: 'Nocturna' }, t: 'Hoy, noche' }];
  const cls = (on: boolean) => cn('flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-[14px] border px-1 text-[13px] leading-none font-semibold', on ? 'border-boton bg-pri-soft text-pri-ink' : 'border-linea bg-surf text-tinta2 hover:bg-surf2');
  return (
    <div role="group" aria-label="Qué guardia" className="grid grid-cols-4 gap-2">
      {ops.map(({ m, t }) => {
        const on = !otra && m.fecha === actual.fecha && m.tipo === actual.tipo, I = m.tipo === 'Diurna' ? Sun : Moon;
        return <button key={t} type="button" aria-pressed={on} title={`${m.tipo} del ${fFecha(m.fecha)}`} onClick={() => onElegir(m)} className={cls(on)}><I size={17} strokeWidth={TRAZO} aria-hidden />{t}</button>;
      })}
      <button type="button" aria-pressed={otra} onClick={onOtra} className={cls(otra)}><CalendarSearch size={17} strokeWidth={TRAZO} aria-hidden />Otra</button>
    </div>
  );
}

function Guardia({ inicial }: { inicial: Momento }) {
  const confirmar = useConfirmar();
  const usuario = useSesion().sesion?.usuario ?? '';
  const [{ fecha, tipo }, setMomento] = useState(inicial);
  const esRapida = (m: Momento) => { const hoy = hoyISO(); return m.fecha === hoy || (m.fecha === sumarDias(hoy, -1) && m.tipo === 'Nocturna'); };
  const [otra, setOtra] = useState(() => !esRapida(inicial));
  const [reinicio, setReinicio] = useState(0);
  const [sucio, setSucio] = useState(false);
  /** False si este equipo no deja guardar borradores: entonces salir sí pierde los cambios. */
  const [conBorrador, setConBorrador] = useState(true);
  const textoSalir = conBorrador ? 'Lo que llevas queda en este equipo y lo puedes retomar, pero la guardia no se registra hasta que toques «Guardar».' : 'Hay cambios sin guardar en esta guardia. Si sales se perderán.';
  useProteccionSalida(sucio, () => confirmar({ titulo: 'La guardia aún no se guarda', texto: textoSalir, accion: 'Salir', cancelar: 'Seguir editando', destructivo: !conBorrador }));

  // Siempre se pide la versión más reciente al entrar; no se refresca sola para no pisar lo que se está editando.
  const q = useQuery({ queryKey: ['guardia', fecha, tipo], queryFn: () => api.pdObtenerGuardia(fecha, tipo), staleTime: 0, refetchOnMount: 'always', refetchOnReconnect: false, refetchOnWindowFocus: false });
  const clave = `${fecha}|${tipo}|${q.dataUpdatedAt}`;
  const [cargada, setCargada] = useState<Cargada | null>(null);
  useEffect(() => {
    if (!q.isSuccess || q.isFetching || cargada?.clave === clave) return;
    const s = desdeGuardia(q.data), b = leerBorradorGuardia<FormGuardia>(usuario, fecha, tipo);
    if (b && mismaGuardia(b.form, s.form)) borrarBorradorGuardia(usuario, fecha, tipo); // ya había quedado guardada
    const borrador = !b || mismaGuardia(b.form, s.form) ? null : { modo: b.version === s.base.version ? 'recuperado' as const : 'choque' as const, guardado: b.guardado, form: b.form };
    setSucio(borrador?.modo === 'recuperado');
    setCargada({ clave, base: s.base, form: borrador?.modo === 'recuperado' ? borrador.form : s.form, borrador });
  }, [q.isSuccess, q.isFetching, q.data, clave, cargada?.clave, usuario, fecha, tipo]);
  const lista = !q.isFetching && !q.isError && cargada?.clave === clave;

  const mostrar = (form: FormGuardia, borrador: Cargada['borrador']) => { setCargada((c) => c && { ...c, form, borrador }); setSucio(!!borrador); setReinicio((n) => n + 1); };
  const descartar = async () => {
    if (!(await confirmar({ titulo: '¿Descartar lo que habías llenado?', texto: q.data ? 'Se mostrará la guardia como está guardada.' : 'La guardia quedará en blanco.', accion: 'Descartar', destructivo: true }))) return;
    borrarBorradorGuardia(usuario, fecha, tipo); mostrar(desdeGuardia(q.data ?? null).form, null);
  };
  const cambiar = async (m: Momento) => {
    if (m.fecha === fecha && m.tipo === tipo) return true;
    if (sucio && !(await confirmar({ titulo: 'La guardia aún no se guarda', texto: textoSalir, accion: 'Cambiar de guardia', cancelar: 'Seguir editando', destructivo: !conBorrador }))) return false;
    setSucio(false); setMomento(m); return true;
  };
  const [reinicioFecha, setReinicioFecha] = useState(0);
  const desdeCampos = async (m: Momento) => { if (!(await cambiar(m))) setReinicioFecha((n) => n + 1); };

  return (
    <Pagina titulo="Registrar guardia" atras="/" sinNav formulario>
      <PestanasGuardia />
      <Accesos actual={{ fecha, tipo }} otra={otra} onElegir={(m) => void cambiar(m).then((ok) => { if (ok) setOtra(false); })} onOtra={() => setOtra(true)} />
      {otra && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field etiqueta="Fecha" htmlFor="gu-fecha"><FechaInput key={reinicioFecha} id="gu-fecha" value={fecha} onChange={(iso) => { if (iso) void desdeCampos({ fecha: iso, tipo }); }} /></Field>
          <div className="flex flex-col gap-[5px]">
            <span className="text-[13px] font-semibold text-tinta2">Tipo de guardia</span>
            <Segmented etiqueta="Tipo de guardia" valor={tipo} onCambio={(t) => void desdeCampos({ fecha, tipo: t })} className="h-[46px]"
              opciones={[{ valor: 'Diurna', texto: 'Diurna', icono: <Sun size={16} strokeWidth={TRAZO} /> }, { valor: 'Nocturna', texto: 'Nocturna', icono: <Moon size={16} strokeWidth={TRAZO} /> }]} />
          </div>
        </div>
      )}
      <Titulo detalle={<><span className="inline-block first-letter:uppercase">{fFechaDia(fecha)}</span> · {lista ? (cargada.base.uid ?? 'Aún no registrada') : 'Cargando…'}</>}>{tipo} del <span className="tabular-nums">{fFecha(fecha)}</span></Titulo>
      {lista && cargada.borrador && (
        <Aviso tono={cargada.borrador.modo === 'choque' ? 'aviso' : 'info'} titulo={cargada.borrador.modo === 'choque' ? 'Esta guardia cambió después de lo que llenaste' : 'Recuperamos lo que habías llenado'}>
          {cargada.borrador.modo === 'choque'
            ? `Aquí ves la guardada. Lo tuyo es del ${fFechaHora(cargada.borrador.guardado)}: si lo usas y guardas, reemplaza lo que está guardado.`
            : `Quedó en este equipo el ${fFechaHora(cargada.borrador.guardado)}. Aún falta guardarlo.`}
          <div className="mt-2 flex flex-wrap gap-2">
            {cargada.borrador.modo === 'choque' && <Button variante="secundario" tam="sm" className="h-11" onClick={() => mostrar(cargada.borrador!.form, { ...cargada.borrador!, modo: 'recuperado' })}>Usar lo mío</Button>}
            <Button variante="fantasma" tam="sm" className="h-11" onClick={() => void descartar()}>Descartar</Button>
          </div>
        </Aviso>
      )}
      {lista ? (
        <FormularioGuardia key={`${cargada.clave}|${reinicio}`} fecha={fecha} tipo={tipo} inicial={cargada.form} base={cargada.base} alEnsuciar={() => setSucio(true)}
          alCambiar={(form, base) => {
            // Si quedó como estaba, no hay nada pendiente.
            if (base.version === desdeGuardia(q.data ?? null).base.version && JSON.stringify(form) === JSON.stringify(desdeGuardia(q.data ?? null).form)) { borrarBorradorGuardia(usuario, fecha, tipo); setSucio(false); return; }
            setConBorrador(guardarBorradorGuardia(usuario, { fecha, tipo, guardado: new Date().toISOString(), version: base.version, form }));
          }}
          pie={sucio && <p role="status" className="text-[12.5px] text-tinta2">{conBorrador ? 'Lo que llevas está en este equipo. Falta tocar «Guardar guardia» para registrarla.' : 'Hay cambios sin guardar.'}</p>}
          onGuardado={() => { borrarBorradorGuardia(usuario, fecha, tipo); setSucio(false); }} onRecargar={() => void q.refetch()} />
      ) : q.isError && !q.isFetching ? <ErrorState titulo="No pudimos cargar la guardia" error={q.error} onReintentar={() => void q.refetch()} /> : <Cargando />}
    </Pagina>
  );
}
