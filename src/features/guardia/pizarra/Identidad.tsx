import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as api from '@/api';
import type { PersonaTurno, Pizarra } from '@/api/types';
import { Button, Field, Input, Segmented, Select } from '@/components/ui';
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
        ? <Field etiqueta="¿A quién reemplazas?" htmlFor="pz-re"><Select id="pz-re" value={como.reemplaza} onChange={(e) => onCambio({ ...como, reemplaza: e.target.value })}><option value="">Elige a una persona</option>{falta.reemplazables.map((x) => <option key={x.clave} value={x.clave!}>{x.nombre}</option>)}</Select></Field>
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
