/** Avisos de coherencia del parte: señalan datos que parecen errados. Nunca impiden enviarlo. */
import type { EmergenciaDelDia } from '@/api/types';
import { esHora, fFecha } from '@/lib/fechas';
import { MAQUINAS, type Campo, type FormEmergencia, type Maquina, type Seccion } from './modelo';

export interface AvisoParte { id: string; seccion: Seccion; campo?: Campo; maquina?: Maquina; texto: string }
/** Desde aquí se pregunta. Entre los partes de 2026, 12 de 493 duraron más de 8 horas. */
export const MAX_MINUTOS = 480, MAX_KM = 150, MARGEN_PARECIDO = 20;
const minutos = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5);

/** Minutos entre inicio y término (el término puede ser del día siguiente); null si falta una hora. */
export const duracion = (f: Pick<FormEmergencia, 'horaInicio' | 'horaTermino'>): number | null =>
  esHora(f.horaInicio) && esHora(f.horaTermino) ? (minutos(f.horaTermino) - minutos(f.horaInicio) + 1440) % 1440 : null;
export const textoDuracion = (m: number) => [m >= 60 && `${Math.floor(m / 60)} h`, (m % 60 || m < 60) && `${m % 60} min`].filter(Boolean).join(' ');

const km = (s: string) => { const t = s.trim().replace(/[.\s]/g, ''); return /^\d+(,\d+)?$/.test(t) ? Number(t.replace(',', '.')) : null; };

/** Partes ya registrados ese día que empezaron casi a la misma hora. */
export const partesParecidos = (f: Pick<FormEmergencia, 'horaInicio'>, delDia: readonly EmergenciaDelDia[]) =>
  esHora(f.horaInicio) ? delDia.filter((e) => esHora(e.hora_inicio?.slice(0, 5) ?? '') && Math.abs(minutos(e.hora_inicio) - minutos(f.horaInicio)) <= MARGEN_PARECIDO) : [];

/** `ahora` como aaaa-mm-ddTHH:MM, hora de Chile. */
export function avisosDelParte(f: FormEmergencia, ahora: string, parecidos: readonly EmergenciaDelDia[]): AvisoParte[] {
  const r: AvisoParte[] = [];
  if (f.fecha && esHora(f.horaInicio) && `${f.fecha}T${f.horaInicio}` > ahora) r.push({ id: 'futuro', seccion: 'cuando', campo: 'fecha', texto: `El ${fFecha(f.fecha)} a las ${f.horaInicio} todavía no llega. Revisa la fecha.` });
  const d = duracion(f);
  if (d === 0) r.push({ id: 'duracion', seccion: 'cuando', campo: 'horaTermino', texto: 'La hora de término es igual a la de inicio.' });
  else if (d !== null && d > MAX_MINUTOS) r.push({ id: 'duracion', seccion: 'cuando', campo: 'horaTermino', texto: `Duró ${textoDuracion(d)}. Revisa que las horas estén bien.` });
  for (const e of parecidos) r.push({ id: `parecido-${e.parte_id}`, seccion: 'cuando', campo: 'horaInicio', texto: `Ya hay un parte de ese día a las ${e.hora_inicio.slice(0, 5)}: ${e.codigo} · ${e.tipo_acto}. Revisa que no sea la misma emergencia.` });
  for (const m of MAQUINAS) {
    const u = f.unidades[m], s = km(u.kmSalida), t = km(u.kmRegreso);
    if (!u.activa || s === null || t === null) continue;
    if (t < s) r.push({ id: `km-${m}`, seccion: 'material', maquina: m, texto: `${m}: el km de regreso (${u.kmRegreso}) es menor que el de salida (${u.kmSalida}).` });
    else if (t - s > MAX_KM) r.push({ id: `km-${m}`, seccion: 'material', maquina: m, texto: `${m} recorrió ${Math.round(t - s)} km. Revisa los kilometrajes.` });
  }
  return r;
}
