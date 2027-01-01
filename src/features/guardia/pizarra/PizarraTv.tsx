import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@/api';
import { ErrorApi } from '@/api';
import { Button, Field, Input, Spinner } from '@/components/ui';
import { Escudo } from '@/illustrations';
import { horaActual } from '@/lib/fechas';
import { alCambiarVersion, hayVersionNueva, recargarNueva } from '@/lib/version';
import { campoSecreto, Identificarse } from './Identidad';
import { Tablero } from './Tablero';

const CADA_MS = 15_000, ENTRE_RECARGAS_MS = 15 * 60_000, SIN_USO_MS = 60_000, AVISO_MS = 5000;
const GUARDADO = 'pz-tv-codigo';
const leerCodigo = () => { try { return localStorage.getItem(GUARDADO); } catch { return null; } };
const guardarCodigo = (c: string | null) => { try { if (c) localStorage.setItem(GUARDADO, c); else localStorage.removeItem(GUARDADO); } catch { /* sin almacenamiento: se pedirá el PIN al recargar */ } };
/** La pantalla queda encendida semanas: toma sola la versión nueva, sin entrar en un ciclo si no lo logra. */
function recargarSola() {
  try {
    if (Date.now() - Number(localStorage.getItem('pz-tv-recarga') || 0) < ENTRE_RECARGAS_MS) return;
    localStorage.setItem('pz-tv-recarga', String(Date.now()));
  } catch { return; }
  void recargarNueva();
}

/**
 * Televisor de la entrada, sin la cuenta de nadie: se abre con el PIN (una vez por equipo) y cada voluntario se anota
 * tocando una cama e identificándose. `?giro=90|270` si la imagen sale acostada.
 */
export default function PizarraTv() {
  const deEnlace = useParams().codigo;
  const giro = useSearchParams()[0].get('giro');
  const [codigo, setCodigo] = useState(() => deEnlace ?? leerCodigo());
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { document.title = 'Pizarra de guardia'; }, []);
  const ref = useRef<HTMLElement>(null);
  const [pantalla, setPantalla] = useState({ an: 0, al: 0 });
  // Medida real de lo visible: en Android, las unidades de CSS incluyen la barra del navegador y cortaban la pizarra.
  useLayoutEffect(() => {
    const medir = () => { const n = ref.current; if (n) setPantalla({ an: n.clientWidth, al: n.clientHeight }); };
    medir(); const o = new ResizeObserver(medir); o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  const girada = giro === '90' || giro === '270';
  const an = girada ? pantalla.al : pantalla.an, al = girada ? pantalla.an : pantalla.al;
  return (
    <main ref={ref} className="pzb-tv">
      {an > 0 && (
        <div className="pzb-area" style={{ width: an, height: al, transform: `translate(-50%, -50%)${girada ? ` rotate(${giro}deg)` : ''}` }}>
          <Area.Provider value={{ an, al }}>
            {codigo
              ? <Pantalla codigo={codigo} alVencer={(m) => { guardarCodigo(null); setCodigo(null); setAviso(m); }} />
              : <Pin aviso={aviso} alEntrar={(c) => { guardarCodigo(c); setCodigo(c); }} />}
          </Area.Provider>
        </div>
      )}
    </main>
  );
}

/** Espacio disponible, ya girado. */
const Area = createContext({ an: 0, al: 0 });
/** Las ventanas crecen en pantallas grandes, para leerlas de pie. */
const useAumento = () => { const { an, al } = useContext(Area); return Math.min(1.35, Math.max(1, Math.min(an / 600, al / 1100))); };

/** Dibuja el tablero a 1080 de ancho y lo escala para que quepa completo; si sobra alto, reparte el espacio. */
function Ajustado({ children }: { children: ReactNode }) {
  const { an, al } = useContext(Area);
  const ref = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(1800);
  useLayoutEffect(() => {
    const hoja = ref.current?.querySelector<HTMLElement>('.pzb-hoja'); if (!hoja) return;
    const medir = () => {
      const e = getComputedStyle(hoja), hijos = [...hoja.children] as HTMLElement[];
      setNatural(Math.ceil(hijos.reduce((t, h) => t + h.offsetHeight, 0) + parseFloat(e.rowGap) * (hijos.length - 1) + parseFloat(e.paddingTop) + parseFloat(e.paddingBottom)));
    };
    medir(); const o = new ResizeObserver(medir); [...hoja.children].forEach((h) => o.observe(h));
    return () => o.disconnect();
  }, []);
  const escala = Math.min(an / 1080, al / natural);
  return <div ref={ref} className="pzb-marco [&_.pzb-hoja]:min-h-(--alto)" style={{ transform: `translateX(-50%) scale(${escala})`, ['--alto' as string]: `${al / escala}px` }}>{children}</div>;
}

function Pin({ aviso, alEntrar }: { aviso: string | null; alEntrar: (codigo: string) => void }) {
  const zoom = useAumento();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(aviso);
  const m = useMutation({
    mutationFn: () => api.pdPizarraTvEntrar(pin),
    onSuccess: (r) => { if (r.error !== undefined) { setError(r.error); setPin(''); } else alEntrar(r.codigo); },
    onError: (e) => setError(e.message),
  });
  const enviar = (e: FormEvent) => { e.preventDefault(); if (m.isPending) return; if (!pin) return setError('Escribe el PIN.'); setError(null); m.mutate(); };
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] place-items-center bg-gradient-to-br from-azul-900 to-azul-700">
      <form onSubmit={enviar} noValidate autoComplete="off" style={{ zoom }} className="pzb-ventana flex flex-col gap-4">
        <div className="flex items-center gap-3"><Escudo tam={56} /><div><h1 className="titulo text-[24px] leading-tight">Pizarra de guardia</h1><p className="text-tinta2">2ª Compañía · Germania</p></div></div>
        <Field etiqueta="PIN" htmlFor="pz-pin"><Input id="pz-pin" autoFocus inputMode="numeric" maxLength={8} {...campoSecreto} value={pin} invalido={!!error} className="text-center text-[24px] tracking-[0.4em]" onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(null); }} /></Field>
        {error && <p role="alert" className="font-medium text-peligro">{error}</p>}
        <Button type="submit" bloque cargando={m.isPending}>Entrar</Button>
      </form>
    </div>
  );
}

function Pantalla({ codigo, alVencer }: { codigo: string; alVencer: (motivo: string) => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pizarra-tv', codigo], queryFn: () => api.pdPizarraTv(codigo), refetchInterval: api.ES_MOCK ? 1500 : CADA_MS, refetchIntervalInBackground: true, staleTime: 0 });
  const actualizar = () => void qc.invalidateQueries({ queryKey: ['pizarra-tv'] });
  const [cama, setCama] = useState<number | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [nueva, setNueva] = useState(hayVersionNueva);
  useEffect(() => api.escucharPizarra(() => void qc.invalidateQueries({ queryKey: ['pizarra-tv'] })), [qc]);
  // El servidor no reconoce el código (cambió el PIN): se pide de nuevo. Un corte de red no cuenta.
  const vencido = q.error instanceof ErrorApi && (q.error.code === 'P0001' || q.error.code === '22P02');
  useEffect(() => { if (vencido) alVencer('Escribe el PIN de la pizarra.'); }, [vencido]); // eslint-disable-line
  // Nunca se recarga mientras alguien se está anotando.
  useEffect(() => alCambiarVersion(() => setNueva(true)), []);
  useEffect(() => { if (nueva && cama === null) recargarSola(); }, [nueva, cama]);
  useEffect(() => { if (!listo) return; const t = setTimeout(() => setListo(null), AVISO_MS); return () => clearTimeout(t); }, [listo]);
  useEffect(() => {
    // Que la pantalla no se apague, en los equipos que lo permiten.
    let bloqueo: WakeLockSentinel | undefined, fuera = false;
    const pedir = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').then((b) => { if (fuera) void b.release(); else bloqueo = b; }).catch(() => {}); };
    pedir(); document.addEventListener('visibilitychange', pedir);
    return () => { fuera = true; document.removeEventListener('visibilitychange', pedir); void bloqueo?.release(); };
  }, []);
  if (!q.data) return <div className="grid h-full place-items-center p-8 text-center text-[24px] text-[#111418]">{q.isError ? <p>{q.error.message}</p> : <Spinner />}</div>;
  return (
    <>
      <div {...(cama !== null ? { inert: '' } : {})}><Ajustado><Tablero p={q.data} onCama={(n) => { setListo(null); setCama(n); }} /></Ajustado></div>
      {q.isError && <p role="status" className="absolute inset-x-0 top-0 bg-[#b31919] py-1 text-center text-[18px] font-semibold text-white">Sin conexión. Última actualización: {horaActual(new Date(q.dataUpdatedAt))}</p>}
      {listo && <p role="status" className="pzb-listo">{listo}</p>}
      {cama !== null && (
        <Ventana alCerrar={() => setCama(null)}>
          <Identificarse key={cama} cama={cama} p={q.data} codigo={codigo} alCancelar={() => setCama(null)} alFallar={actualizar}
            alListo={(t) => { setCama(null); setListo(t); api.avisarPizarra(); actualizar(); }} />
        </Ventana>
      )}
    </>
  );
}

/** Se cierra con Escape, tocando fuera o tras un minuto sin uso, para no dejar a la vista lo que alguien alcanzó a escribir. */
function Ventana({ alCerrar, children }: { alCerrar: () => void; children: ReactNode }) {
  const zoom = useAumento();
  useEffect(() => {
    let t = setTimeout(alCerrar, SIN_USO_MS);
    const uso = (e: Event) => { clearTimeout(t); if ((e as KeyboardEvent).key === 'Escape') alCerrar(); else t = setTimeout(alCerrar, SIN_USO_MS); };
    window.addEventListener('keydown', uso); window.addEventListener('pointerdown', uso);
    return () => { clearTimeout(t); window.removeEventListener('keydown', uso); window.removeEventListener('pointerdown', uso); };
  }, []); // eslint-disable-line
  return <div className="pzb-velo" onPointerDown={(e) => { if (e.target === e.currentTarget) alCerrar(); }}><div role="dialog" aria-modal="true" aria-labelledby="pz-titulo" style={{ zoom }} className="pzb-ventana">{children}</div></div>;
}
