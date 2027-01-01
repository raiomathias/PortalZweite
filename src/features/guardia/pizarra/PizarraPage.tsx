import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Copy, MonitorPlay, Plus } from 'lucide-react';
import * as api from '@/api';
import type { CamaPizarra, Pizarra } from '@/api/types';
import { useSesion } from '@/auth/sesion';
import { Pagina, Titulo } from '@/components/layout/Pagina';
import { Aviso, Badge, Button, Card, Chip, ErrorState, Field, Input, ListaSkeleton, Segmented, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha, fFechaDia } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { asignado, CARROS, LLAMADOS, nombreApellido, PIEZAS_PIZARRA, saleATodo, textoEstado, textoLlamados } from '@/lib/pizarra';
import { PestanasGuardia } from '../GuardiaPage';
import { comoInicial, ComoVienes, faltaReemplazo, type FaltaTipo } from './Identidad';
import { Tablero } from './Tablero';

const CLAVE = ['pizarra'] as const;

export default function PizarraPage() {
  const qc = useQueryClient();
  const esc = useEsEscritorio();
  const { puedeMenuAdmin, sesion } = useSesion();
  const yo = sesion?.usuario ?? '';
  const toast = useToast();
  const confirmar = useConfirmar();
  const q = useQuery({ queryKey: CLAVE, queryFn: api.pdPizarra, refetchInterval: 20_000, staleTime: 0 });
  const actualizar = () => void qc.invalidateQueries({ queryKey: CLAVE });
  useEffect(() => api.escucharPizarra(() => void qc.invalidateQueries({ queryKey: CLAVE })), [qc]);
  const cambio = () => { api.avisarPizarra(); actualizar(); void qc.invalidateQueries({ queryKey: ['pizarra-noche'] }); };
  const [vista, setVista] = useState<'camas' | 'salidas'>('camas');
  const [tv, setTv] = useState(false);
  const p = q.data;
  // Ya inició sesión: se anota y se elimina con un toque, sin volver a pedir la contraseña.
  const [falta, setFalta] = useState<(FaltaTipo & { cama: number }) | null>(null);
  const [como, setComo] = useState(comoInicial);
  const [error, setError] = useState<string | null>(null);
  const anotar = useMutation({
    mutationFn: (x: { cama: number; como?: typeof como }) => api.pdPizarraAnotar(x.cama, x.como?.tipo ?? null, x.como?.tipo === 'reemplazo' ? x.como.reemplaza : null),
    onSuccess: (r, x) => {
      if (r.falta_tipo) { setComo(comoInicial); setError(null); setFalta({ ...r, cama: x.cama }); return; }
      setFalta(null); toast.ok(`${r.cambio ? 'Te cambiaste a' : 'Quedaste en'} la cama ${r.cama}.`); cambio();
    },
    onError: (e, x) => { if (x.como) setError(e.message); else toast.error(e.message); actualizar(); },
  });
  const salir = useMutation({ mutationFn: (n: number) => api.pdPizarraSalir(n), onSuccess: (r) => { toast.ok(`La cama ${r.cama} quedó libre.`); cambio(); }, onError: (e) => { toast.error(e.message); actualizar(); } });
  const ocupado = anotar.isPending || salir.isPending;
  const tocar = async (n: number) => {
    const c = p?.camas.find((x) => x.cama === n);
    if (ocupado || !p) return;
    if (!c) return anotar.mutate({ cama: n });
    if (c.clave !== yo) return toast.error(`La cama ${n} es de ${nombreApellido(c.nombre, c.clave, p.turno.personas)}. Solo esa persona puede eliminarse.`);
    if (await confirmar({ titulo: `¿Eliminarte de la cama ${n}?`, texto: 'La cama queda libre para otra persona.', accion: 'Eliminarme', destructivo: true })) salir.mutate(n);
  };
  const asignando = vista === 'salidas' && !!p?.mando;

  return (
    <Pagina titulo="Pizarra de guardia" atras="/" sinNav formulario={!esc}>
      <PestanasGuardia />
      {!p ? (q.isError ? <ErrorState titulo="No pudimos cargar la pizarra" error={q.error} onReintentar={() => void q.refetch()} /> : <ListaSkeleton filas={6} />) : (
        <>
          <Titulo detalle={<><span className="inline-block first-letter:uppercase">{fFechaDia(p.fecha)}</span> · {p.turno.oficial ? `Oficial ${p.turno.oficial}` : 'Sin oficial en la Orden del Día'}{p.turno.responsable && ` · Responsable ${p.turno.responsable}`}</>}
            accion={puedeMenuAdmin('guardias') && <Button variante="secundario" tam="sm" className="h-11" icono={<MonitorPlay size={17} strokeWidth={TRAZO} />} onClick={() => setTv(true)}>Televisor</Button>}>
            Nocturna del <span className="tabular-nums">{fFecha(p.fecha)}</span>
          </Titulo>
          {q.isError && <Aviso titulo="Sin conexión">La pizarra puede haber cambiado. <button type="button" className="font-semibold underline" onClick={() => void q.refetch()}>Actualizar</button></Aviso>}
          {p.mando && <Segmented etiqueta="Qué ver" valor={vista} onCambio={setVista} className="lg:max-w-[420px] [&>button]:h-11" opciones={[{ valor: 'camas', texto: 'Camas' }, { valor: 'salidas', texto: 'Asignar salidas' }]} />}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            {asignando ? <Salidas p={p} cambio={cambio} /> : <Camas p={p} yo={yo} ocupado={ocupado} onCama={(n) => void tocar(n)} />}
            {esc && <div className="overflow-hidden rounded-[14px] border border-linea"><Tablero p={p} onCama={(n) => void tocar(n)} /></div>}
          </div>
        </>
      )}
      <Sheet abierto={falta !== null} onCerrar={() => setFalta(null)} titulo={`Anotarme en la cama ${falta?.cama ?? ''}`}>
        {falta && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); const mal = faltaReemplazo(como); setError(mal); if (!mal) anotar.mutate({ cama: falta.cama, como }); }}>
            <ComoVienes falta={falta} como={como} onCambio={(c) => { setComo(c); setError(null); }} />
            {error && <p role="alert" className="font-medium text-peligro">{error}</p>}
            <Button type="submit" bloque cargando={anotar.isPending}>Anotarme</Button>
          </form>
        )}
      </Sheet>
      <Sheet abierto={tv} onCerrar={() => setTv(false)} titulo="Pizarra en el televisor">{tv && <DatosTv />}</Sheet>
    </Pagina>
  );
}

function Camas({ p, yo, ocupado, onCama }: { p: Pizarra; yo: string; ocupado: boolean; onCama: (n: number) => void }) {
  const n = 11 - p.camas.length, mia = p.camas.find((c) => c.clave === yo);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p role="status" className="text-tinta2"><b className="text-tinta">{n === 0 ? 'No quedan camas libres.' : `${plural(n, 'cama libre', 'camas libres')} de 11.`}</b> {mia ? `Estás en la cama ${mia.cama}.` : 'Elige la tuya y quedas anotado.'}</p>
      {PIEZAS_PIZARRA.map(({ pieza, camas }) => (
        <section key={pieza} aria-labelledby={`pz-${pieza}`} className="flex flex-col gap-2">
          <h3 id={`pz-${pieza}`} className="eyebrow">Pieza {pieza}</h3>
          <ul className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {camas.map((k) => {
              const c = p.camas.find((x) => x.cama === k);
              return (
                <li key={k} className={cn('flex min-h-[60px] items-center gap-3 border-b border-linea py-2 pr-2 pl-3.5 last:border-b-0', c?.clave === yo && 'bg-pri-soft')}>
                  <div className="min-w-0 flex-1 leading-tight">
                    <b>Cama {k}</b>
                    {c ? <span className="block text-[13px] text-tinta2">{nombreApellido(c.nombre, c.clave, p.turno.personas)} · {c.clave} · {textoEstado(c, p.turno.personas)}{c.noche !== p.fecha && ` · desde el ${fFecha(c.noche)}`}</span> : <span className="block text-[13px] font-medium text-exito">Libre</span>}
                  </div>
                  {(!c || c.clave === yo) && <Button variante={c ? 'secundario' : 'primario'} tam="sm" className="h-11" disabled={ocupado} onClick={() => onCama(k)} aria-label={c ? `Eliminarme de la cama ${k}` : `${mia ? 'Cambiarme a la' : 'Elegir'} cama ${k}`}>{c ? 'Eliminarme' : mia ? 'Cambiarme' : 'Elegir'}</Button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Solo el oficial de turno o el responsable: carro y tipos de llamado de cada anotado, y el aviso de la pizarra. */
function Salidas({ p, cambio }: { p: Pizarra; cambio: () => void }) {
  const faltan = p.camas.filter((c) => !asignado(c));
  const [abierta, setAbierta] = useState<string | null>(faltan[0]?.clave ?? null);
  const cubiertos = new Set(p.camas.flatMap((c) => [c.clave, c.reemplaza]));
  const sinCama = p.turno.personas.filter((x) => !x.clave || !cubiertos.has(x.clave));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p role="status" className="text-tinta2"><b className="text-tinta">{!p.camas.length ? 'Aún no hay nadie anotado.' : faltan.length ? `${plural(faltan.length, 'persona', 'personas')} por asignar.` : 'Todos asignados.'}</b>{sinCama.length > 0 && ` De la Orden del Día, sin cama: ${sinCama.map((x) => x.nombre).join(', ')}.`}</p>
      {p.camas.length > 0 && (
        <ul className="overflow-hidden rounded-[14px] border border-linea bg-surf">
          {p.camas.map((c) => <Salida key={c.clave} c={c} p={p} abierta={abierta === c.clave} alAbrir={() => setAbierta((a) => (a === c.clave ? null : c.clave))} cambio={cambio} />)}
        </ul>
      )}
      <AvisoPizarra actual={p.aviso} cambio={cambio} />
    </div>
  );
}

function Salida({ c, p, abierta, alAbrir, cambio }: { c: CamaPizarra; p: Pizarra; abierta: boolean; alAbrir: () => void; cambio: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [otro, setOtro] = useState('');
  const nombre = nombreApellido(c.nombre, c.clave, p.turno.personas);
  const m = useMutation({
    scope: { id: 'pizarra-' + c.clave },
    mutationFn: (x: { carros: string[]; llamados: string[] }) => api.pdPizarraAsignar(c.clave, x.carros, x.llamados),
    // Se ve al tiro; si el servidor lo rechaza, vuelve a lo guardado.
    onMutate: (x) => { void qc.cancelQueries({ queryKey: CLAVE }); qc.setQueryData<Pizarra>(CLAVE, (d) => d && { ...d, camas: d.camas.map((y) => (y.clave === c.clave ? { ...y, ...x } : y)) }); },
    onError: (e) => toast.error(e.message),
    onSettled: cambio,
  });
  const alternar = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const guardar = (x: Partial<Pick<CamaPizarra, 'carros' | 'llamados'>>) => m.mutate({ carros: c.carros, llamados: c.llamados, ...x });
  // Los agregados a mano esta noche quedan a la vista para el resto.
  const opciones = [...LLAMADOS, ...new Set(p.camas.flatMap((y) => y.llamados).filter((x) => !(LLAMADOS as readonly string[]).includes(x)))];
  const agregar = () => {
    const t = otro.trim(); if (!t) return;
    const ya = opciones.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t;
    if (!c.llamados.includes(ya)) guardar({ llamados: [...c.llamados, ya] });
    setOtro('');
  };
  const todos = saleATodo(c.llamados);
  return (
    <li className="border-b border-linea last:border-b-0">
      <button type="button" aria-expanded={abierta} onClick={alAbrir} className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-surf2">
        <span className="min-w-0 flex-1 leading-tight"><b>{nombre}</b><span className="block text-[13px] text-tinta2">Cama {c.cama} · {textoEstado(c, p.turno.personas)}</span>{asignado(c) && <span className="block text-[13px] text-tinta2">{c.carros.join(', ')} · {textoLlamados(c.llamados)}</span>}</span>
        {!asignado(c) && <Badge tono="aviso">Por asignar</Badge>}
        <ChevronDown size={18} strokeWidth={TRAZO} className={cn('shrink-0 text-tinta3 transition-transform', abierta && 'rotate-180')} />
      </button>
      {abierta && (
        <div className="flex flex-col gap-3.5 px-3.5 pt-1 pb-4">
          <div role="group" aria-label={`Carro de ${nombre}`} className="flex flex-col gap-1.5"><span className="text-[13px] font-semibold text-tinta2">Carro</span>
            <div className="flex flex-wrap gap-2">{CARROS.map((v) => <Chip key={v} className="h-11" aria-pressed={c.carros.includes(v)} activo={c.carros.includes(v)} onClick={() => guardar({ carros: CARROS.filter((x) => alternar(c.carros, v).includes(x)) })}>{v}</Chip>)}</div></div>
          <div role="group" aria-label={`Llamados de ${nombre}`} className="flex flex-col gap-1.5"><span className="text-[13px] font-semibold text-tinta2">Tipo de llamado</span>
            <div className="flex flex-wrap gap-2">
              <Chip className="h-11" aria-pressed={todos} activo={todos} onClick={() => { const extra = c.llamados.filter((x) => !(LLAMADOS as readonly string[]).includes(x)); guardar({ llamados: todos ? extra : [...LLAMADOS, ...extra] }); }}>Todos</Chip>
              {opciones.map((x) => <Chip key={x} className="h-11" aria-pressed={c.llamados.includes(x)} activo={c.llamados.includes(x)} onClick={() => guardar({ llamados: alternar(c.llamados, x) })}>{x}</Chip>)}
            </div></div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); agregar(); }}>
            <Input value={otro} maxLength={30} aria-label="Otro tipo de llamado" placeholder="Agregar otro llamado" onChange={(e) => setOtro(e.target.value)} />
            <Button type="submit" variante="secundario" disabled={!otro.trim()} icono={<Plus size={17} strokeWidth={TRAZO} />}>Agregar</Button>
          </form>
        </div>
      )}
    </li>
  );
}

function AvisoPizarra({ actual, cambio }: { actual: string; cambio: () => void }) {
  const toast = useToast();
  const [texto, setTexto] = useState<string | null>(null);
  const m = useMutation({ mutationFn: (t: string) => api.pdPizarraAviso(t), onSuccess: () => { toast.ok('Aviso actualizado.'); setTexto(null); cambio(); }, onError: (e) => toast.error(e.message) });
  const t = texto ?? actual;
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); m.mutate(t.trim()); }}>
      <Field etiqueta="Aviso de la pizarra" htmlFor="pz-av" className="flex-1"><Input id="pz-av" value={t} maxLength={120} placeholder="Ej.: Mantener orden y limpieza" onChange={(e) => setTexto(e.target.value)} /></Field>
      <Button type="submit" variante="secundario" disabled={t.trim() === actual} cargando={m.isPending}>Guardar</Button>
    </form>
  );
}

/** Dirección y PIN del televisor de la entrada. */
function DatosTv() {
  const toast = useToast();
  const confirmar = useConfirmar();
  const qc = useQueryClient();
  const [giro, setGiro] = useState<'0' | '90' | '270'>('0');
  const [pin, setPin] = useState('');
  const q = useQuery({ queryKey: ['pizarra-pin'], queryFn: () => api.pdPizarraPin() });
  const m = useMutation({ mutationFn: () => api.pdPizarraPin(pin), onSuccess: (c) => { qc.setQueryData(['pizarra-pin'], c); setPin(''); toast.ok('PIN cambiado.'); }, onError: (e) => toast.error(e.message) });
  if (q.isError) return <ErrorState titulo="No pudimos obtener el PIN" error={q.error} onReintentar={() => void q.refetch()} />;
  if (q.isPending) return <ListaSkeleton filas={2} />;
  const url = `${location.origin}${import.meta.env.BASE_URL}#/pizarra-tv${giro === '0' ? '' : `?giro=${giro}`}`;
  return (
    <div className="flex flex-col gap-4">
      <p>Abre esta dirección en el navegador del televisor y escribe el PIN. Ese equipo lo recuerda y ahí cada voluntario se anota con su usuario y contraseña.</p>
      <Field etiqueta="Dirección" htmlFor="pz-url"><Input id="pz-url" readOnly value={url} onFocus={(e) => e.target.select()} /></Field>
      <div className="flex flex-col gap-1.5"><span className="text-[13px] font-semibold text-tinta2">Si la imagen sale acostada, gírala</span>
        <Segmented etiqueta="Giro de la imagen" valor={giro} onCambio={setGiro} className="[&>button]:h-11" opciones={[{ valor: '0', texto: 'Sin girar' }, { valor: '90', texto: 'A la derecha' }, { valor: '270', texto: 'A la izquierda' }]} /></div>
      <div className="flex flex-wrap gap-2">
        <Button icono={<Copy size={17} strokeWidth={TRAZO} />} onClick={() => void navigator.clipboard.writeText(url).then(() => toast.ok('Dirección copiada.'), () => toast.error('No se pudo copiar. Selecciona el texto.'))}>Copiar</Button>
        <a href={url} target="_blank" rel="noreferrer" className="flex h-[46px] items-center gap-2 rounded-[10px] border border-linea bg-surf px-4 font-semibold text-inherit no-underline hover:bg-surf2"><MonitorPlay size={17} strokeWidth={TRAZO} />Abrir</a>
      </div>
      <Card className="flex flex-col gap-3">
        <p>PIN actual: <b className="tabular-nums">{q.data ?? 'sin definir'}</b></p>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void confirmar({ titulo: '¿Cambiar el PIN?', texto: 'El televisor volverá a pedirlo.', accion: 'Cambiar PIN' }).then((ok) => { if (ok) m.mutate(); }); }}>
          <Field etiqueta="PIN nuevo (4 a 8 números)" htmlFor="pz-pin-n" className="flex-1"><Input id="pz-pin-n" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></Field>
          <Button type="submit" variante="secundario" disabled={pin.length < 4} cargando={m.isPending}>Cambiar</Button>
        </form>
      </Card>
    </div>
  );
}
