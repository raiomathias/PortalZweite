import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Check, ChevronLeft, ChevronRight, CircleAlert, FileClock, RefreshCw, Send, Trash2 } from 'lucide-react';
import * as api from '@/api';
import { ErrorApi } from '@/api';
import { useDirectorio, useSesion } from '@/auth/sesion';
import { BarraAcciones, Pagina, Titulo } from '@/components/layout/Pagina';
import { Aviso, Button, Card, ErrorState, Kv, Skeleton, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha, fFechaHora, fHora, horaActual, hoyISO } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import {
  CAMPOS, MAQUINAS, SECCIONES, borrarBorrador, construirPayload, esSeccion, formVacio, guardarBorrador, guardarResultado, leerBorrador,
  maquinasConcurrentes, tieneContenido, totalAsistentes, validar,
  type Borrador, type Campo, type FormEmergencia, type ResultadoParte, type Seccion,
} from './modelo';
import { avisosDelParte, partesParecidos } from './avisos';
import { SeccionAsistencia, SeccionCuando, SeccionLugar, SeccionMaterial, SeccionRevisar, type PropsSeccion } from './secciones';

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Estado = 'completa' | 'incompleta' | 'error' | 'opcional';
const TEXTO_ESTADO: Record<Estado, string> = { completa: 'completa', incompleta: 'incompleta', error: 'con datos por corregir', opcional: 'sin datos, es opcional' };

/** Navegador de secciones: siempre accesible, sin orden obligatorio. */
function NavSecciones({ actual, estados, irA }: { actual: Seccion; estados: Record<Seccion, Estado>; irA: (s: Seccion) => void }) {
  return (
    <nav aria-label="Secciones del parte" className="grid grid-cols-5 gap-1 rounded-[14px] border border-linea bg-surf p-1">
      {SECCIONES.map((s, i) => {
        const est = estados[s.id], aqui = s.id === actual;
        return (
          <button key={s.id} type="button" aria-current={aqui ? 'step' : undefined} onClick={() => irA(s.id)}
            className={cn('flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 py-1.5 transition-colors duration-150 lg:flex-row lg:gap-2 lg:px-2', aqui ? 'bg-pri-soft text-pri-ink' : 'text-tinta2 hover:bg-surf2')}>
            <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums',
              est === 'completa' ? 'bg-exito-soft text-exito' : est === 'error' ? 'bg-peligro-soft text-peligro' : aqui ? 'bg-boton text-white' : 'border-[1.5px] border-linea text-tinta2')}>
              {est === 'completa' ? <Check size={15} strokeWidth={2.6} /> : est === 'error' ? <CircleAlert size={15} strokeWidth={2.2} /> : i + 1}
            </span>
            <span className="max-w-full truncate text-[11px] leading-none font-semibold lg:text-[13.5px]" title={s.titulo}>{s.corto}</span>
            <span className="sr-only">, {TEXTO_ESTADO[est]}</span>
          </button>
        );
      })}
    </nav>
  );
}

/** Progreso del envío: Guardando → Listo. Cubre la pantalla para evitar un segundo envío. */
function Progreso({ paso }: { paso: 0 | 1 }) {
  const pasos = ['Guardando el parte', 'Listo'];
  return (
    <motion.div role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[55] flex flex-col items-center justify-center gap-6 bg-fondo p-6">
      <h2 className="titulo text-[24px]">{paso === 1 ? 'Parte enviado' : 'Enviando el parte'}</h2>
      <ol className="flex flex-col gap-3.5">
        {pasos.map((t, i) => {
          const hecho = i < paso || paso === 1, ahora = i === paso && !hecho;
          return (
            <motion.li key={t} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, delay: i * 0.06, ease: 'easeOut' }}
              aria-current={ahora ? 'step' : undefined} className={cn('flex items-center gap-3 text-[15px] font-medium', hecho ? 'text-exito' : ahora ? 'text-tinta' : 'text-tinta3')}>
              <span aria-hidden className={cn('grid size-7 place-items-center rounded-full border-2', hecho ? 'border-transparent bg-exito-soft' : ahora ? 'border-boton border-t-transparent [animation:pz-spin_.8s_linear_infinite]' : 'border-linea')}>
                {hecho && <Check size={16} strokeWidth={2.6} />}
              </span>
              {t}{hecho && <span className="sr-only"> (listo)</span>}
            </motion.li>
          );
        })}
      </ol>
      <p className="text-[12.5px] text-tinta2">No cierres ni recargues esta pantalla.</p>
    </motion.div>
  );
}

/** El guardado no se pudo confirmar: se verifica en las emergencias del día antes de permitir otro envío. */
function SinConfirmar({ f, onReenviar, onYaRegistrado }: { f: FormEmergencia; onReenviar: () => void; onYaRegistrado: () => void }) {
  const confirmar = useConfirmar();
  const q = useQuery({ queryKey: ['emergencias-dia', f.fecha, 'verificar'], queryFn: () => api.pdEmergenciasDelDia(f.fecha), enabled: false, gcTime: 0, retry: false });
  const iguales = (q.data ?? []).filter((e) => fHora(e.hora_inicio) === f.horaInicio && e.tipo_acto.trim() === f.tipoActo.trim());
  const reenviar = async () => {
    if (!iguales.length || await confirmar({ titulo: '¿Enviar el parte otra vez?', texto: `Ya hay un parte con la misma hora y tipo de acto (${iguales.map((e) => e.codigo).join(', ')}). Si envías de nuevo puede quedar duplicado.`, accion: 'Enviar de nuevo', destructivo: true })) onReenviar();
  };
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-[14px] border border-aviso/50 bg-aviso-soft p-3.5">
      <div className="flex items-start gap-2.5 text-aviso"><CircleAlert size={20} strokeWidth={TRAZO} className="mt-px shrink-0" />
        <div><b className="block">No pudimos confirmar si el parte quedó guardado</b><span className="text-[13.5px]">Se perdió la conexión mientras se enviaba. No lo envíes otra vez sin verificar primero: podría quedar duplicado.</span></div>
      </div>
      {q.isSuccess && !q.isFetching && (
        <div className="overflow-hidden rounded-xl border border-linea bg-surf text-tinta">
          <div className="eyebrow border-b border-linea px-3 py-1.5">Partes del {fFecha(f.fecha)}</div>
          {q.data.length ? q.data.map((e) => {
            const igual = iguales.includes(e);
            return (
              <div key={e.parte_id} className={cn('flex items-center gap-2 border-b border-linea px-3 py-2 text-[13.5px] last:border-b-0', igual && 'bg-exito-soft')}>
                <span className="min-w-0 flex-1"><b>{e.codigo}</b> · {e.tipo_acto}<span className="block text-[12.5px] text-tinta2 tabular-nums">{fHora(e.hora_inicio)} · Mando {e.mando}</span></span>
                {igual && <span className="shrink-0 text-[12.5px] font-semibold text-exito">Coincide</span>}
              </div>
            );
          }) : <p className="px-3 py-2.5 text-[13.5px] text-tinta2">No hay partes registrados ese día.</p>}
        </div>
      )}
      {q.isSuccess && !q.isFetching && <p className="text-[13.5px] text-tinta">{iguales.length ? `El parte ${iguales[0].codigo} tiene la misma hora de inicio y tipo de acto: lo más probable es que sí quedó guardado.` : 'Ningún parte de ese día coincide con la hora de inicio y el tipo de acto: lo más probable es que no se guardó.'}</p>}
      {q.isError && <p className="text-[13.5px] font-medium text-peligro">No se pudo verificar: {mensajeDe(q.error)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button tam="sm" className="h-11" variante={q.isSuccess ? 'secundario' : 'primario'} cargando={q.isFetching} icono={<RefreshCw size={16} strokeWidth={TRAZO} />} onClick={() => void q.refetch()}>{q.isSuccess ? 'Verificar otra vez' : 'Verificar si quedó guardado'}</Button>
        {q.isSuccess && !q.isFetching && iguales.length > 0 && <Button tam="sm" className="h-11" onClick={onYaRegistrado}>Ya quedó registrado</Button>}
        {q.isSuccess && !q.isFetching && <Button tam="sm" className="h-11" variante={iguales.length ? 'fantasma' : 'primario'} onClick={() => void reenviar()}>Enviar de nuevo</Button>}
      </div>
    </div>
  );
}

function OfertaBorrador({ b, onContinuar, onDescartar }: { b: Borrador; onContinuar: () => void; onDescartar: () => void }) {
  const f = b.form;
  return (
    <Pagina titulo="Registrar emergencia" atras="/" formulario>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3.5 p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pri-soft text-pri-ink"><FileClock size={22} strokeWidth={TRAZO} /></span>
            <div className="min-w-0"><h2 className="titulo text-[21px] leading-tight">Tienes un parte sin terminar</h2><p className="mt-0.5 text-[13.5px] text-tinta2">Quedó guardado en este equipo el {fFechaHora(b.guardado)}.</p></div>
          </div>
          <Kv filas={[
            ['Fecha', f.fecha ? fFecha(f.fecha) : '—'], ['Tipo de acto', f.tipoActo.trim() || '—'], ['Dirección', f.direccion.trim() || '—'],
            ['Material mayor', MAQUINAS.filter((m) => f.unidades[m].activa).join(', ') || '—'], ['Asistentes', String(totalAsistentes(f))],
          ]} />
          {b.sinConfirmar && <Aviso titulo="Este parte se intentó enviar">No se pudo confirmar si quedó guardado. Al continuar podrás verificarlo antes de enviarlo otra vez.</Aviso>}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button className="sm:order-2" onClick={onContinuar}>Continuar<ChevronRight size={18} strokeWidth={TRAZO} /></Button>
            <Button variante="secundario" onClick={onDescartar} icono={<Trash2 size={17} strokeWidth={TRAZO} />}>Descartar</Button>
          </div>
        </Card>
      </motion.div>
    </Pagina>
  );
}

function Formulario({ usuario, inicial, onDescartar }: { usuario: string; inicial: Borrador | null; onDescartar: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirmar = useConfirmar();
  const directorio = useDirectorio();
  const [params, setParams] = useSearchParams();
  const seccion: Seccion = esSeccion(params.get('s')) ? (params.get('s') as Seccion) : 'cuando';
  const idx = SECCIONES.findIndex((s) => s.id === seccion);

  const [f, setF] = useState<FormEmergencia>(() => inicial?.form ?? formVacio());
  const cambiar = useCallback((p: Partial<FormEmergencia>) => setF((x) => ({ ...x, ...p })), []);
  const [tocados, setTocados] = useState<ReadonlySet<Campo>>(new Set());
  const tocar = useCallback((c: Campo) => setTocados((t) => (t.has(c) ? t : new Set(t).add(c))), []);
  const [mostrarTodo, setMostrarTodo] = useState(!!inicial?.sinConfirmar);
  const [sinConfirmar, setSinConfirmar] = useState(!!inicial?.sinConfirmar);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [progreso, setProgreso] = useState<null | 0 | 1>(null);
  const ocupado = useRef(false);   // protección contra doble envío
  const terminado = useRef(false); // el parte ya se guardó: no se vuelve a escribir el borrador

  // Borrador local: se guarda con cada cambio y se borra al enviar con éxito.
  useEffect(() => {
    if (terminado.current || !usuario) return; // sin usuario: se está cerrando la sesión
    if (tieneContenido(f)) guardarBorrador({ v: 1, usuario, guardado: new Date().toISOString(), seccion, form: f, sinConfirmar: sinConfirmar || undefined });
    else borrarBorrador(usuario);
  }, [f, seccion, sinConfirmar, usuario]);

  const errores = useMemo(() => validar(f), [f]);
  // Partes ya registrados ese día: para avisar si otra persona ya ingresó la misma emergencia. Si falla, no se avisa.
  const delDia = useQuery({ queryKey: ['emergencias-dia', f.fecha], queryFn: () => api.pdEmergenciasDelDia(f.fecha), enabled: !!f.fecha, staleTime: 60_000, retry: false });
  const parecidos = useMemo(() => partesParecidos(f, delDia.data ?? []), [f.horaInicio, delDia.data]); // eslint-disable-line
  const avisos = avisosDelParte(f, `${hoyISO()}T${horaActual()}`, parecidos);
  const error = useCallback((c: Campo) => (mostrarTodo || tocados.has(c) ? errores[c] : undefined), [errores, mostrarTodo, tocados]);
  const estados = useMemo(() => {
    const de = (s: Seccion): Estado => {
      const campos = (Object.keys(CAMPOS) as Campo[]).filter((c) => CAMPOS[c].seccion === s && errores[c]);
      if (!campos.length) return 'completa';
      return campos.some((c) => mostrarTodo || tocados.has(c)) ? 'error' : 'incompleta';
    };
    const hayFaltantes = Object.keys(errores).length > 0;
    return {
      cuando: de('cuando'), lugar: de('lugar'),
      material: MAQUINAS.some((m) => f.unidades[m].activa) || maquinasConcurrentes(f).length || f.obsMatMayor.trim() ? 'completa' : 'opcional',
      asistencia: totalAsistentes(f) ? 'completa' : 'opcional',
      revisar: hayFaltantes ? (mostrarTodo ? 'error' : 'incompleta') : 'completa',
    } satisfies Record<Seccion, Estado>;
  }, [errores, mostrarTodo, tocados, f]);

  // Navegación libre entre secciones; opcionalmente lleva el foco a un campo.
  const foco = useRef<string | null>(null);
  const [tick, setTick] = useState(0);
  const irA = useCallback((s: Seccion, campo?: Campo | 'faltantes' | 'envio') => {
    foco.current = campo ?? null;
    if (s === 'revisar') setMostrarTodo(true);
    setParams(s === 'cuando' ? {} : { s }, { replace: true });
    setTick((n) => n + 1);
  }, [setParams]);
  useEffect(() => { if (seccion === 'revisar') setMostrarTodo(true); }, [seccion]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const id = foco.current; foco.current = null;
      const el = id ? document.getElementById('em-' + id) : null;
      if (!el) { window.scrollTo(0, 0); return; }
      const destino = el.matches('input,textarea,select,button,[tabindex]') ? el : el.querySelector<HTMLElement>('input,button');
      el.scrollIntoView({ block: 'center' });
      destino?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [seccion, tick]);

  // Aviso si la fecha es de otro año que el actual (p. ej. 2027 o 2006 por error de tipeo). Se puede aceptar igual.
  const anioAceptado = useRef<string | null>(null); // fecha cuyo año ya se confirmó
  const avisarAnio = useCallback(async (fecha: string): Promise<boolean> => {
    const anio = fecha.slice(0, 4), actual = hoyISO().slice(0, 4);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || anio === actual || anioAceptado.current === fecha) return true;
    const ok = await confirmar({
      titulo: `¿El parte es del año ${anio}?`,
      texto: `Pusiste la fecha ${fFecha(fecha)}, que es del año ${anio}, pero estamos en ${actual}. Revisa que el año esté bien antes de seguir.`,
      accion: `Sí, es de ${anio}`, cancelar: 'Corregir la fecha',
    });
    if (ok) anioAceptado.current = fecha; else irA('cuando', 'fecha');
    return ok;
  }, [confirmar, irA]);
  const fechaPrevia = useRef(f.fecha);
  useEffect(() => {
    if (fechaPrevia.current === f.fecha) return;
    fechaPrevia.current = f.fecha;
    if (f.fecha) void avisarAnio(f.fecha);
  }, [f.fecha, avisarAnio]);

  async function enviar(forzar = false) {
    if (ocupado.current || (sinConfirmar && !forzar)) return;
    ocupado.current = true;
    const soltar = () => { ocupado.current = false; };
    if (Object.keys(validar(f)).length) {
      soltar(); setMostrarTodo(true); irA('revisar', 'faltantes');
      toast.error('Faltan datos para enviar el parte. Revisa la lista de arriba.');
      return;
    }
    if (!navigator.onLine) { soltar(); toast.error('Sin conexión. El parte sigue guardado en este equipo: envíalo cuando vuelva la señal.'); return; }
    if (!(await avisarAnio(f.fecha))) { soltar(); return; }
    if (!totalAsistentes(f) && !(await confirmar({ titulo: 'El parte no tiene asistentes', texto: 'No marcaste a nadie en la asistencia. ¿Quieres enviarlo así de todos modos?', accion: 'Enviar sin asistentes', cancelar: 'Volver' }))) { soltar(); return; }

    const igual = parecidos.find((e) => e.tipo_acto.trim() === f.tipoActo.trim());
    if (!forzar && igual && !(await confirmar({ titulo: '¿Es la misma emergencia?', texto: `Ya está registrado el parte ${igual.codigo}, del mismo día y tipo de acto, a las ${fHora(igual.hora_inicio)}. Si es la misma emergencia, no envíes este.`, accion: 'Es otra, enviar', cancelar: 'Volver' }))) { soltar(); return; }

    setErrorEnvio(null); setSinConfirmar(false); setProgreso(0);
    // El cierre se registra automáticamente con la hora actual de Chile, como antes.
    const payload = construirPayload(f, horaActual());
    let guardado: { id: number; codigo: string };
    try {
      guardado = await api.pdGuardarEmergencia(payload);
      if (!guardado || guardado.id == null || !guardado.codigo) throw new Error('El servidor respondió sin el código del parte.');
    } catch (e) {
      soltar(); setProgreso(null);
      // Si el servidor rechazó el parte, se puede corregir y reenviar. Si no hubo respuesta, no se sabe si quedó guardado.
      if (e instanceof ErrorApi && e.code !== 'RED') setErrorEnvio(e.message);
      else setSinConfirmar(true);
      irA('revisar', 'envio');
      return;
    }
    terminado.current = true; borrarBorrador(usuario);
    // El PDF no se genera aquí: se arma desde los datos guardados cuando alguien lo abre.
    const resultado: ResultadoParte = {
      id: guardado.id, codigo: guardado.codigo,
      resumen: { tipoActo: f.tipoActo.trim(), direccion: f.direccion.trim(), fecha: f.fecha, horaInicio: f.horaInicio, horaTermino: f.horaTermino, asistentes: totalAsistentes(f) },
    };
    guardarResultado(resultado);
    void qc.invalidateQueries({ queryKey: ['emergencias-dia'] });
    void qc.invalidateQueries({ queryKey: ['ranking'] });
    setProgreso(1);
    await espera(750);
    navigate('/emergencia/listo', { replace: true, state: resultado });
  }

  const descartar = async () => {
    if (await confirmar({ titulo: '¿Descartar este parte?', texto: 'Se borrará todo lo que llenaste. Esta acción no se puede deshacer.', accion: 'Descartar', destructivo: true })) onDescartar();
  };
  const yaRegistrado = () => {
    terminado.current = true; borrarBorrador(usuario);
    void qc.invalidateQueries({ queryKey: ['emergencias-dia'] });
    toast.info('Borrador descartado. El parte ya estaba registrado.');
    navigate('/', { replace: true });
  };

  const props: PropsSeccion = { f, cambiar, error, tocar, dir: directorio.dir, avisos };
  const necesitaDirectorio = seccion === 'cuando' || seccion === 'material' || seccion === 'asistencia';
  const def = SECCIONES[idx];

  return (
    <Pagina titulo="Registrar emergencia" atras="/" sinNav formulario cabecera={<NavSecciones actual={seccion} estados={estados} irA={irA} />}>
      <motion.div key={seccion} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} className="flex flex-col gap-3.5">
        <Titulo detalle={`Sección ${idx + 1} de ${SECCIONES.length} · puedes llenarlas en cualquier orden`}>{def.titulo}</Titulo>
        {sinConfirmar && seccion !== 'revisar' && (
          <Aviso titulo="Este parte se intentó enviar">No se pudo confirmar si quedó guardado. <button type="button" className="font-semibold underline" onClick={() => irA('revisar', 'envio')}>Verificar antes de enviarlo otra vez</button>.</Aviso>
        )}
        {necesitaDirectorio && directorio.isPending ? (
          <div aria-busy className="flex flex-col gap-3"><span className="sr-only">Cargando…</span><Skeleton className="h-[46px]" /><Skeleton className="h-[46px]" /><Skeleton className="h-[150px] rounded-[14px]" /></div>
        ) : necesitaDirectorio && directorio.isError ? (
          <ErrorState titulo="No pudimos cargar la lista de personas" error={directorio.error} onReintentar={() => void directorio.refetch()} />
        ) : seccion === 'cuando' ? <SeccionCuando {...props} />
          : seccion === 'lugar' ? <SeccionLugar {...props} />
          : seccion === 'material' ? <SeccionMaterial {...props} />
          : seccion === 'asistencia' ? <SeccionAsistencia {...props} />
          : (
            <SeccionRevisar f={f} errores={errores} avisos={avisos} irA={irA}>
              <div id="em-envio" tabIndex={-1} className="flex flex-col gap-3.5 outline-none empty:hidden">
                {errorEnvio && <Aviso tono="peligro" titulo="No se pudo guardar el parte">{errorEnvio} Corrige lo indicado y vuelve a enviarlo.</Aviso>}
                {sinConfirmar && <SinConfirmar f={f} onReenviar={() => void enviar(true)} onYaRegistrado={yaRegistrado} />}
              </div>
            </SeccionRevisar>
          )}
        {seccion === 'revisar' && tieneContenido(f) && (
          <Button variante="fantasma" tam="sm" className="h-11 self-center text-peligro! hover:bg-peligro-soft!" icono={<Trash2 size={16} strokeWidth={TRAZO} />} onClick={() => void descartar()}>Descartar este parte</Button>
        )}
      </motion.div>
      <BarraAcciones>
        {idx > 0 && <Button variante="secundario" icono={<ChevronLeft size={18} strokeWidth={TRAZO} />} onClick={() => irA(SECCIONES[idx - 1].id)}>Anterior</Button>}
        {idx < SECCIONES.length - 1
          ? <Button onClick={() => irA(SECCIONES[idx + 1].id)}>Siguiente<ChevronRight size={18} strokeWidth={TRAZO} /></Button>
          : <Button icono={<Send size={17} strokeWidth={TRAZO} />} disabled={sinConfirmar || progreso !== null} onClick={() => void enviar()}>Enviar parte</Button>}
      </BarraAcciones>
      {progreso !== null && <Progreso paso={progreso} />}
    </Pagina>
  );
}

export default function EmergenciaPage() {
  const { sesion } = useSesion();
  const confirmar = useConfirmar();
  const usuario = sesion?.usuario ?? '';
  const [, setParams] = useSearchParams();
  const [borrador, setBorrador] = useState<Borrador | null>(() => leerBorrador(usuario));
  const [fase, setFase] = useState<'oferta' | 'form'>(borrador ? 'oferta' : 'form');
  const [intento, setIntento] = useState(0);

  const empezarDeNuevo = () => { borrarBorrador(usuario); setBorrador(null); setParams({}, { replace: true }); setIntento((n) => n + 1); setFase('form'); };
  if (fase === 'oferta' && borrador) {
    return (
      <OfertaBorrador b={borrador}
        onContinuar={() => { setParams(borrador.seccion === 'cuando' ? {} : { s: borrador.seccion }, { replace: true }); setFase('form'); }}
        onDescartar={async () => { if (await confirmar({ titulo: '¿Descartar el parte sin terminar?', texto: 'Se borrará lo que habías llenado y empezarás un parte nuevo.', accion: 'Descartar', destructivo: true })) empezarDeNuevo(); }} />
    );
  }
  return <Formulario key={intento} usuario={usuario} inicial={borrador} onDescartar={empezarDeNuevo} />;
}
