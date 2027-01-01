import { useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import * as api from '@/api';
import type { AsignacionCargo, Cargo, CargosDatos, Persona } from '@/api/types';
import { Aviso, Button, Card, FechaInput, Field, HoraInput, PersonaPicker, Select, Sheet, TRAZO, useToast } from '@/components/ui';
import { estadoTramo, fFechaCargo, titularEn, type TramoCargo } from '@/lib/cargos';
import { diasEntre, esHora, fFecha, horaActual, sumarDias } from '@/lib/fechas';
import { cn, plural } from '@/lib/formato';
import { msgError } from './comunes';

type Decision = '' | 'mantiene' | 'cambia' | 'vacante';
interface Fila { decision: Decision; persona: Persona | null }
interface Props { datos: CargosDatos; tramos: TramoCargo[]; hoy: string; nombreDe: (u: string, n?: string | null) => string }

const estado = (a: AsignacionCargo) => estadoTramo({ desde: a.desde, hasta: a.hasta, desdeHora: a.desde_hora, hastaHora: a.hasta_hora });

/** Mismo día N años después, menos un día: 01-01-2027 → 31-12-2028. */
const finDe = (desde: string, anios = 2) => sumarDias(`${Number(desde.slice(0, 4)) + anios}${desde.slice(4) === '-02-29' ? '-03-01' : desde.slice(4)}`, -1);

/** Inicio propuesto: lo ya preparado; si no, el día después del último «hasta» vigente; si no, el próximo 1 de enero. */
function inicioPropuesto(asignaciones: AsignacionCargo[], hoy: string): string {
  const futuras = asignaciones.filter((a) => estado(a) === 'proximo').map((a) => a.desde).sort();
  if (futuras.length) return futuras[0];
  const fines = asignaciones.filter((a) => estado(a) === 'vigente' && a.hasta).map((a) => a.hasta!).sort();
  return fines.length ? sumarDias(fines[fines.length - 1], 1) : `${Number(hoy.slice(0, 4)) + 1}-01-01`;
}

/** Deja preparado el próximo período: en cada cargo, quién se mantiene, quién asume o si queda vacante. */
export function HojaPeriodo({ abierto, onCerrar, onGuardado, datos, tramos, hoy, nombreDe, personas }: Props & { abierto: boolean; onCerrar: () => void; onGuardado: () => Promise<unknown>; personas: Persona[] }) {
  const toast = useToast();
  const [desde, setDesde] = useState('');
  const [hora, setHora] = useState('00:00');
  const [hasta, setHasta] = useState('');
  const [filas, setFilas] = useState<Record<string, Fila>>({});
  const [ocupado, setOcupado] = useState(false);
  const preparadas = datos.asignaciones.filter((a) => estado(a) === 'proximo');
  const titular = (c: Cargo) => titularEn(tramos, c.clave);
  const persona = (u: string, n?: string | null): Persona => personas.find((p) => p.clave === u) ?? { clave: u, nombre: nombreDe(u, n) };

  useEffect(() => {
    if (!abierto) return;
    const d = inicioPropuesto(datos.asignaciones, hoy);
    const previa = preparadas.find((a) => a.desde === d);
    setDesde(d); setHora(previa?.desde_hora || '00:00'); setHasta(previa ? previa.hasta ?? '' : finDe(d));
    setFilas(Object.fromEntries(datos.cargos.map((c): [string, Fila] => {
      const t = titular(c), a = preparadas.filter((x) => x.cargo === c.clave).sort((x, y) => x.desde.localeCompare(y.desde))[0];
      if (a) return [c.clave, a.usuario === t ? { decision: 'mantiene', persona: null } : { decision: 'cambia', persona: persona(a.usuario, a.nombre) }];
      // Los operativos se eligen uno por uno para no prolongar a nadie por descuido.
      return [c.clave, { decision: c.categoria === 'administrativo' && t ? 'mantiene' : '', persona: null }];
    })));
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (c: string, f: Partial<Fila>) => setFilas((x) => ({ ...x, [c]: { ...x[c], ...f } }));
  const cuenta = (d: Decision) => datos.cargos.filter((c) => (filas[c.clave]?.decision ?? '') === d).length;
  const pendientes = cuenta('');
  // Una persona en dos cargos a la vez es posible, pero suele ser un error.
  const repetidas = useMemo(() => {
    const m = new Map<string, string[]>();
    datos.cargos.forEach((c) => { const f = filas[c.clave]; const u = f?.decision === 'mantiene' ? titularEn(tramos, c.clave) : f?.decision === 'cambia' ? f.persona?.clave : null; if (u) m.set(u, [...(m.get(u) ?? []), c.nombre]); });
    return Array.from(m.entries()).filter(([, l]) => l.length > 1);
  }, [filas, datos, tramos]);

  const conHora = !!hora && hora !== '00:00';
  const yaRige = desde === hoy && conHora && hora <= horaActual();

  const guardar = async () => {
    if (!desde || desde < hoy) { toast.error('El período debe empezar hoy o después.'); return; }
    if (hora && !esHora(hora)) { toast.error('Escribe la hora como HH:MM (24 horas).'); return; }
    if (desde === hoy && (!hora || hora === '00:00')) { toast.error('Para un cambio de hoy, indica la hora.'); return; }
    if (hasta && hasta < desde) { toast.error('«Hasta» no puede ser anterior a «Desde».'); return; }
    const sinPersona = datos.cargos.find((c) => filas[c.clave]?.decision === 'cambia' && !filas[c.clave].persona);
    if (sinPersona) { toast.error(`Elige quién asume como ${sinPersona.nombre}.`); return; }
    const lista = datos.cargos.filter((c) => filas[c.clave]?.decision).map((c) => {
      const f = filas[c.clave];
      return { cargo: c.clave, usuario: f.decision === 'vacante' ? null : f.decision === 'mantiene' ? titular(c) : f.persona!.clave };
    });
    if (!lista.length) { toast.error('Define al menos un cargo.'); return; }
    setOcupado(true);
    try { await api.pdAdminPeriodoGuardar(desde, hasta || null, lista, hora); toast.ok(yaRige ? `Cambio guardado: rige desde hoy a las ${hora}.` : `Período preparado: entra en vigencia el ${fFecha(desde)} a las ${hora || '00:00'}.`); await onGuardado(); onCerrar(); }
    catch (e) { toast.error(msgError(e)); } finally { setOcupado(false); }
  };

  return (
    <Sheet abierto={abierto} onCerrar={() => { if (!ocupado) onCerrar(); }} ancho="lg" completa titulo="Próximo período" descripcion="Entra en vigencia solo, en la fecha y hora de inicio (hora de Chile). Sirve también para un cambio hecho hoy."
      pie={<><Button variante="secundario" disabled={ocupado} onClick={onCerrar}>Cancelar</Button><Button cargando={ocupado} onClick={() => void guardar()}>Guardar período</Button></>}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field etiqueta="Desde" htmlFor="pp-desde"><FechaInput id="pp-desde" value={desde} min={hoy} onChange={(v) => { if (v === desde) return; if (v && hasta === (desde ? finDe(desde) : '')) setHasta(finDe(v)); setDesde(v); }} /></Field>
        <Field etiqueta="Hora de inicio" htmlFor="pp-hora"><HoraInput id="pp-hora" value={hora} onChange={setHora} /></Field>
        <Field etiqueta="Hasta" htmlFor="pp-hasta" opcional><FechaInput id="pp-hasta" value={hasta} onChange={setHasta} /></Field>
      </div>
      {desde && (desde > hoy || conHora) && <p className="text-[12.5px] text-tinta2">En los cargos que definas, el titular actual sigue hasta el {conHora ? fFechaCargo(desde, hora) : fFecha(sumarDias(desde, -1))}.</p>}
      {preparadas.length > 0 && <Aviso tono="info">Ya hay un período preparado. Al guardar se reemplaza en los cargos que definas aquí.</Aviso>}
      <div className="flex flex-col gap-2.5">
        {datos.cargos.map((c) => {
          const f = filas[c.clave] ?? { decision: '', persona: null }, t = titular(c);
          return (
            <div key={c.clave} data-periodo={c.clave} className={cn('flex flex-col gap-2.5 rounded-[14px] border p-3', f.decision ? 'border-boton' : 'border-linea')}>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="titulo grid h-9 min-w-[46px] place-items-center rounded-[9px] bg-pri px-2 text-[16px] text-white">{c.clave}</span>
                <div className="min-w-0 flex-1 basis-[150px]"><b className="block font-medium">{c.nombre}</b><span className="text-[12.5px] text-tinta2">{t ? `Hoy: ${nombreDe(t)} (${t})` : 'Hoy sin titular'}</span></div>
                <div className="w-full sm:w-[190px]">
                  <Select aria-label={`Próximo período de ${c.nombre}`} value={f.decision} onChange={(e) => cambiar(c.clave, { decision: e.target.value as Decision })}>
                    <option value="">Por definir</option>
                    {t && <option value="mantiene">Se mantiene</option>}
                    <option value="cambia">{t ? 'Cambia a…' : 'Asume…'}</option>
                    <option value="vacante">Queda vacante</option>
                  </Select>
                </div>
              </div>
              {f.decision === 'cambia' && <PersonaPicker etiqueta={`Asume como ${c.nombre}`} valor={f.persona} onCambio={(p) => cambiar(c.clave, { persona: p })} personas={personas} max={3} />}
            </div>
          );
        })}
      </div>
      {repetidas.map(([u, l]) => <Aviso key={u} tono="aviso">{nombreDe(u)} quedaría en más de un cargo: {l.join(' y ')}.</Aviso>)}
      <p role="status" className="text-[13px] text-tinta2">{plural(cuenta('mantiene'), 'se mantiene', 'se mantienen')} · {plural(cuenta('cambia'), 'cambia', 'cambian')} · {plural(cuenta('vacante'), 'vacante', 'vacantes')}{pendientes > 0 && ` · ${pendientes} por definir (no se modifican)`}</p>
      <p className="text-xs text-tinta3">Los titulares operativos reciben solos los permisos de «Oficial» o «Ayudante», según su cargo, al empezar el período y los pierden al terminar. No hay que cambiar nada en Personal.</p>
    </Sheet>
  );
}

/** Quién tuvo, tiene y tendrá cada cargo. */
export function LineaTiempo({ datos, hoy, nombreDe }: Omit<Props, 'tramos'>) {
  const l = datos.asignaciones;
  if (!l.length) return null;
  const anio = (f: string) => Number(f.slice(0, 4));
  // Desde el año anterior al actual (lo más antiguo se ve en cada cargo) hasta el final de lo preparado.
  const a0 = Math.max(Math.min(...l.map((a) => anio(a.desde)), anio(hoy)), anio(hoy) - 1), a1 = Math.max(anio(hoy) + 1, ...l.map((a) => anio(a.hasta ?? a.desde)));
  const ini = `${a0}-01-01`, fin = `${a1 + 1}-01-01`, total = diasEntre(ini, fin);
  const x = (f: string) => Math.min(100, Math.max(0, (diasEntre(ini, f) / total) * 100));
  const anios = Array.from({ length: a1 - a0 + 1 }, (_, i) => a0 + i);
  return (
    <section aria-label="Línea de tiempo" className="flex flex-col gap-2.5">
      <h3 className="eyebrow">Línea de tiempo</h3>
      <Card className="overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="flex text-[12px] text-tinta2">
            <span className="w-[128px] shrink-0" />
            <div className="relative h-5 flex-1">{anios.map((a) => <span key={a} className="absolute border-l border-linea pl-1 tabular-nums" style={{ left: `${x(`${a}-01-01`)}%` }}>{a}</span>)}</div>
          </div>
          {datos.cargos.map((c) => (
            <div key={c.clave} className="flex items-center border-t border-linea py-1.5" data-linea={c.clave}>
              <span className="w-[128px] shrink-0 pr-2 text-[12.5px] leading-tight"><b>{c.clave}</b> {c.nombre}</span>
              <div className="relative h-8 flex-1">
                {l.filter((a) => a.cargo === c.clave && (a.hasta ?? '9999') >= ini).map((a) => {
                  const izq = x(a.desde), der = a.hasta ? x(a.hasta_hora ? a.hasta : sumarDias(a.hasta, 1)) : 100, futura = estado(a) === 'proximo', vigente = estado(a) === 'vigente';
                  const txt = `${nombreDe(a.usuario, a.nombre)} (${a.usuario}), desde ${fFechaCargo(a.desde, a.desde_hora)}${a.hasta ? ` hasta ${fFechaCargo(a.hasta, a.hasta_hora)}` : ', sin término'}`;
                  return (
                    <div key={a.id} title={txt} className={cn('absolute inset-y-0.5 flex items-center overflow-hidden rounded-[7px] border px-1.5 text-[12px]',
                      vigente ? 'border-boton bg-boton font-medium text-white' : futura ? 'border-dashed border-boton bg-pri-soft text-pri-ink' : 'border-linea bg-surf2 text-tinta2')} style={{ left: `${izq}%`, width: `calc(${Math.max(der - izq, 0.6)}% - 2px)` }}>
                      <span className="truncate"><span className="sr-only">{futura ? 'Próximo: ' : vigente ? 'Actual: ' : 'Anterior: '}{txt}</span><span aria-hidden>{nombreDe(a.usuario, a.nombre)}</span></span>
                    </div>
                  );
                })}
                <span aria-hidden className="absolute -inset-y-1.5 w-0.5 bg-rojo-600" style={{ left: `${x(hoy)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-tinta2">
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] bg-boton" />Actual</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] border border-dashed border-boton bg-pri-soft" />Próximo</span>
        <span className="flex items-center gap-1.5"><i className="size-3 rounded-[3px] border border-linea bg-surf2" />Anterior</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-0.5 bg-rojo-600" />Hoy</span>
      </p>
    </section>
  );
}

export const IconoPeriodo = <CalendarClock size={16} strokeWidth={TRAZO} />;
