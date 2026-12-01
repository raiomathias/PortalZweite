/**
 * Estado de cada integrante de una guardia (presente, apoyo, inasistencia justificada o injustificada) y su
 * atraso. Sin cambiar la base de datos: se guarda en los campos de siempre, «de turno» y «observación».
 *
 * | Situación                       | de turno | observación                    |
 * |---------------------------------|----------|--------------------------------|
 * | Presente                        | sí       | comentario libre (o vacío)     |
 * | Presente con atraso             | sí       | «Atraso 25 min[ – comentario]» |
 * | Inasistencia justificada        | no       | «Justificado[ – motivo]»       |
 * | Inasistencia injustificada      | no       | «Falla[ – motivo]»             |
 * | Apoyo (en la lista, no de turno)| no       | comentario libre (o vacío)     |
 *
 * «Justificado» y «Falla» son los mismos textos que usaba la app anterior, así que las guardias antiguas se leen igual.
 * Al leer se aceptan variantes («justificada», «Injustificado», «falla»…).
 */
export type EstadoIntegrante = 'presente' | 'apoyo' | 'justificada' | 'injustificada';
export interface DetalleIntegrante {
  estado: EstadoIntegrante;
  /** Motivo de la inasistencia. */
  motivo: string;
  /** Minutos de atraso (solo presentes). */
  atraso: number | null;
  /** Comentario libre (presentes y apoyo). */
  nota: string;
}
const SEP = /^\s*(?:[–—:·,-]\s*)?/;
const resto = (s: string) => s.replace(SEP, '').trim();
/** Quita el «Nota:» que se antepone a comentarios que parecen un estado (ver `escribirIntegrante`). */
const sinNota = (s: string) => s.replace(/^Nota:\s*/i, '');

export function leerIntegrante(deTurno: boolean, observacion: string | null | undefined): DetalleIntegrante {
  const obs = String(observacion ?? '').trim();
  if (deTurno) {
    const m = /^atraso\s+(\d{1,4})\s*(?:min(?:utos?)?\.?)?(?=$|[\s–—:·,-])/i.exec(obs);
    if (m) return { estado: 'presente', motivo: '', atraso: Number(m[1]), nota: resto(obs.slice(m[0].length)) };
    return { estado: 'presente', motivo: '', atraso: null, nota: sinNota(obs) };
  }
  const inj = /^(?:falla|injustificad[oa]s?)(?=$|[\s–—:·,-])/i.exec(obs);
  if (inj) return { estado: 'injustificada', motivo: resto(obs.slice(inj[0].length)), atraso: null, nota: '' };
  const jus = /^justificad[oa]s?(?=$|[\s–—:·,-])/i.exec(obs);
  if (jus) return { estado: 'justificada', motivo: resto(obs.slice(jus[0].length)), atraso: null, nota: '' };
  return { estado: 'apoyo', motivo: '', atraso: null, nota: sinNota(obs) };
}

/** Formulario → campos que se guardan. Una inasistencia siempre queda fuera de turno. */
export function escribirIntegrante(d: { deTurno: boolean; inasistencia: boolean; justificada: boolean; motivo: string; atraso: number | null; nota: string }): { deTurno: boolean; observacion: string } {
  const motivo = d.motivo.trim(), nota = d.nota.trim();
  if (d.inasistencia) return { deTurno: false, observacion: (d.justificada ? 'Justificado' : 'Falla') + (motivo ? ' – ' + motivo : '') };
  if (d.deTurno && d.atraso != null && d.atraso > 0) return { deTurno: true, observacion: `Atraso ${Math.round(d.atraso)} min` + (nota ? ' – ' + nota : '') };
  // Un comentario que empiece como un estado se leería mal: se le antepone «Nota:».
  const ambiguo = nota && leerIntegrante(d.deTurno, nota).estado !== (d.deTurno ? 'presente' : 'apoyo') || (d.deTurno && leerIntegrante(true, nota).atraso != null);
  return { deTurno: d.deTurno, observacion: ambiguo ? 'Nota: ' + nota : nota };
}

export const ETIQUETA_ESTADO: Record<EstadoIntegrante, string> = {
  presente: 'Presente', apoyo: 'Apoyo', justificada: 'Inasistencia justificada', injustificada: 'Inasistencia injustificada',
};
/** Texto corto para listas: «Presente · atraso 25 min», «Inasistencia justificada (Trabajo)». */
export function textoIntegrante(d: DetalleIntegrante): string {
  if (d.estado === 'presente') return 'Presente' + (d.atraso ? ' · atraso ' + d.atraso + ' min' : '');
  if (d.estado === 'apoyo') return 'Apoyo';
  return ETIQUETA_ESTADO[d.estado] + (d.motivo ? ' (' + d.motivo + ')' : '');
}
