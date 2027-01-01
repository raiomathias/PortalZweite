import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as api from '@/api';
import type { PersonaTurno, Pizarra } from '@/api/types';
import { Button, Field, Input, Segmented } from '@/components/ui';
import { cn } from '@/lib/formato';
import { nombreApellido, piezaDeCama } from '@/lib/pizarra';

export interface FaltaTipo { nombre: string; reemplazables: PersonaTurno[] }
export type Como = { tipo: 'apoyo' | 'reemplazo'; reemplaza: string };
export const comoInicial: Como = { tipo: 'apoyo', reemplaza: '' };
export const faltaReemplazo = (c: Como) => (c.tipo === 'reemplazo' && !c.reemplaza ? 'Elige a quién reemplazas.' : null);

/** Quien no está en la Orden del Día dice si viene de apoyo o a reemplazar a alguien. */
export function ComoVienes({ falta, como, onCambio }: { falta: FaltaTipo; como: Como; onCambio: (c: Como) => void }) {
  return (
    <>
      <p>Hola, {nombreApellido(falta.nombre)}. No estás en la Orden del Día de esta noche. ¿Cómo vienes?</p>
      <Segmented etiqueta="Cómo vienes" valor={como.tipo} onCambio={(tipo) => onCambio({ ...como, tipo })} className="[&>button]:h-11" opciones={[{ valor: 'apoyo', texto: 'Apoyo' }, { valor: 'reemplazo', texto: 'Reemplazo' }]} />
      {como.tipo === 'reemplazo' && (falta.reemplazables.length
        ? (
          <div className="flex flex-col gap-[5px]">
            <p id="pz-re" className="text-[13px] font-semibold text-tinta2">¿A quién reemplazas?</p>
            <div role="radiogroup" aria-labelledby="pz-re" className="overflow-hidden rounded-[14px] border border-linea bg-surf">
              {falta.reemplazables.map((x) => {
                const on = como.reemplaza === x.clave;
                return (
                  <button key={x.clave} type="button" role="radio" aria-checked={on} onClick={() => onCambio({ ...como, reemplaza: x.clave! })} className={cn('flex min-h-11 w-full items-center gap-3 border-b border-linea px-3 py-1.5 text-left last:border-b-0', on ? 'bg-pri-soft font-semibold text-pri-ink' : 'hover:bg-surf2')}>
                    <span aria-hidden className={cn('grid size-5 shrink-0 place-items-center rounded-full border-2', on ? 'border-boton' : 'border-tinta3')}>{on && <span className="size-2.5 rounded-full bg-boton" />}</span>
                    <span className="min-w-0 flex-1">{x.nombre}</span><span className="text-[13px] font-normal text-tinta2 tabular-nums">{x.clave}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )
        : <p className="text-tinta2">Todos los de la Orden del Día ya están anotados o tienen reemplazo.</p>)}
    </>
  );
}

/** Oculta lo escrito sin ser un campo «password»: así el navegador del televisor no ofrece guardar contraseñas. */
const OCULTO = typeof CSS !== 'undefined' && CSS.supports('-webkit-text-security', 'disc');
export const campoSecreto = { type: OCULTO ? 'text' : 'password', autoComplete: 'off', spellCheck: false, autoCapitalize: 'none', autoCorrect: 'off', style: { WebkitTextSecurity: 'disc' } as React.CSSProperties } as const;

/** Televisor de la entrada, sin sesión: usuario y contraseña para anotarse o eliminarse. */
export function Identificarse({ cama, p, codigo, alListo, alFallar, alCancelar }: { cama: number; p: Pizarra; codigo: string; alListo: (texto: string) => void; alFallar: () => void; alCancelar: () => void }) {
  const [ocupa] = useState(() => p.camas.find((c) => c.cama === cama));
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [falta, setFalta] = useState<FaltaTipo | null>(null);
  const [como, setComo] = useState(comoInicial);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: async () => {
      const u = usuario.trim(), tv = { codigo, usuario: u, contrasena };
      if (ocupa) { await api.pdPizarraSalir(cama, tv); return `La cama ${cama} quedó libre.`; }
      const r = await api.pdPizarraAnotar(cama, falta ? como.tipo : null, falta && como.tipo === 'reemplazo' ? como.reemplaza : null, tv);
      if (r.falta_tipo) { setFalta(r); return null; }
      return `${nombreApellido(r.nombre, u, p.turno.personas)} ${r.cambio ? 'se cambió a' : 'quedó en'} la cama ${cama}.`;
    },
    onSuccess: (texto) => { if (texto) alListo(texto); },
    onError: (e) => { setError(e.message); alFallar(); },
  });
  const enviar = (e: FormEvent) => {
    e.preventDefault(); if (m.isPending) return;
    const mal = !usuario.trim() || !contrasena ? 'Escribe tu usuario y tu contraseña.' : falta && faltaReemplazo(como);
    setError(mal || null);
    if (!mal) m.mutate();
  };
  return (
    <form onSubmit={enviar} noValidate autoComplete="off" className="flex flex-col gap-4">
      <h2 id="pz-titulo" className="titulo text-[24px] leading-tight">{ocupa ? `Eliminarme de la cama ${cama}` : `Anotarme en la cama ${cama}`}</h2>
      {falta ? <ComoVienes falta={falta} como={como} onCambio={(c) => { setComo(c); setError(null); }} /> : (
        <>
          <p className="text-tinta2">{ocupa ? `La ocupa ${nombreApellido(ocupa.nombre, ocupa.clave, p.turno.personas)}. Solo esa persona puede eliminarse.` : `Pieza ${piezaDeCama(cama)}. Entra con tu cuenta del portal.`}</p>
          <Field etiqueta="Usuario" htmlFor="pz-us"><Input id="pz-us" autoFocus value={usuario} autoComplete="off" autoCapitalize="none" onChange={(e) => setUsuario(e.target.value)} /></Field>
          <Field etiqueta="Contraseña" htmlFor="pz-co"><Input id="pz-co" {...campoSecreto} value={contrasena} invalido={!!error} onChange={(e) => setContrasena(e.target.value)} /></Field>
        </>
      )}
      {error && <p role="alert" className="font-medium text-peligro">{error}</p>}
      <div className="flex gap-2 [&>button]:flex-1">
        <Button variante="secundario" onClick={alCancelar}>Cancelar</Button>
        <Button type="submit" variante={ocupa ? 'peligro' : 'primario'} cargando={m.isPending}>{ocupa ? 'Eliminarme' : 'Anotarme'}</Button>
      </div>
    </form>
  );
}
