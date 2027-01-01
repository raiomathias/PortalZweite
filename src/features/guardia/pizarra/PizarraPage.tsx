import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Copy, MonitorPlay, Plus, RefreshCw } from 'lucide-react';
import * as api from '@/api';
import type { CamaPizarra, PersonaTurno, Pizarra } from '@/api/types';
import { useSesion } from '@/auth/sesion';
import { Pagina, Titulo } from '@/components/layout/Pagina';
import { Aviso, Badge, Button, Card, Chip, ErrorState, Field, Input, ListaSkeleton, Segmented, Select, Sheet, TRAZO, useConfirmar, useToast } from '@/components/ui';
import { fFecha, fFechaDia } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { useEsEscritorio } from '@/lib/hooks';
import { asignado, CARROS, LLAMADOS, nombreApellido, piezaDeCama, PIEZAS_PIZARRA, saleATodo, textoEstado, textoLlamados } from '@/lib/pizarra';
import { PestanasGuardia } from '../GuardiaPage';
import { Tablero } from './Tablero';

const CLAVE = ['pizarra'] as const;

export default function PizarraPage() {
  const qc = useQueryClient();
  const esc = useEsEscritorio();
  const { puedeMenuAdmin } = useSesion();
  const q = useQuery({ queryKey: CLAVE, queryFn: api.pdPizarra, refetchInterval: 20_000, staleTime: 0 });
  const actualizar = () => void qc.invalidateQueries({ queryKey: CLAVE });
  useEffect(() => api.escucharPizarra(() => void qc.invalidateQueries({ queryKey: CLAVE })), [qc]);
  const cambio = () => { api.avisarPizarra(); actualizar(); void qc.invalidateQueries({ queryKey: ['pizarra-noche'] }); };
  const [vista, setVista] = useState<'camas' | 'salidas'>('camas');
  const [cama, setCama] = useState<number | null>(null);
  const [tv, setTv] = useState(false);
  const p = q.data;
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
            {asignando ? <Salidas p={p} cambio={cambio} /> : <Camas p={p} onCama={setCama} />}
            {esc && <div className="overflow-hidden rounded-[14px] border border-linea"><Tablero p={p} onCama={setCama} /></div>}
          </div>
        </>
      )}
      <Sheet abierto={cama !== null} onCerrar={() => setCama(null)} titulo={cama !== null && p?.camas.some((c) => c.cama === cama) ? `Eliminarme de la cama ${cama}` : `Anotarme en la cama ${cama ?? ''}`}>
        {cama !== null && p && <Identificarse key={cama} cama={cama} p={p} alListo={() => { setCama(null); cambio(); }} alFallar={actualizar} />}
      </Sheet>
      <Sheet abierto={tv} onCerrar={() => setTv(false)} titulo="Pizarra en el televisor">{tv && <EnlaceTv />}</Sheet>
    </Pagina>
  );
}

function Camas({ p, onCama }: { p: Pizarra; onCama: (n: number) => void }) {
  const n = 11 - p.camas.length;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p role="status" className="text-tinta2"><b className="text-tinta">{n === 0 ? 'No quedan camas libres.' : `${plural(n, 'cama libre', 'camas libres')} de 11.`}</b> Toca una cama para anotarte con tu usuario y contraseña.</p>
      {PIEZAS_PIZARRA.map(({ pieza, camas }) => (
        <section key={pieza} aria-labelledby={`pz-${pieza}`} className="flex flex-col gap-2">
          <h3 id={`pz-${pieza}`} className="eyebrow">Pieza {pieza}</h3>
          <ul className="overflow-hidden rounded-[14px] border border-linea bg-surf">
            {camas.map((k) => {
              const c = p.camas.find((x) => x.cama === k);
              return (
                <li key={k} className="flex min-h-[60px] items-center gap-3 border-b border-linea py-2 pr-2 pl-3.5 last:border-b-0">
                  <div className="min-w-0 flex-1 leading-tight">
                    <b>Cama {k}</b>
                    {c ? <span className="block text-[13px] text-tinta2">{nombreApellido(c.nombre, c.clave, p.turno.personas)} · {c.clave} · {textoEstado(c, p.turno.personas)}{c.noche !== p.fecha && ` · desde el ${fFecha(c.noche)}`}</span> : <span className="block text-[13px] font-medium text-exito">Libre</span>}
                  </div>
                  <Button variante={c ? 'fantasma' : 'primario'} tam="sm" className="h-11" onClick={() => onCama(k)} aria-label={c ? `Eliminarme de la cama ${k}` : `Elegir cama ${k}`}>{c ? 'Eliminarme' : 'Elegir'}</Button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Usuario y contraseña de quien se anota o se elimina: puede ser otra persona que la de la sesión abierta. */
function Identificarse({ cama, p, alListo, alFallar }: { cama: number; p: Pizarra; alListo: () => void; alFallar: () => void }) {
  const toast = useToast();
  const yo = useSesion().sesion?.usuario ?? '';
  const [ocupa] = useState(() => p.camas.find((c) => c.cama === cama));
  const [usuario, setUsuario] = useState(ocupa?.clave ?? yo);
  const [contrasena, setContrasena] = useState('');
  const [falta, setFalta] = useState<{ nombre: string; reemplazables: PersonaTurno[] } | null>(null);
  const [tipo, setTipo] = useState<'apoyo' | 'reemplazo'>('apoyo');
  const [reemplaza, setReemplaza] = useState('');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: async () => {
      const u = usuario.trim();
      if (ocupa) { await api.pdPizarraSalir(u, contrasena, cama); return `Listo: la cama ${cama} quedó libre.`; }
      const r = await api.pdPizarraAnotar(u, contrasena, cama, falta ? tipo : null, falta && tipo === 'reemplazo' ? reemplaza : null);
      if (r.falta_tipo) { setFalta(r); return null; }
      return `${nombreApellido(r.nombre, u, p.turno.personas)} ${r.cambio ? 'se cambió a' : 'quedó en'} la cama ${cama}.`;
    },
    onSuccess: (texto) => { if (texto) { toast.ok(texto); alListo(); } },
    onError: (e) => { setError(e.message); alFallar(); },
  });
  const enviar = (e: FormEvent) => {
    e.preventDefault(); if (m.isPending) return;
    setError(null);
    if (!usuario.trim() || !contrasena) return setError('Escribe tu usuario y tu contraseña.');
    if (falta && tipo === 'reemplazo' && !reemplaza) return setError('Elige a quién reemplazas.');
    m.mutate();
  };
  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      {falta ? (
        <>
          <p>Hola, {nombreApellido(falta.nombre)}. No estás en la Orden del Día de esta noche. ¿Cómo vienes?</p>
          <Segmented etiqueta="Cómo vienes" valor={tipo} onCambio={(t) => { setTipo(t); setError(null); }} className="[&>button]:h-11" opciones={[{ valor: 'apoyo', texto: 'Apoyo' }, { valor: 'reemplazo', texto: 'Reemplazo' }]} />
          {tipo === 'reemplazo' && (falta.reemplazables.length
            ? <Field etiqueta="¿A quién reemplazas?" htmlFor="pz-re"><Select id="pz-re" value={reemplaza} onChange={(e) => { setReemplaza(e.target.value); setError(null); }}><option value="">Elige a una persona</option>{falta.reemplazables.map((x) => <option key={x.clave} value={x.clave!}>{x.nombre}</option>)}</Select></Field>
            : <p className="text-tinta2">Todos los de la Orden del Día ya están anotados o tienen reemplazo.</p>)}
        </>
      ) : (
        <>
          <p className="text-tinta2">{ocupa ? `La ocupa ${nombreApellido(ocupa.nombre, ocupa.clave, p.turno.personas)}. Solo esa persona puede eliminarse.` : `Pieza ${piezaDeCama(cama)}. Quedas anotado con tu nombre y clave radial.`}</p>
          <Field etiqueta="Usuario" htmlFor="pz-us"><Input id="pz-us" value={usuario} autoComplete="username" autoCapitalize="none" onChange={(e) => setUsuario(e.target.value)} /></Field>
          <Field etiqueta="Contraseña" htmlFor="pz-co"><Input id="pz-co" type="password" value={contrasena} autoComplete="current-password" invalido={!!error} onChange={(e) => setContrasena(e.target.value)} /></Field>
        </>
      )}
      {error && <p role="alert" className="font-medium text-peligro">{error}</p>}
      <Button type="submit" bloque variante={ocupa ? 'peligro' : 'primario'} cargando={m.isPending}>{ocupa ? 'Eliminarme' : 'Anotarme'}</Button>
    </form>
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

function EnlaceTv() {
  const toast = useToast();
  const confirmar = useConfirmar();
  const qc = useQueryClient();
  const [giro, setGiro] = useState<'0' | '90' | '270'>('0');
  const q = useQuery({ queryKey: ['pizarra-enlace'], queryFn: () => api.pdPizarraEnlaceTv() });
  const nuevo = useMutation({ mutationFn: () => api.pdPizarraEnlaceTv(true), onSuccess: (c) => { qc.setQueryData(['pizarra-enlace'], c); toast.ok('Enlace nuevo. Ábrelo en el televisor.'); }, onError: (e) => toast.error(e.message) });
  if (q.isError) return <ErrorState titulo="No pudimos obtener el enlace" error={q.error} onReintentar={() => void q.refetch()} />;
  if (!q.data) return <ListaSkeleton filas={2} />;
  const url = `${location.origin}${import.meta.env.BASE_URL}#/pizarra-tv/${q.data}${giro === '0' ? '' : `?giro=${giro}`}`;
  return (
    <div className="flex flex-col gap-4">
      <p>Abre este enlace una vez en el navegador del televisor y déjalo en pantalla completa. Se actualiza solo y no necesita la cuenta de nadie.</p>
      <Field etiqueta="Enlace" htmlFor="pz-url"><Input id="pz-url" readOnly value={url} onFocus={(e) => e.target.select()} /></Field>
      <div className="flex flex-col gap-1.5"><span className="text-[13px] font-semibold text-tinta2">Si la imagen sale acostada, gírala</span>
        <Segmented etiqueta="Giro de la imagen" valor={giro} onCambio={setGiro} className="[&>button]:h-11" opciones={[{ valor: '0', texto: 'Sin girar' }, { valor: '90', texto: 'A la derecha' }, { valor: '270', texto: 'A la izquierda' }]} /></div>
      <div className="flex flex-wrap gap-2">
        <Button icono={<Copy size={17} strokeWidth={TRAZO} />} onClick={() => void navigator.clipboard.writeText(url).then(() => toast.ok('Enlace copiado.'), () => toast.error('No se pudo copiar. Selecciona el texto del enlace.'))}>Copiar enlace</Button>
        <a href={url} target="_blank" rel="noreferrer" className="flex h-[46px] items-center gap-2 rounded-[10px] border border-linea bg-surf px-4 font-semibold text-inherit no-underline hover:bg-surf2"><MonitorPlay size={17} strokeWidth={TRAZO} />Abrir</a>
      </div>
      <Card className="flex flex-col gap-2 text-[13.5px] text-tinta2"><p>Quien tenga el enlace puede ver la pizarra, pero no cambiarla. Si se filtra, crea otro: el anterior deja de funcionar.</p>
        <Button variante="fantasma" tam="sm" className="h-11 self-start" cargando={nuevo.isPending} icono={<RefreshCw size={16} strokeWidth={TRAZO} />}
          onClick={() => void confirmar({ titulo: '¿Crear un enlace nuevo?', texto: 'El televisor dejará de mostrar la pizarra hasta que abras ahí el enlace nuevo.', accion: 'Crear enlace', destructivo: true }).then((ok) => { if (ok) nuevo.mutate(); })}>Crear enlace nuevo</Button></Card>
    </div>
  );
}
